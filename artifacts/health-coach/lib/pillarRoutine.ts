// FoodLoop Pillar-Routinen — pure helpers for the per-pillar KI-Coach slots.
//
// The Coach (LLM or deterministic fallback) proposes a time-ordered daily
// routine per pillar (max. ONE routine per pillar). The routine is parsed
// DETERMINISTICALLY from a strict machine-readable line format, so every step
// maps to exactly one logger effect in FoodLoopContext (logWeight /
// addFuelIntake / addFoodLog / completeProtocol). No score math here — the
// score reacts through the existing loggers on its own.

import {
  ActionMetricEffect,
  DayMetrics,
  FoodLog,
  FuelIntake,
  PillarKey,
  PillarProtocolCompletion,
  PillarRoutine,
  RoutineProgress,
  RoutineStep,
  RoutineStepKind,
  RoutineStepStatus,
  WeightLog,
} from "./types";
import { MacroTargets } from "./fuelPlanner";
import { prevDateISO } from "./loopEngine";

// ── Slot context ─────────────────────────────────────────────────────────────

/** Compact per-pillar status snapshot used to contextualize chip prompts. */
export interface RoutineSlotContext {
  pillar: PillarKey;
  /** Rounded pillar score 0–100. */
  pillarScore: number;
  /** One German status line embedded in every slot prompt. */
  statusLine: string;
  // Fuel extras (drive the rule-based fallback + prompts).
  proteinTarget: number; // g
  remainingProtein: number; // g
  hydrationGoalL: number;
}

function fmt1(v: number): string {
  return v.toFixed(1).replace(".", ",");
}

export function buildSlotContext(
  pillar: PillarKey,
  day: DayMetrics,
  pillarScore: number,
  targets?: MacroTargets,
): RoutineSlotContext {
  const score = Math.round(pillarScore);
  const proteinTarget = Math.round(targets?.proteinTarget ?? day.proteinTarget);
  const remainingProtein = Math.max(0, Math.round(targets?.remainingProtein ?? 0));
  const hydrationGoalL = 2.5;

  let statusLine: string;
  switch (pillar) {
    case "fuel":
      statusLine =
        `Fuel-Score ${score}/100 · ` +
        `Protein: noch ${remainingProtein} g bis ${proteinTarget} g · ` +
        `Wasser: ${fmt1(day.hydration)} von ${fmt1(hydrationGoalL)} L · ` +
        `Supplement-Adherence ${Math.round(day.supplementAdherence * 100)} % · ` +
        `Mahlzeiten-Timing ${Math.round(day.mealTimingScore)}/100`;
      break;
    case "recover":
      statusLine =
        `Recover-Score ${score}/100 · ` +
        `Schlaf ${fmt1(day.sleepDuration / 60)} h · ` +
        `HRV ${Math.round(day.hrv)} ms · ` +
        `Subjektive Erholung ${day.subjectiveRecovery}/5`;
      break;
    case "move":
      statusLine =
        `Move-Score ${score}/100 · ` +
        `${Math.round(day.steps).toLocaleString("de-DE")} Schritte · ` +
        `Trainingslast ${Math.round(day.trainingLoad)} · ` +
        `Mobility ${Math.round(day.mobilityMinutes)} min`;
      break;
    case "mind":
      statusLine =
        `Mind-Score ${score}/100 · ` +
        `Stress ${day.stress}/5 · ` +
        `Fokus ${day.focus}/5 · ` +
        `Atemübung heute: ${day.breathworkDone ? "ja" : "noch offen"}`;
      break;
  }

  return { pillar, pillarScore: score, statusLine, proteinTarget, remainingProtein, hydrationGoalL };
}

// ── Routine line format ──────────────────────────────────────────────────────
//
// The LLM is instructed to answer routine requests with EXACTLY this block:
//
//   ROUTINE: Morgenroutine
//   1. [WIEGEN||nach dem Aufstehen] Auf die Waage stellen
//   2. [WASSER|0.5|nach dem Aufstehen] 0,5 L Wasser trinken
//   3. [ATMUNG|5|abends] 5 Minuten Box-Breathing
//
// Tag → kind mapping; the middle segment is the numeric amount (dot decimal),
// the third an optional time window. Free text before/after the block is
// tolerated and shown as coach commentary.

