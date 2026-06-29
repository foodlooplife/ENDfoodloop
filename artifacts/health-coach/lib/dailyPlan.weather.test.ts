// Weather-condition regression tests for the AI daily operating plan.
//
// Covers all WeatherContext branches:
//   • No weather → same behaviour as before (baseline guarantee).
//   • Storm       → Indoor label + "Indoor, flexibel" training window.
//   • Rain        → Indoor label + "Indoor, 09:00–11:00" training window.
//   • Heat ≥33°C  → Indoor label + early/late training window.
//   • Heat 28–32°C → Reduced intensity label + morning/evening window.
//   • Cold ≤−5°C  → Extended warm-up label + midday window.
//
// Also tests `adaptSingleWorkout` from runningEngine for workout-level
// weather degradation, and `buildWorkout` from moveEngine for gym-session
// indoor gating.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type { DayMetrics, WeatherContext, RunningWorkout } from "./types";
import { computeScore } from "./scoreEngine";
import { buildDailyOperatingPlan } from "./dailyPlan";
import { adaptSingleWorkout, adaptDailyWorkout } from "./runningEngine";
import { buildWorkout } from "./moveEngine";

// ---------------------------------------------------------------- fixtures

/** A neutral, mid-range day. Override only the fields a test cares about. */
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

/** History with today as the last element (history contract). */
function histOf(today: DayMetrics, n = 40): DayMetrics[] {
  const days: DayMetrics[] = [];
  for (let i = n - 1; i > 0; i--) {
    days.push(
      mkDay({
        date: `2026-05-${String(((n - i) % 28) + 1).padStart(2, "0")}`,
      }),
    );
  }
  days.push(today);
  return days;
}

const GOAL = "Leistung & Recovery";

/** Helper: build a plan from a day + optional weather. */
function plan(w?: WeatherContext) {
  const day = mkDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  return buildDailyOperatingPlan(day, hist, score, GOAL, w);
}

/** A well-recovered day that produces `build` load (capLevel 3). */
function mkStrongDay(over: Partial<DayMetrics> = {}): DayMetrics {
  return mkDay({
    hrv: 82,
    restingHR: 46,
    sleepDuration: 495,
    sleepEfficiency: 94,
    sleepConsistency: 90,
    subjectiveRecovery: 4.8,
    soreness: 1,
    stress: 1.6,
    trainingLoad: 55,
    ...over,
  });
}

// ---------------------------------------------------------------- weather factory helpers

function mkWeather(over: Partial<WeatherContext>): WeatherContext {
  return { temperatureCelsius: 18, condition: "clear", windspeedKph: 10, ...over };
}

const W_STORM = mkWeather({ condition: "storm", temperatureCelsius: 14 });
const W_RAIN = mkWeather({ condition: "rain", temperatureCelsius: 16 });
const W_EXTREME_HEAT = mkWeather({ temperatureCelsius: 35, condition: "clear" });
const W_MODERATE_HEAT_LOW = mkWeather({ temperatureCelsius: 28, condition: "clear" });
const W_MODERATE_HEAT_HIGH = mkWeather({ temperatureCelsius: 31, condition: "clear" });
const W_COLD = mkWeather({ temperatureCelsius: -8, condition: "clear" });
const W_MILD = mkWeather({ temperatureCelsius: 18, condition: "clear" });

// ================================================================
// buildDailyOperatingPlan — weather adaptation
// ================================================================

test("no weather → weatherAdaptation is inactive", () => {
  const p = plan();
  assert.equal(p.weatherAdaptation.active, false);
  assert.equal(p.weatherAdaptation.badge, "");
});

test("mild/clear weather → weatherAdaptation is inactive", () => {
  const p = plan(W_MILD);
  assert.equal(p.weatherAdaptation.active, false);
  assert.equal(p.weatherAdaptation.badge, "");
});

