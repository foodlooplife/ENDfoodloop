import { describe, it, expect } from "vitest";

import {
  canonicalMetricFor,
  canonicalUnit,
  normalizeSamples,
  aggregateDay,
  sampleDate,
  containsClinicalData,
  type RawSample,
} from "./normalize.js";

/**
 * Tests for the health normalization pipeline.
 *
 * These are pure-function tests — no DB, no HTTP. They verify the Raw →
 * Normalized → Aggregated path that feeds the score engine after a real
 * device import.
 */

// ---------------------------------------------------------------------------
// canonicalMetricFor — metric identifier mapping
// ---------------------------------------------------------------------------

describe("canonicalMetricFor", () => {
  it("maps Apple Health step count key", () => {
    expect(canonicalMetricFor("steps")).toBe("steps");
    expect(canonicalMetricFor("getDailyStepCountSamples")).toBe("steps");
    expect(canonicalMetricFor("step_count")).toBe("steps");
  });

  it("maps sleep keys, with stages taking priority", () => {
    expect(canonicalMetricFor("sleep_duration")).toBe("sleep_duration");
    expect(canonicalMetricFor("SleepSamples")).toBe("sleep_duration");
    expect(canonicalMetricFor("deep_sleep")).toBe("deep_sleep");
    expect(canonicalMetricFor("rem_sleep")).toBe("rem_sleep");
    // Generic "sleep" must NOT shadow the more specific stage keys.
    expect(canonicalMetricFor("DeepSleep")).toBe("deep_sleep");
    expect(canonicalMetricFor("RemSleep")).toBe("rem_sleep");
  });

  it("maps HRV aliases", () => {
    expect(canonicalMetricFor("hrv")).toBe("hrv");
    expect(canonicalMetricFor("heart_rate_variability")).toBe("hrv");
    expect(canonicalMetricFor("HeartRateVariabilityRmssd")).toBe("hrv");
    expect(canonicalMetricFor("rmssd")).toBe("hrv");
    expect(canonicalMetricFor("sdnn")).toBe("hrv");
  });

  it("maps resting HR (distinct from generic HR)", () => {
    expect(canonicalMetricFor("resting_hr")).toBe("resting_hr");
    expect(canonicalMetricFor("RestingHeartRate")).toBe("resting_hr");
    expect(canonicalMetricFor("resting_heart_rate")).toBe("resting_hr");
  });

  it("maps workout / exercise keys", () => {
    expect(canonicalMetricFor("workout")).toBe("workouts_count");
    expect(canonicalMetricFor("ExerciseSession")).toBe("exercise_minutes");
    expect(canonicalMetricFor("active_minutes")).toBe("exercise_minutes");
  });

  it("maps VO2max and SpO2", () => {
    expect(canonicalMetricFor("vo2max")).toBe("vo2max");
    expect(canonicalMetricFor("Vo2Max")).toBe("vo2max");
    expect(canonicalMetricFor("spo2")).toBe("spo2");
    expect(canonicalMetricFor("oxygen_saturation")).toBe("spo2");
    expect(canonicalMetricFor("OxygenSaturation")).toBe("spo2");
  });

  it("maps weight and body fat", () => {
    expect(canonicalMetricFor("weight")).toBe("weight");
    expect(canonicalMetricFor("body_mass")).toBe("weight");
    expect(canonicalMetricFor("body_fat")).toBe("body_fat");
    expect(canonicalMetricFor("BodyFat")).toBe("body_fat");
  });

  it("returns null for unknown keys", () => {
    expect(canonicalMetricFor("")).toBeNull();
    expect(canonicalMetricFor("unknown_type_xyz")).toBeNull();
  });

  it("now maps glucose and ecg aliases (clinical data addition)", () => {
    // These were previously unmapped — they now route to clinical canonical keys.
    expect(canonicalMetricFor("glucose")).toBe("blood_glucose");
    expect(canonicalMetricFor("ecg_hr")).toBe("ekg_resting_hr");
  });

  it("is case-insensitive", () => {
    expect(canonicalMetricFor("STEPS")).toBe("steps");
    expect(canonicalMetricFor("SleepDuration")).toBe("sleep_duration");
    expect(canonicalMetricFor("HRV")).toBe("hrv");
  });
});

// ---------------------------------------------------------------------------
// canonicalUnit
// ---------------------------------------------------------------------------

