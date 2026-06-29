import type { ConnectStatItem, DayMetrics, PillarKey, ScoreResult, UserConnectPostType } from "@/lib/types";

export interface SharePayload {
  type: UserConnectPostType;
  stats: ConnectStatItem[];
  caption: string;
  contextSuggestion: string;
}

/** Builds a share payload pre-filled with the real Biological Score. */
export function buildScoreSharePayload(score: ScoreResult, _today: DayMetrics): SharePayload {
  const total = Math.round(score.total);
  const stats: ConnectStatItem[] = [
    { label: "Biological Score", value: String(total), icon: "activity" },
    { label: "Recover", value: String(Math.round(score.pillars.recover.score)), icon: "moon" },
    { label: "Move", value: String(Math.round(score.pillars.move.score)), icon: "zap" },
    { label: "Fuel", value: String(Math.round(score.pillars.fuel.score)), icon: "coffee" },
    { label: "Mind", value: String(Math.round(score.pillars.mind.score)), icon: "wind" },
  ];
  return {
    type: "biological_score",
    stats,
    caption: `Biological Score heute: ${total} (${score.category}) — alle 4 Säulen im Überblick.`,
    contextSuggestion: `Score ${total} · ${score.category} · Recover ${Math.round(score.pillars.recover.score)} · Move ${Math.round(score.pillars.move.score)}`,
  };
}

/** Builds a share payload pre-filled with real pillar metrics. */
export function buildPillarSharePayload(
  pk: PillarKey,
  score: ScoreResult,
  today: DayMetrics,
): SharePayload {
  switch (pk) {
    case "recover": {
      const sleepH = Math.floor(today.sleepDuration / 60);
      const sleepM = today.sleepDuration % 60;
      const stats: ConnectStatItem[] = [
        { label: "Recovery Score", value: String(Math.round(score.pillars.recover.score)), icon: "moon" },
        { label: "HRV", value: `${Math.round(today.hrv)} ms`, icon: "activity" },
        { label: "Ruhepuls", value: `${Math.round(today.restingHR)} bpm`, icon: "heart" },
        { label: "Schlaf", value: `${sleepH}h ${sleepM}m`, icon: "moon" },
        { label: "Schlafeffizienz", value: `${Math.round(today.sleepEfficiency)} %`, icon: "shield" },
      ];
      return {
        type: "recovery",
        stats,
        caption: `Recovery heute: ${Math.round(score.pillars.recover.score)}/100 · HRV ${Math.round(today.hrv)} ms · Schlaf ${sleepH}h ${sleepM}m`,
        contextSuggestion: `Recovery ${Math.round(score.pillars.recover.score)} · HRV ${Math.round(today.hrv)} ms · Schlafeffizienz ${Math.round(today.sleepEfficiency)} %`,
      };
    }
    case "move": {
      const steps = today.steps.toLocaleString("de-DE");
      const stats: ConnectStatItem[] = [
        { label: "Move Score", value: String(Math.round(score.pillars.move.score)), icon: "zap" },
        { label: "Schritte", value: steps, icon: "trending-up" },
        { label: "Aktive Minuten", value: `${today.activeMinutes} min`, icon: "clock" },
        { label: "Trainingsbelastung", value: String(Math.round(today.trainingLoad)), icon: "activity" },
        { label: "Zieladherenz", value: `${Math.round(today.goalAdherence)} %`, icon: "target" },
      ];
      return {
        type: "workout",
        stats,
        caption: `Move heute: ${Math.round(score.pillars.move.score)}/100 · ${steps} Schritte · ${today.activeMinutes} aktive Minuten`,
        contextSuggestion: `Move Score ${Math.round(score.pillars.move.score)} · ${steps} Schritte · ${today.activeMinutes} min aktiv`,
      };
    }
    case "fuel": {
      const stats: ConnectStatItem[] = [
        { label: "Fuel Score", value: String(Math.round(score.pillars.fuel.score)), icon: "coffee" },
        { label: "Kalorien", value: `${Math.round(today.calories)} kcal`, icon: "trending-up" },
        { label: "Protein", value: `${Math.round(today.protein)} g`, icon: "box" },
        { label: "Ballaststoffe", value: `${Math.round(today.fiber)} g`, icon: "layers" },
        { label: "Hydration", value: `${today.hydration.toFixed(1)} L`, icon: "droplet" },
      ];
      return {
        type: "meal",
        stats,
        caption: `Fuel heute: ${Math.round(score.pillars.fuel.score)}/100 · ${Math.round(today.protein)} g Protein · ${Math.round(today.calories)} kcal`,
        contextSuggestion: `Fuel Score ${Math.round(score.pillars.fuel.score)} · ${Math.round(today.calories)} kcal · Protein ${Math.round(today.protein)} g`,
      };
    }
    case "mind": {
      const stats: ConnectStatItem[] = [
        { label: "Mind Score", value: String(Math.round(score.pillars.mind.score)), icon: "wind" },
        { label: "Stimmung", value: `${today.mood.toFixed(1)}/5`, icon: "smile" },
        { label: "Fokus", value: `${today.focus.toFixed(1)}/5`, icon: "target" },
        { label: "Stress", value: `${today.stress.toFixed(1)}/5`, icon: "alert-circle" },
        { label: "Atemübung", value: today.breathworkDone ? "Erledigt ✓" : "Ausstehend", icon: "wind" },
      ];
      return {
        type: "mind",
        stats,
        caption: `Mind heute: ${Math.round(score.pillars.mind.score)}/100 · Stimmung ${today.mood.toFixed(1)}/5 · Fokus ${today.focus.toFixed(1)}/5`,
        contextSuggestion: `Mind Score ${Math.round(score.pillars.mind.score)} · Stimmung ${today.mood.toFixed(1)}/5 · Fokus ${today.focus.toFixed(1)}/5`,
      };
    }
  }
}
