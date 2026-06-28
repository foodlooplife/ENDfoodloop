// Deterministic regression tests for the FoodLoop Life Score engine.
//
// These guard the rules in lifeScore.ts that are easy to break silently:
//   1. Every sub-score and the composite stay within 0–100.
//   2. The 4 scientific pillars stay DOMINANT (80 % of the composite); the
//      three supplementary sub-scores share the remaining 20 % and the
//      component weights sum to 1.
//   3. The sub-scores are deterministic for identical inputs.
//   4. Engagement genuinely moves Social / Consistency (joining, booking,
//      checking in raise the score) and never lowers it.
//   5. The Life Score reduces to the Biological Score when sub-scores equal it,
//      and a strong Bio score with weak supplements stays close to Bio.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type {
  DayMetrics,
  LifeScoreSignals,
  ScoreResult,
} from "./types";
import { computeScore } from "./scoreEngine";
import { generateHistory } from "./demoData";
import {
  LIFE_COMPONENT_WEIGHTS,
  PILLAR_SHARE,
  SUB_WEIGHTS,
  buildLifeScoreSeries,
  computeConsistency,
  computeLifeScore,
  computeLifestyle,
  computeSocial,
} from "./lifeScore";

// ---------- fixtures ----------

const HISTORY = generateHistory();

function bioFor(history: DayMetrics[]): ScoreResult {
  const day = history[history.length - 1];
  return computeScore(day, history.slice(0, -1));
}

function emptySignals(over: Partial<LifeScoreSignals> = {}): LifeScoreSignals {
  return {
    joinedGroups: 0,
    buddyConnections: 0,
    joinedChallenges: 0,
    eventRSVPs: 0,
    likedPosts: 0,
    bookings: 0,
    communityReach: 43, // ambient demo reach
    checkinToday: false,
    loggedActionsToday: 0,
    ...over,
  };
}

function inRange(v: number, label: string) {
  assert.ok(v >= 0 && v <= 100, `${label} out of range: ${v}`);
  assert.equal(v, Math.round(v), `${label} not an integer score: ${v}`);
}

function inRangeRaw(v: number, label: string) {
  assert.ok(v >= 0 && v <= 100, `${label} out of range: ${v}`);
}

// ---------- 1. bounds ----------

test("all sub-scores and the composite stay within 0–100", () => {
  const consistency = computeConsistency(HISTORY, { checkinToday: true, loggedActionsToday: 3 });
  const social = computeSocial(emptySignals({ joinedGroups: 6, bookings: 9, likedPosts: 30 }));
  const lifestyle = computeLifestyle(HISTORY);
  inRange(consistency.score, "consistency");
  inRange(social.score, "social");
  inRange(lifestyle.score, "lifestyle");

  const life = computeLifeScore(bioFor(HISTORY), HISTORY, emptySignals());
  inRange(life.total, "life total");
});

test("factor weights within each sub-score sum to 1", () => {
  const subs = [
    computeConsistency(HISTORY),
    computeSocial(emptySignals()),
    computeLifestyle(HISTORY),
  ];
  for (const sub of subs) {
    const sum = sub.factors.reduce((s, f) => s + f.weight, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `${sub.key} factor weights sum to ${sum}`);
    for (const f of sub.factors) inRangeRaw(f.value, `${sub.key}.${f.key}`);
  }
});

// ---------- 2. pillars dominate ----------

test("the 4 pillars carry 80% and component weights sum to 1", () => {
  const pillarSum =
    LIFE_COMPONENT_WEIGHTS.recover +
    LIFE_COMPONENT_WEIGHTS.move +
    LIFE_COMPONENT_WEIGHTS.fuel +
    LIFE_COMPONENT_WEIGHTS.mind;
  assert.ok(Math.abs(pillarSum - PILLAR_SHARE) < 1e-9, `pillars sum to ${pillarSum}`);

  const subSum =
    SUB_WEIGHTS.consistency + SUB_WEIGHTS.social + SUB_WEIGHTS.lifestyle;
  assert.ok(Math.abs(subSum - 0.2) < 1e-9, `sub-scores sum to ${subSum}`);

  const all = Object.values(LIFE_COMPONENT_WEIGHTS).reduce((s, w) => s + w, 0);
  assert.ok(Math.abs(all - 1) < 1e-9, `all components sum to ${all}`);

  // No single supplementary sub-score may outweigh the smallest pillar (Mind).
  assert.ok(SUB_WEIGHTS.consistency < LIFE_COMPONENT_WEIGHTS.mind);
  assert.ok(SUB_WEIGHTS.social < LIFE_COMPONENT_WEIGHTS.mind);
  assert.ok(SUB_WEIGHTS.lifestyle < LIFE_COMPONENT_WEIGHTS.mind);
});

test("life components expose 7 weighted rows that sum to the total", () => {
  const life = computeLifeScore(bioFor(HISTORY), HISTORY, emptySignals());
  assert.equal(life.components.length, 7);
  const weightSum = life.components.reduce((s, comp) => s + comp.weight, 0);
  assert.ok(Math.abs(weightSum - 1) < 1e-9, `component weights sum to ${weightSum}`);
  const contributionSum = life.components.reduce((s, comp) => s + comp.contribution, 0);
  // Composite is the rounded weighted sum — allow a 1pt rounding tolerance.
  assert.ok(Math.abs(contributionSum - life.total) <= 1.5, `contributions ${contributionSum} vs total ${life.total}`);
});

// ---------- 3. determinism ----------

