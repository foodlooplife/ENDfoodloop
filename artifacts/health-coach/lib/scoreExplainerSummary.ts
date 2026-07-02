// ── Score-Erklärer: warum ein Säulen-Score seinen Wert hat ──
// Pure Helper-Datei ohne React-Native-Import, damit `node --import tsx --test`
// sie ausführen kann. Gewichte und Basis-Namen kommen direkt aus den
// MetricBreakdowns der Engine (lib/score-engine/src/scoreEngine.ts) — die
// Anzeige kann per Konstruktion nicht von der Engine abweichen. Hier lebt
// nur noch ein kleines Namens-Override-Mapping für die Fälle, in denen der
// deutsche Anzeigename bewusst vom Engine-Label abweicht.
import type { PillarKey } from "./types";

// Metrik-Key → bewusst abweichender deutscher Anzeigename. Alle anderen
// Metriken nutzen das Engine-Label unverändert.
export const EXPLAINER_NAME_OVERRIDES: Record<string, string> = {
  acwr: "Belastungs-Balance",
  calorie_consistency: "Kalorienbalance",
  meal_timing: "Mahlzeit-Timing",
  micro_supplement: "Supplemente",
  mind_adherence: "Atem-Routine",
};

const PILLAR_NOUN: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

/**
 * Minimaler Metrik-Ausschnitt, den der Erklärer braucht — strukturell
 * kompatibel zu MetricBreakdown aus der Score-Engine.
 */
export interface ExplainerSummaryMetric {
  key: string;
  label: string;
  /** Engine-Gewicht innerhalb der Säule (0–1). */
  weight: number;
  score: number;
}

/** Deutscher Anzeigename: Override falls vorhanden, sonst Engine-Label. */
export function explainerMetricName(
  m: Pick<ExplainerSummaryMetric, "key" | "label">,
): string {
  return EXPLAINER_NAME_OVERRIDES[m.key] ?? m.label;
}

// Deterministischer deutscher Zusammenfassungssatz: welche Metriken gut
// laufen (>= 70) und welche die meisten Punkte kosten (größter Verlust
// = Engine-Gewicht × (100 − Score)).
export function buildScoreSummary(
  pillarKey: PillarKey,
  metrics: readonly ExplainerSummaryMetric[],
): string {
  const rows = metrics.map((m) => ({
    name: explainerMetricName(m),
    score: Math.round(m.score),
    loss: m.weight * (100 - m.score),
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
