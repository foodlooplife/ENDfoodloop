// Pure migration logic for the user supplement stack — extracted from
// FoodLoopContext so it can run under `node --import tsx --test` (no
// react-native imports). Pattern mirrors lib/routineMigration.ts.
//
// Contract (AsyncStorage hydrate path):
// - Key-presence semantics: a present `userSupplements` key ALWAYS wins, even
//   when it is an empty list — a user-emptied stack must survive a reload.
// - `undefined` return means "leave state untouched" (key absent and nothing
//   legacy to migrate).
// - Blobs written before the structured stack existed migrate the legacy
//   health-profile supplements once: structured `customSupplements` first,
//   otherwise the free-text names via `migrateSupplementStrings`.

import type { CustomSupplement } from "./types";
import { migrateSupplementStrings } from "./pillarEngines";

/** Persisted-blob subset relevant to the supplement-stack migration. */
export interface SupplementMigrationSource {
  userSupplements?: CustomSupplement[] | null;
  healthProfile?: {
    nutrition?: {
      /** Structured successor of the free-text list (interim format). */
      customSupplements?: CustomSupplement[];
      /** Legacy free-text supplement names from onboarding. */
      supplements?: string[];
    } | null;
  } | null;
}

/**
 * Resolve the user supplement stack from a persisted blob.
 * Returns `undefined` when the `userSupplements` key is absent AND there is
 * nothing legacy to migrate (caller must not touch state in that case).
 */
export function migrateUserSupplements(
  source: SupplementMigrationSource,
): CustomSupplement[] | undefined {
  if ("userSupplements" in source) {
    return source.userSupplements ?? [];
  }
  const legacy =
    source.healthProfile?.nutrition?.customSupplements ??
    migrateSupplementStrings(source.healthProfile?.nutrition?.supplements);
  return legacy.length ? legacy : undefined;
}
