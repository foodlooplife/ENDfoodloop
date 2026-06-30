// Regression tests for computeTwinRecommendations — pattern negative feedback
// integration.
//
// Guards:
//   1. No disputes → recommendations ordered by lowest pillar score
//   2. One disputed pattern (negCount >= 3) → its pillar is pushed back in ranking
//   3. Two taps on a pattern (negCount < 3) → no effect on ranking
//   4. Mixed disputed/undisputed patterns on same pillar → pillar still penalised
//      (the disputed pattern alone is sufficient)
//   5. Multiple disputed patterns on same pillar → penalty accumulates
//   6. No patterns provided → falls back to plain score-based ranking
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type { DayMetrics } from "./types";
import { computeScore } from "./scoreEngine";
import { computeTwinRecommendations } from "./digitalTwin";
import type { TwinPattern } from "./twinPatterns";
import type { PatternNegativeMap } from "./twinMemory";

// ─── Fixtures ────────────────────────────────────────────────────────────────

function mkDay(over: Partial<DayMetrics> = {}): DayMetrics {
  return {
    date: "2026-06-28",
    hrv: 62,
    restingHR: 52,
    sleepDuration: 460,
    sleepEfficiency: 88,
    sleepConsistency: 81,
    subjectiveRecovery: 3.5,
    steps: 8000,
    activeMinutes: 48,
    trainingLoad: 90,
    mobilityMinutes: 15,
    soreness: 2,
    goalAdherence: 75,
    protein: 90,
    proteinTarget: 130,
    fiber: 25,
    hydration: 1.5,
    calories: 1900,
    calorieTarget: 2300,
    mealTimingScore: 74,
    supplementAdherence: 0.45,
    stress: 2.5,
    mood: 3.6,
    focus: 3.4,
    breathworkDone: false,
    ...over,
  };
}

function histOf(today: DayMetrics, n = 40): DayMetrics[] {
  const days: DayMetrics[] = [];
  for (let i = n - 1; i > 0; i--) {
    days.push(mkDay({ date: `2026-05-${String(((n - i) % 28) + 1).padStart(2, "0")}` }));
  }
  days.push(today);
  return days;
}

function mkPattern(id: string, pillars: DayMetrics["date"] extends string ? string[] : never): TwinPattern {
  return {
    id,
    title: `Pattern ${id}`,
    description: `Description for ${id}`,
    related_pillars: pillars as TwinPattern["related_pillars"],
    confidence: "Medium",
    evidence_count: 4,
    first_detected_at: "2026-06-01",
  };
}

// A day where recover is the clear weakest pillar (very poor sleep/HRV)
function recoverWeakDay(): DayMetrics {
  return mkDay({ hrv: 30, sleepDuration: 280, sleepEfficiency: 72, subjectiveRecovery: 2 });
}

// ─── Tests ────────────────────────────────────────────────────────────────────

test("no disputes — top rec is the weakest pillar", () => {
  const day = recoverWeakDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));

  const recs = computeTwinRecommendations(score, day, hist, {}, []);
  assert.equal(recs.length, 3);
  assert.equal(recs[0].pillar, "recover", "recover should be first when it is weakest and undisputed");
});

test("2 taps on a recover pattern — below threshold, no ranking change", () => {
  const day = recoverWeakDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));

  const patterns: TwinPattern[] = [mkPattern("sleep-consistency-hrv", ["recover"])];
  const patternNeg: PatternNegativeMap = { "pattern-sleep-consistency-hrv": 2 };

  const recs = computeTwinRecommendations(score, day, hist, patternNeg, patterns);
  assert.equal(recs[0].pillar, "recover", "2 taps < threshold — recover must still lead");
});

test("3 taps on recover pattern — pillar excluded from top-3 output", () => {
  const day = recoverWeakDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));

  const patterns: TwinPattern[] = [mkPattern("sleep-consistency-hrv", ["recover"])];
  const patternNeg: PatternNegativeMap = { "pattern-sleep-consistency-hrv": 3 };

  const recs = computeTwinRecommendations(score, day, hist, patternNeg, patterns);
  // With DISPUTED_PENALTY (200) recover's effective sort score jumps way above the
  // other pillars, pushing it out of the top-3 slice entirely — matching the
  // task requirement "patterns with negCount ≥ 3 are excluded from output".
  const pillarsInResult = recs.map((r) => r.pillar);
  assert.ok(!pillarsInResult.includes("recover"), "recover must be excluded from top-3 after 3 taps");
  assert.equal(recs.length, 3, "still returns exactly 3 recommendations");
});

test("disputed pattern on recover but undisputed pattern also covers recover — pillar still penalised", () => {
  const day = recoverWeakDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));

  const patterns: TwinPattern[] = [
    mkPattern("sleep-consistency-hrv", ["recover"]),     // disputed
    mkPattern("zone2-hrv", ["move", "recover"]),         // not disputed
  ];
  const patternNeg: PatternNegativeMap = { "pattern-sleep-consistency-hrv": 5 };

  const recs = computeTwinRecommendations(score, day, hist, patternNeg, patterns);
  assert.notEqual(
    recs[0].pillar,
    "recover",
    "one disputed pattern is enough to deprioritise recover even when another undisputed pattern covers it",
  );
});

test("multiple disputed patterns on same pillar — accumulate penalty", () => {
  const day = recoverWeakDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));

  const patterns: TwinPattern[] = [
    mkPattern("sleep-consistency-hrv", ["recover"]),
    mkPattern("hard-training-sleep", ["move", "recover"]),
  ];
  const patternNeg: PatternNegativeMap = {
    "pattern-sleep-consistency-hrv": 4,
    "pattern-hard-training-sleep": 3,
  };

  const recs = computeTwinRecommendations(score, day, hist, patternNeg, patterns);
  assert.notEqual(recs[0].pillar, "recover", "recover must be pushed back with two disputed patterns");
  assert.notEqual(recs[1].pillar, "recover", "recover must not appear in top-2 when doubly penalised");
});

test("no patterns provided — plain score-based ranking, no crash", () => {
  const day = recoverWeakDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));

  const recs = computeTwinRecommendations(score, day, hist);
  assert.equal(recs.length, 3);
  assert.equal(recs[0].pillar, "recover");
});

test("output always contains exactly 3 unique pillars", () => {
  const day = mkDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));

  const patterns: TwinPattern[] = [
    mkPattern("stress-mind", ["mind", "recover"]),
    mkPattern("movement-mood", ["move", "mind"]),
  ];
  const patternNeg: PatternNegativeMap = {
    "pattern-stress-mind": 3,
    "pattern-movement-mood": 5,
  };

  const recs = computeTwinRecommendations(score, day, hist, patternNeg, patterns);
  assert.equal(recs.length, 3);
  const pillars = new Set(recs.map((r) => r.pillar));
  assert.equal(pillars.size, 3, "all 3 results should be for distinct pillars");
});
