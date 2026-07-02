import assert from "node:assert/strict";
import { test } from "node:test";

import type { ConnectStatItem, DayMetrics, PillarKey, ScoreResult } from "@/lib/types";
import {
  SHARE_PILLAR_LABEL,
  buildPillarSharePayload,
  buildScoreSharePayload,
  buildShareCardPayload,
  shareTagline,
  type ShareCardPillar,
} from "@/lib/shareStats";

const PILLARS: ShareCardPillar[] = ["recover", "move", "fuel", "mind", "score"];

// ---------------------------------------------------------------------------
// shareTagline — band boundaries
// ---------------------------------------------------------------------------

test("shareTagline: band boundaries at 50/70/85 are inclusive on the upper band", () => {
  for (const pillar of PILLARS) {
    const band0 = shareTagline(pillar, 0);
    const band1 = shareTagline(pillar, 50);
    const band2 = shareTagline(pillar, 70);
    const band3 = shareTagline(pillar, 85);

    // Just below each boundary stays in the lower band.
    assert.equal(shareTagline(pillar, 49), band0, `${pillar}: 49 must be band 0`);
    assert.equal(shareTagline(pillar, 69), band1, `${pillar}: 69 must be band 1`);
    assert.equal(shareTagline(pillar, 84), band2, `${pillar}: 84 must be band 2`);

    // Exactly on the boundary jumps to the upper band.
    assert.equal(shareTagline(pillar, 50), band1, `${pillar}: 50 must be band 1`);
    assert.equal(shareTagline(pillar, 70), band2, `${pillar}: 70 must be band 2`);
    assert.equal(shareTagline(pillar, 85), band3, `${pillar}: 85 must be band 3`);

    // Extremes stay within their bands.
    assert.equal(shareTagline(pillar, 100), band3, `${pillar}: 100 must be band 3`);
    assert.equal(shareTagline(pillar, 1), band0, `${pillar}: 1 must be band 0`);
  }
});

test("shareTagline: deterministic — same input always yields the same line", () => {
  for (const pillar of PILLARS) {
    for (const value of [0, 49, 50, 69, 70, 84, 85, 100]) {
      const first = shareTagline(pillar, value);
      for (let i = 0; i < 5; i++) {
        assert.equal(shareTagline(pillar, value), first);
      }
      assert.ok(first.length > 0, `${pillar}@${value}: tagline must be non-empty`);
    }
  }
});

test("shareTagline: exact German lines for the score variant", () => {
  assert.equal(shareTagline("score", 49), "Jeder Tag ist ein Neustart.");
  assert.equal(shareTagline("score", 50), "Nicht perfekt. Aber konsequent.");
  assert.equal(shareTagline("score", 70), "Bewusste Entscheidungen.");
  assert.equal(shareTagline("score", 85), "Kein Zufall. System.");
});

test("shareTagline: each pillar has 4 distinct band lines", () => {
  for (const pillar of PILLARS) {
    const lines = [0, 50, 70, 85].map((v) => shareTagline(pillar, v));
    assert.equal(new Set(lines).size, 4, `${pillar}: all 4 band lines must differ`);
  }
});

// ---------------------------------------------------------------------------
// buildShareCardPayload
// ---------------------------------------------------------------------------

function makeStats(n: number): ConnectStatItem[] {
  return Array.from({ length: n }, (_, i) => ({
    label: `Stat ${i}`,
    value: String(i * 10),
    icon: "activity",
  }));
}

test("buildShareCardPayload: all 5 pillar variants get the right label and tagline", () => {
  for (const pillar of PILLARS) {
    const payload = buildShareCardPayload(pillar, 72, makeStats(5));
    assert.equal(payload.pillar, pillar);
    assert.equal(payload.pillarLabel, SHARE_PILLAR_LABEL[pillar]);
    assert.equal(payload.heroValue, "72");
    assert.equal(payload.heroUnit, "/100");
    assert.equal(payload.tagline, shareTagline(pillar, 72));
  }
});

test("buildShareCardPayload: stats.slice(1,4) — hero stat dropped, max 3 kept", () => {
  const five = makeStats(5);
  const payload = buildShareCardPayload("fuel", 60, five);
  assert.equal(payload.stats.length, 3);
  assert.deepEqual(
    payload.stats.map((s) => s.label),
    ["Stat 1", "Stat 2", "Stat 3"],
  );
  // Original array is untouched.
  assert.equal(five.length, 5);
});

