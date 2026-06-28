/**
 * Shared sensitive-data scrubbing for telemetry (Sentry events + client error
 * reports). Two jobs:
 *   1. Redact obvious PII inside free-text strings (emails, bearer tokens).
 *   2. Strip keys that carry credentials or health values from objects, so they
 *      never reach the error monitor (strict data separation, Master-Prompt §9).
 *
 * Conservative by design: when in doubt a key is dropped. This is defence in
 * depth — the client already avoids sending health data, and the server scrubs
 * again before anything leaves the process.
 */

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const BEARER_RE = /Bearer\s+[A-Za-z0-9._\-]+/gi;

/**
 * Matches "health-keyword = numeric-value" or "health-keyword: numeric-value"
 * in free-text strings (error messages, stack traces). Only fires when a health
 * term is immediately followed by = or : and a number, so plain occurrences of
 * the word ("score calculation failed") are left unchanged. The full matched
 * token is replaced with "[redacted]".
 */
const HEALTH_METRIC_RE =
  /\b(hrv|rhr|score|sleep|recovery|readiness|calories?|kcal|protein|carbs?|fat|fiber|weight|bmi|steps|hydration|caffeine|vo2(?:max)?|glucose|spo2|biological|burnout|soreness|mood|stress)\s*[:=]\s*[\d.]+/gi;

// Credential / PII-bearing keys.
const SENSITIVE_KEYS = [
  "authorization",
  "cookie",
  "set-cookie",
  "password",
  "passwd",
  "token",
  "secret",
  "apikey",
  "api_key",
  "session",
  "email",
  "phone",
  "address",
  "dsn",
];

// Health-value keys — must never be attached to a telemetry event.
const HEALTH_KEYS = [
  "score",
  "hrv",
  "rhr",
  "heart",
  "sleep",
  "recovery",
  "recover",
  "readiness",
  "pillar",
  "mood",
  "stress",
  "soreness",
  "calorie",
  "kcal",
  "protein",
  "carb",
  "fat",
  "fiber",
  "weight",
  "bmi",
  "steps",
  "hydration",
  "caffeine",
  "vo2",
  "glucose",
  "spo2",
  "biological",
  "burnout",
];

const DROP_KEYS = [...SENSITIVE_KEYS, ...HEALTH_KEYS];

function keyShouldDrop(key: string): boolean {
  const k = key.toLowerCase();
  return DROP_KEYS.some((d) => k.includes(d));
}

/** Redact PII and health-metric patterns inside a string value. */
export function scrubString(input: string): string {
  return input
    .replace(EMAIL_RE, "[redacted-email]")
    .replace(BEARER_RE, "Bearer [redacted]")
    .replace(HEALTH_METRIC_RE, "[redacted]");
}

/**
 * Recursively scrub an arbitrary value: drop sensitive/health keys, redact
 * strings, bound recursion depth. Returns a new structure (never mutates).
 */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[depth-limited]";
  if (typeof value === "string") return scrubString(value);
  if (value == null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.slice(0, 100).map((v) => scrubValue(v, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (keyShouldDrop(k)) {
      out[k] = "[redacted]";
      continue;
    }
    out[k] = scrubValue(v, depth + 1);
  }
  return out;
}
