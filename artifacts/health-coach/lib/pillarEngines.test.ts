// Deterministic regression tests for the pillar engines.
//
// These guard the temporal invariants that are easy to break silently:
//   1. Determinism — same input + same day → byte-identical result.
//   2. The `history` contract: `hist` from FoodLoopContext ENDS WITH today,
//      so load windows (ACWR/acute/chronic) must count today exactly once,
//      `sleepRootCause` must read the real prior day (`hist[len-2]`), and the
//      HRV baseline must EXCLUDE today before comparing today against it.
//   3. No NaN / division-by-zero on empty or minimal histories.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type { DayMetrics } from "./types";
import {
  sleepArchitecture,
  sleepRootCause,
  hrvFingerprint,
  caffeineModel,
  biohackingLibrary,
  loadStatus,
  trainingCalibration,
  injuryRisk,
  hrZones,
  fitnessEstimate,
  mobilityRoutine,
  macroSplit,
  micronutrients,
  microFoodSuggestions,
  supplementIntelligence,
  chronoNutrition,
  periWorkout,
  cognitiveForecast,
  burnoutRisk,
  meditationRec,
  dopamineState,
  mentalTracking,
  energyLevel,
  mentalNextAction,
  breathDurationPresets,
  BREATHWORK_PATTERNS,
  recoveryReadiness,
  windDownPlan,
  recoveryConnections,
  protocolEffectEstimate,
  buildTravelPlan,
  metabolismFingerprint,
  gutHealthDeepDive,
  gutBrainInsight,
  gutContributions,
  gutRecommendation,
  GUT_RELEVANT_TAGS,
  FERMENTED_SOURCES,
  PREBIOTIC_SOURCES,
  interventionsMatcher,
  moodCorrelation,
  buildResilienzProgram,
  customSupplementAdherence,
  perSupplementAdherence,
  migrateSupplementStrings,
  recordSupplementAlias,
  renameSupplementIntakes,
} from "./pillarEngines";
import type { CustomSupplement, FuelIntake, Protocol, Trip } from "./types";
import { PROTOCOL_LIBRARY } from "./data/protocols";
import type { ScoreResult, PillarResult } from "@workspace/score-engine";
import { generateCoachResponse } from "./coach";
import { demoPartners } from "./demoData";

// ---------- fixtures ----------

/** A neutral, mid-range day. Override only the fields a test cares about. */
function mkDay(over: Partial<DayMetrics> = {}): DayMetrics {
  return {
    date: "2026-06-28",
    hrv: 60,
    restingHR: 54,
    sleepDuration: 460,
    sleepEfficiency: 89,
    sleepConsistency: 82,
    subjectiveRecovery: 3.6,
    steps: 8500,
    activeMinutes: 50,
    trainingLoad: 80,
    mobilityMinutes: 15,
    soreness: 2,
    goalAdherence: 78,
    protein: 120,
    proteinTarget: 130,
    fiber: 26,
    hydration: 2.4,
    calories: 2200,
    calorieTarget: 2250,
    mealTimingScore: 72,
    supplementAdherence: 0.7,
    stress: 2.4,
    mood: 3.6,
    focus: 3.5,
    breathworkDone: true,
    ...over,
  };
}

/**
 * Build a history whose LAST element is today (the documented contract).
 * `loads` are chronological; the final entry is today.
 */
function histWithLoads(loads: number[]): DayMetrics[] {
  return loads.map((trainingLoad, i) =>
    mkDay({ date: `2026-04-${String(i + 1).padStart(2, "0")}`, trainingLoad }),
  );
}

function mean(a: number[]): number {
  return a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
}

/** Recursively assert every number in a result is finite (no NaN / Infinity). */
function assertAllFinite(value: unknown, path = "root"): void {
  if (typeof value === "number") {
    assert.ok(Number.isFinite(value), `${path} is not finite: ${value}`);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => assertAllFinite(v, `${path}[${i}]`));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) assertAllFinite(v, `${path}.${k}`);
  }
}

// ============================================================
// 1. Determinism
// ============================================================

test("seeded engines are deterministic for the same day", () => {
  const day = mkDay();
  const hist = histWithLoads(Array.from({ length: 30 }, () => 80));

  assert.deepStrictEqual(sleepArchitecture(day), sleepArchitecture(day));
  assert.deepStrictEqual(micronutrients(day), micronutrients(day));
  assert.deepStrictEqual(dopamineState(day), dopamineState(day));
  assert.deepStrictEqual(sleepRootCause(day, hist), sleepRootCause(day, hist));
  assert.deepStrictEqual(hrvFingerprint(day, hist), hrvFingerprint(day, hist));
  assert.deepStrictEqual(loadStatus(day, hist), loadStatus(day, hist));
  assert.deepStrictEqual(cognitiveForecast(day, hist), cognitiveForecast(day, hist));
  assert.deepStrictEqual(burnoutRisk(day, hist), burnoutRisk(day, hist));
  assert.deepStrictEqual(injuryRisk(day, hist), injuryRisk(day, hist));
});

test("the per-day seed changes the seeded output across different dates", () => {
  const a = sleepArchitecture(mkDay({ date: "2026-06-28" }));
  const b = sleepArchitecture(mkDay({ date: "2026-07-15" }));
  // Stable per day, but the seed must actually depend on the date.
  assert.notDeepStrictEqual(a.stages, b.stages);
});

// ============================================================
// 2. History contract — today counted exactly once
// ============================================================

test("loadStatus counts today exactly once in acute/chronic windows", () => {
  // 7 distinct loads; today (last) = 70. Mean of the 7-day window is 40.
  // If today were re-appended (8 elements), the mean would be 43.75.
  const loads = [10, 20, 30, 40, 50, 60, 70];
  const hist = histWithLoads(loads);
  const today = hist[hist.length - 1];

  const ls = loadStatus(today, hist);
  assert.equal(ls.acute, 40, "acute must be the mean of the 7-day window incl. today once");
  assert.equal(ls.chronic, 40, "chronic over <28 days is the mean of all entries incl. today once");
  assert.equal(ls.acwr, 1);
});

test("loadStatus acute/chronic match the documented today-inclusive windows", () => {
  // 28 chronic days at 60, then last 7 ramped up to create acwr > 1.
  const loads = [
    ...Array.from({ length: 21 }, () => 60),
    100, 100, 100, 100, 100, 100, 100,
  ];
  const hist = histWithLoads(loads);
  const today = hist[hist.length - 1];

  const expectedAcute = Math.round(mean(loads.slice(-7)));
  const expectedChronic = Math.round(mean(loads.slice(-28)));
  const ls = loadStatus(today, hist);

  assert.equal(ls.acute, expectedAcute);
  assert.equal(ls.chronic, expectedChronic);
  assert.ok(ls.acwr > 1, "ramping last week should push ACWR above 1");
  assert.equal(ls.zone, ls.acwr > 1.3 ? "hoch" : ls.acwr < 0.8 ? "niedrig" : "optimal");
});

test("sleepRootCause reads the real prior day (hist[len-2]), not today", () => {
  // Calm baseline at load 50, a hard YESTERDAY at 200, and a light TODAY at 50.
  const loads = [...Array.from({ length: 28 }, () => 50), 200, 50];
  const hist = histWithLoads(loads);
  const today = hist[hist.length - 1]; // trainingLoad 50

  const rc = sleepRootCause(today, hist);
  const priorLoad = rc.factors.find((f) => f.id === "prior_load");

  assert.ok(priorLoad, "high prior-day load must surface as a cause");
  // The detail must reference yesterday's 200, never today's 50.
  assert.match(priorLoad!.detail, /200/);
  assert.doesNotMatch(priorLoad!.detail, /Trainingslast 50/);
  assert.ok(priorLoad!.severity > 0.5);
});

test("sleepRootCause falls back to today when there is no prior day", () => {
  const today = mkDay({ trainingLoad: 90 });
  const rc = sleepRootCause(today, [today]);
  assertAllFinite(rc);
});

