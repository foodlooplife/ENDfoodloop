// Unit tests for restorePillarRoutine — the Undo-after-delete contract for
// pillar routines (mirrors the restoreStandardMeal / restoreUserSupplement
// tests in standardMeal.test.ts). Pure logic, no RN imports — runs via
// `node --import tsx --test`.
//
// Run with: pnpm --filter @workspace/health-coach run test

import assert from "node:assert/strict";
import { test } from "node:test";

import { restorePillarRoutine } from "./pillarRoutine";
import type { PillarKey, PillarRoutine, RoutineProgress } from "./types";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeRoutine(overrides: Partial<PillarRoutine> = {}): PillarRoutine {
  return {
    id: "routine-1",
    pillar: "fuel",
    name: "Morgenroutine",
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    steps: [
      { id: "step-1", kind: "hydration", label: "0,5 L Wasser", amount: 0.5 },
      { id: "step-2", kind: "supplement", label: "Supplements" },
    ],
    ...overrides,
  };
}

function makeProgress(overrides: Partial<RoutineProgress> = {}): RoutineProgress {
  return {
    date: "2026-07-02",
    steps: { "step-1": "done", "step-2": "done" },
    values: { "step-1": 0.5 },
    loggedStepIds: ["step-1", "step-2"],
    ...overrides,
  };
}

type Routines = Partial<Record<PillarKey, PillarRoutine>>;
type Progress = Partial<Record<PillarKey, RoutineProgress>>;

// ---------------------------------------------------------------------------
// Exact restore — routine and progress come back unchanged
// ---------------------------------------------------------------------------

test("restore: routine is restored EXACTLY (same id, createdAt, steps reference)", () => {
  const routine = makeRoutine();
  const { routines } = restorePillarRoutine({}, {}, routine, null);

  assert.equal(routines.fuel, routine, "the exact same object must come back");
  assert.equal(routines.fuel!.id, "routine-1");
  assert.equal(routines.fuel!.createdAt, routine.createdAt);
  assert.equal(routines.fuel!.steps, routine.steps);
});

test("restore: today's step progress survives the delete/undo round-trip", () => {
  const routine = makeRoutine();
  const saved = makeProgress();
  const { progress } = restorePillarRoutine({}, {}, routine, saved);

  assert.equal(progress.fuel, saved, "captured progress must be restored as-is");
  assert.deepEqual(progress.fuel!.steps, { "step-1": "done", "step-2": "done" });
  assert.deepEqual(
    progress.fuel!.loggedStepIds,
    ["step-1", "step-2"],
    "loggedStepIds guard must survive so no step can double-log after Undo",
  );
});

test("restore: with no captured progress, the pillar's progress stays empty", () => {
  const routine = makeRoutine();
  const { progress } = restorePillarRoutine({}, {}, routine, null);
  assert.equal(progress.fuel, undefined);
});

test("restore: other pillars' routines and progress are untouched", () => {
  const mindRoutine = makeRoutine({ id: "routine-mind", pillar: "mind" });
  const mindProgress = makeProgress({ steps: { "step-1": "done" } });
  const routinesBefore: Routines = { mind: mindRoutine };
  const progressBefore: Progress = { mind: mindProgress };

  const fuelRoutine = makeRoutine();
  const { routines, progress } = restorePillarRoutine(
    routinesBefore,
    progressBefore,
    fuelRoutine,
    null,
  );

  assert.equal(routines.mind, mindRoutine);
  assert.equal(progress.mind, mindProgress);
  assert.equal(routines.fuel, fuelRoutine);
});

// ---------------------------------------------------------------------------
// Idempotency — double-tap on "Rückgängig" cannot duplicate or corrupt state
// ---------------------------------------------------------------------------

test("restore: double-tap is a no-op (routine already present)", () => {
  const routine = makeRoutine();
  const saved = makeProgress();

  const first = restorePillarRoutine({}, {}, routine, saved);
  const second = restorePillarRoutine(first.routines, first.progress, routine, saved);

  assert.deepEqual(second.routines, first.routines);
  assert.deepEqual(second.progress, first.progress);
});

test("restore: a stale Undo never overwrites a newer routine on the pillar", () => {
  const oldRoutine = makeRoutine({ id: "routine-old" });
  const newRoutine = makeRoutine({ id: "routine-new", name: "Neue Routine" });
  const newProgress = makeProgress({ steps: { "step-1": "done" }, loggedStepIds: ["step-1"] });
  const routinesBefore: Routines = { fuel: newRoutine };
  const progressBefore: Progress = { fuel: newProgress };

  const { routines, progress } = restorePillarRoutine(
    routinesBefore,
    progressBefore,
    oldRoutine,
    makeProgress(),
  );

  assert.equal(routines.fuel, newRoutine, "newer routine must win");
  assert.equal(progress.fuel, newProgress, "newer progress must win");
});

test("restore: stale Undo no-op still keeps the pillar's existing progress intact", () => {
  const newRoutine = makeRoutine({ id: "routine-new" });
  const existingProgress = makeProgress({ loggedStepIds: ["step-1"] });

  const { progress } = restorePillarRoutine(
    { fuel: newRoutine },
    { fuel: existingProgress },
    makeRoutine({ id: "routine-old" }),
    null,
  );

  assert.equal(progress.fuel, existingProgress);
});

// ---------------------------------------------------------------------------
// Purity — inputs are never mutated, outputs are new references
// ---------------------------------------------------------------------------

test("restore: input maps are not mutated and outputs are new references", () => {
  const routinesBefore: Routines = {};
  const progressBefore: Progress = {};
  const routine = makeRoutine();

  const { routines, progress } = restorePillarRoutine(
    routinesBefore,
    progressBefore,
    routine,
    makeProgress(),
  );

  assert.notEqual(routines, routinesBefore, "must return a new routines map");
  assert.notEqual(progress, progressBefore, "must return a new progress map");
  assert.deepEqual(routinesBefore, {}, "input routines map must stay untouched");
  assert.deepEqual(progressBefore, {}, "input progress map must stay untouched");
});

test("restore: no-op path also returns new map references", () => {
  const existing = makeRoutine();
  const routinesBefore: Routines = { fuel: existing };
  const progressBefore: Progress = { fuel: makeProgress() };

  const { routines, progress } = restorePillarRoutine(
    routinesBefore,
    progressBefore,
    existing,
    null,
  );

  assert.notEqual(routines, routinesBefore);
  assert.notEqual(progress, progressBefore);
  assert.deepEqual(routines, routinesBefore);
  assert.deepEqual(progress, progressBefore);
});
