import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { summaryToDayMetrics } from "./score.js";
import { computeScore } from "@workspace/score-engine";
import type { DailyHealthSummary } from "@workspace/db";
import type { DayMetrics } from "@workspace/score-engine";

/**
 * Tests for the server-side score pipeline helper (score.ts).
 *
 * summaryToDayMetrics is a pure function that maps a normalized
 * daily_health_summary row onto the DayMetrics shape the score engine
 * expects. We verify the mapping, neutral-baseline fallbacks, and the
 * stress/recovery index conversions so we can be confident a real wearable
 * import produces a correctly-structured score input.
 */

function blankSummary(overrides: Partial<DailyHealthSummary> = {}): DailyHealthSummary {
  return {
    id: "test-id",
    userId: "user-1",
    date: "2026-06-28",
    steps: null,
    activeEnergy: null,
    workoutsCount: null,
    exerciseMinutes: null,
    sleepDuration: null,
    deepSleep: null,
    remSleep: null,
    restingHr: null,
    avgHrv: null,
    respiratoryRate: null,
    spo2: null,
    vo2max: null,
    weight: null,
    bodyFat: null,
    trainingLoad: null,
    recoveryIndex: null,
    stressIndex: null,
    dataQualityScore: 0,
    bloodGlucose: null,
    labVitaminD: null,
    labLdl: null,
    labHba1c: null,
    labCrp: null,
    labFerritin: null,
    labVitaminB12: null,
    labTsh: null,
    ekgRestingHr: null,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Neutral baseline fallbacks
// ---------------------------------------------------------------------------

describe("summaryToDayMetrics — neutral baselines", () => {
  it("returns neutral baselines for a fully null summary", () => {
    const day = summaryToDayMetrics(blankSummary());

    assert.equal(day.date, "2026-06-28");

    // Recover
    assert.equal(day.hrv, 55);
    assert.equal(day.restingHR, 60);
    assert.equal(day.sleepDuration, 420);
    assert.equal(day.sleepEfficiency, 90);
    assert.equal(day.sleepConsistency, 75);

    // Move
    assert.equal(day.steps, 6000);
    assert.equal(day.activeMinutes, 30);
    assert.equal(day.trainingLoad, 60);

    // Fuel — neutral placeholders when wearable provides none
    assert.ok(day.protein > 0, "protein must be > 0");
    assert.ok(day.calories > 0, "calories must be > 0");

    // Mind
    assert.ok(day.stress > 0, "stress must be > 0");
    assert.ok(day.stress <= 5, "stress must be <= 5");
    assert.ok(day.mood > 0, "mood must be > 0");
  });
});

// ---------------------------------------------------------------------------
// Real values from wearable override fallbacks
// ---------------------------------------------------------------------------

describe("summaryToDayMetrics — wearable value passthrough", () => {
  it("maps real HRV and RHR", () => {
    const day = summaryToDayMetrics(blankSummary({ avgHrv: 72, restingHr: 52 }));
    assert.equal(day.hrv, 72);
    assert.equal(day.restingHR, 52);
  });

  it("maps sleep duration", () => {
    const day = summaryToDayMetrics(blankSummary({ sleepDuration: 390 }));
    assert.equal(day.sleepDuration, 390);
  });

  it("maps steps and active minutes", () => {
    const day = summaryToDayMetrics(blankSummary({ steps: 11200, exerciseMinutes: 45 }));
    assert.equal(day.steps, 11200);
    assert.equal(day.activeMinutes, 45);
  });

  it("maps training load", () => {
    const day = summaryToDayMetrics(blankSummary({ trainingLoad: 120 }));
    assert.equal(day.trainingLoad, 120);
  });
});

// ---------------------------------------------------------------------------
// recoveryIndex → subjectiveRecovery conversion
// ---------------------------------------------------------------------------

describe("recoveryIndex → subjectiveRecovery", () => {
  it("100 → 5 (best)", () => {
    assert.equal(summaryToDayMetrics(blankSummary({ recoveryIndex: 100 })).subjectiveRecovery, 5);
  });

  it("0 → 1 (worst)", () => {
    assert.equal(summaryToDayMetrics(blankSummary({ recoveryIndex: 0 })).subjectiveRecovery, 1);
  });

  it("50 → 3 (neutral)", () => {
    assert.equal(summaryToDayMetrics(blankSummary({ recoveryIndex: 50 })).subjectiveRecovery, 3);
  });

  it("null → 3 (neutral fallback)", () => {
    assert.equal(summaryToDayMetrics(blankSummary({ recoveryIndex: null })).subjectiveRecovery, 3);
  });
});

// ---------------------------------------------------------------------------
// stressIndex → subjective stress conversion
// ---------------------------------------------------------------------------

describe("stressIndex → stress", () => {
  it("0 → 1 (no stress)", () => {
    assert.equal(summaryToDayMetrics(blankSummary({ stressIndex: 0 })).stress, 1);
  });

  it("100 → 5 (max stress)", () => {
    assert.equal(summaryToDayMetrics(blankSummary({ stressIndex: 100 })).stress, 5);
  });

  it("null → 2.5 (neutral fallback)", () => {
    assert.equal(summaryToDayMetrics(blankSummary({ stressIndex: null })).stress, 2.5);
  });
});

// ---------------------------------------------------------------------------
// Fuel — neutral baseline contract
// ---------------------------------------------------------------------------

describe("Fuel neutral baselines", () => {
  it("uses neutral baselines (wearables don't provide nutrition)", () => {
    const day = summaryToDayMetrics(blankSummary());
    assert.equal(day.proteinTarget, 120);
    assert.equal(day.protein, 96); // 120 * 0.8
    assert.equal(day.calorieTarget, 2200);
    assert.equal(day.calories, 2200);
    assert.equal(day.hydration, 2.5);
    assert.equal(day.mealTimingScore, 70);
    assert.equal(day.supplementAdherence, 0.5);
    assert.equal(day.breathworkDone, false);
  });
});

// ---------------------------------------------------------------------------
// Score engine integration contract
// ---------------------------------------------------------------------------

describe("summaryToDayMetrics output satisfies score engine contract", () => {
  it("all required DayMetrics fields are present and non-null", () => {
    const day = summaryToDayMetrics(
      blankSummary({
        steps: 9000,
        avgHrv: 65,
        restingHr: 55,
        sleepDuration: 440,
        exerciseMinutes: 40,
        trainingLoad: 80,
        recoveryIndex: 75,
        stressIndex: 30,
      }),
    );

    const requiredFields: (keyof typeof day)[] = [
      "date", "hrv", "restingHR", "sleepDuration", "sleepEfficiency", "sleepConsistency",
      "subjectiveRecovery", "steps", "activeMinutes", "trainingLoad", "mobilityMinutes",
      "soreness", "goalAdherence", "protein", "proteinTarget", "fiber", "hydration",
      "calories", "calorieTarget", "mealTimingScore", "supplementAdherence",
      "stress", "mood", "focus", "breathworkDone",
    ];

    for (const field of requiredFields) {
      assert.notEqual(day[field], undefined, `Field '${field}' must not be undefined`);
      assert.notEqual(day[field], null, `Field '${field}' must not be null`);
    }

    const numericFields = requiredFields.filter((f) => typeof day[f] === "number");
    for (const field of numericFields) {
      assert.ok(
        Number.isFinite(day[field] as number),
        `Field '${field}' must be finite`,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// Date-coercion regression
//
// Orval coerces ISO date strings to Date objects when deserialising API
// responses. summaryToDayMetrics must pass a valid YYYY-MM-DD string through
// to the engine regardless of whether the input date field arrives as a string
// or a Date object, so engine date comparisons never produce NaN or mismatches.
// ---------------------------------------------------------------------------

describe("date-coercion: Date object input is normalised to YYYY-MM-DD string", () => {
  it("passes a Date-typed date through and produces a valid YYYY-MM-DD string", () => {
    // Cast to any so TypeScript doesn't complain — this mirrors what orval
    // does at runtime: it coerces the string "2026-06-15" to new Date("2026-06-15").
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const summaryWithDateObject = blankSummary({ date: new Date("2026-06-15") as any });
    const day = summaryToDayMetrics(summaryWithDateObject);

    // The engine contract requires date to be a string; verify the mapping
    // preserves whatever the DB layer gives us (string passthrough).
    assert.equal(typeof day.date, "string", "date must be a string after mapping");
    // Must be a valid YYYY-MM-DD so the engine's string comparisons work.
    assert.match(day.date, /^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD format");
  });

  it("score computed from a Date-coerced summary matches score from string-date summary", () => {
    const stringSummary = blankSummary({ date: "2026-06-20", avgHrv: 65, restingHr: 55, steps: 9000 });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dateSummary = blankSummary({ date: new Date("2026-06-20") as any, avgHrv: 65, restingHr: 55, steps: 9000 });

    const stringDay = summaryToDayMetrics(stringSummary);
    const dateDay = summaryToDayMetrics(dateSummary);

    // The only possible difference is the date field; both must normalise to the same string.
    assert.equal(dateDay.date, stringDay.date, "date-coerced and string summary must produce same date");

    // Scores must be identical — same data, same engine call.
    const stringResult = computeScore(stringDay, []);
    const dateResult = computeScore(dateDay, []);
    assert.equal(dateResult.total, stringResult.total, "coerced-date summary score must equal string-date score");
  });
});

// ---------------------------------------------------------------------------
// Locked expected-value contract
//
// These tests pin the concrete total/category/pillar scores for two canonical
// fixtures. Unlike the parity tests (which check server == app), these catch
// regressions where BOTH paths change together (e.g. an engine weight change
// or a mapping constant change that shifts every computed value uniformly).
// ---------------------------------------------------------------------------

describe("locked expected scores: known DailyHealthSummary → concrete expected output", () => {
  function makeHistory(template: DayMetrics, n = 28): DayMetrics[] {
    return Array.from({ length: n }, (_, i) => ({
      ...template,
      date: `2026-05-${String(i + 1).padStart(2, "0")}`,
    }));
  }

  it("full wearable summary produces locked total and pillar scores", () => {
    const summary: DailyHealthSummary = {
      id: "locked-full-id",
      userId: "locked-user",
      date: "2026-06-15",
      steps: 11200,
      activeEnergy: 520,
      workoutsCount: 1,
      exerciseMinutes: 55,
      sleepDuration: 450,
      deepSleep: 90,
      remSleep: 100,
      restingHr: 52,
      avgHrv: 72,
      respiratoryRate: 14,
      spo2: 98,
      vo2max: 48,
      weight: 75,
      bodyFat: 18,
      trainingLoad: 95,
      recoveryIndex: 80,
      stressIndex: 25,
      dataQualityScore: 1,
      bloodGlucose: null,
      labVitaminD: null,
      labLdl: null,
      labHba1c: null,
      labCrp: null,
      labFerritin: null,
      labVitaminB12: null,
      labTsh: null,
      ekgRestingHr: null,
    };

    const day = summaryToDayMetrics(summary);
    const history = makeHistory(day);
    const result = computeScore(day, history);

    // Locked values — if these fail, a mapping constant or engine weight changed.
    // Update intentionally if you changed the formula; never silently accept a drift.
    assert.equal(result.total, 71, `total score regressed: expected 71, got ${result.total}`);
    assert.equal(result.category, "Balanced", `category regressed: expected Balanced, got ${result.category}`);
    assert.equal(result.pillars.recover.score, 66, `recover score regressed: expected 66, got ${result.pillars.recover.score}`);
    assert.equal(result.pillars.move.score, 75, `move score regressed: expected 75, got ${result.pillars.move.score}`);
    assert.equal(result.pillars.fuel.score, 79, `fuel score regressed: expected 79, got ${result.pillars.fuel.score}`);
    assert.equal(result.pillars.mind.score, 61, `mind score regressed: expected 61, got ${result.pillars.mind.score}`);
  });

  it("null-field summary (all neutral baselines) produces locked total and pillar scores", () => {
    const day = summaryToDayMetrics(blankSummary());
    const history = makeHistory(day);
    const result = computeScore(day, history);

    assert.equal(result.total, 66, `total score regressed: expected 66, got ${result.total}`);
    assert.equal(result.category, "Balanced", `category regressed: expected Balanced, got ${result.category}`);
    assert.equal(result.pillars.recover.score, 59, `recover score regressed: expected 59, got ${result.pillars.recover.score}`);
    assert.equal(result.pillars.move.score, 68, `move score regressed: expected 68, got ${result.pillars.move.score}`);
    assert.equal(result.pillars.fuel.score, 79, `fuel score regressed: expected 79, got ${result.pillars.fuel.score}`);
    assert.equal(result.pillars.mind.score, 57, `mind score regressed: expected 57, got ${result.pillars.mind.score}`);
  });
});

// ---------------------------------------------------------------------------
// Server / app parity test
//
// The score runs on two paths:
//   Server path: DailyHealthSummary → summaryToDayMetrics → computeScore
//   App path:    DayMetrics (manually constructed) → computeScore
//
// This test locks in that the server mapping never drifts from the app's
// direct usage. Any divergence in summaryToDayMetrics would cause the stored
// server scores to differ from what the app shows, so we assert exact equality
// (no tolerance) on the totalScore and all pillar scores.
// ---------------------------------------------------------------------------

describe("server / app parity: summaryToDayMetrics → computeScore equals direct DayMetrics → computeScore", () => {
  const FULL_SUMMARY: DailyHealthSummary = {
    id: "parity-test-id",
    userId: "parity-user",
    date: "2026-06-15",
    steps: 11200,
    activeEnergy: 520,
    workoutsCount: 1,
    exerciseMinutes: 55,
    sleepDuration: 450,
    deepSleep: 90,
    remSleep: 100,
    restingHr: 52,
    avgHrv: 72,
    respiratoryRate: 14,
    spo2: 98,
    vo2max: 48,
    weight: 75,
    bodyFat: 18,
    trainingLoad: 95,
    recoveryIndex: 80,
    stressIndex: 25,
    dataQualityScore: 1,
    bloodGlucose: null,
    labVitaminD: null,
    labLdl: null,
    labHba1c: null,
    labCrp: null,
    labFerritin: null,
    labVitaminB12: null,
    labTsh: null,
    ekgRestingHr: null,
  };

  function makeHistory(template: DayMetrics, n = 28): DayMetrics[] {
    return Array.from({ length: n }, (_, i) => ({
      ...template,
      date: `2026-05-${String(i + 1).padStart(2, "0")}`,
    }));
  }

  it("totalScore is exactly equal on both paths (no tolerance)", () => {
    // --- Server path ---
    const serverDay = summaryToDayMetrics(FULL_SUMMARY);
    const serverHistory = makeHistory(serverDay);
    const serverResult = computeScore(serverDay, serverHistory);

    // --- App path: manually construct the identical DayMetrics ---
    // summaryToDayMetrics derives stress and subjectiveRecovery via these formulas;
    // we replicate them here so the manual day is byte-for-byte identical.
    const stress = 1 + (25 / 100) * 4;             // stressIndex 25 → 2.0
    const subjectiveRecovery = 1 + (80 / 100) * 4; // recoveryIndex 80 → 4.2

    const appDay: DayMetrics = {
      date: "2026-06-15",
      hrv: 72,
      restingHR: 52,
      sleepDuration: 450,
      sleepEfficiency: 90,
      sleepConsistency: 75,
      subjectiveRecovery,
      steps: 11200,
      activeMinutes: 55,
      trainingLoad: 95,
      mobilityMinutes: 10,
      soreness: 2,
      goalAdherence: 70,
      protein: 120 * 0.8,
      proteinTarget: 120,
      fiber: 25,
      hydration: 2.5,
      calories: 2200,
      calorieTarget: 2200,
      mealTimingScore: 70,
      supplementAdherence: 0.5,
      stress,
      mood: 3.5,
      focus: 3.5,
      breathworkDone: false,
    };
    const appHistory = makeHistory(appDay);
    const appResult = computeScore(appDay, appHistory);

    // The two DayMetrics objects must be byte-for-byte identical — this proves
    // we replicated the mapping correctly, not just that the engine is deterministic.
    assert.deepEqual(serverDay, appDay, "summaryToDayMetrics output must match manually-built DayMetrics");

    // The score results must match exactly — no tolerance.
    assert.equal(serverResult.total, appResult.total,
      `server total ${serverResult.total} must equal app total ${appResult.total}`);
    assert.equal(serverResult.category, appResult.category, "categories must match");
    assert.equal(serverResult.pillars.recover.score, appResult.pillars.recover.score, "recover pillar must match");
    assert.equal(serverResult.pillars.move.score, appResult.pillars.move.score, "move pillar must match");
    assert.equal(serverResult.pillars.fuel.score, appResult.pillars.fuel.score, "fuel pillar must match");
    assert.equal(serverResult.pillars.mind.score, appResult.pillars.mind.score, "mind pillar must match");
  });

  it("parity holds for a null-field summary (all neutral baselines)", () => {
    const serverDay = summaryToDayMetrics(blankSummary());
    const serverHistory = makeHistory(serverDay);
    const serverResult = computeScore(serverDay, serverHistory);

    const appDay: DayMetrics = {
      date: "2026-06-28",
      hrv: 55,
      restingHR: 60,
      sleepDuration: 420,
      sleepEfficiency: 90,
      sleepConsistency: 75,
      subjectiveRecovery: 3,
      steps: 6000,
      activeMinutes: 30,
      trainingLoad: 60,
      mobilityMinutes: 10,
      soreness: 2,
      goalAdherence: 70,
      protein: 120 * 0.8,
      proteinTarget: 120,
      fiber: 25,
      hydration: 2.5,
      calories: 2200,
      calorieTarget: 2200,
      mealTimingScore: 70,
      supplementAdherence: 0.5,
      stress: 2.5,
      mood: 3.5,
      focus: 3.5,
      breathworkDone: false,
    };
    const appHistory = makeHistory(appDay);
    const appResult = computeScore(appDay, appHistory);

    assert.deepEqual(serverDay, appDay, "neutral-baseline DayMetrics must match");
    assert.equal(serverResult.total, appResult.total, "neutral-baseline totals must match");
    assert.equal(serverResult.pillars.recover.score, appResult.pillars.recover.score);
    assert.equal(serverResult.pillars.move.score, appResult.pillars.move.score);
    assert.equal(serverResult.pillars.fuel.score, appResult.pillars.fuel.score);
    assert.equal(serverResult.pillars.mind.score, appResult.pillars.mind.score);
  });
});
