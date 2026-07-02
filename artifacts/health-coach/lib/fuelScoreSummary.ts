// ── Fuel-Score-Erklärer: dünner Wrapper um die säulen-generische Logik ──
// Die eigentliche Logik lebt in lib/scoreExplainerSummary.ts (pure Datei
// ohne React-Native-Import, für `node --import tsx --test`). Gewichte und
// Namen kommen direkt aus den MetricBreakdowns der Engine; hier bleibt nur
// die bestehende Fuel-API erhalten.
import {
  buildScoreSummary,
  type ExplainerSummaryMetric,
} from "./scoreExplainerSummary";

/** Minimaler Metrik-Ausschnitt, den der Zusammenfassungssatz braucht. */
export type FuelSummaryMetric = ExplainerSummaryMetric;

// Deterministischer deutscher Zusammenfassungssatz: welche Metriken gut
// laufen (>= 70) und welche die meisten Punkte kosten (größter Verlust
// = Engine-Gewicht × (100 − Score)).
export function buildFuelScoreSummary(metrics: readonly FuelSummaryMetric[]): string {
  return buildScoreSummary("fuel", metrics);
}
