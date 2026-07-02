// Regression tests for applyRoutineCompletion — the per-day loggedStepIds
// idempotency contract shared by ALL pillar routines (ported from the former
// Fuel-only fuelRoutine.test.ts and extended for the generalized step kinds).
// Pure logic, no RN imports — runs via `node --import tsx --test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { applyRoutineCompletion, RoutineLoggers } from "./pillarRoutine";
import { PillarRoutine, RoutineProgress } from "./types";

// ── Helpers ──────────────────────────────────────────────────────────────────

interface LoggerCalls {
  weights: number[];
  intakes: { kind: string; label: string; amount: number }[];
  foods: { name: string; protein: number; calories: number }[];
  protocols: { protocolId: string; pillar: string; effect: Record<string, unknown> }[];
}

function makeLoggers(): { loggers: RoutineLoggers; calls: LoggerCalls } {
  const calls: LoggerCalls = { weights: [], intakes: [], foods: [], protocols: [] };
  const loggers: RoutineLoggers = {
    logWeight: (kg) => calls.weights.push(kg),
    addFuelIntake: (i) => calls.intakes.push({ kind: i.kind, label: i.label, amount: i.amount }),
    addFoodLog: (f) => calls.foods.push({ name: f.name, protein: f.protein, calories: f.calories }),
    completeProtocol: (p) =>
      calls.protocols.push({ protocolId: p.protocolId, pillar: p.pillar, effect: { ...p.effect } }),
  };
  return { loggers, calls };
}

function totalCalls(c: LoggerCalls): number {
  return c.weights.length + c.intakes.length + c.foods.length + c.protocols.length;
}

const ROUTINE: PillarRoutine = {
  id: "fuel-routine-1",
  pillar: "fuel",
  name: "Morgenroutine",
  createdAt: 1,
  updatedAt: 1,
  steps: [
    { id: "step-1", kind: "weigh", label: "Wiegen", window: "nach dem Aufstehen" },
    { id: "step-2", kind: "hydration", label: "0,5 L Wasser", amount: 0.5 },
    { id: "step-3", kind: "supplement", label: "Supplements" },
    { id: "step-4", kind: "meal", label: "Frühstück mit 30 g Protein", amount: 30 },
    { id: "step-5", kind: "custom", label: "Kurz strecken" },
  ],
};

const ALL_DONE = [
  { stepId: "step-1", status: "done" as const, value: 78.4 },
  { stepId: "step-2", status: "done" as const },
  { stepId: "step-3", status: "done" as const },
  { stepId: "step-4", status: "done" as const },
  { stepId: "step-5", status: "done" as const },
];

// ── Idempotency contract ─────────────────────────────────────────────────────

test("completion: first run fires exactly one logger effect per done step", () => {
  const { loggers, calls } = makeLoggers();
  const next = applyRoutineCompletion(ROUTINE, null, "2026-07-02", ALL_DONE, loggers);
  assert.deepEqual(calls.weights, [78.4]);
  assert.equal(calls.intakes.length, 2); // hydration + supplement
  assert.deepEqual(calls.intakes[0], { kind: "hydration", label: "0,5 L Wasser", amount: 0.5 });
  assert.deepEqual(calls.intakes[1], { kind: "supplement", label: "Supplements", amount: 1 });
  assert.equal(calls.foods.length, 1);
  assert.equal(calls.foods[0].protein, 30);
  assert.equal(calls.foods[0].calories, 30 * 4 + 30 * 4 + 12 * 9);
  assert.equal(next.date, "2026-07-02");
  assert.deepEqual(
    [...next.loggedStepIds].sort(),
    ["step-1", "step-2", "step-3", "step-4", "step-5"],
  );
});

test("completion: second completion of the same day logs NOTHING again", () => {
  const { loggers, calls } = makeLoggers();
  const first = applyRoutineCompletion(ROUTINE, null, "2026-07-02", ALL_DONE, loggers);
  const before = totalCalls(calls);
  const second = applyRoutineCompletion(ROUTINE, first, "2026-07-02", ALL_DONE, loggers);
  assert.equal(totalCalls(calls), before, "no second log entries on re-completion");
  assert.deepEqual(second.loggedStepIds.sort(), first.loggedStepIds.sort());
  assert.deepEqual(second.steps, first.steps);
});

test("completion: skipped steps log nothing and stay eligible later that day", () => {
  const { loggers, calls } = makeLoggers();
  const first = applyRoutineCompletion(
    ROUTINE,
    null,
    "2026-07-02",
    [{ stepId: "step-3", status: "skipped" }],
    loggers,
  );
  assert.equal(totalCalls(calls), 0);
  assert.equal(first.steps["step-3"], "skipped");
  assert.deepEqual(first.loggedStepIds, []);
  // Later the user does take the supplements — it logs exactly once.
  const second = applyRoutineCompletion(
    ROUTINE,
    first,
    "2026-07-02",
    [{ stepId: "step-3", status: "done" }],
    loggers,
  );
  assert.equal(calls.intakes.length, 1);
  assert.deepEqual(second.loggedStepIds, ["step-3"]);
});

