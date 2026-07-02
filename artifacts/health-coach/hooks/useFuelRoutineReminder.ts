import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import type { PillarRoutine } from "@/lib/types";

const FUEL_ROUTINE_REMINDER_ID = "foodloop_fuel_routine";

/**
 * Schedules (or cancels) the optional local Fuel-routine reminder based on:
 *  - consent block "I" (Push-Erinnerungen)
 *  - the explicit opt-in setting `fuelRoutineReminderEnabled` (default off)
 *  - the profile `reminderTime` ("HH:MM") — the routine fires shortly after,
 *    matching the "nach dem Aufstehen" window
 *  - the saved Fuel routine (no routine → nothing to remind about)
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
) {
  const lastScheduledRef = useRef<string | null>(null);

  useEffect(() => {
    if (Platform.OS === "web") return;

    const key = `${consentGranted}|${reminderEnabled}|${reminderTime}|${routine?.id ?? "none"}|${routine?.steps.length ?? 0}`;
    if (lastScheduledRef.current === key) return;

    async function reschedule() {
      await Notifications.cancelScheduledNotificationAsync(FUEL_ROUTINE_REMINDER_ID).catch(
        () => {},
      );

      if (!consentGranted || !reminderEnabled || !routine || routine.steps.length === 0) {
        lastScheduledRef.current = key;
        return;
      }

      const [hourStr, minuteStr] = reminderTime.split(":");
      const baseHour = parseInt(hourStr ?? "8", 10);
      const baseMinute = parseInt(minuteStr ?? "0", 10);
      // Fire 15 minutes after the morning reminder so both notifications
      // don't stack at the exact same moment.
      const total = (baseHour * 60 + baseMinute + 15) % (24 * 60);
      const hour = Math.floor(total / 60);
      const minute = total % 60;

      const stepCount = routine.steps.length;
      const body =
        stepCount === 1
          ? `„${routine.name}" wartet — 1 Schritt, in unter einer Minute erledigt.`
          : `„${routine.name}" wartet — ${stepCount} Schritte, in unter einer Minute erledigt.`;

      await Notifications.scheduleNotificationAsync({
        identifier: FUEL_ROUTINE_REMINDER_ID,
        content: {
          title: "Zeit für deine Routine",
          body,
          data: { route: "/?openRoutine=1" },
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
          repeats: true,
          hour,
          minute,
        },
      }).catch(() => {});

      lastScheduledRef.current = key;
    }

    void reschedule();
  }, [consentGranted, reminderEnabled, reminderTime, routine]);
}
