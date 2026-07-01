// Regression tests for the pure entitlement resolution logic.
//
// `resolveEntitlement` is the decision function extracted from
// `hooks/useEntitlement.ts`.  These tests cover every branch of that function
// with the TEST_PHASE_FREE_PLANS flag as it exists in the codebase (currently
// true), plus the signed-in server-driven paths.
//
// Also covers:
//   - resolveOfflineEntitlement (#251): offline fallback with cached tier
//   - shouldEvictOnDowngrade (#250): downgrade eviction logic
//   - Free user blocked during outage (#248)
//
// Run with: pnpm --filter @workspace/health-coach run test

import assert from "node:assert/strict";
import { test } from "node:test";

import { resolveEntitlement, resolveOfflineEntitlement, shouldEvictOnDowngrade, type ServerQueryState } from "./entitlementUtils";
import { TEST_PHASE_FREE_PLANS } from "./featureAccess";

// ── Helpers ───────────────────────────────────────────────────────────────────

function idle(): ServerQueryState {
  return { isLoading: false, isPending: false, isError: false };
}

function loading(): ServerQueryState {
  return { isLoading: true, isPending: false, isError: false };
}

function pending(): ServerQueryState {
  return { isLoading: false, isPending: true, isError: false };
}

function error(status?: number): ServerQueryState {
  return { isLoading: false, isPending: false, isError: true, errorStatus: status };
}

function success(tier: string): ServerQueryState {
  return { isLoading: false, isPending: false, isError: false, tier };
}

// ── Not signed in, no test plan ───────────────────────────────────────────────

test("not signed in, no test plan → demo (full access)", () => {
  const r = resolveEntitlement(false, "free", false, idle());
  assert.equal(r.status, "demo");
  assert.equal(r.isPremium, true);
  assert.equal(r.isDemo, true);
});

// ── Test-phase active (isTestPlan=true, TEST_PHASE_FREE_PLANS=true) ───────────
// These branches are active right now (TEST_PHASE_FREE_PLANS is true in the
// current codebase).  We verify all three tier selections behave correctly.

test(`TEST_PHASE_FREE_PLANS=${TEST_PHASE_FREE_PLANS}: not signed in + isTestPlan + selectedTier='free' → free`, () => {
  if (!TEST_PHASE_FREE_PLANS) return; // skip when flag is off
  const r = resolveEntitlement(false, "free", true, idle());
  assert.equal(r.status, "free");
  assert.equal(r.isPremium, false);
  assert.equal(r.isDemo, false);
});

test("test phase: not signed in + isTestPlan + selectedTier='athlete' → athlete", () => {
  if (!TEST_PHASE_FREE_PLANS) return;
  const r = resolveEntitlement(false, "athlete", true, idle());
  assert.equal(r.status, "athlete");
  assert.equal(r.isPremium, true);
  assert.equal(r.isDemo, false);
});

test("test phase: not signed in + isTestPlan + selectedTier='longevity' → longevity", () => {
  if (!TEST_PHASE_FREE_PLANS) return;
  const r = resolveEntitlement(false, "longevity", true, idle());
  assert.equal(r.status, "longevity");
  assert.equal(r.isPremium, true);
  assert.equal(r.isDemo, false);
});

test("test phase: not signed in + isTestPlan=false → demo (flag ignored when isTestPlan is off)", () => {
  // isTestPlan=false means the user did NOT opt in to the test plan in onboarding
  const r = resolveEntitlement(false, "athlete", false, idle());
  assert.equal(r.status, "demo");
  assert.equal(r.isPremium, true);
  assert.equal(r.isDemo, true);
});

// ── isPremium derivation for free-tier ───────────────────────────────────────

test("test phase free tier: isPremium is strictly false (gates must fire)", () => {
  if (!TEST_PHASE_FREE_PLANS) return;
  const r = resolveEntitlement(false, "free", true, idle());
  assert.equal(r.isPremium, false);
});

// ── Signed in, server loading ─────────────────────────────────────────────────

test("signed in + server loading → status=loading, isPremium=false", () => {
  const r = resolveEntitlement(true, "athlete", true, loading());
  assert.equal(r.status, "loading");
  assert.equal(r.isPremium, false);
  assert.equal(r.isDemo, false);
});

