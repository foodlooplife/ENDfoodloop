// Regression tests for computeBiologicalAge.
//
// Guards the deterministic biological-age computation against silent regressions
// after changes to pillar engines or score normalisation.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type { ScoreResult, PillarResult, MetricBreakdown, MetricDirection } from "./scoreEngine";
import type { PillarKey } from "./types";
import { computeBiologicalAge, chronologicalAgeFromProfile } from "./biologicalAge";
import { generateHistory } from "./demoData";
import { computeScore } from "./scoreEngine";
import { demoHealthProfile } from "./onboardingData";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Keys used by biologicalAge.ts to extract per-factor scores from a ScoreResult. */
const METRIC_KEYS: Record<PillarKey, string[]> = {
  recover: ["hrv", "sleep_duration", "sleep_efficiency", "sleep_consistency", "resting_hr", "subjective_recovery"],
  move: ["load_balance", "acwr", "steps", "active_minutes", "soreness", "goal_adherence"],
  fuel: ["protein", "calorie_consistency", "meal_timing", "fiber", "hydration", "supplement_adherence"],
  mind: ["stress", "mood", "focus", "breathwork"],
};

function makePillar(key: PillarKey, score: number): PillarResult {
  const keys = METRIC_KEYS[key];
  const metrics: MetricBreakdown[] = keys.map((k) => ({
    key: k,
    label: k,
    pillar: key,
    weight: 1 / keys.length,
    rawValue: score,
    displayValue: String(score),
    direction: "higher_is_better" as MetricDirection,
    score,
    explanation: "",
  }));
  return { key, score, metrics, confidence: 0.9, dataIncomplete: false, weight: 0.25 };
}

