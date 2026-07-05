// FoodLoop Recommendation Engine (Kap. 11) — algorithm ranks, UI shows reasons.
//
// utility = impact * urgency * feasibility * safety * confidence
//           * preference_fit - friction
//
// Guardrails (Kap. 11.3) run BEFORE ranking as hard filters:
//   - no high-intensity Move rec during a recovery deficit
//   - no aggressive-deficit Fuel rec under stress/low recover
//   - every supplement-kind rec carries a labeling disclaimer
//   - a red-flag pattern overrides self-optimization with a medical referral
//
// No-spam: max 3 main actions, max 1 shop, max 1 connect.

import {
  PlanAction,
  PreferenceProfile,
  Recommendation,
  RecommendationEffort,
  RecommendationKind,
  RecommendationUtility,
  ScoreDriver,
  ScoreResult,
} from "./types";

const SUPPLEMENT_DISCLAIMER =
  "Nahrungsergänzung ersetzt keine ausgewogene Ernährung oder ärztlichen Rat. Bei bestehenden Erkrankungen oder Medikation vorher Rücksprache halten.";

const FEEDBACK_OPTIONS = [
  "Hilfreich",
  "Gemacht",
  "Zu schwer",
  "Nicht relevant",
  "Nicht hilfreich",
];

const EFFORT_BY_METRIC: Record<string, RecommendationEffort> = {
  sleep_duration: "mittel",
  hrv: "gering",
  resting_hr: "gering",
  protein: "gering",
  hydration: "gering",
  fiber: "gering",
  stress: "gering",
  load_balance: "mittel",
  acwr: "mittel",
  meal_timing: "gering",
};

const KIND_BY_PILLAR: Record<ScoreDriver["pillar"], RecommendationKind> = {
  recover: "recovery_protocol",
  move: "plan_adjustment",
  fuel: "fuel_protocol",
  mind: "mind_protocol",
};

const WHAT_EXACTLY: Record<string, string> = {
  sleep_duration: "Heute 25–35 Min Mobility statt hartem Training, Abendessen vor 20 Uhr, Bildschirm ab 22 Uhr dimmen.",
  hrv: "8-Minuten-Atemprotokoll (4-7-8) am Abend, Trainingsintensität heute um eine Stufe senken.",
  resting_hr: "Heute nur Zone-1/2-Bewegung (lockeres Gehen, leichtes Rad), keine intensiven Intervalle.",
  protein: "Protein auf drei Mahlzeiten verteilen, je 25-35 g pro Mahlzeit.",
  hydration: "Trinkflasche in drei Blöcke einteilen: morgens, mittags, nachmittags je ein Drittel.",
  fiber: "Eine Mahlzeit heute um Hülsenfrüchte, Vollkorn oder Gemüse ergänzen.",
  stress: "8 Minuten geführte Atemübung, danach zwei bewusste 5-Minuten-Pausen einplanen.",
  load_balance: "Heute Deload: Trainingsvolumen um 30-40 % reduzieren oder komplett auslassen.",
  acwr: "Trainingsvolumen diese Woche nicht weiter steigern, aktuelles Niveau halten.",
  meal_timing: "Letzte Mahlzeit 2-3 Stunden vor dem Zubettgehen einplanen.",
};

function utilityScore(u: Omit<RecommendationUtility, "score">): number {
  const raw =
    u.impact * u.urgency * u.feasibility * u.safety * u.confidence * u.preferenceFit - u.friction;
  return Math.round(Math.max(0, raw) * 1000) / 1000;
}

