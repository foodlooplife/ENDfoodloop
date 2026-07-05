/**
 * Integration tests: Stripe `customer.subscription.deleted` webhook
 * handling and the corresponding premium-gate enforcement on
 * GET /api/coach/summary.
 *
 * Goal
 * ----
 * These tests prevent a regression where a cancelled Stripe subscription
 * leaves premium features silently unlocked. Specifically they verify:
 *
 *   1. When `customer.subscription.deleted` fires, `processWebhook` calls
 *      `reconcileEntitlementByCustomerId`, which queries the stripe schema
 *      (now showing no active subscription) and writes `entitlement = "free"`
 *      back to the users row.
 *
 *   2. GET /api/coach/summary returns HTTP 402 for a user whose subscription
 *      was just cancelled — even if their cached `entitlement` column still
 *      reads "athlete" — because `requireEntitlement` triggers a live
 *      reconciliation that finds no active subscription.
 *
 * Mock strategy
 * -------------
 * `@workspace/db` is stubbed with vi.hoisted handles following the same
 * pattern as billing-webhook.test.ts and premium-gate.test.ts:
 *
 *   - `dbExecuteMock` controls `db.execute` (used by stripeSchemaReady and
 *     activeSubscriptionForCustomer). The ordered mock responses drive which
 *     branch reconcileEntitlement takes.
 *   - `dbSelectChain.limit` resolves to the user fixture so the user lookup
 *     by stripeCustomerId succeeds.
 *   - `dbUpdateChain.set` / `dbUpdateChain.where` are the assertion surface:
 *     after the webhook the billing code must call
 *     `db.update(usersTable).set({ entitlement: "free" })`.
 *
 * `getStripeSync` is mocked to return a fake sync object whose
 * `processWebhook` resolves without error (simulates a valid signature).
 * The real entitlement reconciliation path runs unmodified.
 */

import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";

// ---------------------------------------------------------------------------
// Shared DB mock handles — declared with vi.hoisted so they're available
// inside the vi.mock factory closures that run before module resolution.
// ---------------------------------------------------------------------------

const { dbExecuteMock, dbUpdateChain, dbSelectChain, dbInsertChain, sendMailMock } =
  vi.hoisted(() => {
    const dbExecuteMock = vi.fn<() => Promise<{ rows: unknown[] }>>();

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

    const sendMailMock = vi.fn().mockResolvedValue(undefined);

    return { dbExecuteMock, dbUpdateChain, dbSelectChain, dbInsertChain, sendMailMock };
  });

// ---------------------------------------------------------------------------
// Module mocks — vi.mock is hoisted automatically before imports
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
  coachConfigTable: {},
  articleReadsTable: {},
}));

vi.mock("../stripeClient", () => ({
  isStripeConfigured: () => false,
  getUncachableStripeClient: async () => null,
  getStripeSync: async () => ({
    processWebhook: vi.fn().mockResolvedValue(undefined),
  }),
}));

vi.mock("../consent", () => ({
  hasConsentOrDefault: async () => true,
  requireConsent:
    () =>
    (
      _req: import("express").Request,
      _res: import("express").Response,
      next: import("express").NextFunction,
    ) =>
      next(),
  hasConsent: async () => false,
  CONSENT_CATALOG: [],
  LEGAL_TEXT_VERSION: "2026-01-01",
}));

vi.mock("../mail", () => ({
  sendPaymentFailedEmail: sendMailMock,
}));

vi.mock("../auth", () => ({
  requireAuth: (
    req: import("express").Request,
    res: import("express").Response,
    next: import("express").NextFunction,
  ) => {
    if (!req.dbUser) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    next();
  },
  requireRole:
    () =>
    (
      _req: import("express").Request,
      _res: import("express").Response,
      next: import("express").NextFunction,
    ) =>
      next(),
}));

vi.mock("../openaiClient", () => ({
  getCoachClient: () => null,
  COACH_MODEL: "gpt-test",
}));

vi.mock("../coach/llm", () => ({
  buildMessages: () => [],
  runCoachCompletion: async () => ({ text: "", fallback: true }),
  safetyResponse: () => "Safe response.",
}));

vi.mock("../llmLogger", () => ({
  logLlmUsage: () => {},
}));

vi.mock("@workspace/coach-core", () => ({
  classifyCoachSafety: () => "ok",
  RED_FLAG_RESPONSE: "red-flag",
  MEDICAL_RESPONSE: "medical",
}));

