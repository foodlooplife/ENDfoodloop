---
name: Server-side Biological Score pipeline
description: How FoodLoop's deterministic score moved server-side and why app+server never drift.
---

# Server-side health-import + score pipeline (FoodLoop)

The deterministic Biological Score runs in BOTH the Expo app and the api-server
off the SAME shared lib `@workspace/score-engine` (scoreEngine + recommendations
+ types). App files re-export from the lib; the server imports it directly. This
is the reason the score never drifts between offline-demo and signed-in paths —
never fork the scoring math into a server-only copy.

## Pipeline shape
raw → `raw_health_data`, normalized → `health_metrics`, aggregated →
`daily_health_summary` → `scores` → `recommendations`. Health routes mounted at
`/health` (requireAuth). Sensitive ops are consent-gated: `wearable_sync` for
connect/disconnect/sync, `health_metrics` for import/metrics/summary/scores/recs.

## Non-obvious decisions
- **Neutral baselines for non-wearable fields.** `summaryToDayMetrics` fills
  fields a wearable can't supply with neutral baselines so the engine stays
  deterministic on partial imports — don't treat missing metrics as zeros.
- **History contract still holds server-side**: `computeScore(today, priorDays)`
  takes history EXCLUDING today; the server slices accordingly.
- **No unique (userId,provider)** on `health_connections` → manual upsert.
  `daily_health_summary` + `scores` have a user_date unique → onConflictDoUpdate.

## Codegen date-coercion gotcha
Orval generates body/param schemas that COERCE `date`/`date-time` strings into JS
`Date` objects (orval `useDates`). On the server, convert back before using as a
SQL text day key: `value.toISOString().slice(0,10)`, and wrap `req.params.date`
in `String()`. A raw `Date` leaking into a `date` text column is the usual cause
of mismatched/empty summary lookups.

## App consumption
`hooks/useServerScore.ts` mirrors `usePrivacyCenter` — generated React-Query
hooks (`useGetScoreExplanation`/`useListScoreHistory`/`useListRecommendationsToday`,
`enabled = !!isSignedIn`, `queryKey` REQUIRED on every read hook) with an offline
demo fallback from FoodLoopContext (same engine). score-detail shows a Quelle
badge (Live-Daten vs Demo) and prefers server total/confidence when signed in.