test("completion: weigh without valid value does not log and is not locked out", () => {
  const { loggers, calls } = makeLoggers();
  const first = applyRoutineCompletion(
    ROUTINE,
    null,
    "2026-07-02",
    [{ stepId: "step-1", status: "done" }],
    loggers,
  );
  assert.equal(calls.weights.length, 0);
  assert.deepEqual(first.loggedStepIds, [], "unfired effect must not enter the guard set");
  // Re-completing with a valid weight later logs exactly once.
  const second = applyRoutineCompletion(
    ROUTINE,
    first,
    "2026-07-02",
    [{ stepId: "step-1", status: "done", value: 79.1 }],
    loggers,
  );
  assert.deepEqual(calls.weights, [79.1]);
  assert.deepEqual(second.loggedStepIds, ["step-1"]);
  // Third attempt is guarded.
  applyRoutineCompletion(
    ROUTINE,
    second,
    "2026-07-02",
    [{ stepId: "step-1", status: "done", value: 80 }],
    loggers,
  );
  assert.deepEqual(calls.weights, [79.1]);
});

test("completion: a new day resets the guard — steps log again exactly once", () => {
  const { loggers, calls } = makeLoggers();
  const day1 = applyRoutineCompletion(ROUTINE, null, "2026-07-01", ALL_DONE, loggers);
  const afterDay1 = totalCalls(calls);
  const day2 = applyRoutineCompletion(ROUTINE, day1, "2026-07-02", ALL_DONE, loggers);
  assert.equal(totalCalls(calls), afterDay1 * 2, "each effect fires once per day");
  assert.equal(day2.date, "2026-07-02");
  // Yesterday's statuses/values are NOT carried into the fresh day.
  assert.deepEqual(Object.keys(day2.steps).sort(), ALL_DONE.map((r) => r.stepId).sort());
});

test("completion: unknown step ids and value fallbacks behave safely", () => {
  const { loggers, calls } = makeLoggers();
  const progress: RoutineProgress = applyRoutineCompletion(
    ROUTINE,
    null,
    "2026-07-02",
    [
      { stepId: "ghost-step", status: "done" }, // not in routine → no effect
      { stepId: "step-2", status: "done", value: 1.0 }, // explicit liters override
      { stepId: "step-4", status: "done", value: 42.4 }, // protein override, rounded
    ],
    loggers,
  );
  assert.equal(calls.weights.length, 0);
  assert.equal(calls.intakes.length, 1);
  assert.equal(calls.intakes[0].amount, 1.0);
  assert.equal(calls.foods.length, 1);
  assert.equal(calls.foods[0].protein, 42);
  assert.ok(!progress.loggedStepIds.includes("ghost-step"));
  assert.equal(progress.values["step-2"], 1.0);
});

// ── Generalized step kinds (Move / Recover / Mind) ───────────────────────────

const RECOVER_ROUTINE: PillarRoutine = {
  id: "recover-routine-1",
  pillar: "recover",
  name: "Abendroutine",
  createdAt: 1,
  updatedAt: 1,
  steps: [
    { id: "r-1", kind: "breathwork", label: "4-7-8 Atmung", amount: 4 },
    { id: "r-2", kind: "mobility", label: "Hüfte mobilisieren", amount: 8 },
    { id: "r-3", kind: "walk", label: "Abendspaziergang", amount: 15 },
    { id: "r-4", kind: "winddown", label: "Bildschirm aus", window: "abends" },
  ],
};

test("completion: new kinds map to honest protocol effects, once per day", () => {
  const { loggers, calls } = makeLoggers();
  const results = RECOVER_ROUTINE.steps.map((s) => ({ stepId: s.id, status: "done" as const }));
  const first = applyRoutineCompletion(RECOVER_ROUTINE, null, "2026-07-02", results, loggers);
  assert.equal(calls.protocols.length, 4);
  assert.deepEqual(calls.protocols[0], {
    protocolId: "routine-breathwork",
    pillar: "mind",
    effect: { breathworkDone: true },
  });
  assert.deepEqual(calls.protocols[1], {
    protocolId: "routine-mobility",
    pillar: "move",
    effect: { mobilityMinutes: 8 },
  });
  assert.deepEqual(calls.protocols[2], {
    protocolId: "routine-walk",
    pillar: "move",
    effect: { steps: 1500, activeMinutes: 15 },
  });
  // Wind-down is deliberately effect-free — no back-door Recover bump.
  assert.deepEqual(calls.protocols[3], {
    protocolId: "routine-winddown",
    pillar: "recover",
    effect: {},
  });
  // Re-completion the same day fires nothing again.
  applyRoutineCompletion(RECOVER_ROUTINE, first, "2026-07-02", results, loggers);
  assert.equal(calls.protocols.length, 4);
});

test("completion: walk/mobility value overrides win over step amount", () => {
  const { loggers, calls } = makeLoggers();
  applyRoutineCompletion(
    RECOVER_ROUTINE,
    null,
    "2026-07-02",
    [
      { stepId: "r-2", status: "done", value: 12.6 },
      { stepId: "r-3", status: "done", value: 30 },
    ],
    loggers,
  );
  assert.equal(calls.protocols.length, 2);
  assert.deepEqual(calls.protocols[0].effect, { mobilityMinutes: 13 });
  assert.deepEqual(calls.protocols[1].effect, { steps: 3000, activeMinutes: 30 });
});
