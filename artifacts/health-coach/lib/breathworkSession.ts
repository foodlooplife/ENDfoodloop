import type { BreathPattern } from "./pillarEngines";
import type { ActionMetricEffect, PillarKey, PillarProtocolCompletion, Protocol } from "./types";

/**
 * Pure close/finish logic for the breathwork player (app/breathwork.tsx).
 * No react-native imports so it stays testable via node --test.
 */

export type BreathStage = "setup" | "running" | "done";
export type BreathCloseAction = "resume" | "cancel" | "finish";

/** The X button only asks for confirmation while a session is running. */
export function shouldConfirmClose(stage: BreathStage): boolean {
  return stage === "running";
}

export function closeDialogCopy(completedCycles: number): {
  title: string;
  message: string;
} {
  return {
    title: "Session beenden?",
    message: `Du hast ${completedCycles} ${completedCycles === 1 ? "Runde" : "Runden"} abgeschlossen.`,
  };
}

export interface BreathCloseButton {
  text: string;
  style?: "cancel" | "destructive";
  action: BreathCloseAction;
}

export const CLOSE_DIALOG_BUTTONS: readonly BreathCloseButton[] = [
  { text: "Fortsetzen", style: "cancel", action: "resume" },
  { text: "Abbrechen", style: "destructive", action: "cancel" },
  { text: "Abschließen", action: "finish" },
];

export interface BreathCloseIO {
  /** Un-pause the session (dialog dismissed via "Fortsetzen"). */
  resume: () => void;
  /** Leave the screen WITHOUT tracking anything ("Abbrechen"). */
  back: () => void;
  /** Move to the done stage keeping the partial cycle count ("Abschließen"). */
  finishEarly: () => void;
}

/**
 * Routes a close-dialog choice to exactly one side effect. "cancel" must
 * never touch tracking — only `back` — so an aborted session cannot land
 * in the Mind history.
 */
export function applyCloseAction(action: BreathCloseAction, io: BreathCloseIO): void {
  switch (action) {
    case "resume":
      io.resume();
      return;
    case "cancel":
      io.back();
      return;
    case "finish":
      io.finishEarly();
      return;
  }
}

export function minutesFromCycles(cycles: number, cycleSeconds: number): number {
  return Math.max(1, Math.round((cycles * cycleSeconds) / 60));
}

const PILLAR_LABELS: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

/**
 * Human-readable German sentence for what a `Protocol.effect` does, keyed by
 * the most specific effect field present. Falls back to a generic
 * pillar-based sentence for protocols with no metric effect (e.g. cues that
 * only teach a habit) or ones this map hasn't named explicitly yet. Pure and
 * order-stable — used by both ProtocolPlayer's completion screen and the
 * standalone breathwork "Geschafft" screen, so both flows describe the same
 * effect consistently.
 */
const EFFECT_PHRASES: Partial<Record<keyof ActionMetricEffect, string>> = {
  breathworkDone: "Stärkt deine Atem-Routine und deinen Mind-Score heute.",
  trainingLoad: "Erhöht deine Trainingslast und stärkt deinen Move-Score heute.",
  activeMinutes: "Zählt zu deinen aktiven Minuten und stärkt deinen Move-Score heute.",
  steps: "Bringt zusätzliche Schritte und stärkt deinen Move-Score heute.",
  mobilityMinutes: "Verbessert deine Beweglichkeit und stärkt deinen Move-Score heute.",
  protein: "Deckt deinen Proteinbedarf und stärkt deinen Fuel-Score heute.",
  fiber: "Deckt deinen Ballaststoffbedarf und stärkt deinen Fuel-Score heute.",
  hydration: "Verbessert deine Flüssigkeitsbilanz und stärkt deinen Fuel-Score heute.",
  supplementAdherence: "Verbessert deine Supplement-Treue und stärkt deinen Fuel-Score heute.",
  calories: "Zählt zu deiner Kalorienbilanz und stärkt deinen Fuel-Score heute.",
};

/** Fixed check order: most metric-specific effects win over generic ones. */
const EFFECT_PRIORITY: (keyof ActionMetricEffect)[] = [
  "breathworkDone",
  "trainingLoad",
  "mobilityMinutes",
  "activeMinutes",
  "steps",
  "protein",
  "fiber",
  "hydration",
  "supplementAdherence",
  "calories",
];

/**
 * Deterministic German effect sentence for a protocol, derived only from its
 * `pillar` + `effect` — never from free text. Reused by ProtocolPlayer's
 * completion screen and `doneSummary` below.
 */
function isActiveEffect(value: number | boolean | undefined): boolean {
  if (value === undefined) return false;
  if (typeof value === "boolean") return value;
  return value > 0;
}

export function protocolEffectText(protocol: Pick<Protocol, "pillar" | "effect">): string {
  const key = EFFECT_PRIORITY.find((k) => isActiveEffect(protocol.effect[k]));
  if (key) return EFFECT_PHRASES[key]!;
  return `Zählt zu deinem ${PILLAR_LABELS[protocol.pillar]}-Score heute.`;
}

/** Done-stage summary — reflects the actually completed (possibly partial) rounds. */
export function doneSummary(
  cycles: number,
  pattern: Pick<BreathPattern, "name" | "cycleSeconds">,
): string {
  const minutes = minutesFromCycles(cycles, pattern.cycleSeconds);
  const effect = protocolEffectText({ pillar: "mind", effect: { breathworkDone: true } });
  return `${cycles} ${cycles === 1 ? "Runde" : "Runden"} ${pattern.name} · ca. ${minutes} Min. ${effect}`;
}

/**
 * Claims the one allowed save per session. Returns true exactly once;
 * every further call (double-tap on "Speichern") returns false.
 */
export function claimSave(ref: { current: boolean }): boolean {
  if (ref.current) return false;
  ref.current = true;
  return true;
}

export type BreathworkCompletionPayload = Omit<
  PillarProtocolCompletion,
  "id" | "at" | "date"
>;

export type BreathFeeling = NonNullable<PillarProtocolCompletion["feeling"]>;

/**
 * Maps the "Wie fühlst du dich?" selection (2 = Ruhiger, 1 = Etwas ruhiger,
 * 0 = Gleich, -1 = Unruhiger) to the persisted feeling. "Etwas ruhiger" is
 * deliberately mapped to "ruhiger" — it is directionally calmer, and the
 * coarse persisted scale only distinguishes calmer / same / more restless.
 * Honest negative feedback ("Unruhiger") persists as "unruhiger" so the
 * coach gets the signal. No selection stays undefined (feedback is never
 * forced).
 */
export function feelingFromFeedback(
  feedback: number | null,
): BreathFeeling | undefined {
  if (feedback === null) return undefined;
  if (feedback >= 1) return "ruhiger";
  return feedback === 0 ? "gleich" : "unruhiger";
}

export function breathworkCompletionPayload(
  patternId: "box" | "478",
  pattern: Pick<BreathPattern, "name" | "subtitle">,
  feeling?: BreathFeeling,
): BreathworkCompletionPayload {
  return {
    protocolId: `breath-${patternId}`,
    pillar: "mind",
    title: `${pattern.name} · ${pattern.subtitle}`,
    effect: { breathworkDone: true },
    ...(feeling !== undefined ? { feeling } : {}),
  };
}
