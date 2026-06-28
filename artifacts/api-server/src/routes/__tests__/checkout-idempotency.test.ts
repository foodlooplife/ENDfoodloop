/**
 * Integration tests: POST /billing/checkout idempotency key deduplication.
 *
 * Goal
 * ----
 * Confirm that replaying the same checkout POST (same user + priceId within the
 * same UTC day) deduplicates on Stripe's side and returns an IDENTICAL session
 * URL — and that this stays true if the implementation regresses in either of
 * the two ways that would silently break it:
 *
 *   1. The idempotency-key FORMAT changes (e.g. someone drops the UTC-date
 *      suffix, swaps the field order, or stops keying on the user / price), so
 *      two genuinely-identical requests no longer collide.
 *   2. The OPTIONS argument (`{ idempotencyKey }`, the second arg to
 *      `stripe.checkout.sessions.create`) gets accidentally dropped, so Stripe
 *      never sees a key at all and creates a fresh session on every retry.
 *
 * Why a faithful Stripe stub (not live Stripe test mode)
 * -----------------------------------------------------
 * The Stripe client here is obtained through the Replit connectors proxy
 * (`getUncachableStripeClient`), not a plain `STRIPE_SECRET_KEY`, and CI has no
 * live Stripe credentials / products / prices to hit deterministically. Instead
 * we use a stub that reproduces Stripe's actual idempotency contract: the first
 * call for a given idempotency key creates and caches a response; every later
 * call presenting the SAME key replays that exact cached response, while a new
 * key yields a new session. Asserting against this stub proves the route hands
 * Stripe a stable, correctly-formatted key on replays — which is exactly what
 * Stripe needs to deduplicate. A `keyless` mode additionally proves the test
 * itself can detect a dropped options argument (it would create a new session
 * each time), so the green test is meaningful rather than vacuous.
 *
 * Mock scaffolding mirrors billing-sync.test.ts (same DB / auth / logger stubs).
 */

import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// Shared DB mock handles (hoisted so vi.mock factories can close over them).
// Chains are explicitly typed (not `typeof self`) to avoid TS7022.
// ---------------------------------------------------------------------------

interface SelectChain {
  from: Mock;
  where: Mock;
  limit: Mock;
}
interface InsertChain {
  values: Mock;
  onConflictDoUpdate: Mock;
  returning: Mock;
}
interface UpdateChain {
  set: Mock;
  where: Mock;
}

const { dbExecuteMock, dbSelectChain, dbInsertChain, dbUpdateChain } =
  vi.hoisted(() => {
    const dbExecuteMock = vi.fn<() => Promise<{ rows: unknown[] }>>();

    const dbUpdateChain: UpdateChain = {
      set: vi.fn(),
      where: vi.fn().mockResolvedValue(undefined),
    };
    dbUpdateChain.set.mockReturnValue(dbUpdateChain);

    const dbInsertChain: InsertChain = {
      values: vi.fn().mockResolvedValue(undefined),
      onConflictDoUpdate: vi.fn(),
      returning: vi.fn().mockResolvedValue([]),
    };
    dbInsertChain.onConflictDoUpdate.mockReturnValue(dbInsertChain);

    const dbSelectChain: SelectChain = {
      from: vi.fn(),
      where: vi.fn(),
      limit: vi.fn().mockResolvedValue([]),
    };
    dbSelectChain.from.mockReturnValue(dbSelectChain);
    dbSelectChain.where.mockReturnValue(dbSelectChain);

    return { dbExecuteMock, dbSelectChain, dbInsertChain, dbUpdateChain };
  });

const { getUncachableStripeClientMock, isStripeConfiguredMock } = vi.hoisted(() => {
  const getUncachableStripeClientMock = vi.fn<() => Promise<unknown>>();
  const isStripeConfiguredMock = vi.fn<() => boolean>();
  return { getUncachableStripeClientMock, isStripeConfiguredMock };
});

