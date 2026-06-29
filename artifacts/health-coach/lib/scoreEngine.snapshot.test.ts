/**
 * Score Engine — snapshot + weight contract tests.
 *
 * These tests lock the deterministic Biological Score so that any change to
 * pillar weights, the EWMA alpha, or the z-score formula immediately fails a
 * test before users see a broken score.
 *
 * Runner: node --import tsx --test (same as feedbackLoop.test.ts)
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { computeScore } from "./scoreEngine";
import { categoryOf } from "./scoreEngine";
import type { DayMetrics } from "./types";

// ---------------------------------------------------------------------------
// Canonical test fixtures
// ---------------------------------------------------------------------------

/**
 * A fully-specified canonical day with known, stable values.
 * All metrics are chosen so their individual pillar scores are easily
 * verifiable by hand (see inline comments).
 */
const CANONICAL_DAY: DayMetrics = {
  date: "2026-06-01",
  // Recover
  hrv: 65,                  // uniform history → z=0 → score 50
  restingHR: 55,            // uniform history → z=0 → score 50
  sleepDuration: 460,       // inside [440,540] range → ~92.8
  sleepEfficiency: 90,      // 50 + (90-85)*3 = 65
  sleepConsistency: 75,     // clamp(75) = 75
  subjectiveRecovery: 4,    // FIVE(4) = 75
  // Move
  steps: 9000,              // ratioScore(9000, 9000) = 100
  activeMinutes: 45,
  trainingLoad: 60,         // matches history → ACWR=1.0, TSB=0
  mobilityMinutes: 15,      // ratioScore(15, 20) = 75
  soreness: 2,              // FIVE_INV(2) = 75
  goalAdherence: 80,
  // Fuel
  protein: 130,             // == target → score 100
  proteinTarget: 130,
  fiber: 30,                // == target → score 100
  hydration: 2.5,           // == target → score 100
  calories: 2200,           // == target → calDev=0 → score 100
  calorieTarget: 2200,
  mealTimingScore: 80,
  supplementAdherence: 0.8, // 0.8*100 = 80
  // Mind
  stress: 2,                // FIVE_INV(2) = 75
  mood: 4,                  // FIVE(4) = 75
  focus: 4,                 // FIVE(4) = 75
  breathworkDone: true,     // score 90
};

/**
 * Uniform 28-day history so baseline std = 0 for z-scored metrics,
 * and the training load windows are flat (ACWR=1, TSB=0).
 */
function uniformHistory(n = 28): DayMetrics[] {
  return Array.from({ length: n }, (_, i) => ({
    ...CANONICAL_DAY,
    date: `2026-04-${String(i + 1).padStart(2, "0")}`,
  }));
}

// ---------------------------------------------------------------------------
// Snapshot test — exact output values
// ---------------------------------------------------------------------------

test("computeScore snapshot: canonical day + uniform 28-day history", () => {
  const result = computeScore(CANONICAL_DAY, uniformHistory());

  // ---- pillar scores ----
  //
  // Recover:
  //   hrv(50)×0.25 + rhr(50)×0.20 + sleep_dur(92.8)×0.20
  //   + sleep_eff(65)×0.15 + sleep_cons(75)×0.10 + subj(75)×0.10
  //   = 12.5+10+18.56+9.75+7.5+7.5 = 65.81 → round → 66
  assert.equal(result.pillars.recover.score, 66, "recover pillar score");

  // Move:
  //   activity(100)×0.20 + load_balance(50)×0.25 + acwr(97.6)×0.20
  //   + goal(80)×0.20 + mobility(75)×0.10 + soreness(75)×0.05
  //   = 20+12.5+19.52+16+7.5+3.75 = 79.27 → round → 79
  assert.equal(result.pillars.move.score, 79, "move pillar score");

  // Fuel:
  //   protein(100)×0.20 + fiber(100)×0.15 + hydration(100)×0.15
  //   + cal_consistency(100)×0.15 + meal_timing(80)×0.15 + supplement(80)×0.20
  //   = 20+15+15+15+12+16 = 93
  assert.equal(result.pillars.fuel.score, 93, "fuel pillar score");

  // Mind:
  //   stress(75)×0.30 + mood(75)×0.20 + focus(75)×0.20
  //   + hrv_stress(50)×0.15 + mind_adherence(90)×0.15
  //   = 22.5+15+15+7.5+13.5 = 73.5 → round → 74
  assert.equal(result.pillars.mind.score, 74, "mind pillar score");

  // ---- total ----
  //   66×0.35 + 79×0.25 + 93×0.25 + 74×0.15
  //   = 23.1 + 19.75 + 23.25 + 11.1 = 77.2 → Math.round → 77
  assert.equal(result.total, 77, "total Biological Score");

  // ---- category ----
  assert.equal(result.category, "Strong", "category for score 77");

  // ---- top driver ----
  // sleep_duration impact = round((92.8-50)*0.20*0.35*4, 1) = round(11.984, 1) = 12.0
  // (all other positive impacts are ≤ 10.0)
  assert.ok(result.drivers.length > 0, "must have at least one driver");
  assert.equal(result.drivers[0].metricKey, "sleep_duration", "top driver is sleep_duration");
  assert.equal(result.drivers[0].direction, "positive", "top driver is positive");
  assert.equal(result.drivers[0].pillar, "recover", "top driver belongs to recover pillar");
});

