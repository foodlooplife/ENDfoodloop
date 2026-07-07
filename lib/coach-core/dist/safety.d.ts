export type CoachSafetyVerdict = "red" | "medical" | "ok";
/**
 * Acute red-flag terms. A match routes to RED_FLAG_RESPONSE and the LLM is
 * never called (or its output is replaced).
 */
export declare const RED_FLAGS: readonly string[];
/**
 * Default medical terms. A match routes to MEDICAL_RESPONSE. Callers may pass
 * `extraMedicalFlags` to sharpen the net for body-/age-focused personas
 * (rehab, longevity).
 */
export declare const MEDICAL_FLAGS: readonly string[];
export declare const RED_FLAG_RESPONSE = "Das klingt nach einem Thema, das eine medizinische oder psychologische Fachperson beurteilen sollte. FoodLoop kann hier keine Diagnose stellen. Wenn du akute Beschwerden, starke Schmerzen, Brustschmerz, Atemnot, Ohnmacht oder Suizidgedanken hast, kontaktiere bitte sofort den Notruf (112) oder eine geeignete Fachstelle.";
export declare const MEDICAL_RESPONSE = "Dazu kann ich keine medizinische Auskunft oder Diagnose geben. Ich unterst\u00FCtze dich bei Lifestyle, Training, Recovery und Ern\u00E4hrung rund um deinen Biological Score. F\u00FCr medizinische Fragen wende dich bitte an eine Fachperson.";
/**
 * Classify a piece of text against the Coach guardrails. Role-agnostic: the
 * caller supplies any extra medical flags for the active persona.
 */
export declare function classifyCoachSafety(input: string, extraMedicalFlags?: readonly string[]): CoachSafetyVerdict;
//# sourceMappingURL=safety.d.ts.map