/** Build a synthetic ScoreResult where every metric has the same score value. */
function makeSyntheticScore(metricScore: number): ScoreResult {
  const pillars = (["recover", "move", "fuel", "mind"] as PillarKey[]).reduce(
    (acc, k) => ({ ...acc, [k]: makePillar(k, metricScore) }),
    {} as Record<PillarKey, PillarResult>,
  );
  return {
    date: "2026-07-01",
    total: metricScore,
    category: "Balanced",
    confidence: 1,
    pillars,
    drivers: [],
    topDriver: null,
    topBlocker: null,
    bestNextAction: "Heute stabil halten, keine Anpassung nötig.",
    safety: {
      biologicalScoreCapped: false,
      cappedAt: null,
      recoverMovePenaltyApplied: 0,
      moveIntenseBlocked: false,
      moveCapZone: null,
      recoverPriorityBoost: false,
      notes: [],
    },
    crossPillarSignals: [],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Fixtures
// ─────────────────────────────────────────────────────────────────────────────

const HISTORY = generateHistory();
const TODAY_METRICS = HISTORY[HISTORY.length - 1];
const PRIOR_METRICS = HISTORY.slice(0, HISTORY.length - 1);
const DEMO_SCORE = computeScore(TODAY_METRICS, PRIOR_METRICS);
const DEMO_DOB = demoHealthProfile.dateOfBirth; // "1994-04-12"

// ─────────────────────────────────────────────────────────────────────────────
// chronologicalAgeFromProfile
// ─────────────────────────────────────────────────────────────────────────────

test("chronologicalAgeFromProfile returns null for empty string", () => {
  assert.equal(chronologicalAgeFromProfile(""), null);
});

test("chronologicalAgeFromProfile returns null for malformed input", () => {
  assert.equal(chronologicalAgeFromProfile("not-a-date"), null);
  assert.equal(chronologicalAgeFromProfile("0000-00-00"), null);
});

test("chronologicalAgeFromProfile computes age correctly for known DOB", () => {
  // Anna: 1994-04-12 → 32 as of July 2026
  const age = chronologicalAgeFromProfile(DEMO_DOB);
  assert.ok(age != null, "expected non-null age for valid DOB");
  assert.ok(age >= 30 && age <= 34, `expected age ~32, got ${age}`);
});

// ─────────────────────────────────────────────────────────────────────────────
// computeBiologicalAge — demo data stability
// ─────────────────────────────────────────────────────────────────────────────

test("demo history + demoHealthProfile: biologicalAge is within plausible range (28–36)", () => {
  const result = computeBiologicalAge(DEMO_SCORE, HISTORY, DEMO_DOB);
  assert.ok(
    result.biologicalAge >= 28 && result.biologicalAge <= 36,
    `expected biologicalAge in [28,36], got ${result.biologicalAge}`,
  );
});

test("demo data: chronologicalAge is non-null and matches expected value", () => {
  const result = computeBiologicalAge(DEMO_SCORE, HISTORY, DEMO_DOB);
  assert.ok(result.chronologicalAge != null, "expected non-null chronologicalAge");
  assert.ok(
    result.chronologicalAge >= 30 && result.chronologicalAge <= 34,
    `expected chronologicalAge ~32, got ${result.chronologicalAge}`,
  );
});

test("demo data: result is stable across two calls (determinism)", () => {
  const a = computeBiologicalAge(DEMO_SCORE, HISTORY, DEMO_DOB);
  const b = computeBiologicalAge(DEMO_SCORE, HISTORY, DEMO_DOB);
  assert.equal(a.biologicalAge, b.biologicalAge);
  assert.equal(a.delta, b.delta);
});

// ─────────────────────────────────────────────────────────────────────────────
// computeBiologicalAge — synthetic boundary scores
// ─────────────────────────────────────────────────────────────────────────────

test("all-100 score: biologicalAge is less than chronologicalAge", () => {
  const score = makeSyntheticScore(100);
  const result = computeBiologicalAge(score, HISTORY, DEMO_DOB);
  assert.ok(result.chronologicalAge != null, "expected non-null chronologicalAge");
  assert.ok(
    result.biologicalAge < result.chronologicalAge,
    `expected bioAge < chronoAge, got bioAge=${result.biologicalAge}, chronoAge=${result.chronologicalAge}`,
  );
});

test("all-0 score: biologicalAge is greater than chronologicalAge", () => {
  const score = makeSyntheticScore(0);
  const result = computeBiologicalAge(score, HISTORY, DEMO_DOB);
  assert.ok(result.chronologicalAge != null, "expected non-null chronologicalAge");
  assert.ok(
    result.biologicalAge > result.chronologicalAge,
    `expected bioAge > chronoAge, got bioAge=${result.biologicalAge}, chronoAge=${result.chronologicalAge}`,
  );
});

test("all-100 score: delta is negative (younger)", () => {
  const result = computeBiologicalAge(makeSyntheticScore(100), HISTORY, DEMO_DOB);
  assert.ok(result.delta < 0, `expected negative delta, got ${result.delta}`);
});

test("all-0 score: delta is positive (older)", () => {
  const result = computeBiologicalAge(makeSyntheticScore(0), HISTORY, DEMO_DOB);
  assert.ok(result.delta > 0, `expected positive delta, got ${result.delta}`);
});

test("all-50 score: delta is approximately 0 (neutral)", () => {
  const result = computeBiologicalAge(makeSyntheticScore(50), HISTORY, DEMO_DOB);
  assert.ok(
    Math.abs(result.delta) < 0.01,
    `expected delta ≈ 0, got ${result.delta}`,
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// computeBiologicalAge — trend90d
// ─────────────────────────────────────────────────────────────────────────────

test("trend90d has exactly 90 entries for a 90-day history", () => {
  const hist90 = HISTORY.slice(-90);
  const result = computeBiologicalAge(DEMO_SCORE, hist90, DEMO_DOB);
  assert.equal(result.trend90d.length, 90, `expected 90 trend points, got ${result.trend90d.length}`);
});

test("trend90d has at most 90 entries even for a longer history", () => {
  const result = computeBiologicalAge(DEMO_SCORE, HISTORY, DEMO_DOB);
  assert.ok(
    result.trend90d.length <= 90,
    `expected ≤90 trend points, got ${result.trend90d.length}`,
  );
});

test("trend90d entries each have a date string and a finite biologicalAge", () => {
  const result = computeBiologicalAge(DEMO_SCORE, HISTORY, DEMO_DOB);
  for (const pt of result.trend90d) {
    assert.match(pt.date, /^\d{4}-\d{2}-\d{2}$/, `invalid date: ${pt.date}`);
    assert.ok(Number.isFinite(pt.biologicalAge), `non-finite biologicalAge at ${pt.date}`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// computeBiologicalAge — no birthdate (no crash)
// ─────────────────────────────────────────────────────────────────────────────

test("no birthdate: chronologicalAge is null and does not crash", () => {
  const result = computeBiologicalAge(DEMO_SCORE, HISTORY, "");
  assert.equal(result.chronologicalAge, null);
});

test("no birthdate: biologicalAge is 0 (UI CTA placeholder)", () => {
  const result = computeBiologicalAge(DEMO_SCORE, HISTORY, "");
  assert.equal(result.biologicalAge, 0);
});

test("no birthdate: trend90d entries have biologicalAge of 0", () => {
  const result = computeBiologicalAge(DEMO_SCORE, HISTORY, "");
  for (const pt of result.trend90d) {
    assert.equal(pt.biologicalAge, 0, `expected 0, got ${pt.biologicalAge} at ${pt.date}`);
  }
});

test("no birthdate: factors and dominantFactor are still computed without crashing", () => {
  const result = computeBiologicalAge(DEMO_SCORE, HISTORY, "");
  assert.equal(result.factors.length, 4);
  assert.ok(result.dominantFactor.key, "expected a dominant factor key");
  assert.ok(result.dominantFactor.statement.length > 0, "expected a non-empty statement");
});
