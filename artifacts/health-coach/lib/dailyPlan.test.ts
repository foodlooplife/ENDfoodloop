// Deterministic regression tests for the AI daily operating plan.
//
// Guards:
//   1. Determinism — same inputs → byte-identical plan.
//   2. Load directive responds to readiness: a depleted day reduces load,
//      a fully-recovered day builds.
//   3. Structure invariants: 4 pillar rows, a populated schedule, valid routes.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type { DayMetrics } from "./types";
import { computeScore } from "./scoreEngine";
import { buildDailyOperatingPlan } from "./dailyPlan";
import { serverScoreToScoreResult } from "./serverScoreAdapter";
import type { ServerScore } from "@/hooks/useServerScore";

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

/** History whose LAST element is today (the documented contract). */
function histOf(today: DayMetrics, n = 40): DayMetrics[] {
  const days: DayMetrics[] = [];
  for (let i = n - 1; i > 0; i--) {
    days.push(mkDay({ date: `2026-05-${String(((n - i) % 28) + 1).padStart(2, "0")}` }));
  }
  days.push(today);
  return days;
}

const GOAL = "Leistung & Recovery";

test("plan is deterministic — same input yields identical output", () => {
  const day = mkDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  const a = buildDailyOperatingPlan(day, hist, score, GOAL);
  const b = buildDailyOperatingPlan(day, hist, score, GOAL);
  assert.deepEqual(a, b);
});

test("structure invariants — 4 pillar rows, full schedule, valid routes", () => {
  const day = mkDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  const plan = buildDailyOperatingPlan(day, hist, score, GOAL);

  assert.equal(plan.pillarRows.length, 4);
  assert.deepEqual(
    plan.pillarRows.map((r) => r.pillar),
    ["recover", "move", "fuel", "mind"],
  );
  assert.equal(plan.scheduleRows.length, 8);

  for (const row of [...plan.pillarRows, ...plan.scheduleRows, ...plan.warnings]) {
    assert.ok(row.route.startsWith("/"), `route must be a deep link: ${row.route}`);
    assert.ok(row.label.length > 0, "label must be non-empty");
    assert.ok(row.reason.length > 0, "reason must be non-empty");
  }
});

test("depleted day reduces load; fully-recovered day builds", () => {
  // Depleted: low HRV, elevated RHR, short broken sleep, high soreness/stress.
  const depleted = mkDay({
    hrv: 34,
    restingHR: 64,
    sleepDuration: 350,
    sleepEfficiency: 74,
    sleepConsistency: 58,
    subjectiveRecovery: 1.8,
    soreness: 4.2,
    stress: 4.0,
    trainingLoad: 150,
  });
  const depletedHist = histOf(depleted);
  const depletedScore = computeScore(depleted, depletedHist.slice(0, -1));
  const depletedPlan = buildDailyOperatingPlan(depleted, depletedHist, depletedScore, GOAL);
  assert.equal(depletedPlan.load, "reduce");
  assert.equal(depletedPlan.loadLabel, "Last reduzieren");

  // Strong: high HRV, low RHR, long efficient sleep, fresh, low load.
  const strong = mkDay({
    hrv: 82,
    restingHR: 46,
    sleepDuration: 495,
    sleepEfficiency: 94,
    sleepConsistency: 90,
    subjectiveRecovery: 4.8,
    soreness: 1,
    stress: 1.6,
    trainingLoad: 55,
  });
  const strongHist = histOf(strong);
  const strongScore = computeScore(strong, strongHist.slice(0, -1));
  const strongPlan = buildDailyOperatingPlan(strong, strongHist, strongScore, GOAL);
  assert.equal(strongPlan.load, "build");
  assert.equal(strongPlan.loadLabel, "Last steigern");
});

test("plan recomputes when the score moves (limiting pillar reflected)", () => {
  const lowRecover = mkDay({ hrv: 36, restingHR: 63, sleepDuration: 360, subjectiveRecovery: 2 });
  const hist = histOf(lowRecover);
  const score = computeScore(lowRecover, hist.slice(0, -1));
  const plan = buildDailyOperatingPlan(lowRecover, hist, score, GOAL);
  // A depleted Recover day must surface a recover-limited goal detail.
  assert.ok(plan.limitingPillar !== null);
  assert.ok(plan.goalDetail.length > 0);
});

/** A minimal server score fixture (array-based pillars, no per-metric data). */
function mkServerScore(over: Partial<ServerScore> = {}): ServerScore {
  return {
    source: "server",
    loading: false,
    total: 71,
    category: "Solid",
    categoryLabel: "Solid",
    interpretation: "",
    confidence: 0.8,
    pillars: [
      { key: "recover", label: "Recover", score: 62, weight: 0.35 },
      { key: "move", label: "Move", score: 74, weight: 0.25 },
      { key: "fuel", label: "Fuel", score: 78, weight: 0.25 },
      { key: "mind", label: "Mind", score: 70, weight: 0.15 },
    ],
    drivers: [
      {
        direction: "negative",
        pillar: "recover",
        metricKey: "hrv",
        title: "HRV unter Baseline",
        explanation: "Deine HRV liegt unter dem 28-Tage-Schnitt.",
        recommendedAction: "Heute leichter trainieren.",
      },
    ],
    trend: [{ date: "2026-06-28", total: 71 }],
    recommendations: [],
    ...over,
  };
}

test("server-sourced score adapts into a valid, non-empty operating plan", () => {
  const day = mkDay();
  const hist = histOf(day);
  const score = serverScoreToScoreResult(mkServerScore());

  // The adapter path must yield the record shape the engine expects.
  assert.equal(Object.keys(score.pillars).length, 4);
  for (const k of ["recover", "move", "fuel", "mind"] as const) {
    assert.ok(score.pillars[k], `pillar ${k} must be present`);
    assert.deepEqual(score.pillars[k].metrics, []);
  }

  const plan = buildDailyOperatingPlan(day, hist, score, GOAL);

  // Plan never crashes or returns empty rows when scores come from the server.
  assert.equal(plan.pillarRows.length, 4);
  assert.deepEqual(
    plan.pillarRows.map((r) => r.pillar),
    ["recover", "move", "fuel", "mind"],
  );
  assert.ok(plan.scheduleRows.length > 0, "schedule rows must be non-empty");

  for (const row of [...plan.pillarRows, ...plan.scheduleRows, ...plan.warnings]) {
    assert.ok(row.route.startsWith("/"), `route must be a deep link: ${row.route}`);
    assert.ok(row.label.length > 0, "label must be non-empty");
    assert.ok(row.reason.length > 0, "reason must be non-empty");
  }
});
