import type { InsertHealthMetric, InsertDailyHealthSummary } from "@workspace/db";

/**
 * Health-data normalization.
 *
 * Raw provider samples (Apple Health, Health Connect, Whoop, …) arrive with
 * provider-specific metric identifiers and units. We map each onto a small
 * canonical metric vocabulary, then aggregate one day's canonical metrics into
 * a single daily_health_summary row. This is the deterministic
 * Raw -> Normalized -> Aggregated pipeline that feeds the score engine.
 */

export interface RawSample {
  metricType: string;
  value: number;
  unit?: string | null;
  startTime?: string | Date | null;
  endTime?: string | Date | null;
  timezone?: string | null;
  sourceDevice?: string | null;
  sourceApp?: string | null;
}

/** Canonical metric keys (one per meaningful signal). */
export type CanonicalMetric =
  | "steps"
  | "active_energy"
  | "exercise_minutes"
  | "workouts_count"
  | "sleep_duration"
  | "deep_sleep"
  | "rem_sleep"
  | "resting_hr"
  | "hrv"
  | "respiratory_rate"
  | "spo2"
  | "vo2max"
  | "weight"
  | "body_fat"
  | "training_load"
  | "recovery_index"
  | "stress_index"
  | "blood_glucose"
  | "lab_vitamin_d"
  | "lab_ldl"
  | "lab_hba1c"
  | "lab_crp"
  | "lab_ferritin"
  | "lab_vitamin_b12"
  | "lab_tsh"
  | "ekg_resting_hr";

type Agg = "sum" | "avg" | "last" | "max" | "min";

interface CanonicalSpec {
  metric: CanonicalMetric;
  agg: Agg;
  // canonical unit the daily summary column expects
  unit: string;
}

const SPECS: Record<CanonicalMetric, CanonicalSpec> = {
  steps: { metric: "steps", agg: "sum", unit: "count" },
  active_energy: { metric: "active_energy", agg: "sum", unit: "kcal" },
  exercise_minutes: { metric: "exercise_minutes", agg: "sum", unit: "min" },
  workouts_count: { metric: "workouts_count", agg: "sum", unit: "count" },
  sleep_duration: { metric: "sleep_duration", agg: "sum", unit: "min" },
  deep_sleep: { metric: "deep_sleep", agg: "sum", unit: "min" },
  rem_sleep: { metric: "rem_sleep", agg: "sum", unit: "min" },
  resting_hr: { metric: "resting_hr", agg: "avg", unit: "bpm" },
  hrv: { metric: "hrv", agg: "avg", unit: "ms" },
  respiratory_rate: { metric: "respiratory_rate", agg: "avg", unit: "rpm" },
  spo2: { metric: "spo2", agg: "avg", unit: "%" },
  vo2max: { metric: "vo2max", agg: "max", unit: "ml/kg/min" },
  weight: { metric: "weight", agg: "last", unit: "kg" },
  body_fat: { metric: "body_fat", agg: "last", unit: "%" },
  training_load: { metric: "training_load", agg: "sum", unit: "au" },
  recovery_index: { metric: "recovery_index", agg: "avg", unit: "%" },
  stress_index: { metric: "stress_index", agg: "avg", unit: "%" },
  // Clinical / lab metrics
  blood_glucose: { metric: "blood_glucose", agg: "avg", unit: "mg/dl" },
  lab_vitamin_d: { metric: "lab_vitamin_d", agg: "last", unit: "ng/ml" },
  lab_ldl: { metric: "lab_ldl", agg: "last", unit: "mg/dl" },
  lab_hba1c: { metric: "lab_hba1c", agg: "last", unit: "mmol/mol" },
  lab_crp: { metric: "lab_crp", agg: "last", unit: "mg/l" },
  lab_ferritin: { metric: "lab_ferritin", agg: "last", unit: "μg/l" },
  lab_vitamin_b12: { metric: "lab_vitamin_b12", agg: "last", unit: "pmol/l" },
  lab_tsh: { metric: "lab_tsh", agg: "last", unit: "mU/l" },
  ekg_resting_hr: { metric: "ekg_resting_hr", agg: "avg", unit: "bpm" },
};

