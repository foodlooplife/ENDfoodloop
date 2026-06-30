import { test } from "node:test";
import assert from "node:assert/strict";

import {
  clampCheckinValue,
  mergePendingWatchCheckin,
  foldWatchCheckinDelta,
  NEUTRAL_CHECKIN_VALUE,
  WATCH_CHECKIN_DELTA_WINDOW_MS,
  type PendingWatchCheckinInput,
  type WatchCheckinFlag,
} from "./watchCheckinUtils";
import { computeScore } from "./scoreEngine";
import type { DailyCheckin, DayMetrics } from "./types";

const TODAY = "2026-06-30";

function pending(
  over: Partial<PendingWatchCheckinInput> = {},
): PendingWatchCheckinInput {
  return { recovery: 4, mood: 4, at: 1_700_000_000_000, ...over };
}

test("clampCheckinValue clamps and rounds into 1..5", () => {
  assert.equal(clampCheckinValue(0), 1);
  assert.equal(clampCheckinValue(-3), 1);
  assert.equal(clampCheckinValue(6), 5);
  assert.equal(clampCheckinValue(99), 5);
  assert.equal(clampCheckinValue(3.4), 3);
  assert.equal(clampCheckinValue(3.6), 4);
  assert.equal(clampCheckinValue(1), 1);
  assert.equal(clampCheckinValue(5), 5);
});

test("merge fills neutral defaults when no existing check-in", () => {
  const next = mergePendingWatchCheckin(pending(), null, TODAY);
  assert.equal(next.date, TODAY);
  assert.equal(next.recovery, 4);
  assert.equal(next.mood, 4);
  assert.equal(next.soreness, NEUTRAL_CHECKIN_VALUE);
  assert.equal(next.stress, NEUTRAL_CHECKIN_VALUE);
  assert.equal(next.focus, NEUTRAL_CHECKIN_VALUE);
  assert.equal(next.breathwork, false);
  assert.equal(next.at, 1_700_000_000_000);
  // Optional extended dimensions stay undefined for back-compat.
  assert.equal(next.energy, undefined);
  assert.equal(next.anxiety, undefined);
  assert.equal(next.sleepQuality, undefined);
});

test("merge clamps out-of-range Watch inputs to 1..5", () => {
  const next = mergePendingWatchCheckin(
    pending({ recovery: 99, mood: 0 }),
    null,
    TODAY,
  );
  assert.equal(next.recovery, 5);
  assert.equal(next.mood, 1);
});

test("merge preserves an existing same-day check-in's other fields", () => {
  const existing: DailyCheckin = {
    date: TODAY,
    recovery: 2,
    soreness: 5,
    stress: 4,
    mood: 2,
    focus: 1,
    breathwork: true,
    energy: 4,
    anxiety: 2,
    sleepQuality: 5,
    at: 1_600_000_000_000,
  };
  const next = mergePendingWatchCheckin(
    pending({ recovery: 5, mood: 3 }),
    existing,
    TODAY,
  );
  // Watch overrides recovery + mood.
  assert.equal(next.recovery, 5);
  assert.equal(next.mood, 3);
  // Everything else is preserved from the existing same-day check-in.
  assert.equal(next.soreness, 5);
  assert.equal(next.stress, 4);
  assert.equal(next.focus, 1);
  assert.equal(next.breathwork, true);
  assert.equal(next.energy, 4);
  assert.equal(next.anxiety, 2);
  assert.equal(next.sleepQuality, 5);
});

test("merge ignores a check-in from a previous day (no field leak)", () => {
  const yesterday: DailyCheckin = {
    date: "2026-06-29",
    recovery: 1,
    soreness: 5,
    stress: 5,
    mood: 1,
    focus: 5,
    breathwork: true,
    at: 1_600_000_000_000,
  };
  const next = mergePendingWatchCheckin(pending(), yesterday, TODAY);
  assert.equal(next.date, TODAY);
  // Stale fields must NOT leak from yesterday — they fall back to neutral.
  assert.equal(next.soreness, NEUTRAL_CHECKIN_VALUE);
  assert.equal(next.stress, NEUTRAL_CHECKIN_VALUE);
  assert.equal(next.focus, NEUTRAL_CHECKIN_VALUE);
  assert.equal(next.breathwork, false);
});

test("merge falls back to Date.now when payload has no timestamp", () => {
  const before = Date.now();
  const next = mergePendingWatchCheckin(pending({ at: 0 }), null, TODAY);
  const after = Date.now();
  assert.ok(next.at >= before && next.at <= after);
});

