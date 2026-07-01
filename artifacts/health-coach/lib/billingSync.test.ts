// Regression tests for the post-billing-browser decision logic.
//
// These guard the split in app/membership.tsx (openInBrowser): after the
// checkout / customer-portal browser session closes we must run the
// direct-Stripe sync ONLY when the browser reported "success", and otherwise
// just refresh from cache. Getting this wrong either:
//   - syncs on every dismiss/cancel (wasted Stripe call on every open), or
//   - skips the sync after a real change (the plan hero shows stale data).
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  billingActionForResult,
  shouldSurfaceSyncFailure,
  MAX_SILENT_SYNC_FAILS,
  shouldArmUnlockAfterCheckout,
  CHECKOUT_TIMEOUT_MS,
  shouldShowCheckoutTimeoutUI,
  shouldResumeCheckout,
  shouldForegroundSync,
} from "./billingSync";

test("success result triggers the direct-Stripe sync", () => {
  assert.equal(billingActionForResult("success"), "sync");
});

test("cancel result only refreshes the cache (no sync)", () => {
  assert.equal(billingActionForResult("cancel"), "refresh");
});

test("dismiss result only refreshes the cache (no sync)", () => {
  assert.equal(billingActionForResult("dismiss"), "refresh");
});

test("an unexpected result type is treated as no-change (refresh only)", () => {
  assert.equal(billingActionForResult("locked"), "refresh");
  assert.equal(billingActionForResult(""), "refresh");
});

test("the two branches are mutually exclusive and independently reachable", () => {
  const sync = billingActionForResult("success");
  const refresh = billingActionForResult("dismiss");
  assert.notEqual(sync, refresh);
  // Only "success" maps to "sync"; everything else maps to "refresh".
  for (const t of ["cancel", "dismiss", "opened", "unknown"]) {
    assert.equal(billingActionForResult(t), "refresh");
  }
});

test("a few failed recovery syncs stay silent (no notice yet)", () => {
  // Transient blips below the threshold must not alarm the user.
  for (let n = 0; n < MAX_SILENT_SYNC_FAILS; n += 1) {
    assert.equal(shouldSurfaceSyncFailure(n), false);
  }
});

test("crossing the consecutive-failure threshold surfaces the notice", () => {
  assert.equal(shouldSurfaceSyncFailure(MAX_SILENT_SYNC_FAILS), true);
  assert.equal(shouldSurfaceSyncFailure(MAX_SILENT_SYNC_FAILS + 5), true);
});

test("a custom threshold is honoured", () => {
  assert.equal(shouldSurfaceSyncFailure(1, 2), false);
  assert.equal(shouldSurfaceSyncFailure(2, 2), true);
});

test("non-finite / malformed counts never surface the notice", () => {
  assert.equal(shouldSurfaceSyncFailure(Number.NaN), false);
  assert.equal(shouldSurfaceSyncFailure(Number.POSITIVE_INFINITY), false);
});

// ── shouldArmUnlockAfterCheckout ────────────────────────────────────────────
// Whether the post-checkout "features unlocked" celebration is armed after the
// browser session closes. This is the trigger half; the render gate
// shouldRenderUnlockCard (lib/unlockCard) is the authoritative visibility guard.

test("a successful checkout return arms the unlock celebration", () => {
  assert.equal(shouldArmUnlockAfterCheckout("success", true), true);
});

test("sync FAILURE after a successful checkout still arms the celebration", () => {
  // The decisive case for this task: the browser confirmed a successful payment,
  // but the eager direct-Stripe sync threw and we fell back to a cache refresh.
  // A sync error is a read hiccup, NOT a failed payment — so the celebration
  // stays armed. The render gate still hides it unless the tier is really paid.
  assert.equal(shouldArmUnlockAfterCheckout("success", false), true);
});

test("a cancelled / dismissed checkout never arms the celebration", () => {
  // Regardless of the (irrelevant) sync flag, a non-success browser result is
  // treated as "no change" and must never pop the celebration.
  for (const synced of [true, false]) {
    assert.equal(shouldArmUnlockAfterCheckout("cancel", synced), false);
    assert.equal(shouldArmUnlockAfterCheckout("dismiss", synced), false);
  }
});

test("an unexpected browser result never arms the celebration", () => {
  assert.equal(shouldArmUnlockAfterCheckout("locked", true), false);
  assert.equal(shouldArmUnlockAfterCheckout("", false), false);
});

test("arming follows the sync branch exactly (not the refresh branch)", () => {
  // The trigger condition is identical to "did we run the direct-Stripe sync?"
  for (const t of ["success", "cancel", "dismiss", "opened", ""]) {
    const armed = shouldArmUnlockAfterCheckout(t, true);
    assert.equal(armed, billingActionForResult(t) === "sync");
  }
});

// ── CHECKOUT_TIMEOUT_MS & shouldShowCheckoutTimeoutUI (#186, #252) ───────────

test("CHECKOUT_TIMEOUT_MS is 30 seconds", () => {
  assert.equal(CHECKOUT_TIMEOUT_MS, 30_000);
});

test("shouldShowCheckoutTimeoutUI: hidden before the timeout elapses", () => {
  assert.equal(shouldShowCheckoutTimeoutUI(0), false);
  assert.equal(shouldShowCheckoutTimeoutUI(15_000), false);
  assert.equal(shouldShowCheckoutTimeoutUI(29_999), false);
});

test("shouldShowCheckoutTimeoutUI: shown exactly at the timeout boundary", () => {
  assert.equal(shouldShowCheckoutTimeoutUI(30_000), true);
});

test("shouldShowCheckoutTimeoutUI: shown after the timeout has passed", () => {
  assert.equal(shouldShowCheckoutTimeoutUI(31_000), true);
  assert.equal(shouldShowCheckoutTimeoutUI(120_000), true);
});

test("shouldShowCheckoutTimeoutUI: respects a custom timeout threshold", () => {
  assert.equal(shouldShowCheckoutTimeoutUI(5_000, 10_000), false);
  assert.equal(shouldShowCheckoutTimeoutUI(10_000, 10_000), true);
});

test("shouldShowCheckoutTimeoutUI: non-finite elapsed never shows the UI", () => {
  assert.equal(shouldShowCheckoutTimeoutUI(Number.NaN), false);
  assert.equal(shouldShowCheckoutTimeoutUI(Number.POSITIVE_INFINITY), false);
});

// ── shouldResumeCheckout (#253) ────────────────────────────────────────────────

test("shouldResumeCheckout: true when a persisted sessionId is present", () => {
  assert.equal(shouldResumeCheckout("cs_test_abc123"), true);
  assert.equal(shouldResumeCheckout("cs_live_xyz789"), true);
});

test("shouldResumeCheckout: false when no sessionId is persisted", () => {
  assert.equal(shouldResumeCheckout(null), false);
  assert.equal(shouldResumeCheckout(undefined), false);
  assert.equal(shouldResumeCheckout(""), false);
  assert.equal(shouldResumeCheckout("   "), false);
});

// ── shouldForegroundSync (#185) ─────────────────────────────────────────────

test("shouldForegroundSync: true when app becomes active after being backgrounded", () => {
  assert.equal(shouldForegroundSync("active", true), true);
});

test("shouldForegroundSync: false when already active with no background transition", () => {
  assert.equal(shouldForegroundSync("active", false), false);
});

test("shouldForegroundSync: false for non-active states", () => {
  assert.equal(shouldForegroundSync("background", true), false);
  assert.equal(shouldForegroundSync("inactive", true), false);
  assert.equal(shouldForegroundSync("unknown", true), false);
});