test("signed in + server pending (isPending=true) → status=loading", () => {
  const r = resolveEntitlement(true, "athlete", true, pending());
  assert.equal(r.status, "loading");
});

// ── Signed in, server error paths ────────────────────────────────────────────

test("signed in + server 402 (non-test-phase) → status=free", () => {
  // Simulate the post-launch path where TEST_PHASE_FREE_PLANS is false;
  // we can't flip the flag at runtime, but we CAN verify the error-status=402
  // branch by observing the signed-in path when isTestPlan=false.
  // In non-test-phase the isTestPlan branch is ignored.
  const r = resolveEntitlement(true, "athlete", false, error(402));
  assert.equal(r.status, "free");
  assert.equal(r.isPremium, false);
  assert.equal(r.isDemo, false);
});

test("signed in + server 500 (non-test-phase) → demo fallback (offline safe)", () => {
  const r = resolveEntitlement(true, "athlete", false, error(500));
  assert.equal(r.status, "demo");
  assert.equal(r.isPremium, true);
  assert.equal(r.isDemo, false);
});

test("signed in + server error + isTestPlan=true → use selectedTier (test-phase fallback)", () => {
  if (!TEST_PHASE_FREE_PLANS) return;
  const freeR = resolveEntitlement(true, "free", true, error(500));
  assert.equal(freeR.status, "free");
  assert.equal(freeR.isPremium, false);

  const athleteR = resolveEntitlement(true, "athlete", true, error(500));
  assert.equal(athleteR.status, "athlete");
  assert.equal(athleteR.isPremium, true);

  const longevityR = resolveEntitlement(true, "longevity", true, error(402));
  assert.equal(longevityR.status, "longevity");
  assert.equal(longevityR.isPremium, true);
});

// ── Signed in, server success ─────────────────────────────────────────────────

test("signed in + server success tier='athlete' → athlete, isPremium=true", () => {
  const r = resolveEntitlement(true, "free", false, success("athlete"));
  assert.equal(r.status, "athlete");
  assert.equal(r.isPremium, true);
  assert.equal(r.isDemo, false);
});

test("signed in + server success tier='longevity' → longevity, isPremium=true", () => {
  const r = resolveEntitlement(true, "free", false, success("longevity"));
  assert.equal(r.status, "longevity");
  assert.equal(r.isPremium, true);
});

test("signed in + server success with no tier field → defaults to 'athlete'", () => {
  const r = resolveEntitlement(true, "free", false, idle());
  // idle() has no tier; this simulates a successful response with undefined tier
  // The hook uses `q.data?.tier ?? "athlete"` — idle() has isError=false so
  // it falls through to the success branch, tier=undefined → default "athlete"
  assert.equal(r.status, "athlete");
  assert.equal(r.isPremium, true);
});

// ── resolveOfflineEntitlement (#251, #248) ────────────────────────────────────

test("offline fallback: never-premium user always gets free (never sees premium during outage)", () => {
  // #248: free users must never see premium content even when the server is down.
  assert.equal(resolveOfflineEntitlement(null, false), "free");
  assert.equal(resolveOfflineEntitlement(undefined, false), "free");
  assert.equal(resolveOfflineEntitlement("athlete", false), "free");
  assert.equal(resolveOfflineEntitlement("longevity", false), "free");
});

test("offline fallback: user with cached 'athlete' tier keeps athlete access (#251)", () => {
  assert.equal(resolveOfflineEntitlement("athlete", true), "athlete");
});

test("offline fallback: user with cached 'longevity' tier keeps longevity access", () => {
  assert.equal(resolveOfflineEntitlement("longevity", true), "longevity");
});

test("offline fallback: ever-premium user with no cached tier falls back to free", () => {
  // Edge: previously premium but somehow no cached tier — safe default is free.
  assert.equal(resolveOfflineEntitlement(null, true), "free");
  assert.equal(resolveOfflineEntitlement(undefined, true), "free");
  assert.equal(resolveOfflineEntitlement("free", true), "free");
});

test("offline fallback: free user is blocked regardless of hasEverBeenPremium flag", () => {
  // The hasEverBeenPremium flag must come from the server, not be inferred from
  // a stale cache. Even if the flag is true, a "free" cachedTier means free.
  assert.equal(resolveOfflineEntitlement("free", true), "free");
  assert.equal(resolveOfflineEntitlement("free", false), "free");
});

