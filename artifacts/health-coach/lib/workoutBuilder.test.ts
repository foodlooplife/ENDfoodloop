// Deterministic regression tests for the Move workout builder.
//
// Guards: (1) determinism — same day + readiness → identical session;
// (2) calibration drives volume — low readiness yields a restorative
// Mobility/Zone-2 session, high readiness a key strength session;
// (3) run plans scale with distance and never produce NaN.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type { DayMetrics } from "./types";
import {
  buildWorkout,
  buildRunPlan,
  defaultRunDistance,
  recommendRunKind,
  RUN_KINDS,
} from "./workoutBuilder";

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

function histWithLoads(loads: number[]): DayMetrics[] {
  return loads.map((trainingLoad, i) =>
    mkDay({ date: `2026-04-${String(i + 1).padStart(2, "0")}`, trainingLoad }),
  );
}

function assertAllFinite(value: unknown, path = "root"): void {
  if (typeof value === "number") {
    assert.ok(Number.isFinite(value), `${path} is not finite: ${value}`);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => assertAllFinite(v, `${path}[${i}]`));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) assertAllFinite(v, `${path}.${k}`);
  }
}

const hist = histWithLoads(Array.from({ length: 30 }, () => 80));

// ============================================================
// 1. Determinism
// ============================================================
test("buildWorkout is deterministic for the same day + readiness", () => {
  const day = mkDay();
  const a = buildWorkout(day, hist, 80);
  const b = buildWorkout(day, hist, 80);
  assert.deepStrictEqual(a, b);
});

test("buildWorkout picks distinct exercises (no duplicate within a session)", () => {
  const w = buildWorkout(mkDay(), hist, 80);
  const ids = w.exercises.map((e) => e.exercise.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(w.exercises.length > 0);
});

// ============================================================
// 2. Calibration drives the session
// ============================================================
test("readiness selects the session type, and a key day carries more volume", () => {
  // Low recovery score forces capLevel 1 → restorative mobility session.
  const restorative = buildWorkout(mkDay({ soreness: 4 }), hist, 45);
  assert.equal(restorative.capLevel, 1);
  assert.equal(restorative.category, "mobility");
  assert.ok(restorative.exercises.length > 0);

  // Full readiness forces capLevel 3 → key strength session.
  const key = buildWorkout(mkDay({ soreness: 1, subjectiveRecovery: 4.5 }), hist, 88);
  assert.equal(key.capLevel, 3);
  assert.equal(key.category, "strength");
  assert.equal(key.exercises.length, 5);
  assert.equal(key.totalSets, 20); // 5 exercises × 4 sets

  // The key session is genuinely harder than the restorative one.
  assert.ok(key.estLoad > restorative.estLoad);
  assert.ok(key.totalSets > restorative.totalSets);
});

test("every planned set carries reps and a target RPE", () => {
  const w = buildWorkout(mkDay({ soreness: 1 }), hist, 80);
  for (const pe of w.exercises) {
    assert.ok(pe.sets >= 1);
    assert.ok(pe.reps >= 1);
    assert.ok(pe.targetRpe >= 1 && pe.targetRpe <= 10);
    assert.equal(pe.totalLoad, pe.loadPerSet * pe.sets);
  }
  assertAllFinite(w);
});

// ============================================================
// 3. Running plans
// ============================================================
test("recommendRunKind is deterministic and a valid kind", () => {
  const day = mkDay();
  const k = recommendRunKind(day, hist, 80);
  assert.equal(k, recommendRunKind(day, hist, 80));
  assert.ok(RUN_KINDS.includes(k));
});

test("low readiness recommends an easy run", () => {
  assert.equal(recommendRunKind(mkDay({ soreness: 4 }), hist, 45), "easy");
});

test("buildRunPlan scales duration, load and steps with distance", () => {
  const short = buildRunPlan("easy", 5, 80);
  const long = buildRunPlan("easy", 10, 80);
  assert.ok(long.durationMin > short.durationMin);
  assert.ok(long.estLoad > short.estLoad);
  // Same pace regardless of distance at the same readiness.
  assert.equal(short.paceSecPerKm, long.paceSecPerKm);
  assertAllFinite(short);
  assertAllFinite(long);
});

test("buildRunPlan clamps distance to a sane minimum", () => {
  const p = buildRunPlan("tempo", 0, 80);
  assert.ok(p.distanceKm >= 1);
});

test("lower recovery slows the target pace", () => {
  const fresh = buildRunPlan("tempo", 6, 85);
  const tired = buildRunPlan("tempo", 6, 50);
  assert.ok(tired.paceSecPerKm > fresh.paceSecPerKm);
});

test("defaultRunDistance returns a positive distance for every kind", () => {
  for (const k of RUN_KINDS) {
    assert.ok(defaultRunDistance(k) > 0);
  }
});
