// Structural regression tests for the score-series chart data.
//
// Guards:
//   1. buildScoreSeries — expected point count and chronological order.
//   2. buildLifeScoreSeries — matches history length, bounded 0-100.
//   3. buildSubScoreSeries — matches window length, all sub-scores bounded.
//   4. Lab chart regression — every metric chart produces geometry for the
//      28-day demo slice (same dataset used in score-detail / pillar screens).
//
// Run with: pnpm --filter @workspace/health-coach run test
// (The node test runner picks up all lib/**/*.test.ts patterns.)

import { test } from "node:test";
import assert from "node:assert/strict";

import { generateHistory } from "./demoData";
import { buildScoreSeries, computeScore } from "./scoreEngine";
import { buildLifeScoreSeries, buildSubScoreSeries } from "./lifeScore";
import type { LifeScoreSignals } from "./types";
import {
  buildLabTimeline,
  computeChartGeometry,
  computeLabStats,
} from "./labTimeline";

// ── fixtures ─────────────────────────────────────────────────────────────────

const history = generateHistory();

const DEMO_SIGNALS: LifeScoreSignals = {
  joinedGroups: 2,
  buddyConnections: 1,
  joinedChallenges: 1,
  eventRSVPs: 0,
  likedPosts: 3,
  bookings: 1,
  communityReach: 120,
  checkinToday: true,
  loggedActionsToday: 2,
};

const W = 320; // representative chart width used in the card

// ── buildScoreSeries (Biological Score / score-detail chart) ─────────────────

test("buildScoreSeries returns one point per history day", () => {
  const series = buildScoreSeries(history, 90);
  assert.equal(series.length, Math.min(90, history.length));
});

test("buildScoreSeries is chronological (dates strictly ascending)", () => {
  const series = buildScoreSeries(history, 90);
  for (let i = 1; i < series.length; i++) {
    assert.ok(
      series[i].date > series[i - 1].date,
      `dates not ascending at index ${i}: ${series[i - 1].date} → ${series[i].date}`,
    );
  }
});

test("buildScoreSeries total values are bounded 0–100", () => {
  const series = buildScoreSeries(history, 90);
  for (const { date, total } of series) {
    assert.ok(total >= 0 && total <= 100, `${date}: total=${total} out of [0,100]`);
  }
});

test("buildScoreSeries is deterministic", () => {
  const a = buildScoreSeries(history, 90);
  const b = buildScoreSeries(generateHistory(), 90);
  assert.deepEqual(a, b);
});

test("buildScoreSeries 28-day slice has exactly 28 points for a 90-day history", () => {
  const series = buildScoreSeries(history, 28);
  assert.equal(series.length, 28);
});

// ── buildLifeScoreSeries ──────────────────────────────────────────────────────

test("buildLifeScoreSeries returns one point per window day", () => {
  const series = buildLifeScoreSeries(history, DEMO_SIGNALS, 90);
  assert.equal(series.length, Math.min(90, history.length));
});

test("buildLifeScoreSeries totals are bounded 0–100", () => {
  const series = buildLifeScoreSeries(history, DEMO_SIGNALS, 90);
  for (const { date, total } of series) {
    assert.ok(total >= 0 && total <= 100, `${date}: life total=${total} out of [0,100]`);
    assert.ok(Number.isFinite(total), `${date}: life total is not finite`);
  }
});

test("buildLifeScoreSeries is deterministic", () => {
  const a = buildLifeScoreSeries(history, DEMO_SIGNALS, 30);
  const b = buildLifeScoreSeries(generateHistory(), DEMO_SIGNALS, 30);
  assert.deepEqual(a, b);
});

test("buildLifeScoreSeries last date matches history last date", () => {
  const series = buildLifeScoreSeries(history, DEMO_SIGNALS, 90);
  assert.equal(series[series.length - 1].date, history[history.length - 1].date);
});

// ── buildSubScoreSeries ───────────────────────────────────────────────────────

test("buildSubScoreSeries returns one entry per window day", () => {
  const series = buildSubScoreSeries(history, DEMO_SIGNALS, 90);
  assert.equal(series.length, Math.min(90, history.length));
});

