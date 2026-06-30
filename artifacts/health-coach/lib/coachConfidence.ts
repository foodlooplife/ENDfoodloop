// FoodLoop — Coach Response Confidence Layer.
//
// Deterministic, rule-based confidence scoring for Loopy responses.
// Attaches a transparent confidence level + reason to every answer so the
// user understands how well Loopy knows their body right now.

import type { TwinPattern, PatternConfidenceLevel } from "./twinPatterns";

export type ConfidenceLevel = "Low" | "Medium" | "High";

export interface ResponseConfidence {
  level: ConfidenceLevel;
  reason: string; // German, short (≤ 70 chars)
  label: string; // German display label
}

/**
 * Compute the confidence level for a Loopy response.
 *
 * @param patterns       Detected twin patterns (from computeTwinPatterns)
 * @param historyDays    Number of days of history available
 * @param accuracyScore  0–100 TwinAccuracy score
 */
export function getResponseConfidence(
  patterns: TwinPattern[],
  historyDays: number,
  accuracyScore: number,
): ResponseConfidence {
  // High: enough data + strong patterns
  if (accuracyScore >= 65 && historyDays >= 30 && patterns.some((p) => p.confidence === "High")) {
    return {
      level: "High",
      label: "Hohe Konfidenz",
      reason: `${historyDays} Tage Verlauf, ${patterns.filter((p) => p.confidence === "High").length} gesicherte Muster`,
    };
  }

  // Medium: decent data
  if (accuracyScore >= 40 && historyDays >= 14) {
    const highPatterns = patterns.filter((p) => p.confidence === "High" || p.confidence === "Medium").length;
    return {
      level: "Medium",
      label: "Mittlere Konfidenz",
      reason: highPatterns > 0
        ? `${historyDays} Tage Verlauf, ${highPatterns} Muster erkannt`
        : `${historyDays} Tage Verlauf — mehr Daten verbessern die Genauigkeit`,
    };
  }

  // Low: not enough data yet
  return {
    level: "Low",
    label: "Niedrige Konfidenz",
    reason:
      historyDays < 14
        ? `Erst ${historyDays} Tage Verlauf — Loopy braucht mehr Zeit`
        : "Mehr Check-ins und Logging verbessern die Genauigkeit",
  };
}

/** Format a confidence line for appending to a coach response text. */
export function formatConfidenceLine(confidence: ResponseConfidence): string {
  return `Konfidenz: ${confidence.label} — ${confidence.reason}`;
}

/** Map confidence level to a short German label. */
export function confidenceLevelLabel(level: ConfidenceLevel): string {
  switch (level) {
    case "High": return "Hoch";
    case "Medium": return "Mittel";
    case "Low": return "Niedrig";
  }
}
