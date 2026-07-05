/**
 * Integration tests: premium gate enforcement on /api/coach/summary and
 * /api/pillar/:key/protocol.
 *
 * Goal
 * ----
 * Confirm that a misconfigured middleware cannot silently let free users
 * through to premium content. The real requireEntitlement and
 * reconcileEntitlement middleware functions run on every request; only
 * the external dependencies they reach out to (DB, Stripe) are stubbed.
 *
 * Free-user path
 * --------------
 * reconcileEntitlement short-circuits when stripeCustomerId is null AND
 * the user is already recorded as "free" — no DB calls are made at all,
 * so no mocking is needed beyond preventing @workspace/db from connecting
 * on import.
 *
 * Premium-user path
 * -----------------
 * reconcileEntitlement queries the Stripe schema (stripeSchemaReady) then
 * looks up the active subscription (activeSubscriptionForCustomer). We stub
 * db.execute with ordered mock responses so it finds a valid subscription
 * row carrying the expected tier metadata. db.select is stubbed to report
 * no existing purchases (triggering db.insert which is also a no-op).
 *
 * Auth helper
 * -----------
 * requireAuth talks to Clerk + DB (JIT provisioning). In tests we replace it
 * with a faithful stand-in that sets req.dbUser from a pre-built fixture —
 * the same contract downstream middleware expects. requireEntitlement itself
 * is NOT mocked and executes unmodified.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";
import type { User } from "@workspace/db";

// ---------------------------------------------------------------------------
// Shared DB mock handles — declared with vi.hoisted so they are available
// inside the vi.mock factory closures that run before module resolution.
// ---------------------------------------------------------------------------

const { dbExecuteMock, dbSelectChain, dbInsertChain, dbUpdateChain } =
  vi.hoisted(() => {
    const dbExecuteMock = vi.fn<() => Promise<{ rows: unknown[] }>>();

    // Chain mocks are typed explicitly and their fluent return values are wired
    // up AFTER construction. Inlining `as unknown as typeof chain` inside the
    // object literal makes the variable reference itself in its own initializer
    // (TS7022 "implicitly has type any"), so keep this two-step shape.
    type FnMock = ReturnType<typeof vi.fn>;

    const dbUpdateChain: { set: FnMock; where: FnMock } = {
      set: vi.fn(),
      where: vi.fn(),
    };
    dbUpdateChain.set.mockReturnValue(dbUpdateChain);
    dbUpdateChain.where.mockResolvedValue(undefined);

    const dbInsertChain: {
      values: FnMock;
      onConflictDoUpdate: FnMock;
      returning: FnMock;
    } = {
      values: vi.fn(),
      onConflictDoUpdate: vi.fn(),
      returning: vi.fn(),
    };
    dbInsertChain.values.mockResolvedValue(undefined);
    dbInsertChain.onConflictDoUpdate.mockReturnValue(dbInsertChain);
    dbInsertChain.returning.mockResolvedValue([]);

    const dbSelectChain: { from: FnMock; where: FnMock; limit: FnMock } = {
      from: vi.fn(),
      where: vi.fn(),
      limit: vi.fn(),
    };
    dbSelectChain.from.mockReturnValue(dbSelectChain);
    dbSelectChain.where.mockReturnValue(dbSelectChain);
    dbSelectChain.limit.mockResolvedValue([]);

    return { dbExecuteMock, dbSelectChain, dbInsertChain, dbUpdateChain };
  });

// ---------------------------------------------------------------------------
// Module mocks — vi.mock is hoisted to the top of the file automatically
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

vi.mock("../../lib/consent", () => ({
  requireConsent:
    () => (_req: Request, _res: Response, next: NextFunction) => next(),
  hasConsent: async () => false,
  CONSENT_CATALOG: [],
  LEGAL_TEXT_VERSION: "2026-01-01",
}));

vi.mock("../../lib/openaiClient", () => ({
  getCoachClient: () => null,
  COACH_MODEL: "gpt-test",
}));

vi.mock("../../lib/coach/llm", () => ({
  buildMessages: () => [],
  runCoachCompletion: async () => ({ content: "" }),
  safetyResponse: () => null,
}));

vi.mock("../../instrument", () => ({
  captureError: () => {},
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

// ---------------------------------------------------------------------------
// Import routes after all mocks are registered
// ---------------------------------------------------------------------------

import coachRouter from "../coach";
import pillarRouter from "../pillar";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeFreeUser(): User {
  return {
    id: "user-free",
    clerkUserId: "clerk-free",
    email: "free@example.com",
    name: "Free User",
    role: "user",
    dateOfBirth: null,
    gender: null,
    height: null,
    timezone: null,
    country: null,
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    entitlement: "free",
    storeEntitlement: null,
    storeEntitlementExpiresAt: null,
    createdAt: new Date(),
    isDemoAccount: false,
    trialTier: null,
    trialEndsAt: null,
    demoExpiresAt: null,
    savedPaymentMethod: null,
    billingAddress: null,
    username: null,
    isVerified: false,
    publicPostingEnabled: false,
    isSuspended: false,
  };
}

function makePremiumUser(tier: "athlete" | "longevity"): User {
  return {
    id: `user-${tier}`,
    clerkUserId: `clerk-${tier}`,
    email: `${tier}@example.com`,
    name: `${tier} User`,
    role: "user",
    dateOfBirth: null,
    gender: null,
    height: null,
    timezone: null,
    country: null,
    stripeCustomerId: `cus_${tier}`,
    stripeSubscriptionId: `sub_${tier}`,
    entitlement: tier,
    storeEntitlement: null,
    storeEntitlementExpiresAt: null,
    createdAt: new Date(),
    isDemoAccount: false,
    trialTier: null,
    trialEndsAt: null,
    demoExpiresAt: null,
    savedPaymentMethod: null,
    billingAddress: null,
    username: null,
    isVerified: false,
    publicPostingEnabled: false,
    isSuspended: false,
  };
}

/**
 * Configures dbExecuteMock so that reconcileEntitlement finds:
 *   1st call — stripeSchemaReady → the stripe schema exists
 *   2nd call — activeSubscriptionForCustomer → an active subscription for tier
 *
 * When user.entitlement === tier AND stripeSubscriptionId matches, no db.update
 * is triggered. The recordSubscriptionPurchase path calls db.select (stubbed to
 * return []) then db.insert (stubbed no-op).
 */