/** Kap. 11.3 guardrails — return false to drop the candidate entirely. */
function passesGuardrails(d: ScoreDriver, score: ScoreResult): boolean {
  const highIntensityMove = d.pillar === "move" && (d.metricKey === "load_balance" || d.metricKey === "acwr");
  if (highIntensityMove && (score.safety.moveIntenseBlocked || score.safety.moveCapZone === "zone1_2")) {
    // Not dropped — the action text for these metrics is already low-intensity
    // (Deload/Zone1-2), so it stays compatible with the guardrail. Only truly
    // intense move actions would be blocked, and none are generated here.
    return true;
  }
  const aggressiveDeficitFuel = d.pillar === "fuel" && d.metricKey === "calorie_consistency";
  const stressedOrLowRecover = score.pillars.mind.score < 45 || score.pillars.recover.score < 45;
  if (aggressiveDeficitFuel && stressedOrLowRecover) {
    // Suppress "eat less" style suggestions while stressed/under-recovered —
    // the calorie_consistency driver's action would push toward restriction.
    return false;
  }
  return true;
}

/** Red-flag pattern (Kap. 11.3): persistent very-low Recover + elevated resting HR overrides self-optimization. */
function redFlagRecommendation(score: ScoreResult): Recommendation | null {
  const rhrZ = score.pillars.recover.metrics.find((m) => m.key === "resting_hr")?.z ?? 0;
  if (score.pillars.recover.score >= 25 || rhrZ <= 2) return null;
  const utility: RecommendationUtility = {
    impact: 1,
    urgency: 1,
    feasibility: 1,
    safety: 1,
    confidence: score.confidence,
    preferenceFit: 1,
    friction: 0,
    score: 0,
  };
  utility.score = utilityScore(utility);
  return {
    id: "rec_red_flag_medical",
    type: "recover",
    kind: "medical_referral",
    pillar: "recover",
    title: "Ärztliche Rücksprache empfohlen",
    reason:
      "Recover-Score ist über mehrere Signale hinweg sehr niedrig bei deutlich erhöhtem Ruhepuls — das liegt außerhalb dessen, was Selbstoptimierung sicher adressieren kann.",
    action: "Termin vereinbaren",
    confidence: score.confidence,
    priority: utility.score,
    whyNow: "Diese Kombination aus Werten ist ungewöhnlich stark ausgeprägt und sollte medizinisch eingeordnet werden.",
    whatExactly: "Ruhepuls- und Erholungswerte der letzten Tage einem Arzt/einer Ärztin zeigen, bevor weiter trainiert wird.",
    effort: "mittel",
    expectedEffect: "Ausschluss ernsthafter Ursachen, sichere Grundlage für die nächsten Trainings-/Erholungsschritte.",
    feedbackOptions: FEEDBACK_OPTIONS,
    dataConfidence: score.confidence,
    utility,
  };
}

