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
//   • Feedback quality                      10 pts
//   • Sleep-data quality                    10 pts
//   • HRV data quality                       5 pts
//
// Feedback quality scoring:
//   Positive kinds (helpful, i_did_it, too_easy) → raise confidence.
//   Negative kinds (not_helpful, too_hard)         → lower confidence.
//   The raw coverage score (number of interactions) is scaled 0–100,
//   then multiplied by a sentiment ratio derived from the last 20 entries.

import type { DayMetrics, DataSource } from "./types";
import type { LoopyFeedback } from "./twinMemory";

export type TwinStage = "Initial" | "Pattern" | "Adaptive" | "Predictive";

export interface StageCapability {
  id: string;
  label: string; // German short label
  description: string; // German, what this unlocks for the user
  unlockedAt: TwinStage; // which stage unlocks this capability
}

/** All capabilities across stages, in display order. */
export const STAGE_CAPABILITIES: StageCapability[] = [
  {
    id: "basic-status",
    label: "Grundstatus",
    description: "Biologischer Score, Pillar-Status und Tagesempfehlungen.",
    unlockedAt: "Initial",
  },
  {
    id: "cross-pillar",
    label: "Pillar-Wechselwirkungen",
    description: "Wie deine vier Säulen sich gegenseitig beeinflussen.",
    unlockedAt: "Initial",
  },
  {
    id: "what-changed",
    label: "Was hat sich verändert",
    description: "7/14-Tage-Vergleiche zeigen messbare Trends in deinen Metriken.",
    unlockedAt: "Initial",
  },
  {
    id: "personal-patterns",
    label: "Persönliche Muster",
    description: "Loopy erkennt deine persönlichen Korrelationen relativ zu deiner eigenen Baseline.",
    unlockedAt: "Pattern",
  },
  {
    id: "scenarios-generic",
    label: "Szenarien (allgemein)",
    description: "Was-wäre-wenn-Simulationen auf Basis deiner aktuellen Daten.",
    unlockedAt: "Pattern",
  },
  {
    id: "scenarios-personal",
    label: "Szenarien aus deiner History",
    description: "Prognosen aus deinen echten Vergleichstagen statt generischer Schätzung.",
    unlockedAt: "Adaptive",
  },
  {
    id: "personal-model",
    label: "Dein persönliches Modell",
    description: "Empfehlungen passen sich deinem einzigartigen Rhythmus und bestätigten Mustern an.",
    unlockedAt: "Adaptive",
  },
  {
    id: "tomorrow-outlook",
    label: "Morgen-Ausblick",
    description: "Loopy projiziert, wie sich aktuelle Trends auf morgen auswirken.",
    unlockedAt: "Predictive",
  },
];

export interface TwinStageMeta {
  stage: TwinStage;
  label: string; // German display label
  description: string;
  nextStageHint: string | null; // German: what to do to reach next stage
}

