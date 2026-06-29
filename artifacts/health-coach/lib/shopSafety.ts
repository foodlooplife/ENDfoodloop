// FoodLoop Shop Safety Layer — legal text sanitizer for product recommendation
// text. Mirrors the Coach safety layer (lib/coach.ts) but scoped to shop copy.
//
// sanitizeRecommendationText() is called by shopEngine.ts before any
// "Why FoodLoop recommends this" text is surfaced to the user. It detects
// forbidden medical-claim patterns and replaces them with neutral phrasing.
//
// Nothing here ever throws — the original text is returned verbatim as a last
// resort so a regex error never silently drops product descriptions.

/** One replacement rule: a trigger pattern + a safe replacement template. */
interface SafetyRule {
  pattern: RegExp;
  replacement: string;
}

// Forbidden patterns (Heilversprechen-Blacklist). Patterns are case-insensitive
// and match German-language medical claim keywords.
const RULES: SafetyRule[] = [
  // "heilt / heilen / geheilt"
  { pattern: /\bheilt?\b/gi, replacement: "kann unterstützen" },
  { pattern: /\bgeheilt\b/gi, replacement: "positiv beeinflusst" },
  { pattern: /\bheilen\b/gi, replacement: "unterstützen" },
  // "behandelt / behandeln / Behandlung"
  { pattern: /\bbehandelt?\b/gi, replacement: "begleitet" },
  { pattern: /\bbehandeln\b/gi, replacement: "begleiten" },
  { pattern: /\bBehandlung\b/gi, replacement: "Begleitung" },
  // "kuriert / kurieren"
  { pattern: /\bkuriert?\b/gi, replacement: "verbessert" },
  { pattern: /\bkurieren\b/gi, replacement: "verbessern" },
  // "wirksam gegen" — implies therapeutic claim
  { pattern: /\bwirksam gegen\b/gi, replacement: "wird in Verbindung gebracht mit" },
  // "bekämpft / bekämpfen"
  { pattern: /\bbekämpft?\b/gi, replacement: "unterstützt" },
  { pattern: /\bbekämpfen\b/gi, replacement: "unterstützen" },
  // "verhindert / verhindert" — strong prevention claim
  { pattern: /\bverhindert?\b/gi, replacement: "kann helfen zu reduzieren" },
  { pattern: /\bverhindern\b/gi, replacement: "reduzieren helfen" },
  // "Krankheit / Erkrankung" when paired with claim verbs
  { pattern: /\b(Krankheit|Erkrankung)\b.*\b(lindern|bekämpfen|heilen)\b/gi, replacement: "gesundheitliche Herausforderungen" },
  // "klinisch bewiesen" — overclaim
  { pattern: /\bklinisch bewiesen\b/gi, replacement: "in Studien untersucht" },
  { pattern: /\bwissenschaftlich bewiesen\b/gi, replacement: "in Studien untersucht" },
  // "garantiert" — false guarantee
  { pattern: /\bgarantiert\b/gi, replacement: "kann" },
  // "Heilmittel / Heilmittel"
  { pattern: /\bHeilmittel\b/gi, replacement: "Unterstützungsmittel" },
  // "verbessert nachweislich" → "wird mit Verbesserung in Verbindung gebracht"
  { pattern: /\bverbessert nachweislich\b/gi, replacement: "wird mit Verbesserung in Verbindung gebracht" },
  // "senkt nachweislich"
  { pattern: /\bsenkt nachweislich\b/gi, replacement: "kann helfen zu senken" },
];

/**
 * Sanitize a recommendation text snippet by replacing forbidden medical claims
 * with neutral, compliant phrasing.
 *
 * Called by shopEngine.ts for every product "reason" / recommendation text
 * before it is shown to the user. Pure function — never mutates.
 */
export function sanitizeRecommendationText(text: string): string {
  try {
    let out = text;
    for (const rule of RULES) {
      out = out.replace(rule.pattern, rule.replacement);
    }
    return out;
  } catch {
    return text;
  }
}

/** Returns true if the text contains any forbidden patterns (for logging). */
export function hasUnsafeContent(text: string): boolean {
  try {
    return RULES.some((r) => r.pattern.test(text));
  } catch {
    return false;
  }
}
