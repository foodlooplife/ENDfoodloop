// Regression tests for the central feature-access gate.
//
// canAccessFeature(tier, key) is the single source of truth for plan gating.
// These tests lock in the contract so a FEATURE_MATRIX typo can never
// silently open a premium feature to Free users.
//
// Run with: pnpm --filter @workspace/health-coach run test

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  canAccessFeature,
  FEATURE_MATRIX,
  featuresForTier,
  upgradeFeatures,
  type EntitlementTier,
  type FeatureKey,
} from "./featureAccess";

// ── Helpers ──────────────────────────────────────────────────────────────────

const ALL_KEYS = Object.keys(FEATURE_MATRIX) as FeatureKey[];
const ALL_TIERS: EntitlementTier[] = ["free", "athlete", "longevity", "demo"];

/** Features that are free-tier only (requiredTier null, includes "free" in tiers). */
const FREE_FEATURES = ALL_KEYS.filter((k) => FEATURE_MATRIX[k].tiers.includes("free"));

/** Features exclusive to Athlete tier or above (requiredTier = "athlete"). */
const ATHLETE_ONLY_FEATURES = ALL_KEYS.filter(
  (k) => FEATURE_MATRIX[k].requiredTier === "athlete",
);

/** Features exclusive to Longevity tier (requiredTier = "longevity"). */
const LONGEVITY_ONLY_FEATURES = ALL_KEYS.filter(
  (k) => FEATURE_MATRIX[k].requiredTier === "longevity",
);

// ── demo tier: unrestricted pass-through ─────────────────────────────────────

test("demo tier: can access every feature without exception", () => {
  for (const key of ALL_KEYS) {
    assert.equal(
      canAccessFeature("demo", key),
      true,
      `demo should have access to ${key}`,
    );
  }
});

// ── free tier: only free-tier features are accessible ────────────────────────

test("free tier: can access all free-tier features", () => {
  for (const key of FREE_FEATURES) {
    assert.equal(
      canAccessFeature("free", key),
      true,
      `free should have access to ${key}`,
    );
  }
});

test("free tier: cannot access athlete-only features", () => {
  for (const key of ATHLETE_ONLY_FEATURES) {
    const feature = FEATURE_MATRIX[key];
    // comingSoon features are gated for everyone — still shouldn't leak to free
    assert.equal(
      canAccessFeature("free", key),
      false,
      `free must NOT access athlete-only feature ${key} (comingSoon=${feature.comingSoon})`,
    );
  }
});

test("free tier: cannot access longevity-only features", () => {
  for (const key of LONGEVITY_ONLY_FEATURES) {
    assert.equal(
      canAccessFeature("free", key),
      false,
      `free must NOT access longevity-only feature ${key}`,
    );
  }
});

// Explicit spot-checks for every premium pillar feature that must be gated
test("free tier: pillar premium features are all blocked", () => {
  const premiumPillarFeatures: FeatureKey[] = [
    "recover_hrv_fingerprint",
    "recover_sleep_root_cause",
    "recover_wind_down",
    "recover_smart_alarm",
    "move_training_calibration",
    "move_injury_risk",
    "move_vo2max",
    "move_run_plans",
    "fuel_meal_planner",
    "fuel_metabolism_fingerprint",
    "fuel_barcode_scan",
    "fuel_photo_analysis",
    "fuel_chrono_nutrition",
    "mind_burnout_risk",
    "mind_cognitive_forecast",
    "mind_dopamine_state",
    "ai_coach_chat",
    "ai_coach_daily_plan",
    "ai_coach_weekly_review",
    "ai_coach_roles",
    "pillar_protocol_steps",
    "pillar_plan_full",
    "score_trend_30d",
    "score_trend_90d",
    "corporate_dashboard",
  ];
  for (const key of premiumPillarFeatures) {
    assert.equal(
      canAccessFeature("free", key),
      false,
      `free must NOT access ${key}`,
    );
  }
});

// ── athlete tier ─────────────────────────────────────────────────────────────

test("athlete tier: can access free + athlete features", () => {
  const athleteFeatures = ALL_KEYS.filter(
    (k) => !FEATURE_MATRIX[k].comingSoon && FEATURE_MATRIX[k].tiers.includes("athlete"),
  );
  for (const key of athleteFeatures) {
    assert.equal(
      canAccessFeature("athlete", key),
      true,
      `athlete should have access to ${key}`,
    );
  }
});

test("athlete tier: cannot access longevity-only features", () => {
  for (const key of LONGEVITY_ONLY_FEATURES) {
    assert.equal(
      canAccessFeature("athlete", key),
      false,
      `athlete must NOT access longevity-only feature ${key}`,
    );
  }
});

test("athlete tier: comingSoon features are blocked", () => {
  const comingSoonKeys = ALL_KEYS.filter((k) => FEATURE_MATRIX[k].comingSoon);
  for (const key of comingSoonKeys) {
    assert.equal(
      canAccessFeature("athlete", key),
      false,
      `comingSoon feature ${key} must be blocked for athlete`,
    );
  }
});

// ── longevity tier ────────────────────────────────────────────────────────────

test("longevity tier: can access all non-comingSoon features", () => {
  const available = ALL_KEYS.filter((k) => !FEATURE_MATRIX[k].comingSoon);
  for (const key of available) {
    assert.equal(
      canAccessFeature("longevity", key),
      true,
      `longevity should have access to ${key}`,
    );
  }
});