/**
 * Canonical metrics that are clinical-grade and therefore gated behind the
 * separate `clinical_data` consent (Privacy Center block M) — CGM glucose and
 * lab/EKG values. Used by every ingestion path (import, wearable-sync, OAuth)
 * to decide whether a batch of samples requires clinical consent, regardless
 * of which `provider` string the request claims.
 */
export const CLINICAL_METRICS: ReadonlySet<CanonicalMetric> = new Set([
  "blood_glucose",
  "lab_vitamin_d",
  "lab_ldl",
  "lab_hba1c",
  "lab_crp",
  "lab_ferritin",
  "lab_vitamin_b12",
  "lab_tsh",
  "ekg_resting_hr",
]);

/** True if any raw sample in the batch normalizes to a clinical metric. */
export function containsClinicalData(samples: RawSample[]): boolean {
  return samples.some((s) => {
    const metric = canonicalMetricFor(s.metricType);
    return metric != null && CLINICAL_METRICS.has(metric);
  });
}

/** Map a provider metric identifier onto a canonical metric (or null). */
export function canonicalMetricFor(metricType: string): CanonicalMetric | null {
  const k = metricType.trim().toLowerCase();
  const has = (...subs: string[]) => subs.some((s) => k.includes(s));

  // Sleep stages first (more specific than generic "sleep").
  if (has("deep_sleep", "deepsleep", "sleepdeep")) return "deep_sleep";
  if (has("rem_sleep", "remsleep", "sleeprem")) return "rem_sleep";
  if (has("sleep", "asleep", "timeinbed")) return "sleep_duration";

  if (has("step")) return "steps";
  if (has("active_energy", "activeenergy", "active_calor", "activecalor"))
    return "active_energy";
  if (has("exercise", "active_minute", "activeminute", "movemin"))
    return "exercise_minutes";
  if (has("workout")) return "workouts_count";

  // EKG-derived resting HR must be checked BEFORE the generic resting_hr pattern
  // so that "ekg_resting_hr" / "ecg_resting" route to the correct canonical key.
  if (has("ekg_resting_hr", "ekg_hr", "ecg_resting", "ecg_hr")) return "ekg_resting_hr";
  if (has("resting_hr", "restinghr", "resting_heart", "restingheart"))
    return "resting_hr";
  if (has("hrv", "heart_rate_variability", "heartratevariability", "sdnn", "rmssd"))
    return "hrv";
  if (has("respirat", "breath")) return "respiratory_rate";
  if (has("spo2", "oxygen", "saturation")) return "spo2";
  if (has("vo2")) return "vo2max";

  if (has("body_fat", "bodyfat", "fat_percent")) return "body_fat";
  if (has("weight", "body_mass", "bodymass")) return "weight";

  if (has("training_load", "trainingload", "load")) return "training_load";
  if (has("recovery")) return "recovery_index";
  if (has("stress")) return "stress_index";

  // Clinical / CGM / lab metrics (checked after general ones to avoid false positives).
  // blood_glucose: covers CGM readings (Dexcom EGV, Abbott LibreLink glucose)
  // as well as manual fasting-glucose entries.
  // CGM glucose: "egv" must be matched precisely (it is a substring of "ecg_voltage"!).
  if (
    has("blood_glucose", "bloodglucose", "glucose", "cgm", "libre", "bgm") ||
    k === "egv" || k.startsWith("egv_") || k.endsWith("_egv")
  )
    return "blood_glucose";
  if (has("vitamin_d", "vitamind", "25oh", "25-oh")) return "lab_vitamin_d";
  if (has("ldl", "ldl_cholesterol", "ldlcholesterol")) return "lab_ldl";
  if (has("hba1c", "glycated", "hemoglobin_a1c")) return "lab_hba1c";
  if (has("crp", "c_reactive", "creactive", "hs-crp", "hscrp")) return "lab_crp";
  if (has("ferritin")) return "lab_ferritin";
  if (has("vitamin_b12", "vitaminb12", "cobalamin", "b12")) return "lab_vitamin_b12";
  if (has("tsh", "thyroid")) return "lab_tsh";
  // Note: ekg_resting_hr / ecg_resting_hr patterns are also handled above (before resting_hr).

  return null;
}

