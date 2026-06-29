/**
 * Seeded synthetic wearable data for demo mode.
 *
 * When a wearable provider's OAuth credentials are not configured,
 * we generate deterministic but realistic-looking health samples seeded
 * by the userId so each user gets unique-looking data.
 *
 * Data covers the last 30 days and maps onto the canonical metric vocabulary.
 */

import type { RawSample } from "../normalize";

function mulberry32(seed: number): () => number {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  }
  return h >>> 0;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function isoDate(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function dateTimeAt(date: string, hour: number, minute = 0): string {
  return `${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00.000Z`;
}

export interface WearableProvider {
  id: string;
  displayName: string;
}

const WEARABLE_PROVIDERS: Record<string, WearableProvider> = {
  oura: { id: "oura", displayName: "Oura Ring" },
  whoop: { id: "whoop", displayName: "WHOOP" },
  garmin: { id: "garmin", displayName: "Garmin" },
  fitbit: { id: "fitbit", displayName: "Fitbit" },
  strava: { id: "strava", displayName: "Strava" },
  dexcom: { id: "dexcom", displayName: "Dexcom" },
  abbott: { id: "abbott", displayName: "Abbott LibreLink" },
};

export function isWearableProvider(provider: string): boolean {
  return provider in WEARABLE_PROVIDERS;
}

export function wearableDisplayName(provider: string): string {
  return WEARABLE_PROVIDERS[provider]?.displayName ?? provider;
}

/**
 * Generate 30 days of plausible synthetic samples for the given wearable.
 * Seeded by (userId + provider) for per-user uniqueness.
 */
export function generateDemoSamples(userId: string, provider: string): RawSample[] {
  const seed = hashStr(userId + ":" + provider);
  const rng = mulberry32(seed);

  const samples: RawSample[] = [];
  const DAYS = 30;

  for (let dayAgo = DAYS; dayAgo >= 0; dayAgo--) {
    const date = isoDate(dayAgo);
    const dayRng = mulberry32(hashStr(date + provider + userId));

    switch (provider) {
      case "oura":
        pushOuraSamples(samples, date, dayRng, rng);
        break;
      case "whoop":
        pushWhoopSamples(samples, date, dayRng, rng);
        break;
      case "garmin":
        pushGarminSamples(samples, date, dayRng, rng);
        break;
      case "fitbit":
        pushFitbitSamples(samples, date, dayRng, rng);
        break;
      case "strava":
        pushStravaSamples(samples, date, dayRng, rng);
        break;
    }
  }

  return samples;
}

function pushOuraSamples(
  out: RawSample[],
  date: string,
  rng: () => number,
  _g: () => number,
): void {
  const sleepMin = clamp(Math.round((6.5 + rng() * 2) * 60), 300, 540);
  const deepMin = clamp(Math.round(sleepMin * (0.12 + rng() * 0.08)), 40, 100);
  const remMin = clamp(Math.round(sleepMin * (0.15 + rng() * 0.1)), 50, 120);
  const hrv = clamp(Math.round(38 + rng() * 30), 28, 90);
  const rhr = clamp(Math.round(50 + rng() * 15), 44, 70);
  const spo2 = clamp(+(97 + rng() * 2).toFixed(1), 95, 99.5);
  const respRate = clamp(+(13 + rng() * 3).toFixed(1), 12, 18);
  const recovery = clamp(Math.round(30 + rng() * 65), 20, 99);
  const tempDev = +((rng() * 0.6 - 0.3)).toFixed(2);

  const sleepStart = dateTimeAt(date, 22, Math.round(rng() * 60));
  const sleepEnd = dateTimeAt(date, 6, Math.round(rng() * 60));

  out.push({ metricType: "sleep_duration", value: sleepMin, unit: "min", startTime: sleepStart, endTime: sleepEnd, sourceApp: "Oura Ring" });
  out.push({ metricType: "deep_sleep", value: deepMin, unit: "min", startTime: sleepStart, endTime: sleepEnd, sourceApp: "Oura Ring" });
  out.push({ metricType: "rem_sleep", value: remMin, unit: "min", startTime: sleepStart, endTime: sleepEnd, sourceApp: "Oura Ring" });
  out.push({ metricType: "hrv", value: hrv, unit: "ms", startTime: sleepEnd, endTime: sleepEnd, sourceApp: "Oura Ring" });
  out.push({ metricType: "resting_hr", value: rhr, unit: "bpm", startTime: sleepEnd, endTime: sleepEnd, sourceApp: "Oura Ring" });
  out.push({ metricType: "spo2", value: spo2, unit: "%", startTime: sleepStart, endTime: sleepEnd, sourceApp: "Oura Ring" });
  out.push({ metricType: "respiratory_rate", value: respRate, unit: "rpm", startTime: sleepStart, endTime: sleepEnd, sourceApp: "Oura Ring" });
  out.push({ metricType: "recovery_index", value: recovery, unit: "%", startTime: sleepEnd, endTime: sleepEnd, sourceApp: "Oura Ring" });
  out.push({ metricType: "body_temperature_deviation", value: tempDev, unit: "°C", startTime: sleepStart, endTime: sleepEnd, sourceApp: "Oura Ring" });
}

function pushWhoopSamples(
  out: RawSample[],
  date: string,
  rng: () => number,
  _g: () => number,
): void {
  const sleepMin = clamp(Math.round((6.5 + rng() * 2) * 60), 300, 540);
  const hrv = clamp(Math.round(40 + rng() * 35), 28, 95);
  const rhr = clamp(Math.round(48 + rng() * 18), 42, 72);
  const recovery = clamp(Math.round(25 + rng() * 70), 15, 99);
  const strain = clamp(+(5 + rng() * 14).toFixed(1), 1, 21);
  const respRate = clamp(+(13.5 + rng() * 3).toFixed(1), 12, 18);
  const skinTemp = clamp(+(34 + rng() * 3).toFixed(1), 33, 37);

  const sleepStart = dateTimeAt(date, 23, Math.round(rng() * 45));
  const sleepEnd = dateTimeAt(date, 7, Math.round(rng() * 30));

  out.push({ metricType: "sleep_duration", value: sleepMin, unit: "min", startTime: sleepStart, endTime: sleepEnd, sourceApp: "WHOOP" });
  out.push({ metricType: "hrv", value: hrv, unit: "ms", startTime: sleepEnd, endTime: sleepEnd, sourceApp: "WHOOP" });
  out.push({ metricType: "resting_hr", value: rhr, unit: "bpm", startTime: sleepEnd, endTime: sleepEnd, sourceApp: "WHOOP" });
  out.push({ metricType: "recovery_index", value: recovery, unit: "%", startTime: sleepEnd, endTime: sleepEnd, sourceApp: "WHOOP" });
  out.push({ metricType: "training_load", value: strain, unit: "au", startTime: dateTimeAt(date, 12), endTime: dateTimeAt(date, 20), sourceApp: "WHOOP" });
  out.push({ metricType: "respiratory_rate", value: respRate, unit: "rpm", startTime: sleepStart, endTime: sleepEnd, sourceApp: "WHOOP" });
  out.push({ metricType: "skin_temperature", value: skinTemp, unit: "°C", startTime: sleepStart, endTime: sleepEnd, sourceApp: "WHOOP" });
}

function pushGarminSamples(
  out: RawSample[],
  date: string,
  rng: () => number,
  _g: () => number,
): void {
  const steps = clamp(Math.round(6000 + rng() * 8000), 2000, 18000);
  const energy = clamp(Math.round(250 + rng() * 400), 150, 750);
  const hrv = clamp(Math.round(35 + rng() * 30), 25, 80);
  const rhr = clamp(Math.round(52 + rng() * 16), 44, 72);
  const vo2max = clamp(+(38 + rng() * 20).toFixed(1), 32, 60);
  const stress = clamp(Math.round(20 + rng() * 55), 10, 80);
  const exerciseMin = clamp(Math.round(rng() * 90), 0, 90);
  const hasWorkout = rng() > 0.45;

  const actStart = dateTimeAt(date, 7);
  const actEnd = dateTimeAt(date, 20);

  out.push({ metricType: "steps", value: steps, unit: "count", startTime: actStart, endTime: actEnd, sourceApp: "Garmin Connect" });
  out.push({ metricType: "active_energy", value: energy, unit: "kcal", startTime: actStart, endTime: actEnd, sourceApp: "Garmin Connect" });
  out.push({ metricType: "hrv", value: hrv, unit: "ms", startTime: actStart, endTime: actStart, sourceApp: "Garmin Connect" });
  out.push({ metricType: "resting_hr", value: rhr, unit: "bpm", startTime: actStart, endTime: actStart, sourceApp: "Garmin Connect" });
  out.push({ metricType: "vo2max", value: vo2max, unit: "ml/kg/min", startTime: actStart, endTime: actStart, sourceApp: "Garmin Connect" });
  out.push({ metricType: "stress_index", value: stress, unit: "%", startTime: actStart, endTime: actEnd, sourceApp: "Garmin Connect" });
  if (exerciseMin > 0) {
    out.push({ metricType: "exercise_minutes", value: exerciseMin, unit: "min", startTime: dateTimeAt(date, 7), endTime: dateTimeAt(date, 8), sourceApp: "Garmin Connect" });
  }
  if (hasWorkout) {
    out.push({ metricType: "workouts_count", value: 1, unit: "count", startTime: dateTimeAt(date, 7), endTime: dateTimeAt(date, 8), sourceApp: "Garmin Connect" });
  }
}

function pushFitbitSamples(
  out: RawSample[],
  date: string,
  rng: () => number,
  _g: () => number,
): void {
  const steps = clamp(Math.round(5500 + rng() * 7000), 2000, 15000);
  const energy = clamp(Math.round(200 + rng() * 350), 120, 650);
  const sleepMin = clamp(Math.round((6 + rng() * 2.5) * 60), 270, 540);
  const rhr = clamp(Math.round(55 + rng() * 18), 45, 78);
  const spo2 = clamp(+(96.5 + rng() * 2).toFixed(1), 95, 99.5);
  const exerciseMin = clamp(Math.round(rng() * 60), 0, 60);

  const sleepStart = dateTimeAt(date, 23, Math.round(rng() * 60));
  const sleepEnd = dateTimeAt(date, 7, Math.round(rng() * 30));
  const actStart = dateTimeAt(date, 8);
  const actEnd = dateTimeAt(date, 22);

  out.push({ metricType: "steps", value: steps, unit: "count", startTime: actStart, endTime: actEnd, sourceApp: "Fitbit" });
  out.push({ metricType: "active_energy", value: energy, unit: "kcal", startTime: actStart, endTime: actEnd, sourceApp: "Fitbit" });
  out.push({ metricType: "sleep_duration", value: sleepMin, unit: "min", startTime: sleepStart, endTime: sleepEnd, sourceApp: "Fitbit" });
  out.push({ metricType: "resting_hr", value: rhr, unit: "bpm", startTime: sleepEnd, endTime: sleepEnd, sourceApp: "Fitbit" });
  out.push({ metricType: "spo2", value: spo2, unit: "%", startTime: sleepStart, endTime: sleepEnd, sourceApp: "Fitbit" });
  if (exerciseMin > 0) {
    out.push({ metricType: "exercise_minutes", value: exerciseMin, unit: "min", startTime: dateTimeAt(date, 8), endTime: dateTimeAt(date, 9), sourceApp: "Fitbit" });
  }
}

function pushStravaSamples(
  out: RawSample[],
  date: string,
  rng: () => number,
  _g: () => number,
): void {
  const hasWorkout = rng() > 0.35;
  if (!hasWorkout) return;

  const exerciseMin = clamp(Math.round(25 + rng() * 80), 20, 120);
  const energy = clamp(Math.round(200 + rng() * 600), 150, 900);
  const load = clamp(+(40 + rng() * 120).toFixed(1), 20, 200);
  const vo2max = clamp(+(40 + rng() * 18).toFixed(1), 34, 62);

  const workStart = dateTimeAt(date, 7, Math.round(rng() * 120));
  const workEnd = new Date(new Date(workStart).getTime() + exerciseMin * 60000).toISOString();

  out.push({ metricType: "exercise_minutes", value: exerciseMin, unit: "min", startTime: workStart, endTime: workEnd, sourceApp: "Strava" });
  out.push({ metricType: "active_energy", value: energy, unit: "kcal", startTime: workStart, endTime: workEnd, sourceApp: "Strava" });
  out.push({ metricType: "training_load", value: load, unit: "au", startTime: workStart, endTime: workEnd, sourceApp: "Strava" });
  out.push({ metricType: "vo2max", value: vo2max, unit: "ml/kg/min", startTime: workStart, endTime: workEnd, sourceApp: "Strava" });
  out.push({ metricType: "workouts_count", value: 1, unit: "count", startTime: workStart, endTime: workEnd, sourceApp: "Strava" });
}
