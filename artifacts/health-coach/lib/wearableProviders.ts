/**
 * Wearable provider metadata for the Connected Apps screen.
 *
 * Describes the third-party wearable devices and services that FoodLoop can
 * connect to via OAuth. Each entry carries display metadata and the canonical
 * metric types the provider contributes so we can render the chip list.
 */

import type { HealthProvider } from "@workspace/api-client-react";

export type WearableProviderId = Extract<
  HealthProvider,
  "oura" | "whoop" | "garmin" | "fitbit" | "strava"
>;

export interface WearableProviderMeta {
  id: WearableProviderId;
  name: string;
  tagline: string;
  grantedPermissions: string[];
}

export const WEARABLE_PROVIDERS: WearableProviderMeta[] = [
  {
    id: "oura",
    name: "Oura Ring",
    tagline: "Schlaf · HRV · Readiness",
    grantedPermissions: [
      "sleep_duration",
      "deep_sleep",
      "rem_sleep",
      "hrv",
      "resting_hr",
      "spo2",
      "respiratory_rate",
      "recovery_index",
      "steps",
      "active_energy",
    ],
  },
  {
    id: "whoop",
    name: "WHOOP",
    tagline: "Recovery · Strain · Schlaf",
    grantedPermissions: [
      "sleep_duration",
      "deep_sleep",
      "rem_sleep",
      "hrv",
      "resting_hr",
      "respiratory_rate",
      "recovery_index",
      "training_load",
      "exercise_minutes",
      "workouts_count",
    ],
  },
  {
    id: "garmin",
    name: "Garmin",
    tagline: "Aktivität · VO₂max · Stress",
    grantedPermissions: [
      "steps",
      "active_energy",
      "exercise_minutes",
      "hrv",
      "resting_hr",
      "vo2max",
      "stress_index",
      "workouts_count",
    ],
  },
  {
    id: "fitbit",
    name: "Fitbit",
    tagline: "Schritte · Schlaf · Herzfrequenz",
    grantedPermissions: [
      "steps",
      "active_energy",
      "sleep_duration",
      "resting_hr",
      "spo2",
      "exercise_minutes",
    ],
  },
  {
    id: "strava",
    name: "Strava",
    tagline: "Workouts · Load · VO₂max",
    grantedPermissions: [
      "exercise_minutes",
      "active_energy",
      "workouts_count",
      "training_load",
      "vo2max",
    ],
  },
];

/** German label for a canonical metric key (subset used in wearable chip display). */
export const METRIC_LABELS: Record<string, string> = {
  sleep_duration: "Schlaf",
  deep_sleep: "Tiefschlaf",
  rem_sleep: "REM-Schlaf",
  hrv: "HRV",
  resting_hr: "Ruhepuls",
  spo2: "SpO₂",
  respiratory_rate: "Atemfrequenz",
  recovery_index: "Recovery",
  steps: "Schritte",
  active_energy: "Aktive Energie",
  exercise_minutes: "Trainingsmin.",
  workouts_count: "Workouts",
  training_load: "Trainingsload",
  vo2max: "VO₂max",
  stress_index: "Stress",
  body_fat: "Körperfett",
  weight: "Gewicht",
};

export function metricLabel(key: string): string {
  return METRIC_LABELS[key] ?? key;
}
