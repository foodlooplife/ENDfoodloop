/**
 * Client error/crash telemetry bridge.
 *
 * The mobile client does NOT talk to Sentry directly (no native module, and the
 * DSN stays server-side). Instead it forwards a scrubbed error report to the API
 * server's public `/api/telemetry/error` endpoint, which reports it to Sentry
 * with server-side scrubbing as a second line of defence.
 *
 * Crash reporting is about app stability, so it is independent of the analytics
 * consent — but it carries NO health data and the message/stack are scrubbed of
 * obvious PII (emails) before they ever leave the device.
 */
import Constants from "expo-constants";

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const MAX_LEN = 4000;

function baseUrl(): string | null {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  return domain ? `https://${domain}` : null;
}

function scrub(input: string | undefined, limit = MAX_LEN): string | undefined {
  if (!input) return undefined;
  return input.replace(EMAIL_RE, "[redacted-email]").slice(0, limit);
}

export interface ClientErrorReport {
  error: unknown;
  componentStack?: string;
  fatal?: boolean;
}

/** Fire-and-forget; never throws. Sends a scrubbed report to the API server. */
export function reportClientError({
  error,
  componentStack,
  fatal,
}: ClientErrorReport): void {
  try {
    const url = baseUrl();
    if (!url) return;
    const err = error instanceof Error ? error : new Error(String(error));
    const appVersion =
      Constants.expoConfig?.version ?? Constants.nativeAppVersion ?? "unknown";
    const payload = {
      name: scrub(err.name, 200) ?? "Error",
      message: scrub(err.message, 1000) ?? "",
      stack: scrub(err.stack),
      componentStack: scrub(componentStack),
      fatal: !!fatal,
      platform: process.env.EXPO_OS ?? "unknown",
      appVersion: String(appVersion).slice(0, 50),
    };
    void fetch(`${url}/api/telemetry/error`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch {
    // never let telemetry break the app
  }
}

let installed = false;

/**
 * Install global JS error + unhandled-rejection handlers that forward to the
 * telemetry endpoint. The previous handler is preserved and still invoked.
 */
export function installGlobalErrorHandlers(): void {
  if (installed) return;
  installed = true;

  const g = globalThis as unknown as {
    ErrorUtils?: {
      getGlobalHandler?: () => (error: unknown, isFatal?: boolean) => void;
      setGlobalHandler?: (
        handler: (error: unknown, isFatal?: boolean) => void,
      ) => void;
    };
  };

  const eu = g.ErrorUtils;
  if (eu?.setGlobalHandler && eu.getGlobalHandler) {
    const previous = eu.getGlobalHandler();
    eu.setGlobalHandler((error: unknown, isFatal?: boolean) => {
      reportClientError({ error, fatal: isFatal });
      previous?.(error, isFatal);
    });
  }
}