vi.mock("@workspace/db", () => ({
  db: {
    execute: dbExecuteMock,
    select: vi.fn(() => dbSelectChain),
    insert: vi.fn(() => dbInsertChain),
    update: vi.fn(() => dbUpdateChain),
  },
  usersTable: {},
  purchasesTable: {},
  consentsTable: {},
}));

vi.mock("../../lib/stripeClient", () => ({
  getUncachableStripeClient: getUncachableStripeClientMock,
  isStripeConfigured: isStripeConfiguredMock,
}));

vi.mock("../../lib/revenueCatClient", () => ({
  getSubscriberInfo: vi.fn().mockResolvedValue(null),
  resolveRCTier: vi.fn().mockReturnValue("free"),
}));

vi.mock("../../lib/auth", () => ({
  requireAuth: (req: Request, res: Response, next: NextFunction) => {
    if (!req.dbUser) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    next();
  },
  requireRole: () => (_req: Request, _res: Response, next: NextFunction) =>
    next(),
}));

vi.mock("../../lib/logger", () => ({
  logger: {
    info: () => {},
    warn: () => {},
    error: () => {},
    debug: () => {},
    child: () => ({
      info: () => {},
      warn: () => {},
      error: () => {},
      debug: () => {},
    }),
  },
}));

vi.mock("../../instrument", () => ({
  captureError: () => {},
}));

import billingRouter from "../billing";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

type EntitlementTier = "free" | "athlete" | "longevity";

interface UserFixture {
  id: string;
  clerkUserId: string;
  email: string;
  name: string;
  entitlement: EntitlementTier;
  role: "user" | "admin";
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  storeEntitlement: EntitlementTier | null;
  storeEntitlementExpiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function makeUser(overrides: Partial<UserFixture> = {}): UserFixture {
  return {
    id: "user-test",
    clerkUserId: "clerk-test",
    email: "test@example.com",
    name: "Test User",
    entitlement: "free",
    role: "user",
    // Pre-set so ensureStripeCustomer() returns early without calling Stripe.
    stripeCustomerId: "cus_test123",
    stripeSubscriptionId: null,
    storeEntitlement: null,
    storeEntitlementExpiresAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

interface CreateCall {
  params: { line_items?: Array<{ price?: string }> };
  options?: { idempotencyKey?: string };
}

/**
 * A faithful stand-in for `stripe.checkout.sessions.create` that reproduces
 * Stripe's idempotency contract:
 *
 *   - First call for a given idempotencyKey → create + cache a fresh session.
 *   - Subsequent calls with the SAME key → replay the cached session verbatim.
 *   - A new (or missing) key → a brand-new session each time.
 *
 * `mode: "keyless"` ignores the key entirely (always a new session) so a test
 * can prove it would catch a dropped options argument — i.e. the deduplication
 * assertion isn't vacuously green.
 */
function makeIdempotentStripe(mode: "idempotent" | "keyless" = "idempotent") {
  const cache = new Map<string, { id: string; url: string }>();
  const calls: CreateCall[] = [];
  let counter = 0;

  const create = vi.fn(
    async (
      params: CreateCall["params"],
      options?: CreateCall["options"],
    ) => {
      calls.push({ params, options });
      const key = mode === "idempotent" ? options?.idempotencyKey : undefined;
      if (key && cache.has(key)) {
        return cache.get(key)!;
      }
      counter += 1;
      const session = {
        id: `cs_test_${counter}`,
        url: `https://checkout.stripe.com/c/pay/cs_test_${counter}`,
      };
      if (key) cache.set(key, session);
      return session;
    },
  );

  return { stripe: { checkout: { sessions: { create } } }, create, calls };
}

function buildApp(user: UserFixture) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    req.dbUser = user as never;
    next();
  });
  app.use("/api/billing", billingRouter);
  return supertest(app);
}

/** The exact key the route is expected to build: checkout-{userId}-{priceId}-{UTC-date}. */
function expectedKey(userId: string, priceId: string): string {
  return `checkout-${userId}-${priceId}-${new Date().toISOString().slice(0, 10)}`;
}

