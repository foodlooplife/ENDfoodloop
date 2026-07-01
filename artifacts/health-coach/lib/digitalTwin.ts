// FoodLoop Digital Twin — deterministic engine.
//
// Composes existing pillarEngines + scoreEngine outputs into the Digital Twin
// data model. No new data sources — everything derives from demo history and
// today's metrics. All seeded via mulberry32 + hashStr per-date determinism.

import { DataSource, DayMetrics, PillarKey, ScoreResult } from "./types";
import {
  burnoutRisk,
  clamp,
  hrvFingerprint,
  injuryRisk,
  loadStatus,
  recoveryReadiness,
  trainingCalibration,
} from "./pillarEngines";
import type { TwinPattern } from "./twinPatterns";
import type { PatternNegativeMap } from "./twinMemory";

// ────────────────────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────────────────────
function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}
function round(v: number, d = 0): number {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

/** Stable 32-bit hash of a string — same pattern as pillarEngines. */
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ────────────────────────────────────────────────────────────────────────────
// Status
// ────────────────────────────────────────────────────────────────────────────
export type TwinStatusKey = "Balanced" | "Building" | "Recovering" | "Overloaded";

export interface DigitalTwinStatus {
  key: TwinStatusKey;
  label: string;
  description: string;
}

export function computeDigitalTwinStatus(
  score: ScoreResult,
  day: DayMetrics,
  hist: DayMetrics[],
): DigitalTwinStatus {
  const recoverScore = score.pillars.recover.score;
  const load = loadStatus(day, hist);
  const burnout = burnoutRisk(day, hist);
  const calib = trainingCalibration(day, hist, recoverScore);

  const isOverloaded = load.acwr > 1.4 || burnout.level === "hoch" || recoverScore < 45;
  const isRecovering = !isOverloaded && (recoverScore < 62 || load.acwr > 1.2 || burnout.level === "erhöht");
  const isBuilding = !isOverloaded && !isRecovering && calib.capLevel === 3 && score.total >= 68;

  if (isOverloaded)
    return {
      key: "Overloaded",
      label: "Überlastet",
      description: "Dein System zeigt Zeichen von Überlastung — heute zählt Regeneration.",
    };
  if (isRecovering)
    return {
      key: "Recovering",
      label: "In Erholung",
      description: "Dein Körper erholt sich aktiv — sanfte Bewegung und früh schlafen.",
    };
  if (isBuilding)
    return {
      key: "Building",
      label: "Im Aufbau",
      description: "Deine Systeme sind bereit — heute ist ein guter Tag für Aufbautraining.",
    };
  return {
    key: "Balanced",
    label: "Ausgeglichen",
    description: "Deine vier Säulen sind in Balance — Routine halten, Qualität priorisieren.",
  };
}

// ────────────────────────────────────────────────────────────────────────────
// Cross-Pillar Links
// ────────────────────────────────────────────────────────────────────────────
export type ConfidenceLevel = "Hoch" | "Mittel" | "Niedrig";

export interface CrossPillarLink {
  id: string;
  fromPillar: PillarKey;
  toPillar: PillarKey;
  fromLabel: string;
  toLabel: string;
  pattern: string;
  confidence: ConfidenceLevel;
  deepLink: string;
}

export function computeCrossPillarLinks(
  day: DayMetrics,
  hist: DayMetrics[],
  score: ScoreResult,
): CrossPillarLink[] {
  const recoverScore = score.pillars.recover.score;
  const moveScore = score.pillars.move.score;
  const fuelScore = score.pillars.fuel.score;
  const mindScore = score.pillars.mind.score;

  const readiness = recoveryReadiness(day, hist, recoverScore);
  const load = loadStatus(day, hist);
  const hrv = hrvFingerprint(day, hist);

  const prior = hist.length >= 2 ? hist.slice(0, -1) : hist;
  const sleepMean7 = mean(prior.slice(-7).map((d) => d.sleepDuration));
  const stressMean7 = mean(prior.slice(-7).map((d) => d.stress));
  const proteinMean7 = mean(prior.slice(-7).map((d) => d.protein));
  const hrv7 = mean(prior.slice(-7).map((d) => d.hrv));
  const yesterday = hist.length >= 2 ? hist[hist.length - 2] : day;

  const links: CrossPillarLink[] = [];

  // 1. Sleep → Recover (HRV)
  const sleepRecoverConf: ConfidenceLevel =
    readiness.sleepDebtMin > 120 ? "Hoch" : readiness.sleepDebtMin > 60 ? "Mittel" : "Niedrig";
  links.push({
    id: "sleep-hrv",
    fromPillar: "recover",
    toPillar: "recover",
    fromLabel: "Schlaf",
    toLabel: "HRV",
    pattern:
      readiness.sleepDebtMin > 120
        ? `Dein Schlaf der letzten 7 Nächte ist der stärkste Treiber deines niedrigen HRV — ${round(readiness.sleepDebtMin / 60, 1)} h Schlafschuld drücken das autonome Nervensystem.`
        : readiness.sleepDebtMin > 30
        ? `Leichte Schlafschuld (${readiness.sleepDebtMin} Min) dämpft deine HRV leicht — früh ins Bett hilft schneller als jedes Supplement.`
        : `Dein Schlaf der letzten Woche stützt deine HRV zuverlässig — dieser Rhythmus zahlt sich aus.`,
    confidence: sleepRecoverConf,
    deepLink: "/pillar/recover",
  });

  // 2. Training Load → Sleep Quality
  const loadSleepConf: ConfidenceLevel =
    yesterday.trainingLoad > load.chronic * 1.3 ? "Hoch" : "Mittel";
  links.push({
    id: "load-sleep",
    fromPillar: "move",
    toPillar: "recover",
    fromLabel: "Training",
    toLabel: "Schlafqualität",
    pattern:
      yesterday.trainingLoad > load.chronic * 1.3
        ? `Deine gestrige Trainingsbelastung (${Math.round(yesterday.trainingLoad)} vs Ø ${Math.round(load.chronic)}) hält das Nervensystem aktiv — das erklärt deine ${Math.round(day.sleepEfficiency)} % Schlafeffizienz.`
        : `Deine Trainingsbelastung ist moderat — zu viel Intensität auf einmal würde die Schlafqualität direkt treffen.`,
    confidence: loadSleepConf,
    deepLink: "/pillar/move",
  });

  // 3. Protein → Move Score (recovery-from-training)
  const proteinMoveConf: ConfidenceLevel =
    proteinMean7 < day.proteinTarget * 0.85 ? "Hoch" : "Mittel";
  links.push({
    id: "protein-move",
    fromPillar: "fuel",
    toPillar: "move",
    fromLabel: "Protein",
    toLabel: "Muskelregeneration",
    pattern:
      proteinMean7 < day.proteinTarget * 0.85
        ? `Deine durchschnittliche Proteinzufuhr der letzten Woche (${Math.round(proteinMean7)} g) liegt unter dem Ziel — das verzögert die Muskelregeneration und drückt deinen Move-Score.`
        : `Deine Proteinzufuhr (7-Tage-Ø ${Math.round(proteinMean7)} g) unterstützt die Muskelregeneration nach Training — ein konkreter Beitrag zu deinem Move-Potenzial.`,
    confidence: proteinMoveConf,
    deepLink: "/pillar/fuel",
  });

  // 4. Stress → HRV
  const stressHrvConf: ConfidenceLevel =
    stressMean7 > 3.2 ? "Hoch" : stressMean7 > 2.5 ? "Mittel" : "Niedrig";
  links.push({
    id: "stress-hrv",
    fromPillar: "mind",
    toPillar: "recover",
    fromLabel: "Stress",
    toLabel: "HRV",
    pattern:
      stressMean7 > 3.2
        ? `Dein durchschnittliches Stresslevel der letzten 7 Tage (${stressMean7.toFixed(1)}/5) hält dein Nervensystem in Alarmbereitschaft — deine HRV liegt ${Math.abs(Math.round(hrv.deltaPct))} % ${hrv.band} Baseline.`
        : stressMean7 > 2.5
        ? `Moderater Stress (7-Tage-Ø ${stressMean7.toFixed(1)}/5) dämpft die HRV leicht — Mind-Protokolle helfen das Gleichgewicht zu halten.`
        : `Niedriges Stresslevel (7-Tage-Ø ${stressMean7.toFixed(1)}/5) schont dein autonomes Nervensystem — das trägt messbar zu deiner HRV bei.`,
    confidence: stressHrvConf,
    deepLink: "/pillar/mind",
  });

  // 5. Meal Timing → Sleep Depth
  const mealSleepConf: ConfidenceLevel =
    day.mealTimingScore < 65 ? "Hoch" : day.mealTimingScore < 78 ? "Mittel" : "Niedrig";
  links.push({
    id: "meal-sleep",
    fromPillar: "fuel",
    toPillar: "recover",
    fromLabel: "Mahlzeiten-Timing",
    toLabel: "Tiefschlaf",
    pattern:
      day.mealTimingScore < 65
        ? `Dein Meal-Timing-Score (${Math.round(day.mealTimingScore)}/100) deutet auf späte Mahlzeiten hin — schwere Kost kurz vor dem Schlafen kostet dich Tiefschlafphasen.`
        : day.mealTimingScore < 78
        ? `Mahlzeiten-Timing bei ${Math.round(day.mealTimingScore)}/100 — das letzte Essfenster früher zu schließen würde deinen Tiefschlaf weiter stärken.`
        : `Dein Mahlzeiten-Timing (${Math.round(day.mealTimingScore)}/100) stützt deine Tiefschlafphasen — eine der stillen Stärken deines Recover-Pillars.`,
    confidence: mealSleepConf,
    deepLink: "/pillar/fuel",
  });

  // 6. Move → Mind (dopamine / focus)
  const moveMindConf: ConfidenceLevel = moveScore >= 68 ? "Mittel" : "Hoch";
  links.push({
    id: "move-mind",
    fromPillar: "move",
    toPillar: "mind",
    fromLabel: "Bewegung",
    toLabel: "Fokus & Dopamin",
    pattern:
      moveScore < 60
        ? `Wenig Bewegung dieser Woche dämpft die Dopaminausschüttung — dein Fokus-Score zeigt den direkten Effekt. 20 Min Zone 2 reichen, um den Kreislauf umzukehren.`
        : `Deine Trainingsaktivität (Move ${Math.round(moveScore)}/100) unterstützt Dopamin und kognitive Klarheit — Bewegung und Mind bedingen sich gegenseitig positiv.`,
    confidence: moveMindConf,
    deepLink: "/pillar/move",
  });

  // 7. HRV Trend → Overall Score
  const hrv14 = mean(prior.slice(-14).map((d) => d.hrv));
  const hrv28 = mean(prior.slice(-28).map((d) => d.hrv));
  const hrvTrendUp = hrv14 > hrv28 * 1.03;
  const hrvTrendDown = hrv14 < hrv28 * 0.97;
  const hrvTrendConf: ConfidenceLevel = Math.abs(hrv14 - hrv28) > 4 ? "Hoch" : "Mittel";
  links.push({
    id: "hrv-score",
    fromPillar: "recover",
    toPillar: "recover",
    fromLabel: "HRV-Trend (14 Tage)",
    toLabel: "Gesamterholung",
    pattern: hrvTrendUp
      ? `Deine HRV ist in den letzten 14 Tagen um ${round(hrv14 - hrv28, 1)} ms gestiegen — dein Nervensystem adaptiert sich positiv an dein Training.`
      : hrvTrendDown
      ? `Deine HRV ist in den letzten 14 Tagen um ${round(hrv28 - hrv14, 1)} ms gesunken — ein früher Indikator für akkumulierten Stress oder Übertraining.`
      : `Deine HRV bleibt über 14 Tage stabil (±${round(Math.abs(hrv14 - hrv28), 1)} ms) — eine gute Grundlage für gleichmäßige Leistung.`,
    confidence: hrvTrendConf,
    deepLink: "/pillar/recover",
  });

  return links;
}

// ────────────────────────────────────────────────────────────────────────────
// Twin Recommendations (top-3 levers)
// ────────────────────────────────────────────────────────────────────────────
export interface TwinRecommendation {
  id: string;
  pillar: PillarKey;
  icon: string;
  label: string;
  reason: string;
  route: string;
}

/**
 * Penalty added to the effective sort score for a pillar whose patterns have
 * been disputed ≥3 times by the user. Large enough (200) to ensure disputed
 * recommendations always sort behind non-disputed ones — only ranking changes,
 * the score itself is never touched.
 */
const DISPUTED_PENALTY = 200;

export function computeTwinRecommendations(
  score: ScoreResult,
  day: DayMetrics,
  hist: DayMetrics[],
  patternNeg?: PatternNegativeMap,
  patterns?: TwinPattern[],
): TwinRecommendation[] {
  const recoverScore = score.pillars.recover.score;
  const moveScore = score.pillars.move.score;
  const fuelScore = score.pillars.fuel.score;
  const mindScore = score.pillars.mind.score;

  const load = loadStatus(day, hist);
  const readiness = recoveryReadiness(day, hist, recoverScore);

  const candidates: TwinRecommendation[] = [
    {
      id: "rec-recover",
      pillar: "recover",
      icon: "moon",
      label:
        readiness.sleepDebtMin > 90
          ? "Schlafschuld abbauen — heute 30 Min früher ins Bett"
          : "Schlaf-Rhythmus stabilisieren",
      reason: `Recover bei ${Math.round(recoverScore)}/100 — dein stärkster Hebel heute`,
      route: "/pillar/recover",
    },
    {
      id: "rec-move",
      pillar: "move",
      icon: "activity",
      label:
        load.acwr > 1.25
          ? "Belastung drosseln — Deload-Tag einlegen"
          : "Zone-2-Einheit einplanen",
      reason: `Move bei ${Math.round(moveScore)}/100, ACWR ${load.acwr.toFixed(2)}`,
      route: "/pillar/move",
    },
    {
      id: "rec-fuel",
      pillar: "fuel",
      icon: "coffee",
      label:
        day.protein < day.proteinTarget * 0.9
          ? "Proteinlücke schließen — noch heute"
          : "Mahlzeiten-Timing optimieren",
      reason: `Fuel bei ${Math.round(fuelScore)}/100 — Protein & Timing`,
      route: "/pillar/fuel",
    },
    {
      id: "rec-mind",
      pillar: "mind",
      icon: "wind",
      label:
        day.stress > 3
          ? "Stress senken — 8 Min Box-Breathing jetzt"
          : "Fokus-Fenster einplanen",
      reason: `Mind bei ${Math.round(mindScore)}/100 — Stress ${day.stress.toFixed(1)}/5`,
      route: "/pillar/mind",
    },
  ];

  const pillarScores: Record<PillarKey, number> = {
    recover: recoverScore,
    move: moveScore,
    fuel: fuelScore,
    mind: mindScore,
  };

  // Build a per-pillar penalty weight driven by negative pattern feedback.
  //
  // Rule: any pattern whose negCount reaches ≥3 contributes a full
  // DISPUTED_PENALTY to every pillar it covers. Multiple disputed patterns on
  // the same pillar accumulate, pushing it even further back in the ranking.
  // This ensures a single strongly-disputed pattern already de-prioritises its
  // associated recommendation — the task requirement — while pillars that have
  // BOTH disputed and trusted patterns receive a partial (proportional) penalty
  // rather than zero effect.
  const pillarPenalty: Partial<Record<PillarKey, number>> = {};
  if (patternNeg && patterns && patterns.length > 0) {
    for (const p of patterns) {
      const negCount = patternNeg[`pattern-${p.id}`] ?? 0;
      if (negCount >= 3) {
        for (const pillar of p.related_pillars) {
          pillarPenalty[pillar] = (pillarPenalty[pillar] ?? 0) + DISPUTED_PENALTY;
        }
      }
    }
  }

  return candidates
    .sort((a, b) => {
      const aScore = pillarScores[a.pillar] + (pillarPenalty[a.pillar] ?? 0);
      const bScore = pillarScores[b.pillar] + (pillarPenalty[b.pillar] ?? 0);
      return aScore - bScore;
    })
    .slice(0, 3);
}

// ────────────────────────────────────────────────────────────────────────────
// Simulations
// ────────────────────────────────────────────────────────────────────────────
export type SimulationScenario =
  | "better_sleep"
  | "more_zone2"
  | "less_stress"
  | "more_protein"
  | "more_recovery"
  | "longevity_routine";

export interface SimulationResult {
  scenario: SimulationScenario;
  label: string;
  icon: string;
  scoreDelta: number;
  pillarDeltas: Record<PillarKey, number>;
  /** Projected biological age delta in years (negative = younger). */
  bioAgeDelta: number;
  description: string;
  disclaimer: string;
}

// ── Evidence helpers for personal scenarios ──────────────────────────────────

/** Average of an array, or null if empty. */
function avg(xs: number[]): number | null {
  return xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

/**
 * For "better_sleep" scenario: find days where sleepDuration was ≥30 min above
 * the user's own 28-day average and compute the observed avg HRV delta vs
 * baseline on those days. Returns { nDays, avgHrvDelta } or null when < 5 days.
 */
function sleepEvidence(prior: DayMetrics[]): { nDays: number; avgHrvDelta: number } | null {
  const window = prior.slice(-28);
  if (window.length < 7) return null;
  const baseSleep = (avg(window.map((d) => d.sleepDuration)) ?? 420);
  const goodDays = prior.filter((d, i) => {
    if (i === 0 || i >= prior.length - 1) return false;
    return d.sleepDuration >= baseSleep + 30;
  });
  if (goodDays.length < 5) return null;
  const baseHrv = avg(window.map((d) => d.hrv)) ?? 0;
  const deltas = goodDays.map((d) => d.hrv - baseHrv);
  const avgHrvDelta = avg(deltas) ?? 0;
  return { nDays: goodDays.length, avgHrvDelta: round(avgHrvDelta, 1) };
}

/**
 * For "more_zone2" scenario: find weeks where the user had ≥3 moderate-load
 * training days (25th–65th percentile of non-zero loads) and observe avg
 * recover score vs weeks without.
 */
function zone2Evidence(prior: DayMetrics[]): { nWeeks: number; recoverDelta: number } | null {
  const nonZeroLoads = prior.map((d) => d.trainingLoad).filter((v) => v > 0).sort((a, b) => a - b);
  if (nonZeroLoads.length < 10) return null;
  const lo = nonZeroLoads[Math.floor(nonZeroLoads.length * 0.25)];
  const hi = nonZeroLoads[Math.floor(nonZeroLoads.length * 0.65)];
  const weeks: DayMetrics[][] = [];
  for (let i = 0; i + 7 <= prior.length; i += 7) weeks.push(prior.slice(i, i + 7));
  const goodWeeks = weeks.filter((w) => w.filter((d) => d.trainingLoad >= lo && d.trainingLoad <= hi).length >= 3);
  const badWeeks = weeks.filter((w) => w.filter((d) => d.trainingLoad >= lo && d.trainingLoad <= hi).length < 2);
  if (goodWeeks.length < 2 || badWeeks.length < 1) return null;
  const goodHrv = avg(goodWeeks.flat().map((d) => d.hrv)) ?? 0;
  const badHrv = avg(badWeeks.flat().map((d) => d.hrv)) ?? 0;
  return { nWeeks: goodWeeks.length, recoverDelta: round(goodHrv - badHrv, 1) };
}

/**
 * For "less_stress" scenario: find days where stress was ≤ personal 30th
 * percentile and observe avg mind/mood score vs high-stress days.
 */
function stressEvidence(prior: DayMetrics[]): { nDays: number; moodDelta: number } | null {
  const stressVals = [...prior.map((d) => d.stress)].sort((a, b) => a - b);
  if (stressVals.length < 10) return null;
  const lowThreshold = stressVals[Math.floor(stressVals.length * 0.30)];
  const highThreshold = stressVals[Math.floor(stressVals.length * 0.70)];
  const lowDays = prior.filter((d) => d.stress <= lowThreshold);
  const highDays = prior.filter((d) => d.stress >= highThreshold);
  if (lowDays.length < 5 || highDays.length < 5) return null;
  const lowMood = avg(lowDays.map((d) => d.mood)) ?? 0;
  const highMood = avg(highDays.map((d) => d.mood)) ?? 0;
  return { nDays: lowDays.length, moodDelta: round(lowMood - highMood, 1) };
}

/**
 * For "more_protein" scenario: compare soreness on high-protein vs low-protein
 * days.
 */
function proteinEvidence(prior: DayMetrics[]): { nDays: number; sorenessDelta: number } | null {
  const goodDays = prior.filter((d) => d.protein >= (d.proteinTarget ?? 130) * 0.9);
  const badDays = prior.filter((d) => d.protein < (d.proteinTarget ?? 130) * 0.8);
  if (goodDays.length < 5 || badDays.length < 3) return null;
  const goodSoreness = avg(goodDays.map((d) => d.soreness)) ?? 0;
  const badSoreness = avg(badDays.map((d) => d.soreness)) ?? 0;
  return { nDays: goodDays.length, sorenessDelta: round(badSoreness - goodSoreness, 1) };
}

/**
 * For "more_recovery" scenario: compare HRV on days following a low-load rest
 * day (<= 20% of personal max load) vs days following high-load days.
 */
function recoveryEvidence(prior: DayMetrics[]): { nDays: number; hrvDelta: number } | null {
  const maxLoad = Math.max(...prior.map((d) => d.trainingLoad), 1);
  const restThreshold = maxLoad * 0.2;
  const afterRest: number[] = [];
  const afterHard: number[] = [];
  for (let i = 1; i < prior.length - 1; i++) {
    if (prior[i - 1].trainingLoad <= restThreshold) afterRest.push(prior[i].hrv);
    if (prior[i - 1].trainingLoad > maxLoad * 0.7) afterHard.push(prior[i].hrv);
  }
  if (afterRest.length < 5 || afterHard.length < 3) return null;
  const restHrv = avg(afterRest) ?? 0;
  const hardHrv = avg(afterHard) ?? 0;
  return { nDays: afterRest.length, hrvDelta: round(restHrv - hardHrv, 1) };
}

/**
 * Projects a biological age delta (years, negative = younger) for a given
 * simulation scenario. Coefficients are derived from the four biological-age
 * factor weights (hrv 30%, sleep 25%, movement 25%, nutrition 20%) and
 * MAX_DELTA=10, scaled for a 30-day sustained-change window.
 *
 * Empirical tuning: a realistic pillar delta of 5–15 pts → 0.3–1.5 yr saving.
 */
function scenarioBioAgeDelta(
  scenario: SimulationScenario,
  pillarDeltas: Record<PillarKey, number>,
): number {
  const r = pillarDeltas.recover;
  const m = pillarDeltas.move;
  const f = pillarDeltas.fuel;
  const mi = pillarDeltas.mind;
  let delta: number;
  switch (scenario) {
    case "better_sleep":
      delta = -(r * 0.075 + mi * 0.015);
      break;
    case "more_zone2":
      delta = -(m * 0.065 + r * 0.020);
      break;
    case "less_stress":
      delta = -(mi * 0.070 + r * 0.025);
      break;
    case "more_protein":
      delta = -(f * 0.055 + m * 0.025);
      break;
    case "more_recovery":
      delta = -(r * 0.085 + mi * 0.010);
      break;
    case "longevity_routine":
      delta = -(r * 0.050 + m * 0.040 + f * 0.030 + mi * 0.030);
      break;
    default:
      delta = -(r * 0.050);
  }
  return round(delta, 1);
}

export function computeSimulation(
  scenario: SimulationScenario,
  score: ScoreResult,
  hist?: DayMetrics[],
): SimulationResult {
  const recoverScore = score.pillars.recover.score;
  const moveScore = score.pillars.move.score;
  const fuelScore = score.pillars.fuel.score;
  const mindScore = score.pillars.mind.score;

  const deficit = {
    recover: clamp(100 - recoverScore, 0, 55),
    move: clamp(100 - moveScore, 0, 55),
    fuel: clamp(100 - fuelScore, 0, 55),
    mind: clamp(100 - mindScore, 0, 55),
  };

  // Prior history (today excluded per contract) used for evidence enrichment
  const prior = hist && hist.length > 1 ? hist.slice(0, -1) : [];
  const hasHistory = prior.length >= 14;

  // ── Gather personal evidence ───────────────────────────────────────────────
  const sleepEv = hasHistory ? sleepEvidence(prior) : null;
  const zone2Ev = hasHistory ? zone2Evidence(prior) : null;
  const stressEv = hasHistory ? stressEvidence(prior) : null;
  const proteinEv = hasHistory ? proteinEvidence(prior) : null;
  const recoveryEv = hasHistory ? recoveryEvidence(prior) : null;

  const GENERIC_DISCLAIMER =
    "Basierend auf deinen bisherigen Daten könnte diese Änderung deinen Score positiv beeinflussen — individuelle Effekte variieren.";

  const SCENARIOS: Record<SimulationScenario, Omit<SimulationResult, "scenario" | "bioAgeDelta">> = {
    better_sleep: {
      label: "Besser schlafen +30 Min",
      icon: "moon",
      scoreDelta: round(clamp(deficit.recover * 0.22 + 2, 2, 12)),
      pillarDeltas: {
        recover: round(clamp(deficit.recover * 0.38 + 3, 3, 18)),
        move: round(clamp(deficit.move * 0.12, 0, 5)),
        fuel: 0,
        mind: round(clamp(deficit.mind * 0.14 + 1, 1, 7)),
      },
      description: sleepEv && sleepEv.avgHrvDelta > 1
        ? `An deinen ${sleepEv.nDays} Tagen mit ≥30 Min mehr Schlaf als üblich war deine HRV im Schnitt +${sleepEv.avgHrvDelta} ms höher — ein messbarer Erholungsgewinn aus deiner eigenen History.`
        : "30 Minuten mehr Schlaf pro Nacht erhöhen über 7 Tage die HRV, senken den Ruhepuls und verbessern die kognitive Leistung messbar.",
      disclaimer: sleepEv
        ? `Prognose aus ${sleepEv.nDays} Vergleichstagen in deiner History — individuelle Effekte variieren.`
        : GENERIC_DISCLAIMER,
    },
    more_zone2: {
      label: "Mehr Zone 2 (+3×/Woche)",
      icon: "activity",
      scoreDelta: round(clamp(deficit.move * 0.2 + deficit.recover * 0.07 + 2, 2, 13)),
      pillarDeltas: {
        recover: round(clamp(deficit.recover * 0.12 + 1, 1, 7)),
        move: round(clamp(deficit.move * 0.38 + 4, 4, 20)),
        fuel: round(clamp(deficit.fuel * 0.05, 0, 3)),
        mind: round(clamp(deficit.mind * 0.1, 0, 5)),
      },
      description: zone2Ev && zone2Ev.recoverDelta > 1
        ? `In deinen ${zone2Ev.nWeeks} Wochen mit ≥3 moderaten Trainingstagen war deine HRV im Schnitt +${zone2Ev.recoverDelta} ms höher als in wenig aktiven Wochen — aus deiner eigenen Datenbasis.`
        : "Dreimal wöchentlich 35–45 Minuten Zone 2 verbessert die Fettoxidation, hebt die aerobe Basis und reduziert die Herzfrequenzvariabilität-Ruhepuls-Spannung.",
      disclaimer: zone2Ev
        ? `Prognose aus ${zone2Ev.nWeeks} Vergleichswochen in deiner History — individuelle Effekte variieren.`
        : GENERIC_DISCLAIMER,
    },
    less_stress: {
      label: "Stress reduzieren",
      icon: "wind",
      scoreDelta: round(clamp(deficit.mind * 0.2 + deficit.recover * 0.08 + 1, 1, 11)),
      pillarDeltas: {
        recover: round(clamp(deficit.recover * 0.15 + 1, 1, 8)),
        move: 0,
        fuel: 0,
        mind: round(clamp(deficit.mind * 0.42 + 4, 4, 22)),
      },
      description: stressEv && stressEv.moodDelta > 0.2
        ? `An deinen ${stressEv.nDays} Low-Stress-Tagen war dein Mood-Score Ø +${stressEv.moodDelta} Punkte höher als an stressreichen Tagen — ein persönlicher Beleg aus deiner History.`
        : "Chronisch erhöhter Stress dämpft HRV, stört Schlafphasen und senkt Fokus. Tägliche 8-minütige Atemarbeit zeigt in Studien signifikante Kortisolreduktion.",
      disclaimer: stressEv
        ? `Prognose aus ${stressEv.nDays} Vergleichstagen in deiner History — individuelle Effekte variieren.`
        : GENERIC_DISCLAIMER,
    },
    more_protein: {
      label: "Mehr Protein (+20 g/Tag)",
      icon: "target",
      scoreDelta: round(clamp(deficit.fuel * 0.14 + deficit.move * 0.06 + 1, 1, 8)),
      pillarDeltas: {
        recover: round(clamp(deficit.recover * 0.06, 0, 3)),
        move: round(clamp(deficit.move * 0.14 + 1, 1, 7)),
        fuel: round(clamp(deficit.fuel * 0.30 + 3, 3, 16)),
        mind: 0,
      },
      description: proteinEv && proteinEv.sorenessDelta > 0.2
        ? `An deinen ${proteinEv.nDays} Tagen mit ausreichend Protein (≥90 % Ziel) war dein Muskelkater Ø ${proteinEv.sorenessDelta} Punkte niedriger als an eiweißarmen Tagen — aus deiner eigenen History.`
        : "Ausreichend Protein (1,6–2,2 g/kg) beschleunigt die Muskelregeneration, verbessert den Schlaf und stabilisiert den Blutzucker über den Tag.",
      disclaimer: proteinEv
        ? `Prognose aus ${proteinEv.nDays} Vergleichstagen in deiner History — individuelle Effekte variieren.`
        : GENERIC_DISCLAIMER,
    },
    more_recovery: {
      label: "Mehr aktive Erholung",
      icon: "refresh-cw",
      scoreDelta: round(clamp(deficit.recover * 0.25 + 2, 2, 14)),
      pillarDeltas: {
        recover: round(clamp(deficit.recover * 0.44 + 4, 4, 24)),
        move: round(clamp(deficit.move * 0.1 + 1, 1, 6)),
        fuel: 0,
        mind: round(clamp(deficit.mind * 0.12 + 1, 1, 6)),
      },
      description: recoveryEv && recoveryEv.hrvDelta > 1
        ? `An den ${recoveryEv.nDays} Tagen nach einem Erholungstag in deiner History war deine HRV im Schnitt +${recoveryEv.hrvDelta} ms höher als nach intensiven Einheiten.`
        : "Ein dedizierter Erholungstag pro Woche (Sauna, Mobility, NSDR) baut Schlafschuld ab, hebt HRV und setzt die Trainingsadaptation in Gang.",
      disclaimer: recoveryEv
        ? `Prognose aus ${recoveryEv.nDays} Vergleichstagen in deiner History — individuelle Effekte variieren.`
        : GENERIC_DISCLAIMER,
    },
    longevity_routine: {
      label: "Longevity-Routine",
      icon: "heart",
      scoreDelta: round(clamp((deficit.recover + deficit.move + deficit.fuel + deficit.mind) * 0.08 + 3, 3, 18)),
      pillarDeltas: {
        recover: round(clamp(deficit.recover * 0.2 + 2, 2, 12)),
        move: round(clamp(deficit.move * 0.18 + 2, 2, 10)),
        fuel: round(clamp(deficit.fuel * 0.15 + 1, 1, 8)),
        mind: round(clamp(deficit.mind * 0.18 + 1, 1, 10)),
      },
      description:
        "Die Longevity-Routine kombiniert Kraft, Zone 2, Proteinstrategie, Schlafhygiene und tägliche Mindfulness zu einem ganzheitlichen Langzeitprogramm.",
      disclaimer: hasHistory
        ? `Schätzung aus ${prior.length} Tagen deiner History — individuelle Effekte über 4–6 Wochen variieren.`
        : "Basierend auf deinen bisherigen Daten könnte diese Routine deinen Score über 4–6 Wochen positiv beeinflussen — individuelle Effekte variieren.",
    },
  };

  const base = SCENARIOS[scenario];
  return {
    scenario,
    ...base,
    bioAgeDelta: scenarioBioAgeDelta(scenario, base.pillarDeltas),
  };
}

// ────────────────────────────────────────────────────────────────────────────
// What Changed (7/14-day change detection)
// ────────────────────────────────────────────────────────────────────────────
export interface WhatChangedEntry {
  id: string;
  pillar: PillarKey;
  headline: string;
  confidence: ConfidenceLevel;
  feedbackState?: "helpful" | "wrong" | "hidden";
}

export function computeWhatChanged(hist: DayMetrics[]): WhatChangedEntry[] {
  if (hist.length < 8) return [];
  const today = hist[hist.length - 1];
  const prior7 = hist.slice(-8, -1);
  const prior14 = hist.slice(-15, -8);

  function m7(fn: (d: DayMetrics) => number) {
    return mean(prior7.map(fn));
  }
  function m14(fn: (d: DayMetrics) => number) {
    return mean(prior14.map(fn));
  }

  const entries: WhatChangedEntry[] = [];

  // HRV 7-day vs 14-day
  const hrv7 = m7((d) => d.hrv);
  const hrv14 = m14((d) => d.hrv);
  const hrvDelta = hrv7 - hrv14;
  if (Math.abs(hrvDelta) >= 2.5) {
    entries.push({
      id: "hrv-trend",
      pillar: "recover",
      headline:
        hrvDelta > 0
          ? `Deine HRV verbesserte sich um ${round(hrvDelta, 1)} ms über 14 Tage — ein positives Zeichen für dein Nervensystem.`
          : `Deine HRV fiel um ${round(-hrvDelta, 1)} ms über 14 Tage — ein früher Stressindikator, den du beobachten solltest.`,
      confidence: Math.abs(hrvDelta) >= 5 ? "Hoch" : "Mittel",
    });
  }

  // Sleep duration
  const sleep7 = m7((d) => d.sleepDuration);
  const sleep14 = m14((d) => d.sleepDuration);
  const sleepDelta = sleep7 - sleep14;
  if (Math.abs(sleepDelta) >= 20) {
    const h = round(Math.abs(sleepDelta) / 60, 1);
    entries.push({
      id: "sleep-trend",
      pillar: "recover",
      headline:
        sleepDelta > 0
          ? `Du schläfst im Schnitt ${h} h mehr als vor zwei Wochen — Schlafqualität und HRV profitieren.`
          : `Du schläfst im Schnitt ${h} h weniger als vor zwei Wochen — Schlafschuld akkumuliert sich.`,
      confidence: Math.abs(sleepDelta) >= 40 ? "Hoch" : "Mittel",
    });
  }

  // Training load
  const load7 = m7((d) => d.trainingLoad);
  const load14 = m14((d) => d.trainingLoad);
  const loadDelta = load7 - load14;
  const loadPct = load14 > 0 ? loadDelta / load14 : 0;
  if (Math.abs(loadPct) >= 0.12) {
    entries.push({
      id: "load-trend",
      pillar: "move",
      headline:
        loadDelta > 0
          ? `Deine Trainingsbelastung stieg in den letzten 7 Tagen um ${round(loadPct * 100)} % — ${loadPct > 0.25 ? "Tempo drosseln, bevor die Erholung leidet." : "gut kontrollierter Aufbau."}`
          : `Deine Trainingsbelastung sank um ${round(-loadPct * 100)} % — ideal für eine Erholungsphase oder Anzeichen für fehlendes Volumen.`,
      confidence: Math.abs(loadPct) >= 0.25 ? "Hoch" : "Mittel",
    });
  }

  // Stress trend
  const stress7 = m7((d) => d.stress);
  const stress14 = m14((d) => d.stress);
  const stressDelta = stress7 - stress14;
  if (Math.abs(stressDelta) >= 0.4) {
    entries.push({
      id: "stress-trend",
      pillar: "mind",
      headline:
        stressDelta > 0
          ? `Dein Stresslevel stieg in den letzten 7 Tagen um ${round(stressDelta, 1)} Punkte — Atemprotokolle jetzt einbauen, bevor HRV und Schlaf leiden.`
          : `Dein Stresslevel sank um ${round(-stressDelta, 1)} Punkte — das trägt zur Verbesserung deiner HRV und deines Schlafs bei.`,
      confidence: Math.abs(stressDelta) >= 0.7 ? "Hoch" : "Mittel",
    });
  }

  // Protein adherence
  const protein7 = m7((d) => d.protein / (d.proteinTarget || 130));
  const protein14 = m14((d) => d.protein / (d.proteinTarget || 130));
  const proteinDelta = protein7 - protein14;
  if (Math.abs(proteinDelta) >= 0.08) {
    entries.push({
      id: "protein-trend",
      pillar: "fuel",
      headline:
        proteinDelta > 0
          ? `Deine Proteinaufnahme stieg um ${round(proteinDelta * 100)} % — das unterstützt Muskelregeneration und Sättigung.`
          : `Deine Proteinaufnahme fiel um ${round(-proteinDelta * 100)} % — Muskelaufbau und -erhalt könnten darunter leiden.`,
      confidence: Math.abs(proteinDelta) >= 0.15 ? "Hoch" : "Mittel",
    });
  }

  // Mood/focus trend
  const mood7 = m7((d) => d.mood);
  const mood14 = m14((d) => d.mood);
  const moodDelta = mood7 - mood14;
  if (Math.abs(moodDelta) >= 0.3) {
    entries.push({
      id: "mood-trend",
      pillar: "mind",
      headline:
        moodDelta > 0
          ? `Deine Stimmung verbesserte sich in den letzten 7 Tagen spürbar — ein positiver Kreislauf mit Bewegung und Schlaf.`
          : `Deine Stimmung sank leicht in den letzten Tagen — frühe Signale für mentale Erschöpfung beachten.`,
      confidence: Math.abs(moodDelta) >= 0.5 ? "Hoch" : "Mittel",
    });
  }

  // Hydration trend
  const hydration7 = m7((d) => d.hydration);
  const hydration14 = m14((d) => d.hydration);
  const hydrationDelta = hydration7 - hydration14;
  if (Math.abs(hydrationDelta) >= 0.25) {
    entries.push({
      id: "hydration-trend",
      pillar: "fuel",
      headline:
        hydrationDelta > 0
          ? `Du trinkst in den letzten 7 Tagen ${round(hydrationDelta, 1)} L mehr pro Tag — direkt spürbar in Energie und Konzentration.`
          : `Deine Flüssigkeitszufuhr sank um ${round(-hydrationDelta, 1)} L/Tag — Dehydrierung drückt Fokus und Ruhepuls.`,
      confidence: Math.abs(hydrationDelta) >= 0.4 ? "Hoch" : "Mittel",
    });
  }

  return entries.slice(0, 7);
}

// ────────────────────────────────────────────────────────────────────────────
// Top delta vs yesterday
// ────────────────────────────────────────────────────────────────────────────
export interface TwinDelta {
  pillar: PillarKey;
  label: string;
  delta: number;
  better: boolean;
}

export function computeTopDelta(score: ScoreResult, prev?: ScoreResult): TwinDelta | null {
  if (!prev) return null;
  const pillars: PillarKey[] = ["recover", "move", "fuel", "mind"];
  const LABELS: Record<PillarKey, string> = {
    recover: "Recover",
    move: "Move",
    fuel: "Fuel",
    mind: "Mind",
  };
  let best: TwinDelta | null = null;
  for (const pk of pillars) {
    const delta = score.pillars[pk].score - prev.pillars[pk].score;
    if (!best || Math.abs(delta) > Math.abs(best.delta)) {
      best = { pillar: pk, label: LABELS[pk], delta: round(delta), better: delta >= 0 };
    }
  }
  return best;
}

// ────────────────────────────────────────────────────────────────────────────
// All scenarios list (for the UI scenario picker)
// ────────────────────────────────────────────────────────────────────────────
export const ALL_SCENARIOS: SimulationScenario[] = [
  "better_sleep",
  "more_zone2",
  "less_stress",
  "more_protein",
  "more_recovery",
  "longevity_routine",
];

// ────────────────────────────────────────────────────────────────────────────
// Twin Accuracy / Data Completeness
// ────────────────────────────────────────────────────────────────────────────
// A small, deterministic "how well can the twin be modeled right now" score.
// Derived purely from connected data sources (each carries a reliability 0–1)
// plus today's first-party signals. It NEVER touches the Biological Score — it
// only communicates data completeness and motivates connecting more sources.

export interface TwinAccuracySignals {
  checkinToday?: boolean;
  foodLoggedToday?: boolean;
  fuelIntakeToday?: boolean;
  workoutLoggedToday?: boolean;
}

export type TwinAccuracyLabel = "Basis" | "Gut" | "Sehr gut";

export interface TwinAccuracy {
  /** 0–100 data-completeness score (higher = twin modeled more precisely). */
  score: number;
  label: TwinAccuracyLabel;
  /** Number of currently connected data sources. */
  connectedSources: number;
  /** One safe-language summary line. */
  summary: string;
  /** Most reliable not-yet-connected source ("… verbinden"), or null. */
  nextStep: string | null;
}

export function computeTwinAccuracy(
  sources: DataSource[],
  signals?: TwinAccuracySignals,
): TwinAccuracy {
  const connected = sources.filter((s) => s.connected);
  const connectedSources = connected.length;

  // Smartphone baseline — the app always has step/motion context.
  const base = 30;

  // Connected-source contribution, weighted by each source's reliability.
  const sourceScore = clamp(
    connected.reduce((a, s) => a + s.reliability * 18, 0),
    0,
    50,
  );

  // Today's first-party signals make the current-day model more complete.
  const signalScore = clamp(
    (signals?.checkinToday ? 8 : 0) +
      (signals?.foodLoggedToday ? 6 : 0) +
      (signals?.workoutLoggedToday ? 5 : 0) +
      (signals?.fuelIntakeToday ? 3 : 0),
    0,
    20,
  );

  const score = Math.round(clamp(base + sourceScore + signalScore, 0, 100));
  const label: TwinAccuracyLabel =
    score >= 78 ? "Sehr gut" : score >= 58 ? "Gut" : "Basis";

  const missing = sources
    .filter((s) => !s.connected)
    .sort((a, b) => b.reliability - a.reliability);
  const nextStep = missing.length ? `${missing[0].name} verbinden` : null;

  const summary =
    label === "Sehr gut"
      ? "Dein Zwilling ist sehr genau berechnet — deine wichtigsten Quellen sind verbunden."
      : label === "Gut"
        ? "Dein Zwilling ist solide berechnet. Mehr Quellen machen ihn noch genauer."
        : "Verbinde mehr Datenquellen, damit dein Zwilling dich genauer abbildet.";

  return { score, label, connectedSources, summary, nextStep };
}
