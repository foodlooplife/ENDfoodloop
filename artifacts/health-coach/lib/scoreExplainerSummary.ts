// ── Score-Erklärer: warum ein Säulen-Score seinen Wert hat ──
// Pure Helper-Datei ohne React-Native-Import, damit `node --import tsx --test`
// sie ausführen kann. Display-Mapping pro Säule: Metrik-Key → deutscher Name +
// Gewichtungs-Anteil (%). Die Gewichte sind reine Anzeige — sie spiegeln die
// Engine (lib/score-engine/src/scoreEngine.ts: buildRecover/buildMove/
// buildFuel/buildMind) und berechnen nichts.
import type { PillarKey } from "./types";

export const EXPLAINER_META: Record<
  PillarKey,
  Record<string, { name: string; weightPct: number }>
> = {
  recover: {
    hrv: { name: "HRV", weightPct: 25 },
    resting_hr: { name: "Ruhepuls", weightPct: 20 },
    sleep_duration: { name: "Schlafdauer", weightPct: 20 },
    sleep_efficiency: { name: "Schlafeffizienz", weightPct: 15 },
    sleep_consistency: { name: "Schlafkonsistenz", weightPct: 10 },
    subjective_recovery: { name: "Gefühlte Erholung", weightPct: 10 },
  },
  move: {
    load_balance: { name: "Trainingslast", weightPct: 25 },
    activity: { name: "Aktivität", weightPct: 20 },
    acwr: { name: "Belastungs-Balance", weightPct: 20 },
    goal_adherence: { name: "Ziel-Treue", weightPct: 20 },
    mobility_balance: { name: "Mobility", weightPct: 10 },
    soreness: { name: "Muskelkater", weightPct: 5 },
  },
  fuel: {
    protein: { name: "Protein", weightPct: 20 },
    fiber: { name: "Ballaststoffe", weightPct: 15 },
    hydration: { name: "Hydration", weightPct: 15 },
    calorie_consistency: { name: "Kalorienbalance", weightPct: 15 },
    meal_timing: { name: "Mahlzeit-Timing", weightPct: 15 },
    micro_supplement: { name: "Supplemente", weightPct: 20 },
  },
  mind: {
    stress: { name: "Stress", weightPct: 30 },
    mood: { name: "Stimmung", weightPct: 20 },
    focus: { name: "Fokus", weightPct: 20 },
    hrv_stress: { name: "HRV-Stress", weightPct: 15 },
    mind_adherence: { name: "Atem-Routine", weightPct: 15 },
  },
};

const PILLAR_NOUN: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

/** Minimaler Metrik-Ausschnitt, den der Zusammenfassungssatz braucht. */
export interface ExplainerSummaryMetric {
  key: string;
  score: number;
}

// Deterministischer deutscher Zusammenfassungssatz: welche Metriken gut
// laufen (>= 70) und welche die meisten Punkte kosten (größter Verlust
// = Gewicht × (100 − Score)).
export function buildScoreSummary(
  pillarKey: PillarKey,
  metrics: readonly ExplainerSummaryMetric[],
): string {
  const meta = EXPLAINER_META[pillarKey];
  const rows = metrics
    .filter((m) => meta[m.key])
    .map((m) => ({
      name: meta[m.key].name,
      score: Math.round(m.score),
      loss: (meta[m.key].weightPct / 100) * (100 - m.score),
    }));
  if (!rows.length) return `Noch keine ${PILLAR_NOUN[pillarKey]}-Daten für heute.`;

  const good = rows.filter((r) => r.score >= 70).map((r) => r.name);
  const worst = [...rows].sort((a, b) => b.loss - a.loss)[0];

  const goodPart =
    good.length >= 2
      ? `${good.slice(0, 2).join(" und ")} laufen gut.`
      : good.length === 1
        ? `${good[0]} läuft gut.`
        : "Heute ist noch keine Metrik im grünen Bereich.";

  if (worst.score >= 70) {
    return `${goodPart} Kein großer Bremser — Kurs halten.`;
  }
  return `${goodPart} ${worst.name} kostet dich heute die meisten Punkte.`;
}