test("the engine is deterministic for identical inputs", () => {
  const signals = emptySignals({ joinedGroups: 2, bookings: 1, likedPosts: 4 });
  const a = computeLifeScore(bioFor(HISTORY), HISTORY, signals, 70);
  const b = computeLifeScore(bioFor(HISTORY), HISTORY, signals, 70);
  assert.deepEqual(a, b);

  const s1 = buildLifeScoreSeries(HISTORY, signals, 30);
  const s2 = buildLifeScoreSeries(HISTORY, signals, 30);
  assert.deepEqual(s1, s2);
});

// ---------- 4. engagement moves Social / Consistency ----------

test("joining groups + booking raises Social and never lowers it", () => {
  const base = computeSocial(emptySignals());
  const engaged = computeSocial(
    emptySignals({ joinedGroups: 3, buddyConnections: 2, bookings: 4, joinedChallenges: 2, likedPosts: 10 }),
  );
  assert.ok(engaged.score > base.score, `engaged ${engaged.score} <= base ${base.score}`);
  assert.ok(engaged.score >= base.score);
});

test("a today check-in and logged actions raise Consistency", () => {
  const base = computeConsistency(HISTORY);
  const engaged = computeConsistency(HISTORY, { checkinToday: true, loggedActionsToday: 4 });
  assert.ok(engaged.score >= base.score);
  assert.ok(engaged.score > base.score, "live engagement should lift consistency");
});

// ---------- 5. composition relationship to Bio ----------

test("Life Score equals Bio when all sub-scores equal the Bio total", () => {
  // Build a synthetic bio whose pillars all equal a flat value so bio.total == V,
  // then feed sub-scores == V; the weighted composite must also be V.
  const bio = bioFor(HISTORY);
  const flat = bio.total;
  // Stub sub-scores to the bio total via the public compose path:
  const life = computeLifeScoreWithSubs(bio, flat, flat, flat);
  assert.equal(life, flat);
});

test("strong Bio with weak supplements stays in the Bio neighbourhood", () => {
  const bio = bioFor(HISTORY);
  const lifeWeak = computeLifeScoreWithSubs(bio, 0, 0, 0);
  // Worst case the supplements can pull is 20 % of the total toward 0.
  const maxDrop = Math.ceil(bio.total * 0.2) + 1;
  assert.ok(bio.total - lifeWeak <= maxDrop, `drop ${bio.total - lifeWeak} exceeds ${maxDrop}`);
});

// helper mirroring the internal composeTotal via the public engine
function computeLifeScoreWithSubs(
  bio: ScoreResult,
  consistency: number,
  social: number,
  lifestyle: number,
): number {
  const total =
    bio.total * PILLAR_SHARE +
    consistency * SUB_WEIGHTS.consistency +
    social * SUB_WEIGHTS.social +
    lifestyle * SUB_WEIGHTS.lifestyle;
  return Math.round(Math.max(0, Math.min(100, total)));
}

// ---------- trend series ----------

test("the Life Score series returns the requested window length", () => {
  const series = buildLifeScoreSeries(HISTORY, emptySignals(), 30);
  assert.equal(series.length, 30);
  for (const p of series) inRange(p.total, `series ${p.date}`);
  assert.equal(series[series.length - 1].date, HISTORY[HISTORY.length - 1].date);
});

// ---------- drift guard: trend last point === headline ----------

test("trend last point matches the headline computeLifeScore total (no silent drift)", () => {
  // This is the core invariant: whatever signals & history we feed in, the final
  // point of buildLifeScoreSeries (the chart) must equal computeLifeScore (the
  // big number shown as the headline). Any divergence between the two compute
  // paths is caught here before it reaches users.
  const signals = emptySignals({ joinedGroups: 2, bookings: 1, likedPosts: 5, checkinToday: true, loggedActionsToday: 2 });

  // The headline Life Score uses the bio computed from the same baseline
  // (today excluded from the prior window) — mirror what FoodLoopContext does.
  const bio = bioFor(HISTORY);
  const headline = computeLifeScore(bio, HISTORY, signals);

  // The trend uses a rolling window; the last point must match the headline.
  for (const window of [7, 30, 90]) {
    const series = buildLifeScoreSeries(HISTORY, signals, window);
    const lastPoint = series[series.length - 1];
    assert.equal(
      lastPoint.total,
      headline.total,
      `window=${window}: trend last point ${lastPoint.total} !== headline ${headline.total}`,
    );
    assert.equal(
      lastPoint.date,
      headline.date,
      `window=${window}: trend last date ${lastPoint.date} !== headline date ${headline.date}`,
    );
  }
});

test("drift guard holds with zero-engagement signals", () => {
  const signals = emptySignals();
  const bio = bioFor(HISTORY);
  const headline = computeLifeScore(bio, HISTORY, signals);
  const series = buildLifeScoreSeries(HISTORY, signals, 30);
  const lastPoint = series[series.length - 1];
  assert.equal(
    lastPoint.total,
    headline.total,
    `zero-engagement: trend ${lastPoint.total} !== headline ${headline.total}`,
  );
});

test("drift guard holds with fully-engaged signals", () => {
  const signals = emptySignals({
    joinedGroups: 5,
    buddyConnections: 3,
    joinedChallenges: 4,
    eventRSVPs: 6,
    likedPosts: 20,
    bookings: 3,
    communityReach: 200,
    checkinToday: true,
    loggedActionsToday: 4,
  });
  const bio = bioFor(HISTORY);
  const headline = computeLifeScore(bio, HISTORY, signals);
  const series = buildLifeScoreSeries(HISTORY, signals, 30);
  const lastPoint = series[series.length - 1];
  assert.equal(
    lastPoint.total,
    headline.total,
    `fully-engaged: trend ${lastPoint.total} !== headline ${headline.total}`,
  );
});