test("hrvFingerprint baseline excludes today", () => {
  // 30 prior days averaging HRV 60 (small variance so z is meaningful), today at 20.
  // Baseline must stay 60, not be pulled down toward today.
  const hist: DayMetrics[] = [
    ...Array.from({ length: 30 }, (_, i) =>
      mkDay({ date: `2026-05-${String(i + 1).padStart(2, "0")}`, hrv: i % 2 === 0 ? 58 : 62 }),
    ),
    mkDay({ date: "2026-06-28", hrv: 20 }),
  ];
  const today = hist[hist.length - 1];

  const fp = hrvFingerprint(today, hist);
  assert.equal(fp.baseline, 60, "baseline must exclude today");
  assert.equal(fp.today, 20);
  assert.equal(fp.band, "unter");
  assert.ok(fp.deltaPct < 0);
});

// ============================================================
// 3. No NaN / division-by-zero on empty or minimal histories
// ============================================================

test("engines stay finite on an empty history", () => {
  const day = mkDay();
  assertAllFinite(loadStatus(day, []));
  assertAllFinite(hrvFingerprint(day, []));
  assertAllFinite(sleepRootCause(day, []));
  assertAllFinite(cognitiveForecast(day, []));
  assertAllFinite(burnoutRisk(day, []));
  assertAllFinite(injuryRisk(day, []));
  assertAllFinite(fitnessEstimate(day, []));
  assertAllFinite(trainingCalibration(day, [], 65));
});

test("engines stay finite on a single-day history", () => {
  const day = mkDay();
  const hist = [day];
  assertAllFinite(loadStatus(day, hist));
  assertAllFinite(hrvFingerprint(day, hist));
  assertAllFinite(sleepRootCause(day, hist));
  assertAllFinite(cognitiveForecast(day, hist));
  assertAllFinite(burnoutRisk(day, hist));
  assertAllFinite(injuryRisk(day, hist));
  assertAllFinite(fitnessEstimate(day, hist));
});

test("macroSplit handles zero calories without dividing by zero", () => {
  const r = macroSplit(mkDay({ calories: 0, protein: 0 }));
  assertAllFinite(r);
});

test("day-only engines stay finite across extreme inputs", () => {
  for (const day of [
    mkDay({ sleepDuration: 0, sleepEfficiency: 0 }),
    mkDay({ sleepDuration: 600, sleepEfficiency: 100 }),
    mkDay({ stress: 5, mood: 1, focus: 1 }),
    mkDay({ protein: 0, proteinTarget: 0, fiber: 0, hydration: 0 }),
  ]) {
    assertAllFinite(sleepArchitecture(day));
    assertAllFinite(caffeineModel(day, 50));
    assertAllFinite(hrZones(day, 50));
    assertAllFinite(mobilityRoutine(day));
    assertAllFinite(chronoNutrition(day));
    assertAllFinite(periWorkout(day));
    assertAllFinite(meditationRec(day, 50));
    assertAllFinite(dopamineState(day));
    const micro = micronutrients(day);
    assertAllFinite(micro);
    assertAllFinite(supplementIntelligence(day, micro));
  }
});

test("biohackingLibrary recommends exactly one protocol", () => {
  const lib = biohackingLibrary(45);
  assertAllFinite(lib);
  assert.equal(lib.filter((p) => p.recommended).length, 1);
});

// ============================================================
// 5. Mind — Mental-Performance-System
// ============================================================

test("mentalTracking + energyLevel are deterministic and bounded", () => {
  const day = mkDay();
  const hist = histWithLoads(Array.from({ length: 20 }, () => 80));
  assert.deepStrictEqual(mentalTracking(day, hist), mentalTracking(day, hist));
  assert.deepStrictEqual(energyLevel(day, hist), energyLevel(day, hist));

  const mt = mentalTracking(day, hist);
  assertAllFinite(mt);
  assert.ok(mt.energy >= 0 && mt.energy <= 100);
  assert.ok(mt.overloadToday >= 0 && mt.overloadToday <= 100);
  assert.ok(mt.overloadSeries.length <= 14);
  mt.overloadSeries.forEach((v) => assert.ok(v >= 0 && v <= 100));
  assert.ok(["steigend", "stabil", "sinkend"].includes(mt.trend));
});

test("mentalTracking is robust on a minimal history", () => {
  const day = mkDay();
  const mt = mentalTracking(day, [day]);
  assertAllFinite(mt);
  assert.ok(mt.overloadSeries.length >= 1);
});

test("mentalNextAction prioritizes high stress, then low recovery", () => {
  const hist = histWithLoads(Array.from({ length: 14 }, () => 80));
  const stressed = mentalNextAction(mkDay({ stress: 4.2 }), hist, 80);
  assert.equal(stressed.key, "breath");
  assert.match(stressed.href, /breathwork/);

  const lowRecover = mentalNextAction(mkDay({ stress: 2 }), hist, 50);
  assert.equal(lowRecover.key, "nsdr");

  const balanced = mentalNextAction(mkDay({ stress: 2, mood: 4, focus: 4.5 }), hist, 80);
  assert.equal(balanced.key, "walk");
});

test("breathDurationPresets map minutes to whole cycles", () => {
  for (const id of ["box", "478"] as const) {
    const presets = breathDurationPresets(BREATHWORK_PATTERNS[id]);
    assert.equal(presets.length, 3);
    presets.forEach((p) => {
      assert.ok(Number.isInteger(p.cycles));
      assert.ok(p.cycles >= 1);
    });
  }
});

// ---------- Recover coach engines ----------

test("recover coach engines are deterministic for the same input", () => {
  const hist = histWithLoads(Array.from({ length: 10 }, () => 80));
  const day = hist[hist.length - 1];
  assert.deepEqual(
    recoveryReadiness(day, hist, 62),
    recoveryReadiness(day, hist, 62),
  );
  assert.deepEqual(windDownPlan(day, 62, hist), windDownPlan(day, 62, hist));
  assert.deepEqual(recoveryConnections(day, hist), recoveryConnections(day, hist));
});

test("recoveryReadiness sleep-debt counts the last 7 nights inclusive", () => {
  // Every night exactly 60 min under the 480 need → 7 × 60 = 420 over 7 nights.
  const hist = histWithLoads(Array.from({ length: 14 }, () => 80)).map((d) => ({
    ...d,
    sleepDuration: 420,
  }));
  const r = recoveryReadiness(hist[hist.length - 1], hist, 50);
  assert.equal(r.sleepDebtMin, 420);
});

test("recoveryReadiness resting-HR baseline excludes today", () => {
  const hist = histWithLoads(Array.from({ length: 20 }, () => 80)).map((d) => ({
    ...d,
    restingHR: 50,
  }));
  // Spike only today; baseline (prior days) must stay at 50.
  hist[hist.length - 1] = { ...hist[hist.length - 1], restingHR: 70 };
  const r = recoveryReadiness(hist[hist.length - 1], hist, 50);
  assert.equal(r.rhrBaseline, 50);
  assert.equal(r.rhrDelta, 20);
});

test("recover coach engines stay finite on empty and single-day history", () => {
  const day = mkDay();
  for (const hist of [[] as ReturnType<typeof mkDay>[], [day]]) {
    assertAllFinite(recoveryReadiness(day, hist, 50));
    assertAllFinite(recoveryConnections(day, hist));
  }
  assertAllFinite(windDownPlan(day, 50, []));
  assertAllFinite(windDownPlan(day, 50, [day]));
});

test("protocolEffectEstimate is deterministic and finite", () => {
  const proto: Protocol = {
    id: "pr-test",
    pillar: "recover",
    title: "Test",
    summary: "Test",
    durationMin: 15,
    triggerTags: ["recover-low"],
    goalTags: ["hrv"],
    steps: ["a"],
    safetyNotes: [],
    effect: { breathworkDone: true },
    source: "internal",
  };
  assert.deepEqual(protocolEffectEstimate(proto), protocolEffectEstimate(proto));
  assertAllFinite(protocolEffectEstimate(proto));
});

// ============================================================
// Travel Mode — buildTravelPlan
// ============================================================

function mkTrip(over: Partial<Trip> = {}): Trip {
  return {
    id: "trip-1",
    destination: "New York",
    tzOffsetHours: -6,
    departureDate: "2026-06-30",
    createdAt: 0,
    ...over,
  };
}

