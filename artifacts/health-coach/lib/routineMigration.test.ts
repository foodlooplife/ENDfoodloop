// Regression tests for the legacy fuelRoutine → pillarRoutines migration —
// the pure logic shared by the AsyncStorage hydrate path AND
// applyServerSnapshot in FoodLoopContext. Guards existing users' routines
// against silent data loss on future refactorings.
// Pure logic, no RN imports — runs via `node --import tsx --test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  migratePillarRoutines,
  migratePillarRoutineProgress,
} from "./routineMigration";
import type {
  LegacyFuelRoutine,
  PillarRoutine,
  RoutineProgress,
} from "./types";

// ── Fixtures ─────────────────────────────────────────────────────────────────

const LEGACY_ROUTINE: LegacyFuelRoutine = {
  id: "fuel-routine-1",
  name: "Morgenroutine",
  steps: [
    {
      id: "s1",
      kind: "hydration",
      label: "Wasser trinken",
      amount: 0.5,
    },
  ],
  createdAt: 100,
  updatedAt: 200,
};

const KEYED_ROUTINE: PillarRoutine = {
  ...LEGACY_ROUTINE,
  id: "fuel-routine-2",
  name: "Neue Routine",
  pillar: "fuel",
};

const MOVE_ROUTINE: PillarRoutine = {
  ...KEYED_ROUTINE,
  id: "move-routine-1",
  name: "Move-Routine",
  pillar: "move",
};

const LEGACY_PROGRESS: RoutineProgress = {
  date: "2026-07-01",
  steps: { s1: "done" },
  values: { s1: 0.5 },
  loggedStepIds: ["s1"],
};

const KEYED_PROGRESS: RoutineProgress = {
  date: "2026-07-02",
  steps: { s1: "skipped" },
  values: {},
  loggedStepIds: [],
};

// ── migratePillarRoutines ────────────────────────────────────────────────────

test("legacy fuelRoutine migrates into pillarRoutines.fuel with pillar discriminator", () => {
  const result = migratePillarRoutines({ fuelRoutine: LEGACY_ROUTINE });
  assert.deepEqual(result, {
    fuel: { ...LEGACY_ROUTINE, pillar: "fuel" },
  });
  // Every field survives the migration untouched.
  assert.equal(result?.fuel?.id, "fuel-routine-1");
  assert.equal(result?.fuel?.name, "Morgenroutine");
  assert.equal(result?.fuel?.steps.length, 1);
  assert.equal(result?.fuel?.createdAt, 100);
  assert.equal(result?.fuel?.updatedAt, 200);
});

test("new pillarRoutines key wins over legacy fuelRoutine when both are present", () => {
  const result = migratePillarRoutines({
    pillarRoutines: { fuel: KEYED_ROUTINE, move: MOVE_ROUTINE },
    fuelRoutine: LEGACY_ROUTINE,
  });
  assert.deepEqual(result, { fuel: KEYED_ROUTINE, move: MOVE_ROUTINE });
  assert.equal(result?.fuel?.id, "fuel-routine-2");
});

test("present-but-null pillarRoutines clears state (deletion survives reload)", () => {
  const result = migratePillarRoutines({
    pillarRoutines: null,
    fuelRoutine: LEGACY_ROUTINE,
  });
  // The new key is PRESENT → legacy must NOT resurrect the routine.
  assert.deepEqual(result, {});
});

test("present-but-null legacy fuelRoutine yields empty record, not undefined", () => {
  assert.deepEqual(migratePillarRoutines({ fuelRoutine: null }), {});
});

test("absent routine keys leave state untouched (undefined)", () => {
  assert.equal(migratePillarRoutines({}), undefined);
  // Progress-only blob must not touch the routines record.
  assert.equal(
    migratePillarRoutines({ fuelRoutineProgress: LEGACY_PROGRESS }),
    undefined,
  );
});

// ── migratePillarRoutineProgress ─────────────────────────────────────────────

test("legacy fuelRoutineProgress migrates into pillarRoutineProgress.fuel", () => {
  const result = migratePillarRoutineProgress({
    fuelRoutineProgress: LEGACY_PROGRESS,
  });
  assert.deepEqual(result, { fuel: LEGACY_PROGRESS });
  // loggedStepIds (the double-log idempotency guard) survives intact.
  assert.deepEqual(result?.fuel?.loggedStepIds, ["s1"]);
  assert.deepEqual(result?.fuel?.values, { s1: 0.5 });
});

test("new pillarRoutineProgress key wins over legacy fuelRoutineProgress", () => {
  const result = migratePillarRoutineProgress({
    pillarRoutineProgress: { fuel: KEYED_PROGRESS },
    fuelRoutineProgress: LEGACY_PROGRESS,
  });
  assert.deepEqual(result, { fuel: KEYED_PROGRESS });
  assert.equal(result?.fuel?.date, "2026-07-02");
});

test("present-but-null pillarRoutineProgress clears state even with legacy key", () => {
  const result = migratePillarRoutineProgress({
    pillarRoutineProgress: null,
    fuelRoutineProgress: LEGACY_PROGRESS,
  });
  assert.deepEqual(result, {});
});

test("present-but-null legacy fuelRoutineProgress yields empty record", () => {
  assert.deepEqual(
    migratePillarRoutineProgress({ fuelRoutineProgress: null }),
    {},
  );
});

test("absent progress keys leave state untouched (undefined)", () => {
  assert.equal(migratePillarRoutineProgress({}), undefined);
  // Routine-only blob must not touch the progress record.
  assert.equal(
    migratePillarRoutineProgress({ fuelRoutine: LEGACY_ROUTINE }),
    undefined,
  );
});

// ── Combined blob shapes (real-world hydrate scenarios) ─────────────────────

test("full legacy blob (routine + progress) migrates both records", () => {
  const source = {
    fuelRoutine: LEGACY_ROUTINE,
    fuelRoutineProgress: LEGACY_PROGRESS,
  };
  assert.deepEqual(migratePillarRoutines(source), {
    fuel: { ...LEGACY_ROUTINE, pillar: "fuel" },
  });
  assert.deepEqual(migratePillarRoutineProgress(source), {
    fuel: LEGACY_PROGRESS,
  });
});

test("migration is idempotent: migrated output fed back in yields same result", () => {
  const first = migratePillarRoutines({ fuelRoutine: LEGACY_ROUTINE });
  const second = migratePillarRoutines({ pillarRoutines: first });
  assert.deepEqual(second, first);
});
