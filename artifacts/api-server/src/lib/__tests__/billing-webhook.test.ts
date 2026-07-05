/**
 * Unit tests: eager RevenueCat webhook handling (`handleRevenueCatWebhook`).
 *
 * Goal
 * ----
 * Task #219 covered the *lazy* expiry path (a missed EXPIRATION webhook caught
 * on the next request). These tests cover the *eager* path — the webhook
 * handler reacting to live RevenueCat events so a refunded or cancelled user
 * loses paid access immediately. They confirm that:
 *
 *   1. Grant events (INITIAL_PURCHASE / RENEWAL) write the correct tier + expiry
 *      to the cached store columns.
 *   2. CANCELLATION updates only the expiry (the entitlement stays set until the
 *      cutoff so the grace period ends correctly).
 *   3. Revoke events (REFUND / EXPIRATION / SUBSCRIBER_DELETED) clear both
 *      cached store columns immediately.
 *   4. An unknown app_user_id is skipped without throwing or mutating any data.
 *
 * Mock strategy
 * -------------
 * `@workspace/db` is stubbed at module level with vi.hoisted handles (same
 * pattern as billing-expiry.test.ts). The user lookup goes through
 * `db.select().from().where().limit()`, so `selectLimit` decides whether the
 * handler finds a matching user. Grant / cancel / revoke writes go through
 * `db.update().set().where()`, so `updateSet` is the assertion surface.
 */

import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";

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

vi.mock("../stripeClient", () => ({
  isStripeConfigured: () => false,
  getUncachableStripeClient: async () => null,
}));

vi.mock("../revenueCatClient", () => ({
  getSubscriberInfo: async () => null,
  resolveRCTier: () => "free",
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

import { handleRevenueCatWebhook } from "../billing";
import type { User, EntitlementTier } from "@workspace/db";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const USER_ID = "user-rc-1";

/**
 * A user that the webhook handler will resolve by `app_user_id`. `entitlement`
 * / `storeEntitlement` reflect the state BEFORE the webhook is applied.
 */
function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: USER_ID,
    clerkUserId: "clerk-rc-1",
    email: "rc@example.com",
    name: "RC User",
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
    ...overrides,
  };
}

interface RCEvent {
  type: string;
  app_user_id: string;
  entitlement_ids?: string[] | null;
  entitlement_id?: string | null;
  expiration_at_ms?: number | null;
}

function webhookBody(event: RCEvent) {
  return { api_version: "1.0", event };
}

const HOUR_MS = 60 * 60 * 1000;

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
});

// ---------------------------------------------------------------------------
// Grant events
// ---------------------------------------------------------------------------

