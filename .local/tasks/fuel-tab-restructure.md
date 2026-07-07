# Fuel Pillar Tab Separation & Insights Tab

## What & Why
The Fuel pillar's five tabs (Übersicht, Plan, Messen, Bibliothek, Verlauf) have several misplaced features: analytical/explanatory content lives in Plan, and there is no dedicated Insights tab at all. This task enforces strict tab responsibility rules, adds a new "Einblicke" (Insights) tab, moves misplaced features into their correct tabs, and documents all assignments in Feature Assignment Notes comments.

## Done looks like
- A new **Einblicke** tab exists in the Fuel pillar navigation, positioned between Plan and Messen.
- **Plan** tab contains only future-oriented content: PredictiveMealFrame, MealPlanner, Chrono-Ernährung, Peri-Workout-Nutrition, Supplement-Intelligenz (recommendations). LoopSuggestionCards are moved out of Track and into Plan as they propose future shop/booking actions.
- **Einblicke** tab contains all explanatory and analytical content: Stoffwechsel-Fingerprint, GutBrainInsightSection, Food-to-Recovery section. It also shows score drivers and macro/micronutrient trend patterns derived from existing logged data — no new data sources.
- **Messen (Track)** tab contains only recording actions: Makro-Tracker, Foto/Barcode/Search logging, Standardmahlzeiten one-tap logging, HydrationTracker, CaffeineTracker, SupplementTracker, GutHealthTracker, WeightTracker, Makro-Aufschlüsselung (today's intake summary), Mikronährstoffe (today's micronutrient summary). LoopSuggestionCards are removed from here.
- **Verlauf** tab is unchanged: chronological log feed with per-entry buildFuelExplanation context (historical context is allowed).
- **Bibliothek** tab is unchanged.
- A `// Feature Assignment Notes` comment block at the top of the FuelFeatures component in `[key].tsx` documents which feature lives in which tab and why each moved item was reassigned.
- No score calculation is touched. No new data is introduced — Einblicke derives entirely from existing `pillarEngines.ts` output and logged intake already in context.
- TypeScript compiles without errors (`pnpm --filter @workspace/health-coach run typecheck`).

## Out of scope
- Redesigning Übersicht tab (stays as-is)
- Adding new analytical metrics or data sources to Einblicke
- Changing any score computation logic
- Changing Bibliothek or Verlauf behavior
- Other pillars (Move, Recover, Mind) — Fuel only

## Steps
1. **Add Einblicke tab to navigation** — Insert the "Einblicke" tab entry into the Fuel pillar tab strip in `[key].tsx`, positioned between Plan and Messen. Wire it to a new `FuelInsightsTab` render path within `FuelFeatures` (add `view="insights"` branch).

2. **Move analytical sections from Plan → Einblicke** — In the `view="plan"` branch of `FuelFeatures`, remove `Stoffwechsel-Fingerprint` (FeatureSection), `GutBrainInsightSection`, and `Food-to-Recovery` (FeatureSection). Render all three in the new `view="insights"` branch instead. Pass the same `history`/`metrics` props they already receive.

3. **Move LoopSuggestionCards from Track → Plan** — Remove the `<LoopSuggestionCards pillarKey={pk} />` call from the Messen (Track) tab render. Place it at the top of the Plan tab render, above `GuidedProtocols`, since it proposes future shop/booking actions.

4. **Build the Einblicke tab body** — In the `view="insights"` FuelFeatures branch, compose the three moved sections plus a brief score driver summary card (reuse existing `buildFuelExplanation` logic or the weakest-driver data already on `FuelPillarContent`) to give the tab meaningful content from day one. Keep monochrome/glass styling consistent with other FeatureSections.

5. **Add Feature Assignment Notes comment block** — At the top of the `FuelFeatures` component definition, add a `// Feature Assignment Notes` comment block that lists every feature, its tab, and a one-line reason. Mark each moved item with `// MOVED from <old tab>` inline at its render site.

6. **Typecheck and verify** — Run `pnpm --filter @workspace/health-coach run typecheck` and confirm zero new errors. Confirm Standardmahlzeiten (Task #6, if merged) still live in Track and are not affected by the restructure.

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/lib/fuelExplanations.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
