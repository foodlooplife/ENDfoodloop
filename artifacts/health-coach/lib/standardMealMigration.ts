// Pure hydrate logic for Standardmahlzeiten — extracted from FoodLoopContext
// so it can run under `node --import tsx --test` (no react-native imports).
// Pattern mirrors lib/supplementMigration.ts / lib/routineMigration.ts.
//
// Contract (AsyncStorage hydrate + server-snapshot path):
// - Key-presence semantics: a present `standardMeals` key ALWAYS wins, even
//   when it is an empty list — a deliberately emptied list must survive a
//   reload and must NOT be replaced by the demo seeds.
// - A present-but-null value falls back to the demo seeds (defensive against
//   hand-edited / corrupt blobs; `persist` never writes null itself).
// - `undefined` return means "leave state untouched" (key absent — blob was
//   written before the feature existed, so the demo-seed initial state stays).

import type { StandardMeal } from "./types";

/** Persisted-blob subset relevant to the standard-meal hydrate rule. */
export interface StandardMealSource {
  standardMeals?: StandardMeal[] | null;
}

/**
 * Resolve the standard-meal list from a persisted blob.
 * Returns `undefined` when the `standardMeals` key is absent (caller must not
 * touch state in that case — the demo seeds remain the initial state).
 */
export function resolveStandardMeals(
  source: StandardMealSource,
  demoSeeds: StandardMeal[],
): StandardMeal[] | undefined {
  if (!("standardMeals" in source)) return undefined;
  return source.standardMeals ?? demoSeeds;
}
