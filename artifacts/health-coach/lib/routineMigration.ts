// Pure migration logic for pillar routines — extracted from FoodLoopContext so
// it can run under `node --import tsx --test` (no react-native imports).
//
// Contract (shared by the AsyncStorage hydrate path AND applyServerSnapshot):
// - Key-presence semantics: `undefined` return means "key absent, leave state
//   untouched". A present-but-null/empty key intentionally clears state so
//   user deletions survive reloads.
// - New keyed records (`pillarRoutines` / `pillarRoutineProgress`) always win
//   over the legacy single-Fuel keys (`fuelRoutine` / `fuelRoutineProgress`).
// - Legacy Fuel routines migrate into the keyed record under `fuel` with the
//   `pillar: "fuel"` discriminator added.

import type {
  LegacyFuelRoutine,
  PillarKey,
  PillarRoutine,
  RoutineProgress,
} from "./types";

/** Persisted-blob subset relevant to routine migration (hydrate + snapshot). */
export interface RoutineMigrationSource {
  pillarRoutines?: Partial<Record<PillarKey, PillarRoutine>> | null;
  pillarRoutineProgress?: Partial<Record<PillarKey, RoutineProgress>> | null;
  /** Legacy single-Fuel keys from old blobs/snapshots — migrated on read. */
  fuelRoutine?: LegacyFuelRoutine | null;
  fuelRoutineProgress?: RoutineProgress | null;
}

/**
 * Resolve the keyed routines record from a persisted blob or server snapshot.
 * Returns `undefined` when neither the new nor the legacy key is present
 * (caller must not touch state in that case).
 */
export function migratePillarRoutines(
  source: RoutineMigrationSource,
): Partial<Record<PillarKey, PillarRoutine>> | undefined {
  if ("pillarRoutines" in source) {
    return source.pillarRoutines ?? {};
  }
  if ("fuelRoutine" in source) {
    return source.fuelRoutine
      ? { fuel: { ...source.fuelRoutine, pillar: "fuel" } }
      : {};
  }
  return undefined;
}

/**
 * Resolve the keyed routine-progress record from a persisted blob or server
 * snapshot. Same key-presence + legacy-precedence semantics as
 * `migratePillarRoutines`.
 */
export function migratePillarRoutineProgress(
  source: RoutineMigrationSource,
): Partial<Record<PillarKey, RoutineProgress>> | undefined {
  if ("pillarRoutineProgress" in source) {
    return source.pillarRoutineProgress ?? {};
  }
  if ("fuelRoutineProgress" in source) {
    return source.fuelRoutineProgress ? { fuel: source.fuelRoutineProgress } : {};
  }
  return undefined;
}
