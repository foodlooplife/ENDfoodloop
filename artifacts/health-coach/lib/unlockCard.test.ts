// Regression tests for the post-upgrade "features unlocked" card decision logic.
//
// These guard the visible payoff of a completed Stripe checkout on the
// Membership screen:
//   - the card flips on only when the billing return bridge appended ?success=1,
//   - it renders for the paid tiers (athlete/longevity) but never for free,
//   - it has the right newly-unlocked feature copy per tier,
//   - the auto-dismiss delay is a stable 4s.
//
// The animation, tap-to-dismiss and timer wiring live in the Expo component and
// can't run here, so the round-trip is verified at the seams: param → showUnlock
// → render gate. See billing-return.test.ts (api-server) for the bridge half.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import { shouldArmUnlockAfterCheckout } from "./billingSync";
import {
  UNLOCK_DISMISS_MS,
  parseSuccessParam,
  shouldRenderUnlockCard,
  unlockFeaturesFor,
} from "./unlockCard";

test("parseSuccessParam: only the literal '1' counts as success", () => {
  assert.equal(parseSuccessParam("1"), true);
  assert.equal(parseSuccessParam("0"), false);
  assert.equal(parseSuccessParam("true"), false);
  assert.equal(parseSuccessParam(undefined), false);
  assert.equal(parseSuccessParam(""), false);
});

test("parseSuccessParam: normalises a string[] param (expo-router can repeat it)", () => {
  assert.equal(parseSuccessParam(["1"]), true);
  assert.equal(parseSuccessParam(["1", "1"]), true);
  assert.equal(parseSuccessParam(["0"]), false);
  assert.equal(parseSuccessParam([]), false);
});

test("shouldRenderUnlockCard: renders for athlete and longevity after success", () => {
  assert.equal(shouldRenderUnlockCard(true, "athlete"), true);
  assert.equal(shouldRenderUnlockCard(true, "longevity"), true);
});

test("shouldRenderUnlockCard: never renders for the free tier", () => {
  // Even if showUnlock somehow flips on (e.g. a stray ?success=1 with no real
  // upgrade), a "welcome to Free" card must never appear.
  assert.equal(shouldRenderUnlockCard(true, "free"), false);
});

test("shouldRenderUnlockCard: never renders before checkout succeeds", () => {
  assert.equal(shouldRenderUnlockCard(false, "athlete"), false);
  assert.equal(shouldRenderUnlockCard(false, "longevity"), false);
  assert.equal(shouldRenderUnlockCard(false, "free"), false);
});

test("unlockFeaturesFor: paid tiers list 2–3 unlocked features, free lists none", () => {
  assert.ok(unlockFeaturesFor("athlete").length >= 2);
  assert.ok(unlockFeaturesFor("longevity").length >= 2);
  assert.deepEqual(unlockFeaturesFor("free"), []);
});

test("UNLOCK_DISMISS_MS: the auto-dismiss delay is a stable 4 seconds", () => {
  assert.equal(UNLOCK_DISMISS_MS, 4000);
});

// ── End-to-end gate: "celebration only after a real successful payment" ──────
// The card appears only when BOTH halves agree: a trigger armed it AND the
// server-confirmed `currentTier` is a paid tier. There are two independent
// triggers — the ?success=1 router param and the native checkout sync path —
// and both are exercised here against the render gate. The render gate is the
// authoritative guard, so a sync failure that leaves the user on "free" never
// shows a celebration.

test("?success=1 param path: shows only for a paid tier, never for free", () => {
  const armed = parseSuccessParam("1");
  assert.equal(shouldRenderUnlockCard(armed, "athlete"), true);
  assert.equal(shouldRenderUnlockCard(armed, "longevity"), true);
  // A stray success param with no real upgrade must never pop a "welcome to
  // Free" card.
  assert.equal(shouldRenderUnlockCard(armed, "free"), false);
});

test("?success=1 param path: a non-success param never shows the card", () => {
  for (const raw of ["0", "true", "", undefined] as const) {
    const armed = parseSuccessParam(raw);
    assert.equal(shouldRenderUnlockCard(armed, "athlete"), false);
  }
});

test("native checkout path: a completed checkout + paid tier shows the card", () => {
  const armed = shouldArmUnlockAfterCheckout("success", true);
  assert.equal(shouldRenderUnlockCard(armed, "athlete"), true);
  assert.equal(shouldRenderUnlockCard(armed, "longevity"), true);
});

test("native checkout path: sync FAILED but webhook refresh gave a paid tier → still shows", () => {
  // The eager direct-Stripe sync threw; the cache refresh fallback picked up the
  // new tier from the webhook. The genuine upgrade is still celebrated.
  const armed = shouldArmUnlockAfterCheckout("success", false);
  assert.equal(shouldRenderUnlockCard(armed, "longevity"), true);
});

test("native checkout path: sync FAILED and tier still free → card stays hidden", () => {
  // Sync threw AND the webhook hasn't landed, so the server still reports free.
  // Even though the celebration is armed, the render gate keeps it hidden — no
  // premature "Willkommen bei …" before the upgrade is server-confirmed.
  const armed = shouldArmUnlockAfterCheckout("success", false);
  assert.equal(armed, true);
  assert.equal(shouldRenderUnlockCard(armed, "free"), false);
});

test("native checkout path: a cancelled/dismissed flow never shows the card", () => {
  // Even if the user already happens to be on a paid tier, cancelling a new
  // checkout must not arm — and therefore not show — the celebration.
  for (const result of ["cancel", "dismiss"] as const) {
    const armed = shouldArmUnlockAfterCheckout(result, true);
    assert.equal(armed, false);
    assert.equal(shouldRenderUnlockCard(armed, "athlete"), false);
    assert.equal(shouldRenderUnlockCard(armed, "longevity"), false);
  }
});