test("buildTravelPlan is deterministic for the same input", () => {
  const day = mkDay();
  const hist = histWithLoads(Array.from({ length: 14 }, () => 80));
  const trip = mkTrip();
  assert.deepEqual(buildTravelPlan(trip, day, hist, 60), buildTravelPlan(trip, day, hist, 60));
  assertAllFinite(buildTravelPlan(trip, day, hist, 60));
});

test("east travel is phase-advance (earlier bedtime) and adapts ~1 day per tz", () => {
  const day = mkDay();
  const hist = histWithLoads(Array.from({ length: 14 }, () => 80));
  const plan = buildTravelPlan(mkTrip({ tzOffsetHours: 8 }), day, hist, 60);
  assert.equal(plan.direction, "ost");
  assert.equal(plan.adjustDays, 8);
  assert.ok(plan.bedtimeShiftMin < 0, "east must shift bedtime earlier (advance)");
});

test("west travel is phase-delay (later bedtime) and adapts faster than east", () => {
  const day = mkDay();
  const hist = histWithLoads(Array.from({ length: 14 }, () => 80));
  const west = buildTravelPlan(mkTrip({ tzOffsetHours: -8 }), day, hist, 60);
  const east = buildTravelPlan(mkTrip({ tzOffsetHours: 8 }), day, hist, 60);
  assert.equal(west.direction, "west");
  assert.equal(west.adjustDays, 5);
  assert.ok(west.bedtimeShiftMin > 0, "west must shift bedtime later (delay)");
  assert.ok(west.adjustDays < east.adjustDays, "east adaptation should take longer than west");
});

test("offset 0 means no jetlag and no shift", () => {
  const day = mkDay();
  const hist = histWithLoads(Array.from({ length: 14 }, () => 80));
  const plan = buildTravelPlan(mkTrip({ tzOffsetHours: 0 }), day, hist, 60);
  assert.equal(plan.direction, "keine");
  assert.equal(plan.adjustDays, 0);
  assert.equal(plan.bedtimeShiftMin, 0);
  assert.equal(plan.bedtimeHome, plan.bedtimeShifted);
});

test("buildTravelPlan stays finite on a minimal history", () => {
  const day = mkDay();
  assertAllFinite(buildTravelPlan(mkTrip(), day, [day], 50));
});

// ============================================================
// Metabolism fingerprint (adaptive TDEE)
// ============================================================

/** History whose last element is today; weight declines, intake fixed. */
function histWeightLoss(days: number, startWeight: number, perDayKg: number, intake: number): DayMetrics[] {
  const start = Date.UTC(2026, 0, 1); // 2026-01-01, advances by real calendar days
  return Array.from({ length: days }, (_, i) =>
    mkDay({
      date: new Date(start + i * 86_400_000).toISOString().slice(0, 10),
      calories: intake,
      weightKg: Math.round((startWeight - perDayKg * i) * 10) / 10,
    }),
  );
}

test("metabolismFingerprint needs at least 14 weight-logged days", () => {
  const m = metabolismFingerprint(histWeightLoss(10, 72, 0.02, 2200), "maintenance");
  assert.equal(m.status, "insufficient");
  assert.equal(m.daysAvailable, 10);
});

test("metabolismFingerprint is deterministic and finite", () => {
  const hist = histWeightLoss(56, 73, 0.02, 2200);
  assert.deepStrictEqual(
    metabolismFingerprint(hist, "maintenance"),
    metabolismFingerprint(hist, "maintenance"),
  );
  assertAllFinite(metabolismFingerprint(hist, "maintenance"));
});

test("a steady deficit yields TDEE above intake (energy balance)", () => {
  // Losing 0.02 kg/day on 2200 kcal → deficit ≈ 154 kcal/day → TDEE ≈ 2354.
  const m = metabolismFingerprint(histWeightLoss(56, 73, 0.02, 2200), "maintenance");
  assert.equal(m.status, "ok");
  assert.ok(m.tdee > m.avgIntake, "TDEE must exceed intake while losing weight");
  assert.ok(Math.abs(m.tdee - 2354) <= 5, `TDEE ≈ 2354 expected, got ${m.tdee}`);
  assert.equal(m.trend, "abnehmend");
  assert.ok(m.dailyBalance < 0, "balance must be a deficit");
});

test("weight stable → TDEE equals intake and trend is stable", () => {
  const hist = histWeightLoss(40, 70, 0, 2300);
  const m = metabolismFingerprint(hist, "maintenance");
  assert.equal(m.trend, "stabil");
  assert.ok(Math.abs(m.tdee - 2300) <= 2, `TDEE ≈ intake expected, got ${m.tdee}`);
});

test("goal drives the recommended intake direction", () => {
  const hist = histWeightLoss(56, 73, 0, 2400); // stable → TDEE ≈ 2400
  const cut = metabolismFingerprint(hist, "weightloss");
  const build = metabolismFingerprint(hist, "muscle");
  const maintain = metabolismFingerprint(hist, "longevity");
  assert.ok(cut.recommendedIntake < maintain.recommendedIntake, "cut < maintain");
  assert.ok(build.recommendedIntake > maintain.recommendedIntake, "build > maintain");
  assert.equal(cut.goalLabel, "Abnehmen");
  assert.equal(build.goalLabel, "Muskelaufbau");
});

test("window is capped at 56 days even with a longer history", () => {
  const m = metabolismFingerprint(histWeightLoss(90, 75, 0.018, 2250), "maintenance");
  assert.equal(m.windowDays, 56);
  assert.equal(m.daysAvailable, 90);
  assert.equal(m.confidence, "hoch");
});

test("sparse/gapped weight logs use calendar-day deltas, not unit steps", () => {
  // 20 weigh-ins, one every 2 calendar days, losing 0.04 kg per weigh-in
  // → 0.02 kg/day → deficit ≈ 154 kcal → TDEE ≈ 2354. An index-based slope
  // would (wrongly) read 0.04 kg/day and double the deficit.
  const start = new Date(Date.UTC(2026, 2, 1)); // 2026-03-01
  const hist = Array.from({ length: 20 }, (_, i) => {
    const d = new Date(start.getTime() + i * 2 * 86_400_000);
    return mkDay({
      date: d.toISOString().slice(0, 10),
      calories: 2200,
      weightKg: Math.round((73 - 0.04 * i) * 100) / 100,
    });
  });
  const m = metabolismFingerprint(hist, "maintenance");
  assert.equal(m.status, "ok");
  assert.ok(Math.abs(m.weeklyRateKg - -0.14) <= 0.02, `~ -0.14 kg/week, got ${m.weeklyRateKg}`);
  assert.ok(Math.abs(m.tdee - 2354) <= 8, `TDEE ≈ 2354 expected, got ${m.tdee}`);
});

// ============================================================
// 10. Coach booking chip — partnerId + sessionId integrity
// ============================================================
//
// Whenever buildBaseResponse produces a "Jetzt buchen" chip (kind="route",
// value="/book?partnerId=X&sessionId=Y"), both ids must resolve to a real
// entry in demoPartners. This guards against silent mismatches when session
// data changes (id renames, sessions array reordered, partner removed, etc.).

