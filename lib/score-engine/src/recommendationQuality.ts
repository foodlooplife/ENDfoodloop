// Recommendation-quality harness (Task #1054).
//
// The utility formula and guardrail filters (Kap. 11) are only validated
// against synthetic canonical-day fixtures in scoreEngineV2.test.ts. This
// module runs `buildRecommendations` against a representative *matrix* of
// daily-summary scenarios and flags anomalies that a single fixture would
// never surface — e.g. a guardrail referencing a metricKey whose driver never
// actually carries a `recommendedAction` (so the guardrail branch is dead
// code, as happened with `calorie_consistency` before it was added to the
// `actions` map in scoreEngine.ts).
//
// Whenever a new metric/guardrail/recommendation kind is added, extend
// `GUARDRAIL_METRIC_KEYS` (if it gates a guardrail) and add a scenario in
// `recommendationQuality.test.ts` that is expected to exercise it.

import { Recommendation, ScoreResult } from "./types";

/**
 * Metric keys that guardrail logic in recommendations.ts (`passesGuardrails`,
 * `redFlagRecommendation`) branches on. Kept here (rather than only inline in
 * recommendations.ts) so the quality harness can audit them without needing
 * to export private guardrail internals.
 */
export const GUARDRAIL_METRIC_KEYS = ["load_balance", "acwr", "calorie_consistency"] as const;

export interface QualityAnomaly {
  code:
    | "dead_guardrail"
    | "spam_cap_violated"
    | "zero_utility"
    | "missing_supplement_disclaimer"
    | "empty_action_text";
  detail: string;
}

/**
 * Runs the invariant checks a single (score, recommendations) pair must
 * satisfy. Call once per representative daily-summary scenario.
 */
export function auditRecommendationQuality(
  score: ScoreResult,
  recs: Recommendation[],
): QualityAnomaly[] {
  const anomalies: QualityAnomaly[] = [];

  for (const key of GUARDRAIL_METRIC_KEYS) {
    const driver = score.drivers.find((d) => d.metricKey === key && d.direction === "negative");
    if (driver && !driver.recommendedAction) {
      anomalies.push({
        code: "dead_guardrail",
        detail:
          `metricKey "${key}" is referenced by a guardrail in recommendations.ts but its ` +
          `negative driver has no recommendedAction — extractDrivers() is missing an ` +
          `entry for it in the "actions" map, so the driver is filtered out before the ` +
          `guardrail can ever run against it.`,
      });
    }
  }

  const nonMedical = recs.filter((r) => r.kind !== "medical_referral");
  if (nonMedical.length > 3) {
    anomalies.push({
      code: "spam_cap_violated",
      detail: `${nonMedical.length} non-medical recommendations returned for ${score.date}, expected <= 3 (Kap. 11 no-spam rule).`,
    });
  }

  for (const r of recs) {
    if (r.utility.score <= 0) {
      anomalies.push({
        code: "zero_utility",
        detail:
          `Recommendation "${r.id}" has utility.score <= 0 ` +
          `(impact=${r.utility.impact}, urgency=${r.utility.urgency}, feasibility=${r.utility.feasibility}, ` +
          `safety=${r.utility.safety}, confidence=${r.utility.confidence}, friction=${r.utility.friction}).`,
      });
    }
  }

  for (const r of recs) {
    const looksLikeSupplement = r.id.includes("micro_supplement") || r.pillar === "fuel" && /supplement/i.test(r.title + r.reason);
    if (looksLikeSupplement && !r.supplementDisclaimer) {
      anomalies.push({
        code: "missing_supplement_disclaimer",
        detail: `Recommendation "${r.id}" looks supplement-related but carries no supplementDisclaimer.`,
      });
    }
  }

  for (const r of recs) {
    if (!r.whatExactly?.trim() || !r.reason?.trim() || !r.whyNow?.trim()) {
      anomalies.push({
        code: "empty_action_text",
        detail: `Recommendation "${r.id}" is missing whatExactly/reason/whyNow text.`,
      });
    }
  }

  return anomalies;
}

export function formatAnomalies(scenario: string, anomalies: QualityAnomaly[]): string {
  return anomalies.map((a) => `[${scenario}] (${a.code}) ${a.detail}`).join("\n");
}