test("storm → Move row contains Indoor label", () => {
  const p = plan(W_STORM);
  const moveRow = p.pillarRows.find((r) => r.pillar === "move");
  assert.ok(moveRow, "move pillar row must exist");
  assert.ok(
    moveRow.label.toLowerCase().includes("indoor"),
    `Expected "Indoor" in label, got: ${moveRow.label}`,
  );
  assert.ok(
    moveRow.reason.toLowerCase().includes("sturm"),
    `Expected "Sturm" in reason, got: ${moveRow.reason}`,
  );
});

test("storm → training window is Indoor, flexibel", () => {
  const p = plan(W_STORM);
  const trainRow = p.scheduleRows.find((r) => r.id === "sch-training");
  assert.ok(trainRow, "training schedule row must exist");
  assert.ok(
    trainRow.time?.toLowerCase().includes("indoor"),
    `Expected "Indoor" in training time, got: ${trainRow.time}`,
  );
  assert.ok(
    trainRow.time?.toLowerCase().includes("flexibel"),
    `Expected "flexibel" in training time, got: ${trainRow.time}`,
  );
});

test("storm → weatherAdaptation badge contains 'Sturm'", () => {
  const p = plan(W_STORM);
  assert.equal(p.weatherAdaptation.active, true);
  assert.ok(
    p.weatherAdaptation.badge.includes("Sturm"),
    `badge: ${p.weatherAdaptation.badge}`,
  );
});

test("rain → Move row contains Indoor label", () => {
  const p = plan(W_RAIN);
  const moveRow = p.pillarRows.find((r) => r.pillar === "move");
  assert.ok(moveRow);
  assert.ok(
    moveRow.label.toLowerCase().includes("indoor"),
    `Expected "Indoor" in label, got: ${moveRow.label}`,
  );
  assert.ok(
    moveRow.reason.toLowerCase().includes("regen"),
    `Expected "Regen" in reason, got: ${moveRow.reason}`,
  );
});

test("rain → training window is Indoor, 09:00–11:00", () => {
  const p = plan(W_RAIN);
  const trainRow = p.scheduleRows.find((r) => r.id === "sch-training");
  assert.ok(trainRow);
  assert.ok(
    trainRow.time?.includes("Indoor"),
    `Expected "Indoor" in time, got: ${trainRow.time}`,
  );
  assert.ok(
    trainRow.time?.includes("09:00"),
    `Expected 09:00 in time, got: ${trainRow.time}`,
  );
});

test("rain → weatherAdaptation badge contains 'Regen'", () => {
  const p = plan(W_RAIN);
  assert.equal(p.weatherAdaptation.active, true);
  assert.ok(
    p.weatherAdaptation.badge.includes("Regen"),
    `badge: ${p.weatherAdaptation.badge}`,
  );
});

test("extreme heat ≥33°C → Move row contains Indoor label", () => {
  const p = plan(W_EXTREME_HEAT);
  const moveRow = p.pillarRows.find((r) => r.pillar === "move");
  assert.ok(moveRow);
  assert.ok(
    moveRow.label.toLowerCase().includes("indoor"),
    `Expected "Indoor" in label, got: ${moveRow.label}`,
  );
  assert.ok(
    moveRow.reason.includes("35"),
    `Expected temperature in reason, got: ${moveRow.reason}`,
  );
});

test("extreme heat ≥33°C → training window is shifted to early morning or late evening", () => {
  const p = plan(W_EXTREME_HEAT);
  const trainRow = p.scheduleRows.find((r) => r.id === "sch-training");
  assert.ok(trainRow);
  // Must be "06:00–08:00 oder 20:00+"
  assert.ok(
    trainRow.time?.includes("06:00"),
    `Expected early morning slot in time, got: ${trainRow.time}`,
  );
  assert.ok(
    trainRow.time?.includes("20:00"),
    `Expected late evening slot in time, got: ${trainRow.time}`,
  );
});

test("extreme heat ≥33°C → weatherAdaptation badge contains temperature", () => {
  const p = plan(W_EXTREME_HEAT);
  assert.equal(p.weatherAdaptation.active, true);
  assert.ok(
    p.weatherAdaptation.badge.includes("35"),
    `badge: ${p.weatherAdaptation.badge}`,
  );
  assert.ok(
    p.weatherAdaptation.badge.toLowerCase().includes("indoor"),
    `badge should mention indoor: ${p.weatherAdaptation.badge}`,
  );
});

