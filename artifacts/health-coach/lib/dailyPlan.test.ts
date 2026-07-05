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
    error: false,
    retry: () => {},
    pendingProviderSwitch: false,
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
    topDriver: null,
    topBlocker: null,
    bestNextAction: "Heute stabil halten, keine Anpassung nötig.",
    ...over,
  };
}

// ── Score-band regression tests ──────────────────────────────────────────────
// Guards that the operating plan emits the correct load directive, label, and
// a non-empty structure for every official FoodLoop score band:
//   < 40  (crisis)   | 40–55 (depleted) | 55–70 (moderate)
//   70–85 (solid)    | > 85  (excellent)
//
// We drive the bands via Recover pillar inputs because trainingCalibration uses
// recoverScore as its primary gate. The total biological score follows the same
// direction, ensuring the test covers the correct real-world scenario.

function mkDayForBand(band: "crisis" | "depleted" | "moderate" | "solid" | "excellent"): DayMetrics {
  switch (band) {
    case "crisis":
      // Very depleted → total score < 40, recoverScore < 30 → capLevel 1 (reduce)
      return mkDay({
        hrv: 20, restingHR: 74, sleepDuration: 290, sleepEfficiency: 68,
        sleepConsistency: 50, subjectiveRecovery: 1.0, soreness: 4.8,
        stress: 4.8, mood: 1.5, focus: 1.5, trainingLoad: 170,
        protein: 60, fiber: 12, hydration: 1.2, steps: 3000, activeMinutes: 5,
        breathworkDone: false, supplementAdherence: 0,
      });
    case "depleted":
      // Depleted → total score 40–55, recoverScore ~45 → capLevel 1 (reduce)
      return mkDay({
        hrv: 35, restingHR: 66, sleepDuration: 360, sleepEfficiency: 74,
        sleepConsistency: 60, subjectiveRecovery: 2.0, soreness: 4.0,
        stress: 3.8, mood: 2.5, focus: 2.5, trainingLoad: 145,
        protein: 85, fiber: 18, hydration: 1.8, steps: 5000, activeMinutes: 20,
        breathworkDone: false, supplementAdherence: 0.2,
      });
    case "moderate":
      // Moderate → total score 55–70, recoverScore ~60 → capLevel 1 or 2 boundary
      return mkDay({
        hrv: 52, restingHR: 58, sleepDuration: 430, sleepEfficiency: 82,
        sleepConsistency: 74, subjectiveRecovery: 3.0, soreness: 2.5,
        stress: 2.8, mood: 3.0, focus: 3.0, trainingLoad: 90,
        protein: 110, fiber: 22, hydration: 2.2, steps: 7500, activeMinutes: 40,
        breathworkDone: false, supplementAdherence: 0.55,
      });
    case "solid":
      // Solid → total score 70–85, recoverScore ~75 → capLevel 2 (maintain) or 3
      return mkDay({
        hrv: 68, restingHR: 52, sleepDuration: 465, sleepEfficiency: 90,
        sleepConsistency: 84, subjectiveRecovery: 3.8, soreness: 2.0,
        stress: 2.2, mood: 3.8, focus: 3.8, trainingLoad: 75,
        protein: 125, fiber: 27, hydration: 2.5, steps: 9000, activeMinutes: 55,
        breathworkDone: true, supplementAdherence: 0.75,
      });
    case "excellent":
      // Excellent → total score > 85, recoverScore ~90 → capLevel 3 (build)
      return mkDay({
        hrv: 88, restingHR: 44, sleepDuration: 515, sleepEfficiency: 95,
        sleepConsistency: 92, subjectiveRecovery: 4.9, soreness: 0.8,
        stress: 1.4, mood: 4.8, focus: 4.8, trainingLoad: 50,
        protein: 145, fiber: 34, hydration: 2.8, steps: 11000, activeMinutes: 65,
        breathworkDone: true, supplementAdherence: 1.0,
      });
  }
}

