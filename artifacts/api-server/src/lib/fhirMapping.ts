/**
 * FHIR-nahes Export-Mapping (Kap. 14.2 des Produktdokuments).
 *
 * WICHTIG: FHIR ist bei FoodLoop reines Export-/Interoperabilitäts-Format,
 * NICHT das interne Datenmodell. Das Canonical Model (users/dailyHealthSummary/
 * scores/recommendations) bleibt unverändert die Source of Truth; diese
 * Funktionen sind reine, seiteneffektfreie Mapper Canonical -> FHIR-nahes JSON.
 *
 * Umfang bewusst minimal (kein FHIR-Server, keine Such-API, kein $everything,
 * kein SMART-on-FHIR) — nur die Ressourcen-Struktur für einen Bundle-Export.
 *
 * Trennung Identität/Gesundheit: Nur `mapUserToPatient` fasst Identitätsdaten
 * an. Alle anderen Mapper bekommen ausschließlich eine pseudonyme `patientRef`
 * (Reference-String, keine E-Mail/kein Name) und produzieren keine impliziten
 * medizinischen Diagnose-Aussagen — reine Datenrepräsentation der vorhandenen
 * Werte/Empfehlungstexte, keine Neuinterpretation.
 */

import { z } from "zod";
import type { DailyHealthSummary, Recommendation, Score, User } from "@workspace/db";

export interface FhirResource {
  resourceType: string;
  [key: string]: unknown;
}

/**
 * Runtime validator for the FHIR bundle, used instead of the orval-generated
 * `ExportPrivacyDataResponse` schema for the `format=fhir` branch. The
 * generated zod object for `entry[].resource` only declares `resourceType`
 * (orval does not carry `additionalProperties: true` into the runtime zod
 * schema, only the TS type), so parsing through it silently strips every
 * other field (id/subject/code/valueQuantity/...). `.passthrough()` here
 * keeps the full mapped payload while still asserting the outer Bundle shape.
 */
export const fhirBundleSchema = z.object({
  resourceType: z.literal("Bundle"),
  type: z.literal("collection"),
  timestamp: z.string(),
  entry: z.array(
    z.object({
      resource: z.object({ resourceType: z.string() }).passthrough(),
    }),
  ),
});

export interface FhirBundle extends FhirResource {
  resourceType: "Bundle";
  type: "collection";
  timestamp: string;
  entry: { resource: FhirResource }[];
}

function patientRef(userId: string): { reference: string } {
  return { reference: `Patient/${userId}` };
}

/** Canonical `users` row -> FHIR `Patient`. The only mapper touching identity data. */
export function mapUserToPatient(user: Pick<User, "id" | "name" | "dateOfBirth" | "gender">): FhirResource {
  return {
    resourceType: "Patient",
    id: user.id,
    ...(user.name ? { name: [{ text: user.name }] } : {}),
    ...(user.dateOfBirth ? { birthDate: user.dateOfBirth } : {}),
    ...(user.gender ? { gender: normalizeGender(user.gender) } : {}),
  };
}

function normalizeGender(gender: string): "male" | "female" | "other" | "unknown" {
  const g = gender.trim().toLowerCase();
  if (g === "male" || g === "m" || g === "mann" || g === "männlich") return "male";
  if (g === "female" || g === "f" || g === "frau" || g === "weiblich") return "female";
  if (!g) return "unknown";
  return "other";
}

// LOINC-nahe Codes für die einzelnen Metriktypen. Reine Kennzeichnung der
// Messgröße, keine Interpretation/Diagnose.
const OBSERVATION_CODES: Record<
  string,
  { code: string; display: string; unit: string; system?: "loinc" | "local" }
