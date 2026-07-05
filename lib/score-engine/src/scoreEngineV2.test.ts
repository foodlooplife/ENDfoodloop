/**
 * Score-Engine v2 regression tests (Task #1046).
 *
 * Covers what scoreEngine.snapshot.test.ts (health-coach) does not:
 *   - dynamic confidence reweighting of pillar weights (Kap. 8)
 *   - safety caps & penalties (Kap. 9.2): biologicalScoreCapped,
 *     recoverMovePenaltyApplied, moveIntenseBlocked, recoverPriorityBoost
 *   - the cross-pillar rulebook (Kap. 10)
 *   - topDriver / topBlocker / bestNextAction presence on every score
 *   - the recommendation utility formula + guardrail filters + red-flag
 *     override (Kap. 11)
 *   - full action-card field contract (Kap. 11.2)
 *
 * Runner: node --import tsx --test (same convention as the health-coach app).
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { computeScore } from "./scoreEngine";
import { buildRecommendations } from "./recommendations";
import type { DayMetrics } from "./types";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const CANONICAL_DAY: DayMetrics = {
  date: "2026-06-01",
  hrv: 65,
  restingHR: 55,
  sleepDuration: 460,
  sleepEfficiency: 90,
  sleepConsistency: 75,
  subjectiveRecovery: 4,
  steps: 9000,
  activeMinutes: 45,
  trainingLoad: 60,
  mobilityMinutes: 15,
  soreness: 2,
  goalAdherence: 80,
  protein: 130,
  proteinTarget: 130,
  fiber: 30,
  hydration: 2.5,
  calories: 2200,
  calorieTarget: 2200,
  mealTimingScore: 80,
  supplementAdherence: 0.8,
  stress: 2,
  mood: 4,
  focus: 4,
  breathworkDone: true,
};

function uniformHistory(n = 28, overrides: Partial<DayMetrics> = {}): DayMetrics[] {
  return Array.from({ length: n }, (_, i) => ({
    ...CANONICAL_DAY,
    ...overrides,
    date: `2026-04-${String(i + 1).padStart(2, "0")}`,
  }));
}

/** History with a slightly varying restingHR so its baseline std > 0 (real z-scores). */
function varyingRhrHistory(n = 28): DayMetrics[] {
  return Array.from({ length: n }, (_, i) => ({
    ...CANONICAL_DAY,
    restingHR: 52 + (i % 5),
    date: `2026-04-${String(i + 1).padStart(2, "0")}`,
  }));
}

/** History with varying hrv AND restingHR so both baselines have std > 0 (real z-scores). */
function varyingHrvRhrHistory(n = 28): DayMetrics[] {
  return Array.from({ length: n }, (_, i) => ({
    ...CANONICAL_DAY,
    hrv: 60 + (i % 10),
    restingHR: 52 + (i % 6),
    date: `2026-04-${String(i + 1).padStart(2, "0")}`,
  }));
}

// ---------------------------------------------------------------------------
// Kap. 8 — dynamic confidence reweighting
// ---------------------------------------------------------------------------

test("base pillar weights are 30/25/25/20 when all pillars have full confidence", () => {
  const result = computeScore(CANONICAL_DAY, uniformHistory());
  assert.equal(result.pillars.recover.weight, 0.3);
  assert.equal(result.pillars.move.weight, 0.25);
  assert.equal(result.pillars.fuel.weight, 0.25);
  assert.equal(result.pillars.mind.weight, 0.2);
  const sum = Object.values(result.pillars).reduce((s, p) => s + p.weight, 0);
  assert.ok(Math.abs(sum - 1.0) < 1e-9, `pillar weights must sum to 1.0, got ${sum}`);
});

test("a low-confidence pillar (missing data) is downweighted and redistributed", () => {
  const missingFuelData: DayMetrics = {
    ...CANONICAL_DAY,
    protein: 0,
    fiber: 0,
    hydration: 0,
    calories: 0,
  };
  const result = computeScore(missingFuelData, uniformHistory());
  assert.ok(result.pillars.fuel.confidence < 0.4, "fuel confidence must drop below the reweighting threshold");
  assert.ok(result.pillars.fuel.dataIncomplete, "fuel must be flagged dataIncomplete");
  assert.ok(
    result.pillars.fuel.weight < 0.25,
    `fuel weight must be reduced below its base 0.25, got ${result.pillars.fuel.weight}`,
  );
  assert.ok(
    result.pillars.recover.weight > 0.3 || result.pillars.move.weight > 0.25 || result.pillars.mind.weight > 0.2,
    "freed weight must be redistributed to the other pillars",
  );
  const sum = Object.values(result.pillars).reduce((s, p) => s + p.weight, 0);
  assert.ok(Math.abs(sum - 1.0) < 1e-9, `weights must still sum to 1.0 after reweighting, got ${sum}`);
});

