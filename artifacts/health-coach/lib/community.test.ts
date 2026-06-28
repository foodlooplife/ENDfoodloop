// Deterministic regression tests for the FoodLoop Community engine.
//
// These guard the rules in community.ts that are easy to break silently:
//   1. RPI and every derived value stay within their bounds (0–100, mult 1–1.3).
//   2. The RPI is FAIR: a rising-from-low history can match/beat a high-but-flat
//      one, because the index measures relative improvement, not absolute level.
//   3. The consistency multiplier amplifies real improvement; recovery-aware
//      adjustment is bounded and resting itself never tanks the index.
//   4. Everything is deterministic for identical inputs (seeded RNG).
//   5. The leaderboard inserts "you", ranks correctly and only exposes the
//      relative index — never an absolute health value.
//   6. Challenge check-ins move personal progress; Wrapped is deterministic.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type { Buddy, Challenge, DayMetrics, ScoreResult } from "./types";
import { computeScore } from "./scoreEngine";
import { generateHistory } from "./demoData";
import {
  buildLeaderboard,
  buildWrapped,
  challengeStatus,
  challengeTargetDays,
  computeRpi,
  sharedFlame,
} from "./community";

// ---------- fixtures ----------

const HISTORY = generateHistory();

function bioFor(history: DayMetrics[]): ScoreResult {
  const day = history[history.length - 1];
  return computeScore(day, history.slice(0, -1));
}

/** Build a synthetic history whose daily metrics follow a quality ramp 0..1. */
function rampHistory(days: number, from: number, to: number): DayMetrics[] {
  const out: DayMetrics[] = [];
  for (let i = 0; i < days; i++) {
    const t = days === 1 ? to : from + (to - from) * (i / (days - 1));
    const date = new Date(2026, 0, 1 + i).toISOString().slice(0, 10);
    out.push({
      date,
      hrv: 40 + t * 50,
      restingHR: 70 - t * 15,
      sleepDuration: 360 + t * 150,
      sleepEfficiency: 70 + t * 25,
      sleepConsistency: 50 + t * 45,
      subjectiveRecovery: 1 + Math.round(t * 4),
      steps: 4000 + Math.round(t * 8000),
      activeMinutes: 10 + Math.round(t * 60),
      trainingLoad: 20 + Math.round(t * 120),
      mobilityMinutes: Math.round(t * 30),
      soreness: 5 - Math.round(t * 3),
      goalAdherence: Math.round(t * 100),
      protein: 60 + Math.round(t * 90),
      proteinTarget: 150,
      fiber: 10 + Math.round(t * 25),
      hydration: 1 + t * 2,
      calories: 2000,
      calorieTarget: 2200,
      mealTimingScore: 40 + Math.round(t * 55),
      supplementAdherence: t,
      stress: 5 - Math.round(t * 3),
      mood: 1 + Math.round(t * 4),
      focus: 1 + Math.round(t * 4),
      breathworkDone: t > 0.4,
    });
  }
  return out;
}

// ---------- RPI bounds ----------

test("RPI and its parts stay within bounds", () => {
  const r = computeRpi(HISTORY, bioFor(HISTORY));
  assert.ok(r.rpi >= 0 && r.rpi <= 100, "rpi in 0..100");
  assert.ok(r.improvementIndex >= 0 && r.improvementIndex <= 100);
  assert.ok(r.consistencyMult >= 1 && r.consistencyMult <= 1.3, "mult in 1..1.3");
  assert.ok(r.recoveryAdj >= -5 && r.recoveryAdj <= 5, "recovery adj bounded");
  assert.ok(r.streak >= 0);
  assert.ok(["elite", "strong", "rising", "steady"].includes(r.band));
});

test("RPI is deterministic for identical inputs", () => {
  const a = computeRpi(HISTORY);
  const b = computeRpi(HISTORY);
  assert.deepEqual(a, b);
});

// ---------- fairness: relative improvement, not absolute level ----------

test("RPI is fair — strong improvement from a low base beats a flat high base", () => {
  const rising = computeRpi(rampHistory(28, 0.15, 0.85)); // low → high
  const flatHigh = computeRpi(rampHistory(28, 0.85, 0.85)); // high but flat
  assert.ok(
    rising.improvementPct > flatHigh.improvementPct,
    "rising history shows more relative improvement",
  );
  assert.ok(rising.rpi >= flatHigh.rpi, "improver is not penalised for a low base");
  // A flat history sits around the neutral centre (no change ⇒ ~50 base).
  assert.ok(Math.abs(flatHigh.improvementIndex - 50) <= 12, "flat ⇒ near-neutral base");
});