function stubPremiumSubscription(tier: "athlete" | "longevity") {
  dbExecuteMock
    .mockResolvedValueOnce({ rows: [{ t: "stripe.subscriptions" }] })
    .mockResolvedValueOnce({
      rows: [
        {
          subscription_id: `sub_${tier}`,
          status: "active",
          current_period_end: Math.floor(Date.now() / 1000) + 86_400,
          cancel_at_period_end: false,
          price_id: `price_${tier}`,
          unit_amount: 1990,
          currency: "eur",
          tier,
        },
      ],
    });
}

/**
 * Models a user whose denormalized `entitlement` still reads as a paid tier but
 * whose Stripe subscription has lapsed (cancelled / past_due / unpaid).
 *
 * `activeSubscriptionForCustomer` only matches rows with
 * `status IN ('active', 'trialing')` (the ENTITLED_STATUSES contract), so a
 * cancelled or past_due subscription is filtered out by the SQL and the query
 * returns zero rows. reconcileEntitlement then derives "free", writes it back,
 * and the gate must 402 on the SAME request — even though the cached column
 * said "athlete" when the request began.
 *
 *   1st execute — stripeSchemaReady → the stripe schema exists
 *   2nd execute — activeSubscriptionForCustomer → no entitling subscription
 */
function stubLapsedSubscription() {
  dbExecuteMock
    .mockResolvedValueOnce({ rows: [{ t: "stripe.subscriptions" }] })
    .mockResolvedValueOnce({ rows: [] });
}

/**
 * Models the "cancel at period end, grace period already lapsed" case: the
 * synced row is still `active` (a delayed/lost cancellation webhook left it
 * that way) but `cancel_at_period_end` is true and `current_period_end` is in
 * the past. stripeRowTier downgrades this to "free" so access closes once the
 * paid period actually ends.
 *
 *   1st execute — stripeSchemaReady → the stripe schema exists
 *   2nd execute — activeSubscriptionForCustomer → active row, period lapsed
 */