describe("handleRevenueCatWebhook — grant events", () => {
  it("INITIAL_PURCHASE writes the correct tier + expiry", async () => {
    selectLimit.mockResolvedValue([makeUser()]);
    const expiry = Date.now() + 30 * 24 * HOUR_MS;

    await handleRevenueCatWebhook(
      webhookBody({
        type: "INITIAL_PURCHASE",
        app_user_id: USER_ID,
        entitlement_ids: ["athlete"],
        expiration_at_ms: expiry,
      }),
    );

    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        storeEntitlement: "athlete",
        storeEntitlementExpiresAt: new Date(expiry),
      }),
    );
  });

  it("RENEWAL writes the renewed expiry for the granted tier", async () => {
    selectLimit.mockResolvedValue([
      makeUser({ entitlement: "longevity", storeEntitlement: "longevity" }),
    ]);
    const expiry = Date.now() + 31 * 24 * HOUR_MS;

    await handleRevenueCatWebhook(
      webhookBody({
        type: "RENEWAL",
        app_user_id: USER_ID,
        entitlement_ids: ["longevity"],
        expiration_at_ms: expiry,
      }),
    );

    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        storeEntitlement: "longevity",
        storeEntitlementExpiresAt: new Date(expiry),
      }),
    );
  });

  it("picks the highest-ranked tier when several entitlements are present", async () => {
    selectLimit.mockResolvedValue([makeUser()]);

    await handleRevenueCatWebhook(
      webhookBody({
        type: "INITIAL_PURCHASE",
        app_user_id: USER_ID,
        entitlement_ids: ["athlete", "longevity"],
        expiration_at_ms: Date.now() + HOUR_MS,
      }),
    );

    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ storeEntitlement: "longevity" }),
    );
  });

  it("skips a grant with no recognised tier without clearing existing access", async () => {
    selectLimit.mockResolvedValue([
      makeUser({ entitlement: "athlete", storeEntitlement: "athlete" }),
    ]);

    await handleRevenueCatWebhook(
      webhookBody({
        type: "INITIAL_PURCHASE",
        app_user_id: USER_ID,
        entitlement_ids: ["unknown_entitlement"],
        expiration_at_ms: Date.now() + HOUR_MS,
      }),
    );

    expect(updateSet).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Cancellation: expiry updated, entitlement kept until cutoff
// ---------------------------------------------------------------------------

describe("handleRevenueCatWebhook — CANCELLATION", () => {
  it("updates only the expiry and keeps the entitlement set", async () => {
    selectLimit.mockResolvedValue([
      makeUser({
        entitlement: "athlete",
        storeEntitlement: "athlete",
        storeEntitlementExpiresAt: new Date(Date.now() + 10 * 24 * HOUR_MS),
      }),
    ]);
    const cutoff = Date.now() + 5 * 24 * HOUR_MS;

    await handleRevenueCatWebhook(
      webhookBody({
        type: "CANCELLATION",
        app_user_id: USER_ID,
        entitlement_ids: ["athlete"],
        expiration_at_ms: cutoff,
      }),
    );

    // Expiry is rewritten so the grace period ends at the cutoff...
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        storeEntitlementExpiresAt: new Date(cutoff),
      }),
    );
    // ...but the entitlement itself is NOT cleared (access stays until cutoff).
    expect(updateSet).not.toHaveBeenCalledWith(
      expect.objectContaining({ storeEntitlement: null }),
    );
  });

  it("does nothing when the user has no store entitlement to cancel", async () => {
    selectLimit.mockResolvedValue([makeUser({ storeEntitlement: null })]);

    await handleRevenueCatWebhook(
      webhookBody({
        type: "CANCELLATION",
        app_user_id: USER_ID,
        entitlement_ids: ["athlete"],
        expiration_at_ms: Date.now() + HOUR_MS,
      }),
    );

    expect(updateSet).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Revoke events: store columns cleared immediately
// ---------------------------------------------------------------------------

describe("handleRevenueCatWebhook — revoke events", () => {
  const revokeTypes = ["REFUND", "EXPIRATION", "SUBSCRIBER_DELETED"] as const;

  for (const type of revokeTypes) {
    it(`${type} clears both cached store columns`, async () => {
      selectLimit.mockResolvedValue([
        makeUser({
          entitlement: "athlete",
          storeEntitlement: "athlete",
          storeEntitlementExpiresAt: new Date(Date.now() + 10 * 24 * HOUR_MS),
        }),
      ]);

      await handleRevenueCatWebhook(
        webhookBody({
          type,
          app_user_id: USER_ID,
          entitlement_ids: ["athlete"],
        }),
      );

      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          storeEntitlement: null,
          storeEntitlementExpiresAt: null,
        }),
      );
    });
  }

  it("revokes even when the event carries no entitlement ids", async () => {
    selectLimit.mockResolvedValue([
      makeUser({ entitlement: "longevity", storeEntitlement: "longevity" }),
    ]);

    await handleRevenueCatWebhook(
      webhookBody({ type: "REFUND", app_user_id: USER_ID }),
    );

    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        storeEntitlement: null,
        storeEntitlementExpiresAt: null,
      }),
    );
  });
});

// ---------------------------------------------------------------------------
// Unknown / missing user: skipped without throwing or mutating data
// ---------------------------------------------------------------------------

describe("handleRevenueCatWebhook — unknown user", () => {
  it("skips an unrecognised app_user_id without throwing or writing", async () => {
    selectLimit.mockResolvedValue([]); // no matching user

    await expect(
      handleRevenueCatWebhook(
        webhookBody({
          type: "REFUND",
          app_user_id: "does-not-exist",
          entitlement_ids: ["athlete"],
        }),
      ),
    ).resolves.toBeUndefined();

    expect(dbUpdate).not.toHaveBeenCalled();
    expect(updateSet).not.toHaveBeenCalled();
  });

  it("returns silently when the body carries no event", async () => {
    await expect(
      handleRevenueCatWebhook({ api_version: "1.0" }),
    ).resolves.toBeUndefined();

    expect(dbUpdate).not.toHaveBeenCalled();
  });
});
