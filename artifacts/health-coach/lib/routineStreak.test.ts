// Regression tests for computeRoutineStreak — the DERIVED (never persisted)
// consecutive-day routine streak. Today's completeness comes from the
// date-keyed RoutineProgress; older days are re-derived from the day-stamped
// logger records via label prefix-match (mirroring the Fuel-loop streak).
// Pure logic, no RN imports — runs via `node --import tsx --test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { computeRoutineStreak, RoutineStreakRecords } from "./pillarRoutine";
import { PillarRoutine, RoutineProgress } from "./types";

// ── Helpers ──────────────────────────────────────────────────────────────────

const TODAY = "2026-07-02";
const D = (offset: number): string => {
  const d = new Date(Date.UTC(2026, 6, 2 + offset));
  return d.toISOString().slice(0, 10);
};

// createdAt far in the past so the cutoff never interferes unless a test
// wants it to.
const OLD_TS = Date.UTC(2026, 0, 1);

const ROUTINE: PillarRoutine = {
  id: "r1",
  pillar: "fuel",
  name: "Morgenroutine",
  createdAt: OLD_TS,
  updatedAt: OLD_TS,
  steps: [
    { id: "s-weigh", kind: "weigh", label: "Wiegen" },
    { id: "s-water", kind: "hydration", label: "0,5 L Wasser", amount: 0.5 },
    { id: "s-supp", kind: "supplement", label: "Supplements" },
  ],
};

function fullProgress(date: string, routine: PillarRoutine = ROUTINE): RoutineProgress {
  const steps: RoutineProgress["steps"] = {};
  for (const s of routine.steps) steps[s.id] = "done";
  return { date, steps, values: {}, loggedStepIds: routine.steps.map((s) => s.id) };
}

function emptyRecords(): RoutineStreakRecords {
  return { fuelIntakes: [], weightLogs: [], foodLogs: [], protocolCompletions: [] };
}

/** Full evidence for ROUTINE on one day: weight + hydration + supplement. */
function evidenceOn(records: RoutineStreakRecords, date: string): void {
  records.weightLogs.push({ date });
  records.fuelIntakes.push({ date, kind: "hydration", label: "0,5 L Wasser" });
  records.fuelIntakes.push({ date, kind: "supplement", label: "Supplements" });
}

// ── Base cases ───────────────────────────────────────────────────────────────

test("no progress and no records → streak 0", () => {
  assert.equal(computeRoutineStreak(ROUTINE, null, TODAY, emptyRecords()), 0);
});

test("today fully decided in progress → streak 1 (no historical evidence needed)", () => {
  assert.equal(computeRoutineStreak(ROUTINE, fullProgress(TODAY), TODAY, emptyRecords()), 1);
});

test("today only partially decided → does not count", () => {
  const progress = fullProgress(TODAY);
  delete progress.steps["s-supp"];
  assert.equal(computeRoutineStreak(ROUTINE, progress, TODAY, emptyRecords()), 0);
});

test("skips count as decided (progress day)", () => {
  const progress = fullProgress(TODAY);
  progress.steps["s-supp"] = "skipped";
  assert.equal(computeRoutineStreak(ROUTINE, progress, TODAY, emptyRecords()), 1);
});

// ── Historical evidence chain ────────────────────────────────────────────────

test("today via progress + 2 evidence days → streak 3", () => {
  const records = emptyRecords();
  evidenceOn(records, D(-1));
  evidenceOn(records, D(-2));
  assert.equal(computeRoutineStreak(ROUTINE, fullProgress(TODAY), TODAY, records), 3);
});

test("gap in evidence breaks the streak", () => {
  const records = emptyRecords();
  evidenceOn(records, D(-1));
  // D(-2) missing entirely
  evidenceOn(records, D(-3));
  assert.equal(computeRoutineStreak(ROUTINE, fullProgress(TODAY), TODAY, records), 2);
});

test("a past day with only partial evidence does not count", () => {
  const records = emptyRecords();
  // Only the weight logged on D(-1) — hydration/supplement missing.
  records.weightLogs.push({ date: D(-1) });
  assert.equal(computeRoutineStreak(ROUTINE, fullProgress(TODAY), TODAY, records), 1);
});

