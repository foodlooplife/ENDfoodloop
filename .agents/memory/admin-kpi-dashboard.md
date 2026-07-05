---
name: Admin KPI dashboard (Kap. 17)
description: Core-Engine KPI dashboard design decisions — data sources, honest proxy limitations, cohort suppression.
---

The Kap. 17 admin KPI dashboard (`GET /admin/kpis`, `artifacts/admin-dashboard/src/pages/kpis.tsx`) is a pure aggregation layer over data already written for other reasons — no new raw data collection, no A/B infra.

**Data coverage per pillar is an honest proxy, not real tracking.** Recover/Move come from real wearable columns in `daily_health_summary` (hrv/restingHr/sleepDuration, steps/exerciseMinutes/trainingLoad). Fuel/Mind have no server-side tracking tables at all (Fuel/Mind logging is client-local AsyncStorage per replit.md) — their "coverage" is a documented proxy: Fuel = weight/bodyFat (body composition), Mind = stressIndex/recoveryIndex.

**Why:** Silently treating a wearable proxy as if it measured real nutrition/mindfulness adherence would be misleading to admins reading the dashboard. The UI explicitly states this limitation under the pillar-coverage card.

**How to apply:** If real Fuel/Mind tracking ever moves server-side (e.g. a synced nutrition log table), update `PILLAR_COLUMNS` in `kpis.ts` and remove the proxy disclaimer — don't just add more proxy columns.

**Score Stability heuristic:** an "unexpected jump" = |Δscore| > 15 while the day-to-day daily-summary signals (hrv, restingHr, sleep, steps, exerciseMinutes, trainingLoad) changed less than 8% relative — i.e., the score moved a lot with nothing observable to justify it. Missing summary on either side of the transition is *not* counted as stable (can't rule out a real change), so it's excluded from the "unexpected" bucket, not counted for it.

**Cohort suppression reuses `/admin/overview`'s MIN_COHORT_N=10 pattern** — filtering by `users.entitlement` (free/athlete/longevity). Cohort `"all"` is never suppressed; any specific tier below n=10 returns `suppressed: true` with zeroed/null KPI values rather than 4xx, so the UI can render a calm "not enough users" message instead of an error state.

**Multi-user aggregation pitfalls (caught in code review, now fixed):**
- Data Coverage's denominator is **user-days** (`totalDays * cohortSize`), not just `totalDays` — dividing by day-count alone lets a >1-user cohort report over 100% coverage.
- Score Stability transitions must be computed **per userId**, never across a date-sorted list of all users' scores mixed together — otherwise two unrelated users' same-day rows look like one wild day-to-day jump.
- Export/Delete-SLA compliance must respect the selected 7/30/90-day window (filtered on `resolvedAt`) — it's easy to wire the window filter into Data/Score/Recommendation queries and forget Safety.
- Next-Day Recovery Delta must explicitly re-derive its `recovery_protocol`/`plan_adjustment` scope from the recommendation's `inputMetricsJson.kind` (via `isOutcomeTrackedKind`) rather than trusting that every non-null `outcomeDelta` it receives is already scoped — don't rely on an upstream writer's discipline as the only enforcement of a documented contract.
