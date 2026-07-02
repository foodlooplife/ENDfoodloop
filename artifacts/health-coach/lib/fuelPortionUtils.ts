/**
 * Pure portion-scaling helpers for the Fuel logging surfaces
 * (MicroFoodSheet + ManualMealSection in FuelDetailScreen).
 *
 * Contract (see lib/feedbackLoop.test.ts): the score pipeline consumes
 * FoodLog macros as FINAL values and never multiplies by `servings` —
 * `servings` is metadata only. Therefore macros must be scaled by the
 * portion multiplier BEFORE logging. This module holds that scaling as
 * pure functions (no react-native import) so it can run under
 * `node --import tsx --test`.
 */

/** Allowed portion-multiplier range (0.5x steps). */
export const MIN_PORTION_MULT = 0.5;
export const MAX_PORTION_MULT = 2;
export const PORTION_STEP = 0.5;

/** Macro values of one base portion, as defined in the food library. */
export interface PortionMacros {
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  calories: number;
}

/** Macros scaled to the chosen portion, ready to be logged as final values. */
export interface ScaledPortionMacros extends PortionMacros {
  /** The multiplier that was applied — stored as FoodLog metadata only. */
  servings: number;
}

/** Clamp a multiplier into the allowed 0.5x–2x range. */
export function clampPortionMult(mult: number): number {
  return Math.min(MAX_PORTION_MULT, Math.max(MIN_PORTION_MULT, mult));
}

/** Step the multiplier by ±0.5x, clamped to 0.5x–2x. */
export function stepPortionMult(current: number, delta: number): number {
  return clampPortionMult(current + delta);
}

/**
 * Scale base-portion macros by the portion multiplier.
 * Grams and calories round to whole numbers; fiber keeps one decimal.
 * The returned `servings` echoes the (clamped) multiplier as metadata —
 * the score path must never multiply by it again.
 */
export function scalePortionMacros(base: PortionMacros, mult: number): ScaledPortionMacros {
  const m = clampPortionMult(mult);
  return {
    servings: m,
    protein: Math.round(base.protein * m),
    carbs: Math.round(base.carbs * m),
    fat: Math.round(base.fat * m),
    fiber: Math.round(base.fiber * m * 10) / 10,
    calories: Math.round(base.calories * m),
  };
}

/** Macro subset used by the manual meal library (no carbs/fat tracked). */
export interface MealPortionMacros {
  protein: number;
  fiber: number;
  calories: number;
}

/**
 * Scale meal-library macros (protein/fiber/calories only) by the portion
 * multiplier. Same rounding rules as scalePortionMacros.
 */
export function scaleMealPortion(base: MealPortionMacros, mult: number): MealPortionMacros {
  const m = clampPortionMult(mult);
  return {
    protein: Math.round(base.protein * m),
    fiber: Math.round(base.fiber * m * 10) / 10,
    calories: Math.round(base.calories * m),
  };
}

/** Format a multiplier for the German UI, e.g. 1.5 → "1,5x". */
export function formatPortionMult(mult: number): string {
  return `${mult.toString().replace(".", ",")}x`;
}
