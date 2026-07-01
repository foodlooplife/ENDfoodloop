// FoodLoop — Future-Self Trajectory Engine.
//
// Extrapolates key health metrics 30 days into the future using linear
// regression on the last 14 days of history. Two paths are produced:
//
//   baseline  — if current habits continue unchanged
//   optimized — if the Top-3 Loopy recommendations are followed
//
// All calculations are:
//   • Deterministic (seeded by the history data, no randomness)
//   • Local-only (no LLM, no server)
//   • Conservative (capped improvements, no medical promises)
//
// Output types are consumed by FutureSelfPanel.tsx.

import { computeScore } from "@workspace/score-engine";
import type { DayMetrics, PillarKey } from "@workspace/score-engine";
import type { TwinRecommendation } from "./digitalTwin";

// ─────────────────────────────────────────────────────────────────────────────
// Public types
// ─────────────────────────────────────────────────────────────────────────────

/** A projected snapshot of a user's health in 30 days. */
export interface TrajectorySnapshot {
  /** Projected Biological Score (0-100). */
  score: number;
  /**
   * Projected biological-age delta in years.
   * Negative = biologically younger than chronological age.
   * Conservative illustrative estimate — not a clinical measurement.
   */
  bioAgeDelta: number;
  /** Projected average sleep hours per night. */
  sleepHours: number;
  /** Projected average HRV (ms). */
  hrv: number;
  /**
   * Projected average energy level, expressed as a 0–100 percentage
   * converted from the 1-5 subjective recovery/mood/focus blend.
   */
  energy: number;
}

/** Full trajectory output from computeTrajectory. */
export interface TrajectoryResult {
  /** Extrapolated snapshot if current habits continue. */
  baseline: TrajectorySnapshot;
  /** Extrapolated snapshot if Top-3 Loopy recommendations are followed. */
  optimized: TrajectorySnapshot;
  /** The highest-priority recommendation (drives the CTA). */
  topRec: TwinRecommendation | null;
  /** Two-sentence German narrative from Loopy. */
  loopyStatement: string;
  /** In-app route for the CTA button ("Plan starten"). */
  pillarRoute: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────────────────────────────────────

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Compute the ordinary-least-squares slope of a series.
 * Returns 0 when the denominator is zero (flat or single-point).
 */
function linearSlope(ys: number[]): number {
  const n = ys.length;
  if (n < 2) return 0;
  const xMean = (n - 1) / 2;
  const yMean = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - xMean) * (ys[i] - yMean);
    den += (i - xMean) * (i - xMean);
  }
  return den === 0 ? 0 : num / den;
}

/**
 * Map a projected Biological Score to an illustrative biological-age delta.
 * Conservative and non-clinical — purely for motivation framing.
 */
function scoreToAgeDelta(score: number): number {
  if (score >= 88) return -3.0;
  if (score >= 78) return -1.5;
  if (score >= 68) return 0.0;
  if (score >= 58) return 1.5;
  return 2.5;
}

/** German pillar label used in the Loopy narrative. */
const PILLAR_DE: Record<PillarKey, string> = {
  recover: "Erholung",
  move: "Bewegung",
  fuel: "Ernährung",
  mind: "Stressregulation",
};

// ─────────────────────────────────────────────────────────────────────────────
// Main engine
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Compute a deterministic 30-day trajectory from 90 days of history plus
 * the current Loopy Top-3 recommendations.
 *
 * @param history        Full metrics history (most recent day last).
 *                       Should be at least 14 days for meaningful regression.
 * @param recommendations Top-3 TwinRecommendations from computeTwinRecommendations.
 */
