/**
 * Server-side product analytics — privacy-first, consent-gated.
 *
 * Mirrors the mobile client's analytics: PostHog HTTP capture, strict data
 * separation (NO health values, ever), key-gated (POSTHOG_API_KEY) and
 * consent-gated (the user must have granted `anonymous_research`). Every capture
 * is fire-and-forget and never throws.
 */
import { hasConsent } from "./consent";
import { scrubValue } from "./scrub";
import { logger } from "./logger";

// Non-health server events. Kept deliberately small.
export type ServerAnalyticsEvent = "email_sent";

const KEY = process.env.POSTHOG_API_KEY ?? null;
const HOST = (process.env.POSTHOG_HOST ?? "https://us.i.posthog.com").replace(
  /\/+$/,
  "",
);

export function serverAnalyticsEnabled(): boolean {
  return !!KEY;
}

// ---------------------------------------------------------------------------
// Compile-time health-key guard
// ---------------------------------------------------------------------------
// Mirrors the mobile app's analytics guard. Any property name whose lowercase
// form contains a health-domain substring is rejected at compile time — before
// the runtime scrubber ever runs. This prevents a developer from inadvertently
// declaring `{ hrv: number }` in a server event props bag and relying on the
// scrubber to silently drop it at runtime.
//
// Implementation follows the same template-literal pattern used by the app:
//   Lowercase<K> extends `${string}${HealthDenyWord}${string}` → never
// which turns the property value type to `never`, making an assignment of any
// actual value to that key a compile error.

const SERVER_HEALTH_DENY = [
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
] as const;

type ServerHealthDenyWord = (typeof SERVER_HEALTH_DENY)[number];

/**
 * True when the property name K (case-insensitive) contains any denylisted
 * health word as a substring.
 */
type IsServerHealthKey<K> = K extends string
  ? Lowercase<K> extends `${string}${ServerHealthDenyWord}${string}`
    ? true
    : false
  : false;

/**
 * Mapped type that turns any health-sounding key into an explicit error
 * message string type (which is never assignable to a real value), so
 * passing such a key to `captureServerEvent` is a compile error at the
 * point of declaration.
 */
type SafeServerProps<T extends Record<string, string | number | boolean>> = {
  [K in keyof T]: IsServerHealthKey<K> extends true
    ? `❌ server analytics prop "${K & string}" looks like a health value and is not allowed`
    : T[K];
};

// ---------------------------------------------------------------------------

/**
 * Capture a server event for a user, but only if they granted analytics consent.
 * `props` is scrubbed before sending (no credentials / health values).
 *
 * Returns `true` when the event was submitted to PostHog, `false` in every
 * no-op case (no key configured, consent revoked, or capture error). Callers
 * can use the return value in tests / audit logs; in production routes the
 * result can safely be ignored (`void captureServerEvent(...)`).
 *
 * The `props` generic constraint rejects health-sounding property names at
 * compile time (e.g. `{ hrv: 55 }` → type error).
 */
export function captureServerEvent(
  userId: string,
  event: ServerAnalyticsEvent,
): Promise<boolean>;

export function captureServerEvent<
  P extends Record<string, string | number | boolean>,
>(
  userId: string,
  event: ServerAnalyticsEvent,
  props: SafeServerProps<P>,
): Promise<boolean>;

export async function captureServerEvent(
  userId: string,
  event: ServerAnalyticsEvent,
  props: Record<string, string | number | boolean> = {},
): Promise<boolean> {
  try {
    if (!KEY) return false;
    const allowed = await hasConsent(userId, "anonymous_research");
    if (!allowed) return false;
    const properties = scrubValue(props) as Record<string, unknown>;
    await fetch(`${HOST}/capture/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: KEY,
        event,
        distinct_id: userId,
        properties: { ...properties, $lib: "foodloop-server" },
        timestamp: new Date().toISOString(),
      }),
    });
    return true;
  } catch (err) {
    // best-effort only — analytics must never affect the request
    logger.debug({ err, event }, "server analytics capture failed");
    return false;
  }
}
