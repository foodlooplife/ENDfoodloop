# Life Score Trends, Lab Impact & Chart Reliability

## What & Why
Users can see today's Life Score but can't see how it trended over time, which daily actions caused lab trends to shift, or whether the charts on score-detail and pillar screens are actually rendering correctly. This task adds the trend charts, action-to-lab attribution, chart regression tests, and makes the pillar test suite run automatically.

## Done looks like
- **Life Score trend chart (#102):** a 7-day and 30-day trend chart on the Score tab shows the Biological Score plus each sub-score (Consistency, Lifestyle, Social) as separate sparklines; switches between ranges with a segmented control; monochrome, uses the shared `MetricCorridor`/viz pattern.
- **Lab action attribution (#93):** on the Score-Verlauf / lab detail screen, each lab metric card shows which of today's logged actions most influenced the trend (e.g. "Protein +40 g → HbA1c improving"); deterministic, derived from `feedbackLoop` effect map.
- **Lab → pillar link validation (#94):** every lab metric key in the lab engine maps to a valid `PillarKey`; a test asserts no lab metric has an undefined or misspelled pillar reference (catches broken links before they ship as blank or crashing cards).
- **Chart regression test (#95):** snapshot/structural tests assert that the Score-Verlauf and each pillar's chart screen renders the expected number of data points and metric corridors for a known 28-day demo dataset; a missing or duplicated data point fails the test.
- **Pillar tests run automatically (#7):** a `validation` step (per the validation skill) is registered for `node --import tsx --test artifacts/health-coach/lib/pillarEngines.test.ts` so the suite runs on demand and can be added to any CI check.
- `pnpm --filter @workspace/health-coach run typecheck` passes.

## Out of scope
- LLM-generated lab explanations.
- Real blood-lab integration (existing demo data used).
- Changes to the score formula.

## Steps
1. **Life Score trend chart (#102)** — build a `LifeScoreTrendChart` component (7/30-day, segmented control) on the Score tab using the shared `MetricCorridor` viz primitives; seeded demo data gives stable sparklines.
2. **Lab action attribution (#93)** — add an `attributeLabTrend(lab, dayActions)` helper that maps `DayActions` effects to the lab metric's direction; render the top attribution line on each lab card.
3. **Lab → pillar link test (#94)** — enumerate all lab metric keys and assert each maps to a valid `PillarKey`; run under the existing node test runner.
4. **Chart regression tests (#95)** — structural tests render the score-detail and pillar chart components with the 28-day demo dataset and assert expected point counts and metric keys.
5. **Pillar test validation step (#7)** — register the pillar engine test command as a named validation step so it is always one command away and easily added to CI.

## Relevant files
- `artifacts/health-coach/lib/lifeScore.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/pillarEngines.test.ts`
- `artifacts/health-coach/lib/feedbackLoop.ts`
- `artifacts/health-coach/app/score-detail.tsx`
- `lib/score-engine/src/scoreEngine.ts`
