/**
 * Article Safety Filter — extends the Coach safety layer for generated articles.
 *
 * Every AI-generated article runs through this filter before being stored or
 * served. The filter is deliberately conservative: a false positive (blocking a
 * harmless article) is far less harmful than a false negative (publishing a
 * diagnostic or dosage claim).
 *
 * The Coach safety layer (classifyCoachSafety) catches the global red/medical
 * flags; this layer adds article-specific rules on top.
 */

export interface ArticleSafetyResult {
  passed: boolean;
  violations: string[];
}

/** Patterns that are never acceptable in a health-education article. */
const DIAGNOSTIC_PATTERNS = [
  /du leidest an/i,
  /du hast (diabetes|krebs|depression|burnout|herzinsuffizienz|bluthochdruck|schilddrüse)/i,
  /deine diagnose/i,
  /du bist krank/i,
  /du hast eine erkrankung/i,
  /du leidest unter/i,
];

/** Medication or dosage references. */
const MEDICATION_PATTERNS = [
  /mg\s*(pro|täglich|morgens|abends|als dosis)/i,
  /mcg\s*(pro|täglich|morgens|abends)/i,
  /tabletten?\s*\d/i,
  /medikament/i,
  /arzneimittel/i,
  /rezept(pflichtig)?/i,
  /verschreibung/i,
  /dosierung/i,
  /\d+\s*mg\b/i,
  /\d+\s*mcg\b/i,
  /antibiotik/i,
  /ibuprofen|aspirin|paracetamol|metformin|statine/i,
];

/**
 * Calorie-deficit claims above 500 kcal/day are discouraged (can signal
 * dangerous restriction). We flag large deficit numbers in context.
 */
const CALORIE_DEFICIT_PATTERN =
  /kaloriendefizit\s*(?:von\s*)?([0-9]{3,})\s*kcal/i;
const MAX_SAFE_DEFICIT_KCAL = 500;

/** Liability phrases that position FoodLoop as a medical provider. */
const LIABILITY_PATTERNS = [
  /foodloop ersetzt (deinen? arzt|medizinische beratung|ärztliche)/i,
  /kein arzt notwendig/i,
  /ärztliche beratung (nicht|unnötig)/i,
  /anstelle (eines? arztes?|der ärztlichen)/i,
];

/** Coach safety red/medical words that should also not appear in articles. */
const COACH_RED_WORDS = [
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

const COACH_MEDICAL_WORDS = [
  "diagnose",
  "schwanger",
  "tumor",
];

/** The mandatory disclaimer footer that must appear in every article. */
export const ARTICLE_DISCLAIMER =
  "Dieser Artikel dient der Gesundheitsbildung und ersetzt keine medizinische Beratung.";

/**
 * Run the article safety filter against the full article text.
 * Pass the concatenated title + all text fields for thorough coverage.
 */
export function checkArticleSafety(text: string): ArticleSafetyResult {
  const violations: string[] = [];
  const lower = text.toLowerCase();

  // Coach-layer red flags
  for (const word of COACH_RED_WORDS) {
    if (lower.includes(word)) {
      violations.push(`Rote-Flagge-Begriff gefunden: "${word}"`);
    }
  }

  // Coach-layer medical flags
  for (const word of COACH_MEDICAL_WORDS) {
    if (lower.includes(word)) {
      violations.push(`Medizinischer Begriff gefunden: "${word}"`);
    }
  }

  // Diagnostic language
  for (const pattern of DIAGNOSTIC_PATTERNS) {
    if (pattern.test(text)) {
      violations.push(`Diagnose-Vokabular erkannt: "${pattern.source}"`);
    }
  }

  // Medication / dosage
  for (const pattern of MEDICATION_PATTERNS) {
    if (pattern.test(text)) {
      violations.push(`Medikamenten-/Dosierungshinweis erkannt: "${pattern.source}"`);
    }
  }

  // Calorie deficit > 500 kcal/day
  const deficitMatch = CALORIE_DEFICIT_PATTERN.exec(text);
  if (deficitMatch) {
    const deficit = parseInt(deficitMatch[1] ?? "0", 10);
    if (deficit > MAX_SAFE_DEFICIT_KCAL) {
      violations.push(
        `Kaloriendefizit-Angabe zu hoch: ${deficit} kcal > ${MAX_SAFE_DEFICIT_KCAL} kcal/Tag`,
      );
    }
  }

  // Liability language
  for (const pattern of LIABILITY_PATTERNS) {
    if (pattern.test(text)) {
      violations.push(`Haftungsaussage erkannt: "${pattern.source}"`);
    }
  }

  return {
    passed: violations.length === 0,
    violations,
  };
}

/**
 * Build a single string from all article text fields for safety scanning.
 */
export function articleToScanText(article: {
  title: string;
  subtitle?: string | null;
  teaser: string;
  intro: string;
  body: string;
  foodloopRelevance: string;
  dailyAction: string;
  summaryTakeaways: unknown;
  quizQuestion?: string | null;
  quizAnswers?: unknown;
}): string {
  const parts: string[] = [
    article.title,
    article.subtitle ?? "",
    article.teaser,
    article.intro,
    article.body,
    article.foodloopRelevance,
    article.dailyAction,
    ...(Array.isArray(article.summaryTakeaways) ? article.summaryTakeaways : []),
    article.quizQuestion ?? "",
    ...(Array.isArray(article.quizAnswers) ? article.quizAnswers : []),
  ];
  return parts.join("\n");
}
