// ── Fuel-Score-Erklärer: dünner Wrapper um die säulen-generische Logik ──
// Die eigentliche Logik lebt in lib/scoreExplainerSummary.ts (pure Datei
// ohne React-Native-Import, für `node --import tsx --test`). Dieser Wrapper
// erhält die bestehende Fuel-API + Tests unverändert.
import {
  buildScoreSummary,
  EXPLAINER_META,
  type ExplainerSummaryMetric,
} from "./scoreExplainerSummary";

export const FUEL_EXPLAINER_META: Record<string, { name: string; weightPct: number }> =
  EXPLAINER_META.fuel;

/** Minimaler Metrik-Ausschnitt, den der Zusammenfassungssatz braucht. */
export type FuelSummaryMetric = ExplainerSummaryMetric;

// Deterministischer deutscher Zusammenfassungssatz: welche Metriken gut
// laufen (>= 70) und welche die meisten Punkte kosten (größter Verlust
// = Gewicht × (100 − Score)).
export function buildFuelScoreSummary(metrics: readonly FuelSummaryMetric[]): string {
  return buildScoreSummary("fuel", metrics);
}