test("longevity tier: comingSoon features are blocked even at top tier", () => {
  const comingSoonKeys = ALL_KEYS.filter((k) => FEATURE_MATRIX[k].comingSoon);
  for (const key of comingSoonKeys) {
    assert.equal(
      canAccessFeature("longevity", key),
      false,
      `comingSoon feature ${key} must be blocked for longevity`,
    );
  }
});

// ── FEATURE_MATRIX integrity ─────────────────────────────────────────────────

test("FEATURE_MATRIX: every feature has label, description, and a tiers array", () => {
  for (const [key, def] of Object.entries(FEATURE_MATRIX)) {
    assert.ok(def.label.length > 0, `${key} must have a label`);
    assert.ok(def.description.length > 0, `${key} must have a description`);
    assert.ok(Array.isArray(def.tiers) && def.tiers.length > 0, `${key} must have tiers`);
  }
});

test("FEATURE_MATRIX: demo is always in the tiers array (no feature excluded from demo)", () => {
  for (const [key, def] of Object.entries(FEATURE_MATRIX)) {
    assert.ok(
      def.tiers.includes("demo"),
      `${key} must include 'demo' in its tiers array`,
    );
  }
});

test("FEATURE_MATRIX: athlete-tier features also include longevity (longevity is a superset)", () => {
  for (const [key, def] of Object.entries(FEATURE_MATRIX)) {
    if (def.tiers.includes("athlete")) {
      assert.ok(
        def.tiers.includes("longevity"),
        `${key}: if athlete has access, longevity must too (superset rule)`,
      );
    }
  }
});

test("FEATURE_MATRIX: requiredTier matches tiers inclusion — if requiredTier=athlete, free is absent", () => {
  for (const [key, def] of Object.entries(FEATURE_MATRIX)) {
    if (def.requiredTier === "athlete") {
      assert.ok(
        !def.tiers.includes("free"),
        `${key}: requiredTier=athlete but 'free' appears in tiers — inconsistency`,
      );
    }
    if (def.requiredTier === "longevity") {
      assert.ok(
        !def.tiers.includes("free"),
        `${key}: requiredTier=longevity but 'free' appears in tiers — inconsistency`,
      );
      assert.ok(
        !def.tiers.includes("athlete"),
        `${key}: requiredTier=longevity but 'athlete' appears in tiers — inconsistency`,
      );
    }
  }
});

// ── unknown key guard ─────────────────────────────────────────────────────────

test("canAccessFeature: returns false for an unknown feature key", () => {
  assert.equal(
    canAccessFeature("athlete", "non_existent_feature" as FeatureKey),
    false,
  );
  assert.equal(
    canAccessFeature("demo", "non_existent_feature" as FeatureKey),
    true,
    "demo bypasses the missing-key check (returns true before the lookup)",
  );
});

// ── featuresForTier ───────────────────────────────────────────────────────────

test("featuresForTier: free returns only the openly available features", () => {
  const result = featuresForTier("free");
  for (const def of result) {
    assert.ok(
      def.tiers.includes("free"),
      `featuresForTier('free') returned a feature not available to free`,
    );
  }
});

test("featuresForTier: athlete returns more features than free", () => {
  assert.ok(
    featuresForTier("athlete").length > featuresForTier("free").length,
    "athlete should unlock more features than free",
  );
});

test("featuresForTier: longevity returns more features than athlete", () => {
  assert.ok(
    featuresForTier("longevity").length >= featuresForTier("athlete").length,
    "longevity should unlock at least as many features as athlete",
  );
});

// ── upgradeFeatures ───────────────────────────────────────────────────────────

test("upgradeFeatures: free→athlete returns only features absent from free", () => {
  const gained = upgradeFeatures("free", "athlete");
  assert.ok(gained.length > 0, "upgrading free→athlete must unlock something");
  for (const def of gained) {
    assert.ok(
      !def.tiers.includes("free"),
      "upgradeFeatures must not include features already in free",
    );
    assert.ok(
      def.tiers.includes("athlete"),
      "upgradeFeatures must include features accessible in athlete",
    );
  }
});

test("upgradeFeatures: athlete→longevity returns only features absent from athlete", () => {
  const gained = upgradeFeatures("athlete", "longevity");
  assert.ok(gained.length > 0, "upgrading athlete→longevity must unlock something");
  for (const def of gained) {
    assert.ok(
      !def.tiers.includes("athlete"),
      "upgradeFeatures must not include features already in athlete",
    );
  }
});

test("upgradeFeatures: same tier returns empty list", () => {
  assert.deepEqual(upgradeFeatures("free", "free"), []);
  assert.deepEqual(upgradeFeatures("athlete", "athlete"), []);
});

// ── Four-pillar coverage check ─────────────────────────────────────────────────

test("all four pillar feature groups have at least one gated feature", () => {
  const recoverGated = ATHLETE_ONLY_FEATURES.filter((k) => k.startsWith("recover_"));
  const moveGated = ATHLETE_ONLY_FEATURES.filter((k) => k.startsWith("move_"));
  const fuelGated = ATHLETE_ONLY_FEATURES.filter((k) => k.startsWith("fuel_"));
  const mindGated = ATHLETE_ONLY_FEATURES.filter((k) => k.startsWith("mind_"));

  assert.ok(recoverGated.length > 0, "Recover pillar must have gated features");
  assert.ok(moveGated.length > 0, "Move pillar must have gated features");
  assert.ok(fuelGated.length > 0, "Fuel pillar must have gated features");
  assert.ok(mindGated.length > 0, "Mind pillar must have gated features");
});
