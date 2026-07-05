/**
 * Unit tests: lazy store-entitlement expiry check (webhook-missed lapse).
 *
 * Goal
 * ----
 * When a RevenueCat EXPIRATION webhook is missed, the cached store entitlement
 * (`users.storeEntitlement` / `users.storeEntitlementExpiresAt`) is supposed to
 * be cleared lazily on the next authenticated request by
 * `lazyCheckStoreEntitlement`, called from `reconcileEntitlement`. These tests
 * confirm that:
 *
 *   1. A user whose `storeEntitlementExpiresAt` is in the PAST is downgraded to
 *      "free" and the cached columns are cleared (so the membership screen shows
 *      "Zahlung fehlgeschlagen" rather than the paid-tier hero).
 *   2. A user whose `storeEntitlementExpiresAt` is in the FUTURE keeps their
 *      cached tier (the entitlement stays active; columns are NOT cleared).
 *
 * Mock strategy
 * -------------
 * `@workspace/db` is stubbed at module level with vi.hoisted handles (same
 * pattern as billing.test.ts). The user fixtures carry no Stripe customer id,
 * so the Stripe reconciliation path is short-circuited and only the store
 * (RevenueCat) path runs — no `db.execute` stubbing is needed. External clients
 * are mocked so no network is required. Logger is silenced.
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

import { reconcileEntitlement } from "../billing";
import type { User } from "@workspace/db";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/**
 * A user with a cached store (RevenueCat) entitlement. No Stripe customer id,
 * so reconcileEntitlement only exercises the store path. `expiresAt` decides
 * whether the cached entitlement is still valid.
 */
function makeStoreUser(expiresAt: Date | null): User {
  return {
    id: "user-store-athlete",
    clerkUserId: "clerk-store-athlete",
    email: "store@example.com",
    name: "Store Athlete",
    role: "user",
    dateOfBirth: null,
    gender: null,
    height: null,
    timezone: null,
    country: null,
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    entitlement: "athlete",
    storeEntitlement: "athlete",
    storeEntitlementExpiresAt: expiresAt,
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

const HOUR_MS = 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

const updateSet = dbUpdateChain.set as unknown as Mock;
const updateWhere = dbUpdateChain.where as unknown as Mock;
const selectLimit = dbSelectChain.limit as unknown as Mock;

beforeEach(() => {
  dbExecuteMock.mockReset();
  updateSet.mockClear();
  updateWhere.mockClear();
  selectLimit.mockResolvedValue([]);
});

// ---------------------------------------------------------------------------
// Tests: expired store entitlement (missed EXPIRATION webhook)
// ---------------------------------------------------------------------------

describe("reconcileEntitlement — expired store entitlement", () => {
  it("returns 'free' when storeEntitlementExpiresAt is in the past", async () => {
    const user = makeStoreUser(new Date(Date.now() - HOUR_MS));

    const tier = await reconcileEntitlement(user);

    expect(tier).toBe("free");
  });

  it("clears the cached store columns on lapse", async () => {
    const user = makeStoreUser(new Date(Date.now() - HOUR_MS));

    await reconcileEntitlement(user);

    // The lazy check must clear both cached store columns.
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        storeEntitlement: null,
        storeEntitlementExpiresAt: null,
      }),
    );
  });

  it("corrects the stale 'athlete' entitlement column to 'free'", async () => {
    const user = makeStoreUser(new Date(Date.now() - HOUR_MS));

    await reconcileEntitlement(user);

    // The denormalized users.entitlement column must be written back to "free".
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ entitlement: "free" }),
    );
  });

  it("does not grant a paid tier after lapse", async () => {
    const user = makeStoreUser(new Date(Date.now() - HOUR_MS));

    const tier = await reconcileEntitlement(user);

    expect(["athlete", "longevity"]).not.toContain(tier);
  });
});

// ---------------------------------------------------------------------------
// Tests: still-valid store entitlement (future expiry respected)
// ---------------------------------------------------------------------------

describe("reconcileEntitlement — valid store entitlement", () => {
  it("returns the cached tier when storeEntitlementExpiresAt is in the future", async () => {
    const user = makeStoreUser(new Date(Date.now() + 24 * HOUR_MS));

    const tier = await reconcileEntitlement(user);

    expect(tier).toBe("athlete");
  });

  it("does not clear the cached store columns while still valid", async () => {
    const user = makeStoreUser(new Date(Date.now() + 24 * HOUR_MS));

    await reconcileEntitlement(user);

    // No update should clear the store entitlement columns.
    expect(updateSet).not.toHaveBeenCalledWith(
      expect.objectContaining({
        storeEntitlement: null,
        storeEntitlementExpiresAt: null,
      }),
    );
  });

  it("treats a null expiry as a non-expiring (lifetime) grant", async () => {
    const user = makeStoreUser(null);

    const tier = await reconcileEntitlement(user);

    expect(tier).toBe("athlete");
    expect(updateSet).not.toHaveBeenCalledWith(
      expect.objectContaining({
        storeEntitlement: null,
        storeEntitlementExpiresAt: null,
      }),
    );
  });
});
