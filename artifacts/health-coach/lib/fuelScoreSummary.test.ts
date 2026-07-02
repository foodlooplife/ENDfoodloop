import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { computeScore, type DayMetrics } from "./scoreEngine";
import { buildFuelScoreSummary, type FuelSummaryMetric } from "./fuelScoreSummary";

// Die Anzeige speist sich direkt aus den MetricBreakdowns der Engine —
// die Tests bauen ihre Szenarien deshalb aus echten Engine-Metriken
// (Label + Gewicht aus computeScore) und setzen nur den Score.
const engineDay: DayMetrics = {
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

const engineFuelMetrics = computeScore(engineDay, []).pillars.fuel.metrics;

function engineMetric(key: string, score: number): FuelSummaryMetric {
  const m = engineFuelMetrics.find((e) => e.key === key);
  assert.ok(m, `Fuel-Metrik "${key}" existiert nicht in der Engine`);
  return { key: m.key, label: m.label, weight: m.weight, score };
}

function allMetricsAt(score: number): FuelSummaryMetric[] {
  return engineFuelMetrics.map((m) => ({
    key: m.key,
    label: m.label,
    weight: m.weight,
    score,
  }));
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
      engineMetric("protein", 60),
      engineMetric("hydration", 40),
      engineMetric("fiber", 90),
      engineMetric("meal_timing", 95),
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
      engineMetric("fiber", 50),
      engineMetric("protein", 50),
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
      engineMetric("protein", 80),
      engineMetric("hydration", 30),
    ];
    const s = buildFuelScoreSummary(metrics);
    assert.ok(s.startsWith("Protein läuft gut."));
    assert.ok(s.includes("Hydration kostet dich heute die meisten Punkte."));
  });

  it("gibt bei leerer Metrikliste den Platzhaltersatz zurück", () => {
    assert.equal(buildFuelScoreSummary([]), "Noch keine Fuel-Daten für heute.");
  });

  it("rundet Scores für die 70er-Schwelle (69.6 zählt als 70)", () => {
    const s = buildFuelScoreSummary([engineMetric("protein", 69.6)]);
    assert.ok(s.startsWith("Protein läuft gut."));
    assert.match(s, /Kein großer Bremser/);
  });

  it("nutzt die deutschen Namens-Overrides statt der Engine-Labels", () => {
    // Engine-Label "Meal Timing" → Anzeige "Mahlzeit-Timing";
    // "Mikro & Supplements" → "Supplemente"; "Kalorien-Konstanz" → "Kalorienbalance".
    const s = buildFuelScoreSummary([
      engineMetric("meal_timing", 90),
      engineMetric("micro_supplement", 80),
      engineMetric("calorie_consistency", 30),
    ]);
    assert.ok(s.includes("Mahlzeit-Timing und Supplemente laufen gut."));
    assert.ok(s.includes("Kalorienbalance kostet dich heute die meisten Punkte."));
    assert.ok(!s.includes("Meal Timing"), `Engine-Label sichtbar: ${s}`);
  });

  it("die Engine-Gewichte summieren sich auf 100 % (Anzeige-Annahme)", () => {
    const total = engineFuelMetrics.reduce((s, m) => s + m.weight, 0);
    assert.ok(
      Math.abs(total - 1) < 1e-9,
      `Fuel-Engine-Gewichte summieren sich auf ${total}, erwartet 1.0`,
    );
  });
});
