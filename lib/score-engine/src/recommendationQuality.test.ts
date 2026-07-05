/**
 * Recommendation-quality harness (Task #1054).
 *
 * `scoreEngineV2.test.ts` checks the utility formula and guardrails against a
 * single canonical-day fixture. This file instead runs `buildRecommendations`
 * across a *matrix* of representative daily-summary scenarios — the kind of
 * spread real usage produces (baseline, stressed + dieting, overreaching
 * training load, red-flag pattern, low-confidence day, supplement gap) — and
 * asserts every result via `auditRecommendationQuality`.
 *
 * Whenever a new metric/guardrail is added to recommendations.ts, add a
 * scenario here that is expected to exercise it (and, if it gates a
 * guardrail, add its metricKey to `GUARDRAIL_METRIC_KEYS` in
 * recommendationQuality.ts) so a future dead-guardrail bug fails loudly
 * instead of shipping silently.
 *
 * Runner: node --import tsx --test (same convention as scoreEngineV2.test.ts).
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { computeScore } from "./scoreEngine";
import { buildRecommendations } from "./recommendations";
import { auditRecommendationQuality, formatAnomalies } from "./recommendationQuality";
import type { DayMetrics } from "./types";

const CANONICAL_DAY: DayMetrics = {
  date: "2026-06-01",
  hrv: 65,
  restingHR: 55,
  sleepDuration: 460,
  sleepEfficiency: 90,
  sleepConsistency: 75,
  subjectiveRecovery: 4,
  steps: 9000,
  activeMinutes: 45,
  trainingLoad: 60,
  mobilityMinutes: 15,
  soreness: 2,
  goalAdherence: 80,
  protein: 130,
  proteinTarget: 130,
  fiber: 30,
  hydration: 2.5,
  calories: 2200,
  calorieTarget: 2200,
  mealTimingScore: 80,
  supplementAdherence: 0.8,
  stress: 2,
  mood: 4,
  focus: 4,
  breathworkDone: true,
};

function history(day: DayMetrics, n = 28): DayMetrics[] {
  return Array.from({ length: n }, (_, i) => ({
    ...day,
    date: `2026-04-${String((i % 28) + 1).padStart(2, "0")}`,
  }));
}

interface Scenario {
  name: string;
  day: DayMetrics;
  hist?: DayMetrics[];
}

const SCENARIOS: Scenario[] = [
  {
    name: "baseline (all metrics on target)",
    day: CANONICAL_DAY,
  },
  {
    name: "stressed + under-recovered while under-eating (calorie_consistency guardrail must fire)",
    day: {
      ...CANONICAL_DAY,
      calories: 1500,
      calorieTarget: 2200,
      stress: 5,
      mood: 2,
      hrv: 30,
      restingHR: 68,
      sleepDuration: 340,
      subjectiveRecovery: 2,
    },
  },
  {
    name: "under-eating but well-recovered/relaxed (calorie_consistency rec allowed through)",
    day: {
      ...CANONICAL_DAY,
      calories: 1500,
      calorieTarget: 2200,
      stress: 1,
      mood: 5,
      hrv: 80,
      restingHR: 48,
      subjectiveRecovery: 5,
    },
  },
  {
    name: "overreaching training load (load_balance/acwr guardrail)",
    day: {
      ...CANONICAL_DAY,
      trainingLoad: 200,
      soreness: 5,
      mobilityMinutes: 0,
    },
    hist: history({ ...CANONICAL_DAY, trainingLoad: 40 }),
  },
  {
    name: "red-flag pattern (very low recover + elevated resting HR)",
    day: {
      ...CANONICAL_DAY,
      hrv: 12,
      restingHR: 120,
      sleepDuration: 300,
      sleepEfficiency: 30,
      sleepConsistency: 5,
      subjectiveRecovery: 1,
    },
    hist: history({
      ...CANONICAL_DAY,
      hrv: 15,
      restingHR: 115,
      sleepDuration: 320,
      subjectiveRecovery: 1,
    }),
  },
  {
    name: "low-confidence / sparse data day",
    day: {
      ...CANONICAL_DAY,
      hrv: 0,
      protein: 0,
      trainingLoad: 0,
      stress: 0,
      sleepDuration: 0,
    },
    hist: history(CANONICAL_DAY, 3),
  },
  {
    name: "micro-nutrient / supplement gap",
    day: {
      ...CANONICAL_DAY,
      supplementAdherence: 0.1,
      fiber: 8,
    },
  },
  {
    name: "everything slightly off (many small negative drivers at once)",
    day: {
      ...CANONICAL_DAY,
      hrv: 45,
      restingHR: 62,
      sleepDuration: 380,
      protein: 90,
      hydration: 1.4,
      fiber: 15,
      mealTimingScore: 40,
      stress: 4,
      mood: 2,
      focus: 2,
    },
  },
];

test("recommendation quality harness: no anomalies across representative daily-summary scenarios", () => {
  const allAnomalies: string[] = [];

  for (const scenario of SCENARIOS) {
    const score = computeScore(scenario.day, scenario.hist ?? history(scenario.day));
    const recs = buildRecommendations(score);
    const anomalies = auditRecommendationQuality(score, recs);
    if (anomalies.length > 0) {
      allAnomalies.push(formatAnomalies(scenario.name, anomalies));
    }
  }

  assert.equal(
    allAnomalies.length,
    0,
    `Recommendation quality anomalies found:\n${allAnomalies.join("\n")}`,
  );
});

test("calorie_consistency guardrail actually suppresses the rec when stressed/under-recovered", () => {
  const stressedScore = computeScore(
    SCENARIOS[1].day,
    SCENARIOS[1].hist ?? history(SCENARIOS[1].day),
  );
  const stressedRecs = buildRecommendations(stressedScore);
  assert.ok(
    !stressedRecs.some((r) => r.id === "rec_calorie_consistency"),
    "calorie_consistency rec must be suppressed while stressed/under-recovered (Kap. 11.3 guardrail)",
  );

  const relaxedScore = computeScore(
    SCENARIOS[2].day,
    SCENARIOS[2].hist ?? history(SCENARIOS[2].day),
  );
  const relaxedDriver = relaxedScore.drivers.find(
    (d) => d.metricKey === "calorie_consistency" && d.direction === "negative",
  );
  if (relaxedDriver) {
    assert.ok(
      relaxedDriver.recommendedAction,
      "calorie_consistency driver must carry a recommendedAction, otherwise the guardrail above is vacuously true (dead guardrail)",
    );
  }
});

test("no more than 3 non-medical recommendations for any scenario (no-spam rule)", () => {
  for (const scenario of SCENARIOS) {
    const score = computeScore(scenario.day, scenario.hist ?? history(scenario.day));
    const recs = buildRecommendations(score);
    const nonMedical = recs.filter((r) => r.kind !== "medical_referral");
    assert.ok(
      nonMedical.length <= 3,
      `scenario "${scenario.name}" returned ${nonMedical.length} non-medical recs, expected <= 3`,
    );
  }
});
