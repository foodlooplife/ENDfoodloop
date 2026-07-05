/**
 * Unit tests: reconcileEntitlement + requireEntitlement gate for stale entitlements.
 *
 * Goal
 * ----
 * Confirm that a user whose subscription moves to `past_due` in the Stripe
 * schema is always downgraded to "free" on the next reconciliation — even when
 * their `users.entitlement` column still carries a stale "athlete" value written
 * by an earlier successful payment cycle.
 *
 * How reconcileEntitlement works with past_due
 * --------------------------------------------
 * `activeSubscriptionForCustomer` queries the local `stripe` schema with a
 * status filter of `('active', 'trialing')` only. A `past_due` subscription
 * never appears in that result set, so `stripeTier` stays "free". The
 * `storeEntitlement` path is short-circuited when `storeEntitlement` is null.
 * The effective tier ("free") differs from the stale row value ("athlete"), so
 * `reconcileEntitlement` writes the correction back to `users` and returns "free".
 *
 * Mock strategy
 * -------------
 * We stub `@workspace/db` at module level with vi.hoisted handles (same pattern
 * as the route integration tests). External clients (Stripe live API,
 * RevenueCat) are mocked so no network is needed. Logger is silenced.
 */

import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// Shared DB mock handles — declared with vi.hoisted so they're available
// inside the vi.mock factory closures that run before module resolution.
// ---------------------------------------------------------------------------

