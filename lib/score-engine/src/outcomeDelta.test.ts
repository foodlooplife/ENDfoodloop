// Kap. 12 — outcome_delta regression tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  OUTCOME_TRACKED_METRICS,
  isOutcomeTrackedKind,
  computeOutcomeDelta,
} from "./outcomeDelta";
import { DayMetrics } from "./types";

function day(date: string, overrides: Partial<DayMetrics> = {}): DayMetrics {
  return {
    date,
    hrv: 55,
    restingHR: 60,
    sleepDuration: 420,
    sleepEfficiency: 90,
    sleepConsistency: 75,
    subjectiveRecovery: 3,
    steps: 6000,
    activeMinutes: 30,
    trainingLoad: 60,
    mobilityMinutes: 10,
    soreness: 2,
    goalAdherence: 70,
    protein: 96,
    proteinTarget: 120,
    fiber: 25,
    hydration: 2.5,
    calories: 2200,
    calorieTarget: 2200,
    mealTimingScore: 70,
    supplementAdherence: 0.5,
    stress: 2.5,
    mood: 3.5,
    focus: 3.5,
    breathworkDone: false,
    ...overrides,
  };
}

test("isOutcomeTrackedKind is true only for recovery_protocol / plan_adjustment", () => {
  assert.equal(isOutcomeTrackedKind("recovery_protocol"), true);
  assert.equal(isOutcomeTrackedKind("plan_adjustment"), true);
  assert.equal(isOutcomeTrackedKind("fuel_protocol"), false);
  assert.equal(isOutcomeTrackedKind("mind_protocol"), false);
  assert.equal(isOutcomeTrackedKind("daily_action"), false);
});

test("computeOutcomeDelta returns null for an untracked metric key", () => {
  const baseline = [day("2026-06-01"), day("2026-06-02")];
  const next = day("2026-06-03");
  assert.equal(computeOutcomeDelta("protein", baseline, next), null);
});

test("computeOutcomeDelta: higher-is-better metric (hrv) — improvement is positive delta", () => {
  const baseline = [day("2026-06-01", { hrv: 50 }), day("2026-06-02", { hrv: 50 })];
  const next = day("2026-06-03", { hrv: 60 }); // above the 50 baseline
  const result = computeOutcomeDelta("hrv", baseline, next);
  assert.ok(result);
  assert.equal(result!.expectedBaseline, 50);
  assert.equal(result!.actualValue, 60);
  assert.equal(result!.delta, 10); // better than expected
});

test("computeOutcomeDelta: lower-is-better metric (resting_hr) — improvement is still positive delta", () => {
  const baseline = [day("2026-06-01", { restingHR: 62 }), day("2026-06-02", { restingHR: 62 })];
  const next = day("2026-06-03", { restingHR: 56 }); // lower resting HR is better
  const result = computeOutcomeDelta("resting_hr", baseline, next);
  assert.ok(result);
  assert.equal(result!.expectedBaseline, 62);
  assert.equal(result!.actualValue, 56);
  assert.equal(result!.delta, 6); // raw would be -6, flipped since lower is better
});

test("computeOutcomeDelta: worse-than-expected outcome yields a negative delta", () => {
  const baseline = [day("2026-06-01", { trainingLoad: 60 }), day("2026-06-02", { trainingLoad: 60 })];
  const next = day("2026-06-03", { trainingLoad: 90 }); // load_balance: higher is worse
  const result = computeOutcomeDelta("load_balance", baseline, next);
  assert.ok(result);
  assert.equal(result!.delta, -30);
});

test("computeOutcomeDelta is deterministic and order-of-baseline independent for the mean", () => {
  const baseline1 = [day("2026-06-01", { hrv: 40 }), day("2026-06-02", { hrv: 60 })];
  const baseline2 = [day("2026-06-02", { hrv: 60 }), day("2026-06-01", { hrv: 40 })];
  const next = day("2026-06-03", { hrv: 55 });
  const r1 = computeOutcomeDelta("hrv", baseline1, next);
  const r2 = computeOutcomeDelta("hrv", baseline2, next);
  assert.deepEqual(r1, r2);
});

test("every OUTCOME_TRACKED_METRICS entry is scoped to recover or move", () => {
  for (const cfg of Object.values(OUTCOME_TRACKED_METRICS)) {
    assert.ok(cfg.pillar === "recover" || cfg.pillar === "move");
  }
});