test("buildShareCardPayload: empty and short stats arrays are safe", () => {
  assert.deepEqual(buildShareCardPayload("mind", 55, []).stats, []);
  assert.deepEqual(buildShareCardPayload("mind", 55, makeStats(1)).stats, []);
  const two = buildShareCardPayload("mind", 55, makeStats(2)).stats;
  assert.equal(two.length, 1);
  assert.equal(two[0].label, "Stat 1");
});

test("buildShareCardPayload: hero score is rounded before banding", () => {
  // 84.6 rounds to 85 → band 3; 84.4 rounds to 84 → band 2.
  const up = buildShareCardPayload("score", 84.6, []);
  assert.equal(up.heroValue, "85");
  assert.equal(up.tagline, shareTagline("score", 85));

  const down = buildShareCardPayload("score", 84.4, []);
  assert.equal(down.heroValue, "84");
  assert.equal(down.tagline, shareTagline("score", 84));

  // 49.5 rounds to 50 → crosses the first boundary.
  const boundary = buildShareCardPayload("recover", 49.5, []);
  assert.equal(boundary.heroValue, "50");
  assert.equal(boundary.tagline, shareTagline("recover", 50));
});

test("buildShareCardPayload: deterministic — identical inputs give identical payloads", () => {
  const stats = makeStats(5);
  const a = buildShareCardPayload("move", 77.7, stats);
  const b = buildShareCardPayload("move", 77.7, stats);
  assert.deepEqual(a, b);
});

// ---------------------------------------------------------------------------
// buildScoreSharePayload / buildPillarSharePayload — fixtures
// ---------------------------------------------------------------------------

function makeDayMetrics(overrides: Partial<DayMetrics> = {}): DayMetrics {
  return {
    date: "2026-07-02",
    hrv: 62.4,
    restingHR: 55.6,
    sleepDuration: 452, // 7h 32m
    sleepEfficiency: 91.4,
    sleepConsistency: 80,
    subjectiveRecovery: 4,
    steps: 1234,
    activeMinutes: 47,
    trainingLoad: 88.6,
    mobilityMinutes: 10,
    soreness: 2,
    goalAdherence: 76.4,
    protein: 132.6,
    proteinTarget: 140,
    fiber: 28.4,
    hydration: 2.4,
    calories: 2187.5,
    calorieTarget: 2300,
    mealTimingScore: 70,
    supplementAdherence: 1,
    stress: 2.25,
    mood: 4.16,
    focus: 3.75,
    breathworkDone: true,
    ...overrides,
  };
}

function makeScoreResult(
  pillarScores: Partial<Record<PillarKey, number>> = {},
  total = 78.4,
): ScoreResult {
  const scores: Record<PillarKey, number> = {
    recover: 81.5,
    move: 66.4,
    fuel: 72.5,
    mind: 58.6,
    ...pillarScores,
  };
  const pillar = (key: PillarKey) => ({ key, score: scores[key], metrics: [] });
  return {
    date: "2026-07-02",
    total,
    category: "Strong",
    confidence: 0.9,
    pillars: {
      recover: pillar("recover"),
      move: pillar("move"),
      fuel: pillar("fuel"),
      mind: pillar("mind"),
    },
    drivers: [],
  };
}

// ---------------------------------------------------------------------------
// buildScoreSharePayload
// ---------------------------------------------------------------------------

test("buildScoreSharePayload: type, stat order and rounded pillar values", () => {
  const score = makeScoreResult();
  const payload = buildScoreSharePayload(score, makeDayMetrics());

  assert.equal(payload.type, "biological_score");
  assert.deepEqual(
    payload.stats.map((s) => [s.label, s.value, s.icon]),
    [
      ["Biological Score", "78", "activity"],
      ["Recover", "82", "moon"], // 81.5 rounds up
      ["Move", "66", "zap"], // 66.4 rounds down
      ["Fuel", "73", "coffee"], // 72.5 rounds up
      ["Mind", "59", "wind"], // 58.6 rounds up
    ],
  );
});