// ---------------------------------------------------------------------------
// Kap. 9.2 — safety caps & penalties
// ---------------------------------------------------------------------------

test("recover < 35 blocks intense Move and caps the total at 70 when it would otherwise be higher", () => {
  const day: DayMetrics = {
    ...CANONICAL_DAY,
    hrv: 15,
    restingHR: 115,
    sleepDuration: 400,
    sleepEfficiency: 35,
    sleepConsistency: 5,
    subjectiveRecovery: 1,
    steps: 9000,
    goalAdherence: 100,
    mobilityMinutes: 20,
    soreness: 1,
    mealTimingScore: 100,
    supplementAdherence: 1,
    stress: 1,
    mood: 5,
    focus: 5,
  };
  const hist = uniformHistory(28, { hrv: 65, restingHR: 55 });
  const result = computeScore(day, hist);

  assert.ok(result.pillars.recover.score < 35, `recover must be below 35, got ${result.pillars.recover.score}`);
  assert.equal(result.safety.moveIntenseBlocked, true, "intense Move must be blocked");
  assert.equal(result.safety.biologicalScoreCapped, true, "total must be capped");
  assert.equal(result.safety.cappedAt, 70);
  assert.equal(result.total, 70, "capped total must be exactly 70");
  assert.ok(result.safety.notes.length > 0, "safety notes must explain the cap");
});

test("recover < 45 combined with ACWR > 1.3 applies the recover/move penalty and caps Move to zone1_2", () => {
  const day: DayMetrics = {
    ...CANONICAL_DAY,
    hrv: 40,
    restingHR: 75,
    sleepDuration: 350,
    sleepEfficiency: 65,
    sleepConsistency: 40,
    subjectiveRecovery: 2,
    trainingLoad: 300,
  };
  const hist = uniformHistory(28, { trainingLoad: 50 });
  const result = computeScore(day, hist);

  const acwr = Number(result.pillars.move.metrics.find((m) => m.key === "acwr")?.rawValue);
  assert.ok(acwr > 1.3, `ACWR must exceed 1.3, got ${acwr}`);
  assert.ok(result.pillars.recover.score < 45, `recover must be below 45, got ${result.pillars.recover.score}`);
  assert.ok(result.safety.recoverMovePenaltyApplied > 0, "a recover/move penalty must be applied");
  assert.equal(result.safety.moveCapZone, "zone1_2");
});

test("no safety caps or penalties fire for a healthy canonical day", () => {
  const result = computeScore(CANONICAL_DAY, uniformHistory());
  assert.equal(result.safety.biologicalScoreCapped, false);
  assert.equal(result.safety.recoverMovePenaltyApplied, 0);
  assert.equal(result.safety.moveIntenseBlocked, false);
  assert.equal(result.safety.moveCapZone, null);
});

test("a 7-day sleep debt above 300 minutes raises the recoverPriorityBoost flag", () => {
  const day: DayMetrics = { ...CANONICAL_DAY, sleepDuration: 300 };
  const hist = uniformHistory(28, { sleepDuration: 300 });
  const result = computeScore(day, hist);
  assert.equal(result.safety.recoverPriorityBoost, true);
});

// ---------------------------------------------------------------------------
// topDriver / topBlocker / bestNextAction — Kap. 8/9 contract
// ---------------------------------------------------------------------------

test("every score carries topDriver, topBlocker and a non-empty bestNextAction", () => {
  const healthy = computeScore(CANONICAL_DAY, uniformHistory());
  assert.ok(healthy.topDriver, "a healthy day must surface a positive topDriver");
  assert.equal(healthy.topBlocker, null, "a healthy day with no meaningful negative driver has no topBlocker");
  assert.ok(healthy.bestNextAction.length > 0, "bestNextAction must never be empty");

  const struggling: DayMetrics = { ...CANONICAL_DAY, protein: 40 };
  const strugglingResult = computeScore(struggling, uniformHistory());
  assert.ok(strugglingResult.topBlocker, "a day with a real deficit must surface a topBlocker");
  assert.equal(
    strugglingResult.bestNextAction,
    strugglingResult.topBlocker?.recommendedAction,
    "bestNextAction must prefer the topBlocker's recommendedAction",
  );
});

