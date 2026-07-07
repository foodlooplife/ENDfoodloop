# Unified FoodLoop Score

## What & Why
Merge the "Life Score" and "Biological Score" into one single score. The math already exists in `LIFE_COMPONENT_WEIGHTS` (7 components summing to 100%) — the two-tier presentation is what gets removed. Users see one number, one ring, one breakdown with all 7 components directly visible.

## Done looks like
- The app shows exactly **one score** (name: "FoodLoop Score" or keep "Score") everywhere — no separate "Biological Score" panel or "Life Score" label
- Score breakdown shows all 7 components directly: Recover, Move, Fuel, Mind, Consistency, Lifestyle, Social — with their weights adding to 100%
- The score-detail screen drops the "Biological Score (80%) + Sub-scores (20%)" two-tier explanation in favour of a flat 7-component bar
- The trend chart shows one series, not two
- The Coach context references one score (no distinction between "bio" and "life")
- The server stores and returns the unified value under a single field; the DB column can remain `biologicalScore` internally but the API response exposes it as `score`
- All existing pillar/score tests remain green; a new weight-sum guard confirms all 7 weights still sum to 1.0

## Out of scope
- Changing the actual weights (they stay as defined in `LIFE_COMPONENT_WEIGHTS`)
- Removing or restructuring the 4 pillars themselves — they remain the 4 primary sections of the app
- Any UI redesign beyond collapsing the two-tier score concept

## Steps
1. **Rename & flatten types** — In `lib/types.ts`, remove or alias `LifeScoreResult` so it has a single top-level `score` field and a flat `components` array (7 entries). Keep `ScoreResult` only as an internal intermediate type.

2. **Simplify `lifeScore.ts`** — Remove the `PILLAR_SHARE`/sub-score split framing; expose a single `computeUnifiedScore(history, signals)` that returns the flat result. Keep `LIFE_COMPONENT_WEIGHTS` as the sole weight source. Rename the file or export alias so callers don't break.

3. **Update `FoodLoopContext.tsx`** — Replace `lifeScore` + `biologicalScore` memos with a single `score` memo; remove `lifeScoreSeries` duplication (one series only).

4. **Update Today (Home) screen** — Show only one headline number. Remove the sub-score row (Consistency/Lifestyle/Social) as separate secondary metrics; they are now part of the single score breakdown.

5. **Update score-detail screen** — Replace the two-ring / two-tier breakdown with a single ring and a flat 7-component contribution bar. Replace the "Why this score?" copy to explain all 7 components directly. Remove the dual trend chart series (one line only).

6. **Update Coach context** — In `lib/coach.ts`, replace any `biologicalScore` / `lifeScore` distinction with a single `score` value. Update suggested questions and LLM prompt template accordingly.

7. **Update server & API response** — In `artifacts/api-server/src/lib/health/score.ts` and `useServerScore.ts`, align the returned shape to the unified score. The DB column `biologicalScore` can stay as-is internally; just map it at the response layer.

8. **Tests** — Add/update a weight-sum guard (all 7 component weights === 1.0); verify existing pillar tests still pass; remove any test asserting the old two-tier split.

## Relevant files
- `artifacts/health-coach/lib/lifeScore.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/hooks/useServerScore.ts`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/score-detail.tsx`
- `artifacts/api-server/src/lib/health/score.ts`
- `lib/db/src/schema/scores.ts`
