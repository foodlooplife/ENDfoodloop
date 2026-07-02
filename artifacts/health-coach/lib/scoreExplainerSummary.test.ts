// Deterministic guard: the Score-Erklärer display weights (EXPLAINER_META)
// must exactly mirror the real engine weights that computeScore reports in
// its MetricBreakdowns. If someone changes a weight or metric key in
// lib/score-engine/src/scoreEngine.ts (buildRecover/buildMove/buildFuel/
// buildMind) without updating the display mapping, these tests fail instead
// of the app silently showing wrong percentages.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import { generateHistory } from "./demoData";
import { computeScore } from "./scoreEngine";
import { EXPLAINER_META } from "./scoreExplainerSummary";
import type { PillarKey } from "./types";

const PILLARS: PillarKey[] = ["recover", "move", "fuel", "mind"];

// History contract: hist ends WITH today → today is the last entry, the
// baseline window is everything before it.
const hist = generateHistory();
const today = hist[hist.length - 1];
const score = computeScore(today, hist.slice(0, -1));

for (const pillar of PILLARS) {
  test(`Erklärer-Meta (${pillar}): Metrik-Keys stimmen mit der Engine überein`, () => {
    const engineKeys = score.pillars[pillar].metrics.map((m) => m.key).sort();
    const metaKeys = Object.keys(EXPLAINER_META[pillar]).sort();
    assert.deepEqual(
      metaKeys,
      engineKeys,
      `EXPLAINER_META["${pillar}"] listet andere Metriken als computeScore liefert`,
    );
  });

  test(`Erklärer-Meta (${pillar}): weightPct == Engine-Gewicht × 100`, () => {
    for (const m of score.pillars[pillar].metrics) {
      const meta = EXPLAINER_META[pillar][m.key];
      assert.ok(meta, `Metrik "${m.key}" fehlt in EXPLAINER_META["${pillar}"]`);
      const enginePct = m.weight * 100;
      assert.ok(
        Math.abs(meta.weightPct - enginePct) < 1e-9,
        `Gewicht für "${pillar}.${m.key}" weicht ab: Anzeige ${meta.weightPct} % vs. Engine ${enginePct} %`,
      );
    }
  });

  test(`Erklärer-Meta (${pillar}): Anteile summieren sich auf 100 %`, () => {
    const sum = Object.values(EXPLAINER_META[pillar]).reduce(
      (acc, v) => acc + v.weightPct,
      0,
    );
    assert.ok(
      Math.abs(sum - 100) < 1e-9,
      `weightPct-Summe für "${pillar}" ist ${sum}, erwartet 100`,
    );
  });
}
