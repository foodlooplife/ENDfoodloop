import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import type { PlanAction } from "@/lib/types";

const DAILY_REMINDER_ID = "foodloop_daily_morning";

/**
 * Schedules (or cancels) a daily local push notification based on:
 *  - consent block "I" (Push-Erinnerungen)
 *  - reminderTime ("HH:MM", default "08:00")
 *  - topPlanAction — the day's top recommended action (used as notification body)
 *  - supplementHint — optional one-line "N Supplemente noch offen" addendum,
 *    derived the same way as `supplementReminderHint` in `lib/coach.ts`,
 *    evaluated as-of the reminder hour itself (nothing persisted, score
 *    untouched — this only decorates the text)
 *
 * The notification payload carries `route: "/"` so the deep-link handler in
 * `_layout.tsx` routes the user to the Today tab on tap.
 *
 * Only effective on native (iOS/Android); silently no-ops on web.
 */
export function useLocalDailyReminder(
  consentGranted: boolean,
  reminderTime: string,
  topPlanAction: PlanAction | null,
  supplementHint: string | null = null,
) {
  const lastScheduledRef = useRef<string | null>(null);

  useEffect(() => {
    if (Platform.OS === "web") return;

    async function reschedule() {
      await Notifications.cancelScheduledNotificationAsync(DAILY_REMINDER_ID).catch(() => {});

      if (!consentGranted) return;

      const [hourStr, minuteStr] = reminderTime.split(":");
      const hour = parseInt(hourStr ?? "8", 10);
      const minute = parseInt(minuteStr ?? "0", 10);

      const baseBody = topPlanAction
        ? topPlanAction.title
        : "Dein Tagesplan wartet — check in und bleib auf Kurs.";
      const body = supplementHint ? `${baseBody} · ${supplementHint}` : baseBody;

      await Notifications.scheduleNotificationAsync({
        identifier: DAILY_REMINDER_ID,
        content: {
          title: "Guten Morgen von FoodLoop",
          body,
          data: { route: "/" },
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
          repeats: true,
          hour,
          minute,
        },
      }).catch(() => {});

      lastScheduledRef.current = `${consentGranted}|${reminderTime}|${topPlanAction?.id ?? "none"}|${supplementHint ?? "none"}`;
    }

    const key = `${consentGranted}|${reminderTime}|${topPlanAction?.id ?? "none"}|${supplementHint ?? "none"}`;
    if (lastScheduledRef.current !== key) {
      void reschedule();
    }
  }, [consentGranted, reminderTime, topPlanAction, supplementHint]);
}
