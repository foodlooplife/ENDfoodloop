/**
 * GDPR "right to erasure" regression: confirm no analytics events slip through
 * after a user deletes their account.
 *
 * Account deletion cascade-deletes the user's consent rows (via audit_log). The
 * server analytics path (`captureServerEvent`) is consent-gated through
 * `hasConsent(userId, "anonymous_research")`, which returns false the moment no
 * granted consent row exists for the user. This test pins that contract:
 *
 *   1. With a granted `anonymous_research` consent row present, the event is
 *      submitted to PostHog (returns true, fires exactly one fetch).
 *   2. After "deleting the account" — i.e. removing the user's consent rows —
 *      the very same call returns false and fires NO fetch.
 *
 * Why we mutate `db.select` instead of hitting Postgres
 * ----------------------------------------------------
 * `consent.ts` calls the shared `db` instance from `@workspace/db`. Under the
 * node:test + tsx runner there is no working ESM module-mock hook, but ESM live
 * bindings hand every importer the SAME `db` object reference, so overriding
 * `db.select` here is observed by `hasConsent` at call time. We back it with an
 * in-memory consents store; clearing the store is exactly what account deletion
 * does to the real table. No real database connection is made.
 *
 * Run with: pnpm --filter @workspace/api-server run test
 */

import assert from "node:assert/strict";
import { test, describe, before, beforeEach } from "node:test";

const USER_ID = "00000000-0000-0000-0000-0000000000aa";

// In-memory stand-in for the `consents` table (single test user).
const consentStore: Array<{ status: string }> = [];
let fetchCalls = 0;

// Populated in `before` once the modules are dynamically imported with the
// required env in place.
let captureServerEvent: typeof import("./analytics.ts").captureServerEvent;

before(async () => {
  // A Pool is constructed at @workspace/db import time and KEY is captured at
  // analytics.ts import time, so both env vars must be set before importing.
  // The dummy DATABASE_URL only lets `new Pool` succeed; no connection is ever
  // opened because we replace db.select below.
  process.env.DATABASE_URL ||= "postgresql://localhost:5432/dummy";
  process.env.POSTHOG_API_KEY = "test-posthog-key";

  const dbMod = await import("@workspace/db");
  (dbMod.db as unknown as { select: () => unknown }).select = () => ({
    from: () => ({
      where: () => ({
        // hasConsent only reads rows[0]?.status, limited to 1.
        limit: async () => consentStore.slice(0, 1),
      }),
    }),
  });

  ({ captureServerEvent } = await import("./analytics.ts"));
});

beforeEach(() => {
  fetchCalls = 0;
  consentStore.length = 0;
  (globalThis as unknown as { fetch: () => Promise<Response> }).fetch =
    async () => {
      fetchCalls += 1;
      return new Response("ok", { status: 200 });
    };
});

describe("captureServerEvent — account-deletion erasure", () => {
  test("with granted consent: event is submitted (true, one fetch)", async () => {
    consentStore.push({ status: "granted" });

    const result = await captureServerEvent(USER_ID, "email_sent", {
      template: "receipt",
    });

    assert.equal(result, true, "event must be submitted while consent stands");
    assert.equal(fetchCalls, 1, "exactly one PostHog request must fire");
  });

  test("after account deletion (consent rows removed): nothing slips through", async () => {
    // Simulate the deletion cascade wiping the user's consent rows.
    consentStore.length = 0;

    const result = await captureServerEvent(USER_ID, "email_sent", {
      template: "receipt",
    });

    assert.equal(result, false, "no consent row => capture must return false");
    assert.equal(fetchCalls, 0, "no PostHog request may fire post-deletion");
  });

  test("a revoked (non-granted) consent row is also blocked", async () => {
    consentStore.push({ status: "revoked" });

    const result = await captureServerEvent(USER_ID, "email_sent");

    assert.equal(result, false, "revoked consent must not allow capture");
    assert.equal(fetchCalls, 0, "no PostHog request may fire when revoked");
  });
});