/** Minimal ScoreResult fixture for Coach tests. */
function mkScore(recoverScore: number): ScoreResult {
  const pillar = (key: "recover" | "move" | "fuel" | "mind", score: number): PillarResult => ({
    key,
    score,
    metrics: [],
    confidence: 0.9,
    dataIncomplete: false,
    weight: 0.25,
  });
  return {
    date: "2026-06-28",
    total: recoverScore,
    category: recoverScore < 60 ? "Caution" : "Balanced",
    confidence: 0.85,
    pillars: {
      recover: pillar("recover", recoverScore),
      move: pillar("move", 70),
      fuel: pillar("fuel", 70),
      mind: pillar("mind", 70),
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

/**
 * Parse all book-chip entries from a chips array.
 * Returns { partnerId, sessionId, value } for each chip whose value is
 * "/book?partnerId=X&sessionId=Y".
 */
function parseBookChips(chips: { kind: string; value: string }[]): Array<{ partnerId: string; sessionId: string; value: string }> {
  return chips
    .filter((c) => c.kind === "route" && c.value.startsWith("/book?"))
    .map((c) => {
      const params = new URLSearchParams(c.value.slice("/book?".length));
      return {
        partnerId: params.get("partnerId") ?? "",
        sessionId: params.get("sessionId") ?? "",
        value: c.value,
      };
    });
}

/**
 * Assert every book chip in `chips` resolves to a real partner + session
 * in demoPartners. Fails with a descriptive message if either id is missing.
 */
function assertBookChipsResolve(chips: { kind: string; value: string }[], label: string): void {
  const bookChips = parseBookChips(chips);
  for (const { partnerId, sessionId, value } of bookChips) {
    assert.ok(partnerId, `[${label}] bookChip missing partnerId: ${value}`);
    assert.ok(sessionId, `[${label}] bookChip missing sessionId: ${value}`);
    const partner = demoPartners.find((p) => p.id === partnerId);
    assert.ok(partner, `[${label}] partnerId "${partnerId}" not found in demoPartners (chip: ${value})`);
    const session = partner!.sessions.find((s) => s.id === sessionId);
    assert.ok(session, `[${label}] sessionId "${sessionId}" not found in partner "${partnerId}" sessions (chip: ${value})`);
  }
}

test("training+recoverLow bookChip resolves to a real partner and session when a matched recover partner has sessions", () => {
  const score = mkScore(45); // recover = 45 → recoverLow (< 60)
  const res = generateCoachResponse("Soll ich heute trainieren?", score, demoPartners);

  // Structural check: all book chips must be resolvable.
  assertBookChipsResolve(res.chips, "training+recoverLow");

  // Presence check: when at least one recover-pillar matched partner has sessions,
  // there must be exactly one book chip.
  const hasMatchedRecoverPartnerWithSessions = demoPartners.some(
    (p) => p.matchToday && p.pillar === "recover" && p.sessions.length > 0,
  );
  if (hasMatchedRecoverPartnerWithSessions) {
    const bookChips = parseBookChips(res.chips);
    assert.ok(
      bookChips.length >= 1,
      `Expected a bookChip for training+recoverLow when a matched recover partner has sessions, got chips: ${JSON.stringify(res.chips)}`,
    );
  }
});

test("feeling-worse bookChip resolves to a real partner and session when a matched recover partner has sessions", () => {
  const score = mkScore(45); // recover = 45; feeling-worse intent doesn't gate on recoverLow
  const res = generateCoachResponse("Ich fühle mich heute schlechter", score, demoPartners);

  // Structural check: all book chips must be resolvable.
  assertBookChipsResolve(res.chips, "feeling-worse");

  // Presence check: when at least one recover-pillar matched partner has sessions,
  // there must be a book chip.
  const hasMatchedRecoverPartnerWithSessions = demoPartners.some(
    (p) => p.matchToday && p.pillar === "recover" && p.sessions.length > 0,
  );
  if (hasMatchedRecoverPartnerWithSessions) {
    const bookChips = parseBookChips(res.chips);
    assert.ok(
      bookChips.length >= 1,
      `Expected a bookChip for feeling-worse when a matched recover partner has sessions, got chips: ${JSON.stringify(res.chips)}`,
    );
  }
});

// ============================================================
// Gut Health — gutHealthDeepDive + gutBrainInsight
// ============================================================

/** Build a minimal FuelIntake for testing. */
function mkIntake(
  kind: FuelIntake["kind"],
  amount = 1,
  date = "2026-06-28",
): FuelIntake {
  return { id: `i-${kind}-${amount}`, date, kind, label: kind, amount, at: 0 };
}

test("gutHealthDeepDive — no intakes, low fiber", () => {
  const day = mkDay({ fiber: 10 });
  const gut = gutHealthDeepDive(day, []);

  assert.strictEqual(gut.fiberG, 10);
  assert.ok(gut.fiberPct < 50, "fiberPct should be < 50 % at 10 g");
  assert.strictEqual(gut.fiberStatus, "niedrig");
  assert.strictEqual(gut.fermentedCount, 0);
  assert.strictEqual(gut.prebioticCount, 0);
  assert.strictEqual(gut.fermentedStatus, "keine");
  assert.ok(gut.gutScore < 50, "gutScore should be below 50 without coverage");
  assert.ok(["niedrig", "aufbauend"].includes(gut.gutBand));
  assert.ok(gut.summary.length > 0, "summary must be non-empty");
  assert.ok(gut.tip.length > 0, "tip must be non-empty");
  assertAllFinite(gut);
});

test("gutHealthDeepDive — good fiber + fermented servings", () => {
  const day = mkDay({ fiber: 28 });
  const intakes = [
    mkIntake("fermented", 1),
    mkIntake("fermented", 1),
    mkIntake("prebiotic", 1),
  ];
  const gut = gutHealthDeepDive(day, intakes);

  assert.ok(gut.fiberPct >= 90, `Expected fiberPct ≥ 90 at 28 g, got ${gut.fiberPct}`);
  assert.strictEqual(gut.fiberStatus, "gut");
  assert.strictEqual(gut.fermentedCount, 2);
  assert.strictEqual(gut.prebioticCount, 1);
  assert.strictEqual(gut.fermentedStatus, "aktiv");
  assert.ok(gut.gutScore >= 55, `Expected gutScore ≥ 55, got ${gut.gutScore}`);
  assert.ok(["aktiv", "optimal"].includes(gut.gutBand));
  assertAllFinite(gut);
});

test("gutHealthDeepDive — fiber capped at 120 % (≤ 36 g overflow)", () => {
  const day = mkDay({ fiber: 40 });
  const gut = gutHealthDeepDive(day, []);
  assert.strictEqual(gut.fiberPct, 120, "fiberPct cap at 120 % for excess fiber");
  assertAllFinite(gut);
});

test("gutHealthDeepDive — deterministic (same input → same output)", () => {
  const day = mkDay({ fiber: 22 });
  const intakes = [mkIntake("fermented"), mkIntake("prebiotic")];
  const r1 = gutHealthDeepDive(day, intakes);
  const r2 = gutHealthDeepDive(day, intakes);
  assert.deepStrictEqual(r1, r2, "gutHealthDeepDive must be deterministic");
});

test("gutHealthDeepDive — filters intakes to fermented/prebiotic only", () => {
  const day = mkDay({ fiber: 15 });
  const intakes = [
    mkIntake("hydration", 2),
    mkIntake("caffeine", 80),
    mkIntake("supplement", 1),
    mkIntake("fermented", 1),
  ];
  const gut = gutHealthDeepDive(day, intakes);
  // Only the fermented entry should count
  assert.strictEqual(gut.fermentedCount, 1);
  assert.strictEqual(gut.prebioticCount, 0);
  assertAllFinite(gut);
});

test("gutBrainInsight — insufficient data (< 14 days)", () => {
  const hist = Array.from({ length: 10 }, (_, i) =>
    mkDay({ date: `2026-06-${String(i + 1).padStart(2, "0")}` }),
  );
  const insight = gutBrainInsight(hist);
  assert.strictEqual(insight.status, "insufficient");
  assert.strictEqual(insight.daysAnalyzed, 10);
  assert.ok(insight.insight.includes("14"), "Should mention 14 days in message");
  assertAllFinite(insight);
});

test("gutBrainInsight — sufficient data returns ok status", () => {
  // Build 28 days of history ending with today. Alternate high/low fiber days.
  const hist = Array.from({ length: 28 }, (_, i) =>
    mkDay({
      date: `2026-05-${String(i + 1).padStart(2, "0")}`,
      fiber: i % 2 === 0 ? 28 : 12,
      mood: i % 2 === 0 ? 4.0 : 3.0,
      focus: i % 2 === 0 ? 4.0 : 3.0,
    }),
  );
  const insight = gutBrainInsight(hist);
  assert.strictEqual(insight.status, "ok");
  assert.ok(insight.daysAnalyzed >= 14, "Should analyze ≥ 14 days");
  assert.ok(insight.highFiberDays > 0, "Should detect high-fiber days");
  assert.ok(insight.lowFiberDays > 0, "Should detect low-fiber days");
  assert.ok(insight.insight.length > 0, "Insight text must be non-empty");
  assert.ok(insight.mindLink.length > 0, "mindLink must be non-empty");
  assert.ok(Math.abs(insight.correlationMood) <= 1, "correlationMood must be in [-1, 1]");
  assert.ok(Math.abs(insight.correlationFocus) <= 1, "correlationFocus must be in [-1, 1]");
  assertAllFinite(insight);
});

test("gutBrainInsight — deterministic (same history → same output)", () => {
  const hist = Array.from({ length: 20 }, (_, i) =>
    mkDay({ date: `2026-06-${String(i + 1).padStart(2, "0")}`, fiber: 18 + (i % 5) }),
  );
  const r1 = gutBrainInsight(hist);
  const r2 = gutBrainInsight(hist);
  assert.deepStrictEqual(r1, r2, "gutBrainInsight must be deterministic");
});

test("gutBrainInsight — no NaN on constant fiber (zero variance)", () => {
  // All days have the same fiber → Pearson denominator is 0
  const hist = Array.from({ length: 20 }, (_, i) =>
    mkDay({ date: `2026-06-${String(i + 1).padStart(2, "0")}`, fiber: 20, mood: 3.5, focus: 3.0 }),
  );
  const insight = gutBrainInsight(hist);
  assert.strictEqual(insight.correlationMood, 0, "Pearson on constant input must be 0, not NaN");
  assert.strictEqual(insight.correlationFocus, 0, "Pearson on constant input must be 0, not NaN");
  assertAllFinite(insight);
});

test("gutBrainInsight — caps window at 56 days", () => {
  // Build 90-day history
  const hist = Array.from({ length: 90 }, (_, i) =>
    mkDay({ date: `2026-03-${String(i + 1).padStart(2, "0")}`, fiber: 20 }),
  );
  const insight = gutBrainInsight(hist);
  // Should only analyze last 56 days
  assert.ok(insight.daysAnalyzed <= 56, `Expected ≤ 56 days analyzed, got ${insight.daysAnalyzed}`);
  assertAllFinite(insight);
});

test("GUT_RELEVANT_TAGS, FERMENTED_SOURCES, PREBIOTIC_SOURCES exports are well-formed", () => {
  assert.ok(GUT_RELEVANT_TAGS.length > 0, "GUT_RELEVANT_TAGS must be non-empty");
  assert.ok(FERMENTED_SOURCES.length > 0, "FERMENTED_SOURCES must be non-empty");
  assert.ok(PREBIOTIC_SOURCES.length > 0, "PREBIOTIC_SOURCES must be non-empty");

  for (const s of FERMENTED_SOURCES) {
    assert.strictEqual(s.kind, "fermented", `FERMENTED_SOURCES entry "${s.label}" must have kind="fermented"`);
    assert.ok(s.label.length > 0);
  }
  for (const s of PREBIOTIC_SOURCES) {
    assert.strictEqual(s.kind, "prebiotic", `PREBIOTIC_SOURCES entry "${s.label}" must have kind="prebiotic"`);
    assert.ok(s.label.length > 0);
  }
});

// ============================================================
// INTERVENTIONS-MATCHER
// ============================================================

test("interventionsMatcher: deterministic — same input yields same output", () => {
  const day = mkDay({ stress: 3.8, mood: 2.4, focus: 2.6 });
  const hist = histWithLoads(Array.from({ length: 30 }, () => 80));
  const a = interventionsMatcher(day, hist, 48, PROTOCOL_LIBRARY);
  const b = interventionsMatcher(day, hist, 48, PROTOCOL_LIBRARY);
  assert.deepStrictEqual(a, b, "interventionsMatcher must be deterministic");
});

test("interventionsMatcher: returns topN results ranked 1..N", () => {
  const day = mkDay({ stress: 4.0, mood: 2.0, focus: 2.0 });
  const hist = histWithLoads(Array.from({ length: 20 }, () => 70));
  const results = interventionsMatcher(day, hist, 45, PROTOCOL_LIBRARY, 5);
  assert.equal(results.length, 5, "should return exactly topN results");
  results.forEach((r, i) => {
    assert.equal(r.rank, i + 1, `rank at index ${i} must be ${i + 1}`);
  });
  assert.ok(results[0].isTopMatch, "first result must be isTopMatch");
  results.slice(1).forEach((r) => assert.ok(!r.isTopMatch, "only first is isTopMatch"));
});

test("interventionsMatcher: results are sorted by matchScore desc", () => {
  const day = mkDay({ stress: 4.2, mood: 2.0, focus: 2.0 });
  const hist = histWithLoads(Array.from({ length: 28 }, () => 80));
  const results = interventionsMatcher(day, hist, 40, PROTOCOL_LIBRARY);
  for (let i = 1; i < results.length; i++) {
    assert.ok(
      results[i - 1].matchScore >= results[i].matchScore,
      `results[${i - 1}].matchScore (${results[i - 1].matchScore}) must be >= results[${i}].matchScore (${results[i].matchScore})`,
    );
  }
});

test("interventionsMatcher: high-stress state favours breathwork protocols", () => {
  const day = mkDay({ stress: 5.0, mood: 2.0, focus: 2.0 });
  const hist = histWithLoads(Array.from({ length: 28 }, () => 80));
  const results = interventionsMatcher(day, hist, 40, PROTOCOL_LIBRARY, 5);
  const top3Ids = results.slice(0, 3).map((r) => r.protocol.id);
  const breathworkIds = ["pr-box-breathing", "pr-coherence", "pr-nsdr-mind", "pr-body-scan", "pr-micro-meditation", "pr-progressive-relaxation", "pr-nsdr-reset"];
  const hasBreathwork = top3Ids.some((id) => breathworkIds.includes(id));
  assert.ok(hasBreathwork, `High-stress state should have at least one breathwork protocol in top 3, got: ${top3Ids.join(", ")}`);
});

test("interventionsMatcher: all reason strings are non-empty", () => {
  const day = mkDay({ stress: 3.0, mood: 3.0, focus: 3.0 });
  const hist = histWithLoads(Array.from({ length: 20 }, () => 60));
  const results = interventionsMatcher(day, hist, 65, PROTOCOL_LIBRARY, 5);
  results.forEach((r, i) => {
    assert.ok(r.reason.length > 5, `result[${i}].reason is too short or empty`);
  });
});

test("interventionsMatcher: scores are 0-100 with no NaN", () => {
  const day = mkDay({ stress: 4.5 });
  const hist = histWithLoads(Array.from({ length: 28 }, () => 85));
  const results = interventionsMatcher(day, hist, 55, PROTOCOL_LIBRARY);
  assertAllFinite(results);
  results.forEach((r, i) => {
    assert.ok(r.matchScore >= 0 && r.matchScore <= 100, `matchScore out of range at index ${i}: ${r.matchScore}`);
  });
});

test("interventionsMatcher: empty history does not throw", () => {
  const day = mkDay();
  const results = interventionsMatcher(day, [day], 60, PROTOCOL_LIBRARY, 3);
  assert.ok(results.length <= 3);
  assertAllFinite(results);
});

// ============================================================
// MOOD-KORRELATION
// ============================================================

test("moodCorrelation: insufficient when < 14 days", () => {
  const hist = histWithLoads(Array.from({ length: 10 }, () => 70));
  const result = moodCorrelation(hist);
  assert.equal(result.status, "insufficient");
  assert.equal(result.daysAnalyzed, 10);
  assert.equal(result.minDaysRequired, 14);
  assert.equal(result.factors.length, 0);
  assert.equal(result.topFactor, null);
});

test("moodCorrelation: ok status with >= 14 days", () => {
  const hist = histWithLoads(Array.from({ length: 30 }, () => 75));
  const result = moodCorrelation(hist);
  assert.equal(result.status, "ok");
  assert.equal(result.daysAnalyzed, 30);
  assertAllFinite(result);
});

test("moodCorrelation: deterministic for same history", () => {
  const hist = histWithLoads(Array.from({ length: 30 }, () => 80));
  const a = moodCorrelation(hist);
  const b = moodCorrelation(hist);
  assert.deepStrictEqual(a, b);
});

test("moodCorrelation: factors sorted by strength desc", () => {
  const hist = histWithLoads(Array.from({ length: 30 }, () => 75));
  const result = moodCorrelation(hist);
  for (let i = 1; i < result.factors.length; i++) {
    assert.ok(
      result.factors[i - 1].strength >= result.factors[i].strength,
      `factors not sorted: [${i - 1}].strength=${result.factors[i - 1].strength} < [${i}].strength=${result.factors[i].strength}`,
    );
  }
});

test("moodCorrelation: all factors have strength in 0-1", () => {
  const hist = histWithLoads(Array.from({ length: 40 }, () => 80));
  const result = moodCorrelation(hist);
  result.factors.forEach((f, i) => {
    assert.ok(f.strength >= 0 && f.strength <= 1, `factor[${i}].strength out of range: ${f.strength}`);
  });
});

test("moodCorrelation: topFactor matches first factor when factors exist", () => {
  const hist = histWithLoads(Array.from({ length: 30 }, () => 75));
  const result = moodCorrelation(hist);
  if (result.factors.length > 0) {
    assert.deepStrictEqual(result.topFactor, result.factors[0]);
  } else {
    assert.equal(result.topFactor, null);
  }
});

test("moodCorrelation: no NaN on minimal valid history", () => {
  const hist = histWithLoads(Array.from({ length: 14 }, () => 60));
  const result = moodCorrelation(hist);
  assertAllFinite(result);
});

// ============================================================
// RESILIENZ-AUFBAUPROGRAMM
// ============================================================

test("buildResilienzProgram: deterministic — same inputs yield same output", () => {
  const hist = histWithLoads(Array.from({ length: 60 }, () => 80));
  const a = buildResilienzProgram("2026-05-01", hist);
  const b = buildResilienzProgram("2026-05-01", hist);
  assert.deepStrictEqual(a, b);
});

test("buildResilienzProgram: week 1, day 1 when start = today", () => {
  const today = mkDay({ date: "2026-06-28" });
  const result = buildResilienzProgram("2026-06-28", [today]);
  assert.equal(result.currentDay, 1);
  assert.equal(result.currentWeek, 1);
  assert.equal(result.phase, "foundation");
  assert.equal(result.phaseWeek, 1);
  assert.ok(!result.programComplete);
});

test("buildResilienzProgram: correct phase mapping for all weeks", () => {
  const phasesByWeek: Record<number, string> = {
    1: "foundation", 2: "foundation", 3: "foundation",
    4: "adaptation", 5: "adaptation", 6: "adaptation",
    7: "peak", 8: "peak", 9: "peak",
    10: "integration", 11: "integration", 12: "integration",
  };
  for (const [weekStr, expectedPhase] of Object.entries(phasesByWeek)) {
    const week = Number(weekStr);
    // Construct a history that puts us in this week
    const daysElapsed = (week - 1) * 7;
    const startDate = "2026-01-01";
    // Build a fake history spanning from startDate + daysElapsed days
    const nDays = daysElapsed + 1;
    const hist = Array.from({ length: nDays }, (_, i) => {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      return mkDay({ date: d.toISOString().slice(0, 10) });
    });
    const result = buildResilienzProgram(startDate, hist);
    assert.equal(result.phase, expectedPhase, `Week ${week} should be phase "${expectedPhase}", got "${result.phase}"`);
    assert.equal(result.currentWeek, week, `Expected currentWeek ${week}, got ${result.currentWeek}`);
  }
});

test("buildResilienzProgram: programComplete after 84 days", () => {
  const startDate = "2026-01-01";
  const hist = Array.from({ length: 85 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 0, 1 + i));
    return mkDay({ date: d.toISOString().slice(0, 10) });
  });
  const result = buildResilienzProgram(startDate, hist);
  assert.ok(result.programComplete, "Program should be complete after 84+ days");
  assert.equal(result.progressPct, 100);
});

test("buildResilienzProgram: progressPct is 0-100", () => {
  const hist = histWithLoads(Array.from({ length: 40 }, () => 75));
  const result = buildResilienzProgram("2026-05-20", hist);
  assert.ok(result.progressPct >= 0 && result.progressPct <= 100, `progressPct out of range: ${result.progressPct}`);
});

test("buildResilienzProgram: no NaN in any field", () => {
  const hist = histWithLoads(Array.from({ length: 30 }, () => 80));
  const result = buildResilienzProgram("2026-05-28", hist);
  assertAllFinite(result);
});

test("buildResilienzProgram: streak counts consecutive breathworkDone days", () => {
  const startDate = "2026-06-20";
  // Last 3 days have breathworkDone = true, one before that = false
  const hist = [
    mkDay({ date: "2026-06-20", breathworkDone: false }),
    mkDay({ date: "2026-06-21", breathworkDone: true }),
    mkDay({ date: "2026-06-22", breathworkDone: true }),
    mkDay({ date: "2026-06-23", breathworkDone: false }),
    mkDay({ date: "2026-06-24", breathworkDone: true }),
    mkDay({ date: "2026-06-25", breathworkDone: true }),
    mkDay({ date: "2026-06-26", breathworkDone: true }),
  ];
  const result = buildResilienzProgram(startDate, hist);
  assert.equal(result.streak, 3, `Expected streak 3, got ${result.streak}`);
});

test("buildResilienzProgram: HRV adaptation delta is numeric", () => {
  const hist = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 4, 1 + i));
    return mkDay({ date: d.toISOString().slice(0, 10), hrv: 55 + i * 0.5 });
  });
  const result = buildResilienzProgram("2026-05-15", hist);
  assert.ok(typeof result.adaptation.delta === "number" && Number.isFinite(result.adaptation.delta));
});

