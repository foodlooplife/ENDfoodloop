import { test } from "node:test";
import assert from "node:assert/strict";

import {
  clampCheckinValue,
  mergePendingWatchCheckin,
  NEUTRAL_CHECKIN_VALUE,
  type PendingWatchCheckinInput,
} from "./watchCheckinUtils";
import type { DailyCheckin } from "./types";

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