/**
 * Convert a CGM value from mmol/L to mg/dl.
 * 1 mmol/L = 18.0182 mg/dl (exact glucose molecular weight factor).
 */
export function mmolToMgDl(mmol: number): number {
  return mmol * 18.0182;
}

/** Resolve the canonical unit a metric is stored in. */
export function canonicalUnit(metric: CanonicalMetric): string {
  return SPECS[metric].unit;
}

/** Convert a raw value into the canonical unit for its metric. */
function toCanonicalValue(
  metric: CanonicalMetric,
  value: number,
  unit?: string | null,
): number {
  const u = (unit ?? "").trim().toLowerCase();
  const isHours = u === "h" || u === "hr" || u === "hrs" || u === "hour" || u === "hours";
  const isSeconds = u === "s" || u === "sec" || u === "secs" || u === "second" || u === "seconds";

  // Sleep / minute-based metrics: normalize to minutes.
  if (metric === "sleep_duration" || metric === "deep_sleep" || metric === "rem_sleep") {
    if (isHours) return value * 60;
    if (isSeconds) return value / 60;
    // Heuristic: a bare sleep value <= 24 is almost certainly hours.
    if (!u && value > 0 && value <= 24) return value * 60;
    return value;
  }
  if (metric === "active_energy") {
    // kJ -> kcal
    if (u === "kj") return value / 4.184;
    return value;
  }
  if (metric === "blood_glucose") {
    // CGM sensors (Abbott LibreLink, some Dexcom G6/G7 API responses) report
    // in mmol/L. Heuristic: values <= 35 are almost certainly mmol/L given
    // that normal fasting glucose in mg/dl is 70–130 and pathological highs
    // rarely exceed 600 mg/dl, while mmol/L values sit in the 2–33 range.
    if (u === "mmol/l" || u === "mmol" || (!u && value > 0 && value <= 35)) {
      return value * 18.0182;
    }
    return value;
  }
  return value;
}

/**
 * Convert a UTC instant to a local calendar date (YYYY-MM-DD) in `tz`.
 * Falls back to the UTC date if `tz` is absent or not a valid IANA zone.
 */
export function localDateInTimezone(d: Date, tz: string | null | undefined): string {
  if (tz) {
    try {
      // en-CA locale formats as YYYY-MM-DD, which is exactly what we need.
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(d);
    } catch {
      // Unknown / invalid timezone — fall through to UTC below.
    }
  }
  return d.toISOString().slice(0, 10);
}

/** The local calendar date (YYYY-MM-DD) a sample belongs to. */
export function sampleDate(s: RawSample): string {
  const raw = s.startTime ?? s.endTime;
  const d = raw ? new Date(raw) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return localDateInTimezone(d, s.timezone);
}

/**
 * Normalize raw samples into health_metrics insert rows. Unknown metric types
 * are dropped (we never invent data). Returns canonical rows + the set of
 * affected dates.
 */
export function normalizeSamples(
  userId: string,
  provider: string,
  samples: RawSample[],
): { metrics: InsertHealthMetric[]; dates: Set<string> } {
  // Keyed by the natural sample identity (metricType + startTime instant) so a
  // single import batch never carries two rows that collide on the upsert key —
  // Postgres rejects an ON CONFLICT DO UPDATE that would touch a row twice. The
  // last sample for an identity wins, which matches the upsert's own semantics.
  // (userId + provider are constant within a batch, so they're left out of the
  // in-memory key.)
  const byKey = new Map<string, InsertHealthMetric>();
  const dates = new Set<string>();

  for (const s of samples) {
    const metric = canonicalMetricFor(s.metricType);
    if (!metric) continue;
    if (typeof s.value !== "number" || Number.isNaN(s.value)) continue;
    const value = toCanonicalValue(metric, s.value, s.unit);
    const date = sampleDate(s);
    dates.add(date);
    // Always carry a resolvable startTime so day aggregation (a start_time range
    // query) reliably finds every metric, even manual entries without a time.
    const startTime = s.startTime
      ? new Date(s.startTime)
      : new Date(`${date}T12:00:00.000Z`);
    const key = `${metric}|${startTime.toISOString()}`;
    byKey.set(key, {
      userId,
      provider,
      metricType: metric,
      value,
      unit: canonicalUnit(metric),
      startTime,
      endTime: s.endTime ? new Date(s.endTime) : null,
      timezone: s.timezone ?? null,
      sourceDevice: s.sourceDevice ?? null,
      sourceApp: s.sourceApp ?? null,
      qualityScore: null,
      metadataJson: null,
    });
  }

  return { metrics: [...byKey.values()], dates };
}

