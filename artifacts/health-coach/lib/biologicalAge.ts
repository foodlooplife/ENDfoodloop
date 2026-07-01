// FoodLoop — Biologisches Alter
//
// Deterministisch aus bereits berechneten Pillar-Metric-Scores (ScoreResult)
// abgeleitet. Keine eigenen Metrik-Normalisierungen — alle Scores kommen
// direkt aus dem scoreEngine über computeScore().
//
// Vier Faktoren (genau wie in der Task-Spec):
//   HRV-Score          30 % → recover-Pillar, Metric "hrv"
//   Schlafqualität     25 % → Durchschnitt der Schlaf-Metrics (duration / eff / cons)
//   Bewegungslast      25 % → move-Pillar Metrics "load_balance" + "acwr" (50/50)
//   Ernährungs-Adherence 20 % → fuel-Pillar Metrics "protein" + "calorie_consistency" + "meal_timing" (gleich gewichtet)
//
// Für den 90-Tage-Trend wird computeScore() pro Tag aufgerufen (identisch
// zur App-internen Score-Berechnung → keine Drift, kein eigener Score-Code).

import { computeScore } from "./scoreEngine";
import type { DayMetrics, MetricBreakdown, ScoreResult } from "./scoreEngine";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type BioAgeFactor = "hrv" | "sleep" | "movement" | "nutrition";

export interface BiologicalAgeFactor {
  key: BioAgeFactor;
  label: string;
  score: number;   // 0–100 (from scoreEngine metric output)
  weight: number;  // summen zu 1.0
  deltaYears: number; // signed contribution (negative = jünger)
}

export interface BiologicalAgeTrendPoint {
  date: string;
  biologicalAge: number;
}

