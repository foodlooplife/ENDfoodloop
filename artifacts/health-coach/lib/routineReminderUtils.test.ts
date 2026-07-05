// Regression tests for the per-pillar routine reminder suppression logic.
// Guards against a later refactor accidentally scheduling duplicate
// notifications or permanently silencing the reminder.
// Run: node --import tsx --test lib/routineReminderUtils.test.ts

import assert from "node:assert/strict";
import { test, describe } from "node:test";

import {
  buildRoutineRemindersKey,
  isRoutineDoneToday,
  ONE_SHOT_REMINDER_WINDOW_DAYS,
  planRoutineReminder,
  type PillarReminderEntry,
} from "./routineReminderUtils";
import type {
  PillarRoutine,
  RoutineProgress,
  RoutineStep,
  RoutineStepStatus,
} from "./types";

const TODAY = "2026-07-02";
const YESTERDAY = "2026-07-01";
const TOMORROW = "2026-07-03";

function makeRoutine(stepIds: string[]): PillarRoutine {
  return {
    id: "routine-1",
    pillar: "fuel",
    name: "Morgenroutine",
    steps: stepIds.map(
      (id, i): RoutineStep => ({
        id,
        kind: "custom",
        label: `Schritt ${i + 1}`,
      }),
    ),
    createdAt: 0,
    updatedAt: 0,
  };
}

function makeProgress(
  date: string,
  steps: Record<string, RoutineStepStatus>,
): RoutineProgress {
  return { date, steps, values: {}, loggedStepIds: [] };
}

function makeEntry(overrides: Partial<PillarReminderEntry> = {}): PillarReminderEntry {
  return {
    pillar: "fuel",
    routine: makeRoutine(["a", "b"]),
    active: true,
    doneToday: false,
    time: "08:15",
    ...overrides,
  };
}

describe("isRoutineDoneToday", () => {
  test("all steps done → suppressed (true)", () => {
    const routine = makeRoutine(["a", "b", "c"]);
    const progress = makeProgress(TODAY, { a: "done", b: "done", c: "done" });
    assert.equal(isRoutineDoneToday(routine, progress, TODAY), true);
  });

  test("mix of done and skipped counts as handled → true", () => {
    const routine = makeRoutine(["a", "b", "c"]);
    const progress = makeProgress(TODAY, { a: "done", b: "skipped", c: "done" });
    assert.equal(isRoutineDoneToday(routine, progress, TODAY), true);
  });

  test("partially completed routine → not suppressed (false)", () => {
    const routine = makeRoutine(["a", "b", "c"]);
    const progress = makeProgress(TODAY, { a: "done", b: "skipped" });
    assert.equal(isRoutineDoneToday(routine, progress, TODAY), false);
  });

  test("progress from yesterday → not suppressed (false)", () => {
    const routine = makeRoutine(["a", "b"]);
    const progress = makeProgress(YESTERDAY, { a: "done", b: "done" });
    assert.equal(isRoutineDoneToday(routine, progress, TODAY), false);
  });

  test("empty routine (no steps) → not suppressed (false)", () => {
    const routine = makeRoutine([]);
    const progress = makeProgress(TODAY, {});
    assert.equal(isRoutineDoneToday(routine, progress, TODAY), false);
  });

  test("no routine → false", () => {
    assert.equal(isRoutineDoneToday(null, makeProgress(TODAY, {}), TODAY), false);
  });

  test("no progress entry → false", () => {
    const routine = makeRoutine(["a"]);
    assert.equal(isRoutineDoneToday(routine, null, TODAY), false);
  });

  test("progress with extra unknown step ids still requires all routine steps", () => {
    const routine = makeRoutine(["a", "b"]);
    const progress = makeProgress(TODAY, { a: "done", zz: "done" });
    assert.equal(isRoutineDoneToday(routine, progress, TODAY), false);
  });
});