// ---------------------------------------------------------------------------
// Kap. 10 — cross-pillar rulebook
// ---------------------------------------------------------------------------

test("Rule 1: poor sleep + depressed HRV + elevated resting HR triggers the sleep/HRV/RHR move-cap signal", () => {
  const day: DayMetrics = { ...CANONICAL_DAY, sleepDuration: 350, sleepEfficiency: 70, hrv: 30, restingHR: 90 };
  const hist = varyingHrvRhrHistory(28);
  const result = computeScore(day, hist);
  const signal = result.crossPillarSignals.find((s) => s.id === "sleep_hrv_rhr_move_cap");
  assert.ok(signal, "sleep_hrv_rhr_move_cap signal must fire");
  assert.deepEqual(signal!.pillarsAffected.sort(), ["move", "recover"]);
});

test("Rule 2: meaningful calorie deficit + high training load + low mood triggers the fuel-penalty signal", () => {
  const day: DayMetrics = { ...CANONICAL_DAY, calories: 1700, calorieTarget: 2200, trainingLoad: 300, mood: 1 };
  const hist = uniformHistory(28, { trainingLoad: 50 });
  const result = computeScore(day, hist);
  const signal = result.crossPillarSignals.find((s) => s.id === "deficit_load_mood_fuel_penalty");
  assert.ok(signal, "deficit_load_mood_fuel_penalty signal must fire");
});

test("Rule 3: low movement + high stress triggers the micro-workout signal", () => {
  const day: DayMetrics = { ...CANONICAL_DAY, steps: 2000, activeMinutes: 5, stress: 4 };
  const result = computeScore(day, uniformHistory());
  const signal = result.crossPillarSignals.find((s) => s.id === "busy_stress_low_move_micro_workout");
  assert.ok(signal, "busy_stress_low_move_micro_workout signal must fire");
});

test("no cross-pillar signal fires for a healthy canonical day", () => {
  const result = computeScore(CANONICAL_DAY, uniformHistory());
  assert.deepEqual(result.crossPillarSignals, []);
});

// ---------------------------------------------------------------------------
// Kap. 11 — recommendation utility formula
// ---------------------------------------------------------------------------

test("utility.score matches impact*urgency*feasibility*safety*confidence*preferenceFit - friction (clamped >= 0)", () => {
  const day: DayMetrics = { ...CANONICAL_DAY, protein: 40 };
  const result = computeScore(day, uniformHistory());
  const recs = buildRecommendations(result);
  assert.ok(recs.length > 0, "must produce at least one recommendation");
  for (const rec of recs) {
    if (rec.kind === "medical_referral") continue;
    const { impact, urgency, feasibility, safety, confidence, preferenceFit, friction, score } = rec.utility;
    const raw = impact * urgency * feasibility * safety * confidence * preferenceFit - friction;
    const expected = Math.round(Math.max(0, raw) * 1000) / 1000;
    assert.equal(score, expected, `utility.score must match the documented formula for ${rec.id}`);
    assert.ok(score >= 0, "utility.score must never be negative");
  }
});

test("recommendations are sorted by descending utility priority", () => {
  const day: DayMetrics = { ...CANONICAL_DAY, protein: 40, hydration: 0.5, fiber: 5 };
  const result = computeScore(day, uniformHistory());
  const recs = buildRecommendations(result);
  for (let i = 1; i < recs.length; i++) {
    assert.ok(recs[i - 1].priority >= recs[i].priority, "recommendations must be sorted by priority descending");
  }
});

// ---------------------------------------------------------------------------
// Kap. 11.3 — guardrail filters + red-flag override
// ---------------------------------------------------------------------------

test("guardrail suppresses an aggressive calorie-deficit fuel recommendation while stressed/under-recovered", () => {
  const day: DayMetrics = {
    ...CANONICAL_DAY,
    calories: 1000,
    calorieTarget: 2200,
    stress: 5,
    hrv: 20,
    restingHR: 100,
    sleepDuration: 300,
    sleepEfficiency: 40,
    sleepConsistency: 10,
    subjectiveRecovery: 1,
  };
  const hist = uniformHistory(28, { hrv: 65, restingHR: 55 });
  const result = computeScore(day, hist);

  assert.ok(result.pillars.recover.score < 45, "fixture must be under-recovered for the guardrail to matter");
  const calorieDriver = result.drivers.find((d) => d.metricKey === "calorie_consistency");
  assert.ok(calorieDriver?.recommendedAction, "the calorie_consistency driver must have a recommendedAction to test the guardrail");

  const recs = buildRecommendations(result);
  assert.ok(
    !recs.some((r) => r.id === "rec_calorie_consistency"),
    "the aggressive-deficit fuel recommendation must be guardrail-filtered out",
  );
});