describe("canonicalUnit", () => {
  it("returns correct units for all metrics", () => {
    expect(canonicalUnit("steps")).toBe("count");
    expect(canonicalUnit("active_energy")).toBe("kcal");
    expect(canonicalUnit("sleep_duration")).toBe("min");
    expect(canonicalUnit("resting_hr")).toBe("bpm");
    expect(canonicalUnit("hrv")).toBe("ms");
    expect(canonicalUnit("spo2")).toBe("%");
    expect(canonicalUnit("vo2max")).toBe("ml/kg/min");
    expect(canonicalUnit("weight")).toBe("kg");
    expect(canonicalUnit("body_fat")).toBe("%");
  });
});

// ---------------------------------------------------------------------------
// normalizeSamples — Raw → health_metrics rows
// ---------------------------------------------------------------------------

function makeSample(overrides: Partial<RawSample> & { metricType: string; value: number }): RawSample {
  return {
    startTime: "2026-06-28T07:00:00.000Z",
    endTime: "2026-06-28T07:01:00.000Z",
    unit: null,
    timezone: null,
    sourceDevice: null,
    sourceApp: "Apple Health",
    ...overrides,
  };
}

describe("normalizeSamples", () => {
  it("maps a steps sample correctly", () => {
    const { metrics, dates } = normalizeSamples("user-1", "apple_health", [
      makeSample({ metricType: "steps", value: 8200 }),
    ]);
    expect(metrics.length).toBe(1);
    expect(metrics[0].metricType).toBe("steps");
    expect(metrics[0].value).toBe(8200);
    expect(metrics[0].unit).toBe("count");
    expect(metrics[0].userId).toBe("user-1");
    expect(metrics[0].provider).toBe("apple_health");
    expect(dates.has("2026-06-28")).toBe(true);
  });

  it("drops unknown metric types", () => {
    // blood_glucose is now a known canonical metric (CGM / clinical data).
    // ecg_voltage is still unknown (only ekg_resting_hr / ecg_resting_hr are canonical).
    const { metrics, dates } = normalizeSamples("user-1", "apple_health", [
      makeSample({ metricType: "ecg_voltage", value: 1.0 }),
    ]);
    expect(metrics.length).toBe(0);
    expect(dates.size).toBe(0);
  });

  it("normalizes blood_glucose as a known canonical metric", () => {
    const { metrics } = normalizeSamples("user-1", "dexcom", [
      makeSample({ metricType: "blood_glucose", value: 95, unit: "mg/dl" }),
    ]);
    expect(metrics.length).toBe(1);
    expect(metrics[0].metricType).toBe("blood_glucose");
    expect(metrics[0].value).toBe(95);
  });

  it("drops NaN values", () => {
    const { metrics } = normalizeSamples("user-1", "apple_health", [
      makeSample({ metricType: "steps", value: NaN }),
    ]);
    expect(metrics.length).toBe(0);
  });

  it("converts sleep hours to minutes", () => {
    const { metrics } = normalizeSamples("user-1", "apple_health", [
      makeSample({ metricType: "sleep_duration", value: 7.5, unit: "h" }),
    ]);
    expect(metrics.length).toBe(1);
    expect(metrics[0].value).toBe(450); // 7.5 * 60
  });

  it("converts sleep seconds to minutes", () => {
    const { metrics } = normalizeSamples("user-1", "apple_health", [
      makeSample({ metricType: "sleep_duration", value: 27000, unit: "seconds" }),
    ]);
    expect(metrics.length).toBe(1);
    expect(metrics[0].value).toBe(450); // 27000 / 60
  });

  it("applies bare-value sleep heuristic (≤24 = hours)", () => {
    const { metrics } = normalizeSamples("user-1", "apple_health", [
      makeSample({ metricType: "sleep_duration", value: 7.5, unit: null }),
    ]);
    expect(metrics.length).toBe(1);
    expect(metrics[0].value).toBe(450);
  });

  it("keeps sleep values already in minutes", () => {
    const { metrics } = normalizeSamples("user-1", "apple_health", [
      makeSample({ metricType: "sleep_duration", value: 450, unit: "min" }),
    ]);
    expect(metrics.length).toBe(1);
    expect(metrics[0].value).toBe(450);
  });

  it("converts kJ active energy to kcal", () => {
    const { metrics } = normalizeSamples("user-1", "apple_health", [
      makeSample({ metricType: "active_energy", value: 418.4, unit: "kj" }),
    ]);
    expect(metrics.length).toBe(1);
    // 418.4 / 4.184 ≈ 100
    expect(Math.abs((metrics[0].value ?? 0) - 100)).toBeLessThan(0.1);
  });

  it("assigns a noon startTime when startTime is missing", () => {
    const { metrics } = normalizeSamples("user-1", "apple_health", [
      { metricType: "weight", value: 80, startTime: null, unit: "kg" },
    ]);
    expect(metrics.length).toBe(1);
    const st = metrics[0].startTime as Date;
    expect(st instanceof Date).toBe(true);
    expect(st.toISOString().slice(11, 16)).toBe("12:00"); // noon UTC
  });

  it("collects affected dates from multiple samples", () => {
    const { dates } = normalizeSamples("user-1", "apple_health", [
      makeSample({ metricType: "steps", value: 5000, startTime: "2026-06-26T08:00:00Z" }),
      makeSample({ metricType: "steps", value: 6000, startTime: "2026-06-27T08:00:00Z" }),
      makeSample({ metricType: "hrv", value: 50, startTime: "2026-06-27T06:00:00Z" }),
      makeSample({ metricType: "steps", value: 8000, startTime: "2026-06-28T08:00:00Z" }),
    ]);
    expect(dates.size).toBe(3);
    expect(dates.has("2026-06-26")).toBe(true);
    expect(dates.has("2026-06-27")).toBe(true);
    expect(dates.has("2026-06-28")).toBe(true);
  });

  it("handles 100-sample batch without errors", () => {
    // Distinct instants so each sample is its own upsert key (real time-series).
    const samples: RawSample[] = Array.from({ length: 100 }, (_, i) => ({
      metricType: "steps",
      value: 100 + i,
      startTime: `2026-06-${String(1 + (i % 28)).padStart(2, "0")}T${String(i % 24).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}:00Z`,
    }));
    const { metrics } = normalizeSamples("user-1", "apple_health", samples);
    expect(metrics.length).toBe(100);
  });

  // The DB upsert key is (userId, provider, metricType, startTime). Two samples
  // in one batch that collapse to the same key would make Postgres reject the
  // ON CONFLICT DO UPDATE ("cannot affect row a second time"), so the batch is
  // pre-deduped here with the last sample winning.
  it("dedupes batch rows that share the upsert key (same metric + instant)", () => {
    const { metrics } = normalizeSamples("user-1", "apple_health", [
      makeSample({ metricType: "steps", value: 5000, startTime: "2026-06-28T08:00:00Z" }),
      makeSample({ metricType: "steps", value: 8000, startTime: "2026-06-28T08:00:00Z" }),
    ]);
    expect(metrics.length).toBe(1);
    expect(metrics[0].value).toBe(8000); // last write wins
  });

  it("dedupes missing-startTime samples that both fall to the noon fallback", () => {
    const { metrics } = normalizeSamples("user-1", "apple_health", [
      { metricType: "weight", value: 80, startTime: null, unit: "kg" },
      { metricType: "weight", value: 79.5, startTime: null, unit: "kg" },
    ]);
    expect(metrics.length).toBe(1);
    expect(metrics[0].value).toBe(79.5);
  });

  it("keeps same-metric samples at distinct instants (real time-series)", () => {
    const { metrics } = normalizeSamples("user-1", "apple_health", [
      makeSample({ metricType: "steps", value: 5000, startTime: "2026-06-28T08:00:00Z" }),
      makeSample({ metricType: "steps", value: 3000, startTime: "2026-06-28T16:00:00Z" }),
    ]);
    expect(metrics.length).toBe(2);
  });

  // Re-importing the same window must produce byte-identical rows so the DB
  // upsert overwrites in place rather than appending duplicates that would
  // double-count in the daily summary after a delete -> reconnect cycle.
  it("is idempotent: re-normalizing the same samples yields identical rows", () => {
    const raw: RawSample[] = [
      makeSample({ metricType: "steps", value: 9500, startTime: "2026-06-28T08:00:00Z" }),
      makeSample({ metricType: "hrv", value: 62, startTime: "2026-06-28T06:30:00Z" }),
      makeSample({ metricType: "sleep_duration", value: 7, unit: "h", startTime: "2026-06-28T00:30:00Z" }),
    ];
    const first = normalizeSamples("user-1", "apple_health", raw);
    const second = normalizeSamples("user-1", "apple_health", raw);
    expect(second.metrics.length).toBe(first.metrics.length);
    const key = (m: (typeof first.metrics)[number]) =>
      `${m.metricType}|${(m.startTime as Date).toISOString()}|${m.value}`;
    expect(second.metrics.map(key).sort()).toEqual(first.metrics.map(key).sort());
  });
});

