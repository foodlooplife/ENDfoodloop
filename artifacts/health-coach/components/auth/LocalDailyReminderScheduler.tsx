import { useFoodLoop } from "@/context/FoodLoopContext";
import { useLocalDailyReminder } from "@/hooks/useLocalDailyReminder";
import { useFuelRoutineReminder } from "@/hooks/useFuelRoutineReminder";

/**
 * Renderless component that wires up the local daily push notifications:
 *  - the morning reminder (consent block "I" + reminderTime)
 *  - the optional Fuel-routine reminder (additionally opt-in via
 *    fuelRoutineReminderEnabled, default off); suppressed for today when
 *    every routine step is already completed/skipped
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
    fuelRoutineReminderEnabled,
    fuelRoutineReminderTime,
    today,
  } = useFoodLoop();

  const pushConsentGranted = consents.find((c) => c.id === "I")?.enabled ?? false;
  const topAction = plan.find((a) => !a.done) ?? plan[0] ?? null;

  const fuelRoutine = pillarRoutines.fuel ?? null;
  const fuelProgress = pillarRoutineProgress.fuel ?? null;

  // Today's routine counts as done when every step is handled (done or
  // skipped) in today's progress entry.
  const routineDoneToday =
    !!fuelRoutine &&
    fuelRoutine.steps.length > 0 &&
    !!fuelProgress &&
    fuelProgress.date === today.date &&
    fuelRoutine.steps.every((s) => fuelProgress.steps[s.id] !== undefined);

  useLocalDailyReminder(pushConsentGranted, reminderTime, topAction);
  useFuelRoutineReminder(
    pushConsentGranted,
    fuelRoutineReminderEnabled,
    reminderTime,
    fuelRoutine,
    routineDoneToday,
    today.date,
    fuelRoutineReminderTime,
  );

  return null;
}