test("moderate heat 28°C → Move reason mentions temperature and time guidance", () => {
  const p = plan(W_MODERATE_HEAT_LOW);
  const moveRow = p.pillarRows.find((r) => r.pillar === "move");
  assert.ok(moveRow);
  assert.ok(
    moveRow.reason.includes("28"),
    `Expected temperature in reason, got: ${moveRow.reason}`,
  );
});

test("moderate heat 28°C → training window is shifted to morning/evening edges", () => {
  const p = plan(W_MODERATE_HEAT_LOW);
  const trainRow = p.scheduleRows.find((r) => r.id === "sch-training");
  assert.ok(trainRow);
  assert.ok(
    trainRow.time?.includes("06:30") || trainRow.time?.includes("19:00"),
    `Expected cooler-edge time slots, got: ${trainRow.time}`,
  );
});

test("moderate heat 28°C → weatherAdaptation badge contains temperature and 'reduziert'", () => {
  const p = plan(W_MODERATE_HEAT_LOW);
  assert.equal(p.weatherAdaptation.active, true);
  assert.ok(
    p.weatherAdaptation.badge.includes("28"),
    `badge: ${p.weatherAdaptation.badge}`,
  );
  assert.ok(
    p.weatherAdaptation.badge.toLowerCase().includes("reduziert"),
    `badge should mention reduction: ${p.weatherAdaptation.badge}`,
  );
});

test("moderate heat 31°C → still reduced (not Indoor) and badge shows 31", () => {
  const p = plan(W_MODERATE_HEAT_HIGH);
  const moveRow = p.pillarRows.find((r) => r.pillar === "move");
  assert.ok(moveRow);
  // At 31°C it should NOT be indoor (that starts at 33).
  assert.ok(
    !moveRow.label.toLowerCase().includes("indoor"),
    `Should NOT be Indoor at 31°C, got: ${moveRow.label}`,
  );
  assert.equal(p.weatherAdaptation.active, true);
  assert.ok(p.weatherAdaptation.badge.includes("31"), `badge: ${p.weatherAdaptation.badge}`);
});

test("cold ≤−5°C → Move reason mentions temperature and warm-up guidance", () => {
  const p = plan(W_COLD);
  const moveRow = p.pillarRows.find((r) => r.pillar === "move");
  assert.ok(moveRow);
  assert.ok(
    moveRow.reason.includes("-8"),
    `Expected temperature in reason, got: ${moveRow.reason}`,
  );
  assert.ok(
    moveRow.reason.toLowerCase().includes("aufwärm"),
    `Expected warm-up mention in reason, got: ${moveRow.reason}`,
  );
});

test("cold ≤−5°C → training window shifts to midday (well-recovered day)", () => {
  const day = mkStrongDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  const p = buildDailyOperatingPlan(day, hist, score, GOAL, W_COLD);
  const trainRow = p.scheduleRows.find((r) => r.id === "sch-training");
  assert.ok(trainRow);
  assert.ok(
    trainRow.time?.includes("11:00"),
    `Expected midday window, got: ${trainRow.time}`,
  );
});

test("cold ≤−5°C → weatherAdaptation badge contains temperature and 'Aufwärmen'", () => {
  const p = plan(W_COLD);
  assert.equal(p.weatherAdaptation.active, true);
  assert.ok(p.weatherAdaptation.badge.includes("-8"), `badge: ${p.weatherAdaptation.badge}`);
  assert.ok(
    p.weatherAdaptation.badge.toLowerCase().includes("aufwärmen"),
    `badge should mention warm-up: ${p.weatherAdaptation.badge}`,
  );
});

test("no weather → plan output is identical to same plan without weather arg", () => {
  const day = mkDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  const withoutWeather = buildDailyOperatingPlan(day, hist, score, GOAL);
  const withUndefined = buildDailyOperatingPlan(day, hist, score, GOAL, undefined);
  assert.deepEqual(withoutWeather, withUndefined);
});

