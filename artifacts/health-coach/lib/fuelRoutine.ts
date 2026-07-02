// FoodLoop Fuel-Routine — pure helpers for the Fuel KI-Coach slot.
//
// The Coach (LLM or deterministic fallback) proposes a time-ordered daily
// routine composed of the user's active Fuel tracking goals. The routine is
// parsed DETERMINISTICALLY from a strict machine-readable line format, so
// every step maps to exactly one logger effect (logWeight / addFuelIntake /
// addFoodLog). No score math here — the score reacts through the existing
// loggers on its own.

import {
  DayMetrics,
  FoodLog,
  FuelIntake,
  FuelRoutine,
  FuelRoutineProgress,
  FuelRoutineStep,
  FuelRoutineStepKind,
  FuelRoutineStepStatus,
} from "./types";
import { MacroTargets } from "./fuelPlanner";

/** Compact Fuel status snapshot used to contextualize chip prompts. */
export interface FuelCoachSlotContext {
  fuelScore: number;
  remainingProtein: number; // g
  proteinTarget: number; // g
  hydrationL: number; // liters today
  hydrationGoalL: number;
  supplementAdherencePct: number; // 0–100
  mealTimingScore: number; // 0–100
}

export function buildFuelSlotContext(
  day: DayMetrics,
  targets: MacroTargets,
  fuelScore: number,
): FuelCoachSlotContext {
  return {
    fuelScore: Math.round(fuelScore),
    remainingProtein: Math.max(0, Math.round(targets.remainingProtein)),
    proteinTarget: Math.round(targets.proteinTarget),
    hydrationL: Math.round(day.hydration * 10) / 10,
    hydrationGoalL: 2.5,
    supplementAdherencePct: Math.round(day.supplementAdherence * 100),
    mealTimingScore: Math.round(day.mealTimingScore),
  };
}

/** One German status line embedded in every slot prompt. */
export function fuelStatusLine(ctx: FuelCoachSlotContext): string {
  return (
    `Fuel-Score ${ctx.fuelScore}/100 · ` +
    `Protein: noch ${ctx.remainingProtein} g bis ${ctx.proteinTarget} g · ` +
    `Wasser: ${ctx.hydrationL.toFixed(1).replace(".", ",")} von ${ctx.hydrationGoalL.toFixed(1).replace(".", ",")} L · ` +
    `Supplement-Adherence ${ctx.supplementAdherencePct} % · ` +
    `Mahlzeiten-Timing ${ctx.mealTimingScore}/100`
  );
}

// ── Routine line format ──────────────────────────────────────────────────────
//
// The LLM is instructed to answer routine requests with EXACTLY this block:
//
//   ROUTINE: Morgenroutine
//   1. [WIEGEN||nach dem Aufstehen] Auf die Waage stellen
//   2. [WASSER|0.5|nach dem Aufstehen] 0,5 L Wasser trinken
//   3. [SUPPLEMENT||zum Frühstück] Supplements einnehmen
//   4. [MAHLZEIT|30|morgens] Frühstück mit 30 g Protein
//
// Tag → kind mapping; the middle segment is the numeric amount (dot decimal),
// the third an optional time window. Free text before/after the block is
// tolerated and shown as coach commentary.

const TAG_TO_KIND: Record<string, FuelRoutineStepKind> = {
  WIEGEN: "weigh",
  WASSER: "hydration",
  SUPPLEMENT: "supplement",
  MAHLZEIT: "meal",
  SONSTIGES: "custom",
};

const STEP_RE =
  /^\s*\d+[.)]\s*\[(WIEGEN|WASSER|SUPPLEMENT|MAHLZEIT|SONSTIGES)(?:\|([^|\]]*))?(?:\|([^\]]*))?\]\s*(.+?)\s*$/;

const NAME_RE = /^\s*ROUTINE:\s*(.+?)\s*$/m;

export interface ParsedRoutine {
  name: string;
  steps: FuelRoutineStep[];
}

/** Hard cap on routine length — mirrors the "Maximal 6 Schritte" prompt rule. */
export const MAX_ROUTINE_STEPS = 6;

/**
 * Deterministically parse a coach answer into structured routine steps.
 * Returns null when no valid step lines are found (caller keeps the text as a
 * plain answer or falls back to the rule-based routine).
 */
export function parseRoutineFromText(text: string): ParsedRoutine | null {
  const lines = text.split(/\r?\n/);
  const steps: FuelRoutineStep[] = [];
  for (const line of lines) {
    // Hard cap: a malformed LLM answer with dozens of step lines must not
    // flood the day — the first MAX_ROUTINE_STEPS deterministically win.
    if (steps.length >= MAX_ROUTINE_STEPS) break;
    const m = STEP_RE.exec(line);
    if (!m) continue;
    const kind = TAG_TO_KIND[m[1]];
    if (!kind) continue;
    const rawAmount = (m[2] ?? "").trim().replace(",", ".");
    const amount = rawAmount.length > 0 ? Number(rawAmount) : undefined;
    const window = (m[3] ?? "").trim() || undefined;
    steps.push({
      id: `step-${steps.length + 1}`,
      kind,
      label: m[4],
      amount: amount !== undefined && Number.isFinite(amount) ? amount : undefined,
      window,
    });
  }
  if (steps.length === 0) return null;
  const nameMatch = NAME_RE.exec(text);
  return {
    name: nameMatch ? nameMatch[1] : "Morgenroutine",
    steps,
  };
}

