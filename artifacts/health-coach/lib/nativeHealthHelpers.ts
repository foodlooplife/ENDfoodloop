/**
 * Pure helper functions for the native health bridge.
 *
 * Split out from nativeHealth.ts so they can be imported and tested in Node.js
 * without mocking React Native / Expo Constants. nativeHealth.ts imports these
 * and re-exports them — callers should import from nativeHealth.ts, not here.
 */

// ---------------------------------------------------------------------------
// Canonical metric vocabulary
// ---------------------------------------------------------------------------

export type HealthMetricKey =
  | "steps"
  | "active_energy"
  | "exercise_minutes"
  | "workouts_count"
  | "sleep_duration"
  | "resting_hr"
  | "hrv"
  | "respiratory_rate"
  | "spo2"
  | "vo2max"
  | "weight"
  | "body_fat";

export interface HealthDataType {
  key: HealthMetricKey;
  label: string;
  unit: string;
}

export const HEALTH_DATA_TYPES: HealthDataType[] = [
  { key: "steps", label: "Schritte", unit: "count" },
  { key: "active_energy", label: "Aktive Energie", unit: "kcal" },
  { key: "exercise_minutes", label: "Trainingsminuten", unit: "min" },
  { key: "workouts_count", label: "Workouts", unit: "count" },
  { key: "sleep_duration", label: "Schlaf", unit: "min" },
  { key: "resting_hr", label: "Ruhepuls", unit: "bpm" },
  { key: "hrv", label: "HRV", unit: "ms" },
  { key: "respiratory_rate", label: "Atemfrequenz", unit: "rpm" },
  { key: "spo2", label: "Sauerstoffsättigung", unit: "%" },
  { key: "vo2max", label: "VO₂max", unit: "ml/kg/min" },
  { key: "weight", label: "Gewicht", unit: "kg" },
  { key: "body_fat", label: "Körperfett", unit: "%" },
];

// ---------------------------------------------------------------------------
// Pure helpers used by the native read paths
// ---------------------------------------------------------------------------

/** Parse an ISO string to a valid ISO string, or null if unparseable. */
export function isoOrNull(v?: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Duration between two ISO timestamps in whole minutes, or null. */
export function durationMinutes(start?: string, end?: string): number | null {
  if (!start || !end) return null;
  const a = new Date(start).getTime();
  const b = new Date(end).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return null;
  return Math.round((b - a) / 60000);
}

/**
 * Apply the spo2/body_fat fraction-to-percent guard.
 * HealthKit can return these as 0–1 fractions; Health Connect uses 0–100.
 * We normalise both to the 0–100 percent range.
 */
export function applyFractionGuard(key: HealthMetricKey, raw: number): number {
  return key === "spo2" || key === "body_fat" ? raw * (raw <= 1 ? 100 : 1) : raw;
}

export interface HealthSampleLike {
  metricType: HealthMetricKey;
  value: number;
  unit: string;
  startTime: string | null;
  endTime: string | null;
  sourceApp: string;
}

/**
 * Build a canonical HealthSample from a raw reading.
 *
 * @param sourceApp  The display name for the data source ("Apple Health" or
 *                   "Health Connect") — passed in by the caller so this helper
 *                   has no dependency on React Native's Platform module.
 */
export function buildHealthSample(
  key: HealthMetricKey,
  value: number,
  unit: string,
  sourceApp: string,
  start?: string,
  end?: string,
): HealthSampleLike {
  return {
    metricType: key,
    value,
    unit,
    startTime: isoOrNull(start),
    endTime: isoOrNull(end),
    sourceApp,
  };
}

export interface NativeReadResultLike<S = HealthSampleLike> {
  samples: S[];
  presentTypes: HealthMetricKey[];
  missingTypes: HealthMetricKey[];
}

/** Build the finalized result from a sample list and a set of present types. */
export function finalizeResult<S>(
  samples: S[],
  present: Set<HealthMetricKey>,
): NativeReadResultLike<S> {
  const presentTypes = HEALTH_DATA_TYPES.map((t) => t.key).filter((k) => present.has(k));
  const missingTypes = HEALTH_DATA_TYPES.map((t) => t.key).filter((k) => !present.has(k));
  return { samples, presentTypes, missingTypes };
}

/** The "no data available" result returned when native health is unavailable. */
export function emptyResult(): NativeReadResultLike {
  return {
    samples: [],
    presentTypes: [],
    missingTypes: HEALTH_DATA_TYPES.map((t) => t.key),
  };
}

/** The reason codes used in NativeHealthAvailability. */
export const UNAVAILABILITY_REASONS = [
  "web",
  "expo_go",
  "unsupported_platform",
  "module_missing",
] as const;
export type UnavailabilityReason = (typeof UNAVAILABILITY_REASONS)[number];

/** Storage key prefix for the incremental sync anchor in AsyncStorage. */
export const ANCHOR_PREFIX = "foodloop.health.lastSync.";

/** How many days of history to pull on the first connect. */
export const FIRST_SYNC_DAYS = 90;
