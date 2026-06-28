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
