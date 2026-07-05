// FoodLoop Biological Score Engine — fully deterministic.
// The AI may explain this output, but never invents or changes it.
// Pipeline: Raw -> Normalization -> Pillar Scores -> Total -> Drivers -> Confidence

import {
  DayMetrics,
  MetricBreakdown,
  PillarKey,
  PillarResult,
  ScoreCategory,
  ScoreDriver,
  ScoreResult,
  ScoreSafetyInfo,
} from "./types";
import { evaluateCrossPillarRules } from "./crossPillarRules";

// ---------- math helpers ----------
export function clamp(v: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}
function mean(a: number[]) {
  return a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
}
function std(a: number[]) {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
}
function zScore(value: number, m: number, s: number) {
  if (!s || s < 1e-4) return 0;
  return (value - m) / s;
}
function round(v: number, d = 0) {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

function scoreFromZ(
  z: number,
  direction: "higher_is_better" | "lower_is_better" | "target_range",
  factor = 12,
) {
  if (direction === "higher_is_better") return clamp(50 + factor * z);
  if (direction === "lower_is_better") return clamp(50 - factor * z);
  return clamp(50 - Math.abs(z) * factor);
}

/** Map a value onto 0-100 by how well it sits inside an ideal range. */
function rangeScore(value: number, low: number, high: number) {
  if (value >= low && value <= high) {
    // reward being centered
    const mid = (low + high) / 2;
    const halfSpan = (high - low) / 2;
    return clamp(100 - (Math.abs(value - mid) / halfSpan) * 12);
  }
  const span = high - low || 1;
  const dist = value < low ? low - value : value - high;
  return clamp(85 - (dist / span) * 70);
}

/** Linear ratio score (value vs target), capped. */
function ratioScore(value: number, target: number, cap = 115) {
  if (target <= 0) return 50;
  return clamp((Math.min(value, target * (cap / 100)) / target) * 100);
}

// ---------- baselines ----------
export interface Baseline {
  mean: number;
  std: number;
}
function baselineOf(history: number[]): Baseline {
  return { mean: mean(history), std: std(history) };
}

/** EWMA smoothing over a series (most recent last). alpha 0.3. */
export function ewma(series: number[], alpha = 0.3): number {
  if (!series.length) return 0;
  let v = series[0];
  for (let i = 1; i < series.length; i++) v = alpha * series[i] + (1 - alpha) * v;
  return v;
}

// ---------- pillar metric configs ----------
const FIVE = (v: number) => clamp(((v - 1) / 4) * 100); // 1-5 -> 0-100
const FIVE_INV = (v: number) => clamp(((5 - v) / 4) * 100); // 1-5 worse-is-high

// Extended check-in dimensions (energy / anxiety / sleepQuality) apply a small
// ADDITIVE adjustment to their pillar score. Neutral baseline: undefined or a
// value of 3 = zero effect, so all generated history and older persisted
// check-ins (which lack these fields) stay score-stable. Each step away from the
// neutral midpoint shifts the pillar by CHECKIN_STEP points (penalty at ≤2,
// boost at ≥4).
const CHECKIN_STEP = 3;
function checkinAdjust(
  value: number | undefined,
  direction: "higher_is_better" | "lower_is_better",
): number {
  if (value == null || !Number.isFinite(value)) return 0;
  const v = clamp(value, 1, 5);
  const d = (v - 3) * CHECKIN_STEP;
  return direction === "higher_is_better" ? d : -d;
}

// ---------- pillar computations ----------
function buildRecover(
  day: DayMetrics,
  hist: DayMetrics[],
): PillarResult {
  const hrvBase = baselineOf(hist.map((d) => d.hrv));
  const rhrBase = baselineOf(hist.map((d) => d.restingHR));
  const hrvZ = zScore(day.hrv, hrvBase.mean, hrvBase.std);
  const rhrZ = zScore(day.restingHR, rhrBase.mean, rhrBase.std);

  const metrics: MetricBreakdown[] = [
    {
      key: "hrv",
      label: "HRV",
      pillar: "recover",
      weight: 0.25,
      rawValue: day.hrv,
      displayValue: `${Math.round(day.hrv)} ms`,
      baselineMean: hrvBase.mean,
      z: hrvZ,
      direction: "higher_is_better",
      score: scoreFromZ(hrvZ, "higher_is_better"),
      explanation: pctVsBaseline(day.hrv, hrvBase.mean, "HRV"),
    },
    {
      key: "resting_hr",
      label: "Ruhepuls",
      pillar: "recover",
      weight: 0.2,
      rawValue: day.restingHR,
      displayValue: `${Math.round(day.restingHR)} bpm`,
      baselineMean: rhrBase.mean,
      z: rhrZ,
      direction: "lower_is_better",
      score: scoreFromZ(rhrZ, "lower_is_better"),
      explanation: pctVsBaseline(day.restingHR, rhrBase.mean, "Ruhepuls", true),
    },
    {
      key: "sleep_duration",
      label: "Schlafdauer",
      pillar: "recover",
      weight: 0.2,
      rawValue: day.sleepDuration,
      displayValue: fmtDuration(day.sleepDuration),
      direction: "target_range",
      score: rangeScore(day.sleepDuration, 440, 540),
      explanation: sleepDurationText(day.sleepDuration),
    },
    {
      key: "sleep_efficiency",
      label: "Schlafeffizienz",
      pillar: "recover",
      weight: 0.15,
      rawValue: day.sleepEfficiency,
      displayValue: `${Math.round(day.sleepEfficiency)} %`,
      direction: "higher_is_better",
      score: clamp(50 + (day.sleepEfficiency - 85) * 3),
      explanation: `Effizienz bei ${Math.round(day.sleepEfficiency)} % (Ziel > 85 %).`,
    },
    {
      key: "sleep_consistency",
      label: "Schlafkonsistenz",
      pillar: "recover",
      weight: 0.1,
      rawValue: day.sleepConsistency,
      displayValue: `${Math.round(day.sleepConsistency)}`,
      direction: "higher_is_better",
      score: clamp(day.sleepConsistency),
      explanation: "Regelmäßigkeit deiner Schlafenszeiten.",
    },
    {
      key: "subjective_recovery",
      label: "Gefühlte Erholung",
      pillar: "recover",
      weight: 0.1,
      rawValue: day.subjectiveRecovery,
      displayValue: `${day.subjectiveRecovery}/5`,
      direction: "higher_is_better",
      score: FIVE(day.subjectiveRecovery),
      explanation: "Dein eigenes Erholungsgefühl beim Check-in.",
    },
  ];
  const adj = checkinAdjust(day.sleepQuality, "higher_is_better");
  const confidence = pillarConfidence(
    day,
    hist,
    ["hrv", "restingHR", "sleepDuration", "sleepEfficiency", "sleepConsistency", "subjectiveRecovery"],
  );
  return {
    key: "recover",
    score: round(clamp(weightedScore(metrics) + adj)),
    metrics,
    confidence,
    dataIncomplete: confidence < 0.4,
    weight: 0, // filled in by computeScore after dynamic reweighting
  };
}

function buildMove(day: DayMetrics, hist: DayMetrics[]): PillarResult {
  const last7 = [...hist.slice(-6), day].map((d) => d.trainingLoad);
  const last28 = [...hist.slice(-27), day].map((d) => d.trainingLoad);
  const atl = mean(last7);
  const ctl = mean(last28);
  const acwr = ctl > 0 ? atl / ctl : 1;
  const tsb = ctl - atl;

  const metrics: MetricBreakdown[] = [
    {
      key: "activity",
      label: "Aktivität",
      pillar: "move",
      weight: 0.2,
      rawValue: day.steps,
      displayValue: `${(day.steps / 1000).toFixed(1)}k Schritte`,
      direction: "higher_is_better",
      score: ratioScore(day.steps, 9000),
      explanation: `${day.steps.toLocaleString("de-DE")} Schritte (Ziel 9.000).`,
    },
    {
      key: "load_balance",
      label: "Trainingslast",
      pillar: "move",
      weight: 0.25,
      rawValue: tsb,
      displayValue: `TSB ${round(tsb)}`,
      direction: "target_range",
      score: clamp(50 + tsb * 1.4),
      explanation: tsbText(tsb),
    },
    {
      key: "acwr",
      label: "ACWR",
      pillar: "move",
      weight: 0.2,
      rawValue: acwr,
      displayValue: acwr.toFixed(2),
      direction: "target_range",
      score: rangeScore(acwr, 0.8, 1.3),
      explanation: acwrText(acwr),
    },
    {
      key: "goal_adherence",
      label: "Ziel-Treue",
      pillar: "move",
      weight: 0.2,
      rawValue: day.goalAdherence,
      displayValue: `${Math.round(day.goalAdherence)} %`,
      direction: "higher_is_better",
      score: clamp(day.goalAdherence),
      explanation: "Wie konsequent du deinem Wochenplan folgst.",
    },
    {
      key: "mobility_balance",
      label: "Mobility",
      pillar: "move",
      weight: 0.1,
      rawValue: day.mobilityMinutes,
      displayValue: `${day.mobilityMinutes} min`,
      direction: "higher_is_better",
      score: ratioScore(day.mobilityMinutes, 20),
      explanation: `${day.mobilityMinutes} min Mobility/Ausgleich (Ziel 20).`,
    },
    {
      key: "soreness",
      label: "Muskelkater",
      pillar: "move",
      weight: 0.05,
      rawValue: day.soreness,
      displayValue: `${day.soreness}/5`,
      direction: "lower_is_better",
      score: FIVE_INV(day.soreness),
      explanation: "Subjektiver Muskelkater als kleiner Abzug.",
    },
  ];
  const adj = checkinAdjust(day.energy, "higher_is_better");
  const confidence = pillarConfidence(day, hist, ["steps", "trainingLoad", "goalAdherence", "mobilityMinutes"]);
  return {
    key: "move",
    score: round(clamp(weightedScore(metrics) + adj)),
    metrics,
    confidence,
    dataIncomplete: confidence < 0.4,
    weight: 0,
  };
}

function buildFuel(day: DayMetrics, hist: DayMetrics[]): PillarResult {
  const calDev = Math.abs(day.calories - day.calorieTarget) / day.calorieTarget;
  const metrics: MetricBreakdown[] = [
    {
      key: "protein",
      label: "Protein",
      pillar: "fuel",
      weight: 0.2,
      rawValue: day.protein,
      displayValue: `${Math.round(day.protein)} g`,
      direction: "higher_is_better",
      score: ratioScore(day.protein, day.proteinTarget),
      explanation: `${Math.round(day.protein)} g von ${day.proteinTarget} g Ziel.`,
    },
    {
      key: "fiber",
      label: "Ballaststoffe",
      pillar: "fuel",
      weight: 0.15,
      rawValue: day.fiber,
      displayValue: `${Math.round(day.fiber)} g`,
      direction: "higher_is_better",
      score: ratioScore(day.fiber, 30),
      explanation: `${Math.round(day.fiber)} g (Ziel 30 g).`,
    },
    {
      key: "hydration",
      label: "Hydration",
      pillar: "fuel",
      weight: 0.15,
      rawValue: day.hydration,
      displayValue: `${day.hydration.toFixed(1)} L`,
      direction: "higher_is_better",
      score: ratioScore(day.hydration, 2.5),
      explanation: `${day.hydration.toFixed(1)} L (Ziel 2,5 L).`,
    },
    {
      key: "calorie_consistency",
      label: "Kalorien-Konstanz",
      pillar: "fuel",
      weight: 0.15,
      rawValue: day.calories,
      displayValue: `${Math.round(day.calories)} kcal`,
      direction: "target_range",
      score: clamp(100 - calDev * 180),
      explanation: `${Math.round(day.calories)} kcal um Ziel ${day.calorieTarget}.`,
    },
    {
      key: "meal_timing",
      label: "Meal Timing",
      pillar: "fuel",
      weight: 0.15,
      rawValue: day.mealTimingScore,
      displayValue: `${Math.round(day.mealTimingScore)}`,
      direction: "higher_is_better",
      score: clamp(day.mealTimingScore),
      explanation: "Abstand der letzten Mahlzeit zur Schlafenszeit.",
    },
    {
      key: "micro_supplement",
      label: "Mikro & Supplements",
      pillar: "fuel",
      weight: 0.2,
      rawValue: day.supplementAdherence * 100,
      displayValue: `${Math.round(day.supplementAdherence * 100)} %`,
      direction: "higher_is_better",
      score: clamp(day.supplementAdherence * 100),
      explanation: "Abdeckung von Mikronährstoffen & Supplement-Plan.",
    },
  ];
  const adj = checkinAdjust(day.energy, "higher_is_better");
  const confidence = pillarConfidence(day, hist, ["protein", "fiber", "hydration", "calories"]);
  return {
    key: "fuel",
    score: round(clamp(weightedScore(metrics) + adj)),
    metrics,
    confidence,
    dataIncomplete: confidence < 0.4,
    weight: 0,
  };
}

function buildMind(day: DayMetrics, hist: DayMetrics[]): PillarResult {
  const hrvBase = baselineOf(hist.map((d) => d.hrv));
  const hrvZ = zScore(day.hrv, hrvBase.mean, hrvBase.std);
  // Recent 6-day breathwork rate (history only, excluding today).
  // When today has no breathwork session, good recent habit still contributes
  // a small context boost (max +20 pts), so a session completed yesterday
  // measurably carries into the next day's Mind score.
  const last6 = hist.slice(-6);
  const recentBreathRate =
    last6.length > 0 ? last6.filter((d) => d.breathworkDone).length / last6.length : 0;
  const metrics: MetricBreakdown[] = [
    {
      key: "stress",
      label: "Stress",
      pillar: "mind",
      weight: 0.3,
      rawValue: day.stress,
      displayValue: `${day.stress}/5`,
      direction: "lower_is_better",
      score: FIVE_INV(day.stress),
      explanation: "Stress-Check-in (niedriger ist besser).",
    },
    {
      key: "mood",
      label: "Stimmung",
      pillar: "mind",
      weight: 0.2,
      rawValue: day.mood,
      displayValue: `${day.mood}/5`,
      direction: "higher_is_better",
      score: FIVE(day.mood),
      explanation: "Stimmungs-Check-in.",
    },
    {
      key: "focus",
      label: "Fokus",
      pillar: "mind",
      weight: 0.2,
      rawValue: day.focus,
      displayValue: `${day.focus}/5`,
      direction: "higher_is_better",
      score: FIVE(day.focus),
      explanation: "Fokus-Check-in.",
    },
    {
      key: "hrv_stress",
      label: "HRV-Stress",
      pillar: "mind",
      weight: 0.15,
      rawValue: day.hrv,
      displayValue: `${Math.round(day.hrv)} ms`,
      z: hrvZ,
      direction: "higher_is_better",
      score: scoreFromZ(hrvZ, "higher_is_better"),
      explanation: "Autonome Belastung über HRV.",
    },
    {
      key: "mind_adherence",
      label: "Atem/Routine",
      pillar: "mind",
      weight: 0.15,
      rawValue: day.breathworkDone ? 1 : recentBreathRate,
      displayValue: day.breathworkDone ? "Erledigt" : "Offen",
      direction: "higher_is_better",
      // Today's session is the primary signal (90 when done).
      // When today has no session, the 6-day habit rate provides a context
      // boost (up to +50 pts, capped at 85 so today's session stays premium)
      // — making even a single breathwork session yesterday visibly carry over.
      score: day.breathworkDone ? 90 : clamp(round(40 + recentBreathRate * 50), 40, 85),
      explanation: "Atem-/Recovery-Routine eingehalten.",
    },
  ];
  const adj = checkinAdjust(day.anxiety, "lower_is_better");
  const confidence = pillarConfidence(day, hist, ["stress", "mood", "focus"]);
  return {
    key: "mind",
    score: round(clamp(weightedScore(metrics) + adj)),
    metrics,
    confidence,
    dataIncomplete: confidence < 0.4,
    weight: 0,
  };
}

function weightedScore(metrics: MetricBreakdown[]) {
  const total = metrics.reduce((s, m) => s + m.score * m.weight, 0);
  return round(clamp(total));
}

// ---------- text helpers ----------
function pctVsBaseline(value: number, base: number, label: string, inverse = false) {
  if (!base) return `${label} ohne Baseline.`;
  const pct = Math.round(((value - base) / base) * 100);
  if (pct === 0) return `${label} auf deiner Normalzone.`;
  const dir = pct > 0 ? "über" : "unter";
  return `${label} liegt ${Math.abs(pct)} % ${dir} deiner 28-Tage-Baseline.`;
}
function sleepDurationText(min: number) {
  const target = 480;
  const diff = Math.round(min - target);
  if (Math.abs(diff) <= 20) return "Schlafdauer in deinem Zielbereich.";
  return diff < 0
    ? `Schlafdauer lag ${Math.abs(diff)} Minuten unter deinem Zielbereich.`
    : `Schlafdauer ${diff} Minuten über deinem Zielbereich.`;
}
function tsbText(tsb: number) {
  if (tsb < -10) return "Hohe akute Last gegenüber deiner Fitnessbasis.";
  if (tsb > 10) return "Du bist erholt und aufnahmefähig für Belastung.";
  return "Last und Fitnessbasis sind im Gleichgewicht.";
}
function acwrText(acwr: number) {
  if (acwr > 1.3) return "Akute Last steigt schneller als deine Basis.";
  if (acwr < 0.8) return "Aktuelle Belastung niedrig — Aufbau möglich.";
  return "Belastungsverhältnis im günstigen Bereich (0,8–1,3).";
}
function fmtDuration(min: number) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${h}h ${m.toString().padStart(2, "0")}m`;
}

// ---------- category ----------
export function categoryOf(total: number): ScoreCategory {
  if (total < 40) return "Low";
  if (total < 60) return "Caution";
  if (total < 75) return "Balanced";
  if (total < 90) return "Strong";
  return "Peak";
}

export function categoryLabelDE(cat: ScoreCategory): string {
  switch (cat) {
    case "Low":
      return "Niedrig";
    case "Caution":
      return "Vorsicht";
    case "Balanced":
      return "Ausgewogen";
    case "Strong":
      return "Stark";
    case "Peak":
      return "Spitze";
  }
}

export function categoryInterpretation(cat: ScoreCategory): string {
  switch (cat) {
    case "Low":
      return "Heute reduzieren und stabilisieren.";
    case "Caution":
      return "Vorsichtig planen, Fokus auf Recovery.";
    case "Balanced":
      return "Normaler Tag — gezielt verbessern.";
    case "Strong":
      return "Gute Bereitschaft, sinnvolle Belastung möglich.";
    case "Peak":
      return "Starker Zustand — dennoch nicht übertreiben.";
  }
}

// ---------- per-pillar confidence & dynamic weighting ----------
/**
 * Confidence (0-1) that a single pillar's score is trustworthy: how many of
 * its required raw signals carry a meaningful (non-zero) value, times a
 * fixed source-reliability factor, times how much baseline history backs the
 * normalization (28 days = full stability). Below 0.4 the pillar is
 * downweighted in `dynamicPillarWeights` and flagged `dataIncomplete`.
 */
function pillarConfidence(day: DayMetrics, hist: DayMetrics[], requiredKeys: (keyof DayMetrics)[]): number {
  const present = requiredKeys.filter((k) => Number(day[k]) > 0).length;
  const completeness = present / requiredKeys.length;
  const sourceReliability = 0.86;
  const baselineStability = clamp(hist.length / 28, 0, 1);
  return round(completeness * sourceReliability * baselineStability, 2);
}

/**
 * Kap. 8: dynamic pillar-weight reweighting. Starts from the documented base
 * weights (Recover 30 / Move 25 / Fuel 25 / Mind 20) and halves the weight of
 * any pillar whose confidence is below 0.4, redistributing the freed share
 * proportionally across the remaining pillars so weights always sum to 1.
 */
function dynamicPillarWeights(pillars: Record<PillarKey, PillarResult>): Record<PillarKey, number> {
  const keys = Object.keys(BASE_PILLAR_WEIGHTS) as PillarKey[];
  const raw: Record<PillarKey, number> = {} as Record<PillarKey, number>;
  keys.forEach((k) => {
    const factor = pillars[k].confidence < 0.4 ? 0.5 : 1;
    raw[k] = BASE_PILLAR_WEIGHTS[k] * factor;
  });
  const sum = keys.reduce((s, k) => s + raw[k], 0) || 1;
  const adjusted: Record<PillarKey, number> = {} as Record<PillarKey, number>;
  keys.forEach((k) => {
    adjusted[k] = raw[k] / sum;
  });
  return adjusted;
}

// ---------- confidence ----------
function computeConfidence(day: DayMetrics, hist: DayMetrics[]) {
  const requiredKeys: (keyof DayMetrics)[] = [
    "hrv",
    "sleepDuration",
    "protein",
    "trainingLoad",
    "stress",
  ];
  const present = requiredKeys.filter((k) => Number(day[k]) > 0).length;
  const completeness = present / requiredKeys.length;
  const sourceReliability = 0.86; // demo wearable + manual blend
  const freshness = 1; // today's data
  const baselineStability = clamp(hist.length / 30, 0, 1) / 1;
  return round(completeness * sourceReliability * freshness * baselineStability, 2);
}

// ---------- drivers ----------
function extractDrivers(
  pillars: Record<PillarKey, PillarResult>,
  pillarWeight: Record<PillarKey, number>,
): ScoreDriver[] {
  const actions: Record<string, string> = {
    sleep_duration: "Heute Mobility statt HIIT und früher essen.",
    hrv: "Atemprotokoll am Abend, Intensität reduzieren.",
    resting_hr: "Heute Zone 2 statt harter Belastung.",
    protein: "Protein über drei Mahlzeiten verteilen.",
    hydration: "Wasserziel in drei Blöcke aufteilen.",
    fiber: "Eine ballaststoffreiche Mahlzeit ergänzen.",
    stress: "8-Minuten-Atemprotokoll und Pausen einplanen.",
    load_balance: "Deload-Tag oder leichtes Training wählen.",
    acwr: "Trainingsvolumen diese Woche nicht steigern.",
    meal_timing: "Abendessen 2–3 h vor dem Schlafen.",
    calorie_consistency: "Kalorienziel heute stabil halten, keine weitere Reduktion.",
  };

  const drivers: ScoreDriver[] = [];
  (Object.keys(pillars) as PillarKey[]).forEach((pk) => {
    pillars[pk].metrics.forEach((m) => {
      const impact = round((m.score - 50) * m.weight * pillarWeight[pk] * 4, 1);
      if (Math.abs(impact) < 1.2) return;
      drivers.push({
        direction: impact >= 0 ? "positive" : "negative",
        pillar: pk,
        metricKey: m.key,
        impact,
        title: driverTitle(m.key, impact >= 0),
        explanation: m.explanation,
        recommendedAction: impact < 0 ? actions[m.key] : undefined,
      });
    });
  });

  drivers.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));
  return drivers;
}

function driverTitle(key: string, positive: boolean): string {
  const map: Record<string, [string, string]> = {
    hrv: ["HRV stützt deine Bereitschaft", "HRV unter deiner Normalzone"],
    resting_hr: ["Ruhepuls ruhig", "Ruhepuls erhöht"],
    sleep_duration: ["Schlafdauer im Zielbereich", "Schlafdefizit limitiert deinen Tag"],
    sleep_efficiency: ["Effizienter Schlaf", "Schlafeffizienz niedrig"],
    sleep_consistency: ["Konstanter Rhythmus", "Unregelmäßiger Schlafrhythmus"],
    subjective_recovery: ["Du fühlst dich erholt", "Gefühlte Erholung niedrig"],
    activity: ["Aktiver Tag", "Wenig Bewegung"],
    load_balance: ["Last gut balanciert", "Hohe akute Trainingslast"],
    acwr: ["Belastung im grünen Bereich", "Belastung steigt zu schnell"],
    goal_adherence: ["Plan-Treue stark", "Plan-Treue niedrig"],
    mobility_balance: ["Guter Mobility-Ausgleich", "Wenig Mobility"],
    soreness: ["Kaum Muskelkater", "Deutlicher Muskelkater"],
    protein: ["Protein-Ziel erreicht", "Protein unter Ziel"],
    fiber: ["Ballaststoffe stark", "Ballaststoffe niedrig"],
    hydration: ["Gut hydriert", "Hydration niedrig"],
    calorie_consistency: ["Kalorien konstant", "Kalorien schwanken stark"],
    meal_timing: ["Gutes Meal Timing", "Spätes Essen"],
    micro_supplement: ["Mikronährstoffe gedeckt", "Mikronährstoff-Lücke"],
    stress: ["Stress niedrig", "Stress erhöht"],
    mood: ["Stimmung positiv", "Stimmung gedrückt"],
    focus: ["Fokus hoch", "Fokus niedrig"],
    hrv_stress: ["Autonom entspannt", "Autonome Belastung erhöht"],
    mind_adherence: ["Routine eingehalten", "Routine offen"],
  };
  const pair = map[key] ?? ["Positiver Treiber", "Negativer Treiber"];
  return positive ? pair[0] : pair[1];
}

// ---------- main ----------
/** Kap. 8 base pillar weights: Recover 30% / Move 25% / Fuel 25% / Mind 20%. */
const BASE_PILLAR_WEIGHTS: Record<PillarKey, number> = {
  recover: 0.3,
  move: 0.25,
  fuel: 0.25,
  mind: 0.2,
};

/** 7-day sleep debt in minutes (target 480 min/night), today included. */
function sleepDebt7(day: DayMetrics, hist: DayMetrics[]): number {
  const last7 = [...hist.slice(-6), day];
  return last7.reduce((sum, d) => sum + Math.max(0, 480 - d.sleepDuration), 0);
}

/**
 * Kap. 9.2 safety caps & penalties, applied on top of the confidence-weighted
 * pillar sum. Returns the (possibly adjusted) total plus the audit info the
 * recommendation guardrails consume.
 */
function applySafetyCaps(
  day: DayMetrics,
  hist: DayMetrics[],
  pillars: Record<PillarKey, PillarResult>,
  rawTotal: number,
): { total: number; safety: ScoreSafetyInfo } {
  const notes: string[] = [];
  let total = rawTotal;
  let biologicalScoreCapped = false;
  let cappedAt: number | null = null;
  let moveIntenseBlocked = false;
  let moveCapZone: "zone1_2" | null = null;
  let recoverMovePenaltyApplied = 0;

  const acwr = Number(pillars.move.metrics.find((m) => m.key === "acwr")?.rawValue ?? 1);

  if (pillars.recover.score < 35) {
    moveIntenseBlocked = true;
    notes.push("Recover < 35: intensive Move-Empfehlungen sind blockiert.");
    if (total > 70) {
      total = 70;
      biologicalScoreCapped = true;
      cappedAt = 70;
      notes.push("Biological Score auf 70 gedeckelt (Recover < 35).");
    }
  }

  if (pillars.recover.score < 45 && acwr > 1.3) {
    const severity = clamp((45 - pillars.recover.score) / 45, 0, 1);
    recoverMovePenaltyApplied = round(5 + severity * 10);
    total = clamp(total - recoverMovePenaltyApplied);
    moveCapZone = "zone1_2";
    notes.push(
      `Recover < 45 bei hoher Move-Last (ACWR ${acwr.toFixed(2)}): ${recoverMovePenaltyApplied}pt Abzug, Move auf Zone 1/2 begrenzt.`,
    );
  }

  const debt = sleepDebt7(day, hist);
  const recoverPriorityBoost = debt > 300;
  if (recoverPriorityBoost) {
    notes.push(`7-Tage-Schlafdefizit ${Math.round(debt)} min > 300 min: Recover-Priorität erhöht.`);
  }

  return {
    total: Math.round(clamp(total)),
    safety: {
      biologicalScoreCapped,
      cappedAt,
      recoverMovePenaltyApplied,
      moveIntenseBlocked,
      moveCapZone,
      recoverPriorityBoost,
      notes,
    },
  };
}

export function computeScore(
  day: DayMetrics,
  history: DayMetrics[],
  /**
   * Optional small per-pillar adjustment (the Score-to-Cart feedback loop).
   * Defaults to no-op, so the documented deterministic score path and all
   * existing tests are unaffected. Values are already capped by the caller.
   */
  pillarImpact?: Partial<Record<PillarKey, number>>,
): ScoreResult {
  const hist = history.slice(-28);
  const pillars: Record<PillarKey, PillarResult> = {
    recover: buildRecover(day, hist),
    move: buildMove(day, hist),
    fuel: buildFuel(day, hist),
    mind: buildMind(day, hist),
  };

  if (pillarImpact) {
    (Object.keys(pillars) as PillarKey[]).forEach((k) => {
      const adj = pillarImpact[k];
      if (adj) pillars[k].score = clamp(pillars[k].score + adj);
    });
  }

  const weights = dynamicPillarWeights(pillars);
  let rawTotal = 0;
  (Object.keys(pillars) as PillarKey[]).forEach((k) => {
    pillars[k].weight = weights[k];
    rawTotal += pillars[k].score * weights[k];
  });

  const { total, safety } = applySafetyCaps(day, hist, pillars, rawTotal);

  const category = categoryOf(total);
  const confidence = computeConfidence(day, hist);
  const drivers = extractDrivers(pillars, weights);
  const crossPillarSignals = evaluateCrossPillarRules(day, pillars);

  const topDriver = drivers.find((d) => d.direction === "positive") ?? null;
  const topBlocker = drivers.find((d) => d.direction === "negative") ?? null;
  const bestNextAction =
    topBlocker?.recommendedAction ??
    (topDriver ? `Weiter so: ${topDriver.title.toLowerCase()}.` : "Heute stabil halten, keine Anpassung nötig.");

  return {
    date: day.date,
    total,
    category,
    confidence,
    pillars,
    drivers,
    topDriver,
    topBlocker,
    bestNextAction,
    safety,
    crossPillarSignals,
  };
}

/**
 * Deterministic per-day Biological Score series for the trend chart.
 * Recomputes each day's total from that day's own prior 28-day window, so the
 * curve is the genuine engine output over time (not a smoothed proxy).
 * `window` = how many trailing days to return (e.g. 7 / 30 / 90).
 */
export function buildScoreSeries(
  history: DayMetrics[],
  window: number,
): { date: string; total: number }[] {
  const series: { date: string; total: number }[] = [];
  const start = Math.max(0, history.length - window);
  for (let i = start; i < history.length; i++) {
    const day = history[i];
    const prior = history.slice(0, i);
    series.push({ date: day.date, total: computeScore(day, prior).total });
  }
  return series;
}

export const PILLAR_META: Record<
  PillarKey,
  { label: string; sf: string; icon: string; tagline: string }
> = {
  recover: {
    label: "Recover",
    sf: "moon.zzz.fill",
    icon: "moon",
    tagline: "Schlaf, HRV, Ruhepuls",
  },
  move: {
    label: "Move",
    sf: "figure.run",
    icon: "activity",
    tagline: "Training, Last, Aktivität",
  },
  fuel: {
    label: "Fuel",
    sf: "fork.knife",
    icon: "coffee",
    tagline: "Protein, Timing, Hydration",
  },
  mind: {
    label: "Mind",
    sf: "brain.head.profile",
    icon: "wind",
    tagline: "Stress, Fokus, Stimmung",
  },
};
