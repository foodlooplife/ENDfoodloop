import { DayMetrics, PillarKey } from "./types";
export interface OutcomeTrackedMetricConfig {
    pillar: Extract<PillarKey, "recover" | "move">;
    label: string;
    higherIsBetter: boolean;
    extract: (d: DayMetrics) => number;
}
/**
 * Metric keys eligible for outcome-delta tracking (Kap. 12 step 3 scope:
 * Recovery Protocol + Move-Anpassung only). Keys mirror the metricKey
 * vocabulary already used in recommendations.ts (EFFORT_BY_METRIC / WHAT_EXACTLY).
 */
export declare const OUTCOME_TRACKED_METRICS: Record<string, OutcomeTrackedMetricConfig>;
/** True for the recommendation kinds Kap. 12 step 3 targets. */
export declare function isOutcomeTrackedKind(kind: "recovery_protocol" | "plan_adjustment" | string): boolean;
export interface OutcomeDeltaResult {
    metricKey: string;
    expectedBaseline: number;
    actualValue: number;
    /** Positive = better than the deterministic no-action expectation. */
    delta: number;
}
/**
 * Pure, deterministic outcome-delta computation.
 *
 * @param metricKey            One of OUTCOME_TRACKED_METRICS' keys.
 * @param baselineHistory      The SAME prior-day history window used to score
 *                             day t (excludes t and t+1) — i.e. what the
 *                             engine already treats as "expected without action".
 * @param nextDay               Day t+1's actual metrics.
 */
export declare function computeOutcomeDelta(metricKey: string, baselineHistory: DayMetrics[], nextDay: DayMetrics): OutcomeDeltaResult | null;
//# sourceMappingURL=outcomeDelta.d.ts.map