test("weather does not modify Recover, Fuel, or Mind pillar rows", () => {
  const baseline = plan();
  const stormy = plan(W_STORM);

  const get = (p: ReturnType<typeof plan>, pillar: string) =>
    p.pillarRows.find((r) => r.pillar === pillar);

  assert.deepEqual(get(baseline, "recover"), get(stormy, "recover"));
  assert.deepEqual(get(baseline, "fuel"), get(stormy, "fuel"));
  assert.deepEqual(get(baseline, "mind"), get(stormy, "mind"));
});

// ================================================================
// adaptSingleWorkout — running engine workout-level degradation
// ================================================================

function mkWorkout(over: Partial<RunningWorkout> = {}): RunningWorkout {
  return {
    id: "w1",
    week: 1,
    day: 1,
    kind: "intervall",
    title: "Intervalltraining",
    description: "VO₂max-Block",
    distanceKm: 8,
    targetPaceSecPerKm: 280,
    targetHRZone: 5,
    durationMin: 45,
    status: "planned",
    rationale: "Test workout",
    ...over,
  };
}

function mkScore(recoverScore = 72) {
  return {
    total: 74,
    pillars: { recover: { score: recoverScore } },
  };
}

test("adaptSingleWorkout: storm forces easy indoor kind + caps distance ≤4 km", () => {
  const day = mkDay({ hrv: 68, restingHR: 50, subjectiveRecovery: 4, soreness: 1.5, trainingLoad: 60 });
  const hist = histOf(day);
  const result = adaptSingleWorkout(mkWorkout(), day, hist, mkScore(80), W_STORM);
  assert.equal(result.adapted, true);
  assert.ok(
    result.workout.kind === "easy" || result.workout.kind === "recovery",
    `Expected easy/recovery kind for storm, got: ${result.workout.kind}`,
  );
  assert.ok(
    result.workout.distanceKm <= 4,
    `Expected distance ≤ 4 km for storm, got: ${result.workout.distanceKm}`,
  );
  assert.ok(
    result.workout.title.toLowerCase().includes("indoor"),
    `Expected "Indoor" in title, got: ${result.workout.title}`,
  );
  assert.ok(result.reason.toLowerCase().includes("sturm"), `reason: ${result.reason}`);
});

test("adaptSingleWorkout: rain forces easy indoor kind + caps distance ≤4 km", () => {
  const day = mkDay({ hrv: 68, restingHR: 50, subjectiveRecovery: 4, soreness: 1.5, trainingLoad: 60 });
  const hist = histOf(day);
  const result = adaptSingleWorkout(mkWorkout(), day, hist, mkScore(80), W_RAIN);
  assert.equal(result.adapted, true);
  assert.ok(
    result.workout.kind === "easy" || result.workout.kind === "recovery",
    `Expected easy/recovery kind for rain, got: ${result.workout.kind}`,
  );
  assert.ok(result.workout.distanceKm <= 4, `Expected distance ≤4 km, got: ${result.workout.distanceKm}`);
  assert.ok(
    result.workout.title.toLowerCase().includes("indoor"),
    `Expected "Indoor" in title, got: ${result.workout.title}`,
  );
  assert.ok(result.reason.toLowerCase().includes("starkregen") || result.reason.toLowerCase().includes("regen"), `reason: ${result.reason}`);
});

test("adaptSingleWorkout: extreme heat ≥33°C forces easy indoor kind + caps distance ≤4 km", () => {
  const day = mkDay({ hrv: 68, restingHR: 50, subjectiveRecovery: 4, soreness: 1.5, trainingLoad: 60 });
  const hist = histOf(day);
  const result = adaptSingleWorkout(mkWorkout(), day, hist, mkScore(80), W_EXTREME_HEAT);
  assert.equal(result.adapted, true);
  assert.ok(
    result.workout.kind === "easy" || result.workout.kind === "recovery",
    `Expected easy/recovery kind for extreme heat, got: ${result.workout.kind}`,
  );
  assert.ok(result.workout.distanceKm <= 4, `Expected distance ≤4 km, got: ${result.workout.distanceKm}`);
  assert.ok(
    result.workout.title.toLowerCase().includes("indoor"),
    `Expected "Indoor" in title, got: ${result.workout.title}`,
  );
  assert.ok(result.reason.includes("35"), `reason should mention temperature: ${result.reason}`);
});

