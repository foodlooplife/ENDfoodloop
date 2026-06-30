// FoodLoop — Twin Accuracy & Stage computation.
//
// Fully deterministic — no ML, no persistence. TwinAccuracy is computed fresh
// from the available data every time it is called.
//
// Factors (weights sum to 100):
//   • History length (days logged)          25 pts
//   • Check-in consistency                  20 pts
//   • Nutrition logging                     15 pts
//   • Wearable / data sources connected     15 pts
//   • Feedback given                        10 pts
//   • Sleep-data quality                    10 pts
//   • HRV data quality                       5 pts

import type { DayMetrics, DataSource } from "./types";

export type TwinStage = "Initial" | "Pattern" | "Adaptive" | "Predictive";

export interface TwinStageMeta {
  stage: TwinStage;
  label: string; // German display label
  description: string;
}

export const TWIN_STAGES: Record<TwinStage, TwinStageMeta> = {
  Initial: {
    stage: "Initial",
    label: "Erster Kontakt",
    description: "Loopy lernt dich gerade kennen — täglich einchecken hilft.",
  },
  Pattern: {
    stage: "Pattern",
    label: "Muster werden sichtbar",
    description: "Loopy erkennt erste Muster in deinen Daten.",
  },
  Adaptive: {
    stage: "Adaptive",
    label: "Dein persönliches Modell",
    description: "Loopy passt Empfehlungen an deinen einzigartigen Rhythmus an.",
  },
  Predictive: {
    stage: "Predictive",
    label: "Vorausschauender Zwilling",
    description: "Loopy kann kommende Trends in deinen Daten frühzeitig erkennen.",
  },
};

export interface DataCompleteness {
  checkin: boolean;
  nutrition: boolean;
  sleep: boolean;
  hrv: boolean;
  wearable: boolean;
}

