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
  /**
   * Whether the pillar's reminder time has already elapsed for *today* at the
   * moment scheduling runs. Only meaningful when `doneToday` is true: it
   * decides whether we can safely restore the unbounded repeating trigger
   * (its next occurrence is tomorrow, so today stays suppressed) or must fall
   * back to the finite one-shot bridge (a repeating trigger would still fire
   * again today). Defaults to false so completing a routine strictly before
   * its reminder time keeps today suppressed.
   */
  reminderTimeElapsed: boolean;
}

/**
 * Build the idempotency key for the reminder effect. Scheduling is skipped
 * whenever the key matches the previously scheduled one, so identical inputs
 * never plan a second notification.
 *
 * `reminderTimeElapsed` is folded in because — once the routine is done — it
 * flips the plan between the unbounded repeating trigger and the finite
 * one-shot bridge, so the key has to change with it or the effect would skip
 * the reschedule that upgrades a bridge into the everlasting repeating trigger.
 */
export function buildRoutineRemindersKey(
  entries: PillarReminderEntry[],
  todayDate: string,
): string {
  return (
    entries
      .map(
        (p) =>
          `${p.pillar}:${p.active}|${p.time ?? "-"}|${p.routine?.id ?? "none"}|${p.routine?.steps.length ?? 0}|${p.doneToday}|${p.reminderTimeElapsed}`,
      )
      .join(";") + `|${todayDate}`
  );
}

/**
 * How many upcoming days get a standing one-shot reminder in the fallback
 * bridge case (routine completed *before* its reminder time, so a repeating
 * trigger would still fire again today). iOS never re-arms a repeating trigger
 * on its own, and the app-side scheduling effect only runs on the next app
 * activity — so a single one-shot for tomorrow goes silent after one more day
 * if the app isn't reopened. A whole window of one-shots keeps the reminder
 * firing daily across a short absence; the next app activity re-plans it (and,
 * crucially, upgrades it to the unbounded repeating trigger once the reminder
 * time has elapsed). This bridge is only used on the rare early-completion
 * path — the common "completed at/after the reminder" path uses the repeating
 * trigger, which never runs out no matter how long the app stays closed.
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
 *  - `repeating` in every case where a daily repeating trigger fires at the
 *    right time WITHOUT firing a redundant second instance today. This covers
 *    (a) the routine not being done yet, and (b) the routine done AFTER its
 *    reminder time has elapsed — in the latter iOS schedules the repeating
 *    trigger's next occurrence for tomorrow, so today stays suppressed. A
 *    repeating trigger fires once per day forever, so the reminder survives an
 *    absence of ANY length (this is the fix for reminders going silent after
 *    the finite one-shot window ran out).
 *  - `one-shot-series` ONLY when the routine is done but its reminder time has
 *    NOT yet elapsed today. Here a repeating trigger would still fire again
 *    later today, so we suppress today's instance and instead arm a one-shot
 *    for each of the next `ONE_SHOT_REMINDER_WINDOW_DAYS` days. This bridge is
 *    finite, but self-heals: the next app activity after the reminder time has
 *    passed upgrades it to the unbounded repeating trigger.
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

  // Routine already handled today, but its reminder time is still ahead: a
  // repeating trigger would fire again later today, so bridge the coming days
  // with one-shots instead (self-heals into the repeating trigger later).
  if (entry.doneToday && !entry.reminderTimeElapsed) {
    const days = Array.from({ length: ONE_SHOT_REMINDER_WINDOW_DAYS }, (_, i) => i + 1);
    return { kind: "one-shot-series", hour, minute, days };
  }

  // Everything else — not done yet, or done after the reminder already
  // elapsed — is a plain repeating daily trigger. When done + elapsed, iOS
  // puts the next occurrence on tomorrow, so today is suppressed AND the
  // reminder keeps firing daily forever, regardless of how long the app stays
  // closed.
  return { kind: "repeating", hour, minute };
}
