// FoodLoop Recommendation Engine — algorithm ranks, UI shows reasons.
// priority = impact * confidence * actionability * goal_fit * freshness
// No-spam: max 3 main actions, max 1 shop, max 1 connect.

import { PlanAction, Recommendation, ScoreResult } from "./types";

export function buildRecommendations(score: ScoreResult): Recommendation[] {
  const recs: Recommendation[] = [];
  const negatives = score.drivers.filter((d) => d.direction === "negative");

  for (const d of negatives) {
    const actionability = 0.9;
    const goalFit = 0.9;
    const freshness = 1;
    const impact = Math.min(1, Math.abs(d.impact) / 10);
    const priority =
      impact * score.confidence * actionability * goalFit * freshness;

    let type: Recommendation["type"] = d.pillar;
    if (d.recommendedAction) {
      recs.push({
        id: `rec_${d.metricKey}`,
        type,
        pillar: d.pillar,
        title: d.recommendedAction,
        reason: d.explanation,
        action: "Übernehmen",
        confidence: score.confidence,
        priority,
      });
    }
  }

  recs.sort((a, b) => b.priority - a.priority);
  return recs.slice(0, 3);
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