export const TWIN_STAGES: Record<TwinStage, TwinStageMeta> = {
  Initial: {
    stage: "Initial",
    label: "Erster Kontakt",
    description: "Loopy lernt dich gerade kennen — täglich einchecken hilft.",
    nextStageHint: "14 Tage Verlauf + Check-in-Konsistenz → Muster werden sichtbar.",
  },
  Pattern: {
    stage: "Pattern",
    label: "Muster werden sichtbar",
    description: "Loopy erkennt erste Muster in deinen Daten, relativ zu deiner eigenen Baseline.",
    nextStageHint: "30 Tage Verlauf + Ernährungslog + Wearable → persönliches Modell.",
  },
  Adaptive: {
    stage: "Adaptive",
    label: "Dein persönliches Modell",
    description: "Loopy passt Empfehlungen und Szenarien an deinen einzigartigen Rhythmus an.",
    nextStageHint: "60 Tage Verlauf + konstante Daten → vorausschauender Zwilling.",
  },
  Predictive: {
    stage: "Predictive",
    label: "Vorausschauender Zwilling",
    description: "Loopy kann kommende Trends frühzeitig erkennen und einen Morgen-Ausblick geben.",
    nextStageHint: null,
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
  /** Capabilities unlocked at or before the current stage. */
  unlockedCapabilities: StageCapability[];
  /** Capabilities locked to a future stage. */
  lockedCapabilities: StageCapability[];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

const STAGE_ORDER: TwinStage[] = ["Initial", "Pattern", "Adaptive", "Predictive"];

function stageIndex(s: TwinStage): number {
  return STAGE_ORDER.indexOf(s);
}

/**
 * Compute a 0–100 feedback quality score from the feedback list.
 *
 * Coverage: how many interactions have been given (capped at 10 for full coverage).
 * Sentiment: ratio of positive vs negative feedback in the last 20 entries.
 *   – positive kinds: helpful, i_did_it, too_easy
 *   – negative kinds: not_helpful, too_hard
 *   – neutral  kinds: explain_more
 *
 * Final score = coverage × sentimentMultiplier
 *   where sentimentMultiplier ∈ [0.4, 1.2]
 *   (Negative feedback can cut up to 60%; positive can boost up to 20%)
 */
export function computeFeedbackScore(feedbackList: LoopyFeedback[]): {
  score: number;
  positiveCount: number;
  negativeCount: number;
  totalCount: number;
} {
  const total = feedbackList.length;
  const coverageScore = clamp((total / 10) * 100, 0, 100);

  if (total === 0) {
    return { score: 0, positiveCount: 0, negativeCount: 0, totalCount: 0 };
  }

  const recent = feedbackList.slice(0, 20);
  let pos = 0;
  let neg = 0;
  for (const f of recent) {
    if (f.kind === "helpful" || f.kind === "i_did_it" || f.kind === "too_easy") pos++;
    if (f.kind === "not_helpful" || f.kind === "too_hard") neg++;
  }

  const rated = pos + neg;
  const sentimentRatio = rated > 0 ? pos / rated : 0.5; // default neutral
  // sentimentRatio 1.0 → multiplier 1.2; 0.5 → 1.0; 0.0 → 0.4
  const sentimentMultiplier = 0.4 + sentimentRatio * 0.8;

  const score = clamp(Math.round(coverageScore * sentimentMultiplier), 0, 100);
  return { score, positiveCount: pos, negativeCount: neg, totalCount: total };
}

/**
 * Compute the deterministic Twin Accuracy from available data.
 *
 * @param history      Full metrics history (ends with today)
 * @param sources      Connected data sources
 * @param feedbackList All stored Loopy feedback entries
 */
export function computeTwinAccuracy(
  history: DayMetrics[],
  sources: DataSource[],
  feedbackList: LoopyFeedback[],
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

  // ── Factor 5: Feedback quality (10 pts) ───────────────────────────────────
  // Evaluates both coverage AND sentiment direction of past feedback.
  const { score: feedbackScore, positiveCount, negativeCount, totalCount } = computeFeedbackScore(feedbackList);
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
  const patternsThisWeek = clamp(Math.floor(2 + (total / 100) * 5), 0, 7);

  // Feedback detail line
  const feedbackDetail =
    totalCount === 0
      ? "Noch keine Rückmeldungen"
      : negativeCount === 0
        ? `${totalCount} Rückmeldungen — alles positiv`
        : positiveCount > negativeCount
          ? `${totalCount} Rückmeldungen — überwiegend hilfreich`
          : `${totalCount} Rückmeldungen — ${negativeCount} negativ (senkt Gewichtung)`;

  // ── Stage capabilities ────────────────────────────────────────────────────
  const currentStageIdx = stageIndex(stage);
  const unlockedCapabilities = STAGE_CAPABILITIES.filter(
    (cap) => stageIndex(cap.unlockedAt) <= currentStageIdx,
  );
  const lockedCapabilities = STAGE_CAPABILITIES.filter(
    (cap) => stageIndex(cap.unlockedAt) > currentStageIdx,
  );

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
      { label: "Loopy-Feedback", value: feedbackScore, weight: 0.10, detail: feedbackDetail },
      { label: "Schlafdaten", value: sleepScore, weight: 0.10, detail: `${sleepDays}/${recentDays.length} Tage vorhanden` },
      { label: "HRV-Daten", value: hrvScore, weight: 0.05, detail: `${hrvDays}/${recentDays.length} Tage vorhanden` },
    ],
    completeness,
    missingSourceLabels: missing,
    patternsThisWeek,
    unlockedCapabilities,
    lockedCapabilities,
  };
}

export function getTwinStage(accuracyScore: number, historyDays: number): TwinStage {
  if (accuracyScore >= 80 && historyDays >= 60) return "Predictive";
  if (accuracyScore >= 60 && historyDays >= 30) return "Adaptive";
  if (accuracyScore >= 35 && historyDays >= 14) return "Pattern";
  return "Initial";
}