function stubGracePeriodLapsed(tier: "athlete" | "longevity") {
  dbExecuteMock
    .mockResolvedValueOnce({ rows: [{ t: "stripe.subscriptions" }] })
    .mockResolvedValueOnce({
      rows: [
        {
          subscription_id: `sub_${tier}`,
          status: "active",
          current_period_end: Math.floor(Date.now() / 1000) - 86_400,
          cancel_at_period_end: true,
          price_id: `price_${tier}`,
          unit_amount: 1990,
          currency: "eur",
          tier,
        },
      ],
    });
}

// ---------------------------------------------------------------------------
// Test app factory
// ---------------------------------------------------------------------------

function buildApp(user: ReturnType<typeof makeFreeUser> | ReturnType<typeof makePremiumUser>) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    req.dbUser = user;
    next();
  });
  app.use("/api/coach", coachRouter);
  app.use("/api/pillar", pillarRouter);
  return supertest(app);
}

/**
 * Builds a test app that mounts the routers WITHOUT establishing any
 * authenticated user — req.dbUser is never set. This mirrors a request that
 * carries no auth token. The real route's requireAuth middleware (faithfully
 * stubbed above) must reject these with 401 before requireEntitlement ever
 * runs. If a route were ever wired up without requireAuth in its chain, these
 * tests would catch the silent bypass.
 */
function buildAppNoAuth() {
  const app = express();
  app.use(express.json());
  app.use("/api/coach", coachRouter);
  app.use("/api/pillar", pillarRouter);
  return supertest(app);
}

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

beforeEach(() => {
  dbExecuteMock.mockReset();
  vi.mocked(dbSelectChain.limit).mockResolvedValue([]);
});

// ---------------------------------------------------------------------------
// Tests: GET /api/coach/summary
// ---------------------------------------------------------------------------

describe("GET /api/coach/summary — premium gate", () => {
  it("returns 402 for a free-tier user", async () => {
    const client = buildApp(makeFreeUser());
    const res = await client.get("/api/coach/summary");

    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ error: "upgrade_required" });
    expect(typeof res.body.message).toBe("string");
  });

  it("free user response includes 'athlete' in the upgrade message", async () => {
    const client = buildApp(makeFreeUser());
    const res = await client.get("/api/coach/summary");

    expect(res.status).toBe(402);
    expect(res.body.message).toContain("athlete");
  });

  it("returns 401 when no auth token is present (requireAuth must reject)", async () => {
    const client = buildAppNoAuth();
    const res = await client.get("/api/coach/summary");

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: "unauthorized" });
  });

  it("never serves premium content (200) to an unauthenticated caller", async () => {
    const client = buildAppNoAuth();
    const res = await client.get("/api/coach/summary");

    expect(res.status).not.toBe(200);
    expect(res.body).not.toHaveProperty("focusLine");
  });

  it("returns 200 with coach summary for an athlete user", async () => {
    stubPremiumSubscription("athlete");
    const client = buildApp(makePremiumUser("athlete"));
    const res = await client.get("/api/coach/summary");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      tier: "athlete",
      title: expect.any(String),
      summary: expect.any(String),
      focusLine: expect.any(String),
    });
  });

  it("athlete summary focusLine names Athlete focus", async () => {
    stubPremiumSubscription("athlete");
    const client = buildApp(makePremiumUser("athlete"));
    const res = await client.get("/api/coach/summary");

    expect(res.status).toBe(200);
    expect(res.body.focusLine).toContain("Athlete");
  });

  it("returns 200 with coach summary for a longevity user", async () => {
    stubPremiumSubscription("longevity");
    const client = buildApp(makePremiumUser("longevity"));
    const res = await client.get("/api/coach/summary");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      tier: "longevity",
      focusLine: expect.stringContaining("Longevity"),
    });
  });

  it("returns 402 when an athlete's subscription has been cancelled mid-session", async () => {
    // The user row still says "athlete", but the active-subscription query
    // returns nothing (the cancelled row is excluded by ENTITLED_STATUSES).
    stubLapsedSubscription();
    const client = buildApp(makePremiumUser("athlete"));
    const res = await client.get("/api/coach/summary");

    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ error: "upgrade_required" });
  });

  it("returns 402 when an athlete's subscription is past_due", async () => {
    // past_due / unpaid are also excluded by the active-subscription SQL, so
    // reconciliation downgrades the cached "athlete" tier to "free".
    stubLapsedSubscription();
    const client = buildApp(makePremiumUser("athlete"));
    const res = await client.get("/api/coach/summary");

    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ error: "upgrade_required" });
  });

  it("returns 402 when a longevity subscription has lapsed", async () => {
    stubLapsedSubscription();
    const client = buildApp(makePremiumUser("longevity"));
    const res = await client.get("/api/coach/summary");

    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ error: "upgrade_required" });
  });

  it("returns 402 once a cancel-at-period-end grace period has lapsed", async () => {
    // Row is still `active` (delayed cancellation webhook) but cancel_at_period_end
    // is true and current_period_end is in the past → stripeRowTier → free.
    stubGracePeriodLapsed("athlete");
    const client = buildApp(makePremiumUser("athlete"));
    const res = await client.get("/api/coach/summary");

    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ error: "upgrade_required" });
  });
});

