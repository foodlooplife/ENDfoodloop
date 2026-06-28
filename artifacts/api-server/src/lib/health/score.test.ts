import { describe, it, expect } from "vitest";

import { summaryToDayMetrics } from "./score.js";
import type { DailyHealthSummary } from "@workspace/db";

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
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Neutral baseline fallbacks
// ---------------------------------------------------------------------------

describe("summaryToDayMetrics — neutral baselines", () => {
  it("returns neutral baselines for a fully null summary", () => {
    const day = summaryToDayMetrics(blankSummary());

    expect(day.date).toBe("2026-06-28");

    // Recover
    expect(day.hrv).toBe(55);
    expect(day.restingHR).toBe(60);
    expect(day.sleepDuration).toBe(420);
    expect(day.sleepEfficiency).toBe(90);
    expect(day.sleepConsistency).toBe(75);

    // Move
    expect(day.steps).toBe(6000);
    expect(day.activeMinutes).toBe(30);
    expect(day.trainingLoad).toBe(60);

    // Fuel — neutral placeholders when wearable provides none
    expect(day.protein).toBeGreaterThan(0);
    expect(day.calories).toBeGreaterThan(0);

    // Mind
    expect(day.stress).toBeGreaterThan(0);
    expect(day.stress).toBeLessThanOrEqual(5);
    expect(day.mood).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Real values from wearable override fallbacks
// ---------------------------------------------------------------------------

describe("summaryToDayMetrics — wearable value passthrough", () => {
  it("maps real HRV and RHR", () => {
    const day = summaryToDayMetrics(blankSummary({ avgHrv: 72, restingHr: 52 }));
    expect(day.hrv).toBe(72);
    expect(day.restingHR).toBe(52);
  });

  it("maps sleep duration", () => {
    const day = summaryToDayMetrics(blankSummary({ sleepDuration: 390 }));
    expect(day.sleepDuration).toBe(390);
  });

  it("maps steps and active minutes", () => {
    const day = summaryToDayMetrics(blankSummary({ steps: 11200, exerciseMinutes: 45 }));
    expect(day.steps).toBe(11200);
    expect(day.activeMinutes).toBe(45);
  });

  it("maps training load", () => {
    const day = summaryToDayMetrics(blankSummary({ trainingLoad: 120 }));
    expect(day.trainingLoad).toBe(120);
  });
});

// ---------------------------------------------------------------------------
// recoveryIndex → subjectiveRecovery conversion
// ---------------------------------------------------------------------------

describe("recoveryIndex → subjectiveRecovery", () => {
  it("100 → 5 (best)", () => {
    expect(summaryToDayMetrics(blankSummary({ recoveryIndex: 100 })).subjectiveRecovery).toBe(5);
  });

  it("0 → 1 (worst)", () => {
    expect(summaryToDayMetrics(blankSummary({ recoveryIndex: 0 })).subjectiveRecovery).toBe(1);
  });

  it("50 → 3 (neutral)", () => {
    expect(summaryToDayMetrics(blankSummary({ recoveryIndex: 50 })).subjectiveRecovery).toBe(3);
  });

  it("null → 3 (neutral fallback)", () => {
    expect(summaryToDayMetrics(blankSummary({ recoveryIndex: null })).subjectiveRecovery).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// stressIndex → subjective stress conversion
// ---------------------------------------------------------------------------

describe("stressIndex → stress", () => {
  it("0 → 1 (no stress)", () => {
    expect(summaryToDayMetrics(blankSummary({ stressIndex: 0 })).stress).toBe(1);
  });

  it("100 → 5 (max stress)", () => {
    expect(summaryToDayMetrics(blankSummary({ stressIndex: 100 })).stress).toBe(5);
  });

  it("null → 2.5 (neutral fallback)", () => {
    expect(summaryToDayMetrics(blankSummary({ stressIndex: null })).stress).toBe(2.5);
  });
});

// ---------------------------------------------------------------------------
// Fuel — neutral baseline contract
// ---------------------------------------------------------------------------

describe("Fuel neutral baselines", () => {
  it("uses neutral baselines (wearables don't provide nutrition)", () => {
    const day = summaryToDayMetrics(blankSummary());
    expect(day.proteinTarget).toBe(120);
    expect(day.protein).toBe(96); // 120 * 0.8
    expect(day.calorieTarget).toBe(2200);
    expect(day.calories).toBe(2200);
    expect(day.hydration).toBe(2.5);
    expect(day.mealTimingScore).toBe(70);
    expect(day.supplementAdherence).toBe(0.5);
    expect(day.breathworkDone).toBe(false);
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
      expect(day[field], `Field '${field}' must not be undefined`).not.toBeUndefined();
      expect(day[field], `Field '${field}' must not be null`).not.toBeNull();
    }

    const numericFields = requiredFields.filter((f) => typeof day[f] === "number");
    for (const field of numericFields) {
      expect(Number.isFinite(day[field] as number), `Field '${field}' must be finite`).toBe(true);
    }
  });
});
