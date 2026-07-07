# Score Integrity Test Suite

## What & Why
The Biological Score is the core value proposition of FoodLoop. Three gaps currently allow silent regressions:

1. **No `computeScore` snapshot** — pillar weights (Recover 35 / Move 25 / Fuel 25 / Mind 15), the EWMA alpha, or the z-score factor could change and no test would catch it. Only the field-contract tests exist today, not output-value stability.
2. **No server/app parity test** — the score runs on two paths (app demo via `lib/scoreEngine.ts` and api-server via `@workspace/score-engine` + `summaryToDayMetrics`). A drift in `summaryToDayMetrics`'s neutral-baseline mapping would silently diverge the two.
3. **FuelIntake fold-in gaps** — `applyActionsToDay` has basic meal/food-log tests but the hydration → `hydration`, supplement → `supplementAdherence`, and caffeine-only (info-only, score-neutral) paths may not be explicitly asserted to keep the score impact honest.

This task adds the missing locked assertions so any future edit to the score engine or feedback loop immediately fails a test before users see a broken score.

## Done looks like
- A `computeScore` snapshot test in `@workspace/score-engine` (or alongside the existing `feedbackLoop.test.ts`) takes a fully-specified canonical `DayMetrics` + a seeded 28-day history and asserts the exact `totalScore`, each pillar score, the category string, and the top driver key. The test fails if any weight, EWMA alpha, or scoring formula changes.
- A pillar-weight contract test asserts: each pillar weight sum equals 1.0 (±0.001), the four pillar weights sum to 1.0, and no metric weight is negative.
- A server/app parity test in `artifacts/api-server` feeds a fully-populated `DailyHealthSummary` through `summaryToDayMetrics` → `computeScore` (server path) and then builds the identical effective `DayMetrics` manually → `computeScore` (app path), asserting `totalScore` is identical (no tolerance).
- An expanded `feedbackLoop.test.ts` section explicitly covers: hydration `FuelIntake` adds to `day.hydration`, supplement `FuelIntake` increments `supplementAdherence` (clamped to 1.0), caffeine `FuelIntake` does NOT change any score-affecting metric, and combined multi-type intakes on the same day accumulate correctly.
- All new tests run under the existing test runners (`node --import tsx --test` for health-coach, `vitest` for api-server) — no new test infrastructure needed.
- `pnpm run typecheck` passes after the changes.

## Out of scope
- Changes to the score formula, weights, or feedback loop logic itself.
- UI changes.
- New test infrastructure or CI configuration changes (use what exists).

## Steps
1. **`computeScore` snapshot + weight contract** — In `lib/score-engine` (or `artifacts/health-coach/lib/`), add a test file that builds a canonical `DayMetrics` + seeded 28-day history, calls `computeScore`, and asserts exact `totalScore`, each pillar score, category, and top driver. Add a separate weight-sum assertion that reads the metric configs from the engine and verifies they sum to 1.0 per pillar.

2. **FuelIntake fold-in coverage** — Extend `artifacts/health-coach/lib/feedbackLoop.test.ts` with explicit cases for hydration intake (→ `hydration`), supplement intake (→ `supplementAdherence` clamped), caffeine intake (score-neutral: neither `hydration` nor `supplementAdherence` nor any other metric changes), and a combined day with all three types.

3. **Server/app parity test** — In `artifacts/api-server/src/lib/health/`, add a test that produces a `DailyHealthSummary` with all wearable fields set, maps it via `summaryToDayMetrics`, then calls the shared `computeScore` from `@workspace/score-engine`. Separately construct the equivalent `DayMetrics` directly (bypassing `summaryToDayMetrics`) and assert the two `totalScore` values are exactly equal. This locks in that the server mapping never drifts from the app's direct usage.

## Relevant files
- `lib/score-engine/src/scoreEngine.ts`
- `lib/score-engine/src/types.ts`
- `lib/score-engine/src/index.ts`
- `artifacts/health-coach/lib/feedbackLoop.ts`
- `artifacts/health-coach/lib/feedbackLoop.test.ts`
- `artifacts/api-server/src/lib/health/score.test.ts`
- `artifacts/api-server/src/lib/health/score.ts`