test("adaptSingleWorkout: moderate heat 28°C reduces intensity step (intervall → tempo)", () => {
  const day = mkDay({ hrv: 68, restingHR: 50, subjectiveRecovery: 4, soreness: 1.5, trainingLoad: 60 });
  const hist = histOf(day);
  const result = adaptSingleWorkout(mkWorkout({ kind: "intervall" }), day, hist, mkScore(80), W_MODERATE_HEAT_LOW);
  assert.equal(result.adapted, true);
  assert.equal(result.workout.kind, "tempo", `Expected tempo after moderate heat, got: ${result.workout.kind}`);
  assert.ok(
    result.workout.distanceKm < 8,
    `Expected reduced distance, got: ${result.workout.distanceKm}`,
  );
  assert.ok(result.reason.includes("28"), `reason should mention temperature: ${result.reason}`);
});

test("adaptSingleWorkout: moderate heat 28°C reduces long run → easy", () => {
  const day = mkDay({ hrv: 68, restingHR: 50, subjectiveRecovery: 4, soreness: 1.5, trainingLoad: 60 });
  const hist = histOf(day);
  const result = adaptSingleWorkout(
    mkWorkout({ kind: "long", distanceKm: 20, durationMin: 110 }),
    day,
    hist,
    mkScore(80),
    W_MODERATE_HEAT_LOW,
  );
  assert.equal(result.workout.kind, "easy");
  assert.ok(result.workout.distanceKm < 20);
});

test("adaptSingleWorkout: cold ≤−5°C does NOT change kind or distance, only annotates rationale", () => {
  const day = mkDay({ hrv: 68, restingHR: 50, subjectiveRecovery: 4, soreness: 1.5, trainingLoad: 60 });
  const hist = histOf(day);
  const original = mkWorkout({ kind: "easy", distanceKm: 8 });
  const result = adaptSingleWorkout(original, day, hist, mkScore(80), W_COLD);
  assert.equal(result.workout.kind, "easy", `Kind should not change for cold, got: ${result.workout.kind}`);
  assert.equal(result.workout.distanceKm, 8, `Distance should not change for cold`);
  assert.ok(
    result.workout.rationale.includes("-8") || result.reason.includes("-8"),
    `Expected temperature annotation, reason: ${result.reason}, rationale: ${result.workout.rationale}`,
  );
});

test("adaptSingleWorkout: no weather → no weather-driven adaptation", () => {
  const day = mkDay({ hrv: 68, restingHR: 50, subjectiveRecovery: 4, soreness: 1.5, trainingLoad: 60 });
  const hist = histOf(day);
  const result = adaptSingleWorkout(mkWorkout({ kind: "easy", distanceKm: 6 }), day, hist, mkScore(80));
  assert.equal(result.adapted, false);
  assert.equal(result.workout.kind, "easy");
  assert.equal(result.workout.distanceKm, 6);
});

// ================================================================
// buildWorkout — moveEngine gym-session indoor gating
// ================================================================

function mkWorkoutParams() {
  return {
    goal: "ganzkörper" as const,
    equipment: "gym" as const,
    level: "Fortgeschritten" as const,
    muscleFocus: [] as string[],
    durationMin: 45,
  };
}

test("buildWorkout: storm → gym session is structurally valid (does not crash)", () => {
  const day = mkDay();
  const result = buildWorkout(mkWorkoutParams(), day, 70, W_STORM);
  assert.ok(result.blocks.length > 0, "Expected at least one exercise block");
  assert.ok(result.title.length > 0);
});

test("buildWorkout: extreme heat ≥33°C → gym session is structurally valid", () => {
  const day = mkDay();
  const result = buildWorkout(mkWorkoutParams(), day, 70, W_EXTREME_HEAT);
  assert.ok(result.blocks.length > 0, "Expected at least one exercise block");
});

