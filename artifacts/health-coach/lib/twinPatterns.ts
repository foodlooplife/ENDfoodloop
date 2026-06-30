// FoodLoop — Twin Pattern Detection (extended, beyond cross-pillar links).
//
// Purely deterministic and rule-based — no ML. Works entirely on the existing
// 90-day demo history. Each detected pattern carries a confidence score
// derived from evidence_count (how many days confirm the rule).
//
// PERSONAL BASELINES: thresholds are now derived from the user's own ~28-day
// distribution (median / percentiles), so a naturally-good sleeper won't see
// constant "poor sleep" findings — patterns trigger relative to YOUR normal.
//
// History contract: `hist` ends WITH today; today is excluded from baselines.

import type { DayMetrics, PillarKey } from "./types";

export type PatternConfidenceLevel = "Low" | "Medium" | "High";

export interface TwinPattern {
  id: string;
  title: string; // short German headline
  description: string; // longer German explanation
  related_pillars: PillarKey[];
  confidence: PatternConfidenceLevel;
  evidence_count: number; // number of days/events confirming the rule
  first_detected_at: string; // ISO date (approx, derived from history)
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

/** Return the p-th percentile (0–1) of a sorted or unsorted numeric array. */
function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = clamp(p * (sorted.length - 1), 0, sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function confidenceFromCount(count: number): PatternConfidenceLevel {
  if (count >= 6) return "High";
  if (count >= 3) return "Medium";
  return "Low";
}

/**
 * Derive personal baselines from the prior ~28 days (today excluded,
 * per history contract). Returns raw percentile values for each metric
 * used by the pattern detectors.
 */
function computePersonalBaselines(prior: DayMetrics[]) {
  const window = prior.slice(-28);
  if (window.length < 7) return null; // not enough data — fall back later

  const sleepEffVals = window.map((d) => d.sleepEfficiency);
  const loadVals = window.map((d) => d.trainingLoad).filter((v) => v > 0);
  const stressVals = window.map((d) => d.stress);
  const stepsVals = window.map((d) => d.steps);
  const sleepConsVals = window.map((d) => d.sleepConsistency);

  return {
    // Sleep efficiency: user's median + 5th-percentile (low end)
    sleepEffMedian: percentile(sleepEffVals, 0.5),
    sleepEffLow: percentile(sleepEffVals, 0.3), // "below normal" threshold

    // Training load: moderate range = 25th–65th percentile of non-zero days
    loadMod25: loadVals.length >= 5 ? percentile(loadVals, 0.25) : 30,
    loadMod65: loadVals.length >= 5 ? percentile(loadVals, 0.65) : 120,
    loadHigh85: loadVals.length >= 5 ? percentile(loadVals, 0.85) : 140,

    // Stress: user's 65th percentile = "elevated for you"
    stressElev: percentile(stressVals, 0.65),

    // Steps: 70th percentile = "active day for you", 30th = "low-activity day"
    stepsHigh: percentile(stepsVals, 0.70),
    stepsLow: percentile(stepsVals, 0.30),

    // Sleep consistency: 65th percentile = "consistent for you"
    sleepConsHigh: percentile(sleepConsVals, 0.65),
    sleepConsLow: percentile(sleepConsVals, 0.35),
  };
}

/**
 * Detect cross-pillar temporal patterns from history.
 * Each detector returns null if insufficient data.
 * Thresholds are derived from the user's own 28-day distribution.
 */
export function computeTwinPatterns(history: DayMetrics[]): TwinPattern[] {
  if (history.length < 14) return [];

  const today = history[history.length - 1];
  const prior = history.slice(0, -1);
  const baselines = computePersonalBaselines(prior);
  const patterns: (TwinPattern | null)[] = [];

  // ── 1. Late eating → sleep disruption ──────────────────────────────────────
  {
    const sleepThreshold = baselines ? baselines.sleepEffLow : 85;
    const lateEatingDays = prior.filter((d) => d.mealTimingScore < 65);
    const sleepAfterLate = lateEatingDays.filter((d) => d.sleepEfficiency < sleepThreshold).length;
    const count = sleepAfterLate;
    const thresholdDisplay = Math.round(sleepThreshold);
    patterns.push(
      count >= 2
        ? {
            id: "late-eating-sleep",
            title: "Spätes Essen stört deinen Schlaf",
            description: baselines
              ? `An ${count} von ${lateEatingDays.length} Tagen mit späten Mahlzeiten lag deine Schlafeffizienz unter deinem persönlichen Normalwert (${thresholdDisplay} %). Für dich ist früheres Abendessen der stärkste Hebel für tiefen Schlaf.`
              : `An ${count} von ${lateEatingDays.length} Tagen mit späten Mahlzeiten war deine Schlafqualität deutlich reduziert. Früheres Abendessen (≥3 h vor Bett) hilft nachweislich.`,
            related_pillars: ["fuel", "recover"],
            confidence: confidenceFromCount(count),
            evidence_count: count,
            first_detected_at: lateEatingDays[0]?.date ?? today.date,
          }
        : null,
    );
  }

  // ── 2. Zone 2 training → HRV boost next morning ────────────────────────────
  {
    // Moderate load = user's personal 25th–65th percentile range
    const loadLo = baselines ? baselines.loadMod25 : 40;
    const loadHi = baselines ? baselines.loadMod65 : 110;
    const zone2Days = prior.filter((d) => d.trainingLoad >= loadLo && d.trainingLoad <= loadHi);
    const hrvAfterZone2: number[] = [];
    for (const d of zone2Days) {
      const idx = prior.indexOf(d);
      const next = prior[idx + 1];
      if (next) hrvAfterZone2.push(next.hrv - d.hrv);
    }
    const boostDays = hrvAfterZone2.filter((delta) => delta > 2).length;
    const count = boostDays;
    const rangeDisplay = `${Math.round(loadLo)}–${Math.round(loadHi)}`;
    patterns.push(
      count >= 3
        ? {
            id: "zone2-hrv",
            title: "Moderates Training hebt deine HRV",
            description: baselines
              ? `Nach ${count} Trainingstagen in deiner moderaten Last-Zone (${rangeDisplay}) stieg deine HRV am Folgemorgen um mehr als 2 ms. Das ist dein persönlicher HRV-Booster.`
              : `Nach ${count} moderaten Trainingstagen stieg deine HRV am Folgemorgen um mehr als 2 ms. Zone 2 ist dein zuverlässigster HRV-Booster.`,
            related_pillars: ["move", "recover"],
            confidence: confidenceFromCount(count),
            evidence_count: count,
            first_detected_at: zone2Days[0]?.date ?? today.date,
          }
        : null,
    );
  }

  // ── 3. Stress accumulation → Mind score drop ───────────────────────────────
  {
    const stressThreshold = baselines ? baselines.stressElev : 3.0;
    const highStressDays = prior.filter((d, i) => {
      if (i < 2) return false;
      const prev2 = [prior[i - 2], prior[i - 1]];
      return mean(prev2.map((d2) => d2.stress)) > stressThreshold && d.stress > stressThreshold;
    });
    const count = highStressDays.length;
    const avgMoodDrop = mean(highStressDays.map((d) => 4 - d.mood));
    const thresholdDisplay = stressThreshold.toFixed(1);
    patterns.push(
      count >= 3 && avgMoodDrop > 0.4
        ? {
            id: "stress-mind",
            title: "Anhaltender Stress dämpft deinen Fokus",
            description: baselines
              ? `An ${count} Tagen mit akkumuliertem Stress über deinem persönlichen Normalwert (>${thresholdDisplay}/5) sank dein Mood-Score um Ø ${avgMoodDrop.toFixed(1)} Punkte. Tägliche Atemarbeit bricht diesen Kreislauf.`
              : `An ${count} Tagen mit akkumuliertem Stress (3+ Tage >3.0/5) sank dein Mood-Score um Ø ${avgMoodDrop.toFixed(1)} Punkte. Tägliche Atemarbeit bricht diesen Kreislauf zuverlässig.`,
            related_pillars: ["mind", "recover"],
            confidence: confidenceFromCount(count),
            evidence_count: count,
            first_detected_at: highStressDays[0]?.date ?? today.date,
          }
        : null,
    );
  }

  // ── 4. Protein consistency → soreness / Move ──────────────────────────────
  {
    const proteinGoodDays = prior.filter((d) => d.protein >= d.proteinTarget * 0.9);
    const proteinBadDays = prior.filter((d) => d.protein < d.proteinTarget * 0.8);
    const goodSoreness = mean(proteinGoodDays.map((d) => d.soreness));
    const badSoreness = mean(proteinBadDays.map((d) => d.soreness));
    const diff = badSoreness - goodSoreness;
    const count = proteinGoodDays.length;
    patterns.push(
      diff > 0.4 && count >= 7
        ? {
            id: "protein-soreness",
            title: "Mehr Protein = schnellere Erholung",
            description: `An deinen ${count} Tagen mit ausreichend Protein (≥90 % Ziel) ist dein Muskelkater Ø ${diff.toFixed(1)} Punkte niedriger als an eiweißarmen Tagen. Protein-Konsistenz zahlt sich für deinen Move-Score aus.`,
            related_pillars: ["fuel", "move"],
            confidence: confidenceFromCount(count),
            evidence_count: count,
            first_detected_at: proteinGoodDays[0]?.date ?? today.date,
          }
        : null,
    );
  }

  // ── 5. Hard training → poor sleep next night ───────────────────────────────
  {
    const loadHighThreshold = baselines ? baselines.loadHigh85 : 140;
    const sleepThreshold = baselines ? baselines.sleepEffLow : 85;
    const hardDays = prior.filter((d, i) => {
      if (i === prior.length - 1) return false;
      return d.trainingLoad > loadHighThreshold;
    });
    const poorSleepAfterHard = hardDays.filter((d) => {
      const idx = prior.indexOf(d);
      const next = prior[idx + 1];
      return next && next.sleepEfficiency < sleepThreshold;
    }).length;
    const count = poorSleepAfterHard;
    const thresholdDisplay = Math.round(loadHighThreshold);
    patterns.push(
      count >= 3
        ? {
            id: "hard-training-sleep",
            title: "Intensives Training kostet Schlafqualität",
            description: baselines
              ? `Nach ${count} Einheiten über deiner persönlichen Hochlastgrenze (>${thresholdDisplay}) sank deine Schlafeffizienz auf unter deinen Normalwert. Frühere Schlafenszeit hilft, diesen Effekt zu dämpfen.`
              : `Nach ${count} intensiven Trainingseinheiten (Last >140) fiel deine Schlafeffizienz auf unter 85 %. Frühere Schlafenszeit und weniger Stimulanzien helfen, diesen Effekt zu dämpfen.`,
            related_pillars: ["move", "recover"],
            confidence: confidenceFromCount(count),
            evidence_count: count,
            first_detected_at: hardDays[0]?.date ?? today.date,
          }
        : null,
    );
  }

  // ── 6. Sleep consistency → better HRV ─────────────────────────────────────
  {
    const consHighThreshold = baselines ? baselines.sleepConsHigh : 82;
    const consLowThreshold = baselines ? baselines.sleepConsLow : 75;
    const consistentSleepDays = prior.filter((d) => d.sleepConsistency > consHighThreshold);
    const inconsistentSleepDays = prior.filter((d) => d.sleepConsistency <= consLowThreshold);
    const goodHrv = mean(consistentSleepDays.map((d) => d.hrv));
    const badHrv = mean(inconsistentSleepDays.map((d) => d.hrv));
    const diff = goodHrv - badHrv;
    const count = consistentSleepDays.length;
    const thresholdDisplay = Math.round(consHighThreshold);
    patterns.push(
      diff > 3 && count >= 8
        ? {
            id: "sleep-consistency-hrv",
            title: "Regelmäßiger Schlaf stärkt deine HRV",
            description: baselines
              ? `An deinen ${count} Tagen mit überdurchschnittlicher Schlafkonsistenz (>${thresholdDisplay}) ist deine HRV Ø ${diff.toFixed(0)} ms höher als an inkonsistenten Nächten. Gleiche Aufstehzeit am Wochenende ist dein einfachster Hebel.`
              : `An Tagen nach konsistenter Schlafzeit (Konsistenz >82) ist deine HRV Ø ${diff.toFixed(0)} ms höher. Gleiche Aufstehzeit am Wochenende ist der einfachste Hebel.`,
            related_pillars: ["recover"],
            confidence: confidenceFromCount(count),
            evidence_count: count,
            first_detected_at: consistentSleepDays[0]?.date ?? today.date,
          }
        : null,
    );
  }

  // ── 7. Movement → Mood correlation ─────────────────────────────────────────
  {
    const stepsHighThreshold = baselines ? baselines.stepsHigh : 9000;
    const stepsLowThreshold = baselines ? baselines.stepsLow : 6000;
    const activeHighMood = prior.filter((d) => d.steps >= stepsHighThreshold && d.mood >= 3.8).length;
    const activeLowMood = prior.filter((d) => d.steps < stepsLowThreshold && d.mood < 3.5).length;
    const count = activeHighMood;
    const stepsHighDisplay = Math.round(stepsHighThreshold / 100) * 100;
    const stepsLowDisplay = Math.round(stepsLowThreshold / 100) * 100;
    patterns.push(
      count >= 5 && activeLowMood >= 3
        ? {
            id: "movement-mood",
            title: "Bewegung hebt deine Stimmung messbar",
            description: baselines
              ? `An ${count} deiner aktiven Tage (>${stepsHighDisplay.toLocaleString("de-DE")} Schritte) war dein Mood-Score bei ≥3.8/5. An wenig aktiven Tagen (<${stepsLowDisplay.toLocaleString("de-DE")}) sank die Stimmung an ${activeLowMood} Tagen unter 3.5. Bewegung ist dein effektivster Mood-Booster.`
              : `An ${count} Tagen mit >9.000 Schritten war dein Mood-Score bei ≥3.8/5. An wenig aktiven Tagen (<6.000 Schritte) rutschte die Stimmung an ${activeLowMood} Tagen unter 3.5. Bewegung ist dein effektivster Mood-Booster.`,
            related_pillars: ["move", "mind"],
            confidence: confidenceFromCount(count),
            evidence_count: count,
            first_detected_at: prior[0]?.date ?? today.date,
          }
        : null,
    );
  }

  return patterns.filter((p): p is TwinPattern => p !== null);
}
