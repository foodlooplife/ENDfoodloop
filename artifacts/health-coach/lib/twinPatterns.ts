// FoodLoop — Twin Pattern Detection (extended, beyond cross-pillar links).
//
// Purely deterministic and rule-based — no ML. Works entirely on the existing
// 90-day demo history. Each detected pattern carries a confidence score
// derived from evidence_count (how many days confirm the rule).
//
// Builds on computeCrossPillarLinks in digitalTwin.ts but adds higher-level
// temporal patterns with a German description ready for display.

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

function confidenceFromCount(count: number): PatternConfidenceLevel {
  if (count >= 6) return "High";
  if (count >= 3) return "Medium";
  return "Low";
}

/**
 * Detect cross-pillar temporal patterns from history.
 * Each detector returns null if insufficient data.
 */
export function computeTwinPatterns(history: DayMetrics[]): TwinPattern[] {
  if (history.length < 14) return [];

  const today = history[history.length - 1];
  const prior = history.slice(0, -1);
  const patterns: (TwinPattern | null)[] = [];

  // 1. Late eating → sleep disruption
  {
    const lateEatingDays = prior.filter((d) => d.mealTimingScore < 65);
    const sleepAfterLate = lateEatingDays.filter((d) => d.sleepEfficiency < 85).length;
    const count = sleepAfterLate;
    patterns.push(
      count >= 2
        ? {
            id: "late-eating-sleep",
            title: "Spätes Essen stört deinen Schlaf",
            description: `An ${count} von ${lateEatingDays.length} Tagen mit späten Mahlzeiten lag deine Schlafeffizienz unter 85 %. Früheres Abendessen (≥3 h vor Bett) macht deinen Tiefschlaf messbar tiefer.`,
            related_pillars: ["fuel", "recover"],
            confidence: confidenceFromCount(count),
            evidence_count: count,
            first_detected_at: lateEatingDays[0]?.date ?? today.date,
          }
        : null,
    );
  }

  // 2. Zone 2 training → HRV boost next morning
  {
    const zone2Days = prior.filter((d) => d.trainingLoad >= 40 && d.trainingLoad <= 110);
    const hrvAfterZone2: number[] = [];
    for (const d of zone2Days) {
      const idx = prior.indexOf(d);
      const next = prior[idx + 1];
      if (next) hrvAfterZone2.push(next.hrv - d.hrv);
    }
    const boostDays = hrvAfterZone2.filter((delta) => delta > 2).length;
    const count = boostDays;
    patterns.push(
      count >= 3
        ? {
            id: "zone2-hrv",
            title: "Zone-2-Training hebt deine HRV",
            description: `Nach ${count} moderaten Trainingstagen stieg deine HRV am Folgemorgen um mehr als 2 ms. Zone 2 ist dein zuverlässigster HRV-Booster.`,
            related_pillars: ["move", "recover"],
            confidence: confidenceFromCount(count),
            evidence_count: count,
            first_detected_at: zone2Days[0]?.date ?? today.date,
          }
        : null,
    );
  }

  // 3. Stress accumulation → Mind score drop
  {
    const highStressDays = prior.filter((d, i) => {
      if (i < 2) return false;
      const prev2 = [prior[i - 2], prior[i - 1]];
      return mean(prev2.map((d2) => d2.stress)) > 3.0 && d.stress > 3.0;
    });
    const count = highStressDays.length;
    const avgMoodDrop = mean(highStressDays.map((d) => 4 - d.mood));
    patterns.push(
      count >= 3 && avgMoodDrop > 0.4
        ? {
            id: "stress-mind",
            title: "Anhaltender Stress dämpft deinen Fokus",
            description: `An ${count} Tagen mit akkumuliertem Stress (3+ Tage >3.0/5) sank dein Mood-Score um Ø ${avgMoodDrop.toFixed(1)} Punkte. Tägliche Atemarbeit bricht diesen Kreislauf zuverlässig.`,
            related_pillars: ["mind", "recover"],
            confidence: confidenceFromCount(count),
            evidence_count: count,
            first_detected_at: highStressDays[0]?.date ?? today.date,
          }
        : null,
    );
  }

  // 4. Protein consistency → Move score improvement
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
            description: `An Tagen mit ausreichend Protein (≥90 % Ziel) ist dein Muskelkater Ø ${diff.toFixed(1)} Punkte niedriger als an eiweißarmen Tagen. Protein-Konsistenz zahlt sich für deinen Move-Score aus.`,
            related_pillars: ["fuel", "move"],
            confidence: confidenceFromCount(count),
            evidence_count: count,
            first_detected_at: proteinGoodDays[0]?.date ?? today.date,
          }
        : null,
    );
  }

  // 5. Hard training day → poor sleep next night
  {
    const hardDays = prior.filter((d, i) => {
      if (i === prior.length - 1) return false;
      return d.trainingLoad > 140;
    });
    const poorSleepAfterHard = hardDays.filter((d) => {
      const idx = prior.indexOf(d);
      const next = prior[idx + 1];
      return next && next.sleepEfficiency < 85;
    }).length;
    const count = poorSleepAfterHard;
    patterns.push(
      count >= 3
        ? {
            id: "hard-training-sleep",
            title: "Hartes Training kostet Schlafqualität",
            description: `Nach ${count} intensiven Trainingseinheiten (Last >140) fiel deine Schlafeffizienz auf unter 85 %. Frühere Schlafenszeit und weniger Stimulanzien helfen, diesen Effekt zu dämpfen.`,
            related_pillars: ["move", "recover"],
            confidence: confidenceFromCount(count),
            evidence_count: count,
            first_detected_at: hardDays[0]?.date ?? today.date,
          }
        : null,
    );
  }

  // 6. Sleep consistency → better HRV trend
  {
    const consistentSleepDays = prior.filter((d) => d.sleepConsistency > 82);
    const inconsistentSleepDays = prior.filter((d) => d.sleepConsistency <= 75);
    const goodHrv = mean(consistentSleepDays.map((d) => d.hrv));
    const badHrv = mean(inconsistentSleepDays.map((d) => d.hrv));
    const diff = goodHrv - badHrv;
    const count = consistentSleepDays.length;
    patterns.push(
      diff > 3 && count >= 10
        ? {
            id: "sleep-consistency-hrv",
            title: "Regelmäßiger Schlaf stärkt deine HRV",
            description: `An Tagen nach konsistenter Schlafzeit (Konsistenz >82) ist deine HRV Ø ${diff.toFixed(0)} ms höher. Gleiche Aufstehzeit am Wochenende ist der einfachste Hebel.`,
            related_pillars: ["recover"],
            confidence: confidenceFromCount(count),
            evidence_count: count,
            first_detected_at: consistentSleepDays[0]?.date ?? today.date,
          }
        : null,
    );
  }

  // 7. Movement → Mood correlation
  {
    const activeHighMood = prior.filter((d) => d.steps >= 9000 && d.mood >= 3.8).length;
    const activeLowMood = prior.filter((d) => d.steps < 6000 && d.mood < 3.5).length;
    const count = activeHighMood;
    patterns.push(
      count >= 5 && activeLowMood >= 3
        ? {
            id: "movement-mood",
            title: "Bewegung hebt deine Stimmung messbar",
            description: `An ${count} Tagen mit >9.000 Schritten war dein Mood-Score bei ≥3.8/5. An wenig aktiven Tagen (<6.000 Schritte) rutschte die Stimmung an ${activeLowMood} Tagen unter 3.5. Bewegung ist dein effektivster Mood-Booster.`,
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