test("label prefix-match tolerates renames beyond the first 6 chars", () => {
  const records = emptyRecords();
  records.weightLogs.push({ date: D(-1) });
  records.fuelIntakes.push({ date: D(-1), kind: "hydration", label: "0,5 l wasser am morgen" });
  records.fuelIntakes.push({ date: D(-1), kind: "supplement", label: "SUPPLEMENT-Stack" });
  assert.equal(computeRoutineStreak(ROUTINE, fullProgress(TODAY), TODAY, records), 2);
});

test("intake kind must match — a supplement log never satisfies a hydration step", () => {
  const records = emptyRecords();
  records.weightLogs.push({ date: D(-1) });
  records.fuelIntakes.push({ date: D(-1), kind: "supplement", label: "0,5 L Wasser" });
  records.fuelIntakes.push({ date: D(-1), kind: "supplement", label: "Supplements" });
  assert.equal(computeRoutineStreak(ROUTINE, fullProgress(TODAY), TODAY, records), 1);
});

// ── Unfinished today keeps the streak alive ──────────────────────────────────

test("today open but yesterday complete → streak counts from yesterday", () => {
  const records = emptyRecords();
  evidenceOn(records, D(-1));
  evidenceOn(records, D(-2));
  assert.equal(computeRoutineStreak(ROUTINE, null, TODAY, records), 2);
});

test("yesterday completed via progress (incl. skips) counts before today's first run", () => {
  const progress = fullProgress(D(-1));
  progress.steps["s-supp"] = "skipped"; // skip leaves no logger trace
  assert.equal(computeRoutineStreak(ROUTINE, progress, TODAY, emptyRecords()), 1);
});

// ── Protocol-backed step kinds ───────────────────────────────────────────────

test("mind routine: protocolCompletions provide historical evidence", () => {
  const mindRoutine: PillarRoutine = {
    id: "r2",
    pillar: "mind",
    name: "Abendruhe",
    createdAt: OLD_TS,
    updatedAt: OLD_TS,
    steps: [
      { id: "m-breath", kind: "breathwork", label: "Box Breathing" },
      { id: "m-walk", kind: "walk", label: "Spaziergang", amount: 10 },
    ],
  };
  const records = emptyRecords();
  records.protocolCompletions.push({ date: D(-1), protocolId: "routine-breathwork" });
  records.protocolCompletions.push({ date: D(-1), protocolId: "routine-walk" });
  // Wrong protocolId on D(-2) — must not count.
  records.protocolCompletions.push({ date: D(-2), protocolId: "routine-breathwork" });
  assert.equal(
    computeRoutineStreak(mindRoutine, fullProgress(TODAY, mindRoutine), TODAY, records),
    2,
  );
});

// ── Untraceable routines ─────────────────────────────────────────────────────

test("custom-only routine: history is untraceable → streak maxes at the progress day", () => {
  const customRoutine: PillarRoutine = {
    id: "r3",
    pillar: "recover",
    name: "Ritual",
    createdAt: OLD_TS,
    updatedAt: OLD_TS,
    steps: [{ id: "c-1", kind: "custom", label: "Journaling" }],
  };
  const records = emptyRecords();
  assert.equal(
    computeRoutineStreak(customRoutine, fullProgress(TODAY, customRoutine), TODAY, records),
    1,
  );
});

test("empty routine → streak 0", () => {
  const empty: PillarRoutine = { ...ROUTINE, steps: [] };
  assert.equal(computeRoutineStreak(empty, null, TODAY, emptyRecords()), 0);
});

// ── createdAt cutoff ─────────────────────────────────────────────────────────

test("pre-existing manual logs before routine creation never inflate the streak", () => {
  const records = emptyRecords();
  evidenceOn(records, D(-1));
  evidenceOn(records, D(-2)); // before creation — must not count
  const routine: PillarRoutine = { ...ROUTINE, createdAt: Date.UTC(2026, 6, 1) }; // = D(-1)
  assert.equal(computeRoutineStreak(routine, fullProgress(TODAY), TODAY, records), 2);
});
