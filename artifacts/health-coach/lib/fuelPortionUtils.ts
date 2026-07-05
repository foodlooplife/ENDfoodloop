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

/**
 * Parse a "150 g" / "80g" style portion-size string into grams.
 * Returns null for non-gram units (e.g. "1 Stück", "2 EL", "½ Frucht") so
 * callers know to fall back to multiplier-only input.
 */
export function parsePortionGrams(portion: string): number | null {
  const m = portion.trim().match(/^(\d+(?:[.,]\d+)?)\s*g$/i);
  if (!m) return null;
  const grams = parseFloat(m[1].replace(",", "."));
  return Number.isFinite(grams) && grams > 0 ? grams : null;
}

/**
 * Resolve a free-text portion input into a clamped portion multiplier.
 * When `baseGrams` is known, the input is interpreted as grams eaten
 * (e.g. "130" for 130g of a 150g base portion → ~0.87x). When `baseGrams`
 * is null (the base portion has no gram unit, e.g. "1 Stück"), the input
 * is interpreted as a direct multiplier (e.g. "1.3" → 1.3x).
 * Accepts German comma or dot as decimal separator.
 * Returns null for empty, non-numeric, or non-positive input — callers
 * should keep the previous multiplier in that case.
 */
export function resolvePortionInput(input: string, baseGrams: number | null): number | null {
  const trimmed = input.trim().replace(",", ".");
  if (!trimmed) return null;
  const value = parseFloat(trimmed);
  if (!Number.isFinite(value) || value <= 0) return null;
  const mult = baseGrams && baseGrams > 0 ? value / baseGrams : value;
  return clampPortionMult(mult);
}