/** Render an existing routine back into the machine format for follow-up prompts. */
export function routineToText(routine: { name: string; steps: FuelRoutineStep[] }): string {
  const KIND_TO_TAG: Record<FuelRoutineStepKind, string> = {
    weigh: "WIEGEN",
    hydration: "WASSER",
    supplement: "SUPPLEMENT",
    meal: "MAHLZEIT",
    custom: "SONSTIGES",
  };
  const lines = routine.steps.map((s, i) => {
    const amount = s.amount !== undefined ? String(s.amount) : "";
    const window = s.window ?? "";
    return `${i + 1}. [${KIND_TO_TAG[s.kind]}|${amount}|${window}] ${s.label}`;
  });
  return `ROUTINE: ${routine.name}\n${lines.join("\n")}`;
}

/** Strict format instructions appended to every routine-generating prompt. */
const FORMAT_INSTRUCTIONS = `Antworte mit maximal zwei kurzen Sätzen Einleitung und dann EXAKT diesem Block (keine Abweichungen im Format):
ROUTINE: <Name der Routine>
1. [WIEGEN||<Zeitfenster>] <Schritt-Text>
2. [WASSER|<Liter mit Punkt>|<Zeitfenster>] <Schritt-Text>
3. [SUPPLEMENT||<Zeitfenster>] <Schritt-Text>
4. [MAHLZEIT|<Gramm Protein>|<Zeitfenster>] <Schritt-Text>
Erlaubte Tags: WIEGEN, WASSER, SUPPLEMENT, MAHLZEIT, SONSTIGES. Jede Zeile beginnt mit einer Nummer. Maximal 6 Schritte. Kein Text nach dem Block.`;

/** Prompt for the initial "Routine erstellen" request. */
export function buildRoutinePrompt(ctx: FuelCoachSlotContext): string {
  return (
    `Erstelle mir eine zeitlich geordnete tägliche Fuel-Routine aus meinen aktiven Tracking-Zielen: ` +
    `morgens wiegen, Wasser trinken (Tagesziel ${ctx.hydrationGoalL.toFixed(1).replace(".", ",")} L), Supplements einnehmen und die erste Mahlzeit mit ausreichend Protein. ` +
    `Mein aktueller Stand: ${fuelStatusLine(ctx)}.\n\n${FORMAT_INSTRUCTIONS}`
  );
}

/** Follow-up prompt: user feedback + the current proposal → revised routine. */
export function buildAdjustPrompt(
  current: { name: string; steps: FuelRoutineStep[] },
  feedback: string,
): string {
  return (
    `Hier ist meine aktuelle Routine:\n${routineToText(current)}\n\n` +
    `Bitte passe sie an: ${feedback}\n\n${FORMAT_INSTRUCTIONS}`
  );
}

/**
 * Rule-based fallback routine — used when the LLM is unavailable (no consent /
 * offline / error). Deterministic from the Fuel context.
 */
export function buildFallbackRoutine(ctx: FuelCoachSlotContext): ParsedRoutine {
  const steps: FuelRoutineStep[] = [
    {
      id: "step-1",
      kind: "weigh",
      label: "Nach dem Aufstehen wiegen",
      window: "nach dem Aufstehen",
    },
    {
      id: "step-2",
      kind: "hydration",
      label: "0,5 L Wasser trinken",
      amount: 0.5,
      window: "nach dem Aufstehen",
    },
    {
      id: "step-3",
      kind: "supplement",
      label: "Supplements einnehmen",
      window: "zum Frühstück",
    },
    {
      id: "step-4",
      kind: "meal",
      label: `Frühstück mit ${Math.min(40, Math.max(20, Math.round(ctx.proteinTarget / 4)))} g Protein`,
      amount: Math.min(40, Math.max(20, Math.round(ctx.proteinTarget / 4))),
      window: "morgens",
    },
  ];
  return { name: "Morgenroutine", steps };
}