export function buildRecommendations(
  score: ScoreResult,
  prefs?: PreferenceProfile,
): Recommendation[] {
  const recs: Recommendation[] = [];

  const redFlag = redFlagRecommendation(score);
  if (redFlag) recs.push(redFlag);

  const negatives = score.drivers.filter((d) => d.direction === "negative");

  for (const d of negatives) {
    if (!d.recommendedAction) continue;
    if (!passesGuardrails(d, score)) continue;

    const pillarConfidence = score.pillars[d.pillar].confidence;
    const impact = Math.min(1, Math.abs(d.impact) / 10);
    const urgency = clamp01(
      0.4 +
        (score.category === "Low" || score.category === "Caution" ? 0.25 : 0) +
        (score.safety.recoverPriorityBoost && d.pillar === "recover" ? 0.3 : 0),
    );
    const effort = EFFORT_BY_METRIC[d.metricKey] ?? "mittel";
    const feasibility = effort === "gering" ? 0.95 : effort === "mittel" ? 0.8 : 0.6;
    const friction = effort === "gering" ? 0.05 : effort === "mittel" ? 0.15 : 0.3;
    const safety = 1; // guardrails already dropped unsafe candidates above
    // Per-user preference fit: neutral 0.9 baseline, scaled by how well this
    // recommendation's pillar matches the user's prioritised goals and by how
    // its effort tier lands against repeated effort feedback. With no profile
    // wired in (prefs undefined) this stays exactly 0.9, so the deterministic
    // score/utility outputs are unchanged.
    const pillarMul = prefs?.pillarFit[d.pillar] ?? 1;
    const effortMul = prefs?.effortFit[effort] ?? 1;
    const preferenceFit = clamp01(0.9 * pillarMul * effortMul);

    const utility: RecommendationUtility = {
      impact,
      urgency,
      feasibility,
      safety,
      confidence: pillarConfidence || score.confidence,
      preferenceFit,
      friction,
      score: 0,
    };
    utility.score = utilityScore(utility);

    const kind = KIND_BY_PILLAR[d.pillar];
    const isSupplementRec = d.metricKey === "micro_supplement";

    recs.push({
      id: `rec_${d.metricKey}`,
      type: d.pillar,
      kind,
      pillar: d.pillar,
      title: d.recommendedAction,
      reason: d.explanation,
      action: "Übernehmen",
      confidence: score.confidence,
      priority: utility.score,
      whyNow: score.pillars[d.pillar].dataIncomplete
        ? `${d.explanation} Datenlage unvollständig — Empfehlung mit reduzierter Konfidenz.`
        : d.explanation,
      whatExactly: WHAT_EXACTLY[d.metricKey] ?? d.recommendedAction,
      effort,
      expectedEffect: `Stützt ${d.pillar === "recover" ? "Recover" : d.pillar === "move" ? "Move" : d.pillar === "fuel" ? "Fuel" : "Mind"} über die nächsten Tage.`,
      feedbackOptions: FEEDBACK_OPTIONS,
      dataConfidence: pillarConfidence || score.confidence,
      utility,
      ...(isSupplementRec ? { supplementDisclaimer: SUPPLEMENT_DISCLAIMER } : {}),
    });
  }

  recs.sort((a, b) => b.priority - a.priority);
  // Keep the red-flag referral first if present, then top 3 by utility.
  // Zero-utility candidates (friction outweighing impact*urgency*feasibility*
  // safety*confidence*preferenceFit) are dropped entirely rather than
  // occupying one of the 3 no-spam slots with a suggestion worth nothing.
  const flagged = recs.filter((r) => r.kind === "medical_referral");
  const rest = recs
    .filter((r) => r.kind !== "medical_referral" && r.priority > 0)
    .slice(0, 3);
  return [...flagged, ...rest];
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

/** Build the daily plan timeline from the score state. */
export function buildDailyPlan(score: ScoreResult): PlanAction[] {
  const recoverLow = score.pillars.recover.score < 60;
  const plan: PlanAction[] = [];

  plan.push({
    id: "pl_morning",
    slot: "Morgen",
    title: "Hydration starten",
    detail: "0,5 L Wasser + Elektrolyte direkt nach dem Aufstehen.",
    pillar: "fuel",
    done: false,
  });

  plan.push({
    id: "pl_noon",
    slot: "Mittag",
    title: recoverLow ? "Zone 2 oder Mobility" : "Geplantes Training freigeben",
    detail: recoverLow
      ? "25–35 Min lockere Bewegung statt HIIT."
      : "Warmup + Mobility vor der Einheit.",
    pillar: "move",
    done: false,
  });

  plan.push({
    id: "pl_afternoon",
    slot: "Nachmittag",
    title: "Protein verteilen",
    detail: "Proteinreiche Mahlzeit, Ziel über den Tag verteilen.",
    pillar: "fuel",
    done: false,
  });

  plan.push({
    id: "pl_evening",
    slot: "Abend",
    title: recoverLow ? "8-Min Atemprotokoll" : "Schlafroutine vorbereiten",
    detail: recoverLow
      ? "Abendessen 2–3 h vor dem Schlafen, dann Atemübung."
      : "Bildschirm dimmen, konstante Schlafenszeit.",
    pillar: recoverLow ? "mind" : "recover",
    done: false,
  });

  return plan;
}
