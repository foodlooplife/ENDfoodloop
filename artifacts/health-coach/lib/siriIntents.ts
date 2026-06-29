/**
 * Siri Intents — FoodLoop
 *
 * Defines the four supported Siri shortcuts and provides a `donateSiriActivity`
 * helper that tells iOS about an action the user just performed.  Donated
 * activities appear as Siri suggestions on the lock screen and in Spotlight
 * without the user having to do anything extra.
 *
 * Requires a native EAS build.  In Expo Go / web the donation is a no-op.
 */

import { NativeModules, Platform } from "react-native";

// ─── Intent catalogue ─────────────────────────────────────────────────────

export type SiriIntentId =
  | "ScoreQuery"
  | "StartBreathwork"
  | "StartCheckin"
  | "LogFood";

export interface SiriIntent {
  id: SiriIntentId;
  activityType: string;
  /** Phrase shown in the iOS Shortcuts app suggestion */
  suggestedPhrase: string;
  /** Short sentence shown to the user in the in-app guide */
  title: string;
  subtitle: string;
  /** expo-router href triggered when the shortcut opens the app */
  deepLink: string;
  icon: string;
}

export const SIRI_INTENTS: SiriIntent[] = [
  {
    id: "ScoreQuery",
    activityType: "life.foodloop.app.intent.ScoreQuery",
    suggestedPhrase: "Wie ist mein Score?",
    title: "Score abfragen",
    subtitle: "Siri nennt deinen aktuellen Biological Score.",
    deepLink: "foodloop:///score-detail",
    icon: "activity",
  },
  {
    id: "StartBreathwork",
    activityType: "life.foodloop.app.intent.StartBreathwork",
    suggestedPhrase: "Starte eine Atemübung",
    title: "Atemübung starten",
    subtitle: "Öffnet den Atem-Player direkt.",
    deepLink: "foodloop:///breathwork",
    icon: "wind",
  },
  {
    id: "StartCheckin",
    activityType: "life.foodloop.app.intent.StartCheckin",
    suggestedPhrase: "Mach meinen Check-in",
    title: "Check-in starten",
    subtitle: "Öffnet den täglichen 15-Sekunden-Check-in.",
    deepLink: "foodloop:///checkin",
    icon: "check-circle",
  },
  {
    id: "LogFood",
    activityType: "life.foodloop.app.intent.LogFood",
    suggestedPhrase: "Essen loggen",
    title: "Mahlzeit loggen",
    subtitle: "Öffnet den Fuel-Tracker zum schnellen Eintragen.",
    deepLink: "foodloop:///pillar/fuel?tab=track",
    icon: "coffee",
  },
];

/** Look up an intent by its NSUserActivity type string. */
export function intentByActivityType(
  activityType: string,
): SiriIntent | undefined {
  return SIRI_INTENTS.find((i) => i.activityType === activityType);
}

// ─── Donation helper ──────────────────────────────────────────────────────

/**
 * Donate an NSUserActivity to iOS so Siri can surface this action as a
 * proactive shortcut suggestion.
 *
 * Call this once per session, right after the user completes the action
 * (e.g. after opening the breathwork player, opening check-in, etc.).
 *
 * No-op on Android or when running in Expo Go.
 */
export async function donateSiriActivity(
  id: SiriIntentId,
  userInfo: Record<string, string | number> = {},
): Promise<void> {
  if (Platform.OS !== "ios") return;

  const mod = NativeModules["FoodLoopSiriModule"] as
    | {
        donateActivity: (
          type: string,
          title: string,
          info: Record<string, string | number>,
        ) => Promise<void>;
      }
    | undefined;

  if (!mod?.donateActivity) return; // Expo Go / web — graceful no-op

  const intent = SIRI_INTENTS.find((i) => i.id === id);
  if (!intent) return;

  try {
    await mod.donateActivity(intent.activityType, intent.title, userInfo);
  } catch {
    // Never throw — donation is best-effort
  }
}