beforeEach(() => {
  dbExecuteMock.mockReset();
  vi.mocked(dbSelectChain.limit).mockResolvedValue([]);
  getUncachableStripeClientMock.mockReset();
  isStripeConfiguredMock.mockReset();
  isStripeConfiguredMock.mockReturnValue(true);
});

describe("POST /billing/checkout — idempotency key deduplication", () => {
  it("returns the IDENTICAL session URL when the same user+priceId is replayed in the same UTC day", async () => {
    const { stripe, create } = makeIdempotentStripe("idempotent");
    getUncachableStripeClientMock.mockResolvedValue(stripe);

    const user = makeUser();
    const client = buildApp(user);
    const priceId = "price_athlete";

    const first = await client
      .post("/api/billing/checkout")
      .send({ priceId });
    const second = await client
      .post("/api/billing/checkout")
      .send({ priceId });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    // The core guarantee: a replayed checkout returns the same URL, because
    // Stripe deduplicated on the idempotency key.
    expect(first.body.url).toBe(second.body.url);

    // Stripe was hit twice (no app-side caching) — dedup happened on Stripe's
    // side via a stable key, exactly as in production.
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("sends a correctly-formatted, stable idempotency key on every replay", async () => {
    const { stripe, calls } = makeIdempotentStripe("idempotent");
    getUncachableStripeClientMock.mockResolvedValue(stripe);

    const user = makeUser();
    const client = buildApp(user);
    const priceId = "price_athlete";

    await client.post("/api/billing/checkout").send({ priceId });
    await client.post("/api/billing/checkout").send({ priceId });

    const key = expectedKey(user.id, priceId);

    // Both calls must carry the options argument with the expected key. This
    // fails if the options arg is dropped OR the key format drifts.
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect(call.options).toBeDefined();
      expect(call.options?.idempotencyKey).toBe(key);
    }
    // And it must actually be keyed on the price that was requested.
    expect(calls[0].params.line_items?.[0]?.price).toBe(priceId);
  });

  it("produces a DIFFERENT URL for a different priceId (keys must not collide across tiers)", async () => {
    const { stripe } = makeIdempotentStripe("idempotent");
    getUncachableStripeClientMock.mockResolvedValue(stripe);

    const client = buildApp(makeUser());

    const athlete = await client
      .post("/api/billing/checkout")
      .send({ priceId: "price_athlete" });
    const longevity = await client
      .post("/api/billing/checkout")
      .send({ priceId: "price_longevity" });

    expect(athlete.status).toBe(200);
    expect(longevity.status).toBe(200);
    // Distinct priceId → distinct idempotency key → distinct session.
    expect(athlete.body.url).not.toBe(longevity.body.url);
  });

  it("produces a DIFFERENT URL for a different user even with the same priceId", async () => {
    const { stripe } = makeIdempotentStripe("idempotent");
    getUncachableStripeClientMock.mockResolvedValue(stripe);

    const priceId = "price_athlete";
    const a = await buildApp(makeUser({ id: "user-a", stripeCustomerId: "cus_a" }))
      .post("/api/billing/checkout")
      .send({ priceId });
    const b = await buildApp(makeUser({ id: "user-b", stripeCustomerId: "cus_b" }))
      .post("/api/billing/checkout")
      .send({ priceId });

    expect(a.body.url).not.toBe(b.body.url);
  });

  it("guard: a dropped idempotency-key option would NOT deduplicate (proves the dedup test is meaningful)", async () => {
    // Simulate the regression where the options argument never reaches Stripe.
    const { stripe } = makeIdempotentStripe("keyless");
    getUncachableStripeClientMock.mockResolvedValue(stripe);

    const client = buildApp(makeUser());
    const priceId = "price_athlete";

    const first = await client.post("/api/billing/checkout").send({ priceId });
    const second = await client.post("/api/billing/checkout").send({ priceId });

    // Without a usable key, Stripe creates a fresh session each time. This
    // asserts our harness is sensitive to the failure mode the real test
    // guards against.
    expect(first.body.url).not.toBe(second.body.url);
  });
});