interface MetricRow {
  metricType: string;
  value: number | null;
}

function aggregate(values: number[], agg: Agg): number {
  if (!values.length) return 0;
  switch (agg) {
    case "sum":
      return values.reduce((a, b) => a + b, 0);
    case "avg":
      return values.reduce((a, b) => a + b, 0) / values.length;
    case "max":
      return Math.max(...values);
    case "min":
      return Math.min(...values);
    case "last":
      return values[values.length - 1];
  }
}

// The key daily-summary signals used to gauge completeness (data quality).
const QUALITY_KEYS: CanonicalMetric[] = [
  "steps",
  "sleep_duration",
  "resting_hr",
  "hrv",
  "active_energy",
];

/**
 * Aggregate one day's canonical metric rows into a daily_health_summary insert
 * row. `workouts_count` is the count of workout samples, not a value sum.
 */
export function aggregateDay(
  userId: string,
  date: string,
  rows: MetricRow[],
): InsertDailyHealthSummary {
  const byMetric = new Map<CanonicalMetric, number[]>();
  let workoutCount = 0;
  for (const r of rows) {
    const m = r.metricType as CanonicalMetric;
    if (m === "workouts_count") {
      workoutCount += 1;
      continue;
    }
    if (!(m in SPECS)) continue;
    if (r.value == null) continue;
    const arr = byMetric.get(m) ?? [];
    arr.push(r.value);
    byMetric.set(m, arr);
  }

  const val = (m: CanonicalMetric): number | null => {
    const arr = byMetric.get(m);
    if (!arr || !arr.length) return null;
    return aggregate(arr, SPECS[m].agg);
  };

  const present = QUALITY_KEYS.filter((m) => byMetric.has(m)).length;
  const dataQuality = present / QUALITY_KEYS.length;

  const round = (v: number | null, d = 0): number | null =>
    v == null ? null : Math.round(v * 10 ** d) / 10 ** d;

  return {
    userId,
    date,
    steps: round(val("steps")) as number | null,
    activeEnergy: round(val("active_energy"), 1),
    workoutsCount: workoutCount > 0 ? workoutCount : null,
    exerciseMinutes: round(val("exercise_minutes")) as number | null,
    sleepDuration: round(val("sleep_duration")),
    deepSleep: round(val("deep_sleep")),
    remSleep: round(val("rem_sleep")),
    restingHr: round(val("resting_hr"), 1),
    avgHrv: round(val("hrv"), 1),
    respiratoryRate: round(val("respiratory_rate"), 1),
    spo2: round(val("spo2"), 1),
    vo2max: round(val("vo2max"), 1),
    weight: round(val("weight"), 1),
    bodyFat: round(val("body_fat"), 1),
    trainingLoad: round(val("training_load"), 1),
    recoveryIndex: round(val("recovery_index"), 1),
    stressIndex: round(val("stress_index"), 1),
    dataQualityScore: Math.round(dataQuality * 100) / 100,
    // Clinical / CGM columns (null when absent — never default to 0)
    bloodGlucose: round(val("blood_glucose"), 1),
    labVitaminD: round(val("lab_vitamin_d"), 1),
    labLdl: round(val("lab_ldl"), 1),
    labHba1c: round(val("lab_hba1c"), 1),
    labCrp: round(val("lab_crp"), 1),
    labFerritin: round(val("lab_ferritin"), 1),
    labVitaminB12: round(val("lab_vitamin_b12"), 1),
    labTsh: round(val("lab_tsh"), 2),
    ekgRestingHr: round(val("ekg_resting_hr"), 1),
  };
}