const TAG_TO_KIND: Record<string, RoutineStepKind> = {
  WIEGEN: "weigh",
  WASSER: "hydration",
  SUPPLEMENT: "supplement",
  MAHLZEIT: "meal",
  ATMUNG: "breathwork",
  MOBILITY: "mobility",
  SPAZIERGANG: "walk",
  ABSCHALTEN: "winddown",
  SONSTIGES: "custom",
};

const KIND_TO_TAG: Record<RoutineStepKind, string> = {
  weigh: "WIEGEN",
  hydration: "WASSER",
  supplement: "SUPPLEMENT",
  meal: "MAHLZEIT",
  breathwork: "ATMUNG",
  mobility: "MOBILITY",
  walk: "SPAZIERGANG",
  winddown: "ABSCHALTEN",
  custom: "SONSTIGES",
};

const TAG_ALTERNATION = Object.keys(TAG_TO_KIND).join("|");

const STEP_RE = new RegExp(
  `^\\s*\\d+[.)]\\s*\\[(${TAG_ALTERNATION})(?:\\|([^|\\]]*))?(?:\\|([^\\]]*))?\\]\\s*(.+?)\\s*$`,
);

const NAME_RE = /^\s*ROUTINE:\s*(.+?)\s*$/m;

export interface ParsedRoutine {
  name: string;
  steps: RoutineStep[];
}

/** Hard cap on routine length — mirrors the "Maximal 6 Schritte" prompt rule. */
export const MAX_ROUTINE_STEPS = 6;

/**
 * Deterministically parse a coach answer into structured routine steps.
 * Returns null when no valid step lines are found (caller keeps the text as a
 * plain answer or falls back to the rule-based routine).
 */
export function parseRoutineFromText(text: string, pillar: PillarKey = "fuel"): ParsedRoutine | null {
  const lines = text.split(/\r?\n/);
  const steps: RoutineStep[] = [];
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
    name: nameMatch ? nameMatch[1] : ROUTINE_CONFIG[pillar].defaultName,
    steps,
  };
}

/** Render an existing routine back into the machine format for follow-up prompts. */
export function routineToText(routine: { name: string; steps: RoutineStep[] }): string {
  const lines = routine.steps.map((s, i) => {
    const amount = s.amount !== undefined ? String(s.amount) : "";
    const window = s.window ?? "";
    return `${i + 1}. [${KIND_TO_TAG[s.kind]}|${amount}|${window}] ${s.label}`;
  });
  return `ROUTINE: ${routine.name}\n${lines.join("\n")}`;
}

// ── Per-pillar configuration ─────────────────────────────────────────────────

export interface RoutineSlotChip {
  id: string;
  label: string;
  icon: string; // Feather icon name
  buildPrompt: (ctx: RoutineSlotContext) => string;
  /** True for the chip that starts the routine flow. */
  routine?: boolean;
}

interface PillarRoutineConfig {
  /** Default routine name when the LLM omits the ROUTINE: header. */
  defaultName: string;
  /** Coach-slot card title. */
  slotTitle: string;
  /** Tags the LLM may use for this pillar (mentioned in the prompt). */
  allowedTags: string[];
  /** Format block example lines shown to the LLM. */
  exampleLines: string[];
  /** Body of the initial "Routine erstellen" request (before status + format). */
  requestText: string;
  chips: RoutineSlotChip[];
  buildFallbackRoutine: (ctx: RoutineSlotContext) => ParsedRoutine;
}

function formatInstructions(cfg: PillarRoutineConfig): string {
  return (
    `Antworte mit maximal zwei kurzen Sätzen Einleitung und dann EXAKT diesem Block (keine Abweichungen im Format):\n` +
    `ROUTINE: <Name der Routine>\n` +
    cfg.exampleLines.join("\n") +
    `\nErlaubte Tags: ${cfg.allowedTags.join(", ")}. Jede Zeile beginnt mit einer Nummer. Maximal 6 Schritte. Kein Text nach dem Block.`
  );
}