test("buildScoreSharePayload: German caption and contextSuggestion", () => {
  const payload = buildScoreSharePayload(makeScoreResult(), makeDayMetrics());
  assert.equal(
    payload.caption,
    "Biological Score heute: 78 (Strong) — alle 4 Säulen im Überblick.",
  );
  assert.equal(
    payload.contextSuggestion,
    "Score 78 · Strong · Recover 82 · Move 66",
  );
});

test("buildScoreSharePayload: card comes from buildShareCardPayload with the same stats", () => {
  const score = makeScoreResult();
  const payload = buildScoreSharePayload(score, makeDayMetrics());
  assert.deepEqual(
    payload.card,
    buildShareCardPayload("score", score.total, payload.stats),
  );
  assert.equal(payload.card.pillarLabel, "BIOLOGICAL SCORE");
  assert.equal(payload.card.heroValue, "78");
  // Card stats drop the hero (Biological Score) entry, keeping the next three.
  assert.deepEqual(
    payload.card.stats.map((s) => s.label),
    ["Recover", "Move", "Fuel"],
  );
});

// ---------------------------------------------------------------------------
// buildPillarSharePayload — recover
// ---------------------------------------------------------------------------

test("buildPillarSharePayload recover: h/m sleep split, units and rounding", () => {
  const score = makeScoreResult();
  const payload = buildPillarSharePayload("recover", score, makeDayMetrics());

  assert.equal(payload.type, "recovery");
  assert.deepEqual(
    payload.stats.map((s) => [s.label, s.value]),
    [
      ["Recovery Score", "82"],
      ["HRV", "62 ms"], // 62.4 rounded
      ["Ruhepuls", "56 bpm"], // 55.6 rounded
      ["Schlaf", "7h 32m"], // 452 min → floor/modulo split
      ["Schlafeffizienz", "91 %"], // 91.4 rounded
    ],
  );
  assert.equal(
    payload.caption,
    "Recovery heute: 82/100 · HRV 62 ms · Schlaf 7h 32m",
  );
  assert.equal(
    payload.contextSuggestion,
    "Recovery 82 · HRV 62 ms · Schlafeffizienz 91 %",
  );
  assert.deepEqual(
    payload.card,
    buildShareCardPayload("recover", score.pillars.recover.score, payload.stats),
  );
});

test("buildPillarSharePayload recover: exact hour boundary shows 0m, not missing minutes", () => {
  const payload = buildPillarSharePayload(
    "recover",
    makeScoreResult(),
    makeDayMetrics({ sleepDuration: 480 }),
  );
  assert.equal(payload.stats[3].value, "8h 0m");
});

// ---------------------------------------------------------------------------
// buildPillarSharePayload — move
// ---------------------------------------------------------------------------

test("buildPillarSharePayload move: de-DE step formatting and units", () => {
  const score = makeScoreResult();
  const payload = buildPillarSharePayload("move", score, makeDayMetrics());

  assert.equal(payload.type, "workout");
  assert.deepEqual(
    payload.stats.map((s) => [s.label, s.value]),
    [
      ["Move Score", "66"],
      ["Schritte", "1.234"], // de-DE thousands separator
      ["Aktive Minuten", "47 min"],
      ["Trainingsbelastung", "89"], // 88.6 rounded
      ["Zieladherenz", "76 %"], // 76.4 rounded
    ],
  );
  assert.equal(
    payload.caption,
    "Move heute: 66/100 · 1.234 Schritte · 47 aktive Minuten",
  );
  assert.equal(
    payload.contextSuggestion,
    "Move Score 66 · 1.234 Schritte · 47 min aktiv",
  );
  assert.deepEqual(
    payload.card,
    buildShareCardPayload("move", score.pillars.move.score, payload.stats),
  );
});

test("buildPillarSharePayload move: five-digit steps get the de-DE separator too", () => {
  const payload = buildPillarSharePayload(
    "move",
    makeScoreResult(),
    makeDayMetrics({ steps: 12048 }),
  );
  assert.equal(payload.stats[1].value, "12.048");
});

// ---------------------------------------------------------------------------
// buildPillarSharePayload — fuel
// ---------------------------------------------------------------------------

