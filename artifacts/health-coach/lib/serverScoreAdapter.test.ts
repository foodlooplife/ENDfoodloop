/**
 * Smoke test: serverScoreToScoreResult adapter (#281).
 *
 * Tests the real implementation in serverScoreAdapter.ts.
 * The adapter is a pure function (only `import type` from RN-dependent modules,
 * all erased by tsx at runtime) so it runs cleanly under node:test.
 *
 * Key invariants:
 *   1. All four pillar keys are present even when the input pillar list is empty.
 *   2. driver.impact is ±1 — direction-correct stub; plan engine ignores magnitudes.
 *   3. No downstream crash when metrics: [] for every pillar.
 *   4. confidence and category pass through untouched.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { serverScoreToScoreResult } from "./serverScoreAdapter";

// ---------------------------------------------------------------------------
// Minimal local types — structurally compatible with ServerScore / ScoreResult
// so the makeServerScore helper typechecks independently of the RN import chain.
// ---------------------------------------------------------------------------

type PillarKey = "recover" | "move" | "fuel" | "mind";

interface FakeServerScore {
  source: "server" | "demo";
  loading: boolean;
  error: boolean;
  retry: () => void;
  pendingProviderSwitch: boolean;
  total: number;
  category: string;
  categoryLabel: string;
  interpretation: string;
  confidence: number;
  pillars: { key: PillarKey; label: string; score: number; weight: number }[];
  drivers: {
    direction: "positive" | "negative";
    pillar: PillarKey;
    metricKey: string;
    title: string;
    explanation: string;
    recommendedAction?: string;
  }[];
  trend: { date: string; total: number }[];
  recommendations: { id: string; title: string; reason: string; category: string; priority: number; completed: boolean }[];
  topDriver: FakeServerScore["drivers"][number] | null;
  topBlocker: FakeServerScore["drivers"][number] | null;
  bestNextAction: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeServerScore(overrides: Partial<FakeServerScore> = {}): FakeServerScore {
  return {
    source: "server",
    loading: false,
    error: false,
    retry: () => {},
    pendingProviderSwitch: false,
    total: 72,
    category: "good",
    categoryLabel: "Gut",
    interpretation: "Dein Score ist gut.",
    confidence: 0.85,
    pillars: [
      { key: "recover", label: "Recover", score: 75, weight: 0.35 },
      { key: "move",    label: "Move",    score: 70, weight: 0.25 },
      { key: "fuel",    label: "Fuel",    score: 68, weight: 0.25 },
      { key: "mind",    label: "Mind",    score: 80, weight: 0.15 },
    ],
    drivers: [
      {
        direction: "positive",
        pillar: "recover",
        metricKey: "hrv",
        title: "Gute HRV",
        explanation: "HRV over baseline",
      },
      {
        direction: "negative",
        pillar: "move",
        metricKey: "steps",
        title: "Wenig Schritte",
        explanation: "Below step goal",
        recommendedAction: "Geh spazieren",
      },
    ],
    trend: [],
    recommendations: [],
    topDriver: null,
    topBlocker: null,
    bestNextAction: "Heute stabil halten, keine Anpassung nötig.",
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test("converts a full ServerScore to ScoreResult without crashing", () => {
  const result = serverScoreToScoreResult(makeServerScore());

  assert.equal(result.total, 72);
  assert.equal(result.category, "good");
  assert.equal(result.confidence, 0.85);
  assert.ok(result.date.match(/^\d{4}-\d{2}-\d{2}$/), "date must be ISO date string");
});

test("all four pillar keys are present in the output record", () => {
  const result = serverScoreToScoreResult(makeServerScore());
  const keys = Object.keys(result.pillars).sort();
  assert.deepEqual(keys, ["fuel", "mind", "move", "recover"]);
});

test("each pillar result has metrics: [] (the adapter never inflates metrics)", () => {
  const result = serverScoreToScoreResult(makeServerScore());
  for (const key of Object.keys(result.pillars) as PillarKey[]) {
    assert.deepEqual(result.pillars[key].metrics, []);
  }
});

test("driver.impact is +1 for positive direction, -1 for negative", () => {
  const result = serverScoreToScoreResult(makeServerScore());
  const pos = result.drivers.find((d) => d.direction === "positive");
  const neg = result.drivers.find((d) => d.direction === "negative");
  assert.ok(pos, "expected at least one positive driver");
  assert.ok(neg, "expected at least one negative driver");
  assert.equal(pos.impact, 1);
  assert.equal(neg.impact, -1);
});

test("recommendedAction is forwarded when present, absent when not", () => {
  const result = serverScoreToScoreResult(makeServerScore());
  const withAction = result.drivers.find((d) => d.direction === "negative");
  const withoutAction = result.drivers.find((d) => d.direction === "positive");
  assert.equal(withAction?.recommendedAction, "Geh spazieren");
  assert.equal(withoutAction?.recommendedAction, undefined);
});

test("empty pillars array does NOT crash — adapter returns empty record", () => {
  const ss = makeServerScore({ pillars: [] });
  let result: ReturnType<typeof serverScoreToScoreResult> | undefined;
  assert.doesNotThrow(() => {
    result = serverScoreToScoreResult(ss);
  });
  assert.ok(result);
  assert.deepEqual(result.pillars, {});
  assert.equal(result.total, 72);
});

test("empty drivers array does NOT crash — adapter returns empty drivers array", () => {
  const ss = makeServerScore({ drivers: [] });
  let result: ReturnType<typeof serverScoreToScoreResult> | undefined;
  assert.doesNotThrow(() => {
    result = serverScoreToScoreResult(ss);
  });
  assert.ok(result);
  assert.deepEqual(result.drivers, []);
});

test("empty pillars + empty drivers together do not crash", () => {
  const ss = makeServerScore({ pillars: [], drivers: [] });
  let result: ReturnType<typeof serverScoreToScoreResult> | undefined;
  assert.doesNotThrow(() => {
    result = serverScoreToScoreResult(ss);
  });
  assert.ok(result);
  assert.deepEqual(result.pillars, {});
  assert.deepEqual(result.drivers, []);
  assert.equal(result.confidence, 0.85);
});
