/**
 * Product analytics — provider-agnostic, privacy-first.
 *
 * Strict data separation (Master-Prompt §9): NO health values ever reach
 * analytics. Only structural product events (which screen was opened, that a
 * workout was logged, that a purchase happened) are captured — never the score,
 * HRV, sleep, mood, calories, pillar values, etc.
 *
 * Transport is PostHog's HTTP capture endpoint (no native module, works on iOS
 * and web). It is:
 *   - consent-gated   → only sends when the user granted "Anonyme Forschung"
 *                       (Privacy Center block G / `anonymous_research`).
 *   - key-gated       → only sends when EXPO_PUBLIC_POSTHOG_KEY is configured.
 *   - fail-safe       → every send is fire-and-forget and never throws.
 *   - allow-listed    → a fixed event catalog + a runtime property sanitizer
 *                       that drops any non-primitive or denylisted key.
 */

// ---- Event catalog ---------------------------------------------------------
// Each event declares EXACTLY the (non-health) properties it may carry. Adding
// a new event here is the only supported way to track something.
export interface AnalyticsEventMap {
  onboarding_started: Record<string, never>;
  onboarding_completed: { goal?: string; trainingLevel?: string };
  onboarding_plan_screen_viewed: Record<string, never>;
  onboarding_plan_selected_free: Record<string, never>;
  onboarding_plan_selected_athlete: Record<string, never>;
  onboarding_plan_selected_longevity: Record<string, never>;
  compare_features_opened: Record<string, never>;
  test_plan_activated: { tier?: string };
  test_plan_switched: { tier?: string };
  onboarding_plan_confirmed: { tier?: string };
  premium_feature_clicked: { feature?: string };
  trial_started: { feature?: string };
  health_source_connected: { source?: string };
  daily_plan_viewed: Record<string, never>;
  score_viewed: Record<string, never>;
  workout_logged: { kind?: string };
  meal_logged: { slot?: string };
  recovery_mode_activated: { mode?: string };
  challenge_joined: { challengeId?: string };
  purchase_completed: { items?: number; cents?: number; usedCredit?: boolean };
  subscription_started: { plan?: string };
  connect_booking_created: { category?: string };
  feed_post_created: { topic?: string };
  paywall_trigger_cta: { trigger?: string };
  demo_mode_started: Record<string, never>;
}

export type AnalyticsEvent = keyof AnalyticsEventMap;

// Defence-in-depth: even though properties are allow-listed per event, any key
// that looks like a health value is dropped at send time. Names are matched
// case-insensitively as substrings.
const HEALTH_KEY_DENYLIST = [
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
  "focus",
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
  "bloodpressure",
  "spo2",
  "temperature",
  "metric",
  "burnout",
] as const;

// ---- Compile-time health-key guard ----------------------------------------
// sanitizeProps() is a runtime safety net, but it only runs at send time. To
// stop a health-sounding property from ever being *declared* on an event, the
// types below reject — at compile time — any property whose name overlaps the
// HEALTH_KEY_DENYLIST. The matching semantics are identical to sanitizeProps:
// a case-insensitive substring match (so `recoveryScore`, `hrvReading`,
// `sleepHours`, … are all caught). A developer who adds `{ recoveryScore:
// number }` to AnalyticsEventMap now gets a tsc error instead of relying on
// the runtime scrubber to silently drop it.

/** Union of every denylisted health substring (derived from the runtime list). */
type HealthDenyWord = (typeof HEALTH_KEY_DENYLIST)[number];

/** True when a property name contains any denylisted health word (case-insensitive). */
type IsHealthKey<K> = K extends string
  ? Lowercase<K> extends `${string}${HealthDenyWord}${string}`
    ? true
    : false
  : false;

/**
 * The union of an event's health-sounding property names (or `never` when it
 * has none). Used both to flag offending declarations and as a reusable utility.
 */
export type HealthKeysOf<T> = {
  [K in keyof T]-?: IsHealthKey<K> extends true ? K : never;
}[keyof T];