export interface BiologicalAgeResult {
  /** Berechnetes biologisches Alter in Jahren. Nutzt chronologicalAge als Referenz;
   *  wenn kein Geburtstag gesetzt, wird ein demographischer Referenzwert (0 = neutral)
   *  als Basis verwendet — chronologicalAge ist dann null. */
  biologicalAge: number;
  /** Tatsächliches Alter aus HealthProfile.dateOfBirth; null wenn nicht gesetzt. */
  chronologicalAge: number | null;
  /** Signed delta in Jahren (negativ = jünger, positiv = älter). */
  delta: number;
  factors: BiologicalAgeFactor[];
  dominantFactor: {
    key: BioAgeFactor;
    label: string;
    direction: "positive" | "negative";
    statement: string; // Loopy-Erklärungszeile
  };
  trend90d: BiologicalAgeTrendPoint[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Gewichte & Konstanten
// ─────────────────────────────────────────────────────────────────────────────

const WEIGHTS: Record<BioAgeFactor, number> = {
  hrv: 0.30,
  sleep: 0.25,
  movement: 0.25,
  nutrition: 0.20,
};

/** Maximale Altersdifferenz (Gesamtspanne ±MAX_DELTA Jahre). */
const MAX_DELTA = 10;

const FACTOR_LABEL: Record<BioAgeFactor, string> = {
  hrv: "HRV",
  sleep: "Schlafqualität",
  movement: "Bewegungslast",
  nutrition: "Ernährungs-Adherence",
};

// ─────────────────────────────────────────────────────────────────────────────
// Hilfsfunktionen
// ─────────────────────────────────────────────────────────────────────────────

/** Extrahiert den score-Wert für einen Metric-Key aus einem Array; 50 als Fallback. */
function metricScore(metrics: MetricBreakdown[], key: string): number {
  return metrics.find((m) => m.key === key)?.score ?? 50;
}

/**
 * Berechnet den Delta-Beitrag eines Faktors.
 * Score 50 → 0 Delta; Score 100 → max. negativ (jünger); Score 0 → max. positiv (älter).
 */
function factorDelta(factorScore: number, weight: number): number {
  const ratio = (50 - factorScore) / 50;
  return weight * MAX_DELTA * ratio;
}

/** Extrahiert die vier standardisierten Faktor-Scores aus einem ScoreResult. */
function extractFactorScores(score: ScoreResult): {
  hrv: number;
  sleep: number;
  movement: number;
  nutrition: number;
} {
  const rec = score.pillars.recover.metrics;
  const mov = score.pillars.move.metrics;
  const fue = score.pillars.fuel.metrics;

  // HRV: direkt der "hrv"-Metric aus dem Recover-Pillar
  const hrv = metricScore(rec, "hrv");

  // Schlafqualität: Durchschnitt von Schlafdauer, -effizienz und -konsistenz
  const sleepDur = metricScore(rec, "sleep_duration");
  const sleepEff = metricScore(rec, "sleep_efficiency");
  const sleepCon = metricScore(rec, "sleep_consistency");
  const sleep = (sleepDur + sleepEff + sleepCon) / 3;

  // Bewegungslast vs Baseline: TSB-basierter "load_balance" + Verhältnis "acwr" (50/50)
  const loadBal = metricScore(mov, "load_balance");
  const acwr = metricScore(mov, "acwr");
  const movement = (loadBal + acwr) / 2;

  // Ernährungs-Adherence: Protein + Kalorien-Konstanz + Meal Timing (gleich gewichtet)
  const protein = metricScore(fue, "protein");
  const calCons = metricScore(fue, "calorie_consistency");
  const mealTim = metricScore(fue, "meal_timing");
  const nutrition = (protein + calCons + mealTim) / 3;

  return { hrv, sleep, movement, nutrition };
}

/** Loopy-Erklärungszeile für den dominanten Faktor. */
function loopyStatement(
  key: BioAgeFactor,
  direction: "positive" | "negative",
  deltaAbs: number,
): string {
  const y = Math.round(deltaAbs * 10) / 10;
  const yr = `${y.toFixed(1)} ${y === 1 ? "Jahr" : "Jahre"}`;
  if (direction === "positive") {
    switch (key) {
      case "hrv":        return `Deine HRV ist stark — sie macht dich ${yr} jünger.`;
      case "sleep":      return `Deine Schlafqualität zahlt ${yr} auf dein biologisches Alter ein.`;
      case "movement":   return `Deine ausgewogene Trainingslast spart dir ${yr}.`;
      case "nutrition":  return `Deine Ernährungs-Adherence macht dich ${yr} jünger.`;
    }
  } else {
    switch (key) {
      case "hrv":        return `Niedrige HRV kostet dich gerade ${yr} biologisch.`;
      case "sleep":      return `Schlechte Schlafqualität wirkt ${yr} alter auf deinen Körper.`;
      case "movement":   return `Deine aktuelle Trainingslast belastet dich um ${yr}.`;
      case "nutrition":  return `Unausgewogene Ernährung lässt dich ${yr} älter erscheinen.`;
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Chronologisches Alter
// ─────────────────────────────────────────────────────────────────────────────

export function chronologicalAgeFromProfile(dateOfBirth: string): number | null {
  if (!dateOfBirth) return null;
  const parts = dateOfBirth.split("-");
  if (parts.length < 2) return null;
  const year = parseInt(parts[0], 10);
  if (!year || isNaN(year)) return null;
  const month = parseInt(parts[1], 10) - 1;
  const day = parts[2] ? parseInt(parts[2], 10) : 1;
  const birth = new Date(year, month, day);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  if (
    today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())
  ) {
    age--;
  }
  if (age < 1 || age > 120) return null;
  return age;
}

// ─────────────────────────────────────────────────────────────────────────────
// Haupt-Berechnung
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Berechnet das biologische Alter deterministisch aus bereits berechneten
 * Pillar-Metric-Scores (scoreEngine).
 *
 * @param score   Aktuelles ScoreResult (heute)
 * @param history Vollständige DayMetrics-Historie (für den 90-Tage-Trend)
 * @param dateOfBirth HealthProfile.dateOfBirth im Format YYYY-MM-DD oder ""
 */
export function computeBiologicalAge(
  score: ScoreResult,
  history: DayMetrics[],
  dateOfBirth: string,
): BiologicalAgeResult {
  const chronologicalAge = chronologicalAgeFromProfile(dateOfBirth);

  // ── Heutige Faktor-Scores aus ScoreResult ──────────────────────────────────
  const fs = extractFactorScores(score);

  const factors: BiologicalAgeFactor[] = (
    ["hrv", "sleep", "movement", "nutrition"] as BioAgeFactor[]
  ).map((key) => {
    const s = fs[key];
    const d = factorDelta(s, WEIGHTS[key]);
    return { key, label: FACTOR_LABEL[key], score: s, weight: WEIGHTS[key], deltaYears: d };
  });

  const delta = factors.reduce((sum, f) => sum + f.deltaYears, 0);

  // Biologisches Alter: Referenzalter + Delta.
  // Wenn kein Geburtstag: Referenz 0 (delta wird als offset von "neutral" gezeigt).
  const biologicalAge = chronologicalAge != null
    ? Math.round(Math.max(10, Math.min(120, chronologicalAge + delta)))
    : 0; // 0 = kein Geburtstag bekannt; UI zeigt stattdessen CTA

  // ── Dominanter Faktor ──────────────────────────────────────────────────────
  const dominant = factors.reduce((a, b) =>
    Math.abs(a.deltaYears) >= Math.abs(b.deltaYears) ? a : b,
  );
  const direction: "positive" | "negative" = dominant.deltaYears <= 0 ? "positive" : "negative";

  const dominantFactor = {
    key: dominant.key,
    label: dominant.label,
    direction,
    statement: loopyStatement(dominant.key, direction, Math.abs(dominant.deltaYears)),
  };

  // ── 90-Tage-Trend: computeScore() pro Tag (scoreEngine) ────────────────────
  const win = history.slice(-90);
  const trend90d: BiologicalAgeTrendPoint[] = win.map((day, idx) => {
    const prior = win.slice(0, idx);
    const dayScore = computeScore(day, prior);
    const dayFs = extractFactorScores(dayScore);
    const dayDelta = (["hrv", "sleep", "movement", "nutrition"] as BioAgeFactor[]).reduce(
      (sum, key) => sum + factorDelta(dayFs[key], WEIGHTS[key]),
      0,
    );
    const ba = chronologicalAge != null
      ? Math.round(Math.max(10, Math.min(120, chronologicalAge + dayDelta)))
      : 0;
    return { date: day.date, biologicalAge: ba };
  });

  return {
    biologicalAge,
    chronologicalAge,
    delta,
    factors,
    dominantFactor,
    trend90d,
  };
}
