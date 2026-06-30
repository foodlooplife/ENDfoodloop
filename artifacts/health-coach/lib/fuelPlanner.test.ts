// Deterministic regression tests for the predictive ("vorausschauende") fuel frame.
//
// Guards:
//   1. Determinism — same history + goal → byte-identical frame.
//   2. Signal direction — a hard training day raises carbs/calories & carbBias;
//      low HRV + poor recovery raises protein & proteinBias and shifts timing.
//   3. The `history` contract: `hist` ENDS WITH today; baselines exclude today.
//   4. No NaN on minimal histories; the score is never recomputed here.
//   5. buildDayMealPlan stays backward-compatible when biases are omitted.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type { DayMetrics } from "./types";
import { adaptiveFuelFrame, buildDayMealPlan } from "./fuelPlanner";

function mkDay(over: Partial<DayMetrics> = {}): DayMetrics {
  return {
    date: "2026-06-28",
    hrv: 60,
    restingHR: 54,
    sleepDuration: 460,
    sleepEfficiency: 89,
    sleepConsistency: 82,
    subjectiveRecovery: 3.6,
    steps: 8500,
    activeMinutes: 50,
    trainingLoad: 80,
    mobilityMinutes: 15,
    soreness: 2,
    goalAdherence: 78,
    protein: 120,
    proteinTarget: 130,
    fiber: 26,
    hydration: 2.4,
    calories: 2200,
    calorieTarget: 2250,
    mealTimingScore: 72,
    supplementAdherence: 0.7,
    stress: 2.4,
    mood: 3.6,
    focus: 3.5,
    breathworkDone: true,
    ...over,
  };
}

/** A 30-day baseline history whose LAST element is today (documented contract).
 *  The baseline carries small day-to-day variation so std > 0 (z-scores work). */
function histWith(todayOver: Partial<DayMetrics>): DayMetrics[] {
  const days: DayMetrics[] = [];
  for (let i = 0; i < 29; i++) {
    days.push(
      mkDay({
        date: `2026-05-${String(i + 1).padStart(2, "0")}`,
        hrv: 58 + (i % 5),
        restingHR: 53 + (i % 3),
      }),
    );
  }
  days.push(mkDay({ date: "2026-06-28", ...todayOver }));
  return days;
}

test("adaptiveFuelFrame is deterministic", () => {
  const a = adaptiveFuelFrame(histWith({ trainingLoad: 140 }), "leistung");
  const b = adaptiveFuelFrame(histWith({ trainingLoad: 140 }), "leistung");
  assert.deepEqual(a, b);
});

test("hard training raises carbs, calories and carbBias", () => {
  const rest = adaptiveFuelFrame(histWith({ trainingLoad: 10 }), "balance");
  const hard = adaptiveFuelFrame(histWith({ trainingLoad: 150 }), "balance");
  assert.equal(hard.intensityLabel, "Hartes Training");
  assert.ok(hard.carbsTarget > rest.carbsTarget, "hard day → more carbs");
  assert.ok(hard.calorieTarget > rest.calorieTarget, "hard day → more calories");
  assert.ok(hard.carbBias > rest.carbBias, "hard day → carb bias");
  assert.ok(hard.periWorkout, "hard day → peri-workout window");
});

test("low HRV + poor recovery raises protein and shifts timing", () => {
  const lowHrv = adaptiveFuelFrame(
    histWith({
      trainingLoad: 80,
      hrv: 38,
      subjectiveRecovery: 1.5,
      sleepDuration: 360,
      restingHR: 64,
    }),
    "balance",
  );
  const calm = adaptiveFuelFrame(histWith({ trainingLoad: 80 }), "balance");
  assert.ok(lowHrv.proteinTarget > calm.proteinTarget, "low HRV → more protein");
  assert.ok(lowHrv.proteinBias > calm.proteinBias, "low HRV → protein bias");
  assert.ok(lowHrv.earlierDinner, "poor recovery → earlier dinner");
  assert.equal(lowHrv.recoveryBand, "niedrig");
  assert.ok(
    lowHrv.factors.some((f) => /HRV/.test(f.signal)),
    "an HRV factor is surfaced",
  );
});

test("macro grams stay coherent with the calorie target", () => {
  const f = adaptiveFuelFrame(histWith({ trainingLoad: 120 }), "leistung");
  const kcal = f.proteinTarget * 4 + f.carbsTarget * 4 + f.fatTarget * 9;
  assert.ok(Math.abs(kcal - f.calorieTarget) <= 12, "macros reconstruct calories");
  for (const v of [f.calorieTarget, f.proteinTarget, f.carbsTarget, f.fatTarget]) {
    assert.ok(Number.isFinite(v) && v > 0);
  }
});

test("minimal history does not produce NaN", () => {
  const f = adaptiveFuelFrame([mkDay()], "balance");
  for (const v of [f.calorieTarget, f.proteinTarget, f.carbsTarget, f.fatTarget]) {
    assert.ok(Number.isFinite(v));
  }
});

test("buildDayMealPlan is backward-compatible without biases", () => {
  const opts = { diet: "omnivor" as const, weakPillar: "fuel" as const, goal: "leistung" };
  const a = buildDayMealPlan("2026-06-28", opts);
  const b = buildDayMealPlan("2026-06-28", { ...opts, proteinBias: 1.4, carbBias: 0 });
  assert.deepEqual(
    a.meals.map((m) => m.template.id),
    b.meals.map((m) => m.template.id),
    "explicit goal-equivalent biases reproduce default selection",
  );
});
