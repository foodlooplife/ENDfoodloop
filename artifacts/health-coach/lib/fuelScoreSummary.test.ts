import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  buildFuelScoreSummary,
  FUEL_EXPLAINER_META,
  type FuelSummaryMetric,
} from "./fuelScoreSummary";

function allMetricsAt(score: number): FuelSummaryMetric[] {
  return Object.keys(FUEL_EXPLAINER_META).map((key) => ({ key, score }));
}

describe("buildFuelScoreSummary", () => {
  it("meldet 'Kein großer Bremser', wenn alle Metriken >= 70 sind", () => {
    const s = buildFuelScoreSummary(allMetricsAt(85));
    assert.match(s, /Kein großer Bremser — Kurs halten\.$/);
    assert.match(s, /laufen gut\./);
    assert.ok(!s.includes("kostet dich heute die meisten Punkte"));
  });

  it("meldet exakt an der 70er-Grenze noch keinen Bremser", () => {
    const s = buildFuelScoreSummary(allMetricsAt(70));
    assert.match(s, /Kein großer Bremser — Kurs halten\.$/);
  });

  it("nennt im gemischten Fall den korrekten größten Verlust (Gewicht × (100 − Score))", () => {
    // protein (20%): Verlust 0.20 × (100 − 60) = 8
    // hydration (15%): Verlust 0.15 × (100 − 40) = 9 ← größter Verlust
    // fiber (15%): Verlust 0.15 × (100 − 90) = 1.5
    const metrics: FuelSummaryMetric[] = [
      { key: "protein", score: 60 },
      { key: "hydration", score: 40 },
      { key: "fiber", score: 90 },
      { key: "meal_timing", score: 95 },
    ];
    const s = buildFuelScoreSummary(metrics);
    assert.ok(
      s.includes("Hydration kostet dich heute die meisten Punkte."),
      `Erwartet Hydration als Bremser, bekam: ${s}`,
    );
    // Gute Metriken (>= 70) werden genannt, max. zwei.
    assert.ok(s.includes("Ballaststoffe und Mahlzeit-Timing laufen gut."));
  });

  it("bevorzugt bei gleichem Score die höher gewichtete Metrik als Bremser", () => {
    // Gleicher Score 50: protein (20%) verliert 10, fiber (15%) verliert 7.5.
    const metrics: FuelSummaryMetric[] = [
      { key: "fiber", score: 50 },
      { key: "protein", score: 50 },
    ];
    const s = buildFuelScoreSummary(metrics);
    assert.ok(s.includes("Protein kostet dich heute die meisten Punkte."));
  });

  it("meldet 'keine Metrik im grünen Bereich', wenn keine Metrik >= 70 ist", () => {
    const s = buildFuelScoreSummary(allMetricsAt(40));
    assert.ok(s.startsWith("Heute ist noch keine Metrik im grünen Bereich."));
    assert.match(s, /kostet dich heute die meisten Punkte\.$/);
  });

  it("nennt eine einzelne gute Metrik im Singular", () => {
    const metrics: FuelSummaryMetric[] = [
      { key: "protein", score: 80 },
      { key: "hydration", score: 30 },
    ];
    const s = buildFuelScoreSummary(metrics);
    assert.ok(s.startsWith("Protein läuft gut."));
    assert.ok(s.includes("Hydration kostet dich heute die meisten Punkte."));
  });

  it("gibt bei leerer Metrikliste den Platzhaltersatz zurück", () => {
    assert.equal(buildFuelScoreSummary([]), "Noch keine Fuel-Daten für heute.");
  });

  it("ignoriert unbekannte Metrik-Keys und liefert bei nur unbekannten den Platzhaltersatz", () => {
    const onlyUnknown: FuelSummaryMetric[] = [{ key: "unbekannt", score: 10 }];
    assert.equal(buildFuelScoreSummary(onlyUnknown), "Noch keine Fuel-Daten für heute.");

    const mixed: FuelSummaryMetric[] = [
      { key: "unbekannt", score: 0 },
      { key: "protein", score: 90 },
    ];
    const s = buildFuelScoreSummary(mixed);
    assert.match(s, /Kein großer Bremser — Kurs halten\.$/);
  });

  it("rundet Scores für die 70er-Schwelle (69.6 zählt als 70)", () => {
    const s = buildFuelScoreSummary([{ key: "protein", score: 69.6 }]);
    assert.ok(s.startsWith("Protein läuft gut."));
    assert.match(s, /Kein großer Bremser/);
  });
});