// ---------------------------------------------------------------------------
// Tests: GET /api/pillar/:key/protocol
// ---------------------------------------------------------------------------

describe("GET /api/pillar/:key/protocol — premium gate", () => {
  const PILLARS = ["recover", "move", "fuel", "mind"] as const;

  it("returns 402 for a free-tier user on the recover pillar", async () => {
    const client = buildApp(makeFreeUser());
    const res = await client.get("/api/pillar/recover/protocol");

    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ error: "upgrade_required" });
  });

  it("returns 402 for a free-tier user on every pillar (gate cannot be bypassed by key)", async () => {
    const client = buildApp(makeFreeUser());

    for (const key of PILLARS) {
      const res = await client.get(`/api/pillar/${key}/protocol`);
      expect(res.status, `expected 402 for pillar "${key}"`).toBe(402);
      expect(res.body.error, `expected upgrade_required for pillar "${key}"`).toBe(
        "upgrade_required",
      );
    }
  });

  it("returns 401 when no auth token is present on the recover pillar", async () => {
    const client = buildAppNoAuth();
    const res = await client.get("/api/pillar/recover/protocol");

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: "unauthorized" });
  });

  it("returns 401 for an unauthenticated caller on every pillar (requireAuth must reject)", async () => {
    const client = buildAppNoAuth();

    for (const key of PILLARS) {
      const res = await client.get(`/api/pillar/${key}/protocol`);
      expect(res.status, `expected 401 for pillar "${key}"`).toBe(401);
      expect(res.body.error, `expected unauthorized for pillar "${key}"`).toBe(
        "unauthorized",
      );
    }
  });

  it("never serves protocol content (200) to an unauthenticated caller", async () => {
    const client = buildAppNoAuth();
    const res = await client.get("/api/pillar/recover/protocol");

    expect(res.status).not.toBe(200);
    expect(res.body).not.toHaveProperty("steps");
  });

  it("returns 200 with protocol detail for an athlete user on recover", async () => {
    stubPremiumSubscription("athlete");
    const client = buildApp(makePremiumUser("athlete"));
    const res = await client.get("/api/pillar/recover/protocol");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      key: "recover",
      tier: "athlete",
      headline: expect.any(String),
      rationale: expect.any(String),
      steps: expect.any(Array),
    });
  });

  it("returns 200 for an athlete user on every pillar", async () => {
    for (const key of PILLARS) {
      stubPremiumSubscription("athlete");
      const client = buildApp(makePremiumUser("athlete"));
      const res = await client.get(`/api/pillar/${key}/protocol`);

      expect(res.status, `expected 200 for pillar "${key}"`).toBe(200);
      expect(res.body.key, `expected key to be "${key}"`).toBe(key);
    }
  });

  it("returns 200 for a longevity user on the mind pillar", async () => {
    stubPremiumSubscription("longevity");
    const client = buildApp(makePremiumUser("longevity"));
    const res = await client.get("/api/pillar/mind/protocol");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ key: "mind", tier: "longevity" });
  });

  it("returns 402 on the protocol when an athlete's subscription lapsed mid-session", async () => {
    stubLapsedSubscription();
    const client = buildApp(makePremiumUser("athlete"));
    const res = await client.get("/api/pillar/recover/protocol");

    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ error: "upgrade_required" });
  });

  it("returns 400 for an invalid pillar key even when user is premium", async () => {
    stubPremiumSubscription("athlete");
    const client = buildApp(makePremiumUser("athlete"));
    const res = await client.get("/api/pillar/invalid/protocol");

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: "invalid_pillar" });
  });
});
