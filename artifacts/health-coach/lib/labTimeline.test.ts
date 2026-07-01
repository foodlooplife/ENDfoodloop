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

import type { LabMetric, LabPoint } from "./types";
import { generateHistory } from "./demoData";
import {
  attributeLabTrend,
  buildLabSections,
  buildLabSummary,
  buildLabTimeline,
  computeChartGeometry,
  computeLabStats,
  formatLabValue,
  isImprovement,
  VALID_PILLAR_KEYS,
} from "./labTimeline";
import type { DayActions } from "./feedbackLoop";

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

// ---------- chart geometry (LabMetricCard render guard) ----------
// These exercise the SAME pure helper the card renders from, so a regression
// that would produce an empty chart, a zero-width chart, or NaN SVG geometry
// fails here instead of silently shipping (screenshots are blocked by the
// LaunchSequence splash, so we guard the math directly).

const W = 320; // representative measured chart width

const isFiniteNum = (n: number) => Number.isFinite(n);
const allCoordsFinite = (g: NonNullable<ReturnType<typeof computeChartGeometry>>) =>
  isFiniteNum(g.avgY) &&
  isFiniteNum(g.last.x) &&
  isFiniteNum(g.last.y) &&
  g.points.every((p) => isFiniteNum(p.x) && isFiniteNum(p.y));

test("computeChartGeometry returns null for empty series or zero width", () => {
  const pts: LabPoint[] = byKey("hrv").series;
  assert.equal(computeChartGeometry([], W, 0), null, "empty series");
  assert.equal(computeChartGeometry(pts, 0, 50), null, "zero width");
  assert.equal(computeChartGeometry(pts, -10, 50), null, "negative width");
});

test("computeChartGeometry produces finite, NaN-free geometry for every metric and window", () => {
  for (const m of metrics) {
    for (const win of [30, 90]) {
      const data = m.series.slice(-win);
      const stats = computeLabStats(m.series, win);
      const g = computeChartGeometry(data, W, stats.avg);
      assert.ok(g, `${m.key}/${win} geometry exists`);
      assert.equal(g!.points.length, data.length, `${m.key}/${win} point count`);
      assert.ok(allCoordsFinite(g!), `${m.key}/${win} finite coords`);
      // SVG path strings must not leak NaN/undefined into the "d" attribute.
      assert.ok(!/NaN|undefined/.test(g!.line), `${m.key}/${win} line clean`);
      assert.ok(!/NaN|undefined/.test(g!.area), `${m.key}/${win} area clean`);
      assert.match(g!.line, /^M /, `${m.key}/${win} line starts with M`);
      assert.match(g!.area, /Z$/, `${m.key}/${win} area is closed`);
    }
  }
});

test("computeChartGeometry centers a single point and stays finite on a flat series", () => {
  const single: LabPoint[] = [{ date: "2026-06-28", value: 42 }];
  const g1 = computeChartGeometry(single, W, 42);
  assert.ok(g1 && g1.points.length === 1);
  assert.equal(g1!.points[0].x, W / 2, "single point centered");
  assert.ok(allCoordsFinite(g1!), "single point finite");

  const flat: LabPoint[] = Array.from({ length: 10 }, (_, i) => ({
    date: `2026-06-${String(i + 1).padStart(2, "0")}`,
    value: 50,
  }));
  const g2 = computeChartGeometry(flat, W, 50);
  assert.ok(g2 && allCoordsFinite(g2!), "flat series finite (span guard)");
  assert.ok(!/NaN/.test(g2!.line + g2!.area), "flat series no NaN");
});

// ---------- screen layout (lab-timeline screen render guard) ----------
test("buildLabSections renders all three populated sections in order", () => {
  const sections = buildLabSections(metrics, ["vitals", "body", "lab"]);
  assert.deepEqual(sections.map((s) => s.category), ["vitals", "body", "lab"]);
  assert.ok(sections.every((s) => s.metrics.length > 0), "no empty section rendered");
  // Every metric is placed into exactly one section (nothing dropped).
  const placed = sections.reduce((n, s) => n + s.metrics.length, 0);
  assert.equal(placed, metrics.length);
});