// Simulates the native consume contract: readPendingCheckin returns the payload
// exactly once, then null (the Swift side deletes it after the read). A second
// foreground must therefore NOT re-apply the same check-in.
test("a consumed payload is not re-applied on a second foreground", async () => {
  let stored: PendingWatchCheckinInput | null = pending({
    recovery: 5,
    mood: 5,
  });
  // Read + clear (consume), mirroring the native readPendingCheckin behavior.
  const readPendingCheckin = async (): Promise<PendingWatchCheckinInput | null> => {
    const p = stored;
    stored = null;
    return p;
  };

  let checkin: DailyCheckin | null = null;
  let applyCount = 0;
  const applyPendingWatchCheckin = async () => {
    const p = await readPendingCheckin();
    if (!p) return;
    checkin = mergePendingWatchCheckin(p, checkin, TODAY);
    applyCount += 1;
  };

  // First foreground: applies once.
  await applyPendingWatchCheckin();
  assert.equal(applyCount, 1);
  assert.notEqual(checkin, null);
  const afterFirst = checkin;

  // Second foreground: nothing pending → no re-apply, check-in unchanged.
  await applyPendingWatchCheckin();
  assert.equal(applyCount, 1);
  assert.equal(checkin, afterFirst);
});

// ---------------------------------------------------------------------------
// foldWatchCheckinDelta — the score-watching effect's pure core
// ---------------------------------------------------------------------------

function flag(over: Partial<WatchCheckinFlag> = {}): WatchCheckinFlag {
  return { at: 1_700_000_000_000, scoreBefore: 70, scoreDelta: 0, ...over };
}

test("foldWatchCheckinDelta returns null/same flag when there is nothing to fold", () => {
  assert.equal(foldWatchCheckinDelta(null, 80), null);
});

test("foldWatchCheckinDelta folds the rounded positive delta in-window", () => {
  const prev = flag({ scoreBefore: 70 });
  const next = foldWatchCheckinDelta(prev, 76.4, prev.at + 100);
  assert.notEqual(next, prev); // new reference because the delta changed
  assert.equal(next!.scoreDelta, 6); // round(76.4 - 70)
});

test("foldWatchCheckinDelta folds a rounded negative delta", () => {
  const prev = flag({ scoreBefore: 70 });
  const next = foldWatchCheckinDelta(prev, 64.6, prev.at + 100);
  assert.equal(next!.scoreDelta, -5); // round(64.6 - 70)
});

test("foldWatchCheckinDelta keeps the same reference for a ±0 delta", () => {
  // A no-move check-in must still confirm (delta stays 0) without churning state.
  const prev = flag({ scoreBefore: 70, scoreDelta: 0 });
  const next = foldWatchCheckinDelta(prev, 70.2, prev.at + 100);
  assert.equal(next, prev); // round(0.2) === 0 === prev.scoreDelta → no-op
  assert.equal(next!.scoreDelta, 0);
});

test("foldWatchCheckinDelta freezes the delta after the window closes", () => {
  const prev = flag({ scoreBefore: 70, scoreDelta: 6 });
  // A later, unrelated recompute outside the window must NOT rewrite the delta.
  const after = prev.at + WATCH_CHECKIN_DELTA_WINDOW_MS + 1;
  const next = foldWatchCheckinDelta(prev, 90, after);
  assert.equal(next, prev);
  assert.equal(next!.scoreDelta, 6);
});

// ---------------------------------------------------------------------------
// Full wrist-input loop: consume → apply → recompute → delta (real score engine)
// ---------------------------------------------------------------------------

// Mirrors context/FoodLoopContext.tsx: a same-day check-in overrides the
// subjective dimensions of today's DayMetrics before the deterministic score is
// recomputed. Kept here (not imported) so this test pins the contract the
// context relies on rather than the context's internals.
function applyCheckinToDay(base: DayMetrics, checkin: DailyCheckin | null): DayMetrics {
  if (!checkin || checkin.date !== base.date) return base;
  return {
    ...base,
    subjectiveRecovery: checkin.recovery,
    soreness: checkin.soreness,
    stress: checkin.stress,
    mood: checkin.mood,
    focus: checkin.focus,
    breathworkDone: base.breathworkDone || checkin.breathwork,
  };
}

// A low-subjective baseline day so a strong Watch check-in clearly lifts the score.
const BASE_DAY: DayMetrics = {
  date: TODAY,
  hrv: 60,
  restingHR: 58,
  sleepDuration: 440,
  sleepEfficiency: 88,
  sleepConsistency: 70,
  subjectiveRecovery: 2,
  steps: 8000,
  activeMinutes: 40,
  trainingLoad: 55,
  mobilityMinutes: 12,
  soreness: 3,
  goalAdherence: 70,
  protein: 120,
  proteinTarget: 130,
  fiber: 26,
  hydration: 2.2,
  calories: 2100,
  calorieTarget: 2200,
  mealTimingScore: 75,
  supplementAdherence: 0.7,
  stress: 4,
  mood: 2,
  focus: 2,
  breathworkDone: false,
};

