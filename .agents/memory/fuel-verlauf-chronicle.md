---
name: Fuel Verlauf chronicle (mealPlanLogs + photoUris)
description: How the Fuel pillar's Verlauf chronicle records meals/intakes and why mealPlanLogs must never feed the score.
---

The Fuel pillar Verlauf (History) tab is an *explaining chronicle*, not a score input.
It merges three sources: `foodLogs`, `fuelIntakes`, and `mealPlanLogs`, each row showing
an HH:mm time + date and an expandable deterministic German explanation
(`lib/fuelExplanations.ts` → `buildFuelExplanation`, a discriminated union food/mealPlan/intake).

**`mealPlanLogs` is a chronicle-only record.**
**Why:** the Plan-Tab "Als Mahlzeit loggen" button calls BOTH `onLog` (logMeal → score)
AND `onLogPlan` (addMealPlanLog → Verlauf). If mealPlanLogs also fed the score it would
double-count. So `mealPlanLogs` is deliberately excluded from `applyActionsToDay` /
`feedbackLoop.ts` — score input flows only through the existing logMeal path.
**How to apply:** never add `mealPlanLogs` to computeScore or the feedback loop. New Verlauf
sources that mirror an existing score-bearing logger must be chronicle-only too.

**Hydration cumulative liters** are computed in the Verlauf at render time (sort by at,
accumulate per date) and passed as `IntakeExplanationContext.dayTotalLiters` — not persisted.

**photoUris** on `FoodLog` holds Foto-KI capture data URIs (base64), shown as 80px
thumbnails in the expanded row. Plumbed from PhotoFoodLogger.onLog(food, photoUris).

**Chevron motion:** honor `useReducedMotion` — when reduced, swap chevron-right/down icon
statically (no rotation); otherwise animate rotation via reanimated useSharedValue/withTiming.
