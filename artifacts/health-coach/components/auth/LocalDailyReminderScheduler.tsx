import { useFoodLoop } from "@/context/FoodLoopContext";
import { useLocalDailyReminder } from "@/hooks/useLocalDailyReminder";
import { usePillarRoutineReminders } from "@/hooks/usePillarRoutineReminders";

/**
 * Renderless component that wires up the local daily push notifications:
 *  - the morning reminder (consent block "I" + reminderTime)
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
  } = useFoodLoop();

  const pushConsentGranted = consents.find((c) => c.id === "I")?.enabled ?? false;
  const topAction = plan.find((a) => !a.done) ?? plan[0] ?? null;

  useLocalDailyReminder(pushConsentGranted, reminderTime, topAction);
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