function history(n = 28): DayMetrics[] {
  return Array.from({ length: n }, (_, i) => ({
    ...BASE_DAY,
    date: `2026-06-${String(i + 1).padStart(2, "0")}`,
  }));
}

// Faithful in-test port of the context's applyPendingWatchCheckin +
// score-watching effect, driving the REAL computeScore. This proves the whole
// consume → apply → recompute → delta loop, not just an isolated helper.
function runWatchLoop(
  initialPending: PendingWatchCheckinInput | null,
  initialCheckin: DailyCheckin | null = null,
) {
  // `base` is today's metrics (dated TODAY); `baseline` is the 28-day prior
  // window (mirrors context: computeScore(today, baseHistory.slice(0, -1))).
  const base = BASE_DAY;
  const baseline = history();

  let stored = initialPending;
  const readPendingCheckin = async (): Promise<PendingWatchCheckinInput | null> => {
    const p = stored;
    stored = null; // native consume: read + clear
    return p;
  };

  let checkin: DailyCheckin | null = initialCheckin;
  let watchCheckin: WatchCheckinFlag | null = null;
  let applyCount = 0;

  const recompute = () =>
    computeScore(applyCheckinToDay(base, checkin), baseline).total;

  const applyPendingWatchCheckin = async () => {
    const p = await readPendingCheckin();
    if (!p) return;
    const scoreBefore = recompute();
    checkin = mergePendingWatchCheckin(p, checkin, TODAY);
    applyCount += 1;
    watchCheckin = { at: p.at, scoreBefore, scoreDelta: 0 };
    // Effect: recompute settles → fold the delta in (still inside the window).
    watchCheckin = foldWatchCheckinDelta(watchCheckin, recompute(), p.at + 50);
  };

  return {
    applyPendingWatchCheckin,
    recompute,
    get checkin() {
      return checkin;
    },
    get watchCheckin() {
      return watchCheckin;
    },
    get applyCount() {
      return applyCount;
    },
  };
}

test("full loop: consume → apply → recompute lands a positive score delta", () => {
  const loop = runWatchLoop(pending({ recovery: 5, mood: 5 }));
  const before = loop.recompute();

  return loop.applyPendingWatchCheckin().then(() => {
    // Check-in landed in state (History) for today.
    assert.notEqual(loop.checkin, null);
    assert.equal(loop.checkin!.date, TODAY);
    assert.equal(loop.checkin!.recovery, 5);
    assert.equal(loop.checkin!.mood, 5);

    // Score genuinely recomputed upward.
    const after = loop.recompute();
    assert.ok(after > before, "strong Watch check-in must raise the score");

    // The flag carries the correct rounded delta.
    assert.notEqual(loop.watchCheckin, null);
    assert.equal(loop.watchCheckin!.scoreDelta, Math.round(after - before));
    assert.ok(loop.watchCheckin!.scoreDelta > 0);
  });
});

test("full loop: a no-move check-in still confirms with a ±0 delta", () => {
  // Pre-seed today's check-in with the exact values the Watch will re-send, so
  // the merge produces an identical DayMetrics → the score genuinely does not
  // move. The flag must still be set (the wrist input is confirmed) with a 0
  // delta — the user sees "Check-in landed", not a phantom score change.
  const seeded: DailyCheckin = {
    date: TODAY,
    recovery: 3,
    soreness: 3,
    stress: 3,
    mood: 3,
    focus: 3,
    breathwork: false,
    at: 1_600_000_000_000,
  };
  const loop = runWatchLoop(pending({ recovery: 3, mood: 3 }), seeded);
  const before = loop.recompute();

  return loop.applyPendingWatchCheckin().then(() => {
    const after = loop.recompute();
    assert.equal(after, before, "identical re-send must not move the score");
    assert.notEqual(loop.watchCheckin, null);
    assert.equal(loop.watchCheckin!.scoreDelta, 0);
  });
});

test("full loop: a consumed payload is never applied twice", () => {
  const loop = runWatchLoop(pending({ recovery: 5, mood: 5 }));
  return loop
    .applyPendingWatchCheckin()
    .then(() => {
      assert.equal(loop.applyCount, 1);
      const flagAfterFirst = loop.watchCheckin;
      const scoreAfterFirst = loop.recompute();
      // Second foreground: nothing pending → no re-apply, no extra movement.
      return loop.applyPendingWatchCheckin().then(() => {
        assert.equal(loop.applyCount, 1);
        assert.equal(loop.recompute(), scoreAfterFirst);
        assert.equal(loop.watchCheckin, flagAfterFirst);
      });
    });
});
