import pino from "pino";
import { scrubValue } from "./scrub";

const isProduction = process.env.NODE_ENV === "production";

/**
 * Pino `logMethod` hook that scrubs health-value keys from the first argument
 * of every structured log call before the entry is serialized. Defence in depth:
 * even if a route handler accidentally logs `{ score, hrv, sleepDuration, … }`
 * those keys are replaced with `"[redacted]"` in the structured JSON output,
 * identical to how the telemetry scrubber works.
 *
 * The hook only transforms plain objects — Error instances, primitives, and
 * arrays at the first argument position are passed through unchanged. pino will
 * still serialize them correctly; the hook is purely for the merge-object slot.
 *
 * Exported so unit tests can instantiate a fresh pino logger with the same hook
 * against a controllable stream without loading the process-level singleton.
 */
export function healthScrubLogMethod(
  this: pino.Logger,
  inputArgs: Parameters<pino.LogFn>,
  method: pino.LogFn,
): void {
  if (
    inputArgs.length > 0 &&
    inputArgs[0] !== null &&
    typeof inputArgs[0] === "object" &&
    !Array.isArray(inputArgs[0]) &&
    !(inputArgs[0] instanceof Error)
  ) {
    (inputArgs as unknown[])[0] = scrubValue(
      inputArgs[0] as Record<string, unknown>,
    );
  }
  method.apply(this, inputArgs);
}

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    "res.headers['set-cookie']",
  ],
  hooks: {
    logMethod: healthScrubLogMethod,
  },
  ...(isProduction
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: { colorize: true },
        },
      }),
});