export function computeTrajectory(
  history: DayMetrics[],
  recommendations: TwinRecommendation[],
): TrajectoryResult {
  const topRec = recommendations[0] ?? null;
  const pillarRoute = topRec?.route ?? "/pillar/recover";

  // ── Fallback for insufficient data ────────────────────────────────────────
  if (history.length < 7) {
    const neutral: TrajectorySnapshot = {
      score: 65,
      bioAgeDelta: 0,
      sleepHours: 7.5,
      hrv: 60,
      energy: 60,
    };
    return {
      baseline: neutral,
      optimized: neutral,
      topRec,
      loopyStatement:
        "Noch zu wenige Datenpunkte fuer eine belastbare Projektion. " +
        "Taeglich einchecken hilft Loopy, deinen Trend zu erkennen.",
      pillarRoute,
    };
  }

  // ── Sliding-window score series (last 14 days) ───────────────────────────
  // Re-compute the Biological Score for each of the last 14 history slices.
  // We keep the full history prefix so the 28-day baseline stays stable.
  const WINDOW = Math.min(14, history.length);
  const scoreSeries: number[] = [];
  for (let i = WINDOW; i >= 1; i--) {
    const sub = history.slice(0, history.length - i + 1);
    const subDay = sub[sub.length - 1];
    const subHist = sub.slice(0, -1);
    try {
      scoreSeries.push(computeScore(subDay, subHist).total);
    } catch {
      scoreSeries.push(65);
    }
  }

  // ── Raw metric series (last 14 days) ─────────────────────────────────────
  const window14 = history.slice(-WINDOW);
  const sleepSeries = window14.map((d) => d.sleepDuration / 60); // convert min → hours
  const hrvSeries = window14.map((d) => d.hrv);
  const energySeries = window14.map(
    (d) => (d.subjectiveRecovery + d.mood + d.focus) / 3,
  ); // 1-5 blend

  // ── Slopes (change per day) ──────────────────────────────────────────────
  const scoreSlope = linearSlope(scoreSeries);
  const sleepSlope = linearSlope(sleepSeries);
  const hrvSlope = linearSlope(hrvSeries);
  const energySlope = linearSlope(energySeries);

  // ── Current values ───────────────────────────────────────────────────────
  const today = history[history.length - 1];
  const currentScore = scoreSeries[scoreSeries.length - 1] ?? 65;
  const currentSleep = today.sleepDuration / 60;
  const currentHrv = today.hrv;
  const currentEnergy = (today.subjectiveRecovery + today.mood + today.focus) / 3;

  // ── Baseline projection (30 days at current slope, hard-clamped) ─────────
  const DAYS = 30;
  const baseScore = clamp(Math.round(currentScore + scoreSlope * DAYS), 20, 100);
  const baseSleep = round1(clamp(currentSleep + sleepSlope * DAYS, 4.0, 10.0));
  const baseHrv = round1(clamp(currentHrv + hrvSlope * DAYS, 20, 140));
  const baseEnergyRaw = clamp(currentEnergy + energySlope * DAYS, 1, 5);
  const baseEnergy = Math.round(((baseEnergyRaw - 1) / 4) * 100); // → 0-100 %

  // ── Recommendation-driven improvements ───────────────────────────────────
  // Each of the Top-3 recommendations contributes conservative boosts.
  // Boosts are additive across recs but hard-capped to avoid over-promising.
  let scoreBoost = 0;
  let sleepBoost = 0;
  let hrvBoost = 0;
  let energyBoost = 0; // raw 1-5 units

  for (const rec of recommendations.slice(0, 3)) {
    switch (rec.pillar) {
      case "recover":
        scoreBoost += 4.5;
        sleepBoost += 0.35;
        hrvBoost += 3.5;
        energyBoost += 0.20;
        break;
      case "move":
        scoreBoost += 3.5;
        hrvBoost += 2.0;
        energyBoost += 0.30;
        break;
      case "fuel":
        scoreBoost += 3.0;
        sleepBoost += 0.15;
        energyBoost += 0.25;
        break;
      case "mind":
        scoreBoost += 3.5;
        hrvBoost += 2.5;
        energyBoost += 0.25;
        sleepBoost += 0.20;
        break;
    }
  }

  // Hard caps — no over-promising
  scoreBoost = Math.min(scoreBoost, 12);
  sleepBoost = Math.min(sleepBoost, 0.75);
  hrvBoost = Math.min(hrvBoost, 9);
  energyBoost = Math.min(energyBoost, 0.65);

  const optScore = clamp(baseScore + Math.round(scoreBoost), 20, 100);
  const optSleep = round1(clamp(baseSleep + sleepBoost, 4.0, 10.0));
  const optHrv = round1(clamp(baseHrv + hrvBoost, 20, 140));
  const optEnergyRaw = clamp(baseEnergyRaw + energyBoost, 1, 5);
  const optEnergy = Math.round(((optEnergyRaw - 1) / 4) * 100); // → 0-100 %

  const baseline: TrajectorySnapshot = {
    score: baseScore,
    bioAgeDelta: round1(scoreToAgeDelta(baseScore)),
    sleepHours: baseSleep,
    hrv: Math.round(baseHrv),
    energy: baseEnergy,
  };
  const optimized: TrajectorySnapshot = {
    score: optScore,
    bioAgeDelta: round1(scoreToAgeDelta(optScore)),
    sleepHours: optSleep,
    hrv: Math.round(optHrv),
    energy: optEnergy,
  };

  // ── Loopy narrative (2 German sentences) ─────────────────────────────────
  const scoreDelta = optScore - baseScore;
  const trendWord =
    scoreSlope > 0.12
      ? "positiv entwickelt"
      : scoreSlope < -0.12
        ? "leicht gesunken"
        : "stabil gehalten";

  const topPillarDE = topRec ? PILLAR_DE[topRec.pillar] : "deine Gewohnheiten";

  const sentence1 = `Dein Score hat sich in den letzten 14 Tagen ${trendWord} — bei aktueller Bahn erreichst du in 30 Tagen ${baseScore} Punkte.`;
  const sentence2 =
    scoreDelta >= 2
      ? `Fokussierst du konsequent auf ${topPillarDE}, sind ${optScore} Punkte realistisch — das sind +${scoreDelta} Punkte mehr.`
      : `Mit den Top-Empfehlungen haeltst du diesen Stand stabil und baust langfristige Reserven auf.`;

  return {
    baseline,
    optimized,
    topRec,
    loopyStatement: `${sentence1} ${sentence2}`,
    pillarRoute,
  };
}
