// Deterministic regression tests for the Lab Timeline engine.
//
// Guards:
//   1. Determinism — same history → byte-identical output (seeded RNG).
//   2. Vitals are read straight from the Health Graph (no invented metrics).
//   3. Series length / chronology contract.
//   4. computeLabStats: min ≤ Ø ≤ max, window slicing, NaN-free.
//   5. The curated progress summary trends in the goal direction.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type { LabMetric } from "./types";
import { generateHistory } from "./demoData";
import {
  buildLabSummary,
  buildLabTimeline,
  computeLabStats,
  formatLabValue,
  isImprovement,
} from "./labTimeline";

// ---------- fixture ----------
// The seeded 90-day demo Health Graph (same source the app feeds the engine).
const makeHistory = () => generateHistory();

const history = makeHistory();
const metrics = buildLabTimeline(history);
const byKey = (k: string) => metrics.find((m) => m.key === k) as LabMetric;

// ---------- determinism ----------
test("buildLabTimeline is deterministic", () => {
  const a = buildLabTimeline(history);
  const b = buildLabTimeline(makeHistory());
  assert.deepEqual(a, b);
});

// ---------- series contract ----------
test("every series matches history length and dates, oldest-first", () => {
  for (const m of metrics) {
    assert.equal(m.series.length, history.length, `${m.key} length`);
    assert.equal(m.series[0].date, history[0].date, `${m.key} first date`);
    assert.equal(
      m.series[m.series.length - 1].date,
      history[history.length - 1].date,
      `${m.key} last date`,
    );
  }
});

test("expected metric set with correct categories and derived flags", () => {
  const vitals = metrics.filter((m) => m.category === "vitals").map((m) => m.key);
  const body = metrics.filter((m) => m.category === "body").map((m) => m.key);
  const lab = metrics.filter((m) => m.category === "lab").map((m) => m.key);
  assert.deepEqual(vitals.sort(), ["fitness", "hrv", "recovery", "restingHR", "sleep", "stress"]);
  assert.deepEqual(body.sort(), ["bodyFat", "muscleMass", "visceralFat", "weight"]);
  assert.deepEqual(lab.sort(), ["biologicalAge", "cholesterol", "glucose", "inflammation", "vitaminD"]);
  // Vitals are real Health-Graph values; body/lab are clearly-labeled demo.
  assert.equal(metrics.filter((m) => m.category === "vitals").every((m) => !m.derived), true);
  assert.equal(metrics.filter((m) => m.category !== "vitals").every((m) => m.derived), true);
});

// ---------- vitals come straight from the graph ----------
test("vitals are read from history (no invented metrics)", () => {
  const hrv = byKey("hrv");
  history.forEach((d, i) => {
    assert.equal(hrv.series[i].value, Math.round(d.hrv));
  });
  const sleep = byKey("sleep");
  history.forEach((d, i) => {
    assert.equal(sleep.series[i].value, Math.round((d.sleepDuration / 60) * 10) / 10);
  });
});

// ---------- stats ----------
test("computeLabStats: min ≤ Ø ≤ max and window slicing", () => {
  for (const m of metrics) {
    for (const win of [30, 90]) {
      const s = computeLabStats(m.series, win);
      assert.ok(s.min <= s.avg + 1e-9, `${m.key} min≤avg`);
      assert.ok(s.avg <= s.max + 1e-9, `${m.key} avg≤max`);
      assert.ok(Number.isFinite(s.delta) && Number.isFinite(s.deltaPct), `${m.key} finite`);
    }
  }
  const win30 = computeLabStats(byKey("weight").series, 30);
  const slice = byKey("weight").series.slice(-30).map((p) => p.value);
  assert.equal(win30.min, Math.min(...slice));
  assert.equal(win30.max, Math.max(...slice));
});

test("computeLabStats handles empty series without NaN", () => {
  const s = computeLabStats([], 30);
  assert.deepEqual(s, { min: 0, max: 0, avg: 0, first: 0, last: 0, delta: 0, deltaPct: 0, trend: "flat" });
});

// ---------- improving demo trends ----------
test("curated demo metrics trend in the goal direction", () => {
  const checks: [string, "up" | "down"][] = [
    ["visceralFat", "down"],
    ["biologicalAge", "down"],
    ["weight", "down"],
    ["vitaminD", "up"],
    ["cholesterol", "down"],
    ["glucose", "down"],
    ["inflammation", "down"],
    ["muscleMass", "up"],
  ];
  for (const [key, dir] of checks) {
    const m = byKey(key);
    const s = computeLabStats(m.series, m.series.length);
    assert.equal(s.trend, dir, `${key} trend`);
    assert.equal(isImprovement(m, s), true, `${key} improved`);
  }
});

test("visceral fat improves by roughly −12% over the full window", () => {
  const m = byKey("visceralFat");
  const s = computeLabStats(m.series, m.series.length);
  assert.ok(s.deltaPct < -8 && s.deltaPct > -16, `visceralFat deltaPct=${s.deltaPct}`);
});

// ---------- summary ----------
test("buildLabSummary returns formatted, improving highlights", () => {
  const summary = buildLabSummary(metrics);
  assert.ok(summary.sinceLabel.length > 0);
  assert.equal(summary.entries.length, 4);
  for (const e of summary.entries) {
    assert.equal(e.improved, true, `${e.key} improved`);
    assert.match(e.text, /^[−+]/, `${e.key} signed`);
  }
  const vf = summary.entries.find((e) => e.key === "visceralFat");
  assert.ok(vf && vf.text.includes("%"));
  const ba = summary.entries.find((e) => e.key === "biologicalAge");
  assert.ok(ba && ba.text.includes("Jahre"));
});

// ---------- formatting ----------
test("formatLabValue uses German decimals and units", () => {
  assert.equal(formatLabValue(byKey("biologicalAge"), 30.2), "30,2 Jahre");
  assert.equal(formatLabValue(byKey("stress"), 3), "3,0/5");
  assert.equal(formatLabValue(byKey("visceralFat"), 8.8), "8,8");
});
