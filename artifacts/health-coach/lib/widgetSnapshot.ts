// widgetSnapshot.ts
// Definiert den schlanken Score-Snapshot für iOS-Widgets und die Apple Watch.
// Der Snapshot wird aus dem deterministischen Score abgeleitet — kein zweiter
// Rechenpfad. Er wird in die App Group UserDefaults geschrieben, die auch das
// WidgetKit-Extension und die Watch-App lesen.

import type { ScoreResult, PillarKey } from "@/lib/types";

export interface WidgetSnapshot {
  score: number;
  category: string;
  limitingPillar: PillarKey;
  limitingPillarLabel: string;
  bestAction: string;
  date: string;
  updatedAt: number;
}

const PILLAR_LABELS: Record<PillarKey, string> = {
  recover: "Recover",
  move:    "Move",
  fuel:    "Fuel",
  mind:    "Mind",
};

/**
 * Leitet den Widget-Snapshot aus dem deterministischen ScoreResult ab.
 * Findet den schwächsten Pillar (limitierend) und wählt die beste verfügbare
 * Empfehlung aus den Drivers als "beste Aktion heute".
 */
export function buildWidgetSnapshot(score: ScoreResult): WidgetSnapshot {
  const pillarKeys: PillarKey[] = ["recover", "move", "fuel", "mind"];

  // Limitierender Pillar = niedrigster Pillar-Score
  let limitingPillar: PillarKey = "recover";
  let lowestScore = Infinity;
  for (const key of pillarKeys) {
    const ps = score.pillars[key]?.score ?? 100;
    if (ps < lowestScore) {
      lowestScore = ps;
      limitingPillar = key;
    }
  }

  // Beste Aktion: erster positiver Driver des limitierenden Pillars mit
  // recommendedAction, sonst der erste driver überhaupt, sonst Fallback.
  const pillarDrivers = score.drivers.filter((d) => d.pillar === limitingPillar);
  const primaryDriver =
    pillarDrivers.find((d) => d.direction === "negative" && d.recommendedAction) ??
    pillarDrivers[0] ??
    score.drivers[0];

  const bestAction = primaryDriver?.recommendedAction ?? primaryDriver?.title ?? "Score verbessern";

  return {
    score: Math.round(score.total),
    category: score.category,
    limitingPillar,
    limitingPillarLabel: PILLAR_LABELS[limitingPillar],
    bestAction,
    date: score.date,
    updatedAt: Date.now(),
  };
}
