/**
 * Kap. 17 — regression tests for the Core-Engine KPI calc functions.
 * Pure-function fixtures only (no DB); computeAdminKpis' fetch/suppression
 * wiring is covered indirectly via these building blocks plus route review.
 */
import { describe, it, expect } from "vitest";
import {
  computeDataCoverage,
  computeScoreStability,
  computeRecommendationOutcome,
  computeSafetyCompliance,
  type PillarKey,
} from "./kpis";
import type { DailyHealthSummary, Score, OutcomeFeedback, PrivacyRequest } from "@workspace/db";

function summary(overrides: Partial<DailyHealthSummary> & { date: string }): DailyHealthSummary {
  return {
    id: `s-${overrides.date}`,
    userId: "u1",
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
    dataQualityScore: null,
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
  } as DailyHealthSummary;
}

function score(overrides: Partial<Score> & { date: string; biologicalScore: number | null }): Score {
  return {
    id: `sc-${overrides.date}`,
    userId: "u1",
    foodloopLifeScore: null,
    fuelScore: null,
    moveScore: null,
    recoverScore: null,
    mindScore: null,
    consistencyScore: null,
    lifestyleScore: null,
    explanationJson: null,
    connectorVersion: null,
    qualityModelVersion: null,
    featureVersion: null,
    scoreModelVersion: null,
    recommendationPolicyVersion: null,
    coachPromptVersion: null,
    createdAt: new Date(),
    ...overrides,
  } as Score;
}