test("buildResilienzProgram: score is unaffected (does not call computeScore)", () => {
  // Guard: buildResilienzProgram is a pure function of dates + HRV — never touches score.
  // We just assert that the return type has no `score` key.
  const hist = histWithLoads(Array.from({ length: 20 }, () => 80));
  const result = buildResilienzProgram("2026-06-08", hist) as unknown as Record<string, unknown>;
  assert.ok(!("score" in result), "buildResilienzProgram must not return a score field");
});

// ============================================================
// customSupplementAdherence — personal supplement stack
// ============================================================

const SUPP_TODAY = "2026-07-02";

function mkSupp(id: string, name: string): CustomSupplement {
  return { id, name, targetAmount: 1, unit: "Kapsel" };
}

function mkSuppIntake(over: Partial<FuelIntake>): FuelIntake {
  return {
    id: over.id ?? `fi-${Math.random().toString(36).slice(2)}`,
    date: SUPP_TODAY,
    kind: "supplement",
    label: "X",
    amount: 0.5,
    at: 0,
    ...over,
  } as FuelIntake;
}

test("customSupplementAdherence: empty stack returns null (fallback path)", () => {
  assert.equal(customSupplementAdherence([], [], SUPP_TODAY), null);
  assert.equal(
    customSupplementAdherence([], [mkSuppIntake({ label: "Magnesium" })], SUPP_TODAY),
    null,
  );
});