/** Prompt for the initial "Routine erstellen" request. */
export function buildRoutinePrompt(ctx: RoutineSlotContext): string {
  const cfg = ROUTINE_CONFIG[ctx.pillar];
  return `${cfg.requestText} Mein aktueller Stand: ${ctx.statusLine}.\n\n${formatInstructions(cfg)}`;
}

/** Follow-up prompt: user feedback + the current proposal → revised routine. */
export function buildAdjustPrompt(
  pillar: PillarKey,
  current: { name: string; steps: RoutineStep[] },
  feedback: string,
): string {
  const cfg = ROUTINE_CONFIG[pillar];
  return (
    `Hier ist meine aktuelle Routine:\n${routineToText(current)}\n\n` +
    `Bitte passe sie an: ${feedback}\n\n${formatInstructions(cfg)}`
  );
}

/**
 * Rule-based fallback routine — used when the LLM is unavailable (no consent /
 * offline / error). Deterministic from the slot context.
 */
export function buildFallbackRoutine(ctx: RoutineSlotContext): ParsedRoutine {
  return ROUTINE_CONFIG[ctx.pillar].buildFallbackRoutine(ctx);
}

/** Apply a fresh set of parsed steps to (or create) the single per-pillar routine. */
export function makeRoutine(
  pillar: PillarKey,
  parsed: ParsedRoutine,
  existing: PillarRoutine | null | undefined,
  now: number,
): PillarRoutine {
  return {
    id: existing?.id ?? `${pillar}-routine-1`,
    pillar,
    name: parsed.name,
    steps: parsed.steps,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

export const ROUTINE_CONFIG: Record<PillarKey, PillarRoutineConfig> = {
  fuel: {
    defaultName: "Morgenroutine",
    slotTitle: "Frag den Coach zu deinem Fuel",
    allowedTags: ["WIEGEN", "WASSER", "SUPPLEMENT", "MAHLZEIT", "SONSTIGES"],
    exampleLines: [
      "1. [WIEGEN||<Zeitfenster>] <Schritt-Text>",
      "2. [WASSER|<Liter mit Punkt>|<Zeitfenster>] <Schritt-Text>",
      "3. [SUPPLEMENT||<Zeitfenster>] <Schritt-Text>",
      "4. [MAHLZEIT|<Gramm Protein>|<Zeitfenster>] <Schritt-Text>",
    ],
    requestText:
      "Erstelle mir eine zeitlich geordnete tägliche Fuel-Routine aus meinen aktiven Tracking-Zielen: " +
      "morgens wiegen, Wasser trinken (Tagesziel 2,5 L), Supplements einnehmen und die erste Mahlzeit mit ausreichend Protein.",
    chips: [
      { id: "routine", label: "Routine erstellen", icon: "layers", routine: true, buildPrompt: buildRoutinePrompt },
      {
        id: "hydration",
        label: "Hydration optimieren",
        icon: "droplet",
        buildPrompt: (ctx) =>
          `Wie optimiere ich heute meine Flüssigkeitszufuhr? Mein Stand: ${ctx.statusLine}. Gib mir 2–3 konkrete, kurze Schritte.`,
      },
      {
        id: "supplements",
        label: "Supplement-Timing",
        icon: "clock",
        buildPrompt: (ctx) =>
          `Wann nehme ich meine Supplements heute am besten ein? Mein Stand: ${ctx.statusLine}. Antworte kurz und konkret.`,
      },
      {
        id: "meals",
        label: "Mahlzeiten planen",
        icon: "grid",
        buildPrompt: (ctx) =>
          `Plane meine restlichen Mahlzeiten für heute. Mein Stand: ${ctx.statusLine}. Antworte mit einem kurzen, konkreten Vorschlag pro Mahlzeit.`,
      },
      {
        id: "protein",
        label: "Protein-Ziel heute",
        icon: "target",
        buildPrompt: (ctx) =>
          `Wie erreiche ich heute noch mein Protein-Ziel? Mein Stand: ${ctx.statusLine}. Nenne 2–3 konkrete Optionen mit Gramm-Angaben.`,
      },
    ],
    buildFallbackRoutine: (ctx) => {
      const protein = Math.min(40, Math.max(20, Math.round(ctx.proteinTarget / 4)));
      return {
        name: "Morgenroutine",
        steps: [
          { id: "step-1", kind: "weigh", label: "Nach dem Aufstehen wiegen", window: "nach dem Aufstehen" },
          { id: "step-2", kind: "hydration", label: "0,5 L Wasser trinken", amount: 0.5, window: "nach dem Aufstehen" },
          { id: "step-3", kind: "supplement", label: "Supplements einnehmen", window: "zum Frühstück" },
          { id: "step-4", kind: "meal", label: `Frühstück mit ${protein} g Protein`, amount: protein, window: "morgens" },
        ],
      };
    },
  },

  recover: {
    defaultName: "Abendroutine",
    slotTitle: "Frag den Coach zu deinem Recover",
    allowedTags: ["ABSCHALTEN", "SPAZIERGANG", "ATMUNG", "SONSTIGES"],
    exampleLines: [
      "1. [SPAZIERGANG|<Minuten>|<Zeitfenster>] <Schritt-Text>",
      "2. [ABSCHALTEN||<Zeitfenster>] <Schritt-Text>",
      "3. [ATMUNG|<Minuten>|<Zeitfenster>] <Schritt-Text>",
    ],
    requestText:
      "Erstelle mir eine zeitlich geordnete Abendroutine für besseren Schlaf und Erholung: " +
      "abends abschalten (Bildschirme aus, Licht dimmen), optional ein kurzer Abendspaziergang und eine beruhigende Atemübung vor dem Schlafen.",
    chips: [
      { id: "routine", label: "Abendroutine erstellen", icon: "layers", routine: true, buildPrompt: buildRoutinePrompt },
      {
        id: "sleep",
        label: "Schlaf verbessern",
        icon: "moon",
        buildPrompt: (ctx) =>
          `Wie verbessere ich heute Nacht meinen Schlaf? Mein Stand: ${ctx.statusLine}. Gib mir 2–3 konkrete, kurze Schritte.`,
      },
      {
        id: "hrv",
        label: "HRV verstehen",
        icon: "activity",
        buildPrompt: (ctx) =>
          `Was sagt meine aktuelle HRV aus und wie kann ich sie unterstützen? Mein Stand: ${ctx.statusLine}. Antworte kurz und konkret.`,
      },
      {
        id: "evening",
        label: "Abend optimieren",
        icon: "sunset",
        buildPrompt: (ctx) =>
          `Wie gestalte ich meinen heutigen Abend optimal für die Erholung? Mein Stand: ${ctx.statusLine}. Nenne 2–3 konkrete Schritte mit Uhrzeiten.`,
      },
    ],
    buildFallbackRoutine: () => ({
      name: "Abendroutine",
      steps: [
        { id: "step-1", kind: "walk", label: "10 Minuten Abendspaziergang", amount: 10, window: "nach dem Abendessen" },
        { id: "step-2", kind: "winddown", label: "Bildschirme aus, Licht dimmen", window: "60 min vor dem Schlafen" },
        { id: "step-3", kind: "breathwork", label: "5 Minuten ruhige Atmung (4-7-8)", amount: 5, window: "im Bett" },
      ],
    }),
  },

  move: {
    defaultName: "Beweglichkeits-Routine",
    slotTitle: "Frag den Coach zu deinem Move",
    allowedTags: ["MOBILITY", "SPAZIERGANG", "SONSTIGES"],
    exampleLines: [
      "1. [MOBILITY|<Minuten>|<Zeitfenster>] <Schritt-Text>",
      "2. [SPAZIERGANG|<Minuten>|<Zeitfenster>] <Schritt-Text>",
    ],
    requestText:
      "Erstelle mir eine zeitlich geordnete tägliche Beweglichkeits-Routine: " +
      "kurze Mobility-Einheiten über den Tag verteilt und mindestens ein Spaziergang für die Schrittbilanz.",
    chips: [
      { id: "routine", label: "Routine erstellen", icon: "layers", routine: true, buildPrompt: buildRoutinePrompt },
      {
        id: "training",
        label: "Training heute planen",
        icon: "trending-up",
        buildPrompt: (ctx) =>
          `Wie plane ich heute mein Training und meine Belastung sinnvoll? Mein Stand: ${ctx.statusLine}. Antworte kurz und konkret.`,
      },
      {
        id: "steps",
        label: "Mehr Schritte",
        icon: "map",
        buildPrompt: (ctx) =>
          `Wie komme ich heute noch auf mehr Schritte? Mein Stand: ${ctx.statusLine}. Nenne 2–3 konkrete, alltagstaugliche Optionen.`,
      },
      {
        id: "mobility",
        label: "Mobility-Tipps",
        icon: "wind",
        buildPrompt: (ctx) =>
          `Welche kurzen Mobility-Übungen passen heute zu mir? Mein Stand: ${ctx.statusLine}. Nenne 2–3 Übungen mit Minutenangabe.`,
      },
    ],
    buildFallbackRoutine: () => ({
      name: "Beweglichkeits-Routine",
      steps: [
        { id: "step-1", kind: "mobility", label: "5 Minuten Mobility nach dem Aufstehen", amount: 5, window: "morgens" },
        { id: "step-2", kind: "walk", label: "15 Minuten Spaziergang", amount: 15, window: "mittags" },
        { id: "step-3", kind: "mobility", label: "5 Minuten Hüfte & Schultern lockern", amount: 5, window: "abends" },
      ],
    }),
  },

  mind: {
    defaultName: "Achtsamkeits-Routine",
    slotTitle: "Frag den Coach zu deinem Mind",
    allowedTags: ["ATMUNG", "SONSTIGES"],
    exampleLines: [
      "1. [ATMUNG|<Minuten>|<Zeitfenster>] <Schritt-Text>",
      "2. [SONSTIGES||<Zeitfenster>] <Schritt-Text>",
    ],
    requestText:
      "Erstelle mir eine zeitlich geordnete tägliche Achtsamkeits-Routine: " +
      "eine kurze Atemübung als festen Anker plus 1–2 kleine Achtsamkeits-Momente (z. B. Journaling oder bewusste Pause).",
    chips: [
      { id: "routine", label: "Routine erstellen", icon: "layers", routine: true, buildPrompt: buildRoutinePrompt },
      {
        id: "stress",
        label: "Stress senken",
        icon: "wind",
        buildPrompt: (ctx) =>
          `Wie senke ich heute akut meinen Stress? Mein Stand: ${ctx.statusLine}. Gib mir 2–3 konkrete, kurze Schritte.`,
      },
      {
        id: "focus",
        label: "Fokus verbessern",
        icon: "target",
        buildPrompt: (ctx) =>
          `Wie verbessere ich heute meinen Fokus? Mein Stand: ${ctx.statusLine}. Antworte kurz und konkret.`,
      },
      {
        id: "breath",
        label: "Atemübung wählen",
        icon: "zap",
        buildPrompt: (ctx) =>
          `Welche Atemübung passt jetzt gerade zu mir? Mein Stand: ${ctx.statusLine}. Empfiehl EINE Übung mit kurzer Anleitung.`,
      },
    ],
    buildFallbackRoutine: () => ({
      name: "Achtsamkeits-Routine",
      steps: [
        { id: "step-1", kind: "breathwork", label: "5 Minuten Box-Breathing", amount: 5, window: "morgens" },
        { id: "step-2", kind: "custom", label: "3 Zeilen Journaling: Wofür bin ich dankbar?", window: "mittags" },
        { id: "step-3", kind: "custom", label: "2 Minuten bewusste Pause ohne Handy", window: "nachmittags" },
      ],
    }),
  },
};

/** Chips for a pillar's coach slot. */
export function slotChips(pillar: PillarKey): RoutineSlotChip[] {
  return ROUTINE_CONFIG[pillar].chips;
}

// ── Reminder time derivation (pure, tested) ─────────────────────────────────
//
// A routine reminder should fire at the START of the routine's earliest time
// window (e.g. an evening Recover routine reminds in the evening, not at
// breakfast). Window strings are free-form German ("nach dem Aufstehen",
// "abends", …) so we map them to coarse slots by keyword.

export type RoutineReminderSlot = "morning" | "noon" | "afternoon" | "evening" | "night";

const SLOT_ORDER: RoutineReminderSlot[] = ["morning", "noon", "afternoon", "evening", "night"];

/** Fixed default times per slot (morning derives from the profile reminder). */
const SLOT_TIMES: Record<Exclude<RoutineReminderSlot, "morning">, string> = {
  noon: "12:30",
  afternoon: "15:30",
  evening: "19:00",
  night: "21:00",
};

/**
 * Default reminder time for morning-slot routines: 15 minutes after the
 * profile's morning reminder, so both notifications don't stack at the exact
 * same moment. Returns "HH:MM" (24-hour, zero-padded).
 */
export function defaultRoutineReminderTime(reminderTime: string): string {
  const [hourStr, minuteStr] = reminderTime.split(":");
  const baseHour = parseInt(hourStr ?? "8", 10);
  const baseMinute = parseInt(minuteStr ?? "0", 10);
  const total = (baseHour * 60 + baseMinute + 15) % (24 * 60);
  const hour = Math.floor(total / 60);
  const minute = total % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/**
 * Map a free-form German step window to a coarse reminder slot.
 * Order matters: "nachmittags" must win over the contained "mittag", and
 * sleep/bed cues win over the contained "abend" ("vor dem Schlafen").
 */
export function windowToReminderSlot(window?: string): RoutineReminderSlot | null {
  if (!window) return null;
  const w = window.toLowerCase();
  if (/schlaf|bett|nachts?\b/.test(w)) return "night";
  if (/nachmittag/.test(w)) return "afternoon";
  if (/abend/.test(w)) return "evening";
  if (/mittag/.test(w)) return "noon";
  if (/aufstehen|aufwachen|morgen|frühstück|früh\b/.test(w)) return "morning";
  return null;
}

/**
 * Derive the default reminder time ("HH:MM") for a routine from its step
 * windows: the EARLIEST slot among all steps wins (the reminder marks the
 * start of the routine). Steps without a recognizable window are ignored;
 * a routine with no recognizable windows falls back to the morning slot.
 */
export function defaultReminderTimeForRoutine(
  routine: { steps: Array<Pick<RoutineStep, "window">> },
  morningReminderTime: string,
): string {
  let earliest: RoutineReminderSlot | null = null;
  for (const step of routine.steps) {
    const slot = windowToReminderSlot(step.window);
    if (!slot) continue;
    if (earliest === null || SLOT_ORDER.indexOf(slot) < SLOT_ORDER.indexOf(earliest)) {
      earliest = slot;
    }
  }
  const slot = earliest ?? "morning";
  if (slot === "morning") return defaultRoutineReminderTime(morningReminderTime);
  return SLOT_TIMES[slot];
}

// ── Completion (pure, tested) ────────────────────────────────────────────────

/** One quick-run decision for a single routine step. */
export interface RoutineStepResult {
  stepId: string;
  status: RoutineStepStatus;
  value?: number;
}

/**
 * The context logger effects a routine completion may fire. Injected so the
 * completion logic stays pure and testable outside React Native.
 */
export interface RoutineLoggers {
  logWeight: (kg: number) => void;
  addFuelIntake: (i: { kind: "hydration" | "supplement"; label: string; amount: number }) => void;
  addFoodLog: (f: {
    name: string;
    mealType: "Frühstück";
    servings: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
    calories: number;
  }) => void;
  completeProtocol: (p: {
    protocolId: string;
    pillar: PillarKey;
    title: string;
    effect: ActionMetricEffect;
  }) => void;
}

/**
 * Apply quick-run results for ONE day to a pillar routine's progress.
 *
 * Contract (per-day loggedStepIds idempotency guard):
 *  - Progress from a previous day is discarded — today starts fresh.
 *  - Each done step fires its logger effect at most once per day.
 *  - A step only enters the guard set when its effect actually FIRED — e.g. a
 *    weigh step checked without a valid value stays eligible for later.
 *  - Skipped steps count as handled but log nothing (and stay eligible).
 *  - Unknown step ids are recorded but never fire effects.
 *  - Every effect routes through an existing context logger and only moves the
 *    metric it honestly influences (wind-down is deliberately effect-free).
 */
export function applyRoutineCompletion(
  routine: PillarRoutine,
  prevProgress: RoutineProgress | null | undefined,
  date: string,
  results: RoutineStepResult[],
  loggers: RoutineLoggers,
): RoutineProgress {
  const prev =
    prevProgress && prevProgress.date === date
      ? prevProgress
      : { date, steps: {}, values: {}, loggedStepIds: [] as string[] };
  const steps: Record<string, RoutineStepStatus> = { ...prev.steps };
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
      case "breathwork": {
        // Honest mapping: breathwork only sets the Mind breathwork input.
        loggers.completeProtocol({
          protocolId: "routine-breathwork",
          pillar: "mind",
          title: step.label,
          effect: { breathworkDone: true },
        });
        didLog = true;
        break;
      }
      case "mobility": {
        const minutes = Math.max(1, Math.round(r.value ?? step.amount ?? 5));
        loggers.completeProtocol({
          protocolId: "routine-mobility",
          pillar: "move",
          title: step.label,
          effect: { mobilityMinutes: minutes },
        });
        didLog = true;
        break;
      }
      case "walk": {
        const minutes = Math.max(1, Math.round(r.value ?? step.amount ?? 10));
        loggers.completeProtocol({
          protocolId: "routine-walk",
          pillar: "move",
          title: step.label,
          effect: { steps: minutes * 100, activeMinutes: minutes },
        });
        didLog = true;
        break;
      }
      case "winddown": {
        // Wind-down is a behavior, not a metric — empty effect on purpose
        // (no back-door Recover bump); Recover reacts via real sleep data.
        loggers.completeProtocol({
          protocolId: "routine-winddown",
          pillar: "recover",
          title: step.label,
          effect: {},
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

  return { date, steps, values, loggedStepIds: Array.from(logged) };
}

// ── Undo after delete ────────────────────────────────────────────────────────

/**
 * Re-insert a previously deleted pillar routine (Undo after delete).
 *
 * Mirrors restoreStandardMeal / restoreUserSupplement in standardMealUtils —
 * same contracts, adapted to the per-pillar maps:
 *   - The returned maps are new references; the originals are not mutated.
 *   - The routine is restored EXACTLY as it was (same `id`, `createdAt`,
 *     `updatedAt`, same steps object) so nothing downstream changes.
 *   - Today's step progress (`savedProgress`, captured at deletion time) is
 *     restored alongside it, so checkmarks and the per-day loggedStepIds
 *     idempotency guard survive the round-trip — no step can double-log after
 *     an Undo.
 *   - Idempotent: if the pillar already holds a routine (double-tap on
 *     "Rückgängig", or the user already created a new routine in the
 *     meantime), BOTH maps are returned with unchanged content — a stale Undo
 *     never overwrites newer state.
 */
export function restorePillarRoutine(
  routines: Partial<Record<PillarKey, PillarRoutine>>,
  progress: Partial<Record<PillarKey, RoutineProgress>>,
  routine: PillarRoutine,
  savedProgress: RoutineProgress | null,
): {
  routines: Partial<Record<PillarKey, PillarRoutine>>;
  progress: Partial<Record<PillarKey, RoutineProgress>>;
} {
  if (routines[routine.pillar]) {
    return { routines: { ...routines }, progress: { ...progress } };
  }
  const nextRoutines = { ...routines, [routine.pillar]: routine };
  const nextProgress = { ...progress };
  if (savedProgress) {
    nextProgress[routine.pillar] = savedProgress;
  } else {
    delete nextProgress[routine.pillar];
  }
  return { routines: nextRoutines, progress: nextProgress };
}

// ── Routine streak (derived, never persisted) ────────────────────────────────

/**
 * The day-stamped context records a routine streak derivation reads. All are
 * existing persisted stores — the streak itself is NEVER persisted.
 */
export interface RoutineStreakRecords {
  fuelIntakes: Pick<FuelIntake, "date" | "kind" | "label">[];
  weightLogs: Pick<WeightLog, "date">[];
  foodLogs: Pick<FoodLog, "date" | "name">[];
  protocolCompletions: Pick<PillarProtocolCompletion, "date" | "protocolId">[];
}

/** Same 6-char lowercase prefix match as computeLoopStreak (lib/loopEngine.ts). */
function labelPrefixMatches(stepLabel: string, recordLabel: string): boolean {
  const prefix = stepLabel.toLowerCase().slice(0, 6);
  return recordLabel.toLowerCase().slice(0, 6) === prefix;
}

/** Step kinds whose logger effect leaves a day-stamped trace we can re-derive. */
const TRACEABLE_KINDS: RoutineStepKind[] = [
  "weigh",
  "hydration",
  "supplement",
  "meal",
  "breathwork",
  "mobility",
  "walk",
  "winddown",
];

/**
 * YYYY-MM-DD of a Unix-ms timestamp (routine createdAt cutoff). Uses the same
 * UTC `toISOString` convention as demoData's day keys so the comparison with
 * `todayDate` never drifts at day boundaries.
 */
function createdDateISO(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Consecutive-day streak for a pillar routine. Purely DERIVED — nothing new
 * is persisted and the score is never touched.
 *
 * A day counts when ALL steps of the routine were decided (done or skipped):
 *  - The day held in `progress` is checked directly against its step map
 *    (this covers today and, before today's first run, the last active day —
 *    including days completed via skips, which leave no logger trace).
 *  - Older days are re-derived from the day-stamped logger records each done
 *    step wrote (prefix-match on labels, mirroring the Fuel-loop streak):
 *    weigh→weightLogs · hydration/supplement→fuelIntakes · meal→foodLogs ·
 *    breathwork/mobility/walk/winddown→protocolCompletions("routine-<kind>").
 *    A past day only counts when EVERY traceable step has evidence; days fully
 *    handled via skips therefore drop out of the historical tail (honest:
 *    skips log nothing).
 *  - Days before the routine was created never count, so pre-existing manual
 *    logs can't inflate the streak.
 *
 * Counting starts at `todayDate` when today is fully decided, otherwise at
 * yesterday — an unfinished today keeps the streak alive instead of zeroing
 * it, so the user sees what completing today's routine protects.
 */
export function computeRoutineStreak(
  routine: PillarRoutine,
  progress: RoutineProgress | null | undefined,
  todayDate: string,
  records: RoutineStreakRecords,
): number {
  if (routine.steps.length === 0) return 0;

  const allDecidedInProgress = (date: string): boolean =>
    progress !== null &&
    progress !== undefined &&
    progress.date === date &&
    routine.steps.every((s) => progress.steps[s.id] !== undefined);

  const traceableSteps = routine.steps.filter((s) => TRACEABLE_KINDS.includes(s.kind));

  const evidenceComplete = (date: string): boolean => {
    if (traceableSteps.length === 0) return false;
    return traceableSteps.every((step) => {
      switch (step.kind) {
        case "weigh":
          return records.weightLogs.some((w) => w.date === date);
        case "hydration":
          return records.fuelIntakes.some(
            (f) => f.date === date && f.kind === "hydration" && labelPrefixMatches(step.label, f.label),
          );
        case "supplement":
          return records.fuelIntakes.some(
            (f) => f.date === date && f.kind === "supplement" && labelPrefixMatches(step.label, f.label),
          );
        case "meal":
          return records.foodLogs.some(
            (f) => f.date === date && labelPrefixMatches(step.label, f.name),
          );
        case "breathwork":
        case "mobility":
        case "walk":
        case "winddown":
          return records.protocolCompletions.some(
            (p) => p.date === date && p.protocolId === `routine-${step.kind}`,
          );
        default:
          return false;
      }
    });
  };

  const createdDate = createdDateISO(routine.createdAt);
  const dayCounts = (date: string): boolean =>
    date >= createdDate && (allDecidedInProgress(date) || evidenceComplete(date));

  // Unfinished today keeps the streak alive: start counting at yesterday.
  let current = dayCounts(todayDate) ? todayDate : prevDateISO(todayDate);
  let streak = 0;
  while (dayCounts(current)) {
    streak++;
    current = prevDateISO(current);
  }
  return streak;
}
