// FoodLoop — regression tests for the pillar routine helpers (all 4 pillars).
// Runs via `node --import tsx --test` (see package.json "test" script).

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ROUTINE_CONFIG,
  buildAdjustPrompt,
  buildFallbackRoutine,
  buildRoutinePrompt,
  buildSlotContext,
  defaultReminderTimeForRoutine,
  defaultRoutineReminderTime,
  makeRoutine,
  parseRoutineFromText,
  routineToText,
  slotChips,
  windowToReminderSlot,
} from "./pillarRoutine";
import { generateHistory } from "./demoData";
import type { PillarKey } from "./types";

const PILLARS: PillarKey[] = ["recover", "move", "fuel", "mind"];
const history = generateHistory();
const today = history[history.length - 1];

test("parseRoutineFromText maps every tag to its kind", () => {
  // Parsed in two blocks — a single answer is hard-capped at 6 steps.
  const textA = [
    "ROUTINE: Volle Routine",
    "1. [WIEGEN||nach dem Aufstehen] Wiegen",
    "2. [WASSER|0.5|morgens] Wasser trinken",
    "3. [SUPPLEMENT||zum Frühstück] Supplements",
    "4. [MAHLZEIT|30|morgens] Frühstück",
    "5. [ATMUNG|5|abends] Box-Breathing",
    "6. [MOBILITY|10|mittags] Mobility",
  ].join("\n");
  const textB = [
    "ROUTINE: Volle Routine",
    "1. [SPAZIERGANG|15|nachmittags] Spaziergang",
    "2. [ABSCHALTEN||abends] Bildschirme aus",
    "3. [SONSTIGES||] Journaling",
  ].join("\n");
  const parsed = parseRoutineFromText(textA, "fuel");
  const parsedB = parseRoutineFromText(textB, "fuel");
  assert.ok(parsed);
  assert.ok(parsedB);
  assert.equal(parsed.name, "Volle Routine");
  assert.deepEqual(
    [...parsed.steps, ...parsedB.steps].map((s) => s.kind),
    [
      "weigh",
      "hydration",
      "supplement",
      "meal",
      "breathwork",
      "mobility",
      "walk",
      "winddown",
      "custom",
    ],
  );
  assert.equal(parsed.steps[1].amount, 0.5);
  assert.equal(parsed.steps[4].amount, 5);
  assert.equal(parsedB.steps[0].window, "nachmittags");
});

test("parseRoutineFromText falls back to per-pillar default name", () => {
  for (const p of PILLARS) {
    const parsed = parseRoutineFromText("1. [SONSTIGES||] Irgendwas", p);
    assert.ok(parsed);
    assert.equal(parsed.name, ROUTINE_CONFIG[p].defaultName);
  }
});

test("parseRoutineFromText returns null without step lines", () => {
  assert.equal(parseRoutineFromText("Nur Fließtext ohne Schritte.", "mind"), null);
});

test("routineToText → parseRoutineFromText round-trips", () => {
  for (const p of PILLARS) {
    const ctx = buildSlotContext(p, today, 70);
    const fallback = buildFallbackRoutine(ctx);
    const reparsed = parseRoutineFromText(routineToText(fallback), p);
    assert.ok(reparsed, `round-trip failed for ${p}`);
    assert.equal(reparsed.name, fallback.name);
    assert.deepEqual(
      reparsed.steps.map((s) => [s.kind, s.amount, s.window]),
      fallback.steps.map((s) => [s.kind, s.amount, s.window]),
    );
  }
});

test("fallback routines only use kinds the pillar's loggers can honestly map", () => {
  const allowed: Record<PillarKey, string[]> = {
    fuel: ["weigh", "hydration", "supplement", "meal", "custom"],
    recover: ["walk", "winddown", "breathwork", "custom"],
    move: ["mobility", "walk", "custom"],
    mind: ["breathwork", "custom"],
  };
  for (const p of PILLARS) {
    const ctx = buildSlotContext(p, today, 55);
    const fb = buildFallbackRoutine(ctx);
    assert.ok(fb.steps.length > 0);
    for (const s of fb.steps) {
      assert.ok(allowed[p].includes(s.kind), `${p} fallback has forbidden kind ${s.kind}`);
    }
  }
});

test("buildSlotContext is deterministic and pillar-specific", () => {
  for (const p of PILLARS) {
    const a = buildSlotContext(p, today, 63.4);
    const b = buildSlotContext(p, today, 63.4);
    assert.deepEqual(a, b);
    assert.equal(a.pillar, p);
    assert.equal(a.pillarScore, 63);
    assert.ok(a.statusLine.includes("63/100"));
  }
});

test("prompts embed status line and format instructions", () => {
  for (const p of PILLARS) {
    const ctx = buildSlotContext(p, today, 70);
    const prompt = buildRoutinePrompt(ctx);
    assert.ok(prompt.includes(ctx.statusLine));
    assert.ok(prompt.includes("ROUTINE:"));
    for (const tag of ROUTINE_CONFIG[p].allowedTags) {
      assert.ok(prompt.includes(tag), `${p} prompt missing tag ${tag}`);
    }
    const adjust = buildAdjustPrompt(p, buildFallbackRoutine(ctx), "kürzer bitte");
    assert.ok(adjust.includes("kürzer bitte"));
    assert.ok(adjust.includes("ROUTINE:"));
  }
});

