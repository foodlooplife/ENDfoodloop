import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import type { PillarKey, PillarRoutine, RoutineProgress, RoutineReminderSetting } from "@/lib/types";
import { defaultReminderTimeForRoutine } from "@/lib/pillarRoutine";

/** Pillars in schedule order (fixed, so the effect key stays stable). */
const REMINDER_PILLARS: PillarKey[] = ["recover", "move", "fuel", "mind"];

/** One notification identifier per pillar — max. one reminder per day per pillar. */
function reminderIdentifier(pillar: PillarKey): string {
  return `foodloop_routine_${pillar}`;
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
 *    one-shot for tomorrow at the same time. On the next app activity after
 *    the day rolls over (`todayDate` changes) the repeating schedule returns.
 *
 * The whole flow is idempotent: each pillar reschedules under one identifier,
 * every reschedule cancels first, and a key ref prevents redundant work for
 * unchanged inputs.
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

    const perPillar = REMINDER_PILLARS.map((pillar) => {
      const routine = pillarRoutines[pillar] ?? null;
      const setting = routineReminders[pillar] ?? null;
      const progress = pillarRoutineProgress[pillar] ?? null;

      const active =
        consentGranted &&
        !!setting?.enabled &&
        !!routine &&
        routine.steps.length > 0;

      const doneToday =
        !!routine &&
        routine.steps.length > 0 &&
        !!progress &&
        progress.date === todayDate &&
        routine.steps.every((s) => progress.steps[s.id] !== undefined);

      const time =
        setting?.time ??
        (routine ? defaultReminderTimeForRoutine(routine, reminderTime) : null);

      return { pillar, routine, active, doneToday, time };
    });

    const key = perPillar
      .map(
        (p) =>
          `${p.pillar}:${p.active}|${p.time ?? "-"}|${p.routine?.id ?? "none"}|${p.routine?.steps.length ?? 0}|${p.doneToday}`,
      )
      .join(";") + `|${todayDate}`;
    if (lastScheduledRef.current === key) return;

    async function reschedule() {
      // Migration: drop the legacy Fuel-only identifier once.
      await Notifications.cancelScheduledNotificationAsync(LEGACY_FUEL_REMINDER_ID).catch(
        () => {},
      );

      for (const p of perPillar) {
        const identifier = reminderIdentifier(p.pillar);
        await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});

        if (!p.active || !p.routine || !p.time) continue;

        const [hourStr, minuteStr] = p.time.split(":");
        const hour = parseInt(hourStr ?? "8", 10);
        const minute = parseInt(minuteStr ?? "0", 10);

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

        if (p.doneToday) {
          // Routine already fully decided today — suppress today's instance by
          // replacing the repeating trigger with a one-shot for tomorrow at
          // the same time. The repeating schedule is restored on the next app
          // activity after the day changes (the effect key includes todayDate).
          const next = new Date();
          next.setDate(next.getDate() + 1);
          next.setHours(hour, minute, 0, 0);

          await Notifications.scheduleNotificationAsync({
            identifier,
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: next,
            },
          }).catch(() => {});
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
