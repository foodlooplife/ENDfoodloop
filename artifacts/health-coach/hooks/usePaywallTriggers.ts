/**
 * Paywall trigger guard — controls when contextual upgrade invitations fire.
 *
 * Rules (per task spec):
 * - Never fires when the user is Athlete or Longevity tier.
 * - Each trigger key fires at most once per app session (in-memory guard).
 * - After dismissal ("Später"), the trigger is suppressed for 7 days (AsyncStorage).
 *
 * Usage pattern in a component:
 *   const { shouldShowPaywallTrigger, markPaywallShown, markPaywallDismissed } = usePaywallTriggers();
 *
 *   // On mount (or event):
 *   if (shouldShowPaywallTrigger('score_trend')) {
 *     setVisible(true);
 *     markPaywallShown('score_trend');   // prevents showing again this session
 *   }
 *
 *   // On dismiss:
 *   markPaywallDismissed('score_trend'); // sets 7-day cooldown in AsyncStorage
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";

import { useEntitlement } from "@/hooks/useEntitlement";

const STORAGE_KEY = "foodloop_paywall_triggers_v1";
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export type PaywallTriggerKey =
  | "score_trend"
  | "coach_limit"
  | "protocol_complete";

type CooldownMap = Record<string, number>;

// Module-level Set: each key fires at most once per app session across all component instances.
const sessionShown = new Set<PaywallTriggerKey>();

export function usePaywallTriggers() {
  const { status } = useEntitlement();
  const [cooldowns, setCooldowns] = useState<CooldownMap>({});
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          try {
            setCooldowns(JSON.parse(raw) as CooldownMap);
          } catch {
            // corrupt data — start fresh
          }
        }
      })
      .catch(() => {});
  }, []);

  const isPremium = status === "athlete" || status === "longevity";

  /**
   * Returns true if the trigger should fire.
   * This is a pure read — it does NOT mark the trigger as shown.
   */
  const shouldShowPaywallTrigger = useCallback(
    (key: PaywallTriggerKey): boolean => {
      if (isPremium) return false;
      if (sessionShown.has(key)) return false;
      const until = cooldowns[key] ?? 0;
      if (Date.now() < until) return false;
      return true;
    },
    [isPremium, cooldowns],
  );

  /**
   * Call when the trigger is displayed.
   * Adds the key to the in-memory session set so it doesn't fire again
   * within the same app session (even after a route change).
   */
  const markPaywallShown = useCallback((key: PaywallTriggerKey) => {
    sessionShown.add(key);
  }, []);

  /**
   * Call when the user dismisses the trigger ("Später") or taps the CTA.
   * Sets a 7-day cooldown in AsyncStorage so the trigger won't fire again soon.
   */
  const markPaywallDismissed = useCallback(
    (key: PaywallTriggerKey) => {
      const next: CooldownMap = {
        ...cooldowns,
        [key]: Date.now() + COOLDOWN_MS,
      };
      setCooldowns(next);
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
    },
    [cooldowns],
  );

  return { shouldShowPaywallTrigger, markPaywallShown, markPaywallDismissed };
}
