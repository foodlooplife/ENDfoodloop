import { useFoodLoop } from "@/context/FoodLoopContext";
import { useLocalDailyReminder } from "@/hooks/useLocalDailyReminder";
import { useFuelRoutineReminder } from "@/hooks/useFuelRoutineReminder";

/**
 * Renderless component that wires up the local daily push notifications:
 *  - the morning reminder (consent block "I" + reminderTime)
 *  - the optional Fuel-routine reminder (additionally opt-in via
 *    fuelRoutineReminderEnabled, default off)
 * Mount inside FoodLoopProvider (after hydration) so it can read consent +
 * reminderTime from context and the plan's top action.
 */
export function LocalDailyReminderScheduler() {
  const { consents, reminderTime, plan, pillarRoutines, fuelRoutineReminderEnabled } = useFoodLoop();

  const pushConsentGranted = consents.find((c) => c.id === "I")?.enabled ?? false;
  const topAction = plan.find((a) => !a.done) ?? plan[0] ?? null;

  useLocalDailyReminder(pushConsentGranted, reminderTime, topAction);
  useFuelRoutineReminder(pushConsentGranted, fuelRoutineReminderEnabled, reminderTime, pillarRoutines.fuel ?? null);

  return null;
}
