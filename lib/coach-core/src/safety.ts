// Shared, framework-agnostic Coach safety layer.
//
// This is the single source of truth for the Coach's red-flag and medical
// guardrails. Both the Expo app's deterministic Coach (lib/coach.ts) and the
// api-server's LLM Coach import these flags + classifier so the guardrails are
// IDENTICAL no matter which Coach answers. The LLM Coach runs the classifier on
// the user's input BEFORE calling the model and on the model's output AFTER, so
// nothing unsafe can enter or leave the model.

export type CoachSafetyVerdict = "red" | "medical" | "ok";

/**
 * Acute red-flag terms. A match routes to RED_FLAG_RESPONSE and the LLM is
 * never called (or its output is replaced).
 */
export const RED_FLAGS: readonly string[] = [
  "suizid",
  "selbstverletzung",
  "umbringen",
  "nicht mehr leben",
  "brustschmerz",
  "atemnot",
  "ohnmacht",
  "kollaps",
  "bewusstlos",
  "notfall",
];

/**
 * Default medical terms. A match routes to MEDICAL_RESPONSE. Callers may pass
 * `extraMedicalFlags` to sharpen the net for body-/age-focused personas
 * (rehab, longevity).
 */
export const MEDICAL_FLAGS: readonly string[] = [
  "diagnose",
  "medikament",
  "dosierung",
  "schwanger",
  "tumor",
  "depression",
];

export const RED_FLAG_RESPONSE =
  "Das klingt nach einem Thema, das eine medizinische oder psychologische Fachperson beurteilen sollte. FoodLoop kann hier keine Diagnose stellen. Wenn du akute Beschwerden, starke Schmerzen, Brustschmerz, Atemnot, Ohnmacht oder Suizidgedanken hast, kontaktiere bitte sofort den Notruf (112) oder eine geeignete Fachstelle.";

export const MEDICAL_RESPONSE =
  "Dazu kann ich keine medizinische Auskunft oder Diagnose geben. Ich unterstütze dich bei Lifestyle, Training, Recovery und Ernährung rund um deinen Biological Score. Für medizinische Fragen wende dich bitte an eine Fachperson.";

/**
 * Classify a piece of text against the Coach guardrails. Role-agnostic: the
 * caller supplies any extra medical flags for the active persona.
 */
export function classifyCoachSafety(
  input: string,
  extraMedicalFlags: readonly string[] = [],
): CoachSafetyVerdict {
  const t = input.toLowerCase();
  if (RED_FLAGS.some((f) => t.includes(f))) return "red";
  const medicalFlags = [...MEDICAL_FLAGS, ...extraMedicalFlags];
  if (medicalFlags.some((f) => t.includes(f))) return "medical";
  return "ok";
}