test("buildPillarSharePayload fuel: rounded macros and toFixed hydration", () => {
  const score = makeScoreResult();
  const payload = buildPillarSharePayload("fuel", score, makeDayMetrics());

  assert.equal(payload.type, "meal");
  assert.deepEqual(
    payload.stats.map((s) => [s.label, s.value]),
    [
      ["Fuel Score", "73"],
      ["Kalorien", "2188 kcal"], // 2187.5 rounded
      ["Protein", "133 g"], // 132.6 rounded
      ["Ballaststoffe", "28 g"], // 28.4 rounded
      ["Hydration", "2.4 L"], // toFixed(1)
    ],
  );
  assert.equal(
    payload.caption,
    "Fuel heute: 73/100 · 133 g Protein · 2188 kcal",
  );
  assert.equal(
    payload.contextSuggestion,
    "Fuel Score 73 · 2188 kcal · Protein 133 g",
  );
  assert.deepEqual(
    payload.card,
    buildShareCardPayload("fuel", score.pillars.fuel.score, payload.stats),
  );
});

test("buildPillarSharePayload fuel: whole-litre hydration keeps one decimal", () => {
  const payload = buildPillarSharePayload(
    "fuel",
    makeScoreResult(),
    makeDayMetrics({ hydration: 3 }),
  );
  assert.equal(payload.stats[4].value, "3.0 L");
});

// ---------------------------------------------------------------------------
// buildPillarSharePayload — mind
// ---------------------------------------------------------------------------

test("buildPillarSharePayload mind: toFixed(1) values and breathwork done", () => {
  const score = makeScoreResult();
  const payload = buildPillarSharePayload("mind", score, makeDayMetrics());

  assert.equal(payload.type, "mind");
  assert.deepEqual(
    payload.stats.map((s) => [s.label, s.value]),
    [
      ["Mind Score", "59"],
      ["Stimmung", "4.2/5"], // 4.16 → toFixed(1)
      ["Fokus", "3.8/5"], // 3.75 → toFixed(1)
      ["Stress", "2.3/5"], // 2.25 → toFixed(1)
      ["Atemübung", "Erledigt ✓"],
    ],
  );
  assert.equal(
    payload.caption,
    "Mind heute: 59/100 · Stimmung 4.2/5 · Fokus 3.8/5",
  );
  assert.equal(
    payload.contextSuggestion,
    "Mind Score 59 · Stimmung 4.2/5 · Fokus 3.8/5",
  );
  assert.deepEqual(
    payload.card,
    buildShareCardPayload("mind", score.pillars.mind.score, payload.stats),
  );
});

test("buildPillarSharePayload mind: breathwork pending shows Ausstehend", () => {
  const payload = buildPillarSharePayload(
    "mind",
    makeScoreResult(),
    makeDayMetrics({ breathworkDone: false }),
  );
  assert.equal(payload.stats[4].value, "Ausstehend");
});

// ---------------------------------------------------------------------------
// buildPillarSharePayload — cross-pillar invariants
// ---------------------------------------------------------------------------

test("buildPillarSharePayload: every pillar's card drops its hero stat and keeps 3", () => {
  const score = makeScoreResult();
  const today = makeDayMetrics();
  const keys: PillarKey[] = ["recover", "move", "fuel", "mind"];
  for (const pk of keys) {
    const payload = buildPillarSharePayload(pk, score, today);
    assert.equal(payload.stats.length, 5, `${pk}: 5 raw stats`);
    assert.equal(payload.card.pillar, pk);
    assert.equal(payload.card.pillarLabel, SHARE_PILLAR_LABEL[pk]);
    assert.equal(payload.card.heroValue, String(Math.round(score.pillars[pk].score)));
    assert.deepEqual(
      payload.card.stats,
      payload.stats.slice(1, 4),
      `${pk}: card stats must be stats[1..3]`,
    );
  }
});

test("buildPillarSharePayload: deterministic for identical inputs", () => {
  const score = makeScoreResult();
  const today = makeDayMetrics();
  const keys: PillarKey[] = ["recover", "move", "fuel", "mind"];
  for (const pk of keys) {
    assert.deepEqual(
      buildPillarSharePayload(pk, score, today),
      buildPillarSharePayload(pk, score, today),
    );
  }
});
