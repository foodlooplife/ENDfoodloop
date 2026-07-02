// ── Score-Erklärer: warum der Fuel-Score seinen Wert hat ──
// Pure Helper-Datei ohne React-Native-Import, damit `node --import tsx --test`
// sie ausführen kann. Display-Mapping: Metrik-Key → deutscher Name +
// Gewichtungs-Anteil (%). Die Gewichte sind reine Anzeige (spiegeln die
// Engine, berechnen nichts).
export const FUEL_EXPLAINER_META: Record<string, { name: string; weightPct: number }> = {
  protein: { name: "Protein", weightPct: 20 },
  fiber: { name: "Ballaststoffe", weightPct: 15 },
  hydration: { name: "Hydration", weightPct: 15 },
  calorie_consistency: { name: "Kalorienbalance", weightPct: 15 },
  meal_timing: { name: "Mahlzeit-Timing", weightPct: 15 },
  micro_supplement: { name: "Supplemente", weightPct: 20 },
};

/** Minimaler Metrik-Ausschnitt, den der Zusammenfassungssatz braucht. */
export interface FuelSummaryMetric {
  key: string;
  score: number;
}

// Deterministischer deutscher Zusammenfassungssatz: welche Metriken gut
// laufen (>= 70) und welche die meisten Punkte kosten (größter Verlust
// = Gewicht × (100 − Score)).
export function buildFuelScoreSummary(metrics: readonly FuelSummaryMetric[]): string {
  const rows = metrics
    .filter((m) => FUEL_EXPLAINER_META[m.key])
    .map((m) => ({
      name: FUEL_EXPLAINER_META[m.key].name,
      score: Math.round(m.score),
      loss: (FUEL_EXPLAINER_META[m.key].weightPct / 100) * (100 - m.score),
    }));
  if (!rows.length) return "Noch keine Fuel-Daten für heute.";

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
