---
name: Clinical data consent must gate every ingestion path
description: CGM/lab/EKG data needs clinical_data consent enforced on every route that can write it, not just OAuth connect/callback; deletion must also purge derived data.
---

FoodLoop's `clinical_data` consent (Privacy Center block M) originally was only
checked in the Dexcom/Abbott OAuth URL and callback routes. `POST
/api/health/import`, `POST /api/health/wearable-sync`, and the public
OAuth demo-connect fallback could all write CGM glucose (or any sample that
normalizes to a clinical canonical metric) while only holding the base
`health_metrics`/`wearable_sync` consent.

**Why:** any endpoint that can persist into `health_metrics` /
`daily_health_summary` for a clinical metric is an ingestion path and must
independently re-check the stricter consent — checking it once at
connect-time is not enough because sync/import routes are called repeatedly
and consent can be revoked in between.

**How to apply:** `containsClinicalData(samples)` in
`artifacts/api-server/src/lib/health/normalize.ts` detects clinical canonical
metrics (blood_glucose, lab_*, ekg_resting_hr) regardless of the declared
`provider` string. Gate on `CGM_PROVIDERS.has(provider) ||
containsClinicalData(samples)` (or a provider-only check where samples always
come from a known live connection, e.g. wearable-sync) before writing. Any
new CGM/lab-adjacent ingestion route must do the same.

Separately: deleting a user-visible record that was also normalized into the
canonical health pipeline (e.g. `clinical_lab_entries` -> `health_metrics` ->
`daily_health_summary` -> scores) must delete the derived rows too and
re-aggregate/recompute — deleting only the visible row leaves the value alive
downstream. Match the derived `health_metrics` row by
(userId, provider, canonicalMetricFor(metricKey), the same deterministic
startTime used at insert time).
