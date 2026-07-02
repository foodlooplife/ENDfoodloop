// Regression tests for the Fuel-Routine deterministic building blocks:
// parseRoutineFromText / buildFallbackRoutine (parser contract) and
// applyRoutineCompletion (per-day loggedStepIds idempotency contract).
// Pure logic, no RN imports — runs via `node --import tsx --test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyRoutineCompletion,
  buildFallbackRoutine,
  parseRoutineFromText,
  routineToText,
  makeRoutine,
  FuelCoachSlotContext,
  FuelRoutineLoggers,
} from "./fuelRoutine";
import { FuelRoutine, FuelRoutineProgress } from "./types";

// ── Helpers ──────────────────────────────────────────────────────────────────

const CTX: FuelCoachSlotContext = {
  fuelScore: 62,
  remainingProtein: 55,
  proteinTarget: 120,
  hydrationL: 1.2,
  hydrationGoalL: 2.5,
  supplementAdherencePct: 50,
  mealTimingScore: 70,
};

interface LoggerCalls {
  weights: number[];
  intakes: { kind: string; label: string; amount: number }[];
  foods: { name: string; protein: number; calories: number }[];
}

function makeLoggers(): { loggers: FuelRoutineLoggers; calls: LoggerCalls } {
  const calls: LoggerCalls = { weights: [], intakes: [], foods: [] };
  const loggers: FuelRoutineLoggers = {
    logWeight: (kg) => calls.weights.push(kg),
    addFuelIntake: (i) => calls.intakes.push({ kind: i.kind, label: i.label, amount: i.amount }),
    addFoodLog: (f) => calls.foods.push({ name: f.name, protein: f.protein, calories: f.calories }),
  };
  return { loggers, calls };
}

function totalCalls(c: LoggerCalls): number {
  return c.weights.length + c.intakes.length + c.foods.length;
}