describe("planRoutineReminder", () => {
  test("routine not done today → normal repeating trigger", () => {
    const plan = planRoutineReminder(makeEntry({ doneToday: false }));
    assert.deepEqual(plan, { kind: "repeating", hour: 8, minute: 15 });
  });

  test("routine done today → one-shot series for the next window of days, never a second instance today", () => {
    const plan = planRoutineReminder(makeEntry({ doneToday: true }));
    assert.equal(plan.kind, "one-shot-series");
    assert.deepEqual(plan, {
      kind: "one-shot-series",
      hour: 8,
      minute: 15,
      days: Array.from({ length: ONE_SHOT_REMINDER_WINDOW_DAYS }, (_, i) => i + 1),
    });
  });

  test("one-shot series covers more than a single day, so a reminder still fires even if the app stays closed for days", () => {
    const plan = planRoutineReminder(makeEntry({ doneToday: true }));
    if (plan.kind !== "one-shot-series") throw new Error("expected one-shot-series");
    assert.ok(plan.days.length > 1, "must schedule more than just tomorrow");
    assert.deepEqual(plan.days, [...plan.days].sort((a, b) => a - b));
    assert.equal(new Set(plan.days).size, plan.days.length, "day offsets must be unique");
  });

  test("inactive pillar (no consent / no opt-in) → nothing scheduled", () => {
    assert.deepEqual(planRoutineReminder(makeEntry({ active: false })), {
      kind: "none",
    });
  });

  test("no routine / empty routine → nothing scheduled", () => {
    assert.deepEqual(planRoutineReminder(makeEntry({ routine: null })), {
      kind: "none",
    });
    assert.deepEqual(planRoutineReminder(makeEntry({ routine: makeRoutine([]) })), {
      kind: "none",
    });
  });

  test("no resolvable time → nothing scheduled", () => {
    assert.deepEqual(planRoutineReminder(makeEntry({ time: null })), { kind: "none" });
  });

  test("day rollover restores the repeating trigger (done flag resets)", () => {
    const routine = makeRoutine(["a", "b"]);
    // Yesterday evening: routine done → one-shot for tomorrow.
    const evening = planRoutineReminder(makeEntry({ routine, doneToday: true, time: "07:30" }));
    assert.equal(evening.kind, "one-shot-series");
    // Next day: progress no longer matches today → done flag is false again
    // → repeating trigger comes back.
    const progress = makeProgress(YESTERDAY, { a: "done", b: "done" });
    const doneNextDay = isRoutineDoneToday(routine, progress, TODAY);
    assert.equal(doneNextDay, false);
    const morning = planRoutineReminder(
      makeEntry({ routine, doneToday: doneNextDay, time: "07:30" }),
    );
    assert.deepEqual(morning, { kind: "repeating", hour: 7, minute: 30 });
  });
});

describe("idempotency key", () => {
  test("identical inputs produce the identical key → no rescheduling", () => {
    const k1 = buildRoutineRemindersKey([makeEntry()], TODAY);
    const k2 = buildRoutineRemindersKey([makeEntry()], TODAY);
    assert.equal(k1, k2);
  });

  test("simulated scheduler only plans once for the same key", () => {
    let scheduleCalls = 0;
    let lastScheduled: string | null = null;
    const run = (doneToday: boolean, date: string) => {
      const key = buildRoutineRemindersKey([makeEntry({ doneToday })], date);
      if (lastScheduled === key) return;
      scheduleCalls += 1;
      lastScheduled = key;
    };
    run(false, TODAY);
    run(false, TODAY);
    run(false, TODAY);
    assert.equal(scheduleCalls, 1);
    // Completing the routine changes the key → exactly one reschedule.
    run(true, TODAY);
    run(true, TODAY);
    assert.equal(scheduleCalls, 2);
    // Day rollover changes the key again → repeating trigger restored once.
    run(false, TOMORROW);
    run(false, TOMORROW);
    assert.equal(scheduleCalls, 3);
  });

  test("key changes when the done flag flips", () => {
    const kOpen = buildRoutineRemindersKey([makeEntry({ doneToday: false })], TODAY);
    const kDone = buildRoutineRemindersKey([makeEntry({ doneToday: true })], TODAY);
    assert.notEqual(kOpen, kDone);
  });

  test("key changes when the day rolls over", () => {
    const kToday = buildRoutineRemindersKey([makeEntry({ doneToday: true })], TODAY);
    const kTomorrow = buildRoutineRemindersKey([makeEntry({ doneToday: false })], TOMORROW);
    assert.notEqual(kToday, kTomorrow);
  });

  test("one pillar's done flag doesn't mask another pillar's change", () => {
    const fuel = makeEntry();
    const mind = makeEntry({ pillar: "mind", routine: { ...makeRoutine(["x"]), id: "routine-2", pillar: "mind" } });
    const k1 = buildRoutineRemindersKey([fuel, mind], TODAY);
    const k2 = buildRoutineRemindersKey([fuel, { ...mind, doneToday: true }], TODAY);
    assert.notEqual(k1, k2);
  });
});
