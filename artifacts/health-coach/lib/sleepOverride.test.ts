// Regression test: a manually logged sleep entry must reliably move the
// Recover score the next morning.
//
// FoodLoopContext's `today` useMemo overrides `today.sleepDuration` via
// `applySleepLogOverride` (lib/sleepOverride.ts) before `computeScore` runs.
// These tests exercise the exact production helper against the deterministic
// mulberry32-seeded demo history — no React renderer required. If a future
// change to the memo deps, the helper, or the score engine silently breaks
// the path, the "short night lowers Recover" assertion fails.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type { SleepLog } from "./types";
import { applySleepLogOverride, sleepLogTotalMinutes } from "./sleepOverride";
import { computeScore } from "./scoreEngine";
import { generateHistory } from "./demoData";

// ---------- fixtures ----------

function mkSleepLog(over: Partial<SleepLog> = {}): SleepLog {
  return {
    id: "sl-1",
    date: "2026-06-27",
    bedtimeHour: 23,
    bedtimeMinute: 0,
    wakeHour: 7,
    wakeMinute: 0,
    napMinutes: 0,
    at: 1_000,
    ...over,
  };
}

// Mirrors the context: `today` is the LAST entry of the seeded history and
// the score baseline is the history WITHOUT today.
const history = generateHistory();
const demoToday = history[history.length - 1];
const priorHistory = history.slice(0, -1);

// ---------- sleepLogTotalMinutes math ----------

test("night duration wraps past midnight (23:00 → 07:00 = 480 min)", () => {
  assert.equal(sleepLogTotalMinutes(mkSleepLog()), 480);
});

test("same-day sleep does not wrap (01:30 → 06:30 = 300 min)", () => {
  const log = mkSleepLog({
    bedtimeHour: 1,
    bedtimeMinute: 30,
    wakeHour: 6,
    wakeMinute: 30,
  });
  assert.equal(sleepLogTotalMinutes(log), 300);
});

test("nap minutes are added on top of the night", () => {
  const log = mkSleepLog({ napMinutes: 25 });
  assert.equal(sleepLogTotalMinutes(log), 505);
});

// ---------- applySleepLogOverride semantics ----------

test("no entry for today's date → day returned unchanged (same reference)", () => {
  const other = mkSleepLog({ date: "1999-01-01" });
  assert.equal(applySleepLogOverride(demoToday, [other]), demoToday);
  assert.equal(applySleepLogOverride(demoToday, []), demoToday);
});

test("entry for today overrides sleepDuration and touches nothing else", () => {
  const log = mkSleepLog({ date: demoToday.date });
  const day = applySleepLogOverride(demoToday, [log]);
  assert.equal(day.sleepDuration, 480);
  const { sleepDuration: _a, ...restOverridden } = day;
  const { sleepDuration: _b, ...restOriginal } = demoToday;
  assert.deepEqual(restOverridden, restOriginal);
});

test("most-recent entry for the same date wins", () => {
  const older = mkSleepLog({ id: "old", date: demoToday.date, at: 1_000 });
  const newer = mkSleepLog({
    id: "new",
    date: demoToday.date,
    at: 2_000,
    bedtimeHour: 2,
    bedtimeMinute: 0,
    wakeHour: 7,
    wakeMinute: 0,
  });
  const day = applySleepLogOverride(demoToday, [older, newer]);
  assert.equal(day.sleepDuration, 300);
});

// ---------- end-to-end: logged sleep moves the Recover score ----------

test("a short night (5 h) lowers the Recover score vs. the demo baseline", () => {
  const baseline = computeScore(demoToday, priorHistory);

  // logSleep with 23:00 → 04:00 = 5 h, no nap.
  const shortNight = mkSleepLog({
    date: demoToday.date,
    wakeHour: 4,
    wakeMinute: 0,
  });
  const overridden = applySleepLogOverride(demoToday, [shortNight]);
  assert.equal(overridden.sleepDuration, 300);

  const scored = computeScore(overridden, priorHistory);

  assert.ok(
    scored.pillars.recover.score < baseline.pillars.recover.score,
    `Recover after 5 h (${scored.pillars.recover.score}) must be lower than baseline (${baseline.pillars.recover.score})`,
  );
  assert.ok(
    scored.total < baseline.total,
    `Total after 5 h (${scored.total}) must be lower than baseline (${baseline.total})`,
  );
  // The override must only move Recover — the other pillars stay untouched.
  assert.equal(scored.pillars.move.score, baseline.pillars.move.score);
  assert.equal(scored.pillars.fuel.score, baseline.pillars.fuel.score);
  assert.equal(scored.pillars.mind.score, baseline.pillars.mind.score);
});

test("a full night (8 h) scores Recover at least as high as a short night (5 h)", () => {
  const fullNight = mkSleepLog({ date: demoToday.date }); // 23:00 → 07:00
  const shortNight = mkSleepLog({
    date: demoToday.date,
    wakeHour: 4,
    wakeMinute: 0,
  });
  const full = computeScore(
    applySleepLogOverride(demoToday, [fullNight]),
    priorHistory,
  );
  const short = computeScore(
    applySleepLogOverride(demoToday, [shortNight]),
    priorHistory,
  );
  assert.ok(
    full.pillars.recover.score > short.pillars.recover.score,
    `Recover after 8 h (${full.pillars.recover.score}) must beat 5 h (${short.pillars.recover.score})`,
  );
});

test("override + score pipeline is deterministic", () => {
  const log = mkSleepLog({ date: demoToday.date, wakeHour: 4 });
  const a = computeScore(applySleepLogOverride(demoToday, [log]), priorHistory);
  const b = computeScore(applySleepLogOverride(demoToday, [log]), priorHistory);
  assert.deepEqual(a, b);
});
