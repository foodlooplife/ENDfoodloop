/**
 * Pure-logic regression tests for buildWidgetSnapshot.
 *
 * Guards against silent regressions in the iOS Home Screen / Apple Watch
 * snapshot: wrong score rounding, bad limiting-pillar selection, missing
 * best-action fallback chain, stale date, or broken updatedAt.
 *
 * Runner: pnpm --filter @workspace/health-coach run test
 *         (node --import tsx --test "lib/**\/*.test.ts")
 *
 * All imports are type-only in widgetSnapshot.ts so no React Native modules
 * are pulled in at runtime — the file is safe for the node test runner.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { buildWidgetSnapshot } from "./widgetSnapshot";
import type { WidgetSnapshot } from "./widgetSnapshot";

// ---------------------------------------------------------------------------
// Minimal fixture helpers
// ---------------------------------------------------------------------------

import type { ScoreResult, PillarResult, ScoreDriver, PillarKey } from "./types";

function pillar(key: PillarKey, score: number): PillarResult {
  return { key, score, metrics: [], confidence: 0.9, dataIncomplete: false, weight: 0.25 };
}

const DEFAULT_SAFETY = {
  biologicalScoreCapped: false,
  cappedAt: null,
  recoverMovePenaltyApplied: 0,
  moveIntenseBlocked: false,
  moveCapZone: null,
  recoverPriorityBoost: false,
  notes: [],
};

function driver(
  pillarKey: PillarKey,
  direction: "positive" | "negative",
  opts: { title?: string; recommendedAction?: string; impact?: number } = {},
): ScoreDriver {
  return {
    pillar: pillarKey,
    direction,
    metricKey: `${pillarKey}_metric`,
    impact: opts.impact ?? 5,
    title: opts.title ?? `${pillarKey} driver`,
    explanation: "test",
    recommendedAction: opts.recommendedAction,
  };
}

function makeScore(
  overrides: Partial<ScoreResult> & {
    pillarScores?: Partial<Record<PillarKey, number>>;
  } = {},
): ScoreResult {
  const ps = overrides.pillarScores ?? {};
  return {
    date: "2026-06-30",
    total: 77.4,
    category: "Strong",
    confidence: 0.9,
    pillars: {
      recover: pillar("recover", ps.recover ?? 66),
      move: pillar("move", ps.move ?? 79),
      fuel: pillar("fuel", ps.fuel ?? 93),
      mind: pillar("mind", ps.mind ?? 74),
    },
    drivers: overrides.drivers ?? [],
    topDriver: null,
    topBlocker: null,
    bestNextAction: "Heute stabil halten, keine Anpassung nötig.",
    safety: DEFAULT_SAFETY,
    crossPillarSignals: [],
    ...Object.fromEntries(
      Object.entries(overrides).filter(
        ([k]) => !["pillarScores", "pillars", "drivers"].includes(k),
      ),
    ),
  } as ScoreResult;
}

// ---------------------------------------------------------------------------
// Score & category
// ---------------------------------------------------------------------------

test("score is Math.round(total)", () => {
  assert.equal(buildWidgetSnapshot(makeScore({ total: 77.4 })).score, 77);
  assert.equal(buildWidgetSnapshot(makeScore({ total: 77.5 })).score, 78);
  assert.equal(buildWidgetSnapshot(makeScore({ total: 100 })).score, 100);
  assert.equal(buildWidgetSnapshot(makeScore({ total: 0 })).score, 0);
});

test("category is passed through unchanged", () => {
  const categories = ["Low", "Caution", "Balanced", "Strong", "Peak"] as const;
  for (const cat of categories) {
    const snap = buildWidgetSnapshot(makeScore({ category: cat }));
    assert.equal(snap.category, cat, `category ${cat} must pass through`);
  }
});

// ---------------------------------------------------------------------------
// Limiting pillar selection
// ---------------------------------------------------------------------------

test("limitingPillar is the pillar with the lowest score", () => {
  const snap = buildWidgetSnapshot(
    makeScore({ pillarScores: { recover: 40, move: 79, fuel: 93, mind: 74 } }),
  );
  assert.equal(snap.limitingPillar, "recover");
});

test("limitingPillar picks move when move is lowest", () => {
  const snap = buildWidgetSnapshot(
    makeScore({ pillarScores: { recover: 70, move: 30, fuel: 80, mind: 65 } }),
  );
  assert.equal(snap.limitingPillar, "move");
});

test("limitingPillar picks fuel when fuel is lowest", () => {
  const snap = buildWidgetSnapshot(
    makeScore({ pillarScores: { recover: 60, move: 70, fuel: 20, mind: 55 } }),
  );
  assert.equal(snap.limitingPillar, "fuel");
});

test("limitingPillar picks mind when mind is lowest", () => {
  const snap = buildWidgetSnapshot(
    makeScore({ pillarScores: { recover: 65, move: 72, fuel: 80, mind: 10 } }),
  );
  assert.equal(snap.limitingPillar, "mind");
});

test("limitingPillar is stable when all pillar scores are equal", () => {
  const snap = buildWidgetSnapshot(
    makeScore({ pillarScores: { recover: 50, move: 50, fuel: 50, mind: 50 } }),
  );
  // all tied — implementation picks first in iteration order (recover)
  assert.equal(snap.limitingPillar, "recover");
});

// ---------------------------------------------------------------------------
// Limiting pillar label
// ---------------------------------------------------------------------------

test("limitingPillarLabel maps all four pillar keys correctly", () => {
  const expected: Record<PillarKey, string> = {
    recover: "Recover",
    move: "Move",
    fuel: "Fuel",
    mind: "Mind",
  };
  for (const [key, label] of Object.entries(expected) as [PillarKey, string][]) {
    const scores: Record<PillarKey, number> = {
      recover: 80,
      move: 80,
      fuel: 80,
      mind: 80,
    };
    scores[key] = 10; // make this one the limiting pillar
    const snap = buildWidgetSnapshot(makeScore({ pillarScores: scores }));
    assert.equal(snap.limitingPillar, key, `limiting pillar should be ${key}`);
    assert.equal(
      snap.limitingPillarLabel,
      label,
      `label for ${key} should be "${label}"`,
    );
  }
});

// ---------------------------------------------------------------------------
// Best action selection (priority chain)
// ---------------------------------------------------------------------------

test("bestAction: negative driver of limiting pillar with recommendedAction wins", () => {
  const score = makeScore({
    pillarScores: { recover: 40, move: 79, fuel: 93, mind: 74 },
    drivers: [
      driver("move", "negative", { recommendedAction: "Take a walk", title: "Move negative" }),
      driver("recover", "positive", { title: "Recover positive" }),
      driver("recover", "negative", {
        title: "Recover negative",
        recommendedAction: "Go to bed earlier",
      }),
    ],
  });
  const snap = buildWidgetSnapshot(score);
  assert.equal(snap.bestAction, "Go to bed earlier");
});

test("bestAction: falls back to first driver of limiting pillar when no negative+recommendedAction", () => {
  const score = makeScore({
    pillarScores: { recover: 40, move: 79, fuel: 93, mind: 74 },
    drivers: [
      driver("move", "negative", { recommendedAction: "Move more" }),
      driver("recover", "positive", { title: "Recover positive driver" }),
    ],
  });
  const snap = buildWidgetSnapshot(score);
  // no negative recover driver with recommendedAction → falls back to first recover driver
  assert.equal(snap.bestAction, "Recover positive driver");
});

test("bestAction: falls back to first driver overall when no limiting-pillar driver exists", () => {
  const score = makeScore({
    pillarScores: { recover: 40, move: 79, fuel: 93, mind: 74 },
    drivers: [
      driver("move", "negative", { recommendedAction: "Move more" }),
      driver("fuel", "positive", { title: "Fuel driver" }),
    ],
  });
  const snap = buildWidgetSnapshot(score);
  // no recover drivers → falls back to first overall driver
  assert.equal(snap.bestAction, "Move more");
});

test("bestAction: falls back to driver.title when recommendedAction is absent", () => {
  const score = makeScore({
    pillarScores: { recover: 40, move: 79, fuel: 93, mind: 74 },
    drivers: [
      driver("recover", "negative", { title: "Improve sleep quality" }),
    ],
  });
  const snap = buildWidgetSnapshot(score);
  assert.equal(snap.bestAction, "Improve sleep quality");
});

test("bestAction: ultimate fallback is 'Score verbessern' when drivers is empty", () => {
  const snap = buildWidgetSnapshot(makeScore({ drivers: [] }));
  assert.equal(snap.bestAction, "Score verbessern");
});

test("bestAction: recommendedAction preferred over title in same driver", () => {
  const score = makeScore({
    pillarScores: { recover: 40, move: 79, fuel: 93, mind: 74 },
    drivers: [
      driver("recover", "negative", {
        title: "HRV is low",
        recommendedAction: "Add a recovery day",
      }),
    ],
  });
  const snap = buildWidgetSnapshot(score);
  assert.equal(snap.bestAction, "Add a recovery day");
});

// ---------------------------------------------------------------------------
// Date & updatedAt
// ---------------------------------------------------------------------------

test("date passes through from score.date", () => {
  const snap = buildWidgetSnapshot(makeScore({ date: "2026-06-30" }));
  assert.equal(snap.date, "2026-06-30");
});

test("date passes through arbitrary date string", () => {
  const snap = buildWidgetSnapshot(makeScore({ date: "2025-01-15" }));
  assert.equal(snap.date, "2025-01-15");
});

test("updatedAt is a recent ms timestamp (within 5 seconds)", () => {
  const before = Date.now();
  const snap = buildWidgetSnapshot(makeScore());
  const after = Date.now();
  assert.ok(
    snap.updatedAt >= before && snap.updatedAt <= after,
    `updatedAt ${snap.updatedAt} should be between ${before} and ${after}`,
  );
});

// ---------------------------------------------------------------------------
// Edge cases & missing/partial pillar data
// ---------------------------------------------------------------------------

test("missing pillar score defaults to 100 (never chosen as limiting)", () => {
  // Build a score where one pillar has no .score (simulate undefined)
  const score = makeScore({
    pillarScores: { recover: 60, move: 55, fuel: 70, mind: 80 },
  });
  // Manually remove a pillar to simulate missing data
  (score.pillars as Record<string, unknown>).fuel = undefined;

  const snap = buildWidgetSnapshot(score);
  // fuel is undefined → treated as 100 → not limiting; move (55) should win
  assert.equal(snap.limitingPillar, "move");
});

test("snapshot has all required fields", () => {
  const snap: WidgetSnapshot = buildWidgetSnapshot(makeScore());
  assert.ok(typeof snap.score === "number", "score must be a number");
  assert.ok(typeof snap.category === "string", "category must be a string");
  assert.ok(typeof snap.limitingPillar === "string", "limitingPillar must be a string");
  assert.ok(typeof snap.limitingPillarLabel === "string", "limitingPillarLabel must be a string");
  assert.ok(typeof snap.bestAction === "string", "bestAction must be a string");
  assert.ok(typeof snap.date === "string", "date must be a string");
  assert.ok(typeof snap.updatedAt === "number", "updatedAt must be a number");
});

test("score is always an integer (Math.round applied)", () => {
  const totals = [0, 0.1, 0.5, 0.9, 49.6, 77.0, 99.99, 100];
  for (const total of totals) {
    const snap = buildWidgetSnapshot(makeScore({ total }));
    assert.equal(snap.score, Math.round(total), `score for total=${total}`);
  }
});

// ---------------------------------------------------------------------------
// Mid-day score change → snapshot reflects the new score immediately
// ---------------------------------------------------------------------------
// Guards the widget-refresh contract: whenever the deterministic score moves
// during the day (check-in, food log, Watch sync, autopilot confirm …) the
// derived snapshot must carry the NEW values, not the old ones. The native
// WidgetBridgeModule then writes this snapshot and calls reloadAllTimelines();
// this test pins the JS half — that a changed score always yields a changed
// snapshot — so a stale-widget regression surfaces here, not on a device.

test("snapshot reflects a mid-day score increase (total + category + updatedAt)", () => {
  const morning = buildWidgetSnapshot(
    makeScore({ total: 61.2, category: "Balanced" }),
  );
  const afternoon = buildWidgetSnapshot(
    makeScore({ total: 78.6, category: "Strong" }),
  );
  assert.equal(morning.score, 61);
  assert.equal(afternoon.score, 79);
  assert.notEqual(afternoon.score, morning.score);
  assert.equal(afternoon.category, "Strong");
  assert.ok(
    afternoon.updatedAt >= morning.updatedAt,
    "updatedAt must advance (or hold) across a recompute, never go backwards",
  );
});

test("snapshot tracks a mid-day shift in the limiting pillar + best action", () => {
  // Morning: recover is the weakest pillar.
  const morning = buildWidgetSnapshot(
    makeScore({
      pillarScores: { recover: 35, move: 70, fuel: 80, mind: 75 },
      drivers: [
        driver("recover", "negative", { recommendedAction: "Früher ins Bett" }),
      ],
    }),
  );
  // Afternoon: after a nap recover recovers, now move is weakest.
  const afternoon = buildWidgetSnapshot(
    makeScore({
      pillarScores: { recover: 78, move: 30, fuel: 80, mind: 75 },
      drivers: [
        driver("move", "negative", { recommendedAction: "Kurzer Spaziergang" }),
      ],
    }),
  );
  assert.equal(morning.limitingPillar, "recover");
  assert.equal(morning.bestAction, "Früher ins Bett");
  assert.equal(afternoon.limitingPillar, "move");
  assert.equal(afternoon.bestAction, "Kurzer Spaziergang");
});
