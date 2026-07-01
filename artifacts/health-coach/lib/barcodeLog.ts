// FoodLoop photo/barcode → food-log mapping (pure, no React Native imports).
//
// The "Foto-Logging" entry points (PhotoBarcodeLogger) turn a photographed meal
// (PhotoFood) or a scanned product (ExternalFood) into a FoodLog through the
// SAME context logger the Biological Score and rewards depend on. The pure
// steps below are the heart of that flow:
//
//   scaleExternalFood(food, portion)  — portion multiplier applied to macros
//   externalToFoodLog(food, source)   — ExternalFood → addFoodLog payload
//   photoToFoodLog(food)              — PhotoFood   → addFoodLog payload
//
// They live here (free of `react-native` / `expo-*` imports) so the regression
// tests can exercise the real production logic under `node --test`, instead of
// re-implementing it. The photo callback, the barcode confirm, and the Fuel
// screen's `logExternal` all delegate to these — a single source of truth so a
// logged photo/scan can never silently drop or mis-scale before the score.

import type { ExternalFood, PhotoFood } from "./nutrition";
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
 *
 * When `grams` is provided (barcode logging), the log records the ABSOLUTE
 * portion size in grams alongside the already-computed macros — the persisted
 * entry never stores the raw per-100g multiplier.
 */
export function externalToFoodLog(
  f: ExternalFood,
  source: FoodLogSource = "search",
  grams?: number,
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
    ...(grams != null ? { grams: Math.round(grams) } : {}),
  };
}

/**
 * Map a photo-AI-identified item (PhotoFood) onto the addFoodLog payload.
 * The PhotoFood already carries macros for the shown portion, so it is logged
 * as a single "Snack" serving — exactly like the barcode path — and the macros
 * flow straight into today's Fuel metrics. The component layers `photoUris`
 * (UI-only) on top; the macro mapping that the Biological Score depends on
 * lives here so a photographed meal can never silently drop before the score.
 */
export function photoToFoodLog(f: PhotoFood): FoodLogInput {
  return {
    name: f.name,
    mealType: "Snack",
    servings: 1,
    protein: f.protein,
    carbs: f.carbs,
    fat: f.fat,
    fiber: f.fiber,
    calories: f.calories,
    source: "photo",
  };
}
