/**
 * Unit tests for the FHIR-nahe export mapping (src/lib/fhirMapping.ts).
 *
 * Verifies:
 *   1. Correct resource structure per mapper (Patient / Observation / ServiceRequest).
 *   2. No mixing of identity data into health/recommendation resources — only
 *      `mapUserToPatient` ever touches name/dateOfBirth/gender.
 *   3. Deterministic, pure output (same input -> same shape, no re-derivation
 *      of the score).
 */

import { describe, it, expect } from "vitest";
import {
  mapUserToPatient,
  mapHealthSummaryToObservations,
  mapWorkoutActivityToObservations,
  mapScoreToObservation,
  mapRecommendationToServiceRequest,
  buildFhirBundle,
} from "./fhirMapping.js";
import type { DailyHealthSummary, Recommendation, Score, User } from "@workspace/db";

const baseUser: Pick<User, "id" | "name" | "dateOfBirth" | "gender"> = {
  id: "11111111-1111-1111-1111-111111111111",
  name: "Max Mustermann",
  dateOfBirth: "1990-05-12",
  gender: "male",
};

const baseSummary: DailyHealthSummary = {
  id: "22222222-2222-2222-2222-222222222222",
  userId: baseUser.id,
  date: "2026-07-01",
  steps: 8200,
  activeEnergy: 420,
  workoutsCount: 1,
  exerciseMinutes: 35,
  sleepDuration: 7.2,
  deepSleep: 1.1,
  remSleep: 1.5,
  restingHr: 58,
  avgHrv: 62,
  respiratoryRate: 14,
  spo2: 97,
  vo2max: 44,
  weight: 78.5,
  bodyFat: 18,
  trainingLoad: 210,
  recoveryIndex: 0.7,
  stressIndex: 0.3,
  dataQualityScore: 0.9,
  bloodGlucose: 92,
  labVitaminD: 32,
  labLdl: 110,
  labHba1c: 5.2,
  labCrp: 0.5,
  labFerritin: 80,
  labVitaminB12: 400,
  labTsh: 1.8,
  ekgRestingHr: null,
};

const baseScore: Score = {
  id: "33333333-3333-3333-3333-333333333333",
  userId: baseUser.id,
  date: "2026-07-01",
  foodloopLifeScore: 78,
  biologicalScore: 74,
  fuelScore: 70,
  moveScore: 80,
  recoverScore: 68,
  mindScore: 75,
  consistencyScore: 60,
  lifestyleScore: 65,
  explanationJson: null,
  connectorVersion: "connector@1.0.0",
  qualityModelVersion: "quality@1.0.0",
  featureVersion: "features@1.0.0",
  scoreModelVersion: "score-engine@2.0.0",
  recommendationPolicyVersion: "recommendation-policy@1.0.0",
  coachPromptVersion: "coach-prompt@1.0.0",
  createdAt: new Date("2026-07-01T06:00:00Z"),
};

const baseRecommendation: Recommendation = {
  id: "44444444-4444-4444-4444-444444444444",
  userId: baseUser.id,
  date: "2026-07-01",
  category: "recover",
  priority: 2,
  recommendationText: "Geh heute 20 Minuten früher schlafen.",
  reason: "Deine HRV liegt unter deiner 7-Tage-Baseline.",
  inputMetricsJson: null,
  completed: false,
  connectorVersion: "connector@1.0.0",
  qualityModelVersion: "quality@1.0.0",
  featureVersion: "features@1.0.0",
  scoreModelVersion: "score-engine@2.0.0",
  recommendationPolicyVersion: "recommendation-policy@1.0.0",
  coachPromptVersion: "coach-prompt@1.0.0",
  createdAt: new Date("2026-07-01T06:00:00Z"),
};

describe("mapUserToPatient", () => {
  it("maps identity fields onto a Patient resource", () => {
    const patient = mapUserToPatient(baseUser);
    expect(patient.resourceType).toBe("Patient");
    expect(patient.id).toBe(baseUser.id);
    expect(patient.name).toEqual([{ text: "Max Mustermann" }]);
    expect(patient.birthDate).toBe("1990-05-12");
    expect(patient.gender).toBe("male");
  });

  it("omits absent identity fields instead of emitting nulls", () => {
    const patient = mapUserToPatient({ id: baseUser.id, name: null, dateOfBirth: null, gender: null });
    expect(patient).not.toHaveProperty("name");
    expect(patient).not.toHaveProperty("birthDate");
    expect(patient).not.toHaveProperty("gender");
  });
});

