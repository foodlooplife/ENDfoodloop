/**
 * Pure helpers for StandardMeal template mutation and quick-logging.
 *
 * Extracted from FoodLoopContext so they can be unit-tested without a React
 * environment.  The context delegates to these instead of inlining the logic.
 */

import type { CustomSupplement, FoodLog, MealFavorite, StandardMeal } from "./types";

/**
 * Apply a patch to one template inside a meals array.
 *
 * Contracts:
 *   - The returned array is a new reference; the original is not mutated.
 *   - The patched element keeps its original `id` and `createdAt`.
 *   - Elements whose id doesn't match are returned unchanged (same reference).
 *   - If no element matches, the array is returned unchanged.
 */
export function applyStandardMealUpdate(
  meals: StandardMeal[],
  id: string,
  patch: Omit<StandardMeal, "id" | "createdAt">,
): StandardMeal[] {
  return meals.map((m) => (m.id === id ? { ...m, ...patch } : m));
}

/**
 * Remove one template from a meals array.
 *
 * Contracts:
 *   - The returned array is a new reference; the original is not mutated.
 *   - Only the template array is touched — FoodLog entries that were
 *     previously quick-logged from the template are NEVER affected by a
 *     template deletion (they live in a separate list and are historical
 *     intake data).
 *   - Elements whose id doesn't match are returned unchanged (same reference).
 *   - If no element matches, the array content is unchanged.
 */
export function removeStandardMealById(
  meals: StandardMeal[],
  id: string,
): StandardMeal[] {
  return meals.filter((m) => m.id !== id);
}

/**
 * Re-insert a previously removed template (Undo after delete).
 *
 * Contracts:
 *   - The returned array is a new reference; the original is not mutated.
 *   - The meal is restored EXACTLY as it was (same `id`, same `createdAt`,
 *     same object) so nothing downstream changes.
 *   - Idempotent: if a template with the same id already exists (double-tap
 *     on "Rückgängig"), the array is returned with unchanged content.
 *   - The list is re-sorted by `createdAt` ascending so the restored template
 *     reappears at its original position (creation order == display order).
 */
export function restoreStandardMeal(
  meals: StandardMeal[],
  meal: StandardMeal,
): StandardMeal[] {
  if (meals.some((m) => m.id === meal.id)) return [...meals];
  return [...meals, meal].sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Re-insert a previously removed meal favorite (Undo after delete).
 *
 * Mirrors restoreStandardMeal — same contracts:
 *   - The returned array is a new reference; the original is not mutated.
 *   - The favorite is restored EXACTLY as it was (same `id`, same
 *     `createdAt`, same object) so nothing downstream changes.
 *   - Idempotent: if a favorite with the same id already exists (double-tap
 *     on "Rückgängig"), the array is returned with unchanged content.
 *   - The list is re-sorted by `createdAt` ascending so the restored
 *     favorite reappears at its original position.
 */
export function restoreMealFavorite(
  favorites: MealFavorite[],
  favorite: MealFavorite,
): MealFavorite[] {
  if (favorites.some((f) => f.id === favorite.id)) return [...favorites];
  return [...favorites, favorite].sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Re-insert a previously removed supplement (Undo after delete from the stack).
 *
 * Mirrors restoreStandardMeal / restoreMealFavorite — same contracts:
 *   - The returned array is a new reference; the original is not mutated.
 *   - The supplement is restored EXACTLY as it was (same `id`, same object)
 *     so nothing downstream changes — today's taken-state re-matches via
 *     `FuelIntake.label === name` automatically.
 *   - Idempotent: if a supplement with the same id already exists (double-tap
 *     on "Rückgängig"), the array is returned with unchanged content.
 *   - `CustomSupplement` has no `createdAt`, so the caller passes the original
 *     `index` captured at removal time; the entry is re-inserted there
 *     (clamped to the current list length) to restore its position.
 */
export function restoreUserSupplement(
  supplements: CustomSupplement[],
  supplement: CustomSupplement,
  index: number,
): CustomSupplement[] {
  if (supplements.some((s) => s.id === supplement.id)) return [...supplements];
  const next = [...supplements];
  const at = Math.max(0, Math.min(index, next.length));
  next.splice(at, 0, supplement);
  return next;
}

/**
 * Derive the mealType label from the template name (German keywords).
 */
function mealTypeFromName(name: string): FoodLog["mealType"] {
  const lower = name.toLowerCase();
  if (lower.includes("frühstück")) return "Frühstück";
  if (lower.includes("mittag")) return "Mittag";
  if (lower.includes("abend")) return "Abend";
  return "Snack";
}

/**
 * Window (ms) within which a repeated quick-log of the SAME meal counts as an
 * accidental double-tap and is ignored.  Long enough to swallow fast double
 * taps, short enough that an intentional "log it twice" a moment later works.
 */
export const QUICK_LOG_DEBOUNCE_MS = 1500;

/**
 * Decide whether a quick-log call is an accidental duplicate.
 *
 * Contracts:
 *   - Pure: same inputs → same output; no clock access (caller passes `now`).
 *   - Only the SAME meal id within the debounce window is a duplicate; a
 *     different meal is never blocked.
 *   - `last === null` (nothing logged yet) is never a duplicate.
 */
export function isDuplicateQuickLog(
  last: { mealId: string; at: number } | null,
  mealId: string,
  now: number,
  windowMs: number = QUICK_LOG_DEBOUNCE_MS,
): boolean {
  if (!last) return false;
  return last.mealId === mealId && now - last.at < windowMs;
}

/**
 * Decide whether a workout quick-log call is an accidental duplicate.
 *
 * Mirrors isDuplicateQuickLog — same pure contract, keyed on exerciseId instead
 * of mealId so the two guards can coexist without type confusion.
 *
 * Contracts:
 *   - Pure: same inputs → same output; no clock access (caller passes `now`).
 *   - Only the SAME exercise id within the debounce window is a duplicate; a
 *     different exercise is never blocked.
 *   - `last === null` (nothing logged yet) is never a duplicate.
 */
export function isDuplicateWorkoutQuickLog(
  last: { exerciseId: string; at: number } | null,
  exerciseId: string,
  now: number,
  windowMs: number = QUICK_LOG_DEBOUNCE_MS,
): boolean {
  if (!last) return false;
  return last.exerciseId === exerciseId && now - last.at < windowMs;
}

/**
 * Build a FoodLog entry from a StandardMeal template.
 *
 * Contracts:
 *   - The FoodLog reflects the template's **current** macro values at call time.
 *   - Every call produces a unique `id` (provided by the caller to keep this
 *     function pure / testable without side-effects).
 *   - `source` is always "favorite" so the feedback loop treats it identically
 *     to any other logged meal.
 */
export function buildFoodLogFromMeal(
  meal: StandardMeal,
  todayDate: string,
  id: string,
): FoodLog {
  return {
    id,
    date: todayDate,
    name: meal.name,
    mealType: mealTypeFromName(meal.name),
    servings: 1,
    protein: meal.estimatedProtein,
    carbs: meal.estimatedCarbs,
    fat: meal.estimatedFat,
    fiber: meal.estimatedFiber,
    calories: meal.estimatedKcal,
    source: "favorite",
    at: Date.now(),
  };
}
