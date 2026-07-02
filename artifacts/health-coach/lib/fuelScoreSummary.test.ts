import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { computeScore, type DayMetrics } from "./scoreEngine";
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

// ── Regression: Anzeige-Gewichte dürfen nie still von der Engine abweichen ──
// FUEL_EXPLAINER_META ist reine Anzeige; die Wahrheit sind die weights in
// @workspace/score-engine (buildFuel). Dieser Test rechnet die Engine einmal
// durch und vergleicht Key-Menge und Gewichte 1:1 mit der Anzeige.
describe("FUEL_EXPLAINER_META spiegelt die Engine-Gewichte", () => {
  const day: DayMetrics = {
    date: "2026-07-01",
    hrv: 60,
    restingHR: 55,
    sleepDuration: 450,
    sleepEfficiency: 90,
    sleepConsistency: 80,
    subjectiveRecovery: 4,
    steps: 8000,
    activeMinutes: 40,
    trainingLoad: 60,
    mobilityMinutes: 10,
    soreness: 2,
    goalAdherence: 80,
    protein: 120,
    proteinTarget: 130,
    fiber: 30,
    hydration: 2.5,
    calories: 2200,
    calorieTarget: 2300,
    mealTimingScore: 80,
    supplementAdherence: 1,
    stress: 2,
    mood: 4,
    focus: 4,
    breathworkDone: true,
  };

  const engineFuelMetrics = computeScore(day, []).pillars.fuel.metrics;

  it("Engine und META haben exakt dieselben Fuel-Metrik-Keys", () => {
    const engineKeys = engineFuelMetrics.map((m) => m.key).sort();
    const metaKeys = Object.keys(FUEL_EXPLAINER_META).sort();
    assert.deepEqual(
      metaKeys,
      engineKeys,
      "FUEL_EXPLAINER_META muss genau die Fuel-Metriken der Score-Engine enthalten (keine fehlenden/überzähligen Keys)",
    );
  });

  it("jedes Anzeige-Gewicht entspricht exakt dem Engine-Gewicht", () => {
    for (const m of engineFuelMetrics) {
      const meta = FUEL_EXPLAINER_META[m.key];
      assert.ok(meta, `Fuel-Metrik "${m.key}" fehlt in FUEL_EXPLAINER_META`);
      assert.equal(
        meta.weightPct,
        Math.round(m.weight * 100),
        `Anzeige-Gewicht für "${m.key}" (${meta.weightPct}%) weicht vom Engine-Gewicht (${Math.round(m.weight * 100)}%) ab — FUEL_EXPLAINER_META in scoreExplainerSummary.ts nachziehen`,
      );
    }
  });

  it("die Engine-Gewichte summieren sich auf 100 % (Anzeige-Annahme)", () => {
    const total = engineFuelMetrics.reduce((s, m) => s + m.weight, 0);
    assert.ok(
      Math.abs(total - 1) < 1e-9,
      `Fuel-Engine-Gewichte summieren sich auf ${total}, erwartet 1.0`,
    );
  });
});
