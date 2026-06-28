import { Linking, NativeModules, Platform } from "react-native";
import Constants from "expo-constants";
import type { HealthProvider, HealthSample } from "@workspace/api-client-react";

/**
 * Native health bridge.
 *
 * Reads from Apple HealthKit (iOS, via `react-native-health`) and Google Health
 * Connect (Android, via `react-native-health-connect`) and maps every reading
 * onto the canonical metric vocabulary the API server normalizes
 * (`steps`, `active_energy`, `sleep_duration`, `resting_hr`, `hrv`, …).
 *
 * Everything here degrades cleanly: on web, in Expo Go (no native modules
 * linked), or when a library is missing, the bridge reports "unavailable" and
 * never throws into the JS bundle. The real read paths only run inside a native
 * dev/EAS build where the modules are linked.
 */

// Canonical metric keys mirror the server's normalize.ts vocabulary.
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

/** A user-facing data type, with its German label and canonical key. */
export interface HealthDataType {
  key: HealthMetricKey;
  label: string;
  unit: string;
}

/** The data types we read, in display order. */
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

export type NativeHealthProvider = Extract<
  HealthProvider,
  "apple_health" | "google_health_connect"
>;

export interface NativeHealthAvailability {
  available: boolean;
  provider: NativeHealthProvider | null;
  /** Why it is unavailable (for UI hints), if applicable. */
  reason?: "web" | "expo_go" | "unsupported_platform" | "module_missing";
}

export interface NativeReadResult {
  samples: HealthSample[];
  /** Canonical keys we actually received at least one sample for. */
  presentTypes: HealthMetricKey[];
  /** Canonical keys requested but returning no data. */
  missingTypes: HealthMetricKey[];
}

// ---------------------------------------------------------------------------
// Availability detection
// ---------------------------------------------------------------------------

/** Expo Go ships no custom native modules; native health can't work there. */
function isExpoGo(): boolean {
  return Constants.executionEnvironment === "storeClient";
}

/** The native provider for the current platform, or null if none applies. */
export function nativeProviderForPlatform(): NativeHealthProvider | null {
  if (Platform.OS === "ios") return "apple_health";
  if (Platform.OS === "android") return "google_health_connect";
  return null;
}

/**
 * Whether native health reading is actually possible right now. Pure detection
 * — never requests permissions and never throws.
 */
export function getNativeHealthAvailability(): NativeHealthAvailability {
  if (Platform.OS === "web") {
    return { available: false, provider: null, reason: "web" };
  }
  const provider = nativeProviderForPlatform();
  if (!provider) {
    return { available: false, provider: null, reason: "unsupported_platform" };
  }
  if (isExpoGo()) {
    return { available: false, provider, reason: "expo_go" };
  }
  // The native module must be linked (only true in a dev/EAS build).
  const linked =
    provider === "apple_health"
      ? !!NativeModules.AppleHealthKit
      : !!NativeModules.HealthConnect || !!NativeModules.RNHealthConnect;
  if (!linked) {
    return { available: false, provider, reason: "module_missing" };
  }
  return { available: true, provider };
}

// ---------------------------------------------------------------------------
// Lazy, guarded module loading
// ---------------------------------------------------------------------------

/* eslint-disable @typescript-eslint/no-explicit-any */
// Metro statically analyzes `require` and rejects `require(variable)`, so each
// native module must be referenced by a string literal. We still wrap them in
// try/catch so a missing/unlinked module (Expo Go, web, dev without the lib)
// degrades to null instead of throwing.
function loadModule(name: "react-native-health" | "react-native-health-connect"): any | null {
  try {
    let mod: any = null;
    if (name === "react-native-health") {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require("react-native-health");
    } else if (name === "react-native-health-connect") {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require("react-native-health-connect");
    }
    return mod?.default ?? mod ?? null;
  } catch {
    return null;
  }
}

function promisify<T>(
  fn: (opts: unknown, cb: (err: unknown, res: T) => void) => void,
  opts: unknown,
): Promise<T> {
  return new Promise((resolve, reject) => {
    try {
      fn(opts, (err, res) => (err ? reject(err) : resolve(res)));
    } catch (e) {
      reject(e);
    }
  });
}

// ---------------------------------------------------------------------------
// iOS — Apple HealthKit via react-native-health
// ---------------------------------------------------------------------------

interface HkSample {
  value?: number;
  quantity?: number;
  startDate?: string;
  endDate?: string;
}

