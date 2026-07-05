---
name: Model/policy versioning & outcome-feedback loop
description: Kap.12 design — version stamps on Score/Recommendation rows, outcome_feedback table, and outcome_delta scope rules.
---

Every persisted `scores` and `recommendations` row carries 6 nullable version
fields, stamped from a single `CURRENT_MODEL_VERSIONS` constant
(`lib/score-engine/src/versions.ts`) at write time. Bumping any pillar/score
weighting, recommendation logic, or safety-cap version means bumping that
constant — never hand-edit version fields at call sites.

**Why:** without a single source of truth, different write paths (score
upsert vs. recommendation insert) would drift out of sync on which model
version produced which row, making later "was this row produced by the old
or new weights" queries unreliable.

`outcome_feedback` is **one row per recommendation** (unique constraint),
upserted incrementally across three independent concerns that land at
different times: adherence/subjective effect (user submits any time),
safety status/note (abort/red-flag, same submit endpoint), and
`outcome_delta` (computed lazily, only once day t+1's `daily_health_summary`
row exists).

`outcome_delta` is **only computed for `recovery_protocol` and
`plan_adjustment` recommendation kinds** — never for fuel/mind/etc. It
reuses the recommendation's `metricKey` (persisted explicitly on the
recommendation, not re-derived from the `engineId` prefix at read time) and
compares day t+1's actual metric value against the same prior-baseline-mean
convention the score engine already uses for that metric — it does not
introduce a second baseline model.

**How to apply:** when adding a new recommendation kind that should track
biometric outcomes, add it to `OUTCOME_TRACKED_METRICS`/`isOutcomeTrackedKind`
in `lib/score-engine/src/outcomeDelta.ts`, not by special-casing the route.
DB-touching outcome-feedback functions (`submitOutcomeFeedback`,
`computeAndStoreOutcomeDelta`) are tested with an in-memory fake-db `vi.mock`
on `@workspace/db` (see `outcomeFeedback.test.ts`) rather than a route-level
supertest, since they don't depend on consent/audit routing.

**User-facing "what changed" note:** the version fields now surface a subtle
note to users. `GET /scores/model-changes` (consent-gated `health_metrics`)
returns `{changed, effectiveDate, changedStages}` by diffing the newest score
row's version set against the previous *distinct* one. The diff logic lives in
the DB-free `modelVersionChange.ts` (pure `deriveModelVersionChange`, unit-
tested via node:test — excluded from vitest + added to the tsx test script) so
`score.ts` only does the DB read. App renders it on `score-detail.tsx` via
`components/ModelUpdateNote.tsx`; dismissal is keyed to the change signature
(effectiveDate + sorted stages) in AsyncStorage so a later update re-surfaces.
Rows with all-null versions (pre-migration) are skipped, never counted as a
change. It is read-only — never recomputes the score.
