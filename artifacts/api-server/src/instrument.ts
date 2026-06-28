/**
 * Lightweight Sentry transport — no SDK.
 *
 * We deliberately avoid `@sentry/node`: its OpenTelemetry dependency creates a
 * second drizzle-orm peer variant in this workspace and breaks `@workspace/db`
 * typing. Instead we POST events directly to Sentry's HTTP store endpoint, which
 * matches the rest of this feature (analytics + client telemetry all use plain
 * fetch and no native modules).
 *
 * Entirely inert without SENTRY_DSN — `captureError` then no-ops, so dev and
 * unconfigured deployments behave exactly as before. Every event is scrubbed of
 * credentials / PII / health values before it leaves the process.
 */
import { scrubString, scrubValue } from "./lib/scrub";
import { logger } from "./lib/logger";

interface ParsedDsn {
  storeUrl: string;
  publicKey: string;
}

function parseDsn(dsn: string): ParsedDsn | null {
  try {
    // https://<publicKey>@<host>/<projectId>
    const u = new URL(dsn);
    const publicKey = u.username;
    const projectId = u.pathname.replace(/^\/+/, "");
    if (!publicKey || !projectId) return null;
    const storeUrl = `${u.protocol}//${u.host}/api/${projectId}/store/`;
    return { storeUrl, publicKey };
  } catch {
    return null;
  }
}

const parsed = process.env.SENTRY_DSN ? parseDsn(process.env.SENTRY_DSN) : null;

export const sentryEnabled = !!parsed;

const environment = process.env.NODE_ENV ?? "development";

export type SentryLevel = "error" | "fatal" | "warning";

export interface CaptureOptions {
  level?: SentryLevel;
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
  userId?: string;
}

function randomEventId(): string {
  // 32 hex chars, no dashes (Sentry event_id format).
  let s = "";
  for (let i = 0; i < 32; i++) s += Math.floor(Math.random() * 16).toString(16);
  return s;
}

/**
 * Report an error to Sentry. Fire-and-forget; never throws. No-op without a DSN.
 */
export function captureError(error: unknown, opts: CaptureOptions = {}): void {
  try {
    if (!parsed) return;
    const err = error instanceof Error ? error : new Error(String(error));
    const event = {
      event_id: randomEventId(),
      timestamp: Date.now() / 1000,
      platform: "node",
      level: opts.level ?? "error",
      environment,
      logger: "foodloop-server",
      ...(opts.userId ? { user: { id: opts.userId } } : {}),
      tags: opts.tags ?? {},
      extra: (scrubValue(opts.extra ?? {}) as Record<string, unknown>) ?? {},
      exception: {
        values: [
          {
            type: scrubString(err.name || "Error"),
            value: scrubString(err.message || ""),
            stacktrace: err.stack
              ? { frames: [{ function: scrubString(err.stack).slice(0, 4000) }] }
              : undefined,
          },
        ],
      },
    };
    const auth = [
      "Sentry sentry_version=7",
      "sentry_client=foodloop-server/1.0",
      `sentry_key=${parsed.publicKey}`,
    ].join(", ");
    void fetch(parsed.storeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Sentry-Auth": auth,
      },
      body: JSON.stringify(event),
    }).catch(() => {});
  } catch (e) {
    logger.debug({ err: e }, "sentry capture failed");
  }
}
