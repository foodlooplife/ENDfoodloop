# Fuel: Meal Favorites, Nutrition Goals & Score Reliability

## What & Why
The Fuel tracker lacks two essentials: users can't save meals for reuse (forcing them to re-search the same foods daily), and nutrition goals are hard-coded instead of personalised. A re-logged favourite also has no test confirming it actually moves the score.

## Done looks like
- **Save & reuse meal favourites (#6/#37):** any logged meal or food-search result can be starred as a favourite; the Fuel tracker's logging sheet shows a "Meine Favoriten" section above search results; tapping a favourite pre-fills the log form.
- **Tweak before re-logging (#51):** tapping a favourite opens a pre-filled sheet where users can adjust servings, swap meal type, or edit macros before confirming — the original favourite is never mutated.
- **Nutrition goal personalisation (#43):** a "Ziele anpassen" screen (reachable from Fuel pillar → Settings) lets users set protein target (g), calorie target (kcal), and hydration goal (L); stored in `HealthProfile` via `mergeHealthProfile`; the score engine reads from `proteinTarget` / `calorieTarget` which now come from profile instead of hard-coded defaults.
- **Re-log moves Fuel score (#52):** a regression test logs a favourite meal via `applyActionsToDay`, runs `computeScore`, and asserts the Fuel pillar score is higher than the baseline with no meal — confirming the fold-in path is intact end-to-end.
- `pnpm --filter @workspace/health-coach run typecheck` passes.

## Out of scope
- Recipe builder / ingredient-level nutrition tracking.
- AI meal suggestions.
- Syncing nutrition data to wearables.

## Steps
1. **Favourites data model & storage (#6/#37)** — add `favoriteMeals: LoggedMeal[]` to context (persisted in AsyncStorage); add star/unstar action; show "Meine Favoriten" section in the food-log sheet above search.
2. **Tweak-before-log sheet (#51)** — when tapping a favourite, open a pre-filled edit sheet; on confirm, create a new `LoggedMeal` (different id, current date) so the favourite is never mutated.
3. **Nutrition goal settings screen (#43)** — build the goal settings UI in the Fuel pillar; wire protein/calorie/hydration targets into `HealthProfile` via `mergeHealthProfile`; update `applyActionsToDay` / score inputs to read from profile targets.
4. **Re-log → score regression test (#52)** — test that `applyActionsToDay` with a re-logged `LoggedMeal` (from favourites) correctly accumulates protein/fiber/calories and raises the Fuel pillar score vs. the no-meal baseline.

## Relevant files
- `artifacts/health-coach/lib/feedbackLoop.ts`
- `artifacts/health-coach/lib/feedbackLoop.test.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/pillar/[key].tsx`