/**
 * Wrap a property-bag type with this to turn any health-sounding key into a
 * loud error type instead of its declared type, so using such a key is a
 * compile error at the point of use. Keys that are safe pass through unchanged.
 */
export type NoHealthKeys<T> = {
  [K in keyof T]: IsHealthKey<K> extends true
    ? `❌ analytics property "${K & string}" looks like a health value and is not allowed`
    : T[K];
};

/** The union of every health-sounding key declared anywhere in the catalog. */
type OffendingAnalyticsKeys = {
  [E in keyof AnalyticsEventMap]: HealthKeysOf<AnalyticsEventMap[E]>;
}[keyof AnalyticsEventMap];

// This alias only resolves when no event declares a health-sounding property.
// If someone adds e.g. `recoveryScore` to an event, OffendingAnalyticsKeys
// becomes `"recoveryScore"`, which does not satisfy the `never` constraint and
// tsc fails on this line — naming the offending key in the error.
type AssertNoHealthAnalyticsKeys<Offending extends never> = Offending;
export type _AnalyticsHealthKeyGuard =
  AssertNoHealthAnalyticsKeys<OffendingAnalyticsKeys>;

interface AnalyticsConfig {
  key: string | null;
  host: string;
}

let config: AnalyticsConfig = { key: null, host: "https://us.i.posthog.com" };
let consentGranted = false;
let distinctId: string | null = null;
// Stable pseudonymous fallback id for an unauthenticated session.
const anonId = `anon_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;

/**
 * Initialise from EXPO_PUBLIC_* env (which originate in Replit Secrets, never
 * the client source). Safe to call with no key — analytics then no-ops.
 */
export function initAnalytics(): void {
  const key = process.env.EXPO_PUBLIC_POSTHOG_KEY ?? null;
  const host = process.env.EXPO_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com";
  config = { key: key && key.length > 0 ? key : null, host: host.replace(/\/+$/, "") };
}

/**
 * Tie analytics to the consent state (Privacy Center block G).
 * When consent is revoked, identity state is cleared immediately so no future
 * call can carry a pseudonymous ID — even if track() is somehow reached before
 * the React effect that calls identifyUser(null) has fired.
 */
export function setAnalyticsConsent(granted: boolean): void {
  consentGranted = granted;
  if (!granted) {
    // Wipe identity immediately on revocation so the in-memory state is clean.
    distinctId = null;
  }
}

/** Attach a pseudonymous distinct id (the signed-in account id, or null). */
export function identifyUser(id: string | null): void {
  distinctId = id;
}

export function analyticsEnabled(): boolean {
  return consentGranted && !!config.key;
}

function sanitizeProps(
  props: Record<string, unknown> | undefined,
): Record<string, string | number | boolean> {
  const clean: Record<string, string | number | boolean> = {};
  if (!props) return clean;
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    const lower = k.toLowerCase();
    if (HEALTH_KEY_DENYLIST.some((d) => lower.includes(d))) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      clean[k] = v;
    }
    // objects / arrays / functions are intentionally dropped.
  }
  return clean;
}

/**
 * Capture a product event. No-op unless consent is granted AND a key exists.
 * Never throws — analytics must never break the app.
 */
export function track<E extends AnalyticsEvent>(
  event: E,
  props?: AnalyticsEventMap[E],
): void {
  try {
    if (!analyticsEnabled() || !config.key) {
      if (__DEV__ && consentGranted) {
        // Visibility while developing without a key — still no health data.
        console.log(`[analytics] ${event}`, props ?? {});
      }
      return;
    }
    const body = JSON.stringify({
      api_key: config.key,
      event,
      distinct_id: distinctId ?? anonId,
      properties: {
        ...sanitizeProps(props as Record<string, unknown>),
        $lib: "foodloop-mobile",
        platform: process.env.EXPO_OS ?? "unknown",
      },
      timestamp: new Date().toISOString(),
    });
    void fetch(`${config.host}/capture/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }).catch(() => {});
  } catch {
    // swallow — analytics is best-effort only
  }
}