test("makeRoutine keeps id/createdAt on update and stamps pillar", () => {
  const ctx = buildSlotContext("move", today, 70);
  const parsed = buildFallbackRoutine(ctx);
  const first = makeRoutine("move", parsed, null, 1000);
  assert.equal(first.pillar, "move");
  assert.equal(first.createdAt, 1000);
  const updated = makeRoutine("move", { ...parsed, name: "Neu" }, first, 2000);
  assert.equal(updated.id, first.id);
  assert.equal(updated.createdAt, 1000);
  assert.equal(updated.updatedAt, 2000);
  assert.equal(updated.name, "Neu");
});

test("every pillar has exactly one routine chip", () => {
  for (const p of PILLARS) {
    const chips = slotChips(p);
    assert.equal(chips.filter((ch) => ch.routine).length, 1);
    assert.ok(chips.length >= 3);
  }
});

test("parseRoutineFromText: caps a flooded LLM answer at 6 steps (first 6 win)", () => {
  const lines = ["ROUTINE: Marathon-Tag"];
  for (let i = 1; i <= 30; i++) {
    lines.push(`${i}. [WASSER|0.5|über den Tag] Schritt ${i}`);
  }
  const parsed = parseRoutineFromText(lines.join("\n"), "fuel");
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
  const parsed = parseRoutineFromText(lines.join("\n"), "fuel");
  assert.ok(parsed);
  assert.equal(parsed.steps.length, 6);
  assert.equal(parsed.steps[5].label, "Schritt 6");
});

// ── Reminder time derivation ─────────────────────────────────────────────────

test("defaultRoutineReminderTime adds 15 minutes and wraps midnight", () => {
  assert.equal(defaultRoutineReminderTime("08:00"), "08:15");
  assert.equal(defaultRoutineReminderTime("09:50"), "10:05");
  assert.equal(defaultRoutineReminderTime("23:55"), "00:10");
});

test("windowToReminderSlot maps German windows to slots (order-sensitive)", () => {
  assert.equal(windowToReminderSlot("nach dem Aufstehen"), "morning");
  assert.equal(windowToReminderSlot("zum Frühstück"), "morning");
  assert.equal(windowToReminderSlot("morgens"), "morning");
  assert.equal(windowToReminderSlot("mittags"), "noon");
  // "nachmittags" contains "mittag" — the afternoon check must win.
  assert.equal(windowToReminderSlot("nachmittags"), "afternoon");
  assert.equal(windowToReminderSlot("abends"), "evening");
  assert.equal(windowToReminderSlot("nach dem Abendessen"), "evening");
  // Sleep/bed cues win over the contained "abend".
  assert.equal(windowToReminderSlot("60 min vor dem Schlafen"), "night");
  assert.equal(windowToReminderSlot("im Bett"), "night");
  assert.equal(windowToReminderSlot(undefined), null);
  assert.equal(windowToReminderSlot("über den Tag"), null);
});

test("defaultReminderTimeForRoutine uses the EARLIEST step window", () => {
  // Evening Recover routine: walk (evening) + winddown (night) + breathwork (night)
  const recover = {
    steps: [
      { window: "nach dem Abendessen" },
      { window: "60 min vor dem Schlafen" },
      { window: "im Bett" },
    ],
  };
  assert.equal(defaultReminderTimeForRoutine(recover, "08:00"), "19:00");

  // Mixed Move routine: morning wins over noon/evening.
  const move = {
    steps: [{ window: "morgens" }, { window: "mittags" }, { window: "abends" }],
  };
  assert.equal(defaultReminderTimeForRoutine(move, "08:00"), "08:15");

  // Noon-first routine.
  const mind = { steps: [{ window: "mittags" }, { window: "nachmittags" }] };
  assert.equal(defaultReminderTimeForRoutine(mind, "08:00"), "12:30");
});

test("defaultReminderTimeForRoutine falls back to morning without windows", () => {
  assert.equal(
    defaultReminderTimeForRoutine({ steps: [{ window: undefined }, {}] }, "07:30"),
    "07:45",
  );
  assert.equal(defaultReminderTimeForRoutine({ steps: [] }, "08:00"), "08:15");
});

test("fallback routines derive a plausible reminder time per pillar", () => {
  for (const p of PILLARS) {
    const ctx = buildSlotContext(p, today, 60);
    const fb = buildFallbackRoutine(ctx);
    const t = defaultReminderTimeForRoutine(fb, "08:00");
    assert.match(t, /^\d{2}:\d{2}$/);
  }
  // Recover's fallback is an evening routine — must NOT remind in the morning.
  const recoverFb = buildFallbackRoutine(buildSlotContext("recover", today, 60));
  assert.equal(defaultReminderTimeForRoutine(recoverFb, "08:00"), "19:00");
});
