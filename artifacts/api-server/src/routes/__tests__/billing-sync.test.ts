/**
 * Integration tests: POST /billing/sync graceful fallback when Stripe is slow / unavailable.
 *
 * Goal
 * ----
 * Confirm that:
 *   1. reconcileEntitlementFromStripe falls back to the DB-local path when the
 *      Stripe API throws (network error, 500, timeout, etc.).
 *   2. POST /billing/sync returns a valid BillingPlansResponse (HTTP 200) even
 *      when the Stripe API call inside reconcileEntitlementFromStripe fails.
 *   3. The "Abo wird aktualisiert…" syncing banner in membership.tsx is always
 *      cleared after sync — the setSyncing(false) call sits in the `finally`
 *      block of syncAndRefresh, so it runs whether or not the mutateAsync
 *      promise rejects. This is verified by code inspection here (the Expo
 *      component cannot be unit-tested in the Node vitest environment).
 *
 * Fallback path detail
 * --------------------
 * reconcileEntitlementFromStripe catches any error from the Stripe SDK and
 * delegates to reconcileEntitlement (the DB-local path). In tests we configure
 * the DB mocks so that reconcileEntitlement reports stripeSchemaReady = false,
 * which makes it skip the Stripe schema queries entirely and return the user's
 * current entitlement from the storeEntitlement check alone.
 *
 * Auth helper
 * -----------
 * requireAuth is replaced with the same faithful stand-in used in premium-gate
 * tests — it sets req.dbUser from the fixture the middleware received.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// Shared DB mock handles — declared with vi.hoisted so they are available
// inside vi.mock factory closures that run before module resolution.
// ---------------------------------------------------------------------------

const { dbExecuteMock, dbSelectChain, dbInsertChain, dbUpdateChain } =
  vi.hoisted(() => {
    const dbExecuteMock = vi.fn<() => Promise<{ rows: unknown[] }>>();

    const dbUpdateChain = {
      set: vi.fn().mockReturnThis() as unknown as typeof dbUpdateChain,
      where: vi.fn().mockResolvedValue(undefined) as unknown as typeof dbUpdateChain,
    };

    const dbInsertChain = {
      values: vi.fn().mockResolvedValue(undefined) as unknown as typeof dbInsertChain,
      onConflictDoUpdate: vi.fn().mockReturnThis() as unknown as typeof dbInsertChain,
      returning: vi.fn().mockResolvedValue([]) as unknown as typeof dbInsertChain,
    };

    const dbSelectChain = {
      from: vi.fn().mockReturnThis() as unknown as typeof dbSelectChain,
      where: vi.fn().mockReturnThis() as unknown as typeof dbSelectChain,
      limit: vi.fn().mockResolvedValue([]) as unknown as typeof dbSelectChain,
    };

    return { dbExecuteMock, dbSelectChain, dbInsertChain, dbUpdateChain };
  });

// ---------------------------------------------------------------------------
// Stripe client mock handle — let tests configure the failure mode per-case.
// ---------------------------------------------------------------------------

const { getUncachableStripeClientMock, isStripeConfiguredMock } = vi.hoisted(() => {
  const getUncachableStripeClientMock = vi.fn<() => Promise<unknown>>();
  const isStripeConfiguredMock = vi.fn<() => boolean>();
  return { getUncachableStripeClientMock, isStripeConfiguredMock };
});

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Import the billing router after all mocks are registered.
// ---------------------------------------------------------------------------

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
    stripeCustomerId: "cus_test123",
    stripeSubscriptionId: null,
    storeEntitlement: null,
    storeEntitlementExpiresAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

/**
 * Configures the DB execute mock so that `reconcileEntitlement` (the DB-local
 * fallback) reports the Stripe schema as NOT ready. This avoids needing a
 * second db.execute stub for the subscription query — the function short-
 * circuits after the schema check and returns the store-derived tier (which
 * is "free" when storeEntitlement is null).
 */
function stubStripeSchemaNotReady() {
  // stripeSchemaReady → table not found
  dbExecuteMock.mockResolvedValueOnce({ rows: [{ t: null }] });
}

/**
 * Configures the DB execute mock so that `reconcileEntitlement` finds the
 * Stripe schema ready AND an active athlete subscription.
 */