// ── shouldEvictOnDowngrade (#250) ─────────────────────────────────────────────

test("evict: free tier cannot access athlete screen", () => {
  assert.equal(shouldEvictOnDowngrade("athlete", "free"), true);
});

test("evict: free tier cannot access longevity screen", () => {
  assert.equal(shouldEvictOnDowngrade("longevity", "free"), true);
});

test("evict: athlete tier cannot access longevity screen", () => {
  assert.equal(shouldEvictOnDowngrade("longevity", "athlete"), true);
});

test("no eviction: athlete on athlete screen", () => {
  assert.equal(shouldEvictOnDowngrade("athlete", "athlete"), false);
});

test("no eviction: longevity on longevity screen", () => {
  assert.equal(shouldEvictOnDowngrade("longevity", "longevity"), false);
});

test("no eviction: longevity can access athlete screen", () => {
  assert.equal(shouldEvictOnDowngrade("athlete", "longevity"), false);
});

test("no eviction: demo tier passes any screen requirement (full access)", () => {
  assert.equal(shouldEvictOnDowngrade("athlete", "demo"), false);
  assert.equal(shouldEvictOnDowngrade("longevity", "demo"), false);
});

// ── Integration: resolveEntitlement + canAccessFeature ───────────────────────
// A mini end-to-end: simulates the UpgradeGate decision for a free user.

test("E2E: free test-phase user is blocked from athlete-only features", () => {
  if (!TEST_PHASE_FREE_PLANS) return;

  const { canAccessFeature } = require("./featureAccess");
  const { status, isPremium } = resolveEntitlement(false, "free", true, idle());

  // UpgradeGate checks `canAccessFeature(tier, featureKey) || isPremium`
  const tier = status; // "free"
  const athleteOnlyFeatures = [
    "recover_hrv_fingerprint",
    "move_training_calibration",
    "fuel_meal_planner",
    "mind_burnout_risk",
    "ai_coach_chat",
    "pillar_protocol_steps",
    "pillar_plan_full",
  ] as const;

  for (const key of athleteOnlyFeatures) {
    const hasAccess = canAccessFeature(tier, key) || isPremium;
    assert.equal(
      hasAccess,
      false,
      `Free user must NOT see ${key} content (canAccessFeature=${canAccessFeature(tier, key)}, isPremium=${isPremium})`,
    );
  }
});

test("E2E: athlete test-phase user can access athlete-only features", () => {
  if (!TEST_PHASE_FREE_PLANS) return;

  const { canAccessFeature } = require("./featureAccess");
  const { status, isPremium } = resolveEntitlement(false, "athlete", true, idle());

  const tier = status; // "athlete"
  const athleteFeatures = [
    "recover_hrv_fingerprint",
    "move_training_calibration",
    "fuel_meal_planner",
    "mind_burnout_risk",
    "ai_coach_chat",
    "pillar_protocol_steps",
    "pillar_plan_full",
    "score_trend_30d",
  ] as const;

  for (const key of athleteFeatures) {
    const hasAccess = canAccessFeature(tier, key) || isPremium;
    assert.equal(
      hasAccess,
      true,
      `Athlete user MUST see ${key} content`,
    );
  }
});

test("E2E: longevity test-phase user can access longevity-exclusive features", () => {
  if (!TEST_PHASE_FREE_PLANS) return;

  const { canAccessFeature } = require("./featureAccess");
  const { status, isPremium } = resolveEntitlement(false, "longevity", true, idle());

  const tier = status; // "longevity"
  const longevityFeatures = [
    "fuel_metabolism_fingerprint",
    "fuel_photo_analysis",
    "mind_dopamine_state",
    "ai_coach_roles",
    "move_run_plans",
    "corporate_dashboard",
  ] as const;

  for (const key of longevityFeatures) {
    // comingSoon features (recover_smart_alarm) are still blocked — skip them
    const { FEATURE_MATRIX } = require("./featureAccess");
    if (FEATURE_MATRIX[key]?.comingSoon) continue;
    const hasAccess = canAccessFeature(tier, key) || isPremium;
    assert.equal(
      hasAccess,
      true,
      `Longevity user MUST see ${key} content`,
    );
  }
});
