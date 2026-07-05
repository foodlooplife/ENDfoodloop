import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import type { PillarKey, PillarRoutine, RoutineProgress, RoutineReminderSetting } from "@/lib/types";
import { defaultReminderTimeForRoutine } from "@/lib/pillarRoutine";
import {
  buildRoutineRemindersKey,
  isRoutineDoneToday,
  ONE_SHOT_REMINDER_WINDOW_DAYS,
  planRoutineReminder,
  type PillarReminderEntry,
} from "@/lib/routineReminderUtils";

/** Pillars in schedule order (fixed, so the effect key stays stable). */
const REMINDER_PILLARS: PillarKey[] = ["recover", "move", "fuel", "mind"];

/** One notification identifier per pillar — max. one reminder per day per pillar. */
function reminderIdentifier(pillar: PillarKey): string {
  return `foodloop_routine_${pillar}`;
}

/**
 * One identifier per pillar per day-offset in the one-shot window, used once
 * today's routine is done to keep firing on the following days even if the
 * app is never reopened to restore the repeating trigger.
 */
function oneShotIdentifier(pillar: PillarKey, dayOffset: number): string {
  return `foodloop_routine_${pillar}_d${dayOffset}`;
}

/** Legacy Fuel-only identifier (pre per-pillar reminders) — always cancelled. */
const LEGACY_FUEL_REMINDER_ID = "foodloop_fuel_routine";

/**
 * Schedules (or cancels) the optional local per-pillar routine reminders:
 *  - consent block "I" (Push-Erinnerungen) gates everything
 *  - each pillar needs its explicit opt-in (`routineReminders[pillar].enabled`,
 *    default off) and a saved routine with at least one step
 *  - fires at the custom time ("HH:MM") if set; otherwise automatically at the
 *    start of the routine's earliest step time window ("abends" → 19:00 etc.,
 *    morning windows → profile reminder + 15 min)
 *  - max. ONE notification per day per pillar (single repeating trigger under
 *    a stable per-pillar identifier)
 *  - when every step of today's routine is already decided (done or skipped),
 *    today's instance is suppressed: the repeating trigger is replaced with a
 *    whole window of one-shots (`ONE_SHOT_REMINDER_WINDOW_DAYS` days, one
 *    fixed identifier per day-offset) at the same time, so the reminder keeps
 *    firing daily even if the app is never reopened. On the next app activity
 *    after the day rolls over (`todayDate` changes) the repeating schedule
 *    returns and any leftover one-shots are re-cancelled.
 *
 * The whole flow is idempotent: each pillar reschedules under its fixed set
 * of identifiers (repeating id + one id per one-shot day-offset), every
 * reschedule cancels all of them first, and a key ref prevents redundant
 * work for unchanged inputs.
 *
 * The notification payload carries `route: "/?openRoutine=<pillar>"` so the
 * deep-link handler in `_layout.tsx` lands on the Today tab and the Home
 * screen opens that pillar's quick-run popup.
 *
 * Only effective on native (iOS/Android); silently no-ops on web.
 */
export function usePillarRoutineReminders(
  consentGranted: boolean,
  reminderTime: string,
  pillarRoutines: Partial<Record<PillarKey, PillarRoutine>>,
  pillarRoutineProgress: Partial<Record<PillarKey, RoutineProgress>>,
  routineReminders: Partial<Record<PillarKey, RoutineReminderSetting>>,
  todayDate: string,
) {
  const lastScheduledRef = useRef<string | null>(null);

  useEffect(() => {
    if (Platform.OS === "web") return;

    const perPillar: PillarReminderEntry[] = REMINDER_PILLARS.map((pillar) => {
      const routine = pillarRoutines[pillar] ?? null;
      const setting = routineReminders[pillar] ?? null;
      const progress = pillarRoutineProgress[pillar] ?? null;

      const active =
        consentGranted &&
        !!setting?.enabled &&
        !!routine &&
        routine.steps.length > 0;

      const doneToday = isRoutineDoneToday(routine, progress, todayDate);

      const time =
        setting?.time ??
        (routine ? defaultReminderTimeForRoutine(routine, reminderTime) : null);

      return { pillar, routine, active, doneToday, time };
    });

    const key = buildRoutineRemindersKey(perPillar, todayDate);
    if (lastScheduledRef.current === key) return;

    async function reschedule() {
      // Migration: drop the legacy Fuel-only identifier once.
      await Notifications.cancelScheduledNotificationAsync(LEGACY_FUEL_REMINDER_ID).catch(
        () => {},
      );

      for (const p of perPillar) {
        const identifier = reminderIdentifier(p.pillar);
        // Always cancel the repeating identifier AND every one-shot
        // day-offset identifier in the window before scheduling anew — this
        // is what keeps the whole scheme idempotent even though a
        // "one-shot-series" plan spans several fixed identifiers.
        await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
        for (let d = 1; d <= ONE_SHOT_REMINDER_WINDOW_DAYS; d++) {
          await Notifications.cancelScheduledNotificationAsync(oneShotIdentifier(p.pillar, d)).catch(
            () => {},
          );
        }

        const plan = planRoutineReminder(p);
        if (plan.kind === "none" || !p.routine) continue;

        const { hour, minute } = plan;
        const stepCount = p.routine.steps.length;
        const body =
          stepCount === 1
            ? `„${p.routine.name}" wartet — 1 Schritt, in unter einer Minute erledigt.`
            : `„${p.routine.name}" wartet — ${stepCount} Schritte, in unter einer Minute erledigt.`;

        const content = {
          title: "Zeit für deine Routine",
          body,
          data: { route: `/?openRoutine=${p.pillar}` },
          sound: true,
        };

        if (plan.kind === "one-shot-series") {
          // Routine already fully decided today — suppress today's instance
          // and instead arm a standing one-shot for each of the next
          // `plan.days` day-offsets under its own fixed identifier. Even if
          // the app is never reopened, each day's one-shot still fires; once
          // it *is* reopened, the effect re-plans from scratch (the key
          // includes todayDate) and restores the repeating trigger.
          for (const dayOffset of plan.days) {
            const next = new Date();
            next.setDate(next.getDate() + dayOffset);
            next.setHours(hour, minute, 0, 0);

            await Notifications.scheduleNotificationAsync({
              identifier: oneShotIdentifier(p.pillar, dayOffset),
              content,
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: next,
              },
            }).catch(() => {});
          }
        } else {
          await Notifications.scheduleNotificationAsync({
            identifier,
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
              repeats: true,
              hour,
              minute,
            },
          }).catch(() => {});
        }
      }

      lastScheduledRef.current = key;
    }

    void reschedule();
  }, [consentGranted, reminderTime, pillarRoutines, pillarRoutineProgress, routineReminders, todayDate]);
}