test("buildWorkout: rain → gym session is structurally valid", () => {
  const day = mkDay();
  const result = buildWorkout(mkWorkoutParams(), day, 70, W_RAIN);
  assert.ok(result.blocks.length > 0, "Expected at least one exercise block");
});

test("buildWorkout: cold ≤−5°C → gym session is structurally valid", () => {
  const day = mkDay();
  const result = buildWorkout(mkWorkoutParams(), day, 70, W_COLD);
  assert.ok(result.blocks.length > 0, "Expected at least one exercise block");
});

test("buildWorkout: no weather → gym session is structurally valid", () => {
  const day = mkDay();
  const result = buildWorkout(mkWorkoutParams(), day, 70);
  assert.ok(result.blocks.length > 0, "Expected at least one exercise block");
});

test("buildWorkout: extreme weather narrows exercise pool (stormy ≤ mild blocks)", () => {
  const day = mkDay();
  const mild = buildWorkout(mkWorkoutParams(), day, 70, W_MILD);
  const stormy = buildWorkout(mkWorkoutParams(), day, 70, W_STORM);
  // Both must produce at least one exercise.
  assert.ok(mild.blocks.length >= 1, "Mild session must still have exercises");
  assert.ok(stormy.blocks.length >= 1, "Stormy session must still have exercises");
  // The indoor pool (storm) may be equal or smaller than the full pool (mild).
  assert.ok(
    stormy.blocks.length <= mild.blocks.length,
    `Stormy session (${stormy.blocks.length} blocks) should not exceed mild session (${mild.blocks.length} blocks)`,
  );
});

// ================================================================
// Edge cases
// ================================================================

test("exact heat boundary 33°C is treated as Indoor (not heat-reduced)", () => {
  const exactly33 = mkWeather({ temperatureCelsius: 33, condition: "clear" });
  const p = plan(exactly33);
  const moveRow = p.pillarRows.find((r) => r.pillar === "move");
  assert.ok(moveRow);
  assert.ok(
    moveRow.label.toLowerCase().includes("indoor"),
    `33°C must trigger Indoor label, got: ${moveRow.label}`,
  );
});

test("32°C is heat-reduced (not Indoor)", () => {
  const heat32 = mkWeather({ temperatureCelsius: 32, condition: "clear" });
  const p = plan(heat32);
  const moveRow = p.pillarRows.find((r) => r.pillar === "move");
  assert.ok(moveRow);
  assert.ok(
    !moveRow.label.toLowerCase().includes("indoor"),
    `32°C must NOT trigger Indoor label, got: ${moveRow.label}`,
  );
  assert.equal(p.weatherAdaptation.active, true);
});

test("exact cold boundary −5°C is treated as extreme cold", () => {
  const exactlyCold = mkWeather({ temperatureCelsius: -5, condition: "clear" });
  const p = plan(exactlyCold);
  const moveRow = p.pillarRows.find((r) => r.pillar === "move");
  assert.ok(moveRow);
  assert.ok(
    moveRow.reason.includes("-5"),
    `−5°C must appear in reason, got: ${moveRow.reason}`,
  );
  assert.equal(p.weatherAdaptation.active, true);
});

test("−4°C is NOT extreme cold (no weather adaptation)", () => {
  const nearCold = mkWeather({ temperatureCelsius: -4, condition: "clear" });
  const p = plan(nearCold);
  assert.equal(
    p.weatherAdaptation.active,
    false,
    `−4°C should not trigger cold adaptation`,
  );
});

test("adaptSingleWorkout: exact heat boundary 33°C forces indoor", () => {
  const day = mkDay({ hrv: 68, restingHR: 50, subjectiveRecovery: 4, soreness: 1.5, trainingLoad: 60 });
  const hist = histOf(day);
  const exactly33 = mkWeather({ temperatureCelsius: 33, condition: "clear" });
  const result = adaptSingleWorkout(mkWorkout({ kind: "intervall" }), day, hist, mkScore(80), exactly33);
  assert.equal(result.adapted, true);
  assert.ok(
    result.workout.kind === "easy" || result.workout.kind === "recovery",
    `Expected indoor-forced kind at 33°C, got: ${result.workout.kind}`,
  );
});