// ---------------------------------------------------------------------------
// sampleDate
// ---------------------------------------------------------------------------

describe("sampleDate", () => {
  it("extracts the UTC date from startTime", () => {
    expect(sampleDate({ metricType: "steps", value: 100, startTime: "2026-06-28T07:00:00Z" })).toBe("2026-06-28");
  });

  it("falls back to endTime when startTime is missing", () => {
    expect(sampleDate({ metricType: "steps", value: 100, endTime: "2026-06-27T23:00:00Z" })).toBe("2026-06-27");
  });

  it("falls back to today for invalid timestamps", () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(sampleDate({ metricType: "steps", value: 100, startTime: "garbage" })).toBe(today);
  });
});

// ---------------------------------------------------------------------------
// aggregateDay — Canonical → DailySummary
// ---------------------------------------------------------------------------

describe("aggregateDay", () => {
  it("sums steps from multiple records", () => {
    const rows = [
      { metricType: "steps", value: 3000 },
      { metricType: "steps", value: 5000 },
    ];
    const s = aggregateDay("user-1", "2026-06-28", rows);
    expect(s.steps).toBe(8000);
  });

  it("averages HRV samples", () => {
    const rows = [
      { metricType: "hrv", value: 40 },
      { metricType: "hrv", value: 60 },
    ];
    const s = aggregateDay("user-1", "2026-06-28", rows);
    expect(s.avgHrv).toBe(50);
  });

  it("takes last value for weight", () => {
    const rows = [
      { metricType: "weight", value: 81 },
      { metricType: "weight", value: 80.5 },
    ];
    const s = aggregateDay("user-1", "2026-06-28", rows);
    expect(s.weight).toBe(80.5);
  });

  it("takes max for VO2max", () => {
    const rows = [
      { metricType: "vo2max", value: 48 },
      { metricType: "vo2max", value: 52 },
      { metricType: "vo2max", value: 50 },
    ];
    const s = aggregateDay("user-1", "2026-06-28", rows);
    expect(s.vo2max).toBe(52);
  });

  it("counts workout sessions as distinct records", () => {
    const rows = [
      { metricType: "workouts_count", value: 1 },
      { metricType: "workouts_count", value: 1 },
      { metricType: "workouts_count", value: 1 },
    ];
    const s = aggregateDay("user-1", "2026-06-28", rows);
    expect(s.workoutsCount).toBe(3); // row count, not sum of values
  });

  it("sets null for metrics with no data", () => {
    const rows = [{ metricType: "steps", value: 5000 }];
    const s = aggregateDay("user-1", "2026-06-28", rows);
    expect(s.avgHrv).toBeNull();
    expect(s.sleepDuration).toBeNull();
    expect(s.restingHr).toBeNull();
  });

  it("computes dataQualityScore based on key signals (5/5 = 1.0)", () => {
    const rows = [
      { metricType: "steps", value: 8000 },
      { metricType: "sleep_duration", value: 420 },
      { metricType: "resting_hr", value: 58 },
      { metricType: "hrv", value: 55 },
      { metricType: "active_energy", value: 400 },
    ];
    const s = aggregateDay("user-1", "2026-06-28", rows);
    expect(s.dataQualityScore).toBe(1);
  });

  it("partial quality score: 2 of 5 key signals = 0.4", () => {
    const rows = [
      { metricType: "steps", value: 8000 },
      { metricType: "resting_hr", value: 60 },
    ];
    const s = aggregateDay("user-1", "2026-06-28", rows);
    expect(s.dataQualityScore).toBe(0.4);
  });

  it("rounds numeric outputs to appropriate precision", () => {
    const rows = [
      { metricType: "hrv", value: 44.666 },
      { metricType: "resting_hr", value: 61.333 },
    ];
    const s = aggregateDay("user-1", "2026-06-28", rows);
    expect(s.avgHrv).toBe(44.7);
    expect(s.restingHr).toBe(61.3);
  });

  it("drops rows with null values", () => {
    const rows = [
      { metricType: "hrv", value: null },
      { metricType: "hrv", value: 55 },
    ];
    const s = aggregateDay("user-1", "2026-06-28", rows);
    expect(s.avgHrv).toBe(55);
  });

  it("returns all null for an empty row set (no data day)", () => {
    const s = aggregateDay("user-1", "2026-06-28", []);
    expect(s.steps).toBeNull();
    expect(s.avgHrv).toBeNull();
    expect(s.sleepDuration).toBeNull();
    expect(s.workoutsCount).toBeNull();
    expect(s.dataQualityScore).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// End-to-end pipeline: RawSamples → normalizeSamples → aggregateDay
// ---------------------------------------------------------------------------

describe("full pipeline", () => {
  it("Apple Health samples → daily summary", () => {
    const userId = "user-e2e";
    const provider = "apple_health";
    const date = "2026-06-28";

    const raw: RawSample[] = [
      { metricType: "steps", value: 9500, startTime: `${date}T08:00:00Z` },
      { metricType: "resting_hr", value: 57, startTime: `${date}T06:30:00Z` },
      { metricType: "hrv", value: 62, startTime: `${date}T06:30:00Z` },
      { metricType: "sleep_duration", value: 7, unit: "h", startTime: `${date}T00:30:00Z` },
      { metricType: "active_energy", value: 520, unit: "kcal", startTime: `${date}T10:00:00Z` },
      { metricType: "workout", value: 1, startTime: `${date}T10:00:00Z`, endTime: `${date}T11:00:00Z` },
      { metricType: "workout", value: 1, startTime: `${date}T18:00:00Z`, endTime: `${date}T18:45:00Z` },
      { metricType: "vo2max", value: 50, startTime: `${date}T10:00:00Z` },
    ];

    const { metrics, dates } = normalizeSamples(userId, provider, raw);
    expect(dates.has(date)).toBe(true);

    const dayRows = metrics.map((m) => ({ metricType: m.metricType, value: m.value ?? null }));
    const summary = aggregateDay(userId, date, dayRows);

    expect(summary.steps).toBe(9500);
    expect(summary.sleepDuration).toBe(420); // 7h → 420 min
    expect(summary.avgHrv).toBe(62);
    expect(summary.restingHr).toBe(57);
    expect(summary.activeEnergy).toBe(520);
    expect(summary.workoutsCount).toBe(2);
    expect(summary.vo2max).toBe(50);
    expect(summary.dataQualityScore).toBe(1);
  });

  it("Health Connect samples for Android", () => {
    const userId = "user-android";
    const provider = "google_health_connect";
    const date = "2026-06-28";

    const raw: RawSample[] = [
      { metricType: "Steps", value: 7200, startTime: `${date}T00:00:00Z`, endTime: `${date}T23:59:59Z` },
      { metricType: "ActiveCaloriesBurned", value: 380, unit: "kcal", startTime: `${date}T09:00:00Z` },
      { metricType: "SleepSession", value: 450, unit: "min", startTime: `${date}T00:00:00Z` },
      { metricType: "RestingHeartRate", value: 62, startTime: `${date}T06:00:00Z` },
      { metricType: "HeartRateVariabilityRmssd", value: 48, startTime: `${date}T06:00:00Z` },
      { metricType: "OxygenSaturation", value: 98, unit: "%", startTime: `${date}T06:00:00Z` },
    ];

    const { metrics } = normalizeSamples(userId, provider, raw);
    const dayRows = metrics.map((m) => ({ metricType: m.metricType, value: m.value ?? null }));
    const summary = aggregateDay(userId, date, dayRows);

    expect(summary.steps).toBe(7200);
    expect(summary.sleepDuration).toBe(450);
    expect(summary.restingHr).toBe(62);
    expect(summary.avgHrv).toBe(48);
    expect(summary.spo2).toBe(98);
    expect(summary.dataQualityScore).toBe(1);
  });

  it("mixed provider samples do not interfere with each other", () => {
    const userId = "user-multi";
    const date = "2026-06-28";

    const fromApple: RawSample[] = [
      { metricType: "steps", value: 5000, startTime: `${date}T08:00:00Z` },
      { metricType: "hrv", value: 60, startTime: `${date}T06:00:00Z` },
    ];
    const fromHC: RawSample[] = [
      { metricType: "steps", value: 3000, startTime: `${date}T16:00:00Z` },
      { metricType: "resting_hr", value: 58, startTime: `${date}T06:00:00Z` },
    ];

    const { metrics: appleMetrics } = normalizeSamples(userId, "apple_health", fromApple);
    const { metrics: hcMetrics } = normalizeSamples(userId, "google_health_connect", fromHC);

    const allRows = [...appleMetrics, ...hcMetrics].map((m) => ({
      metricType: m.metricType,
      value: m.value ?? null,
    }));
    const summary = aggregateDay(userId, date, allRows);

    expect(summary.steps).toBe(8000); // summed across both providers
    expect(summary.avgHrv).toBe(60);
    expect(summary.restingHr).toBe(58);
  });
});

// ──────────────────────────────────────────────────────────────────────────────
// Clinical data: CGM, lab values, EKG
// ──────────────────────────────────────────────────────────────────────────────

describe("canonicalMetricFor – CGM aliases", () => {
  it("maps 'blood_glucose' to blood_glucose", () => {
    expect(canonicalMetricFor("blood_glucose")).toBe("blood_glucose");
  });
  it("maps 'glucose' to blood_glucose", () => {
    expect(canonicalMetricFor("glucose")).toBe("blood_glucose");
  });
  it("maps 'cgm' to blood_glucose", () => {
    expect(canonicalMetricFor("cgm")).toBe("blood_glucose");
  });
  it("maps 'egv' (Dexcom estimated glucose value) to blood_glucose", () => {
    expect(canonicalMetricFor("egv")).toBe("blood_glucose");
  });
  it("maps 'libre' (Abbott) to blood_glucose", () => {
    expect(canonicalMetricFor("libre_glucose")).toBe("blood_glucose");
  });
});

describe("canonicalMetricFor – lab value aliases", () => {
  it("maps 'lab_vitamin_d' correctly", () => {
    expect(canonicalMetricFor("lab_vitamin_d")).toBe("lab_vitamin_d");
  });
  it("maps '25oh' (vitamin D) correctly", () => {
    expect(canonicalMetricFor("25oh_vitamin_d")).toBe("lab_vitamin_d");
  });
  it("maps 'lab_ldl' correctly", () => {
    expect(canonicalMetricFor("lab_ldl")).toBe("lab_ldl");
  });
  it("maps 'ldl_cholesterol' correctly", () => {
    expect(canonicalMetricFor("ldl_cholesterol")).toBe("lab_ldl");
  });
  it("maps 'lab_hba1c' correctly", () => {
    expect(canonicalMetricFor("lab_hba1c")).toBe("lab_hba1c");
  });
  it("maps 'hba1c' alias correctly", () => {
    expect(canonicalMetricFor("hba1c")).toBe("lab_hba1c");
  });
  it("maps 'lab_crp' / 'hscrp' correctly", () => {
    expect(canonicalMetricFor("lab_crp")).toBe("lab_crp");
    expect(canonicalMetricFor("hs-crp")).toBe("lab_crp");
    expect(canonicalMetricFor("hscrp")).toBe("lab_crp");
  });
  it("maps 'ferritin' correctly", () => {
    expect(canonicalMetricFor("ferritin")).toBe("lab_ferritin");
  });
  it("maps 'lab_vitamin_b12' / 'b12' correctly", () => {
    expect(canonicalMetricFor("lab_vitamin_b12")).toBe("lab_vitamin_b12");
    expect(canonicalMetricFor("b12")).toBe("lab_vitamin_b12");
  });
  it("maps 'lab_tsh' / 'thyroid' correctly", () => {
    expect(canonicalMetricFor("lab_tsh")).toBe("lab_tsh");
    expect(canonicalMetricFor("thyroid_stimulating")).toBe("lab_tsh");
  });
  it("maps 'ekg_resting_hr' correctly", () => {
    expect(canonicalMetricFor("ekg_resting_hr")).toBe("ekg_resting_hr");
    expect(canonicalMetricFor("ecg_hr")).toBe("ekg_resting_hr");
  });
  it("returns null for completely unknown metric", () => {
    expect(canonicalMetricFor("unknown_biomarker_xyz")).toBeNull();
  });
});

describe("normalizeSamples – CGM / Dexcom EGV samples (mg/dL native)", () => {
  const userId = "user-cgm-test";
  const date = "2026-06-01";
  const ts = `${date}T08:00:00Z`;

  it("maps dexcom EGV metric to blood_glucose", () => {
    const samples: RawSample[] = [
      { metricType: "egv", value: 98, unit: "mg/dl", startTime: ts, endTime: ts },
    ];
    const { metrics } = normalizeSamples(userId, "dexcom", samples);
    expect(metrics.length).toBeGreaterThan(0);
    const row = metrics.find((m) => m.metricType === "blood_glucose");
    expect(row).toBeDefined();
    expect(row!.value).toBe(98);
  });

  it("converts mmol/L Abbott samples to mg/dL", () => {
    const samples: RawSample[] = [
      { metricType: "glucose", value: 5.4, unit: "mmol/l", startTime: ts, endTime: ts },
    ];
    const { metrics } = normalizeSamples(userId, "abbott", samples);
    const row = metrics.find((m) => m.metricType === "blood_glucose");
    expect(row).toBeDefined();
    // 5.4 × 18.0182 ≈ 97.3
    expect(row!.value).toBeGreaterThan(96);
    expect(row!.value).toBeLessThan(99);
  });
});

describe("aggregateDay – clinical columns populated from normalized samples", () => {
  const userId = "user-agg-clinical";
  const date = "2026-06-15";
  const ts = `${date}T07:30:00Z`;

  it("populates bloodGlucose from blood_glucose metric", () => {
    const rows = [{ metricType: "blood_glucose", value: 92 }];
    const summary = aggregateDay(userId, date, rows as any);
    expect(summary.bloodGlucose).toBe(92);
  });

  it("populates labVitaminD", () => {
    const rows = [{ metricType: "lab_vitamin_d", value: 38 }];
    const summary = aggregateDay(userId, date, rows as any);
    expect(summary.labVitaminD).toBe(38);
  });

  it("populates labLdl", () => {
    const rows = [{ metricType: "lab_ldl", value: 105 }];
    const summary = aggregateDay(userId, date, rows as any);
    expect(summary.labLdl).toBe(105);
  });

  it("populates labHba1c", () => {
    const rows = [{ metricType: "lab_hba1c", value: 37.5 }];
    const summary = aggregateDay(userId, date, rows as any);
    expect(summary.labHba1c).toBe(37.5);
  });

  it("populates labTsh with 2 decimal precision", () => {
    const rows = [{ metricType: "lab_tsh", value: 2.456 }];
    const summary = aggregateDay(userId, date, rows as any);
    expect(summary.labTsh).toBe(2.46);
  });

  it("populates ekgRestingHr", () => {
    const rows = [{ metricType: "ekg_resting_hr", value: 62 }];
    const summary = aggregateDay(userId, date, rows as any);
    expect(summary.ekgRestingHr).toBe(62);
  });

  it("leaves clinical columns null when absent", () => {
    const rows = [{ metricType: "steps", value: 8000 }];
    const summary = aggregateDay(userId, date, rows as any);
    expect(summary.bloodGlucose).toBeNull();
    expect(summary.labVitaminD).toBeNull();
    expect(summary.labLdl).toBeNull();
    expect(summary.labHba1c).toBeNull();
    expect(summary.labCrp).toBeNull();
    expect(summary.labFerritin).toBeNull();
    expect(summary.labVitaminB12).toBeNull();
    expect(summary.labTsh).toBeNull();
    expect(summary.ekgRestingHr).toBeNull();
  });
});

describe("containsClinicalData — clinical-consent gate helper", () => {
  const sample = (metricType: string, value = 1): RawSample => ({ metricType, value });

  it("flags CGM glucose samples regardless of the declared metric-type casing/alias", () => {
    expect(containsClinicalData([sample("blood_glucose")])).toBe(true);
    expect(containsClinicalData([sample("EGV")])).toBe(true);
    expect(containsClinicalData([sample("libre_glucose")])).toBe(true);
  });

  it("flags lab and EKG metric samples", () => {
    expect(containsClinicalData([sample("vitamin_d")])).toBe(true);
    expect(containsClinicalData([sample("hba1c")])).toBe(true);
    expect(containsClinicalData([sample("ekg_resting_hr")])).toBe(true);
  });

  it("is false for ordinary wearable metrics", () => {
    expect(containsClinicalData([sample("steps"), sample("hrv"), sample("sleep_duration")])).toBe(false);
  });

  it("is false for an empty or all-unknown sample batch", () => {
    expect(containsClinicalData([])).toBe(false);
    expect(containsClinicalData([sample("totally_unknown_metric")])).toBe(false);
  });

  it("flags a batch that mixes clinical and non-clinical samples", () => {
    expect(containsClinicalData([sample("steps"), sample("blood_glucose")])).toBe(true);
  });
});