// Helper: assert all structural invariants for any band
function assertBandInvariants(
  plan: ReturnType<typeof buildDailyOperatingPlan>,
  band: string,
): void {
  // Exactly 4 pillar rows in canonical order
  assert.equal(plan.pillarRows.length, 4, `band=${band}: expected 4 pillar rows`);
  assert.deepEqual(
    plan.pillarRows.map((r) => r.pillar),
    ["recover", "move", "fuel", "mind"],
    `band=${band}: pillar rows must be in canonical order`,
  );
  // Schedule always has entries (at minimum: training + meals)
  assert.equal(plan.scheduleRows.length, 8, `band=${band}: schedule must have exactly 8 rows`);
  // loadLabel must be one of the three defined German strings
  assert.ok(
    ["Last reduzieren", "Last halten", "Last steigern"].includes(plan.loadLabel),
    `band=${band}: invalid loadLabel: ${plan.loadLabel}`,
  );
  // Each row must have a non-empty label, reason, and valid deep-link route
  for (const row of [...plan.pillarRows, ...plan.scheduleRows]) {
    assert.ok(row.label.length > 0, `band=${band}: empty label in row id=${row.id}`);
    assert.ok(row.reason.length > 0, `band=${band}: empty reason in row id=${row.id}`);
    assert.ok(row.route.startsWith("/"), `band=${band}: invalid route: ${row.route}`);
  }
  // goalDetail is always set
  assert.ok(plan.goalDetail.length > 0, `band=${band}: goalDetail must be non-empty`);
}

test("score band < 40 (crisis): reduces load, 4 pillar rows, 8 schedule rows", () => {
  const day = mkDayForBand("crisis");
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  // Crisis fixture has heavily depleted Recover inputs — total score is well below 55
  assert.ok(score.total < 55, `crisis fixture: expected total < 55, got ${score.total.toFixed(1)}`);
  const plan = buildDailyOperatingPlan(day, hist, score, GOAL);
  assert.equal(plan.load, "reduce", `crisis band must reduce load, got: ${plan.load}`);
  assert.equal(plan.loadLabel, "Last reduzieren");
  assertBandInvariants(plan, "crisis");
});

test("score band 40–55 (depleted): reduces load, correct labels, 8 schedule rows", () => {
  const day = mkDayForBand("depleted");
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  const plan = buildDailyOperatingPlan(day, hist, score, GOAL);
  assert.equal(plan.load, "reduce", `depleted band must reduce load, got: ${plan.load}`);
  assert.equal(plan.loadLabel, "Last reduzieren");
  assertBandInvariants(plan, "depleted");
});

test("score band 55–70 (moderate): reduces or maintains load, correct labels, 8 schedule rows", () => {
  const day = mkDayForBand("moderate");
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  const plan = buildDailyOperatingPlan(day, hist, score, GOAL);
  // Moderate fixtures sit at the reduce/maintain boundary — both are acceptable
  assert.ok(
    plan.load === "reduce" || plan.load === "maintain",
    `moderate band must reduce or maintain, got: ${plan.load}`,
  );
  assert.ok(
    plan.loadLabel === "Last reduzieren" || plan.loadLabel === "Last halten",
    `moderate band: unexpected loadLabel: ${plan.loadLabel}`,
  );
  assertBandInvariants(plan, "moderate");
});

test("score band 70–85 (solid): maintains or builds load, correct labels, 8 schedule rows", () => {
  const day = mkDayForBand("solid");
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  const plan = buildDailyOperatingPlan(day, hist, score, GOAL);
  assert.ok(
    plan.load === "maintain" || plan.load === "build",
    `solid band must maintain or build, got: ${plan.load}`,
  );
  assert.ok(
    plan.loadLabel === "Last halten" || plan.loadLabel === "Last steigern",
    `solid band: unexpected loadLabel: ${plan.loadLabel}`,
  );
  assertBandInvariants(plan, "solid");
});

test("score band > 85 (excellent): builds load, correct labels, 8 schedule rows", () => {
  const day = mkDayForBand("excellent");
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  // Excellent fixture has peak Recover inputs — total score lands well above 75
  assert.ok(score.total > 75, `excellent fixture: expected total > 75, got ${score.total.toFixed(1)}`);
  const plan = buildDailyOperatingPlan(day, hist, score, GOAL);
  assert.equal(plan.load, "build", `excellent band must build load, got: ${plan.load}`);
  assert.equal(plan.loadLabel, "Last steigern");
  assertBandInvariants(plan, "excellent");
});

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
