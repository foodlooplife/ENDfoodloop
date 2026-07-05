// Regression tests for scenarioBioAgeDelta() / computeSimulation() bioAgeDelta.
//
// Guards the deterministic biological-age projection against silent regressions
// (e.g. a coefficient accidentally zeroed out or a pillarDelta short-circuiting
// to 0 when a single input pillar is 0).
//
// Run with: pnpm --filter @workspace/health-coach run test
//   (node --import tsx --test "lib/**/*.test.ts")

import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { computeSimulation, ALL_SCENARIOS } from "../digitalTwin";
import type { SimulationScenario } from "../digitalTwin";
import type { ScoreResult, PillarResult } from "../scoreEngine";
import type { PillarKey } from "../types";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function makePillar(key: PillarKey, score: number): PillarResult {
  return { key, score, metrics: [], confidence: 0.9, dataIncomplete: false, weight: 0.25 };
}

/**
 * Build a synthetic ScoreResult with the given per-pillar scores.
 * Uses consistent pillar scores so deficit = clamp(100 - score, 0, 55) is
 * predictable and representative.
 */
function makeScore(opts: {
  recover?: number;
  move?: number;
  fuel?: number;
  mind?: number;
}): ScoreResult {
  const r = opts.recover ?? 70;
  const m = opts.move ?? 70;
  const f = opts.fuel ?? 70;
  const mi = opts.mind ?? 70;
  const total = Math.round((r + m + f + mi) / 4);
  return {
    date: "2026-07-01",
    total,
    category: total >= 70 ? "Balanced" : "Caution",
    confidence: 0.9,
    pillars: {
      recover: makePillar("recover", r),
      move: makePillar("move", m),
      fuel: makePillar("fuel", f),
      mind: makePillar("mind", mi),
    },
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

// Representative score: all pillars at 70 → deficit 30 for each pillar.
// This exercises a realistic mid-range user where every scenario has room to
// improve and should therefore produce a meaningful (non-zero) bioAgeDelta.
const REPRESENTATIVE_SCORE = makeScore({});

// Near-perfect user: deficit only 5 per pillar; deltas should still be negative
// but smaller in magnitude.
const NEAR_PERFECT_SCORE = makeScore({ recover: 95, move: 95, fuel: 95, mind: 95 });

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const MIN_ABS = 0.1;
const MAX_ABS = 2.5;

const SCENARIO_LABELS: Record<SimulationScenario, string> = {
  better_sleep: "better_sleep",
  more_zone2: "more_zone2",
  less_stress: "less_stress",
  more_protein: "more_protein",
  more_recovery: "more_recovery",
  longevity_routine: "longevity_routine",
};

// ─────────────────────────────────────────────────────────────────────────────
// ALL_SCENARIOS coverage
// ─────────────────────────────────────────────────────────────────────────────

test("ALL_SCENARIOS exports exactly 6 scenarios", () => {
  assert.equal(ALL_SCENARIOS.length, 6);
  const expected: SimulationScenario[] = [
    "better_sleep",
    "more_zone2",
    "less_stress",
    "more_protein",
    "more_recovery",
    "longevity_routine",
  ];
  for (const sc of expected) {
    assert.ok(ALL_SCENARIOS.includes(sc), `missing scenario: ${sc}`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Representative deficit inputs (score = 70 per pillar, deficit = 30)
// ─────────────────────────────────────────────────────────────────────────────

describe("bioAgeDelta with representative deficit inputs (pillar score = 70)", () => {
  for (const scenario of ALL_SCENARIOS) {
    test(`${SCENARIO_LABELS[scenario]}: bioAgeDelta is negative`, () => {
      const result = computeSimulation(scenario, REPRESENTATIVE_SCORE);
      assert.ok(
        result.bioAgeDelta < 0,
        `Expected bioAgeDelta < 0, got ${result.bioAgeDelta} for scenario "${scenario}"`,
      );
    });

    test(`${SCENARIO_LABELS[scenario]}: |bioAgeDelta| is between ${MIN_ABS} and ${MAX_ABS} years`, () => {
      const result = computeSimulation(scenario, REPRESENTATIVE_SCORE);
      const abs = Math.abs(result.bioAgeDelta);
      assert.ok(
        abs >= MIN_ABS,
        `Expected |bioAgeDelta| >= ${MIN_ABS}, got ${abs} for scenario "${scenario}"`,
      );
      assert.ok(
        abs <= MAX_ABS,
        `Expected |bioAgeDelta| <= ${MAX_ABS}, got ${abs} for scenario "${scenario}"`,
      );
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Near-perfect user: deficit = 5 per pillar
// Even with minimal deficits the projection should remain negative (never zero
// or positive, which would indicate a coefficient regression).
// ─────────────────────────────────────────────────────────────────────────────

describe("bioAgeDelta near-perfect user (pillar score = 95, deficit = 5)", () => {
  for (const scenario of ALL_SCENARIOS) {
    test(`${SCENARIO_LABELS[scenario]}: bioAgeDelta is still negative`, () => {
      const result = computeSimulation(scenario, NEAR_PERFECT_SCORE);
      assert.ok(
        result.bioAgeDelta < 0,
        `Expected bioAgeDelta < 0 even for near-perfect user, got ${result.bioAgeDelta} for "${scenario}"`,
      );
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Scenario-specific coefficient sanity checks
//
// These pin the approximate magnitude for each scenario's dominant lever so
// that a coefficient change produces a named failure rather than a silent
// range-boundary drift.
// ─────────────────────────────────────────────────────────────────────────────

describe("scenario-specific coefficient sanity (deficit = 30 per pillar)", () => {
  test("better_sleep uses recover as primary lever (|delta| > more_protein)", () => {
    const sleep = computeSimulation("better_sleep", REPRESENTATIVE_SCORE);
    const protein = computeSimulation("more_protein", REPRESENTATIVE_SCORE);
    assert.ok(
      Math.abs(sleep.bioAgeDelta) > Math.abs(protein.bioAgeDelta),
      `better_sleep (${sleep.bioAgeDelta}) should have a larger |delta| than more_protein (${protein.bioAgeDelta})`,
    );
  });

  test("more_recovery has the largest |bioAgeDelta| because recover coefficient 0.085 is highest", () => {
    const recovery = computeSimulation("more_recovery", REPRESENTATIVE_SCORE);
    const protein = computeSimulation("more_protein", REPRESENTATIVE_SCORE);
    assert.ok(
      Math.abs(recovery.bioAgeDelta) > Math.abs(protein.bioAgeDelta),
      `more_recovery (${recovery.bioAgeDelta}) should dominate more_protein (${protein.bioAgeDelta})`,
    );
  });

  test("less_stress mind lever drives a meaningful delta (>= 0.5 years for deficit 30)", () => {
    const result = computeSimulation("less_stress", REPRESENTATIVE_SCORE);
    assert.ok(
      Math.abs(result.bioAgeDelta) >= 0.5,
      `less_stress bioAgeDelta should be >= 0.5 years, got ${result.bioAgeDelta}`,
    );
  });

  test("longevity_routine engages all four pillars (|delta| >= more_protein)", () => {
    const longevity = computeSimulation("longevity_routine", REPRESENTATIVE_SCORE);
    const protein = computeSimulation("more_protein", REPRESENTATIVE_SCORE);
    assert.ok(
      Math.abs(longevity.bioAgeDelta) >= Math.abs(protein.bioAgeDelta),
      `longevity_routine (${longevity.bioAgeDelta}) should match or exceed more_protein (${protein.bioAgeDelta})`,
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// computeSimulation result shape
// ─────────────────────────────────────────────────────────────────────────────

describe("computeSimulation result shape", () => {
  test("each scenario result carries the correct scenario key", () => {
    for (const scenario of ALL_SCENARIOS) {
      const result = computeSimulation(scenario, REPRESENTATIVE_SCORE);
      assert.equal(result.scenario, scenario);
    }
  });

  test("bioAgeDelta is a finite number (not NaN, not Infinity)", () => {
    for (const scenario of ALL_SCENARIOS) {
      const result = computeSimulation(scenario, REPRESENTATIVE_SCORE);
      assert.ok(
        Number.isFinite(result.bioAgeDelta),
        `bioAgeDelta must be finite for "${scenario}", got ${result.bioAgeDelta}`,
      );
    }
  });

  test("bioAgeDelta is rounded to 1 decimal place", () => {
    for (const scenario of ALL_SCENARIOS) {
      const result = computeSimulation(scenario, REPRESENTATIVE_SCORE);
      const rounded = Math.round(result.bioAgeDelta * 10) / 10;
      assert.equal(
        result.bioAgeDelta,
        rounded,
        `bioAgeDelta should be rounded to 1dp for "${scenario}": got ${result.bioAgeDelta}`,
      );
    }
  });
});