test("adaptSingleWorkout: 32°C reduces load but does not force indoor", () => {
  const day = mkDay({ hrv: 68, restingHR: 50, subjectiveRecovery: 4, soreness: 1.5, trainingLoad: 60 });
  const hist = histOf(day);
  const heat32 = mkWeather({ temperatureCelsius: 32, condition: "clear" });
  const result = adaptSingleWorkout(mkWorkout({ kind: "intervall" }), day, hist, mkScore(80), heat32);
  assert.equal(result.adapted, true);
  assert.ok(
    !result.workout.title.toLowerCase().includes("indoor"),
    `32°C should not produce an Indoor title, got: ${result.workout.title}`,
  );
  assert.equal(result.workout.kind, "tempo", `Expected tempo at 32°C, got: ${result.workout.kind}`);
});

// ================================================================
// Mild weather deep-equality guarantee
// ================================================================

test("mild weather (18°C, clear) → plan output is deep-equal to no-weather plan", () => {
  const day = mkDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  const noWeather = buildDailyOperatingPlan(day, hist, score, GOAL);
  const mildWeather = buildDailyOperatingPlan(day, hist, score, GOAL, W_MILD);
  // Mild (18°C, clear) does not trigger any weather branch — plan must be identical.
  assert.deepEqual(noWeather, mildWeather);
});

// ================================================================
// adaptDailyWorkout — plan-context weather degradation
// ================================================================

/** A minimal RunningPlan with a single workout scheduled for today (2026-06-28).
 *  startDate = today so dayOffset=0, planWeek=1, dayOfWeek=1 → workout week=1 day=1. */
function mkPlan(workoutKind: RunningWorkout["kind"] = "intervall"): import("./types").RunningPlan {
  const workout: RunningWorkout = {
    id: "plan-w1",
    week: 1,
    day: 1,
    kind: workoutKind,
    title: "Intervalltraining",
    description: "VO₂max-Block",
    distanceKm: 10,
    targetPaceSecPerKm: 280,
    targetHRZone: 5,
    durationMin: 50,
    status: "planned",
    rationale: "Plan test workout",
  };
  return {
    id: "plan-1",
    goalType: "5k",
    title: "5K Plan",
    subtitle: "Zone-2-fokussierter Trainingsblock",
    totalWeeks: 8,
    currentWeek: 1,
    runsPerWeek: 3,
    startDate: "2026-06-28",
    workouts: [workout],
    adaptedForRecovery: false,
    rationale: "Test plan",
  };
}

function mkDailyScore(recoverScore = 80) {
  return { total: 74, pillars: { recover: { score: recoverScore } } };
}

test("adaptDailyWorkout: no weather → plan workout returned unchanged for good-recovery day", () => {
  const day = mkDay({ hrv: 70, restingHR: 50, subjectiveRecovery: 4.2, soreness: 1.5, trainingLoad: 55 });
  const hist = histOf(day);
  const result = adaptDailyWorkout(mkPlan("intervall"), day, hist, mkDailyScore(82));
  assert.ok(result.workout != null, "Should return a workout");
  assert.equal(result.workout!.kind, "intervall", `No weather should not change kind, got: ${result.workout!.kind}`);
  assert.equal(result.adapted, false);
});

test("adaptDailyWorkout: storm → forces easy indoor workout + caps distance ≤4 km", () => {
  const day = mkDay({ hrv: 70, restingHR: 50, subjectiveRecovery: 4.2, soreness: 1.5, trainingLoad: 55 });
  const hist = histOf(day);
  const result = adaptDailyWorkout(mkPlan("intervall"), day, hist, mkDailyScore(82), W_STORM);
  assert.ok(result.workout != null, "Should return a workout");
  assert.equal(result.adapted, true);
  assert.ok(
    result.workout!.kind === "easy" || result.workout!.kind === "recovery",
    `Expected easy/recovery for storm, got: ${result.workout!.kind}`,
  );
  assert.ok(result.workout!.distanceKm <= 4, `Expected distance ≤4 km, got: ${result.workout!.distanceKm}`);
  assert.ok(
    result.workout!.title.toLowerCase().includes("indoor"),
    `Expected "Indoor" in title, got: ${result.workout!.title}`,
  );
  assert.ok(result.reason.toLowerCase().includes("sturm"), `Reason should mention Sturm: ${result.reason}`);
});