async function readAppleHealth(sinceISO: string): Promise<NativeReadResult> {
  const HK: any = loadModule("react-native-health");
  if (!HK?.initHealthKit) return emptyResult();

  const Perms = HK.Constants?.Permissions ?? {};
  const readPerms = [
    Perms.Steps,
    Perms.ActiveEnergyBurned,
    Perms.AppleExerciseTime,
    Perms.Workout,
    Perms.SleepAnalysis,
    Perms.RestingHeartRate,
    Perms.HeartRateVariability,
    Perms.RespiratoryRate,
    Perms.OxygenSaturation,
    Perms.Vo2Max,
    Perms.Weight,
    Perms.BodyFatPercentage,
  ].filter(Boolean);

  await new Promise<void>((resolve, reject) => {
    HK.initHealthKit({ permissions: { read: readPerms, write: [] } }, (err: unknown) =>
      err ? reject(err) : resolve(),
    );
  });

  const opts = { startDate: sinceISO, endDate: new Date().toISOString(), ascending: true };
  const samples: HealthSample[] = [];
  const present = new Set<HealthMetricKey>();

  // Each entry: canonical key, the read method, a value extractor, unit.
  const readers: {
    key: HealthMetricKey;
    method: string;
    unit: string;
    extract?: (s: HkSample) => number;
  }[] = [
    { key: "steps", method: "getDailyStepCountSamples", unit: "count" },
    { key: "active_energy", method: "getActiveEnergyBurned", unit: "kcal" },
    { key: "exercise_minutes", method: "getAppleExerciseTime", unit: "min" },
    { key: "sleep_duration", method: "getSleepSamples", unit: "min" },
    { key: "resting_hr", method: "getRestingHeartRateSamples", unit: "bpm" },
    { key: "hrv", method: "getHeartRateVariabilitySamples", unit: "ms" },
    { key: "respiratory_rate", method: "getRespiratoryRateSamples", unit: "rpm" },
    { key: "spo2", method: "getOxygenSaturationSamples", unit: "%" },
    { key: "vo2max", method: "getVo2MaxSamples", unit: "ml/kg/min" },
    { key: "weight", method: "getWeightSamples", unit: "kg" },
    { key: "body_fat", method: "getBodyFatPercentageSamples", unit: "%" },
  ];

  for (const r of readers) {
    if (typeof HK[r.method] !== "function") continue;
    try {
      const rows = await promisify<HkSample[]>(HK[r.method].bind(HK), opts);
      for (const s of rows ?? []) {
        const raw = typeof s.value === "number" ? s.value : s.quantity;
        if (typeof raw !== "number" || Number.isNaN(raw)) continue;
        // HealthKit reports sleep / exercise durations in minutes already for
        // these endpoints; spo2 / body_fat come as fractions (0–1) → percent.
        const value =
          r.key === "spo2" || r.key === "body_fat" ? raw * (raw <= 1 ? 100 : 1) : raw;
        present.add(r.key);
        samples.push(toSample(r.key, value, r.unit, s.startDate, s.endDate));
      }
    } catch {
      // Permission denied or no data for this type — skip silently.
    }
  }

  // Workouts: count each session.
  if (typeof HK.getAnchoredWorkouts === "function") {
    try {
      const res = await promisify<{ data?: HkSample[] }>(HK.getAnchoredWorkouts.bind(HK), opts);
      const workouts = res?.data ?? [];
      for (const w of workouts) {
        present.add("workouts_count");
        samples.push(toSample("workouts_count", 1, "count", w.startDate, w.endDate));
      }
    } catch {
      // ignore
    }
  }

  return finalize(samples, present);
}

// ---------------------------------------------------------------------------
// Android — Google Health Connect via react-native-health-connect
// ---------------------------------------------------------------------------