test("customSupplementAdherence: adherence = taken/total from own stack", () => {
  const stack = [mkSupp("a", "Kreatin"), mkSupp("b", "Magnesium"), mkSupp("c", "Omega-3"), mkSupp("d", "Zink")];
  const intakes = [
    mkSuppIntake({ label: "Kreatin" }),
    mkSuppIntake({ label: "Magnesium" }),
  ];
  assert.equal(customSupplementAdherence(stack, intakes, SUPP_TODAY), 0.5);
  // All taken → 1, none taken → 0
  const all = stack.map((s) => mkSuppIntake({ label: s.name }));
  assert.equal(customSupplementAdherence(stack, all, SUPP_TODAY), 1);
  assert.equal(customSupplementAdherence(stack, [], SUPP_TODAY), 0);
});

test("customSupplementAdherence: daily reset — yesterday's intakes never count", () => {
  const stack = [mkSupp("a", "Kreatin"), mkSupp("b", "Magnesium")];
  const intakes = [
    mkSuppIntake({ label: "Kreatin", date: "2026-07-01" }),
    mkSuppIntake({ label: "Magnesium", date: "2026-07-01" }),
  ];
  assert.equal(customSupplementAdherence(stack, intakes, SUPP_TODAY), 0);
});

test("customSupplementAdherence: unknown labels and non-supplement kinds are ignored", () => {
  const stack = [mkSupp("a", "Kreatin"), mkSupp("b", "Magnesium")];
  const intakes = [
    mkSuppIntake({ label: "Vitamin C" }), // not in stack
    mkSuppIntake({ label: "Kreatin", kind: "hydration" }), // wrong kind
    mkSuppIntake({ label: "Kreatin" }), // counts
    mkSuppIntake({ label: "Kreatin" }), // duplicate — still one stack item
  ];
  assert.equal(customSupplementAdherence(stack, intakes, SUPP_TODAY), 0.5);
});