test("consistency multiplier amplifies real improvement", () => {
  const r = computeRpi(rampHistory(28, 0.2, 0.9));
  // With genuine improvement, the multiplier should push rpi at/above the base.
  assert.ok(r.consistencyMult > 1, "engaged history earns a multiplier > 1");
  assert.ok(r.rpi >= r.improvementIndex - r.recoveryAdj * 0 - 1);
});

test("a steady history is never wrecked by resting (recovery-aware)", () => {
  const flat = computeRpi(rampHistory(28, 0.5, 0.5));
  assert.ok(flat.rpi >= 40 && flat.rpi <= 60, "flat mid history stays mid-range");
});

// ---------- leaderboard ----------

test("leaderboard inserts you, ranks by RPI and is deterministic", () => {
  const r = computeRpi(HISTORY);
  const a = buildLeaderboard(r, "Anna");
  const b = buildLeaderboard(r, "Anna");
  assert.deepEqual(a, b, "deterministic");

  const you = a.find((e) => e.isYou);
  assert.ok(you, "you are present");
  assert.equal(you!.rpi, r.rpi, "your rpi matches the engine");

  // Sorted descending by rpi; ranks are 1..n contiguous.
  for (let i = 1; i < a.length; i++) {
    assert.ok(a[i - 1].rpi >= a[i].rpi, "descending by rpi");
    assert.equal(a[i].rank, i + 1, "ranks are contiguous");
  }
  // Privacy: entries expose only relative index + streak, no absolute score key.
  for (const e of a) {
    assert.ok(!("score" in e), "no absolute score leaked");
    assert.ok(!("hrv" in e));
  }
});

// ---------- shared flame ----------

test("shared flame is deterministic and never exceeds the lower streak", () => {
  const buddy: Buddy = {
    id: "b1",
    name: "Lena W.",
    initial: "L",
    goal: "Recovery",
    level: "Fortgeschritten",
    city: "München",
    distanceKm: 1.4,
    sharedActivity: "Yoga",
    matchReason: "x",
  };
  const f1 = sharedFlame(buddy, 6);
  const f2 = sharedFlame(buddy, 6);
  assert.deepEqual(f1, f2);
  assert.ok(f1.sharedStreak <= 6, "shared flame capped by your streak");
  assert.ok(f1.sharedStreak <= f1.buddyStreak, "shared flame capped by buddy streak");
});

// ---------- challenges ----------

test("challenge target days parses the title and defaults sanely", () => {
  const mk = (title: string): Challenge => ({
    id: "c",
    title,
    detail: "",
    pillar: "recover",
    participants: 1,
    daysLeft: 1,
    progress: 0,
  });
  assert.equal(challengeTargetDays(mk("7 Nächte Schlaf-Fenster")), 7);
  assert.equal(challengeTargetDays(mk("Mindful 10")), 10);
  assert.equal(challengeTargetDays(mk("Zone-2 Woche")), 7); // no parseable day count → default
});

test("challenge check-ins visibly move personal progress", () => {
  const ch: Challenge = {
    id: "c1",
    title: "Mindful 10",
    detail: "",
    pillar: "mind",
    participants: 10,
    daysLeft: 6,
    progress: 30,
  };
  const none = challengeStatus(ch, [], true, "2026-01-10");
  assert.equal(none.progress, 0);
  const some = challengeStatus(ch, ["2026-01-08", "2026-01-09", "2026-01-10"], true, "2026-01-10");
  assert.ok(some.progress > none.progress, "checking in raises progress");
  assert.equal(some.daysLogged, 3);
  assert.ok(some.checkedInToday, "today counts");
  // Duplicate dates do not double-count.
  const dup = challengeStatus(ch, ["2026-01-10", "2026-01-10"], true, "2026-01-10");
  assert.equal(dup.daysLogged, 1);
});

// ---------- wrapped ----------

test("wrapped is deterministic and self-consistent", () => {
  const score = bioFor(HISTORY);
  const counts = { challenges: 2, bookings: 1, buddies: 3, checkins: 12 };
  const a = buildWrapped({ history: HISTORY, score, name: "Anna", period: "year", counts });
  const b = buildWrapped({ history: HISTORY, score, name: "Anna", period: "year", counts });
  assert.deepEqual(a, b);
  assert.ok(a.daysTracked === HISTORY.length);
  assert.ok(a.bestScore >= a.avgScore, "best ≥ average");
  assert.ok(a.stats.length > 0 && a.highlights.length > 0);
  assert.ok(a.shareText.includes("#FoodLoop"), "shareable text present");

  const q = buildWrapped({ history: HISTORY, score, name: "Anna", period: "quarter", counts });
  assert.ok(q.daysTracked <= 90, "quarter window capped");
});