> = {
  avgHrv: { code: "80404-7", display: "Heart rate variability", unit: "ms" },
  restingHr: { code: "40443-4", display: "Resting heart rate", unit: "/min" },
  weight: { code: "29463-7", display: "Body weight", unit: "kg" },
  bodyFat: { code: "41982-0", display: "Body fat percentage", unit: "%" },
  spo2: { code: "59408-5", display: "Oxygen saturation", unit: "%" },
  bloodGlucose: { code: "2339-0", display: "Glucose", unit: "mg/dL" },
  sleepDuration: { code: "93832-4", display: "Sleep duration", unit: "h" },
  respiratoryRate: { code: "9279-1", display: "Respiratory rate", unit: "/min" },
  vo2max: { code: "82799-2", display: "VO2 max", unit: "mL/kg/min" },
  labVitaminD: { code: "1989-3", display: "Vitamin D [25-OH]", unit: "ng/mL" },
  labLdl: { code: "2089-1", display: "LDL cholesterol", unit: "mg/dL" },
  labHba1c: { code: "4548-4", display: "Hemoglobin A1c", unit: "%" },
  labCrp: { code: "1988-5", display: "C-reactive protein", unit: "mg/L" },
  labFerritin: { code: "2276-4", display: "Ferritin", unit: "ng/mL" },
  labVitaminB12: { code: "2132-9", display: "Vitamin B12", unit: "pg/mL" },
  labTsh: { code: "3016-3", display: "Thyroid stimulating hormone", unit: "mIU/L" },
  ekgRestingHr: { code: "40443-4", display: "Resting heart rate (EKG)", unit: "/min" },
};

const ACTIVITY_FIELDS = ["steps", "activeEnergy", "workoutsCount", "exerciseMinutes", "trainingLoad"] as const;

const ACTIVITY_CODES: Record<(typeof ACTIVITY_FIELDS)[number], { code: string; display: string; unit: string }> = {
  steps: { code: "55423-8", display: "Number of steps", unit: "steps" },
  activeEnergy: { code: "41981-2", display: "Active energy burned", unit: "kcal" },
  workoutsCount: { code: "local-workouts-count", display: "Workouts completed", unit: "count" },
  exerciseMinutes: { code: "local-exercise-minutes", display: "Exercise minutes", unit: "min" },
  trainingLoad: { code: "local-training-load", display: "Training load index", unit: "score" },
};

/**
 * Canonical `daily_health_summary` row -> FHIR `Observation[]` for the
 * clinical/vitals-style metrics (HRV, weight, blood values, SpO2, glucose,
 * labs, etc). One Observation per non-null metric per day, deterministic ids.
 */
export function mapHealthSummaryToObservations(
  userId: string,
  summary: DailyHealthSummary,
): FhirResource[] {
  const observations: FhirResource[] = [];
  for (const [field, meta] of Object.entries(OBSERVATION_CODES)) {
    const value = (summary as unknown as Record<string, unknown>)[field];
    if (typeof value !== "number") continue;
    observations.push({
      resourceType: "Observation",
      id: `${summary.id}-${field}`,
      status: "final",
      code: {
        coding: [{ system: "http://loinc.org", code: meta.code, display: meta.display }],
      },
      subject: patientRef(userId),
      effectiveDateTime: toIsoDate(summary.date),
      valueQuantity: { value, unit: meta.unit },
    });
  }
  return observations;
}

/**
 * Canonical `daily_health_summary` activity fields (steps, active energy,
 * workouts, exercise minutes, training load) -> FHIR `Observation[]`
 * representing the "workout/session" activity-relevant data. There is no
 * dedicated internal workout-session table today (sessions live client-side);
 * this maps the daily aggregate the app already persists server-side.
 */
export function mapWorkoutActivityToObservations(
  userId: string,
  summary: DailyHealthSummary,
): FhirResource[] {
  const observations: FhirResource[] = [];
  for (const field of ACTIVITY_FIELDS) {
    const value = summary[field];
    if (typeof value !== "number") continue;
    const meta = ACTIVITY_CODES[field];
    observations.push({
      resourceType: "Observation",
      id: `${summary.id}-activity-${field}`,
      status: "final",
      category: [
        {
          coding: [
            {
              system: "http://terminology.hl7.org/CodeSystem/observation-category",
              code: "activity",
              display: "Activity",
            },
          ],
        },
      ],
      code: {
        coding: [
          meta.code.startsWith("local-")
            ? { system: "urn:foodloop:activity-metric", code: meta.code, display: meta.display }
            : { system: "http://loinc.org", code: meta.code, display: meta.display },
        ],
      },
      subject: patientRef(userId),
      effectiveDateTime: toIsoDate(summary.date),
      valueQuantity: { value, unit: meta.unit },
    });
  }
  return observations;
}