const { dbExecuteMock, dbUpdateChain, dbSelectChain, dbInsertChain } =
  vi.hoisted(() => {
    const dbExecuteMock = vi.fn<() => Promise<{ rows: unknown[] }>>();

    const dbUpdateChain = {
      set: vi.fn().mockReturnThis() as unknown as { set: unknown; where: unknown },
      where: vi.fn().mockResolvedValue(undefined) as unknown as { set: unknown; where: unknown },
    };

    const dbInsertChain = {
      values: vi.fn().mockResolvedValue(undefined) as unknown as {
        values: unknown;
        onConflictDoUpdate: unknown;
        returning: unknown;
      },
      onConflictDoUpdate: vi.fn().mockReturnThis() as unknown as {
        values: unknown;
        onConflictDoUpdate: unknown;
        returning: unknown;
      },
      returning: vi.fn().mockResolvedValue([]) as unknown as {
        values: unknown;
        onConflictDoUpdate: unknown;
        returning: unknown;
      },
    };

    const dbSelectChain = {
      from: vi.fn().mockReturnThis() as unknown as {
        from: unknown;
        where: unknown;
        limit: unknown;
      },
      where: vi.fn().mockReturnThis() as unknown as {
        from: unknown;
        where: unknown;
        limit: unknown;
      },
      limit: vi.fn().mockResolvedValue([]) as unknown as {
        from: unknown;
        where: unknown;
        limit: unknown;
      },
    };

    return { dbExecuteMock, dbUpdateChain, dbSelectChain, dbInsertChain };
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

vi.mock("./stripeClient", () => ({
  isStripeConfigured: () => false,
  getUncachableStripeClient: async () => null,
}));

vi.mock("./revenueCatClient", () => ({
  getSubscriberInfo: async () => null,
  resolveRCTier: () => "free",
}));

vi.mock("./logger", () => ({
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
// Imports after mocks
// ---------------------------------------------------------------------------

import { reconcileEntitlement, reconcileEntitlementFromStripe, requireEntitlement } from "./billing";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

type EntitlementTier = "free" | "athlete" | "longevity";

/**
 * A user whose DB row carries a stale "athlete" entitlement — as would happen
 * when a previously active subscription transitions to past_due between
 * reconciliation cycles.
 */
function makeStaleAthleteUser() {
  return {
    id: "user-stale-athlete",
    clerkUserId: "clerk-stale-athlete",
    email: "stale@example.com",
    name: "Stale Athlete",
    entitlement: "athlete" as EntitlementTier,
    role: "user" as const,
    dateOfBirth: null,
    gender: null,
    height: null,
    timezone: null,
    country: null,
    stripeCustomerId: "cus_past_due",
    stripeSubscriptionId: "sub_past_due",
    storeEntitlement: null,
    storeEntitlementExpiresAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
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
 * Configures dbExecuteMock so that reconcileEntitlement sees:
 *   1st call — stripeSchemaReady → the stripe schema exists
 *   2nd call — activeSubscriptionForCustomer → empty (past_due is excluded by
 *              the query's status filter: only 'active' and 'trialing' qualify)
 *
 * This is the core of the test: the SQL query deliberately excludes past_due
 * rows, so stripeTier stays "free" regardless of what was stored before.
 */
function stubPastDueSubscription() {
  dbExecuteMock
    .mockResolvedValueOnce({ rows: [{ t: "stripe.subscriptions" }] }) // stripeSchemaReady
    .mockResolvedValueOnce({ rows: [] }); // activeSubscriptionForCustomer → no active/trialing row
}

/**
 * A user with an active Stripe subscription that has been set to cancel at the
 * end of the current period (`cancel_at_period_end: true`). Their DB row still
 * carries the "athlete" entitlement they paid for.
 */
function makeCancellingAthleteUser() {
  return {
    id: "user-cancelling-athlete",
    clerkUserId: "clerk-cancelling-athlete",
    email: "cancelling@example.com",
    name: "Cancelling Athlete",
    entitlement: "athlete" as EntitlementTier,
    role: "user" as const,
    dateOfBirth: null,
    gender: null,
    height: null,
    timezone: null,
    country: null,
    stripeCustomerId: "cus_cancelling",
    stripeSubscriptionId: "sub_cancelling",
    storeEntitlement: null,
    storeEntitlementExpiresAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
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
 * Stubs dbExecuteMock for reconcileEntitlement seeing a single active
 * subscription row that is flagged `cancel_at_period_end: true`, with the
 * supplied `current_period_end` (unix seconds).
 *
 *   1st call — stripeSchemaReady → the stripe schema exists
 *   2nd call — activeSubscriptionForCustomer → the cancelling row
 */
function stubCancellingSubscription(currentPeriodEndSeconds: number) {
  dbExecuteMock
    .mockResolvedValueOnce({ rows: [{ t: "stripe.subscriptions" }] }) // stripeSchemaReady
    .mockResolvedValueOnce({
      rows: [
        {
          subscription_id: "sub_cancelling",
          status: "active",
          current_period_end: currentPeriodEndSeconds,
          cancel_at_period_end: true,
          price_id: "price_athlete",
          unit_amount: 1990,
          currency: "eur",
          tier: "athlete",
        },
      ],
    });
}

const NOW_SECONDS = Math.floor(Date.now() / 1000);
const ONE_DAY = 24 * 60 * 60;

// ---------------------------------------------------------------------------
// Explicit mock cast handles (avoids implicit any on self-referential chains)
// ---------------------------------------------------------------------------

const updateSet = dbUpdateChain.set as unknown as Mock;
const selectLimit = dbSelectChain.limit as unknown as Mock;

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

beforeEach(() => {
  dbExecuteMock.mockReset();
  selectLimit.mockResolvedValue([]);
});

// ---------------------------------------------------------------------------
// Tests: reconcileEntitlement with a past_due subscription
// ---------------------------------------------------------------------------

describe("reconcileEntitlement — past_due subscription", () => {
  it("returns 'free' when the only subscription row is past_due", async () => {
    stubPastDueSubscription();
    const user = makeStaleAthleteUser();

    const tier = await reconcileEntitlement(user);

    expect(tier).toBe("free");
  });

  it("overwrites the stale 'athlete' DB value with 'free'", async () => {
    stubPastDueSubscription();
    const user = makeStaleAthleteUser();

    await reconcileEntitlement(user);

    // db.update must have been called to correct the stale entitlement column
    const { db } = await import("@workspace/db");
    expect(db.update).toHaveBeenCalled();
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ entitlement: "free" }),
    );
  });

  it("does not grant access to athlete features after past_due", async () => {
    stubPastDueSubscription();
    const user = makeStaleAthleteUser();

    const tier = await reconcileEntitlement(user);

    // Must not pass an "athlete" or "longevity" gate
    expect(["athlete", "longevity"]).not.toContain(tier);
  });
});

// ---------------------------------------------------------------------------
// Tests: requireEntitlement middleware with a past_due subscription
// ---------------------------------------------------------------------------

describe("requireEntitlement('athlete') — past_due subscription", () => {
  function buildApp(
    user: ReturnType<typeof makeStaleAthleteUser>,
    requiredTier: EntitlementTier,
  ) {
    const app = express();
    app.use(express.json());

    // Inject the user the way requireAuth would on a real request
    app.use((req: Request, _res: Response, next: NextFunction) => {
      req.dbUser = user;
      next();
    });

    // Mount the gate under test, followed by a 200 sentinel
    app.get(
      "/premium",
      requireEntitlement(requiredTier),
      (_req: Request, res: Response) => {
        res.json({ ok: true });
      },
    );

    return supertest(app);
  }

  it("returns 402 for a user whose subscription is past_due", async () => {
    stubPastDueSubscription();
    const client = buildApp(makeStaleAthleteUser(), "athlete");

    const res = await client.get("/premium");

    expect(res.status).toBe(402);
  });

  it("response body signals upgrade_required for past_due user", async () => {
    stubPastDueSubscription();
    const client = buildApp(makeStaleAthleteUser(), "athlete");

    const res = await client.get("/premium");

    expect(res.body).toMatchObject({ error: "upgrade_required" });
    expect(typeof res.body.message).toBe("string");
  });

  it("stale 'athlete' value in DB does not pass the gate", async () => {
    // The user object starts with entitlement: "athlete" (stale DB value).
    // reconcileEntitlement must reconcile it to "free" before the gate runs.
    stubPastDueSubscription();
    const user = makeStaleAthleteUser();
    // Extra safety: assert the fixture's starting state is "athlete"
    expect(user.entitlement).toBe("athlete");

    const client = buildApp(user, "athlete");
    const res = await client.get("/premium");

    // Despite the stale DB value, the gate must reject the request
    expect(res.status).toBe(402);
    expect(res.body.error).toBe("upgrade_required");
  });

  it("does not reach the protected handler for a past_due user", async () => {
    stubPastDueSubscription();
    const client = buildApp(makeStaleAthleteUser(), "athlete");

    const res = await client.get("/premium");

    // The sentinel 200 with { ok: true } must never be sent
    expect(res.status).not.toBe(200);
    expect(res.body.ok).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Tests: reconcileEntitlement with a cancel_at_period_end subscription
//
// A user who cancels but still has `cancel_at_period_end: true` keeps access
// until `current_period_end` passes. The grace period must stay OPEN while the
// period end is in the future and CLOSE once it lapses — even if the Stripe
// `customer.subscription.deleted` webhook is delayed and the synced row is
// still flagged `active`.
// ---------------------------------------------------------------------------

describe("reconcileEntitlement — cancel_at_period_end (grace period)", () => {
  it("keeps the subscribed tier while current_period_end is in the future", async () => {
    stubCancellingSubscription(NOW_SECONDS + 5 * ONE_DAY);

    const tier = await reconcileEntitlement(makeCancellingAthleteUser());

    expect(tier).toBe("athlete");
  });

  it("downgrades to 'free' once current_period_end has passed", async () => {
    stubCancellingSubscription(NOW_SECONDS - ONE_DAY);

    const tier = await reconcileEntitlement(makeCancellingAthleteUser());

    expect(tier).toBe("free");
  });

  it("writes the 'free' correction back when the grace period lapses", async () => {
    stubCancellingSubscription(NOW_SECONDS - ONE_DAY);

    await reconcileEntitlement(makeCancellingAthleteUser());

    const { db } = await import("@workspace/db");
    expect(db.update).toHaveBeenCalled();
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ entitlement: "free" }),
    );
  });
});

// ---------------------------------------------------------------------------
// Tests: requireEntitlement middleware with a cancel_at_period_end subscription
// ---------------------------------------------------------------------------

describe("requireEntitlement('athlete') — cancel_at_period_end (grace period)", () => {
  function buildApp(
    user: ReturnType<typeof makeCancellingAthleteUser>,
    requiredTier: EntitlementTier,
  ) {
    const app = express();
    app.use(express.json());

    app.use((req: Request, _res: Response, next: NextFunction) => {
      req.dbUser = user;
      next();
    });

    app.get(
      "/premium",
      requireEntitlement(requiredTier),
      (_req: Request, res: Response) => {
        res.json({ ok: true });
      },
    );

    return supertest(app);
  }

  it("returns 200 while still inside the grace period", async () => {
    stubCancellingSubscription(NOW_SECONDS + 5 * ONE_DAY);
    const client = buildApp(makeCancellingAthleteUser(), "athlete");

    const res = await client.get("/premium");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true });
  });

  it("returns 402 once the grace period has lapsed", async () => {
    stubCancellingSubscription(NOW_SECONDS - ONE_DAY);
    const client = buildApp(makeCancellingAthleteUser(), "athlete");

    const res = await client.get("/premium");

    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ error: "upgrade_required" });
  });
});

// ---------------------------------------------------------------------------
// Tests: lazy store-entitlement expiry (missed RevenueCat EXPIRATION webhook)
// ---------------------------------------------------------------------------

/**
 * A user whose cached RevenueCat store entitlement has lapsed: the tier is
 * still "athlete" but `storeEntitlementExpiresAt` is in the past — exactly the
 * state left behind when the EXPIRATION webhook was never delivered. No Stripe
 * customer, so the only entitlement source is the (expired) store cache.
 */
function makeExpiredStoreUser() {
  return {
    id: "user-expired-store",
    clerkUserId: "clerk-expired-store",
    email: "expired@example.com",
    name: "Expired Store",
    entitlement: "athlete" as EntitlementTier,
    role: "user" as const,
    dateOfBirth: null,
    gender: null,
    height: null,
    timezone: null,
    country: null,
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    storeEntitlement: "athlete" as EntitlementTier,
    storeEntitlementExpiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000), // yesterday
    createdAt: new Date(),
    updatedAt: new Date(),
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

describe("reconcileEntitlement — expired store entitlement (missed webhook)", () => {
  it("returns 'free' when storeEntitlementExpiresAt is in the past", async () => {
    const user = makeExpiredStoreUser();

    const tier = await reconcileEntitlement(user);

    expect(tier).toBe("free");
  });

  it("clears the stale cached store entitlement columns", async () => {
    const user = makeExpiredStoreUser();

    await reconcileEntitlement(user);

    // The lazy expiry check must wipe the cached store columns so a missed
    // webhook can never keep the user premium indefinitely.
    const { db } = await import("@workspace/db");
    expect(db.update).toHaveBeenCalled();
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        storeEntitlement: null,
        storeEntitlementExpiresAt: null,
      }),
    );
  });
});

describe("requireEntitlement('athlete') — expired store entitlement", () => {
  it("returns 402 despite a stale 'athlete' store cache", async () => {
    const user = makeExpiredStoreUser();

    const app = express();
    app.use(express.json());
    app.use((req: Request, _res: Response, next: NextFunction) => {
      req.dbUser = user;
      next();
    });
    app.get(
      "/premium",
      requireEntitlement("athlete"),
      (_req: Request, res: Response) => {
        res.json({ ok: true });
      },
    );

    const res = await supertest(app).get("/premium");

    expect(res.status).toBe(402);
    expect(res.body.error).toBe("upgrade_required");
  });
});

// ---------------------------------------------------------------------------
// Fixtures: demo account + active trial
// ---------------------------------------------------------------------------

function makeDemoUser() {
  return {
    id: "user-demo",
    clerkUserId: "clerk-demo",
    email: "demo@example.com",
    name: "Demo User",
    entitlement: "free" as EntitlementTier,
    role: "user" as const,
    dateOfBirth: null,
    gender: null,
    height: null,
    timezone: null,
    country: null,
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    storeEntitlement: null,
    storeEntitlementExpiresAt: null,
    createdAt: new Date(),
    isDemoAccount: true,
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

function makeActiveTrialUser() {
  return {
    id: "user-trial",
    clerkUserId: "clerk-trial",
    email: "trial@example.com",
    name: "Trial User",
    entitlement: "free" as EntitlementTier,
    role: "user" as const,
    dateOfBirth: null,
    gender: null,
    height: null,
    timezone: null,
    country: null,
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    storeEntitlement: null,
    storeEntitlementExpiresAt: null,
    createdAt: new Date(),
    isDemoAccount: false,
    trialTier: "athlete",
    trialEndsAt: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000), // 6 days from now
    demoExpiresAt: null,
    savedPaymentMethod: null,
    billingAddress: null,
    username: null,
    isVerified: false,
    publicPostingEnabled: false,
    isSuspended: false,
  };
}

function makeExpiredTrialUser() {
  return {
    ...makeActiveTrialUser(),
    id: "user-trial-expired",
    clerkUserId: "clerk-trial-expired",
    trialEndsAt: new Date(Date.now() - 60 * 1000), // 1 minute ago
  };
}

// ---------------------------------------------------------------------------
// Tests: demo account — reconcileEntitlement
// ---------------------------------------------------------------------------

describe("reconcileEntitlement — demo account", () => {
  it("returns 'demo' for a demo user regardless of Stripe", async () => {
    const user = makeDemoUser();

    const tier = await reconcileEntitlement(user);

    expect(tier).toBe("demo");
  });

  it("writes 'demo' to the DB row when it was stale", async () => {
    const user = makeDemoUser();

    await reconcileEntitlement(user);

    const { db } = await import("@workspace/db");
    expect(db.update).toHaveBeenCalled();
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ entitlement: "demo" }),
    );
  });
});

