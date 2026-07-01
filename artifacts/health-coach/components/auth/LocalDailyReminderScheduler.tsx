import { useFoodLoop } from "@/context/FoodLoopContext";
import { useLocalDailyReminder } from "@/hooks/useLocalDailyReminder";

/**
 * Renderless component that wires up the local daily morning push notification.
 * Mount inside FoodLoopProvider (after hydration) so it can read consent +
 * reminderTime from context and the plan's top action.
 */
export function LocalDailyReminderScheduler() {
  const { consents, reminderTime, plan } = useFoodLoop();

  const pushConsentGranted = consents.find((c) => c.id === "I")?.enabled ?? false;
  const topAction = plan.find((a) => !a.done) ?? plan[0] ?? null;

  useLocalDailyReminder(pushConsentGranted, reminderTime, topAction);

  return null;
}