/** Apply a fresh set of parsed steps to (or create) the single Fuel routine. */
export function makeRoutine(
  parsed: ParsedRoutine,
  existing: FuelRoutine | null,
  now: number,
): FuelRoutine {
  return {
    id: existing?.id ?? `fuel-routine-1`,
    name: parsed.name,
    steps: parsed.steps,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

// ── Completion (idempotency contract) ────────────────────────────────────────

/** One step result from the quick-run popup. */
export interface FuelRoutineStepResult {
  stepId: string;
  status: FuelRoutineStepStatus;
  value?: number;
}

/** Logger effects injected by the context — pure logic never imports RN. */
export interface FuelRoutineLoggers {
  logWeight: (kg: number) => void;
  addFuelIntake: (intake: Omit<FuelIntake, "id" | "at" | "date">) => void;
  addFoodLog: (log: Omit<FoodLog, "id" | "at" | "date">) => void;
}

/**
 * Pure completion step: merges step results into per-day progress and fires
 * each step's logger effect AT MOST ONCE per day (loggedStepIds guard).
 * Progress from a previous day is discarded — a new day starts fresh.
 * Skipped steps log nothing; a step is only marked as logged when its logger
 * effect actually fired (e.g. a weigh step without a valid value stays
 * eligible for later in the day).
 */
export function applyRoutineCompletion(
  routine: FuelRoutine,
  prevProgress: FuelRoutineProgress | null,
  date: string,
  results: FuelRoutineStepResult[],
  loggers: FuelRoutineLoggers,
): FuelRoutineProgress {
  // Progress from a previous day is stale — start fresh for today.
  const prev =
    prevProgress && prevProgress.date === date
      ? prevProgress
      : { date, steps: {}, values: {}, loggedStepIds: [] as string[] };
  const steps: Record<string, FuelRoutineStepStatus> = { ...prev.steps };
  const values: Record<string, number> = { ...prev.values };
  const logged = new Set(prev.loggedStepIds);
  for (const r of results) {
    steps[r.stepId] = r.status;
    if (r.value !== undefined) values[r.stepId] = r.value;
    // Idempotency: each step logs at most once per day; skips log nothing.
    if (r.status !== "done" || logged.has(r.stepId)) continue;
    const step = routine.steps.find((s) => s.id === r.stepId);
    if (!step) continue;
    // Only mark a step as logged when its logger effect actually fired —
    // otherwise (e.g. a weigh step checked without a valid value) the step
    // would be locked out of logging for the rest of the day.
    let didLog = false;
    switch (step.kind) {
      case "weigh": {
        // logWeight replaces the same-date entry — inherently idempotent.
        if (r.value !== undefined && r.value > 0) {
          loggers.logWeight(r.value);
          didLog = true;
        }
        break;
      }
      case "hydration": {
        const liters = r.value ?? step.amount ?? 0.5;
        if (liters > 0) {
          loggers.addFuelIntake({ kind: "hydration", label: step.label, amount: liters });
          didLog = true;
        }
        break;
      }
      case "supplement": {
        // One routine step = the full stack taken → adherence 1.
        loggers.addFuelIntake({ kind: "supplement", label: step.label, amount: 1 });
        didLog = true;
        break;
      }
      case "meal": {
        const protein = Math.max(1, Math.round(r.value ?? step.amount ?? 25));
        const carbs = protein;
        const fat = Math.round(protein * 0.4);
        loggers.addFoodLog({
          name: step.label,
          mealType: "Frühstück",
          servings: 1,
          protein,
          carbs,
          fat,
          fiber: 5,
          calories: protein * 4 + carbs * 4 + fat * 9,
        });
        didLog = true;
        break;
      }
      case "custom":
        // No logger effect — mark as handled so the guard set stays stable.
        didLog = true;
        break;
    }
    if (didLog) logged.add(r.stepId);
  }
  return {
    date,
    steps,
    values,
    loggedStepIds: Array.from(logged),
  };
}

// ── Slot chips ───────────────────────────────────────────────────────────────

export interface FuelSlotChip {
  id: string;
  label: string;
  icon: string; // Feather icon name
  buildPrompt: (ctx: FuelCoachSlotContext) => string;
  /** True for the chip that starts the routine flow. */
  routine?: boolean;
}

export const FUEL_SLOT_CHIPS: FuelSlotChip[] = [
  {
    id: "routine",
    label: "Routine erstellen",
    icon: "layers",
    routine: true,
    buildPrompt: buildRoutinePrompt,
  },
  {
    id: "hydration",
    label: "Hydration optimieren",
    icon: "droplet",
    buildPrompt: (ctx) =>
      `Wie optimiere ich heute meine Flüssigkeitszufuhr? Mein Stand: ${fuelStatusLine(ctx)}. Gib mir 2–3 konkrete, kurze Schritte.`,
  },
  {
    id: "supplements",
    label: "Supplement-Timing",
    icon: "clock",
    buildPrompt: (ctx) =>
      `Wann nehme ich meine Supplements heute am besten ein? Mein Stand: ${fuelStatusLine(ctx)}. Antworte kurz und konkret.`,
  },
  {
    id: "meals",
    label: "Mahlzeiten planen",
    icon: "grid",
    buildPrompt: (ctx) =>
      `Plane meine restlichen Mahlzeiten für heute. Mein Stand: ${fuelStatusLine(ctx)}. Antworte mit einem kurzen, konkreten Vorschlag pro Mahlzeit.`,
  },
  {
    id: "protein",
    label: "Protein-Ziel heute",
    icon: "target",
    buildPrompt: (ctx) =>
      `Wie erreiche ich heute noch mein Protein-Ziel? Mein Stand: ${fuelStatusLine(ctx)}. Nenne 2–3 konkrete Optionen mit Gramm-Angaben.`,
  },
];