// ---------------------------------------------------------------------------
// Tests: demo account — reconcileEntitlementFromStripe (sync path)
// ---------------------------------------------------------------------------

describe("reconcileEntitlementFromStripe — demo account", () => {
  it("short-circuits before calling Stripe and returns 'demo'", async () => {
    const user = makeDemoUser();

    const tier = await reconcileEntitlementFromStripe(user);

    expect(tier).toBe("demo");
  });

  it("does not attempt live Stripe API calls for demo users", async () => {
    const user = makeDemoUser();

    await reconcileEntitlementFromStripe(user);

    // stripeSchemaReady / activeSubscriptionForCustomer would use dbExecuteMock
    // — it must NOT have been called for the demo short-circuit path.
    expect(dbExecuteMock).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Tests: active trial — reconcileEntitlement
// ---------------------------------------------------------------------------

describe("reconcileEntitlement — active trial", () => {
  it("returns the trial tier when trial is active and Stripe is empty", async () => {
    const user = makeActiveTrialUser();

    const tier = await reconcileEntitlement(user);

    expect(tier).toBe("athlete");
  });

  it("returns 'free' when trial has expired", async () => {
    const user = makeExpiredTrialUser();

    const tier = await reconcileEntitlement(user);

    expect(tier).toBe("free");
  });
});

// ---------------------------------------------------------------------------
// Tests: active trial — reconcileEntitlementFromStripe (sync path)
// ---------------------------------------------------------------------------

describe("reconcileEntitlementFromStripe — active trial preserved during sync", () => {
  it("falls back to reconcileEntitlement (preserves trial) when Stripe is not configured", async () => {
    // isStripeConfigured() is mocked to return false and user has no stripeCustomerId,
    // so reconcileEntitlementFromStripe delegates to reconcileEntitlement which
    // picks up the active trial.
    const user = makeActiveTrialUser();

    const tier = await reconcileEntitlementFromStripe(user);

    expect(tier).toBe("athlete");
  });
});
