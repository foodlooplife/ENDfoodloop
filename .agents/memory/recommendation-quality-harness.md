---
name: Recommendation quality harness
description: How the score-engine recommendation-quality check works and when to extend it for new metrics/guardrails.
---

`lib/score-engine/src/recommendationQuality.ts` audits `buildRecommendations()`
output against a matrix of representative daily-summary scenarios
(`recommendationQuality.test.ts`), not just one canonical-day fixture.

Checks per (score, recs) pair: any guardrail-referenced metricKey whose
negative driver lacks `recommendedAction` (dead guardrail — this is exactly
how the `calorie_consistency` bug shipped silently: the guardrail branched on
a metricKey that `extractDrivers()`'s `actions` map didn't cover, so the
driver was filtered out before the guardrail ever ran), more than 3
non-medical recs, zero-utility recs, missing supplement disclaimers, and
empty action-card text.

**Why:** running the same checks against a *spread* of scenarios (stressed
dieting, overreaching load, red-flag pattern, sparse data, many small
negatives at once) surfaced a real bug this harness was built to catch: weak
low-confidence drivers produced `utility.score <= 0` (friction outweighing
the product term) yet still occupied one of the 3 no-spam slots. Fixed by
filtering `priority > 0` before the top-3 slice in `buildRecommendations`.

**How to apply:** whenever a new metric/guardrail is added to
`recommendations.ts`, add its metricKey to `GUARDRAIL_METRIC_KEYS` (if it
gates a guardrail) and add a scenario in `recommendationQuality.test.ts` that
is expected to exercise it, so a future dead-guardrail regression fails loudly
instead of shipping silently.

**Real-data companion:** `scripts/src/check-recommendation-quality.ts`
(`pnpm --filter @workspace/scripts run check:recommendation-quality`) runs the
same `auditRecommendationQuality` against real logged `daily_health_summary`
rows instead of synthetic fixtures — read-only, ad hoc, exit 1 on anomalies.
It duplicates the api-server's `summaryToDayMetrics` mapping (scripts can't
import from an artifact); keep the two in sync when the server mapping changes.