function feedback(overrides: Partial<OutcomeFeedback> & { recommendationId: string }): OutcomeFeedback {
  return {
    id: `f-${overrides.recommendationId}`,
    userId: "u1",
    date: "2026-01-01",
    adherenceStatus: null,
    subjectiveEffect: null,
    biometricMetricKey: null,
    biometricDelta: null,
    outcomeDelta: null,
    safetyStatus: null,
    safetyNote: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as OutcomeFeedback;
}

function privacyRequest(overrides: Partial<PrivacyRequest> & { id: string }): PrivacyRequest {
  return {
    userId: "u1",
    subjectEmail: null,
    type: "export",
    status: "completed",
    note: null,
    createdAt: new Date(),
    dueAt: null,
    resolvedAt: null,
    ...overrides,
  } as PrivacyRequest;
}

describe("computeDataCoverage", () => {
  it("computes per-pillar coverage from the columns that feed each pillar (single-user cohort)", () => {
    const summaries = [
      summary({ date: "2026-01-01", avgHrv: 50, steps: 8000, dataQualityScore: 90 }),
      summary({ date: "2026-01-02", sleepDuration: 400, dataQualityScore: 80 }),
      summary({ date: "2026-01-03" }), // no data at all
    ];
    const result = computeDataCoverage(summaries, 3);

    const byPillar = new Map(result.pillarCoverage.map((p) => [p.pillar, p]));
    expect(byPillar.get("recover" as PillarKey)!.daysWithData).toBe(2); // day1 (hrv) + day2 (sleep)
    expect(byPillar.get("move" as PillarKey)!.daysWithData).toBe(1); // day1 (steps)
    expect(byPillar.get("fuel" as PillarKey)!.daysWithData).toBe(0);
    expect(byPillar.get("mind" as PillarKey)!.daysWithData).toBe(0);
    expect(byPillar.get("recover" as PillarKey)!.coveragePct).toBeCloseTo((2 / 3) * 100);
    expect(result.avgQualityScore).toBeCloseTo(85);
    expect(result.daysWithQualityScore).toBe(2);
  });

  it("divides by user-days (totalDays x cohortSize), never exceeding 100% for multi-user cohorts", () => {
    const summaries = [
      summary({ date: "2026-01-01", userId: "u1", avgHrv: 50 }),
      summary({ date: "2026-01-02", userId: "u1", avgHrv: 51 }),
      summary({ date: "2026-01-01", userId: "u2", avgHrv: 52 }),
      summary({ date: "2026-01-02", userId: "u2", avgHrv: 53 }),
    ];
    // 2 users x 2 days = 4 user-days; all 4 rows have recover data -> 100%, not 200%.
    const result = computeDataCoverage(summaries, 2, 2);
    const recover = result.pillarCoverage.find((p) => p.pillar === "recover")!;
    expect(recover.daysWithData).toBe(4);
    expect(recover.coveragePct).toBeCloseTo(100);
    expect(recover.coveragePct).toBeLessThanOrEqual(100);
  });

  it("returns null avgQualityScore and zeroed coverage when there is no data", () => {
    const result = computeDataCoverage([], 7);
    expect(result.avgQualityScore).toBeNull();
    for (const p of result.pillarCoverage) {
      expect(p.coveragePct).toBe(0);
      expect(p.daysWithData).toBe(0);
    }
  });
});

describe("computeScoreStability", () => {
  it("flags a large score jump as unexpected when the underlying signals barely moved", () => {
    const summaries = [
      summary({ date: "2026-01-01", sleepDuration: 420, steps: 8000, avgHrv: 55 }),
      summary({ date: "2026-01-02", sleepDuration: 425, steps: 8100, avgHrv: 56 }),
    ];
    const scores = [
      score({ date: "2026-01-01", biologicalScore: 60 }),
      score({ date: "2026-01-02", biologicalScore: 80 }), // +20, but signals barely changed
    ];
    const result = computeScoreStability(scores, summaries);
    expect(result.totalTransitions).toBe(1);
    expect(result.unexpectedJumpRate).toBe(1);
  });

  it("does not flag a large score jump when the underlying signals changed substantially", () => {
    const summaries = [
      summary({ date: "2026-01-01", sleepDuration: 300, steps: 3000, avgHrv: 40 }),
      summary({ date: "2026-01-02", sleepDuration: 480, steps: 12000, avgHrv: 70 }),
    ];
    const scores = [
      score({ date: "2026-01-01", biologicalScore: 50 }),
      score({ date: "2026-01-02", biologicalScore: 75 }),
    ];
    const result = computeScoreStability(scores, summaries);
    expect(result.unexpectedJumpRate).toBe(0);
  });

  it("computes explainability rate from topDriver/topBlocker presence", () => {
    const scores = [
      score({ date: "2026-01-01", biologicalScore: 60, explanationJson: { topDriver: "sleep" } }),
      score({ date: "2026-01-02", biologicalScore: 62, explanationJson: { topBlocker: "steps" } }),
      score({ date: "2026-01-03", biologicalScore: 61, explanationJson: {} }),
    ];
    const result = computeScoreStability(scores, []);
    expect(result.totalScores).toBe(3);
    expect(result.explainabilityRate).toBeCloseTo(2 / 3);
  });

  it("returns nulls when there is no data", () => {
    const result = computeScoreStability([], []);
    expect(result.unexpectedJumpRate).toBeNull();
    expect(result.explainabilityRate).toBeNull();
  });

  it("never treats two different users' same-day rows as one transition", () => {
    // Same calendar dates, two users, wildly different scores — if these were
    // sorted/compared cross-user this would look like huge day-to-day jumps.
    const summaries = [
      summary({ date: "2026-01-01", userId: "u1", sleepDuration: 420, steps: 8000, avgHrv: 55 }),
      summary({ date: "2026-01-02", userId: "u1", sleepDuration: 421, steps: 8010, avgHrv: 56 }),
      summary({ date: "2026-01-01", userId: "u2", sleepDuration: 300, steps: 3000, avgHrv: 40 }),
      summary({ date: "2026-01-02", userId: "u2", sleepDuration: 305, steps: 3050, avgHrv: 41 }),
    ];
    const scores = [
      score({ date: "2026-01-01", userId: "u1", biologicalScore: 60 }),
      score({ date: "2026-01-02", userId: "u1", biologicalScore: 62 }), // small in-user move
      score({ date: "2026-01-01", userId: "u2", biologicalScore: 20 }),
      score({ date: "2026-01-02", userId: "u2", biologicalScore: 22 }), // small in-user move
    ];
    const result = computeScoreStability(scores, summaries);
    // Only 2 valid within-user transitions (u1: 60->62, u2: 20->22), never
    // cross-user pairs like u1's 62 -> u2's 20.
    expect(result.totalTransitions).toBe(2);
    expect(result.unexpectedJumpRate).toBe(0);
  });
});

describe("computeRecommendationOutcome", () => {
  it("computes adherence, helpfulness, and recovery delta from rated feedback only", () => {
    const feedbackRows = [
      feedback({ recommendationId: "r1", adherenceStatus: "done", subjectiveEffect: "better", outcomeDelta: 2 }),
      feedback({ recommendationId: "r2", adherenceStatus: "not_done", subjectiveEffect: "worse", outcomeDelta: -1 }),
      feedback({ recommendationId: "r3" }), // unrated — excluded from rates
    ];
    const kinds = new Map([
      ["r1", "recovery_protocol"],
      ["r2", "plan_adjustment"],
      ["r3", "daily_action"],
    ]);
    const result = computeRecommendationOutcome(feedbackRows, kinds);
    expect(result.adherenceSampleSize).toBe(2);
    expect(result.adherenceRate).toBeCloseTo(0.5);
    expect(result.helpfulnessSampleSize).toBe(2);
    expect(result.perceivedHelpfulnessRate).toBeCloseTo(0.5);
    expect(result.recoveryDeltaSampleSize).toBe(2);
    expect(result.nextDayRecoveryDelta).toBeCloseTo(0.5);
  });

  it("excludes outcomeDelta from recommendations whose kind isn't recovery_protocol/plan_adjustment", () => {
    const feedbackRows = [
      feedback({ recommendationId: "r1", outcomeDelta: 2 }), // recovery_protocol -> counted
      feedback({ recommendationId: "r2", outcomeDelta: 99 }), // daily_action -> excluded
      feedback({ recommendationId: "r3", outcomeDelta: 5 }), // unknown kind -> excluded
    ];
    const kinds = new Map([
      ["r1", "recovery_protocol"],
      ["r2", "daily_action"],
    ]);
    const result = computeRecommendationOutcome(feedbackRows, kinds);
    expect(result.recoveryDeltaSampleSize).toBe(1);
    expect(result.nextDayRecoveryDelta).toBeCloseTo(2);
  });

  it("returns nulls when there is no feedback", () => {
    const result = computeRecommendationOutcome([]);
    expect(result.adherenceRate).toBeNull();
    expect(result.perceivedHelpfulnessRate).toBeNull();
    expect(result.nextDayRecoveryDelta).toBeNull();
  });
});

describe("computeSafetyCompliance", () => {
  it("computes unsafe rate against total recommendations, not just rated ones", () => {
    const feedbackRows = [
      feedback({ recommendationId: "r1", safetyStatus: "red_flag" }),
      feedback({ recommendationId: "r2", safetyStatus: "aborted" }),
    ];
    const result = computeSafetyCompliance(10, feedbackRows, []);
    expect(result.unsafeCount).toBe(1);
    expect(result.totalRecommendations).toBe(10);
    expect(result.unsafeRecommendationRate).toBeCloseTo(0.1);
  });

  it("computes export/delete SLA compliance from resolved requests only", () => {
    const requests = [
      privacyRequest({
        id: "p1",
        type: "export",
        resolvedAt: new Date("2026-01-05"),
        dueAt: new Date("2026-01-10"),
      }), // within SLA
      privacyRequest({
        id: "p2",
        type: "deletion",
        resolvedAt: new Date("2026-01-15"),
        dueAt: new Date("2026-01-10"),
      }), // missed SLA
      privacyRequest({ id: "p3", type: "correction", resolvedAt: new Date("2026-01-01") }), // wrong type, excluded
      privacyRequest({ id: "p4", type: "export", resolvedAt: null }), // unresolved, excluded
    ];
    const result = computeSafetyCompliance(0, [], requests);
    expect(result.slaSampleSize).toBe(2);
    expect(result.exportDeleteSlaCompliancePct).toBeCloseTo(50);
  });

  it("only counts requests resolved within the given window", () => {
    const requests = [
      privacyRequest({ id: "p1", type: "export", resolvedAt: new Date("2026-01-05"), dueAt: null }), // in window
      privacyRequest({ id: "p2", type: "export", resolvedAt: new Date("2025-12-01"), dueAt: null }), // before window
      privacyRequest({ id: "p3", type: "export", resolvedAt: new Date("2026-02-01"), dueAt: null }), // after window
    ];
    const result = computeSafetyCompliance(0, [], requests, "2026-01-01", "2026-01-31");
    expect(result.slaSampleSize).toBe(1);
  });

  it("returns nulls when there is nothing to measure", () => {
    const result = computeSafetyCompliance(0, [], []);
    expect(result.unsafeRecommendationRate).toBeNull();
    expect(result.exportDeleteSlaCompliancePct).toBeNull();
  });
});
