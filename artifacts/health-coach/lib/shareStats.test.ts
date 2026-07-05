import assert from "node:assert/strict";
import { test } from "node:test";

import type { ConnectStatItem, DayMetrics, PillarKey, ScoreResult } from "@/lib/types";
import {
  SHARE_PILLAR_LABEL,
  buildChallengeShareCardPayload,
  buildPillarSharePayload,
  buildRunShareCardPayload,
  buildScoreSharePayload,
  buildShareCardPayload,
  buildStreakShareCardPayload,
  shareCardText,
  shareTagline,
  shareTaglineOptions,
  type ShareCardPayload,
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
  const pillar = (key: PillarKey) => ({
    key,
    score: scores[key],
    metrics: [],
    confidence: 0.9,
    dataIncomplete: false,
    weight: 0.25,
  });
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
    topDriver: null,
    topBlocker: null,
    bestNextAction: "Heute stabil halten, keine Anpassung nötig.",
    safety: {
      biologicalScoreCapped: false,
      cappedAt: null,
      recoverMovePenaltyApplied: 0,
      moveIntenseBlocked: false,
      moveCapZone: null,
      recoverPriorityBoost: false,
      notes: [],
    },
    crossPillarSignals: [],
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

// ---------------------------------------------------------------------------
// buildChallengeShareCardPayload
// ---------------------------------------------------------------------------

test("buildChallengeShareCardPayload: progress is rounded and clamped to 0–100", () => {
  const base = {
    title: "21 Tage Protein-Fokus",
    pillar: "fuel" as PillarKey,
    daysLogged: 13,
    targetDays: 21,
    remainingDays: 8,
  };

  assert.equal(buildChallengeShareCardPayload({ ...base, progress: 61.9 }).heroValue, "62");
  assert.equal(buildChallengeShareCardPayload({ ...base, progress: 61.4 }).heroValue, "61");
  assert.equal(buildChallengeShareCardPayload({ ...base, progress: -12 }).heroValue, "0");
  assert.equal(buildChallengeShareCardPayload({ ...base, progress: 140 }).heroValue, "100");
  assert.equal(buildChallengeShareCardPayload({ ...base, progress: 0 }).heroValue, "0");
  assert.equal(buildChallengeShareCardPayload({ ...base, progress: 100 }).heroValue, "100");
  // 99.6 rounds to 100 but must not exceed the clamp.
  assert.equal(buildChallengeShareCardPayload({ ...base, progress: 99.6 }).heroValue, "100");
});

test("buildChallengeShareCardPayload: title as tagline, % unit, X/Y-Tage and pillar stats", () => {
  const card = buildChallengeShareCardPayload({
    title: "21 Tage Protein-Fokus",
    pillar: "fuel",
    progress: 61.9,
    daysLogged: 13,
    targetDays: 21,
    remainingDays: 8,
  });

  assert.equal(card.pillar, "fuel");
  assert.equal(card.pillarLabel, "CHALLENGE");
  assert.equal(card.heroUnit, "%");
  assert.equal(card.tagline, "21 Tage Protein-Fokus");
  assert.equal(card.stats.length, 3);
  assert.deepEqual(card.stats[0], {
    label: "Tage geschafft",
    value: "13/21",
    icon: "check-circle",
  });
  assert.deepEqual(card.stats[2], { label: "Säule", value: "Fuel", icon: "coffee" });
});

test("buildChallengeShareCardPayload: remaining days singular/plural (Tag/Tage)", () => {
  const base = {
    title: "7 Tage Mobility",
    pillar: "move" as PillarKey,
    progress: 85,
    daysLogged: 6,
    targetDays: 7,
  };

  const one = buildChallengeShareCardPayload({ ...base, remainingDays: 1 });
  assert.deepEqual(one.stats[1], { label: "Verbleibend", value: "1 Tag", icon: "clock" });

  const many = buildChallengeShareCardPayload({ ...base, remainingDays: 2 });
  assert.equal(many.stats[1].value, "2 Tage");

  const zero = buildChallengeShareCardPayload({ ...base, remainingDays: 0 });
  assert.equal(zero.stats[1].value, "0 Tage");
});

test("buildChallengeShareCardPayload: pillar stat label/icon per pillar", () => {
  const base = {
    title: "Challenge",
    progress: 50,
    daysLogged: 5,
    targetDays: 10,
    remainingDays: 5,
  };
  const expected: Record<PillarKey, [string, string]> = {
    recover: ["Recover", "moon"],
    move: ["Move", "zap"],
    fuel: ["Fuel", "coffee"],
    mind: ["Mind", "wind"],
  };
  for (const pk of Object.keys(expected) as PillarKey[]) {
    const card = buildChallengeShareCardPayload({ ...base, pillar: pk });
    assert.equal(card.stats[2].value, expected[pk][0], `${pk}: pillar label`);
    assert.equal(card.stats[2].icon, expected[pk][1], `${pk}: pillar icon`);
  }
});

// ---------------------------------------------------------------------------
// buildRunShareCardPayload
// ---------------------------------------------------------------------------

function makeRunStats(): ConnectStatItem[] {
  return [
    { label: "Distanz", value: "5,00 km", icon: "map" },
    { label: "Dauer", value: "28 min", icon: "clock" },
    { label: "Pace", value: "5:36 /km", icon: "trending-up" },
    { label: "Puls", value: "152 bpm", icon: "heart" },
  ];
}

test("buildRunShareCardPayload: km hero uses German decimal comma with two decimals", () => {
  assert.equal(buildRunShareCardPayload(5, 70, makeRunStats()).heroValue, "5,00");
  assert.equal(buildRunShareCardPayload(10.256, 70, makeRunStats()).heroValue, "10,26");
  assert.equal(buildRunShareCardPayload(0.5, 70, makeRunStats()).heroValue, "0,50");
  assert.equal(buildRunShareCardPayload(0, 70, makeRunStats()).heroValue, "0,00");
  assert.equal(buildRunShareCardPayload(21.0975, 70, makeRunStats()).heroValue, "21,10");
});

test("buildRunShareCardPayload: LAUF label, km unit, move tagline, max three stats", () => {
  const stats = makeRunStats();
  const card = buildRunShareCardPayload(5, 88, stats);

  assert.equal(card.pillar, "move");
  assert.equal(card.pillarLabel, "LAUF");
  assert.equal(card.heroUnit, "km");
  assert.equal(card.tagline, shareTagline("move", 88));
  assert.equal(card.stats.length, 3);
  assert.deepEqual(
    card.stats.map((s) => s.label),
    ["Distanz", "Dauer", "Pace"],
  );
  // Original stats array untouched; fewer stats are safe.
  assert.equal(stats.length, 4);
  assert.equal(buildRunShareCardPayload(5, 88, stats.slice(0, 2)).stats.length, 2);
  assert.deepEqual(buildRunShareCardPayload(5, 88, []).stats, []);
});

test("buildRunShareCardPayload: move score is rounded before the tagline band", () => {
  // 84.6 rounds to 85 → top band; 84.4 rounds to 84 → band below.
  const top = buildRunShareCardPayload(3, 84.6, makeRunStats());
  const below = buildRunShareCardPayload(3, 84.4, makeRunStats());
  assert.equal(top.tagline, shareTagline("move", 85));
  assert.equal(below.tagline, shareTagline("move", 84));
  assert.notEqual(top.tagline, below.tagline);
});

// ---------------------------------------------------------------------------
// buildStreakShareCardPayload
// ---------------------------------------------------------------------------

test("buildStreakShareCardPayload: hero unit is Tag for 1 and Tage otherwise", () => {
  const score = makeScoreResult();

  const one = buildStreakShareCardPayload(1, score);
  assert.equal(one.heroValue, "1");
  assert.equal(one.heroUnit, "Tag");

  const many = buildStreakShareCardPayload(14, score);
  assert.equal(many.heroValue, "14");
  assert.equal(many.heroUnit, "Tage");

  assert.equal(buildStreakShareCardPayload(0, score).heroUnit, "Tage");
});

test("buildStreakShareCardPayload: strongest pillar wins the second stat", () => {
  const score = makeScoreResult({ recover: 55, move: 62, fuel: 91, mind: 48 }, 68);
  const card = buildStreakShareCardPayload(7, score);

  assert.equal(card.pillar, "score");
  assert.equal(card.pillarLabel, "TAGE-SERIE");
  assert.equal(card.tagline, shareTagline("score", 68));
  assert.deepEqual(card.stats[0], { label: "Biological Score", value: "68", icon: "activity" });
  assert.deepEqual(card.stats[1], {
    label: "Stärkste Säule · Fuel",
    value: "91",
    icon: "coffee",
  });
  assert.deepEqual(card.stats[2], { label: "Status", value: "Strong", icon: "trending-up" });
});

test("buildStreakShareCardPayload: tie on top pillar keeps the earlier pillar in key order", () => {
  // recover and mind tie at 80 — reduce keeps the first (recover), since only
  // a strictly greater score replaces the current best.
  const tied = makeScoreResult({ recover: 80, move: 70, fuel: 60, mind: 80 });
  const card = buildStreakShareCardPayload(3, tied);
  assert.equal(card.stats[1].label, "Stärkste Säule · Recover");
  assert.equal(card.stats[1].icon, "moon");

  // All equal → still the first key (recover).
  const flat = makeScoreResult({ recover: 66, move: 66, fuel: 66, mind: 66 });
  assert.equal(buildStreakShareCardPayload(3, flat).stats[1].label, "Stärkste Säule · Recover");

  // Later pillar strictly greater → it wins.
  const mindTop = makeScoreResult({ recover: 80, move: 70, fuel: 60, mind: 80.1 });
  assert.equal(buildStreakShareCardPayload(3, mindTop).stats[1].label, "Stärkste Säule · Mind");
});

test("buildStreakShareCardPayload: total and pillar values are rounded", () => {
  const score = makeScoreResult({ recover: 70.6, move: 60, fuel: 50, mind: 40 }, 72.4);
  const card = buildStreakShareCardPayload(5, score);
  assert.equal(card.stats[0].value, "72");
  assert.equal(card.stats[1].value, "71");
  assert.equal(card.tagline, shareTagline("score", 72));
});

// ---------------------------------------------------------------------------
// shareTaglineOptions
// ---------------------------------------------------------------------------

function makeCard(overrides: Partial<ShareCardPayload> = {}): ShareCardPayload {
  return {
    pillar: "move",
    pillarLabel: "BEWEGUNG",
    heroValue: "80",
    heroUnit: "/100",
    tagline: shareTagline("move", 80),
    stats: [],
    ...overrides,
  };
}

test("shareTaglineOptions: current tagline first, exactly 3, no duplicates", () => {
  const card = makeCard();
  const options = shareTaglineOptions(card);

  assert.equal(options.length, 3);
  assert.equal(options[0], card.tagline);
  assert.equal(new Set(options).size, options.length);
});

test("shareTaglineOptions: custom tagline (challenge title) is kept, never duplicated", () => {
  const card = makeCard({ tagline: "21 Tage Protein-Fokus" });
  const options = shareTaglineOptions(card);

  assert.equal(options.length, 3);
  assert.equal(options[0], "21 Tage Protein-Fokus");
  assert.equal(new Set(options).size, 3);
});

test("shareTaglineOptions: dedupe holds for every pillar and band", () => {
  for (const pillar of PILLARS) {
    for (const value of [0, 50, 70, 85]) {
      const options = shareTaglineOptions(
        makeCard({ pillar, tagline: shareTagline(pillar, value) }),
      );
      assert.equal(options.length, 3, `${pillar}@${value}: exactly 3 options`);
      assert.equal(
        new Set(options).size,
        3,
        `${pillar}@${value}: options must be unique`,
      );
      assert.equal(options[0], shareTagline(pillar, value));
    }
  }
});

test("shareTaglineOptions: unknown pillar falls back to the score pool", () => {
  const card = makeCard({
    pillar: "unknown" as ShareCardPillar,
    tagline: "Irgendwas",
  });
  const options = shareTaglineOptions(card);

  assert.equal(options.length, 3);
  assert.equal(options[0], "Irgendwas");
  assert.equal(options[1], shareTagline("score", 0));
});

test("shareTaglineOptions: deterministic — same card yields the same options", () => {
  const card = makeCard();
  assert.deepEqual(shareTaglineOptions(card), shareTaglineOptions(card));
});

// ---------------------------------------------------------------------------
// shareCardText
// ---------------------------------------------------------------------------

test("shareCardText: hero line, tagline, stats line and link in order", () => {
  const card = makeCard({
    heroValue: "5,00",
    heroUnit: "km",
    pillarLabel: "LAUF",
    tagline: "Dranbleiben schlägt Motivation.",
    stats: [
      { label: "Dauer", value: "28 min", icon: "clock" },
      { label: "Pace", value: "5:36 /km", icon: "trending-up" },
    ],
  });

  const lines = shareCardText(card).split("\n");
  assert.equal(lines[0], "LAUF 5,00km");
  assert.equal(lines[1], "Dranbleiben schlägt Motivation.");
  assert.equal(lines[2], "Dauer: 28 min · Pace: 5:36 /km");
  assert.equal(lines[3], "");
  assert.equal(lines[4], "Mein KI-Gesundheitscoach: https://foodloop.life");
});

test("shareCardText: missing unit and empty stats skip cleanly", () => {
  const card = makeCard({ heroUnit: undefined, stats: [] });
  const text = shareCardText(card);
  const lines = text.split("\n");

  assert.equal(lines[0], "BEWEGUNG 80");
  assert.ok(!text.includes("undefined"));
  // No stats line: tagline is directly followed by the blank line before the link.
  assert.equal(lines[2], "");
  assert.equal(lines[3], "Mein KI-Gesundheitscoach: https://foodloop.life");
});