test("buildSubScoreSeries all sub-scores are bounded 0–100 and finite", () => {
  const series = buildSubScoreSeries(history, DEMO_SIGNALS, 90);
  for (const { date, consistency, lifestyle, social } of series) {
    assert.ok(consistency >= 0 && consistency <= 100, `${date} consistency=${consistency}`);
    assert.ok(lifestyle >= 0 && lifestyle <= 100, `${date} lifestyle=${lifestyle}`);
    assert.ok(social >= 0 && social <= 100, `${date} social=${social}`);
    assert.ok(Number.isFinite(consistency), `${date} consistency not finite`);
    assert.ok(Number.isFinite(lifestyle), `${date} lifestyle not finite`);
    assert.ok(Number.isFinite(social), `${date} social not finite`);
  }
});

test("buildSubScoreSeries is deterministic", () => {
  const a = buildSubScoreSeries(history, DEMO_SIGNALS, 30);
  const b = buildSubScoreSeries(generateHistory(), DEMO_SIGNALS, 30);
  assert.deepEqual(a, b);
});

test("buildSubScoreSeries 7-day and 30-day windows produce correct lengths", () => {
  const s7 = buildSubScoreSeries(history, DEMO_SIGNALS, 7);
  const s30 = buildSubScoreSeries(history, DEMO_SIGNALS, 30);
  assert.equal(s7.length, 7);
  assert.equal(s30.length, 30);
});

// ── Lab chart regression (28-day demo slice) ─────────────────────────────────
// Mirrors what score-detail and pillar screens render: same 28-day window,
// same chart width. A regression that drops or duplicates a point fails here.

const metrics = buildLabTimeline(history);
const WIN = 28;

test("every lab metric chart has exactly WIN points for a WIN-day window", () => {
  for (const m of metrics) {
    const data = m.series.slice(-WIN);
    assert.equal(data.length, WIN, `${m.key} expected ${WIN} points, got ${data.length}`);
    const stats = computeLabStats(m.series, WIN);
    const g = computeChartGeometry(data, W, stats.avg);
    assert.ok(g, `${m.key}: geometry must not be null for valid input`);
    assert.equal(g!.points.length, WIN, `${m.key}: SVG point count mismatch`);
  }
});

test("no duplicate dates in any metric series", () => {
  for (const m of metrics) {
    const seen = new Set<string>();
    for (const p of m.series) {
      assert.ok(!seen.has(p.date), `${m.key}: duplicate date ${p.date}`);
      seen.add(p.date);
    }
  }
});

test("all expected metric keys are present in the lab timeline", () => {
  const keys = metrics.map((m) => m.key).sort();
  const expected = [
    "biologicalAge", "bodyFat", "cholesterol", "fitness", "glucose",
    "hrv", "inflammation", "muscleMass", "recovery", "restingHR",
    "sleep", "stress", "vitaminD", "visceralFat", "weight",
  ].sort();
  assert.deepEqual(keys, expected);
});

test("lab chart geometry has no NaN in SVG path strings for the 28-day window", () => {
  for (const m of metrics) {
    const data = m.series.slice(-WIN);
    const stats = computeLabStats(m.series, WIN);
    const g = computeChartGeometry(data, W, stats.avg);
    assert.ok(g, `${m.key}: geometry null`);
    assert.ok(!/NaN|undefined/.test(g!.line), `${m.key}: NaN in line path`);
    assert.ok(!/NaN|undefined/.test(g!.area), `${m.key}: NaN in area path`);
  }
});

// ── buildScoreSeries alignment with computeScore ──────────────────────────────
// Guard that the series builder produces the same today score as the engine.

test("buildScoreSeries last entry matches computeScore for the same day", () => {
  const series = buildScoreSeries(history, 90);
  const last = series[series.length - 1];
  const today = history[history.length - 1];
  const prior = history.slice(0, -1);
  const direct = computeScore(today, prior);
  assert.equal(last.total, direct.total, "series last total must match direct computeScore");
  assert.equal(last.date, today.date, "series last date must match today");
});
