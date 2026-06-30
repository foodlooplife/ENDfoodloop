// FoodLoop — Loopy New-Pattern Badge + Local Notification Logic
//
// Tracks which High-confidence patterns the user has already seen so that
// a numeric badge (1–3) can appear on the Twin tab when new ones arrive.
// Schedules a local push notification the first time each new pattern is
// detected, guarded by a separate "notified" set so the notification fires
// exactly once per pattern (not on every cold start).
//
// Storage keys:
//   loopy_seen_pattern_ids_v1     — IDs user has seen (Memory tab opened)
//   loopy_notified_pattern_ids_v1 — IDs for which we already fired a notification
//
// Notification deep-link data:
//   { screen: "twin", tab: "memory" }
//   Handled in app/_layout.tsx → RootLayoutNav → addNotificationResponseReceivedListener

import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import type { TwinPattern } from "./twinPatterns";

const SEEN_KEY = "loopy_seen_pattern_ids_v1";
const NOTIFIED_KEY = "loopy_notified_pattern_ids_v1";

const NOTIFICATION_CHANNEL = "loopy-patterns";

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Return IDs of all High-confidence patterns in the current list. */
export function highPatternIds(patterns: TwinPattern[]): string[] {
  return patterns.filter((p) => p.confidence === "High").map((p) => p.id);
}

async function loadIdSet(key: string): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

async function saveIdSet(key: string, ids: Set<string>): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify([...ids]));
  } catch {
    // silent fail — storage writes should never crash the UI
  }
}

// ── Badge logic ───────────────────────────────────────────────────────────────

/** Load the set of pattern IDs the user has already seen (Memory tab opened). */
export async function loadSeenPatternIds(): Promise<Set<string>> {
  return loadIdSet(SEEN_KEY);
}

/**
 * Compute the badge count: number of High-confidence patterns NOT yet in the
 * seen set. Result is capped at 3.
 */
export function computeLoopyBadgeCount(
  patterns: TwinPattern[],
  seenIds: Set<string>,
): number {
  const newCount = highPatternIds(patterns).filter((id) => !seenIds.has(id)).length;
  return Math.min(3, newCount);
}

/**
 * Mark all current High-confidence patterns as seen (clears the badge).
 * Call this when the user opens the Memory tab.
 */
export async function markHighPatternsSeen(patterns: TwinPattern[]): Promise<void> {
  const seenIds = await loadIdSet(SEEN_KEY);
  for (const id of highPatternIds(patterns)) {
    seenIds.add(id);
  }
  await saveIdSet(SEEN_KEY, seenIds);
}

// ── Local notification ────────────────────────────────────────────────────────

/**
 * Check for new High-confidence patterns and fire a local notification for
 * any that haven't been notified yet. Idempotent: each pattern ID is notified
 * at most once, even if the app restarts before the user taps the notification.
 *
 * No-op on web and in environments where Notifications is unavailable.
 *
 * Call this after hydration when the badge count is computed.
 */
export async function maybeFireLoopyNotification(
  patterns: TwinPattern[],
): Promise<void> {
  if (Platform.OS === "web") return;

  const currentHighIds = highPatternIds(patterns);
  if (currentHighIds.length === 0) return;

  // Determine which IDs are genuinely new (not yet notified)
  const notifiedIds = await loadIdSet(NOTIFIED_KEY);
  const newIds = currentHighIds.filter((id) => !notifiedIds.has(id));
  if (newIds.length === 0) return;

  try {
    // Ensure Android notification channel exists
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL, {
        name: "Loopy Muster",
        importance: Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 250, 250, 250],
      });
    }

    const count = newIds.length;
    const body =
      count === 1
        ? "Loopy hat ein neues Muster erkannt. Schau im Gedächtnis nach."
        : `Loopy hat ${count} neue Muster erkannt. Schau im Gedächtnis nach.`;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Loopy hat dich besser kennengelernt",
        body,
        data: { screen: "twin", tab: "memory" },
        ...(Platform.OS === "android" ? { channelId: NOTIFICATION_CHANNEL } : {}),
      },
      trigger: null, // fire immediately (local notification)
    });

    // Mark all new IDs as notified so we don't re-fire on next cold start
    for (const id of newIds) notifiedIds.add(id);
    await saveIdSet(NOTIFIED_KEY, notifiedIds);
  } catch {
    // Notification delivery may fail (no permission, simulator, etc.) — ignore
  }
}
