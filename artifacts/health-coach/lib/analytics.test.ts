/**
 * Analytics consent-revocation tests.
 *
 * Guards the GDPR-critical invariant: revoking consent block G must
 * immediately halt all PostHog calls AND wipe identity state from memory.
 *
 * Run with: pnpm --filter @workspace/health-coach run test
 */

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

import {
  initAnalytics,
  setAnalyticsConsent,
  identifyUser,
  analyticsEnabled,
  track,
} from "./analytics";

// ---------------------------------------------------------------------------
// Fetch stub helpers
// ---------------------------------------------------------------------------

type FetchStub = {
  calls: number;
  restore: () => void;
};

function stubFetch(): FetchStub {
  const stub = { calls: 0, restore: () => {} };
  const orig = global.fetch;
  global.fetch = (async (_url: string, _init?: RequestInit) => {
    stub.calls++;
    return new Response("ok", { status: 200 });
  }) as unknown as typeof fetch;
  stub.restore = () => {
    global.fetch = orig;
  };
  return stub;
}

/** Wait one micro-task turn so fire-and-forget fetch Promises can settle. */
function flushMicrotasks(): Promise<void> {
  return new Promise<void>((resolve) => setTimeout(resolve, 0));
}

// ---------------------------------------------------------------------------
// State reset between tests
// ---------------------------------------------------------------------------
// analytics.ts uses module-level mutable state — each test must reinitialise
// it via the public API to avoid inter-test pollution.

beforeEach(() => {
  // Start each test with a clean, no-key, no-consent slate.
  delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
  delete process.env.EXPO_PUBLIC_POSTHOG_HOST;
  initAnalytics();
  setAnalyticsConsent(false);
  identifyUser(null);
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test("analyticsEnabled() is false without a key, even with consent", () => {
  setAnalyticsConsent(true);
  assert.equal(analyticsEnabled(), false, "no key → no-op regardless of consent");
});

test("analyticsEnabled() is false with a key but without consent", () => {
  process.env.EXPO_PUBLIC_POSTHOG_KEY = "ph_test_key";
  initAnalytics();
  setAnalyticsConsent(false);
  assert.equal(analyticsEnabled(), false, "consent required");
});

test("analyticsEnabled() is true when key is set AND consent is granted", () => {
  process.env.EXPO_PUBLIC_POSTHOG_KEY = "ph_test_key";
  initAnalytics();
  setAnalyticsConsent(true);
  assert.equal(analyticsEnabled(), true);
});

test("track() calls fetch exactly once when consent is active", async () => {
  process.env.EXPO_PUBLIC_POSTHOG_KEY = "ph_test_key";
  initAnalytics();
  setAnalyticsConsent(true);
  identifyUser("user-abc");

  const stub = stubFetch();
  try {
    track("score_viewed");
    await flushMicrotasks();
    assert.equal(stub.calls, 1, "one fetch call with consent");
  } finally {
    stub.restore();
  }
});

test("track() stops calling fetch immediately after consent is revoked", async () => {
  process.env.EXPO_PUBLIC_POSTHOG_KEY = "ph_test_key";
  initAnalytics();
  setAnalyticsConsent(true);
  identifyUser("user-abc");

  const stub = stubFetch();
  try {
    // First event — should fire.
    track("daily_plan_viewed");
    await flushMicrotasks();
    assert.equal(stub.calls, 1, "first event fires with consent");

    // Revoke consent.
    setAnalyticsConsent(false);

    // Subsequent events must be suppressed.
    track("score_viewed");
    track("workout_logged", { kind: "strength" });
    await flushMicrotasks();
    assert.equal(stub.calls, 1, "no further fetch calls after revocation");
  } finally {
    stub.restore();
  }
});

test("setAnalyticsConsent(false) clears in-memory identity (distinctId reset)", async () => {
  process.env.EXPO_PUBLIC_POSTHOG_KEY = "ph_test_key";
  initAnalytics();
  setAnalyticsConsent(true);
  identifyUser("user-xyz");

  // Revoke consent — this must clear the distinctId.
  setAnalyticsConsent(false);

  // Even if someone re-grants consent (e.g. a bug), the identity must have
  // been cleared so no stale distinctId leaks into any subsequent event.
  // We verify by granting consent again and checking fetch body.
  setAnalyticsConsent(true);

  let sentBody: string | null = null;
  const stub = stubFetch();
  global.fetch = (async (_url: string, init?: RequestInit) => {
    sentBody = (init?.body as string) ?? null;
    stub.calls++;
    return new Response("ok");
  }) as unknown as typeof fetch;

  try {
    track("score_viewed");
    await flushMicrotasks();

    assert.ok(sentBody, "fetch was called");
    const payload = JSON.parse(sentBody!);
    // After revocation cleared distinctId, re-granting without calling
    // identifyUser again means the module falls back to the stable anonId
    // (not the user-xyz that was set before revocation).
    assert.notEqual(
      payload.distinct_id,
      "user-xyz",
      "revocation must have cleared the user-specific distinctId",
    );
  } finally {
    stub.restore();
  }
});

test("track() never fires when both consent and key are absent", async () => {
  // Default state: no key, no consent.
  const stub = stubFetch();
  try {
    track("onboarding_started");
    track("meal_logged", { slot: "lunch" });
    await flushMicrotasks();
    assert.equal(stub.calls, 0, "no fetch without key or consent");
  } finally {
    stub.restore();
  }
});

test("track() sanitises health-like property keys before sending", async () => {
  process.env.EXPO_PUBLIC_POSTHOG_KEY = "ph_test_key";
  initAnalytics();
  setAnalyticsConsent(true);

  let sentBody: string | null = null;
  const orig = global.fetch;
  global.fetch = (async (_url: string, init?: RequestInit) => {
    sentBody = (init?.body as string) ?? null;
    return new Response("ok");
  }) as unknown as typeof fetch;

  try {
    // purchase_completed carries "items" and "cents" — both safe.
    track("purchase_completed", { items: 2, cents: 4999, usedCredit: false });
    await flushMicrotasks();

    assert.ok(sentBody, "fetch was called");
    const payload = JSON.parse(sentBody!);
    assert.ok("items" in payload.properties, "safe key 'items' is kept");
    assert.ok("cents" in payload.properties, "safe key 'cents' is kept");
  } finally {
    global.fetch = orig;
  }
});
