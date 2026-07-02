import type { BreathPattern } from "./pillarEngines";
import type { PillarProtocolCompletion } from "./types";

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

/** Done-stage summary — reflects the actually completed (possibly partial) rounds. */
export function doneSummary(
  cycles: number,
  pattern: Pick<BreathPattern, "name" | "cycleSeconds">,
): string {
  const minutes = minutesFromCycles(cycles, pattern.cycleSeconds);
  return `${cycles} ${cycles === 1 ? "Runde" : "Runden"} ${pattern.name} · ca. ${minutes} Min. Das stärkt deine Atem-Routine und fließt heute in deinen Mind-Score.`;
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