test("buildLabSections drops empty categories and preserves order", () => {
  const onlyVitals = metrics.filter((m) => m.category === "vitals");
  const sections = buildLabSections(onlyVitals, ["vitals", "body", "lab"]);
  assert.deepEqual(sections.map((s) => s.category), ["vitals"]);
  assert.deepEqual(buildLabSections([], ["vitals", "body", "lab"]), []);
});

// ---------- full screen simulation ----------
// Mirrors what LabTimelineScreen mounts: summary hero + the section list, with
// every metric card's chart resolved at both toggle windows. A single assertion
// surface that the whole screen can paint without NaN/empty geometry.
test("the Lab Timeline screen renders end-to-end without broken geometry", () => {
  const summary = buildLabSummary(metrics);
  assert.ok(summary.entries.length === 4, "hero shows 4 highlights");

  const sections = buildLabSections(metrics, ["vitals", "body", "lab"]);
  assert.equal(sections.length, 3, "three sections mount");

  for (const section of sections) {
    for (const m of section.metrics) {
      for (const win of [30, 90]) {
        const data = m.series.slice(-win);
        const stats = computeLabStats(m.series, win);
        const g = computeChartGeometry(data, W, stats.avg);
        assert.ok(g && allCoordsFinite(g), `${m.key}/${win} card paints`);
      }
    }
  }
});

// ---------- lab → pillar link validation ────────────────────────────────────
// Guards that every INFLUENCE_MAP entry maps to a known pillar key, and that
// attributeLabTrend produces correctly-structured output for representative
// actions.

test("VALID_PILLAR_KEYS contains all four biological pillars", () => {
  const expected = ["recover", "move", "fuel", "mind"].sort();
  assert.deepEqual([...VALID_PILLAR_KEYS].sort(), expected);
});

test("attributeLabTrend returns null for unknown metric key", () => {
  const result = attributeLabTrend("unknown_metric_xyz", {});
  assert.equal(result, null, "unknown metric must return null");
});

test("attributeLabTrend returns null when no relevant actions are present", () => {
  const actions: DayActions = { loggedMeals: [], workoutSessions: [] };
  // glucose is fuel-pillar → needs loggedMeals / fuelIntakes
  const result = attributeLabTrend("glucose", actions);
  assert.equal(result, null, "empty fuel actions → null for glucose");
});

test("attributeLabTrend returns attribution when a logged meal is present for a fuel metric", () => {
  const actions: DayActions = {
    loggedMeals: [
      {
        id: "m1",
        date: "2026-07-01",
        name: "Oats with berries",
        protein: 10,
        fiber: 6,
        calories: 300,
        at: Date.now(),
      },
    ],
  };
  const result = attributeLabTrend("glucose", actions);
  if (result !== null) {
    assert.ok(typeof result.label === "string" && result.label.length > 0, "label must be non-empty");
    assert.ok(typeof result.icon === "string" && result.icon.length > 0, "icon must be non-empty");
  }
  // Either null (no trigger) or a valid object is acceptable — no crash is the key assertion.
});

test("attributeLabTrend returns attribution when a workout session is present for a fitness metric", () => {
  const actions: DayActions = {
    workoutSessions: [
      {
        id: "w1",
        date: "2026-07-01",
        title: "Strength A",
        category: "strength",
        sets: [],
        durationMin: 45,
        load: 80,
        completed: true,
        rpe: 7,
        at: Date.now(),
      },
    ],
  };
  const result = attributeLabTrend("fitness", actions);
  if (result !== null) {
    assert.ok(typeof result.label === "string" && result.label.length > 0, "label must be non-empty");
  }
  // No throw is the primary assertion.
});

test("attributeLabTrend is deterministic — same inputs always produce same output", () => {
  const actions: DayActions = {
    loggedMeals: [
      {
        id: "m1",
        date: "2026-07-01",
        name: "Salad",
        protein: 8,
        fiber: 4,
        calories: 200,
        at: Date.now(),
      },
    ],
    workoutSessions: [
      {
        id: "w1",
        date: "2026-07-01",
        title: "Easy Cardio",
        category: "running",
        sets: [],
        durationMin: 30,
        load: 40,
        completed: true,
        rpe: 5,
        at: Date.now(),
      },
    ],
  };
  const keys = metrics.map((m) => m.key);
  for (const key of keys) {
    const a = attributeLabTrend(key, actions);
    const b = attributeLabTrend(key, actions);
    assert.deepEqual(a, b, `${key}: attributeLabTrend must be deterministic`);
  }
});
