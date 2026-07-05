import { useMemo } from "react";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useLocalDailyReminder } from "@/hooks/useLocalDailyReminder";
import { usePillarRoutineReminders } from "@/hooks/usePillarRoutineReminders";
import { supplementReminderHint, supplementReminderThresholdHour } from "@/lib/coach";

/**
 * Renderless component that wires up the local daily push notifications:
 *  - the morning reminder (consent block "I" + reminderTime), whose body also
 *    mentions still-open personal supplements from the own stack (same
 *    counting derivation as `supplementReminderHint` behind the proactive
 *    coach entry — nothing persisted, score untouched). The notification
 *    itself only ever fires AT the user's reminder time, so the hint is
 *    evaluated as-of that hour (not "now") — otherwise scheduling/updating
 *    the notification earlier in the day would silently omit the hint even
 *    though it will still be true once the reminder actually fires.
 *  - the optional per-pillar routine reminders (additionally opt-in per
 *    pillar via routineReminders, default off, max. 1/Tag/Pillar); a pillar's
 *    reminder is suppressed for today when every routine step is already
 *    completed/skipped
 * Mount inside FoodLoopProvider (after hydration) so it can read consent +
 * reminderTime from context and the plan's top action.
 */
export function LocalDailyReminderScheduler() {
  const {
    consents,
    reminderTime,
    plan,
    pillarRoutines,
    pillarRoutineProgress,
    routineReminders,
    today,
    userSupplements,
    fuelIntakes,
  } = useFoodLoop();

  const pushConsentGranted = consents.find((c) => c.id === "I")?.enabled ?? false;
  const topAction = plan.find((a) => !a.done) ?? plan[0] ?? null;

  const supplementHint = useMemo(
    () =>
      supplementReminderHint(
        userSupplements,
        fuelIntakes,
        today.date,
        supplementReminderThresholdHour(reminderTime),
        reminderTime,
      ),
    [userSupplements, fuelIntakes, today.date, reminderTime],
  );

  useLocalDailyReminder(pushConsentGranted, reminderTime, topAction, supplementHint);
  usePillarRoutineReminders(
    pushConsentGranted,
    reminderTime,
    pillarRoutines,
    pillarRoutineProgress,
    routineReminders,
    today.date,
  );

  return null;
}