/**
 * Canonical `scores` row -> FHIR `Observation` for the Biological Score /
 * FoodLoop Life Score. Represented as a plain numeric score observation, not
 * a diagnosis or clinical risk score.
 */
export function mapScoreToObservation(userId: string, score: Score): FhirResource {
  const components = [
    { key: "fuelScore", display: "Fuel pillar score" },
    { key: "moveScore", display: "Move pillar score" },
    { key: "recoverScore", display: "Recover pillar score" },
    { key: "mindScore", display: "Mind pillar score" },
  ] as const;

  return {
    resourceType: "Observation",
    id: `${score.id}-score`,
    status: "final",
    category: [
      {
        coding: [
          {
            system: "http://terminology.hl7.org/CodeSystem/observation-category",
            code: "survey",
            display: "Survey",
          },
        ],
      },
    ],
    code: {
      coding: [
        {
          system: "urn:foodloop:score",
          code: "biological-score",
          display: "FoodLoop Biological Score",
        },
      ],
    },
    subject: patientRef(userId),
    effectiveDateTime: toIsoDate(score.date),
    valueQuantity: { value: score.biologicalScore ?? undefined, unit: "score" },
    component: components
      .filter((c) => typeof (score as unknown as Record<string, unknown>)[c.key] === "number")
      .map((c) => ({
        code: { coding: [{ system: "urn:foodloop:score", code: c.key, display: c.display }] },
        valueQuantity: {
          value: (score as unknown as Record<string, unknown>)[c.key] as number,
          unit: "score",
        },
      })),
  };
}

/**
 * Canonical `recommendations` row -> FHIR-nahe `ServiceRequest`.
 *
 * Explicitly NOT a `CarePlan`/`Procedure` with clinical intent — recommendations
 * are lifestyle/coaching suggestions, not medical orders. `intent: "proposal"`
 * plus a plain-text `note` keeps this a data representation, never an implied
 * diagnosis or prescription.
 */
export function mapRecommendationToServiceRequest(userId: string, rec: Recommendation): FhirResource {
  return {
    resourceType: "ServiceRequest",
    id: rec.id,
    status: rec.completed ? "completed" : "active",
    intent: "proposal",
    category: rec.category
      ? [{ coding: [{ system: "urn:foodloop:recommendation-category", code: rec.category }] }]
      : undefined,
    priority: mapPriority(rec.priority),
    subject: patientRef(userId),
    occurrenceDateTime: toIsoDate(rec.date),
    code: { text: rec.recommendationText },
    note: rec.reason ? [{ text: rec.reason }] : undefined,
  };
}

function mapPriority(priority: number | null): "routine" | "urgent" | "asap" | "stat" | undefined {
  if (priority == null) return undefined;
  if (priority >= 3) return "urgent";
  if (priority >= 1) return "routine";
  return undefined;
}

function toIsoDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toISOString();
}

export interface FhirBundleInput {
  user: Pick<User, "id" | "name" | "dateOfBirth" | "gender">;
  dailySummaries: DailyHealthSummary[];
  scores: Score[];
  recommendations: Recommendation[];
}

/**
 * Builds the full FHIR-nahe export Bundle for a user: one Patient resource
 * plus Observations (health + activity + score) and ServiceRequests
 * (recommendations). Pure function — no I/O, no DB access, no re-derivation
 * of the score (values are taken as-is from the canonical rows).
 */
export function buildFhirBundle(input: FhirBundleInput): FhirBundle {
  const userId = input.user.id;
  const entries: FhirResource[] = [mapUserToPatient(input.user)];

  for (const summary of input.dailySummaries) {
    entries.push(...mapHealthSummaryToObservations(userId, summary));
    entries.push(...mapWorkoutActivityToObservations(userId, summary));
  }
  for (const score of input.scores) {
    entries.push(mapScoreToObservation(userId, score));
  }
  for (const rec of input.recommendations) {
    entries.push(mapRecommendationToServiceRequest(userId, rec));
  }

  return {
    resourceType: "Bundle",
    type: "collection",
    timestamp: new Date().toISOString(),
    entry: entries.map((resource) => ({ resource })),
  };
}