test("a red-flag pattern (very low recover + strongly elevated resting HR) overrides self-optimization with a medical referral", () => {
  const day: DayMetrics = {
    ...CANONICAL_DAY,
    hrv: 15,
    restingHR: 130,
    sleepDuration: 250,
    sleepEfficiency: 30,
    sleepConsistency: 5,
    subjectiveRecovery: 1,
  };
  const hist = varyingRhrHistory(28);
  const result = computeScore(day, hist);

  assert.ok(result.pillars.recover.score < 25, "fixture must trigger the red-flag recover threshold");
  const recs = buildRecommendations(result);
  assert.ok(recs.length > 0);
  assert.equal(recs[0].kind, "medical_referral", "the medical referral must be ranked first");
  assert.ok(recs[0].reason.length > 0);
});

test("no red flag fires for a healthy canonical day", () => {
  const result = computeScore(CANONICAL_DAY, uniformHistory());
  const recs = buildRecommendations(result);
  assert.ok(!recs.some((r) => r.kind === "medical_referral"), "a healthy day must never carry a medical referral");
});

// ---------------------------------------------------------------------------
// Kap. 11.2 — full action-card field contract + no-spam limits
// ---------------------------------------------------------------------------

test("every non-medical recommendation carries the full Kap. 11.2 action-card field set", () => {
  const day: DayMetrics = { ...CANONICAL_DAY, protein: 40, hydration: 0.5, fiber: 5, stress: 5 };
  const result = computeScore(day, uniformHistory());
  const recs = buildRecommendations(result);
  assert.ok(recs.length > 0);
  for (const rec of recs) {
    assert.ok(rec.id);
    assert.ok(rec.kind);
    assert.ok(rec.pillar);
    assert.ok(rec.title);
    assert.ok(rec.reason);
    assert.ok(rec.action);
    assert.ok(typeof rec.confidence === "number");
    assert.ok(typeof rec.priority === "number");
    assert.ok(rec.whyNow);
    assert.ok(rec.whatExactly);
    assert.ok(rec.effort);
    assert.ok(rec.expectedEffect);
    assert.ok(Array.isArray(rec.feedbackOptions) && rec.feedbackOptions.length > 0);
    assert.ok(typeof rec.dataConfidence === "number");
    assert.ok(rec.utility);
  }
});

test("a supplement-kind recommendation always carries the labeling disclaimer", () => {
  const day: DayMetrics = { ...CANONICAL_DAY, supplementAdherence: 0.2 };
  const result = computeScore(day, uniformHistory());
  const recs = buildRecommendations(result);
  const supplementRec = recs.find((r) => r.id === "rec_micro_supplement");
  if (supplementRec) {
    assert.ok(supplementRec.supplementDisclaimer, "supplement recommendations must carry a disclaimer");
  }
});

test("no-spam limits: at most 3 non-medical recommendations are ever returned", () => {
  const day: DayMetrics = {
    ...CANONICAL_DAY,
    protein: 20,
    hydration: 0.3,
    fiber: 2,
    stress: 5,
    hrv: 20,
    restingHR: 100,
    sleepDuration: 280,
  };
  const hist = uniformHistory(28, { hrv: 65, restingHR: 55 });
  const result = computeScore(day, hist);
  const recs = buildRecommendations(result);
  const nonMedical = recs.filter((r) => r.kind !== "medical_referral");
  assert.ok(nonMedical.length <= 3, `expected at most 3 non-medical recommendations, got ${nonMedical.length}`);
});

// ---------------------------------------------------------------------------
// Determinism
// ---------------------------------------------------------------------------

test("computeScore + buildRecommendations are fully deterministic for identical input", () => {
  const day: DayMetrics = { ...CANONICAL_DAY, protein: 40 };
  const hist = uniformHistory();
  const a = computeScore(day, hist);
  const b = computeScore(day, hist);
  assert.deepEqual(a, b);
  assert.deepEqual(buildRecommendations(a), buildRecommendations(b));
});
