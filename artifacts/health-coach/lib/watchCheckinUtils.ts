// Pure (platform-free) helpers for the Apple Watch Quick Check-in merge.
//
// Kept separate from context/FoodLoopContext.tsx and modules/WidgetBridge so the
// merge logic can be unit-tested without pulling in react-native (which
// esbuild/tsx cannot transform). The Watch only captures two subjective inputs
// (recovery + mood); the phone fills neutral defaults (3) for everything else
// and preserves the other fields of an existing same-day check-in.

import type { DailyCheckin } from "@/lib/types";

/** Subjective inputs captured on the Apple Watch wrist. */
export interface PendingWatchCheckinInput {
  recovery: number; // 1-5 (higher = better)
  mood: number; // 1-5 (higher = better)
  at: number; // ms timestamp
}

/** Neutral default applied to fields the Watch does not capture. */
export const NEUTRAL_CHECKIN_VALUE = 3;

/** Clamp a (possibly noisy) numeric input into the integer 1–5 range. */
export function clampCheckinValue(n: number): number {
  return Math.max(1, Math.min(5, Math.round(n)));
}

/**
 * Merge a pending Watch check-in into today's check-in.
 *
 * - recovery + mood come from the Watch, clamped to 1–5.
 * - soreness/stress/focus/breathwork (and the optional extended dimensions)
 *   are preserved from an existing same-day check-in, or fall back to neutral
 *   defaults when there is none.
 * - The result is always dated `todayDate` so it gates the day rollover.
 *
 * `existing` should be the current check-in only when it already applies to
 * `todayDate`; pass null otherwise (a check-in from a previous day must not
 * leak its fields into today).
 */
export function mergePendingWatchCheckin(
  pending: PendingWatchCheckinInput,
  existing: DailyCheckin | null,
  todayDate: string,
): DailyCheckin {
  const base = existing && existing.date === todayDate ? existing : null;
  const next: DailyCheckin = {
    date: todayDate,
    recovery: clampCheckinValue(pending.recovery),
    soreness: base?.soreness ?? NEUTRAL_CHECKIN_VALUE,
    stress: base?.stress ?? NEUTRAL_CHECKIN_VALUE,
    mood: clampCheckinValue(pending.mood),
    focus: base?.focus ?? NEUTRAL_CHECKIN_VALUE,
    breathwork: base?.breathwork ?? false,
    at: pending.at || Date.now(),
  };
  // Carry forward optional extended dimensions only when an existing same-day
  // check-in supplied them (they stay undefined otherwise for back-compat).
  if (base?.energy !== undefined) next.energy = base.energy;
  if (base?.anxiety !== undefined) next.anxiety = base.anxiety;
  if (base?.sleepQuality !== undefined) next.sleepQuality = base.sleepQuality;
  return next;
}

/**
 * Confirmation flag the Today screen shows after a Watch check-in lands.
 * `scoreBefore` is the Biological Score total snapshotted at apply time; the
 * (rounded) `scoreDelta` is folded in once the deterministic recompute settles.
 */
export interface WatchCheckinFlag {
  at: number;
  scoreBefore: number;
  scoreDelta: number;
}

/**
 * Window (ms) during which the wrist-input delta keeps tracking the recompute.
 * After this the flag is frozen so unrelated later recomputes (a meal log, a
 * completed protocol …) can't retroactively rewrite the Watch check-in delta.
 */
export const WATCH_CHECKIN_DELTA_WINDOW_MS = 8000;

/**
 * Fold a freshly recomputed score total into the Watch check-in flag.
 *
 * Returns the SAME reference when nothing should change (no flag, frozen window,
 * or identical delta) so React state updates stay no-ops; otherwise returns a
 * new flag carrying the rounded `scoreDelta` (including the ±0 case).
 */
export function foldWatchCheckinDelta(
  prev: WatchCheckinFlag | null,
  scoreTotal: number,
  now: number = Date.now(),
): WatchCheckinFlag | null {
  if (!prev) return prev;
  if (now - prev.at > WATCH_CHECKIN_DELTA_WINDOW_MS) return prev;
  const delta = Math.round(scoreTotal - prev.scoreBefore);
  if (delta === prev.scoreDelta) return prev;
  return { ...prev, scoreDelta: delta };
}
