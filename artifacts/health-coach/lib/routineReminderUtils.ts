// Pure helpers for the per-pillar routine reminder scheduling logic.
//
// Deliberately free of any react-native / expo imports so the regression
// tests can run under `node --import tsx --test` (see memory
// "Testing modules that import react-native").

import type { PillarKey, PillarRoutine, RoutineProgress } from "./types";

/**
 * Whether today's routine counts as fully handled: the routine exists, has at
 * least one step, and today's progress entry (date must equal `todayDate`)
 * marks every step as done or skipped.
 *
 * An empty routine, missing progress, or progress from another day (e.g.
 * yesterday's entry that hasn't rolled over yet) never counts as done — the
 * reminder must keep firing in those cases.
 */
export function isRoutineDoneToday(
  routine: PillarRoutine | null,
  progress: RoutineProgress | null,
  todayDate: string,
): boolean {
  if (!routine || routine.steps.length === 0) return false;
  if (!progress || progress.date !== todayDate) return false;
  return routine.steps.every((s) => progress.steps[s.id] !== undefined);
}

/** Per-pillar reminder inputs after the raw context state has been resolved. */
export interface PillarReminderEntry {
  pillar: PillarKey;
  routine: PillarRoutine | null;
  /** consent + per-pillar opt-in + routine with ≥1 step */
  active: boolean;
  doneToday: boolean;
  /** effective "HH:MM" time, or null when no routine exists */
  time: string | null;
}

/**
 * Build the idempotency key for the reminder effect. Scheduling is skipped
 * whenever the key matches the previously scheduled one, so identical inputs
 * never plan a second notification.
 */
export function buildRoutineRemindersKey(
  entries: PillarReminderEntry[],
  todayDate: string,
): string {
  return (
    entries
      .map(
        (p) =>
          `${p.pillar}:${p.active}|${p.time ?? "-"}|${p.routine?.id ?? "none"}|${p.routine?.steps.length ?? 0}|${p.doneToday}`,
      )
      .join(";") + `|${todayDate}`
  );
}

/**
 * How many upcoming days get a standing one-shot reminder once today's
 * routine is fully handled. iOS never re-arms a repeating trigger on its
 * own once it has been replaced by a one-shot, and the app-side "restore the
 * repeating trigger" effect only runs on the next app activity — so a single
 * one-shot for tomorrow goes silent forever if the app isn't opened for
 * several days. Scheduling a whole window of one-shots up front keeps the
 * reminder firing daily even while the app stays closed; the window is
 * re-planned (and any leftovers re-cancelled) the next time the app *is*
 * opened, so it self-heals rather than needing to be exactly right forever.
 */
export const ONE_SHOT_REMINDER_WINDOW_DAYS = 14;

/** The scheduling decision derived from one pillar's reminder inputs. */
export type RoutineReminderPlan =
  | { kind: "none" }
  | { kind: "one-shot-series"; hour: number; minute: number; days: number[] }
  | { kind: "repeating"; hour: number; minute: number };

/**
 * Decide what should be scheduled for one pillar's routine reminder:
 *  - `none` when the pillar is inactive (no consent/opt-in, no routine with
 *    steps) or no time can be resolved
 *  - `one-shot-series` when today's routine is already fully handled —
 *    today's instance is suppressed, and a one-shot fires exactly once on
 *    each of the next `ONE_SHOT_REMINDER_WINDOW_DAYS` days (so the reminder
 *    keeps coming back even if the app is never reopened to restore the
 *    repeating trigger)
 *  - `repeating` otherwise (the normal daily trigger)
 *
 * The caller always cancels the pillar's existing scheduled notifications
 * first (the repeating identifier and every day-indexed one-shot identifier
 * in the window) before scheduling the new plan under those same fixed
 * identifiers, so the reminder can never fire twice for the same day.
 */
export function planRoutineReminder(entry: PillarReminderEntry): RoutineReminderPlan {
  if (!entry.active || !entry.routine || entry.routine.steps.length === 0 || !entry.time) {
    return { kind: "none" };
  }

  const [hourStr, minuteStr] = entry.time.split(":");
  const hour = parseInt(hourStr ?? "8", 10);
  const minute = parseInt(minuteStr ?? "0", 10);

  if (entry.doneToday) {
    const days = Array.from({ length: ONE_SHOT_REMINDER_WINDOW_DAYS }, (_, i) => i + 1);
    return { kind: "one-shot-series", hour, minute, days };
  }
  return { kind: "repeating", hour, minute };
}
