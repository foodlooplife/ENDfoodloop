// Regression tests for the deterministic Today "command center" builders.
// Run: node --import tsx --test lib/todayCenter.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildGreetingSubline,
  buildMainInsight,
  buildOneAction,
  buildProfileTimeline,
  coachQuickQuestions,
  hrvDeltaPct,
} from "./todayCenter";
import { makeDefaultHealthProfile } from "./onboardingData";
import type { DayMetrics, ScoreResult, PillarKey } from "./types";
import type { WeatherData } from "./weather";

function makeDay(overrides: Partial<DayMetrics> = {}): DayMetrics {
  return {
    date: "2026-06-28",
    hrv: 60,
    restingHR: 55,
    sleepDuration: 450,
    sleepEfficiency: 90,
    sleepConsistency: 82,
    subjectiveRecovery: 3,
    steps: 7000,
    activeMinutes: 30,
    trainingLoad: 60,
    mobilityMinutes: 10,
    soreness: 2,
    goalAdherence: 70,
    protein: 80,
    proteinTarget: 130,
    fiber: 25,
    hydration: 2,
    calories: 2000,
    calorieTarget: 2200,
    mealTimingScore: 70,
    supplementAdherence: 0.8,
    stress: 3,
    mood: 4,
    focus: 4,
    breathworkDone: false,
    ...overrides,
  };
}

function makeScore(overrides: Partial<ScoreResult> = {}): ScoreResult {
  const pillar = (key: PillarKey, score: number) => ({
    key,
    score,
    metrics: [],
    confidence: 0.9,
    dataIncomplete: false,
    weight: key === "recover" ? 0.3 : key === "move" || key === "fuel" ? 0.25 : 0.2,
  });
  const drivers = [
    {
      direction: "negative" as const,
      pillar: "recover" as const,
      metricKey: "hrv",
      impact: -5,
      title: "HRV unter Baseline",
      explanation: "Deine HRV liegt unter deinem Normalwert.",
    },
  ];
  return {
    date: "2026-06-28",
    total: 62,
    category: "Balanced",
    confidence: 0.8,
    pillars: {
      recover: pillar("recover", 48),
      move: pillar("move", 70),
      fuel: pillar("fuel", 66),
      mind: pillar("mind", 72),
    },
    drivers,
    topDriver: null,
    topBlocker: drivers[0],
    bestNextAction: "Heute Mobility statt HIIT und früher essen.",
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
    ...overrides,
  };
}

test("hrvDeltaPct excludes today from baseline", () => {
  const hist = [makeDay({ hrv: 50 }), makeDay({ hrv: 50 }), makeDay({ hrv: 40 })];
  // baseline = mean(50,50) = 50; today = 40 → -20%
  assert.equal(hrvDeltaPct(hist[hist.length - 1], hist), -20);
});

test("greeting subline is deterministic and appends weather", () => {
  const hp = makeDefaultHealthProfile();
  const day = makeDay({ sleepDuration: 360 }); // 6h
  const hist = [makeDay(), day];
  const morning = new Date("2026-06-28T08:00:00");
  const weather: WeatherData = {
    lat: 48, lng: 11, temperature: 18, apparentTemperature: 18, precipitation: 0,
    weatherCode: 1, windspeed: 5, uvIndex: 3, condition: "leicht bewölkt",
    hourlyForecast: [], fetchedAt: "2026-06-28T08:00:00Z",
  };
  const s1 = buildGreetingSubline({ now: morning, day, hist, score: makeScore(), hp, weather });
  const s2 = buildGreetingSubline({ now: morning, day, hist, score: makeScore(), hp, weather });
  assert.equal(s1, s2);
  assert.match(s1, /Erholung Priorität/);
  assert.match(s1, /18 °C/);
});

test("greeting subline works without weather", () => {
  const hp = makeDefaultHealthProfile();
  const day = makeDay();
  const s = buildGreetingSubline({
    now: new Date("2026-06-28T08:00:00"),
    day, hist: [makeDay(), day], score: makeScore(), hp, weather: null,
  });
  assert.ok(s.length > 0);
  assert.ok(!s.includes(" · "));
});

test("main insight leads with the limiting pillar and yields 2 connections", () => {
  const day = makeDay();
  const insight = buildMainInsight({ day, hist: [makeDay(), day], score: makeScore() });
  assert.match(insight.headline, /Recover/);
  assert.equal(insight.connections.length, 2);
  assert.ok(insight.connections.every((c) => c.route.startsWith("/pillar/")));
});

test("one action targets the limiting pillar with a measurable lever", () => {
  const day = makeDay();
  const hp = makeDefaultHealthProfile();
  const a = buildOneAction({ day, score: makeScore(), load: "reduce", hp });
  assert.equal(a.pillar, "recover");
  assert.match(a.lever, /Recover/);
  assert.ok(a.measurable.length > 0);
  assert.equal(a.id, "2026-06-28:recover");
});

test("one action fuel reports protein gap and done state", () => {
  const day = makeDay({ protein: 130, proteinTarget: 130 });
  const score = makeScore({
    pillars: {
      recover: { key: "recover", score: 80, metrics: [], confidence: 0.9, dataIncomplete: false, weight: 0.3 },
      move: { key: "move", score: 80, metrics: [], confidence: 0.9, dataIncomplete: false, weight: 0.25 },
      fuel: { key: "fuel", score: 40, metrics: [], confidence: 0.9, dataIncomplete: false, weight: 0.25 },
      mind: { key: "mind", score: 80, metrics: [], confidence: 0.9, dataIncomplete: false, weight: 0.2 },
    },
    drivers: [
      { direction: "negative", pillar: "fuel", metricKey: "protein", impact: -4, title: "Protein offen", explanation: "x" },
    ],
  });
  const a = buildOneAction({ day, score, load: "maintain", hp: makeDefaultHealthProfile() });
  assert.equal(a.pillar, "fuel");
  assert.equal(a.alreadyDone, true);
});

test("profile timeline is sorted and covers the day arc", () => {
  const hp = makeDefaultHealthProfile();
  const day = makeDay();
  const rows = buildProfileTimeline({ hp, day, recoverScore: 50, now: new Date("2026-06-28T08:00:00") });
  const ids = rows.map((r) => r.id);
  assert.ok(ids.includes("wake"));
  assert.ok(ids.includes("winddown"));
  assert.ok(ids.includes("caffeine"));
  // sorted ascending by time
  const mins = rows.map((r) => Number(r.time.slice(0, 2)) * 60 + Number(r.time.slice(3)));
  for (let i = 1; i < mins.length; i++) assert.ok(mins[i] >= mins[i - 1]);
});

test("coach quick-questions include score + limiting pillar, capped at 4", () => {
  const qs = coachQuickQuestions({
    score: makeScore(),
    now: new Date("2026-06-28T12:30:00"),
    weather: null,
  });
  assert.ok(qs.length >= 2 && qs.length <= 4);
  assert.match(qs[0].question, /Score heute 62/);
  assert.ok(qs.some((q) => /Recover/.test(q.label)));
});