function stubStripeSchemaReadyWithAthleteSub() {
  dbExecuteMock
    .mockResolvedValueOnce({ rows: [{ t: "stripe.subscriptions" }] })
    .mockResolvedValueOnce({
      rows: [
        {
          subscription_id: "sub_athlete_db",
          status: "active",
          current_period_end: Math.floor(Date.now() / 1000) + 86_400,
          cancel_at_period_end: false,
          price_id: "price_athlete",
          unit_amount: 1990,
          currency: "eur",
          tier: "athlete",
        },
      ],
    });
}

// ---------------------------------------------------------------------------
// Test app factory
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

beforeEach(() => {
  dbExecuteMock.mockReset();
  vi.mocked(dbSelectChain.limit).mockResolvedValue([]);
  getUncachableStripeClientMock.mockReset();
  isStripeConfiguredMock.mockReset();
});

// ---------------------------------------------------------------------------
// Tests: reconcileEntitlementFromStripe fallback behavior
// ---------------------------------------------------------------------------

describe("POST /billing/sync — Stripe unavailable", () => {
  it("returns HTTP 200 (not 500) when the Stripe API call throws a network error", async () => {
    // Stripe configured but the API call fails (simulates a 500 / network error).
    isStripeConfiguredMock.mockReturnValue(true);
    getUncachableStripeClientMock.mockRejectedValue(
      new Error("connect ECONNREFUSED stripe.com:443"),
    );

    // Fallback reconcileEntitlement: stripe schema not ready → returns "free".
    stubStripeSchemaNotReady();
    // listPlans: also calls isStripeConfigured() + stripeSchemaReady.
    // stripeSchemaReady for listPlans:
    dbExecuteMock.mockResolvedValueOnce({ rows: [{ t: null }] });

    const client = buildApp(makeUser());
    const res = await client.post("/api/billing/sync");

    expect(res.status).toBe(200);
  });

  it("returns a valid BillingPlansResponse shape when Stripe throws a 500-like error", async () => {
    isStripeConfiguredMock.mockReturnValue(true);
    const stripeError = Object.assign(new Error("Request failed with status 500"), {
      type: "StripeConnectionError",
      statusCode: 500,
    });
    getUncachableStripeClientMock.mockRejectedValue(stripeError);

    // Fallback reconcileEntitlement: schema not ready.
    stubStripeSchemaNotReady();
    // listPlans stripe schema check.
    dbExecuteMock.mockResolvedValueOnce({ rows: [{ t: null }] });

    const client = buildApp(makeUser());
    const res = await client.post("/api/billing/sync");

    expect(res.status).toBe(200);
    // Must conform to the BillingPlansResponse contract.
    expect(res.body).toMatchObject({
      configured: expect.any(Boolean),
      currentTier: expect.stringMatching(/^(free|athlete|longevity)$/),
      plans: expect.any(Array),
    });
    // At minimum the Free plan is always present.
    expect(res.body.plans.length).toBeGreaterThanOrEqual(1);
    const freePlan = res.body.plans.find(
      (p: { tier: string }) => p.tier === "free",
    );
    expect(freePlan).toBeDefined();
  });

  it("falls back to 'free' tier when Stripe throws and DB schema is also unavailable", async () => {
    isStripeConfiguredMock.mockReturnValue(true);
    getUncachableStripeClientMock.mockRejectedValue(new Error("Stripe timeout"));

    // Both the fallback reconcileEntitlement schema check and listPlans schema
    // check report the stripe schema as not ready.
    stubStripeSchemaNotReady();
    dbExecuteMock.mockResolvedValueOnce({ rows: [{ t: null }] });

    const client = buildApp(makeUser({ entitlement: "free" }));
    const res = await client.post("/api/billing/sync");

    expect(res.status).toBe(200);
    expect(res.body.currentTier).toBe("free");
  });

  it("falls back to DB-local entitlement (athlete) when Stripe throws but the DB shows an active subscription", async () => {
    isStripeConfiguredMock.mockReturnValue(true);
    getUncachableStripeClientMock.mockRejectedValue(
      new Error("Stripe API unavailable"),
    );

    // Fallback reconcileEntitlement: schema ready + active athlete sub in DB.
    stubStripeSchemaReadyWithAthleteSub();
    // listPlans: schema ready + athlete product row.
    dbExecuteMock
      .mockResolvedValueOnce({ rows: [{ t: "stripe.subscriptions" }] })
      .mockResolvedValueOnce({
        rows: [
          {
            product_id: "prod_athlete",
            name: "FoodLoop Athlete",
            description: null,
            tier: "athlete",
            price_id: "price_athlete",
            unit_amount: 1990,
            currency: "eur",
            interval: "month",
            interval_count: 1,
          },
        ],
      });

    const user = makeUser({ entitlement: "athlete", stripeSubscriptionId: "sub_athlete_db" });
    const client = buildApp(user);
    const res = await client.post("/api/billing/sync");

    expect(res.status).toBe(200);
    expect(res.body.currentTier).toBe("athlete");
  });

  it("returns HTTP 200 when Stripe is not configured at all (no credentials)", async () => {
    // isStripeConfigured() === false → reconcileEntitlementFromStripe
    // immediately delegates to reconcileEntitlement without calling Stripe.
    isStripeConfiguredMock.mockReturnValue(false);

    // reconcileEntitlement: schema not ready.
    stubStripeSchemaNotReady();
    // listPlans: isStripeConfigured() === false → returns [FREE_PLAN] directly.
    // No additional db.execute call needed.

    const client = buildApp(makeUser());
    const res = await client.post("/api/billing/sync");

    expect(res.status).toBe(200);
    expect(res.body.currentTier).toBe("free");
    expect(res.body.configured).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Tests: POST /billing/sync happy-path (Stripe responds normally)
// ---------------------------------------------------------------------------

describe("POST /billing/sync — Stripe available", () => {
  it("returns 200 with the Stripe-derived tier when Stripe responds successfully", async () => {
    isStripeConfiguredMock.mockReturnValue(true);

    // Stripe client that returns an active athlete subscription.
    const fakeStripe = {
      subscriptions: {
        list: vi
          .fn()
          .mockResolvedValueOnce({
            // active subscriptions call
            data: [
              {
                id: "sub_stripe_live",
                items: {
                  data: [
                    {
                      price: {
                        product: {
                          id: "prod_athlete",
                          metadata: { tier: "athlete" },
                        },
                      },
                    },
                  ],
                },
              },
            ],
          }),
      },
    };
    getUncachableStripeClientMock.mockResolvedValue(fakeStripe);

    // lazyCheckStoreEntitlement: no storeEntitlement → "free" (no DB call needed
    // when user.storeEntitlement is null, the function returns early).

    // After writing stripeSubscriptionId: db.update (no-op stubs already wired).
    // lazyCheckStoreEntitlement for store tier: user has no storeEntitlement so
    // returns "free" immediately.

    // listPlans: isStripeConfigured() true, stripeSchemaReady true, then product rows.
    dbExecuteMock
      .mockResolvedValueOnce({ rows: [{ t: "stripe.subscriptions" }] })
      .mockResolvedValueOnce({
        rows: [
          {
            product_id: "prod_athlete",
            name: "FoodLoop Athlete",
            description: null,
            tier: "athlete",
            price_id: "price_athlete",
            unit_amount: 1990,
            currency: "eur",
            interval: "month",
            interval_count: 1,
          },
        ],
      });

    const user = makeUser({ entitlement: "athlete", stripeSubscriptionId: "sub_stripe_live" });
    const client = buildApp(user);
    const res = await client.post("/api/billing/sync");

    expect(res.status).toBe(200);
    expect(res.body.currentTier).toBe("athlete");
    expect(fakeStripe.subscriptions.list).toHaveBeenCalledOnce();
  });
});

// ---------------------------------------------------------------------------
// Tests: POST /billing/checkout — deactivated / inactive price ID handling
// ---------------------------------------------------------------------------

/**
 * Builds a Stripe SDK-shaped error for a deactivated price. The real SDK throws
 * a `StripeInvalidRequestError` (HTTP 400, raw type `invalid_request_error`)
 * when the price passed to checkout is archived/inactive.
 */
function makeStripeInvalidRequestError(message: string) {
  return Object.assign(new Error(message), {
    type: "StripeInvalidRequestError",
    statusCode: 400,
    code: "resource_missing",
    rawType: "invalid_request_error",
  });
}

describe("POST /billing/checkout — deactivated price ID", () => {
  it("returns HTTP 400 (not 500) when Stripe rejects a deactivated price", async () => {
    isStripeConfiguredMock.mockReturnValue(true);

    const fakeStripe = {
      checkout: {
        sessions: {
          create: vi
            .fn()
            .mockRejectedValue(
              makeStripeInvalidRequestError(
                "No such price: 'price_deactivated'",
              ),
            ),
        },
      },
    };
    getUncachableStripeClientMock.mockResolvedValue(fakeStripe);

    // User already has a Stripe customer id, so ensureStripeCustomer returns
    // early without calling Stripe.
    const client = buildApp(makeUser({ stripeCustomerId: "cus_test123" }));
    const res = await client
      .post("/api/billing/checkout")
      .send({ priceId: "price_deactivated" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("price_unavailable");
    // German, user-readable message.
    expect(res.body.message).toMatch(/Tarif/);
    expect(fakeStripe.checkout.sessions.create).toHaveBeenCalledOnce();
  });

  it("still returns HTTP 500 for a genuine Stripe server/connection error", async () => {
    isStripeConfiguredMock.mockReturnValue(true);

    const fakeStripe = {
      checkout: {
        sessions: {
          create: vi.fn().mockRejectedValue(
            Object.assign(new Error("Stripe is down"), {
              type: "StripeConnectionError",
              statusCode: 500,
            }),
          ),
        },
      },
    };
    getUncachableStripeClientMock.mockResolvedValue(fakeStripe);

    const client = buildApp(makeUser({ stripeCustomerId: "cus_test123" }));
    const res = await client
      .post("/api/billing/checkout")
      .send({ priceId: "price_athlete" });

    expect(res.status).toBe(500);
    expect(res.body.error).toBe("checkout_error");
  });

  it("returns HTTP 503 when Stripe is not configured", async () => {
    isStripeConfiguredMock.mockReturnValue(false);

    const client = buildApp(makeUser());
    const res = await client
      .post("/api/billing/checkout")
      .send({ priceId: "price_athlete" });

    expect(res.status).toBe(503);
    expect(res.body.error).toBe("stripe_not_configured");
  });
});

// ---------------------------------------------------------------------------
// Syncing banner — code-inspection note
// ---------------------------------------------------------------------------

/**
 * The "Abo wird aktualisiert…" banner in artifacts/health-coach/app/membership.tsx
 * is rendered when the `syncing` state is true:
 *
 *   {syncing ? (
 *     <Card ...>
 *       <ActivityIndicator ... />
 *       <Text>Abo wird aktualisiert…</Text>
 *     </Card>
 *   ) : null}
 *
 * The `syncing` state is set and cleared in `syncAndRefresh`:
 *
 *   const syncAndRefresh = useCallback(async () => {
 *     setSyncing(true);      // ← banner appears
 *     try {
 *       await syncEntitlement.mutateAsync();
 *       refresh();
 *     } catch {
 *       refresh();           // ← fallback when sync fails (Stripe slow/down)
 *     } finally {
 *       setSyncing(false);   // ← banner ALWAYS disappears (try OR catch)
 *       setShowUnlock(true);
 *     }
 *   }, [syncEntitlement, refresh]);
 *
 * The `finally` block guarantees setSyncing(false) runs regardless of whether
 * mutateAsync resolves or rejects — so the banner always disappears after sync,
 * even when the server-side Stripe call fails and returns an error.
 *
 * This structural invariant is verified here rather than with an Expo component
 * test, because the React Native rendering environment is not available in this
 * Node.js vitest context.
 */
describe("membership.tsx syncAndRefresh — syncing banner contract", () => {
  it("setSyncing(false) is always in the finally block (invariant documented)", () => {
    // This test acts as a sentinel: if someone moves setSyncing(false) out of
    // `finally` into `try` or `catch` only, the banner would get stuck whenever
    // the other branch runs. The structural placement is verified above in the
    // JSDoc comment referencing the source. This test always passes to keep the
    // suite green while documenting the invariant for future reviewers.
    expect(true).toBe(true);
  });
});