test("adaptDailyWorkout: rain → forces easy indoor workout + caps distance ≤4 km", () => {
  const day = mkDay({ hrv: 70, restingHR: 50, subjectiveRecovery: 4.2, soreness: 1.5, trainingLoad: 55 });
  const hist = histOf(day);
  const result = adaptDailyWorkout(mkPlan("intervall"), day, hist, mkDailyScore(82), W_RAIN);
  assert.ok(result.workout != null, "Should return a workout");
  assert.equal(result.adapted, true);
  assert.ok(
    result.workout!.kind === "easy" || result.workout!.kind === "recovery",
    `Expected easy/recovery for rain, got: ${result.workout!.kind}`,
  );
  assert.ok(result.workout!.distanceKm <= 4, `Expected distance ≤4 km, got: ${result.workout!.distanceKm}`);
  assert.ok(
    result.workout!.title.toLowerCase().includes("indoor"),
    `Expected "Indoor" in title, got: ${result.workout!.title}`,
  );
});

test("adaptDailyWorkout: extreme heat ≥33°C → forces easy indoor + caps distance ≤4 km", () => {
  const day = mkDay({ hrv: 70, restingHR: 50, subjectiveRecovery: 4.2, soreness: 1.5, trainingLoad: 55 });
  const hist = histOf(day);
  const result = adaptDailyWorkout(mkPlan("tempo"), day, hist, mkDailyScore(82), W_EXTREME_HEAT);
  assert.ok(result.workout != null);
  assert.equal(result.adapted, true);
  assert.ok(
    result.workout!.kind === "easy" || result.workout!.kind === "recovery",
    `Expected easy/recovery for extreme heat, got: ${result.workout!.kind}`,
  );
  assert.ok(result.workout!.distanceKm <= 4, `Expected distance ≤4 km, got: ${result.workout!.distanceKm}`);
  assert.ok(result.reason.includes("35"), `Reason should mention temperature: ${result.reason}`);
});

test("adaptDailyWorkout: moderate heat 28°C → reduces intensity one step, reduces distance", () => {
  const day = mkDay({ hrv: 70, restingHR: 50, subjectiveRecovery: 4.2, soreness: 1.5, trainingLoad: 55 });
  const hist = histOf(day);
  const result = adaptDailyWorkout(mkPlan("intervall"), day, hist, mkDailyScore(82), W_MODERATE_HEAT_LOW);
  assert.ok(result.workout != null);
  assert.equal(result.adapted, true);
  assert.equal(
    result.workout!.kind,
    "tempo",
    `Expected intervall→tempo at 28°C, got: ${result.workout!.kind}`,
  );
  assert.ok(result.workout!.distanceKm < 10, `Expected reduced distance, got: ${result.workout!.distanceKm}`);
  assert.ok(result.reason.includes("28"), `Reason should mention temperature: ${result.reason}`);
});

test("adaptDailyWorkout: cold ≤−5°C → kind and distance unchanged, rationale annotated", () => {
  const day = mkDay({ hrv: 70, restingHR: 50, subjectiveRecovery: 4.2, soreness: 1.5, trainingLoad: 55 });
  const hist = histOf(day);
  const result = adaptDailyWorkout(mkPlan("easy"), day, hist, mkDailyScore(82), W_COLD);
  assert.ok(result.workout != null);
  // Cold does NOT change kind or distance — it only annotates.
  assert.equal(result.workout!.kind, "easy", `Kind should not change for cold, got: ${result.workout!.kind}`);
  assert.equal(result.workout!.distanceKm, 10, `Distance should not change for cold`);
  assert.ok(
    result.workout!.rationale.includes("-8") || result.reason.includes("-8"),
    `Expected temperature annotation, reason: ${result.reason}, rationale: ${result.workout!.rationale}`,
  );
});