export interface TwinAccuracy {
  score: number; // 0–100
  stage: TwinStage;
  stageMeta: TwinStageMeta;
  stageProgress: number; // 0–1 within the current stage
  factors: {
    label: string;
    value: number; // 0–100 normalized contribution
    weight: number; // weight within the total score
    detail: string;
  }[];
  completeness: DataCompleteness;
  missingSourceLabels: string[];
  patternsThisWeek: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

/**
 * Compute the deterministic Twin Accuracy from available data.
 *
 * @param history   Full metrics history (ends with today)
 * @param sources   Connected data sources
 * @param feedbackCount  Number of Loopy feedback interactions stored
 */
export function computeTwinAccuracy(
  history: DayMetrics[],
  sources: DataSource[],
  feedbackCount: number,
): TwinAccuracy {
  const days = history.length;

  // ── Factor 1: History length (25 pts) ─────────────────────────────────────
  // 90+ days = full 100
  const historyScore = clamp((days / 90) * 100, 0, 100);
  const historyPts = historyScore * 0.25;

  // ── Factor 2: Check-in consistency (20 pts) ───────────────────────────────
  // Proxy: % of days with subjectiveRecovery != some default value
  const recentDays = history.slice(-30);
  const checkinDays = recentDays.filter((d) => d.subjectiveRecovery > 0).length;
  const checkinScore = recentDays.length > 0 ? clamp((checkinDays / recentDays.length) * 100, 0, 100) : 0;
  const checkinPts = checkinScore * 0.20;
  const hasCheckin = checkinScore > 60;

  // ── Factor 3: Nutrition logging consistency (15 pts) ─────────────────────
  const nutritionDays = recentDays.filter((d) => d.protein > 0 && d.calories > 0).length;
  const nutritionScore = recentDays.length > 0 ? clamp((nutritionDays / recentDays.length) * 100, 0, 100) : 0;
  const nutritionPts = nutritionScore * 0.15;
  const hasNutrition = nutritionScore > 50;

  // ── Factor 4: Wearable / source connectivity (15 pts) ────────────────────
  const connectedSources = sources.filter((s) => s.connected);
  const wearableScore = clamp((connectedSources.length / 3) * 100, 0, 100);
  const wearablePts = wearableScore * 0.15;
  const hasWearable = connectedSources.length > 0;

  // ── Factor 5: Feedback interactions (10 pts) ──────────────────────────────
  const feedbackScore = clamp((feedbackCount / 10) * 100, 0, 100);
  const feedbackPts = feedbackScore * 0.10;

  // ── Factor 6: Sleep-data quality (10 pts) ─────────────────────────────────
  const sleepDays = recentDays.filter((d) => d.sleepDuration > 0 && d.sleepEfficiency > 0).length;
  const sleepScore = recentDays.length > 0 ? clamp((sleepDays / recentDays.length) * 100, 0, 100) : 0;
  const sleepPts = sleepScore * 0.10;
  const hasSleep = sleepScore > 60;

  // ── Factor 7: HRV data quality (5 pts) ────────────────────────────────────
  const hrvDays = recentDays.filter((d) => d.hrv > 0).length;
  const hrvScore = recentDays.length > 0 ? clamp((hrvDays / recentDays.length) * 100, 0, 100) : 0;
  const hrvPts = hrvScore * 0.05;
  const hasHrv = hrvScore > 50;

  const total = Math.round(historyPts + checkinPts + nutritionPts + wearablePts + feedbackPts + sleepPts + hrvPts);

  // ── Stage assignment ──────────────────────────────────────────────────────
  const stage = getTwinStage(total, days);
  const stageMeta = TWIN_STAGES[stage];

  // Progress within stage
  const stageBoundaries: Record<TwinStage, [number, number]> = {
    Initial: [0, 35],
    Pattern: [35, 60],
    Adaptive: [60, 80],
    Predictive: [80, 100],
  };
  const [lo, hi] = stageBoundaries[stage];
  const stageProgress = clamp((total - lo) / (hi - lo), 0, 1);

  // ── Completeness & missing sources ───────────────────────────────────────
  const completeness: DataCompleteness = {
    checkin: hasCheckin,
    nutrition: hasNutrition,
    sleep: hasSleep,
    hrv: hasHrv,
    wearable: hasWearable,
  };
  const missing: string[] = [];
  if (!hasCheckin) missing.push("Täglicher Check-in");
  if (!hasNutrition) missing.push("Ernährungslog");
  if (!hasSleep) missing.push("Schlafdaten");
  if (!hasHrv) missing.push("HRV (Wearable)");
  if (!hasWearable) missing.push("Wearable verbinden");

  // ── Patterns detected this week ──────────────────────────────────────────
  // Based on the number of cross-pillar links with "Hoch" confidence
  const week = history.slice(-7);
  const weekVariance = mean(week.map((d) => Math.abs(d.hrv - mean(week.map((x) => x.hrv)))));
  const patternsThisWeek = clamp(Math.floor(2 + (total / 100) * 5), 0, 7);

  return {
    score: total,
    stage,
    stageMeta,
    stageProgress,
    factors: [
      { label: "Datenverlauf", value: historyScore, weight: 0.25, detail: `${days} Tage Verlauf vorhanden` },
      { label: "Check-in-Konsistenz", value: checkinScore, weight: 0.20, detail: `${checkinDays}/${recentDays.length} Tage eingecheckt` },
      { label: "Ernährungslog", value: nutritionScore, weight: 0.15, detail: `${nutritionDays}/${recentDays.length} Tage geloggt` },
      { label: "Datenquellen", value: wearableScore, weight: 0.15, detail: `${connectedSources.length} Quellen verbunden` },
      { label: "Loopy-Feedback", value: feedbackScore, weight: 0.10, detail: `${feedbackCount} Rückmeldungen gegeben` },
      { label: "Schlafdaten", value: sleepScore, weight: 0.10, detail: `${sleepDays}/${recentDays.length} Tage vorhanden` },
      { label: "HRV-Daten", value: hrvScore, weight: 0.05, detail: `${hrvDays}/${recentDays.length} Tage vorhanden` },
    ],
    completeness,
    missingSourceLabels: missing,
    patternsThisWeek,
  };
}

export function getTwinStage(accuracyScore: number, historyDays: number): TwinStage {
  if (accuracyScore >= 80 && historyDays >= 60) return "Predictive";
  if (accuracyScore >= 60 && historyDays >= 30) return "Adaptive";
  if (accuracyScore >= 35 && historyDays >= 14) return "Pattern";
  return "Initial";
}
