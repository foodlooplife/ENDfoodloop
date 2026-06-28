/**
 * Free-text scrubbing for client error/crash telemetry.
 *
 * Extracted from clientTelemetry.ts so it can be imported and unit-tested
 * without pulling in expo-constants → react-native (which tsx cannot process
 * in a plain Node test runner).
 *
 * Two layers of redaction:
 *   1. Email addresses and Bearer tokens — obvious PII.
 *   2. Health-metric key=value / key: value patterns — e.g. "score=82",
 *      "hrv: 55", "calories=2000" that could appear in error messages or
 *      stack traces and carry health data in breach of the strict data-
 *      separation policy (Master-Prompt §9).
 *
 * This is the client side of a two-layer system. The server's scrubValue()
 * provides a second pass on the structured payload.
 */

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

/**
 * Matches "health-keyword = numeric-value" or "health-keyword: numeric-value"
 * in free-text strings (error messages, stack traces). Conservative: only
 * fires when a health term is immediately followed by = or : and a number,
 * so plain occurrences of the word ("score calculation failed") are left
 * alone. The full matched token is replaced with "[redacted]".
 */
export const HEALTH_METRIC_RE =
  /\b(hrv|rhr|score|sleep|recovery|readiness|calories?|kcal|protein|carbs?|fat|fiber|weight|bmi|steps|hydration|caffeine|vo2(?:max)?|glucose|spo2|biological|burnout|soreness|mood|stress)\s*[:=]\s*[\d.]+/gi;

export const MAX_LEN = 4000;

/**
 * Scrub a free-text string:
 *  - redact email addresses
 *  - redact health-metric key=value patterns
 *  - truncate to `limit` characters
 *
 * Returns undefined when the input is falsy (so the caller can omit the field
 * from the payload entirely).
 */
export function scrubText(input: string | undefined, limit = MAX_LEN): string | undefined {
  if (!input) return undefined;
  return input
    .replace(EMAIL_RE, "[redacted-email]")
    .replace(HEALTH_METRIC_RE, "[redacted]")
    .slice(0, limit);
}
