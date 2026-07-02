// Pure helper for the manual sleep-entry override.
//
// FoodLoopContext's `today` useMemo replaces the seeded `sleepDuration` with
// the user's manually logged night whenever a SleepLog exists for today's
// date. The math lives here (no React, no react-native imports) so the
// regression test in `sleepOverride.test.ts` can exercise the exact
// production code path with node:test.

import type { DayMetrics, SleepLog } from "./types";

/**
 * Total sleep minutes represented by a manual sleep entry:
 * night duration (bedtime → wake, wrapping past midnight) plus nap minutes.
 */
export function sleepLogTotalMinutes(log: SleepLog): number {
  const bed = log.bedtimeHour * 60 + log.bedtimeMinute;
  const wake = log.wakeHour * 60 + log.wakeMinute;
  const nightMin = wake > bed ? wake - bed : 1440 - bed + wake;
  return nightMin + log.napMinutes;
}

/**
 * If the user manually entered last night's sleep, override `sleepDuration`
 * so the Recover score uses the real measurement instead of the seeded demo
 * value. Most-recent entry for today's date wins; other dates are ignored.
 * Returns `day` unchanged (same reference) when no entry matches.
 */
export function applySleepLogOverride(
  day: DayMetrics,
  sleepLogs: SleepLog[],
): DayMetrics {
  const todaySleepLog = sleepLogs
    .filter((s) => s.date === day.date)
    .sort((a, b) => b.at - a.at)[0];
  if (!todaySleepLog) return day;
  return { ...day, sleepDuration: sleepLogTotalMinutes(todaySleepLog) };
}