test("computeScore snapshot: date and confidence are populated", () => {
  const result = computeScore(CANONICAL_DAY, uniformHistory());
  assert.equal(result.date, CANONICAL_DAY.date);
  assert.ok(result.confidence > 0 && result.confidence <= 1, "confidence in (0,1]");
});

// ---------------------------------------------------------------------------
// Weight contract
// ---------------------------------------------------------------------------

test("pillar metric weights sum to 1.0 (±0.001) for all four pillars", () => {
  const result = computeScore(CANONICAL_DAY, uniformHistory());
  const pillars = ["recover", "move", "fuel", "mind"] as const;
  for (const pk of pillars) {
    const sum = result.pillars[pk].metrics.reduce((s, m) => s + m.weight, 0);
    assert.ok(
      Math.abs(sum - 1.0) <= 0.001,
      `${pk} metric weights sum ${sum.toFixed(4)} must equal 1.0 (±0.001)`,
    );
  }
});

test("no metric weight is negative", () => {
  const result = computeScore(CANONICAL_DAY, uniformHistory());
  for (const [pk, pillar] of Object.entries(result.pillars)) {
    for (const m of pillar.metrics) {
      assert.ok(
        m.weight >= 0,
        `${pk}/${m.key} weight ${m.weight} must not be negative`,
      );
    }
  }
});

test("pillar weights (recover 35, move 25, fuel 25, mind 15) sum to 1.0", () => {
  // Verify via the total: if we fix all pillar scores and back-calculate the
  // implied weights they must sum to 1.0 and match the documented values.
  const EXPECTED: Record<string, number> = {
    recover: 0.35,
    move: 0.25,
    fuel: 0.25,
    mind: 0.15,
  };
  const sum = Object.values(EXPECTED).reduce((s, w) => s + w, 0);
  assert.ok(Math.abs(sum - 1.0) < 0.001, `pillar weights sum to ${sum}`);

  // Also verify the total is exactly the weighted sum of the pillar scores.
  const result = computeScore(CANONICAL_DAY, uniformHistory());
  const computed = Object.entries(EXPECTED).reduce(
    (s, [pk, w]) => s + result.pillars[pk as keyof typeof result.pillars].score * w,
    0,
  );
  assert.equal(result.total, Math.round(computed), "total equals Math.round(Σ pillar×weight)");
});

// ---------------------------------------------------------------------------
// Category boundaries
// ---------------------------------------------------------------------------

const CATEGORY_CASES: [number, string][] = [
  [39, "Low"],
  [40, "Caution"],
  [59, "Caution"],
  [60, "Balanced"],
  [74, "Balanced"],
  [75, "Strong"],
  [89, "Strong"],
  [90, "Peak"],
  [100, "Peak"],
];

for (const [score, expected] of CATEGORY_CASES) {
  test(`categoryOf(${score}) === "${expected}"`, () => {
    assert.equal(categoryOf(score), expected);
  });
}

// ---------------------------------------------------------------------------
// Determinism
// ---------------------------------------------------------------------------

test("computeScore is deterministic: same inputs produce identical output", () => {
  const hist = uniformHistory();
  const a = computeScore(CANONICAL_DAY, hist);
  const b = computeScore(CANONICAL_DAY, hist);
  assert.deepEqual(a, b);
});

test("pillar score changes when a key metric changes (regression guard)", () => {
  const hist = uniformHistory();
  const base = computeScore(CANONICAL_DAY, hist);

  // Lowering sleep duration well below target must lower Recover.
  const lowSleep = computeScore({ ...CANONICAL_DAY, sleepDuration: 300 }, hist);
  assert.ok(lowSleep.pillars.recover.score < base.pillars.recover.score,
    "low sleep must lower recover pillar");
  assert.ok(lowSleep.total < base.total, "low sleep must lower total score");
});
