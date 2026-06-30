// FoodLoop barcode → food-log mapping (pure, no React Native imports).
//
// The unified camera's barcode path turns a scanned product (ExternalFood) into
// a FoodLog through the SAME context logger the Biological Score and rewards
// depend on. The two pure steps below are the heart of that flow:
//
//   scaleExternalFood(food, portion)  — portion multiplier applied to macros
//   externalToFoodLog(food, source)   — ExternalFood → addFoodLog payload
//
// They live here (free of `react-native` / `expo-*` imports) so the regression
// tests can exercise the real production logic under `node --test`, instead of
// re-implementing it. PhotoFoodLogger (barcode confirm) and the Fuel screen's
// `logExternal` both delegate to these — a single source of truth so a logged
// scan can never silently drop or mis-scale before it reaches the score.

import type { ExternalFood } from "./nutrition";
import type { FoodLog, FoodLogSource } from "./types";

/** A FoodLog payload before the context assigns id / date / timestamp. */
export type FoodLogInput = Omit<FoodLog, "id" | "at" | "date">;

/**
 * Scale a product's macros by a portion multiplier (1 = the reference serving).
 * Every macro is rounded to whole units — identical to the per-item scaling the
 * photo-AI review flow uses, so barcode and photo entries round the same way.
 */
export function scaleExternalFood(f: ExternalFood, mult: number): ExternalFood {
  return {
    ...f,
    calories: Math.round(f.calories * mult),
    protein: Math.round(f.protein * mult),
    carbs: Math.round(f.carbs * mult),
    fat: Math.round(f.fat * mult),
    fiber: Math.round(f.fiber * mult),
  };
}

/**
 * Map an (already portion-scaled) ExternalFood onto the addFoodLog payload.
 * Branded products keep their brand in the name; everything is logged as a
 * single "Snack" serving so the macros flow straight into today's Fuel metrics.
 */
export function externalToFoodLog(
  f: ExternalFood,
  source: FoodLogSource = "search",
): FoodLogInput {
  return {
    name: f.brand ? `${f.name} (${f.brand})` : f.name,
    mealType: "Snack",
    servings: 1,
    protein: f.protein,
    carbs: f.carbs,
    fat: f.fat,
    fiber: f.fiber,
    calories: f.calories,
    source,
  };
}