vi.mock("../logger", () => ({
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

import { WebhookHandlers } from "../webhookHandlers";
import type { User } from "@workspace/db";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const CUSTOMER_ID = "cus_cancelled_test";
const USER_ID = "user-stripe-cancelled";

function makeAthleteUser(overrides: Partial<User> = {}): User {
  return {
    id: USER_ID,
    clerkUserId: "clerk-stripe-1",
    email: "athlete@example.com",
    name: "Athlete User",
    role: "user",
    dateOfBirth: null,
    gender: null,
    height: null,
    timezone: null,
    country: null,
    stripeCustomerId: CUSTOMER_ID,
    stripeSubscriptionId: "sub_cancelled",
    entitlement: "athlete",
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
    ...overrides,
  };
}

/**
 * Returns a raw Buffer simulating the body Stripe sends for a
 * `customer.subscription.deleted` event. The `customer` field in
 * `data.object` is what `WebhookHandlers.processWebhook` extracts as the
 * customerId to reconcile.
 */
function makeDeletedWebhookPayload(customerId: string): Buffer {
  return Buffer.from(
    JSON.stringify({
      id: "evt_test_deleted",
      type: "customer.subscription.deleted",
      data: {
        object: {
          id: "sub_cancelled",
          object: "subscription",
          customer: customerId,
          status: "canceled",
        },
      },
    }),
    "utf8",
  );
}

/**
 * Stubs the two `db.execute` calls that reconcileEntitlement makes for a
 * user with a Stripe customer id:
 *
 *   1st call — stripeSchemaReady → schema exists
 *   2nd call — activeSubscriptionForCustomer → no active subscription
 *
 * `reconcileEntitlementByCustomerId` fetches the user via db.select, then
 * delegates to `reconcileEntitlement`, which calls stripeSchemaReady once
 * (1st execute) and then activeSubscriptionForCustomer (2nd execute).
 * Empty rows on the 2nd call means no active/trialing subscription → "free".
 */
function stubStripeSchemaReadyAndNoActiveSub() {
  dbExecuteMock
    .mockResolvedValueOnce({ rows: [{ t: "stripe.subscriptions" }] })
    .mockResolvedValueOnce({ rows: [] });
}

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

const updateSet = dbUpdateChain.set as unknown as Mock;
const updateWhere = dbUpdateChain.where as unknown as Mock;
const selectLimit = dbSelectChain.limit as unknown as Mock;
const dbUpdate = (await import("@workspace/db")).db.update as unknown as Mock;

beforeEach(() => {
  dbExecuteMock.mockReset();
  updateSet.mockClear();
  updateWhere.mockClear();
  dbUpdate.mockClear();
  selectLimit.mockReset();
  selectLimit.mockResolvedValue([]);
  sendMailMock.mockClear();
});

// ---------------------------------------------------------------------------
// Tests: customer.subscription.deleted webhook
// ---------------------------------------------------------------------------

describe("WebhookHandlers.processWebhook — customer.subscription.deleted", () => {
  it("calls reconcileEntitlementByCustomerId (db.update is triggered)", async () => {
    selectLimit.mockResolvedValue([makeAthleteUser()]);
    stubStripeSchemaReadyAndNoActiveSub();

    const payload = makeDeletedWebhookPayload(CUSTOMER_ID);
    await WebhookHandlers.processWebhook(payload, "stripe-sig");

    expect(dbUpdate).toHaveBeenCalled();
  });

  it("downgrades entitlement to 'free' when the subscription is deleted", async () => {
    selectLimit.mockResolvedValue([makeAthleteUser()]);
    stubStripeSchemaReadyAndNoActiveSub();

    const payload = makeDeletedWebhookPayload(CUSTOMER_ID);
    await WebhookHandlers.processWebhook(payload, "stripe-sig");

    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ entitlement: "free" }),
    );
  });

  it("downgrades a longevity subscriber to 'free' on deletion", async () => {
    selectLimit.mockResolvedValue([
      makeAthleteUser({ entitlement: "longevity" }),
    ]);
    stubStripeSchemaReadyAndNoActiveSub();

    const payload = makeDeletedWebhookPayload(CUSTOMER_ID);
    await WebhookHandlers.processWebhook(payload, "stripe-sig");

    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ entitlement: "free" }),
    );
  });

  it("does not trigger entitlement reconciliation for an unrelated event type", async () => {
    const payload = Buffer.from(
      JSON.stringify({
        id: "evt_test_unrelated",
        type: "payment_intent.succeeded",
        data: { object: { customer: CUSTOMER_ID } },
      }),
      "utf8",
    );

    await WebhookHandlers.processWebhook(payload, "stripe-sig");

    expect(dbUpdate).not.toHaveBeenCalled();
  });

  it("does not throw when the customer id cannot be resolved to a user", async () => {
    selectLimit.mockResolvedValue([]);
    stubStripeSchemaReadyAndNoActiveSub();

    const payload = makeDeletedWebhookPayload("cus_no_such_user");
    await expect(
      WebhookHandlers.processWebhook(payload, "stripe-sig"),
    ).resolves.toBeUndefined();

    expect(updateSet).not.toHaveBeenCalled();
  });

  it("resolves without throwing even when reconcile throws internally (non-fatal)", async () => {
    selectLimit.mockResolvedValue([makeAthleteUser()]);
    dbExecuteMock.mockRejectedValueOnce(new Error("DB connection lost"));

    const payload = makeDeletedWebhookPayload(CUSTOMER_ID);
    await expect(
      WebhookHandlers.processWebhook(payload, "stripe-sig"),
    ).resolves.toBeUndefined();
  });

  it("does not fire a payment-failed email for a subscription deletion event", async () => {
    selectLimit.mockResolvedValue([makeAthleteUser()]);
    stubStripeSchemaReadyAndNoActiveSub();

    const payload = makeDeletedWebhookPayload(CUSTOMER_ID);
    await WebhookHandlers.processWebhook(payload, "stripe-sig");

    await new Promise((r) => setTimeout(r, 20));
    expect(sendMailMock).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Tests: GET /api/coach/summary after subscription cancellation
// ---------------------------------------------------------------------------

describe("GET /api/coach/summary — 402 after subscription cancellation", () => {
  /**
   * These tests mount the real coach router and requireEntitlement middleware
   * (not mocked) and confirm the 402 gate enforces correctly when the user's
   * cached entitlement column says "athlete" but the live reconciliation finds
   * no active subscription — simulating the state immediately after a
   * `customer.subscription.deleted` webhook has been processed.
   *
   * The real reconcileEntitlement path runs; only the DB and external clients
   * are stubbed, following the same pattern as premium-gate.test.ts.
   */

  async function buildApp(user: User) {
    const { default: express } = await import("express");
    const { default: supertest } = await import("supertest");
    const { default: coachRouter } = await import("../../routes/coach");

    const app = express();
    app.use(express.json());
    app.use(
      (
        req: import("express").Request,
        _res: import("express").Response,
        next: import("express").NextFunction,
      ) => {
        req.dbUser = user;
        next();
      },
    );
    app.use("/api/coach", coachRouter);
    return supertest(app);
  }

  it("returns 402 immediately after subscription is cancelled (cached entitlement ignored)", async () => {
    selectLimit.mockResolvedValue([]);
    dbExecuteMock
      .mockResolvedValueOnce({ rows: [{ t: "stripe.subscriptions" }] })
      .mockResolvedValueOnce({ rows: [] });

    const cancelledUser = makeAthleteUser();
    const client = await buildApp(cancelledUser);
    const res = await client.get("/api/coach/summary");

    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ error: "upgrade_required" });
  });

  it("402 body includes a meaningful upgrade message for a cancelled athlete", async () => {
    selectLimit.mockResolvedValue([]);
    dbExecuteMock
      .mockResolvedValueOnce({ rows: [{ t: "stripe.subscriptions" }] })
      .mockResolvedValueOnce({ rows: [] });

    const cancelledUser = makeAthleteUser();
    const client = await buildApp(cancelledUser);
    const res = await client.get("/api/coach/summary");

    expect(res.status).toBe(402);
    expect(typeof res.body.message).toBe("string");
    expect(res.body.message.length).toBeGreaterThan(0);
  });

  it("returns 402 even when stripeCustomerId is present but subscription row is missing", async () => {
    selectLimit.mockResolvedValue([]);
    dbExecuteMock
      .mockResolvedValueOnce({ rows: [{ t: "stripe.subscriptions" }] })
      .mockResolvedValueOnce({ rows: [] });

    const cancelledUser = makeAthleteUser({
      stripeCustomerId: CUSTOMER_ID,
      stripeSubscriptionId: null,
    });
    const client = await buildApp(cancelledUser);
    const res = await client.get("/api/coach/summary");

    expect(res.status).toBe(402);
  });
});