test("customSupplementAdherence: result is always clamped to 0..1", () => {
  const stack = [mkSupp("a", "Kreatin")];
  const intakes = [mkSuppIntake({ label: "Kreatin" }), mkSuppIntake({ label: "Kreatin" })];
  const v = customSupplementAdherence(stack, intakes, SUPP_TODAY);
  assert.ok(v !== null && v >= 0 && v <= 1);
});

function suppHist(dates: string[]): DayMetrics[] {
  return dates.map((date) => mkDay({ date }));
}
const SUPP_DATES = ["2026-06-30", "2026-07-01", "2026-07-02"];

test("perSupplementAdherence: empty stack or empty history returns []", () => {
  assert.deepEqual(perSupplementAdherence([], [], suppHist(SUPP_DATES)), []);
  assert.deepEqual(perSupplementAdherence([mkSupp("a", "Kreatin")], [], []), []);
});

test("perSupplementAdherence: per-item ratio over the window, sorted worst-first", () => {
  const stack = [mkSupp("a", "Kreatin"), mkSupp("b", "Magnesium")];
  const intakes = [
    mkSuppIntake({ label: "Kreatin", date: "2026-06-30" }),
    mkSuppIntake({ label: "Kreatin", date: "2026-07-01" }),
    mkSuppIntake({ label: "Kreatin", date: "2026-07-02" }),
    mkSuppIntake({ label: "Magnesium", date: "2026-07-02" }),
  ];
  const rows = perSupplementAdherence(stack, intakes, suppHist(SUPP_DATES));
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, "Magnesium");
  assert.equal(rows[0].pct, 33);
  assert.equal(rows[1].name, "Kreatin");
  assert.equal(rows[1].pct, 100);
});

test("perSupplementAdherence: addedAt excludes days before the supplement existed", () => {
  const addedAt = new Date("2026-07-02T00:00:00Z").getTime();
  const stack = [{ ...mkSupp("a", "Zink"), addedAt }];
  // Never taken on its only eligible day → 0%, not penalized for the days before it existed.
  const rows = perSupplementAdherence(stack, [], suppHist(SUPP_DATES));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].daysTracked, 1);
  assert.equal(rows[0].pct, 0);
});

test("perSupplementAdherence: renamed supplement counts old-label intakes via aliases", () => {
  const stack = [{ ...mkSupp("a", "Omega-3 Premium"), aliases: ["Omega-3"] }];
  const intakes = [
    mkSuppIntake({ label: "Omega-3", date: "2026-06-30" }),
    mkSuppIntake({ label: "Omega-3 Premium", date: "2026-07-01" }),
  ];
  const rows = perSupplementAdherence(stack, intakes, suppHist(SUPP_DATES));
  assert.equal(rows[0].pct, 67);
});

// ============================================================
// renameSupplementIntakes — rename keeps today's checkmark
// ============================================================

test("renameSupplementIntakes: today's matching intake follows the new name (checkmark survives)", () => {
  const stack = [mkSupp("a", "Omega-3 Premium")];
  const intakes = [mkSuppIntake({ label: "Kreatin" }), mkSuppIntake({ label: "Omega-3" })];
  const renamed = renameSupplementIntakes(intakes, "Omega-3", "Omega-3 Premium", SUPP_TODAY);
  assert.equal(renamed.filter((i) => i.label === "Omega-3 Premium").length, 1);
  assert.equal(renamed.filter((i) => i.label === "Omega-3").length, 0);
  assert.equal(renamed.find((i) => i.label === "Kreatin")?.label, "Kreatin");
  // The whole point: adherence stays 1 after the rename instead of dropping to 0.
  assert.equal(customSupplementAdherence(stack, renamed, SUPP_TODAY), 1);
  assert.equal(customSupplementAdherence(stack, intakes, SUPP_TODAY), 0);
});

test("renameSupplementIntakes: past days, other kinds and other labels stay untouched", () => {
  const yesterday = mkSuppIntake({ label: "Omega-3", date: "2026-07-01" });
  const hydration = mkSuppIntake({ label: "Omega-3", kind: "hydration" });
  const other = mkSuppIntake({ label: "Magnesium" });
  const renamed = renameSupplementIntakes(
    [yesterday, hydration, other],
    "Omega-3",
    "Omega-3 Premium",
    SUPP_TODAY,
  );
  assert.equal(renamed[0]!.label, "Omega-3", "yesterday's history must stay honest");
  assert.equal(renamed[1]!.label, "Omega-3", "non-supplement kinds must not be renamed");
  assert.equal(renamed[2]!.label, "Magnesium");
});

test("renameSupplementIntakes: no match / no-op rename returns the same array reference", () => {
  const intakes = [mkSuppIntake({ label: "Kreatin" })];
  assert.equal(renameSupplementIntakes(intakes, "Omega-3", "Omega-3 Premium", SUPP_TODAY), intakes);
  assert.equal(renameSupplementIntakes(intakes, "Kreatin", "Kreatin", SUPP_TODAY), intakes);
  assert.equal(renameSupplementIntakes(intakes, "", "Neu", SUPP_TODAY), intakes);
  assert.equal(renameSupplementIntakes(intakes, "Kreatin", "", SUPP_TODAY), intakes);
});

test("renameSupplementIntakes: idempotent — applying the rename twice changes nothing more", () => {
  const intakes = [mkSuppIntake({ label: "Omega-3" })];
  const once = renameSupplementIntakes(intakes, "Omega-3", "Omega-3 Premium", SUPP_TODAY);
  const twice = renameSupplementIntakes(once, "Omega-3", "Omega-3 Premium", SUPP_TODAY);
  assert.equal(twice, once, "second application must be a no-op (same reference)");
});

// ============================================================
// recordSupplementAlias — rename history so multi-day matchers
// (loop streaks, history grouping) survive a rename
// ============================================================

test("recordSupplementAlias: rename appends the old name", () => {
  assert.deepEqual(recordSupplementAlias(undefined, "Omega-3", "Fischöl Premium"), ["Omega-3"]);
});

test("recordSupplementAlias: chained renames accumulate oldest-first, deduped", () => {
  const first = recordSupplementAlias(undefined, "Omega-3", "Fischöl Premium");
  const second = recordSupplementAlias(first, "Fischöl Premium", "Fischöl Ultra");
  assert.deepEqual(second, ["Omega-3", "Fischöl Premium"]);
  // Renaming through an already-known alias must not duplicate it.
  const third = recordSupplementAlias(second, "Fischöl Ultra", "Omega-3 Gold");
  const fourth = recordSupplementAlias(third, "Omega-3 Gold", "Fischöl Ultra");
  assert.deepEqual(fourth, ["Omega-3", "Fischöl Premium", "Omega-3 Gold"]);
});

test("recordSupplementAlias: renaming back to a former name drops it from the aliases", () => {
  const aliases = recordSupplementAlias(["Omega-3"], "Fischöl Premium", "Omega-3");
  assert.deepEqual(aliases, ["Fischöl Premium"], "current name must never be its own alias");
});

test("recordSupplementAlias: no-op inputs leave the aliases unchanged", () => {
  assert.equal(recordSupplementAlias(undefined, "Kreatin", "Kreatin"), undefined);
  assert.equal(recordSupplementAlias(undefined, "", "Neu"), undefined);
  assert.equal(recordSupplementAlias(undefined, "Alt", ""), undefined);
  assert.deepEqual(recordSupplementAlias(["Alt"], "Kreatin", "Kreatin"), ["Alt"]);
});

// ============================================================
// migrateSupplementStrings — legacy free-text migration
// ============================================================

test("migrateSupplementStrings: deterministic ids, default 1 Kapsel", () => {
  const a = migrateSupplementStrings(["Vitamin D3", "Omega-3"]);
  const b = migrateSupplementStrings(["Vitamin D3", "Omega-3"]);
  assert.deepEqual(a, b, "same input must yield byte-identical migration");
  assert.equal(a.length, 2);
  for (const s of a) {
    assert.equal(s.targetAmount, 1);
    assert.equal(s.unit, "Kapsel");
    assert.ok(s.id.startsWith("migrated-supp-"));
  }
  assert.notEqual(a[0]!.id, a[1]!.id);
});