describe("mapHealthSummaryToObservations", () => {
  it("produces one Observation per non-null clinical metric, referencing the patient pseudonymously", () => {
    const observations = mapHealthSummaryToObservations(baseUser.id, baseSummary);
    expect(observations.length).toBeGreaterThan(0);
    for (const obs of observations) {
      expect(obs.resourceType).toBe("Observation");
      expect(obs.subject).toEqual({ reference: `Patient/${baseUser.id}` });
      // No identity leakage into health observations.
      expect(obs).not.toHaveProperty("name");
      expect(obs).not.toHaveProperty("birthDate");
    }
    // ekgRestingHr was null -> no observation for it.
    expect(observations.some((o) => (o.id as string).endsWith("-ekgRestingHr"))).toBe(false);
    expect(observations.some((o) => (o.id as string).endsWith("-avgHrv"))).toBe(true);
  });
});

describe("mapWorkoutActivityToObservations", () => {
  it("maps activity fields as category=activity Observations", () => {
    const observations = mapWorkoutActivityToObservations(baseUser.id, baseSummary);
    expect(observations.length).toBe(5);
    for (const obs of observations) {
      expect(obs.resourceType).toBe("Observation");
      const category = obs.category as { coding: { code: string }[] }[];
      expect(category[0].coding[0].code).toBe("activity");
    }
  });
});

describe("mapScoreToObservation", () => {
  it("maps the biological score without recomputing it", () => {
    const obs = mapScoreToObservation(baseUser.id, baseScore);
    expect(obs.resourceType).toBe("Observation");
    expect((obs.valueQuantity as { value: number }).value).toBe(baseScore.biologicalScore);
    const components = obs.component as { code: { coding: { code: string }[] }; valueQuantity: { value: number } }[];
    expect(components.length).toBe(4);
    const fuel = components.find((c) => c.code.coding[0].code === "fuelScore");
    expect(fuel?.valueQuantity.value).toBe(baseScore.fuelScore);
  });
});

describe("mapRecommendationToServiceRequest", () => {
  it("maps a recommendation as a proposal ServiceRequest, never a CarePlan/diagnosis", () => {
    const req = mapRecommendationToServiceRequest(baseUser.id, baseRecommendation);
    expect(req.resourceType).toBe("ServiceRequest");
    expect(req.intent).toBe("proposal");
    expect(req.status).toBe("active");
    expect((req.code as { text: string }).text).toBe(baseRecommendation.recommendationText);
  });

  it("marks completed recommendations as completed status", () => {
    const req = mapRecommendationToServiceRequest(baseUser.id, { ...baseRecommendation, completed: true });
    expect(req.status).toBe("completed");
  });
});

describe("buildFhirBundle", () => {
  it("assembles exactly one Patient plus Observations/ServiceRequests, keeping identity separate", () => {
    const bundle = buildFhirBundle({
      user: baseUser,
      dailySummaries: [baseSummary],
      scores: [baseScore],
      recommendations: [baseRecommendation],
    });

    expect(bundle.resourceType).toBe("Bundle");
    expect(bundle.type).toBe("collection");

    const resources = bundle.entry.map((e) => e.resource);
    const patients = resources.filter((r) => r.resourceType === "Patient");
    expect(patients.length).toBe(1);
    expect(patients[0].id).toBe(baseUser.id);

    const nonPatientResources = resources.filter((r) => r.resourceType !== "Patient");
    expect(nonPatientResources.length).toBeGreaterThan(0);
    for (const r of nonPatientResources) {
      expect(r).not.toHaveProperty("name");
      expect(r).not.toHaveProperty("birthDate");
    }

    const serviceRequests = resources.filter((r) => r.resourceType === "ServiceRequest");
    expect(serviceRequests.length).toBe(1);
  });

  it("is deterministic and order-stable for the same input", () => {
    const input = {
      user: baseUser,
      dailySummaries: [baseSummary],
      scores: [baseScore],
      recommendations: [baseRecommendation],
    };
    const bundleA = buildFhirBundle(input);
    const bundleB = buildFhirBundle(input);
    const stripTimestamp = (b: typeof bundleA) => ({ ...b, timestamp: "" });
    expect(stripTimestamp(bundleA)).toEqual(stripTimestamp(bundleB));
  });
});
