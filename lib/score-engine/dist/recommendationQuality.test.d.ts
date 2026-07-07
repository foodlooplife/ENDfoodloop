/**
 * Recommendation-quality harness (Task #1054).
 *
 * `scoreEngineV2.test.ts` checks the utility formula and guardrails against a
 * single canonical-day fixture. This file instead runs `buildRecommendations`
 * across a *matrix* of representative daily-summary scenarios — the kind of
 * spread real usage produces (baseline, stressed + dieting, overreaching
 * training load, red-flag pattern, low-confidence day, supplement gap) — and
 * asserts every result via `auditRecommendationQuality`.
 *
 * Whenever a new metric/guardrail is added to recommendations.ts, add a
 * scenario here that is expected to exercise it (and, if it gates a
 * guardrail, add its metricKey to `GUARDRAIL_METRIC_KEYS` in
 * recommendationQuality.ts) so a future dead-guardrail bug fails loudly
 * instead of shipping silently.
 *
 * Runner: node --import tsx --test (same convention as scoreEngineV2.test.ts).
 */
export {};
//# sourceMappingURL=recommendationQuality.test.d.ts.map