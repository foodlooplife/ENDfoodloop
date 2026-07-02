// Der Score-Erklärer liest Gewichte und Namen direkt aus den
// MetricBreakdowns der Engine — Drift zwischen Anzeige und computeScore ist
// damit per Konstruktion ausgeschlossen. Diese Tests sichern die letzte
// verbliebene Handkopie ab: das deutsche Namens-Override-Mapping darf nur
// Metrik-Keys referenzieren, die die Engine wirklich liefert, und die
// Zusammenfassung muss echte Engine-Gewichte verwenden.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import { generateHistory } from "./demoData";
import { computeScore } from "./scoreEngine";
import {
  buildScoreSummary,
  EXPLAINER_NAME_OVERRIDES,
  explainerMetricName,
} from "./scoreExplainerSummary";
import type { PillarKey } from "./types";

const PILLARS: PillarKey[] = ["recover", "move", "fuel", "mind"];

// History contract: hist ends WITH today → today is the last entry, the
// baseline window is everything before it.
const hist = generateHistory();
const today = hist[hist.length - 1];
const score = computeScore(today, hist.slice(0, -1));

const allEngineKeys = new Set(
  PILLARS.flatMap((p) => score.pillars[p].metrics.map((m) => m.key)),
);

test("Namens-Overrides referenzieren nur existierende Engine-Metriken", () => {
  for (const key of Object.keys(EXPLAINER_NAME_OVERRIDES)) {
    assert.ok(
      allEngineKeys.has(key),
      `EXPLAINER_NAME_OVERRIDES["${key}"] zeigt auf eine Metrik, die computeScore nicht liefert`,
    );
  }
});

test("explainerMetricName: Override falls vorhanden, sonst Engine-Label", () => {
  const acwr = score.pillars.move.metrics.find((m) => m.key === "acwr");
  assert.ok(acwr, "Engine liefert keine acwr-Metrik mehr");
  assert.equal(explainerMetricName(acwr), "Belastungs-Balance");

  const hrv = score.pillars.recover.metrics.find((m) => m.key === "hrv");
  assert.ok(hrv, "Engine liefert keine hrv-Metrik mehr");
  assert.equal(explainerMetricName(hrv), hrv.label);
});

for (const pillar of PILLARS) {
  test(`Engine-Gewichte (${pillar}) summieren sich auf 100 % (Anzeige-Annahme)`, () => {
    const sum = score.pillars[pillar].metrics.reduce((acc, m) => acc + m.weight, 0);
    assert.ok(
      Math.abs(sum - 1) < 1e-9,
      `Engine-Gewichte für "${pillar}" summieren sich auf ${sum}, erwartet 1.0`,
    );
  });

  test(`buildScoreSummary (${pillar}) nutzt Engine-Gewichte für den größten Verlust`, () => {
    // Alle Metriken auf denselben schlechten Score setzen → der Bremser muss
    // die am höchsten gewichtete Metrik der Engine sein.
    const metrics = score.pillars[pillar].metrics.map((m) => ({
      key: m.key,
      label: m.label,
      weight: m.weight,
      score: 40,
    }));
    const heaviest = [...score.pillars[pillar].metrics].sort(
      (a, b) => b.weight - a.weight,
    )[0];
    const s = buildScoreSummary(pillar, metrics);
    assert.ok(
      s.includes(`${explainerMetricName(heaviest)} kostet dich heute die meisten Punkte.`),
      `Erwartet "${explainerMetricName(heaviest)}" als Bremser für ${pillar}, bekam: ${s}`,
    );
  });
}