const ROUTINE: FuelRoutine = {
  id: "fuel-routine-1",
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

// ── parseRoutineFromText ─────────────────────────────────────────────────────

test("parseRoutineFromText: parses a full valid LLM block with umlauts", () => {
  const text = [
    "Gern! Hier ist deine Routine.",
    "ROUTINE: Frühmorgen-Routine",
    "1. [WIEGEN||nach dem Aufstehen] Auf die Waage stellen",
    "2. [WASSER|0.5|nach dem Aufstehen] 0,5 L Wasser trinken",
    "3. [SUPPLEMENT||zum Frühstück] Supplements einnehmen",
    "4. [MAHLZEIT|30|morgens] Frühstück mit 30 g Protein",
    "5. [SONSTIGES||abends] Küche aufräumen",
  ].join("\n");
  const parsed = parseRoutineFromText(text);
  assert.ok(parsed);
  assert.equal(parsed.name, "Frühmorgen-Routine");
  assert.equal(parsed.steps.length, 5);
  assert.deepEqual(
    parsed.steps.map((s) => s.kind),
    ["weigh", "hydration", "supplement", "meal", "custom"],
  );
  assert.equal(parsed.steps[0].window, "nach dem Aufstehen");
  assert.equal(parsed.steps[0].amount, undefined);
  assert.equal(parsed.steps[1].amount, 0.5);
  assert.equal(parsed.steps[2].window, "zum Frühstück");
  assert.equal(parsed.steps[3].amount, 30);
  assert.equal(parsed.steps[3].label, "Frühstück mit 30 g Protein");
  // Step ids are sequential and stable.
  assert.deepEqual(
    parsed.steps.map((s) => s.id),
    ["step-1", "step-2", "step-3", "step-4", "step-5"],
  );
});

test("parseRoutineFromText: accepts comma decimals and ')' numbering", () => {
  const text = ["ROUTINE: Hydration", "1) [WASSER|0,75|vormittags] Wasser trinken"].join("\n");
  const parsed = parseRoutineFromText(text);
  assert.ok(parsed);
  assert.equal(parsed.steps[0].amount, 0.75);
  assert.equal(parsed.steps[0].window, "vormittags");
});

test("parseRoutineFromText: tolerates free text around the block, skips junk lines", () => {
  const text = [
    "Ein bisschen Einleitung vom Coach.",
    "ROUTINE: Mini",
    "1. [WIEGEN||] Wiegen",
    "Dies ist keine Schrittzeile.",
    "2. [FALSCH|1|x] Unbekannter Tag wird ignoriert",
    "3. [WASSER|abc|] Ungültige Menge wird zu undefined",
    "Noch ein Nachsatz.",
  ].join("\n");
  const parsed = parseRoutineFromText(text);
  assert.ok(parsed);
  assert.equal(parsed.steps.length, 2);
  assert.equal(parsed.steps[0].kind, "weigh");
  assert.equal(parsed.steps[0].window, undefined);
  assert.equal(parsed.steps[1].kind, "hydration");
  assert.equal(parsed.steps[1].amount, undefined);
});

test("parseRoutineFromText: returns null when no valid step lines exist", () => {
  assert.equal(parseRoutineFromText("Nur Text, keine Routine."), null);
  assert.equal(parseRoutineFromText(""), null);
  assert.equal(parseRoutineFromText("ROUTINE: Name ohne Schritte"), null);
});

test("parseRoutineFromText: defaults name to Morgenroutine without ROUTINE: line", () => {
  const parsed = parseRoutineFromText("1. [SUPPLEMENT||] Supplements einnehmen");
  assert.ok(parsed);
  assert.equal(parsed.name, "Morgenroutine");
});

test("parseRoutineFromText: caps a flooded LLM answer at 6 steps (first 6 win)", () => {
  const lines = ["ROUTINE: Marathon-Tag"];
  for (let i = 1; i <= 30; i++) {
    lines.push(`${i}. [WASSER|0.5|über den Tag] Schritt ${i}`);
  }
  const parsed = parseRoutineFromText(lines.join("\n"));
  assert.ok(parsed);
  assert.equal(parsed.steps.length, 6);
  // Deterministic: the FIRST 6 step lines win, in order.
  assert.deepEqual(
    parsed.steps.map((s) => s.label),
    ["Schritt 1", "Schritt 2", "Schritt 3", "Schritt 4", "Schritt 5", "Schritt 6"],
  );
  assert.deepEqual(
    parsed.steps.map((s) => s.id),
    ["step-1", "step-2", "step-3", "step-4", "step-5", "step-6"],
  );
});

test("parseRoutineFromText: junk lines don't count against the 6-step cap", () => {
  const lines = ["ROUTINE: Gemischt"];
  for (let i = 1; i <= 8; i++) {
    lines.push(`Kommentarzeile ${i} ohne Schrittformat.`);
    lines.push(`${i}. [SUPPLEMENT||] Schritt ${i}`);
  }
  const parsed = parseRoutineFromText(lines.join("\n"));
  assert.ok(parsed);
  assert.equal(parsed.steps.length, 6);
  assert.equal(parsed.steps[5].label, "Schritt 6");
});

test("parseRoutineFromText ∘ routineToText round-trips a routine", () => {
  const text = routineToText({ name: ROUTINE.name, steps: ROUTINE.steps });
  const parsed = parseRoutineFromText(text);
  assert.ok(parsed);
  assert.equal(parsed.name, ROUTINE.name);
  assert.deepEqual(
    parsed.steps.map((s) => ({ kind: s.kind, label: s.label, amount: s.amount, window: s.window })),
    ROUTINE.steps.map((s) => ({ kind: s.kind, label: s.label, amount: s.amount, window: s.window })),
  );
});

// ── buildFallbackRoutine ─────────────────────────────────────────────────────

test("buildFallbackRoutine: deterministic 4-step morning routine", () => {
  const a = buildFallbackRoutine(CTX);
  const b = buildFallbackRoutine(CTX);
  assert.deepEqual(a, b);
  assert.equal(a.name, "Morgenroutine");
  assert.deepEqual(
    a.steps.map((s) => s.kind),
    ["weigh", "hydration", "supplement", "meal"],
  );
  // Meal protein = proteinTarget/4 clamped to [20, 40].
  assert.equal(a.steps[3].amount, 30);
  assert.equal(buildFallbackRoutine({ ...CTX, proteinTarget: 40 }).steps[3].amount, 20);
  assert.equal(buildFallbackRoutine({ ...CTX, proteinTarget: 400 }).steps[3].amount, 40);
});

test("makeRoutine: keeps id/createdAt of the existing routine", () => {
  const parsed = buildFallbackRoutine(CTX);
  const fresh = makeRoutine(parsed, null, 1000);
  assert.equal(fresh.id, "fuel-routine-1");
  assert.equal(fresh.createdAt, 1000);
  const updated = makeRoutine(parsed, fresh, 2000);
  assert.equal(updated.id, fresh.id);
  assert.equal(updated.createdAt, 1000);
  assert.equal(updated.updatedAt, 2000);
});

// ── applyRoutineCompletion: idempotency contract ─────────────────────────────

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
  assert.deepEqual([...next.loggedStepIds].sort(), ["step-1", "step-2", "step-3", "step-4", "step-5"]);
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
  const progress: FuelRoutineProgress = applyRoutineCompletion(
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
