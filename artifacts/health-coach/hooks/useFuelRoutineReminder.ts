import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import type { PillarRoutine } from "@/lib/types";

const FUEL_ROUTINE_REMINDER_ID = "foodloop_fuel_routine";

/**
 * Compute the default Fuel-routine reminder time: 15 minutes after the morning
 * reminder, so both notifications don't stack at the exact same moment.
 * Returns "HH:MM" (24-hour, zero-padded).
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
 * Schedules (or cancels) the optional local Fuel-routine reminder based on:
 *  - consent block "I" (Push-Erinnerungen)
 *  - the explicit opt-in setting `fuelRoutineReminderEnabled` (default off)
 *  - the custom `routineReminderTime` ("HH:MM") if set; otherwise the profile
 *    `reminderTime` + 15 min, matching the "nach dem Aufstehen" window
 *  - the saved Fuel routine (no routine → nothing to remind about)
 *  - `routineDoneToday` — when every step of today's routine is already
 *    completed or skipped, today's instance is suppressed: the repeating
 *    trigger is cancelled and a one-shot for tomorrow at the same time is
 *    scheduled instead. On the next app activity after the day rolls over
 *    (`todayDate` changes) the normal repeating schedule is restored.
 *
 * The whole flow is idempotent: everything runs under one notification
 * identifier, each reschedule cancels first, and a key ref prevents
 * redundant rescheduling for unchanged inputs.
 *
 * The notification payload carries `route: "/?openRoutine=1"` so the deep-link
 * handler in `_layout.tsx` lands on the Today tab and the Home screen opens
 * the quick-run popup.
 *
 * Only effective on native (iOS/Android); silently no-ops on web.
 */
export function useFuelRoutineReminder(
  consentGranted: boolean,
  reminderEnabled: boolean,
  reminderTime: string,
  routine: PillarRoutine | null,
  routineDoneToday: boolean,
  todayDate: string,
  routineReminderTime: string | null,
) {
  const lastScheduledRef = useRef<string | null>(null);

  useEffect(() => {
    if (Platform.OS === "web") return;

    const effectiveTime = routineReminderTime ?? defaultRoutineReminderTime(reminderTime);

    const key = `${consentGranted}|${reminderEnabled}|${effectiveTime}|${routine?.id ?? "none"}|${routine?.steps.length ?? 0}|${routineDoneToday}|${todayDate}`;
    if (lastScheduledRef.current === key) return;

    async function reschedule() {
      await Notifications.cancelScheduledNotificationAsync(FUEL_ROUTINE_REMINDER_ID).catch(
        () => {},
      );

      if (!consentGranted || !reminderEnabled || !routine || routine.steps.length === 0) {
        lastScheduledRef.current = key;
        return;
      }

      const [hourStr, minuteStr] = effectiveTime.split(":");
      const hour = parseInt(hourStr ?? "8", 10);
      const minute = parseInt(minuteStr ?? "0", 10);

      const stepCount = routine.steps.length;
      const body =
        stepCount === 1
          ? `„${routine.name}" wartet — 1 Schritt, in unter einer Minute erledigt.`
          : `„${routine.name}" wartet — ${stepCount} Schritte, in unter einer Minute erledigt.`;

      const content = {
        title: "Zeit für deine Routine",
        body,
        data: { route: "/?openRoutine=1" },
        sound: true,
      };

      if (routineDoneToday) {
        // Routine already fully handled today — suppress today's instance by
        // replacing the repeating trigger with a one-shot for tomorrow at the
        // same time. The repeating schedule is restored on the next app
        // activity after the day changes (the effect key includes todayDate).
        const next = new Date();
        next.setDate(next.getDate() + 1);
        next.setHours(hour, minute, 0, 0);

        await Notifications.scheduleNotificationAsync({
          identifier: FUEL_ROUTINE_REMINDER_ID,
          content,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: next,
          },
        }).catch(() => {});
      } else {
        await Notifications.scheduleNotificationAsync({
          identifier: FUEL_ROUTINE_REMINDER_ID,
          content,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
            repeats: true,
            hour,
            minute,
          },
        }).catch(() => {});
      }

      lastScheduledRef.current = key;
    }

    void reschedule();
  }, [consentGranted, reminderEnabled, reminderTime, routine, routineDoneToday, todayDate, routineReminderTime]);
}
