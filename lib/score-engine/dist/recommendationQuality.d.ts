import { Recommendation, ScoreResult } from "./types";
/**
 * Metric keys that guardrail logic in recommendations.ts (`passesGuardrails`,
 * `redFlagRecommendation`) branches on. Kept here (rather than only inline in
 * recommendations.ts) so the quality harness can audit them without needing
 * to export private guardrail internals.
 */
export declare const GUARDRAIL_METRIC_KEYS: readonly ["load_balance", "acwr", "calorie_consistency"];
export interface QualityAnomaly {
    code: "dead_guardrail" | "spam_cap_violated" | "zero_utility" | "missing_supplement_disclaimer" | "empty_action_text";
    detail: string;
}
/**
 * Runs the invariant checks a single (score, recommendations) pair must
 * satisfy. Call once per representative daily-summary scenario.
 */
export declare function auditRecommendationQuality(score: ScoreResult, recs: Recommendation[]): QualityAnomaly[];
export declare function formatAnomalies(scenario: string, anomalies: QualityAnomaly[]): string;
//# sourceMappingURL=recommendationQuality.d.ts.map