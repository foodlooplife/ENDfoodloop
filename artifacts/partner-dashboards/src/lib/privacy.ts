// FoodLoop Partner — central anonymization / k-anonymity policy.
// Every aggregate shown to a partner must pass through this gate. Cohorts
// below the minimum size are suppressed (their values become null) so no
// partner can ever re-identify an individual from a small group.

/** Minimum cohort size. Groups with fewer members never expose values. */
export const MIN_COHORT_N = 10;

/** True when a cohort of this size must be suppressed. */
export function isSuppressed(members: number): boolean {
  return members < MIN_COHORT_N;
}

/**
 * Gate a single value behind the k-anonymity rule.
 * Returns the value when the cohort is large enough, otherwise null.
 */
export function gate<T>(members: number, value: T): T | null {
  return isSuppressed(members) ? null : value;
}

/**
 * Gate a record of metric values. Every field becomes null when the cohort
 * is too small. Use for cohort rows with several numeric columns.
 */
export function gateMetrics<T extends Record<string, number>>(
  members: number,
  metrics: T,
): { [K in keyof T]: T[K] | null } {
  const out = {} as { [K in keyof T]: T[K] | null };
  const suppressed = isSuppressed(members);
  for (const key of Object.keys(metrics) as (keyof T)[]) {
    out[key] = suppressed ? null : metrics[key];
  }
  return out;
}