async function readHealthConnect(sinceISO: string): Promise<NativeReadResult> {
  const HC: any = loadModule("react-native-health-connect");
  if (!HC?.initialize) return emptyResult();

  const ok = await HC.initialize();
  if (!ok) return emptyResult();

  // Record types we read, paired with their canonical key + value extractor.
  const recordTypes: {
    key: HealthMetricKey;
    recordType: string;
    unit: string;
    extract: (rec: any) => number | null;
    /** When true, each record counts as 1 (workouts). */
    count?: boolean;
  }[] = [
    {
      key: "steps",
      recordType: "Steps",
      unit: "count",
      extract: (r) => num(r.count),
    },
    {
      key: "active_energy",
      recordType: "ActiveCaloriesBurned",
      unit: "kcal",
      extract: (r) => num(r.energy?.inKilocalories),
    },
    {
      key: "exercise_minutes",
      recordType: "ExerciseSession",
      unit: "min",
      extract: (r) => durationMinutes(r.startTime, r.endTime),
    },
    {
      key: "workouts_count",
      recordType: "ExerciseSession",
      unit: "count",
      extract: () => 1,
      count: true,
    },
    {
      key: "sleep_duration",
      recordType: "SleepSession",
      unit: "min",
      extract: (r) => durationMinutes(r.startTime, r.endTime),
    },
    {
      key: "resting_hr",
      recordType: "RestingHeartRate",
      unit: "bpm",
      extract: (r) => num(r.beatsPerMinute),
    },
    {
      key: "hrv",
      recordType: "HeartRateVariabilityRmssd",
      unit: "ms",
      extract: (r) => num(r.heartRateVariabilityMillis),
    },
    {
      key: "respiratory_rate",
      recordType: "RespiratoryRate",
      unit: "rpm",
      extract: (r) => num(r.rate),
    },
    {
      key: "spo2",
      recordType: "OxygenSaturation",
      unit: "%",
      extract: (r) => num(r.percentage),
    },
    {
      key: "vo2max",
      recordType: "Vo2Max",
      unit: "ml/kg/min",
      extract: (r) => num(r.vo2MillilitersPerMinuteKilogram),
    },
    {
      key: "weight",
      recordType: "Weight",
      unit: "kg",
      extract: (r) => num(r.weight?.inKilograms),
    },
    {
      key: "body_fat",
      recordType: "BodyFat",
      unit: "%",
      extract: (r) => num(r.percentage),
    },
  ];

  // Request read permission for the distinct record types.
  const distinct = [...new Set(recordTypes.map((r) => r.recordType))];
  try {
    await HC.requestPermission(
      distinct.map((recordType) => ({ accessType: "read", recordType })),
    );
  } catch {
    return emptyResult();
  }

  const timeRangeFilter = {
    operator: "between",
    startTime: sinceISO,
    endTime: new Date().toISOString(),
  };

  const samples: HealthSample[] = [];
  const present = new Set<HealthMetricKey>();

  for (const r of recordTypes) {
    try {
      const res = await HC.readRecords(r.recordType, { timeRangeFilter });
      const records: any[] = res?.records ?? res ?? [];
      for (const rec of records) {
        const value = r.extract(rec);
        if (value == null || Number.isNaN(value)) continue;
        present.add(r.key);
        samples.push(
          toSample(
            r.key,
            value,
            r.unit,
            rec.startTime ?? rec.time,
            rec.endTime ?? rec.time,
          ),
        );
      }
    } catch {
      // Permission denied or unsupported record type — skip silently.
    }
  }

  return finalize(samples, present);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function num(v: unknown): number | null {
  return typeof v === "number" && !Number.isNaN(v) ? v : null;
}

function durationMinutes(start?: string, end?: string): number | null {
  if (!start || !end) return null;
  const a = new Date(start).getTime();
  const b = new Date(end).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return null;
  return Math.round((b - a) / 60000);
}

function toSample(
  key: HealthMetricKey,
  value: number,
  unit: string,
  start?: string,
  end?: string,
): HealthSample {
  const iso = (v?: string): string | null => {
    if (!v) return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  };
  return {
    metricType: key,
    value,
    unit,
    startTime: iso(start),
    endTime: iso(end),
    sourceApp: Platform.OS === "ios" ? "Apple Health" : "Health Connect",
  };
}

function finalize(samples: HealthSample[], present: Set<HealthMetricKey>): NativeReadResult {
  const presentTypes = HEALTH_DATA_TYPES.map((t) => t.key).filter((k) => present.has(k));
  const missingTypes = HEALTH_DATA_TYPES.map((t) => t.key).filter((k) => !present.has(k));
  return { samples, presentTypes, missingTypes };
}

function emptyResult(): NativeReadResult {
  return {
    samples: [],
    presentTypes: [],
    missingTypes: HEALTH_DATA_TYPES.map((t) => t.key),
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Open the OS-level permission manager for the active provider so the user can
 * review or change what FoodLoop may read. iOS routes to the app's Settings
 * page (HealthKit permissions live under Settings → Health). Returns false when
 * unavailable.
 */
export async function openNativeHealthSettings(): Promise<boolean> {
  const provider = nativeProviderForPlatform();
  if (!provider) return false;
  try {
    if (provider === "google_health_connect") {
      const HC: any = loadModule("react-native-health-connect");
      if (typeof HC?.openHealthConnectSettings === "function") {
        await HC.openHealthConnectSettings();
        return true;
      }
    }
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
}

/**
 * Request permissions and read all supported metrics since `sinceISO`
 * (incremental sync anchor). Returns an empty result — never throws — when
 * native health is unavailable.
 */
export async function readNativeHealth(sinceISO: string): Promise<NativeReadResult> {
  const avail = getNativeHealthAvailability();
  if (!avail.available || !avail.provider) return emptyResult();
  try {
    return avail.provider === "apple_health"
      ? await readAppleHealth(sinceISO)
      : await readHealthConnect(sinceISO);
  } catch {
    return emptyResult();
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */
