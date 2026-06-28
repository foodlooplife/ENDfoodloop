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

/**
 * Capture a server event for a user, but only if they granted analytics consent.
 * `props` is scrubbed before sending (no credentials / health values).
 *
 * Returns `true` when the event was submitted to PostHog, `false` in every
 * no-op case (no key configured, consent revoked, or capture error). Callers
 * can use the return value in tests / audit logs; in production routes the
 * result can safely be ignored (`void captureServerEvent(...)`).
 */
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