test("migrateSupplementStrings: trims, drops empties, handles undefined", () => {
  assert.deepEqual(migrateSupplementStrings(undefined), []);
  assert.deepEqual(migrateSupplementStrings([]), []);
  const out = migrateSupplementStrings(["  Magnesium  ", "", "   "]);
  assert.equal(out.length, 1);
  assert.equal(out[0]!.name, "Magnesium");
});

// ============================================================
// microFoodSuggestions — every micronutrient gap must show foods
// ============================================================

test("microFoodSuggestions: every MICRO_DEFS nutrient yields 3-5 plausible suggestions", () => {
  const { items } = micronutrients(mkDay());
  assert.ok(items.length > 0, "micronutrients() must report items");
  for (const item of items) {
    const suggestions = microFoodSuggestions(item.name);
    assert.ok(
      suggestions.length >= 3 && suggestions.length <= 5,
      `"${item.name}" must yield 3-5 suggestions, got ${suggestions.length} — keep MICRO_FOOD_MAP in sync with MICRO_DEFS`,
    );
    for (const s of suggestions) {
      assert.ok(s.name.length > 0, `"${item.name}": suggestion needs a name`);
      assert.ok(s.portion.length > 0, `"${item.name}": ${s.name} needs a portion`);
      assert.ok(s.calories > 0, `"${item.name}": ${s.name} must have kcal > 0`);
      assert.ok(
        s.coveragePct >= 1 && s.coveragePct <= 100,
        `"${item.name}": ${s.name} coveragePct must be 1-100, got ${s.coveragePct}`,
      );
      assert.ok(s.protein >= 0 && s.carbs >= 0 && s.fat >= 0 && s.fiber >= 0,
        `"${item.name}": ${s.name} macros must be non-negative`);
      assertAllFinite(s, `${item.name}/${s.name}`);
    }
  }
});

test("microFoodSuggestions: deterministic and sorted by coverage descending", () => {
  const { items } = micronutrients(mkDay());
  for (const item of items) {
    const first = microFoodSuggestions(item.name);
    const second = microFoodSuggestions(item.name);
    assert.deepEqual(second, first, `"${item.name}": two calls must be identical`);
    for (let i = 1; i < first.length; i++) {
      assert.ok(
        first[i - 1]!.coveragePct >= first[i]!.coveragePct,
        `"${item.name}": suggestions must be sorted by coveragePct descending`,
      );
    }
  }
});

test("microFoodSuggestions: unknown nutrient returns empty list, never throws", () => {
  assert.deepEqual(microFoodSuggestions("Unobtainium"), []);
  assert.deepEqual(microFoodSuggestions(""), []);
});

// ============================================================
// gutContributions + gutRecommendation — Darm-Score sources
// ============================================================

/** Build a gut-source FuelIntake with a unique id/label for contribution tests. */
function mkGutIntake(
  id: string,
  kind: FuelIntake["kind"],
  amount = 1,
  label = id,
): FuelIntake {
  return { id, date: "2026-07-02", kind, label, amount, at: 0 };
}

test("gutContributions: share percentages of all entries sum to ~100 %", () => {
  const rows = gutContributions([
    mkGutIntake("kefir", "fermented", 1),
    mkGutIntake("joghurt", "fermented", 2),
    mkGutIntake("floh", "prebiotic", 1),
    mkGutIntake("inulin", "prebiotic", 1),
  ]);
  assert.equal(rows.length, 4);
  const sum = rows.reduce((s, r) => s + r.sharePct, 0);
  assert.ok(
    Math.abs(sum - 100) <= 2,
    `share percentages must sum to ~100 (rounding tolerance), got ${sum}`,
  );
  for (const r of rows) {
    assert.ok(r.sharePct >= 0 && r.sharePct <= 100, `sharePct in [0,100], got ${r.sharePct}`);
  }
  assertAllFinite(rows);
});

test("gutContributions: fermented folds in 2 g, prebiotic 5 g per serving", () => {
  const rows = gutContributions([
    mkGutIntake("kefir", "fermented", 1),
    mkGutIntake("floh", "prebiotic", 1),
  ]);
  const ferment = rows.find((r) => r.id === "kefir");
  const prebio = rows.find((r) => r.id === "floh");
  assert.equal(ferment?.fiberG, 2, "1 fermented serving must fold in 2 g");
  assert.equal(prebio?.fiberG, 5, "1 prebiotic serving must fold in 5 g");
  // Shares mirror the 2:5 ratio (total 7 g)
  assert.equal(prebio?.sharePct, Math.round((5 / 7) * 100));
  assert.equal(ferment?.sharePct, Math.round((2 / 7) * 100));
  // Multiple servings scale linearly
  const scaled = gutContributions([mkGutIntake("joghurt", "fermented", 3)]);
  assert.equal(scaled[0]!.fiberG, 6, "3 fermented servings → 6 g");
  assert.equal(scaled[0]!.sharePct, 100, "single entry owns 100 % of the fold-in");
});

test("gutContributions: sorted largest first, non-gut kinds filtered out", () => {
  const rows = gutContributions([
    mkGutIntake("kefir", "fermented", 1), // 2 g
    mkGutIntake("wasser", "hydration", 2),
    mkGutIntake("espresso", "caffeine", 80),
    mkGutIntake("magnesium", "supplement", 1),
    mkGutIntake("floh", "prebiotic", 1), // 5 g
  ]);
  assert.equal(rows.length, 2, "only fermented/prebiotic entries may appear");
  assert.deepEqual(
    rows.map((r) => r.id),
    ["floh", "kefir"],
    "largest fold-in first",
  );
  assert.ok(rows.every((r) => r.kind === "fermented" || r.kind === "prebiotic"));
});

test("gutContributions: empty intake list yields empty contribution list", () => {
  assert.deepEqual(gutContributions([]), []);
  // Non-gut-only input is equivalent to empty
  assert.deepEqual(gutContributions([mkGutIntake("wasser", "hydration", 1)]), []);
});

test("gutContributions: deterministic (same input → byte-identical output)", () => {
  const intakes = [
    mkGutIntake("kefir", "fermented", 2),
    mkGutIntake("floh", "prebiotic", 1),
  ];
  assert.deepStrictEqual(gutContributions(intakes), gutContributions(intakes));
});

test("gutRecommendation: missing fermented source → ferment recommendation", () => {
  // No intakes at all → fermented gap has top priority
  const status = gutHealthDeepDive(mkDay({ fiber: 10 }), []);
  assert.equal(status.fermentedCount, 0);
  const rec = gutRecommendation(status);
  assert.ok(rec.includes("fermentierte"), `expected ferment recommendation, got: ${rec}`);
});

test("gutRecommendation: fermented covered, prebiotic missing → prebiotic recommendation", () => {
  const status = gutHealthDeepDive(mkDay({ fiber: 10 }), [
    mkGutIntake("kefir", "fermented", 1),
  ]);
  assert.equal(status.prebioticCount, 0);
  const rec = gutRecommendation(status);
  assert.ok(rec.includes("präbiotische"), `expected prebiotic recommendation, got: ${rec}`);
});

test("gutRecommendation: both sources covered but fiber under 90 % → fiber recommendation", () => {
  const status = gutHealthDeepDive(mkDay({ fiber: 15 }), [
    mkGutIntake("kefir", "fermented", 1),
    mkGutIntake("floh", "prebiotic", 1),
  ]);
  assert.ok(status.fiberPct < 90);
  const rec = gutRecommendation(status);
  assert.ok(rec.includes("Ballaststoff"), `expected fiber recommendation, got: ${rec}`);
});

test("gutRecommendation: all three areas covered → positive default line", () => {
  const status = gutHealthDeepDive(mkDay({ fiber: 30 }), [
    mkGutIntake("kefir", "fermented", 1),
    mkGutIntake("floh", "prebiotic", 1),
  ]);
  assert.ok(status.fiberPct >= 90);
  const rec = gutRecommendation(status);
  assert.ok(rec.includes("abgedeckt"), `expected all-covered line, got: ${rec}`);
  assert.ok(rec.length > 0);
});
