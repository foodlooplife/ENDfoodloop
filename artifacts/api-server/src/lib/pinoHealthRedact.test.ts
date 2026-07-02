/**
 * Unit test: the Pino logger's `healthScrubLogMethod` hook redacts health-value
 * keys from structured log objects before they are serialized to JSON.
 *
 * Defence goal
 * ------------
 * A route handler that accidentally logs `req.log.info({ score, hrv,
 * sleepDuration }, "debug dump")` must NOT produce a log line containing those
 * health values. The `healthScrubLogMethod` hook intercepts every log call and
 * runs `scrubValue` on the merge-object argument, replacing health-sounding keys
 * with `"[redacted]"`.
 *
 * What is real vs. faked
 * ----------------------
 * Real:   `healthScrubLogMethod` from logger.ts, `scrubValue` from scrub.ts.
 * Faked:  The pino destination is a synchronous in-memory stream so we can
 *         inspect the JSON lines without starting a worker transport.
 *
 * Run with: pnpm --filter @workspace/api-server run test  (vitest picks this up)
 */

import { describe, it, expect } from "vitest";
import pino from "pino";
import { Writable } from "node:stream";
import { healthScrubLogMethod } from "./logger";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Create a pino logger that writes synchronously to an in-memory buffer. */
function buildLogger() {
  const lines: string[] = [];
  const dest = new Writable({
    write(chunk: Buffer | string, _enc, cb) {
      lines.push(chunk.toString().trim());
      cb();
    },
  });
  const log = pino(
    {
      level: "debug",
      hooks: { logMethod: healthScrubLogMethod },
    },
    dest,
  );
  return { log, lines };
}

/** Parse the last captured log line as JSON. */
function lastLine(lines: string[]): Record<string, unknown> {
  const raw = lines[lines.length - 1] ?? "{}";
  return JSON.parse(raw) as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("healthScrubLogMethod — health keys are redacted in log output", () => {
  it("redacts a top-level health key (score)", () => {
    const { log, lines } = buildLogger();
    log.info({ score: 82, event: "debug_dump" }, "accidental health log");
    const parsed = lastLine(lines);
    expect(parsed["score"]).toBe("[redacted]");
    expect(parsed["event"]).toBe("debug_dump");
    expect(parsed["msg"]).toBe("accidental health log");
  });

  it("redacts hrv and sleepDuration", () => {
    const { log, lines } = buildLogger();
    log.warn({ hrv: 55, sleepDuration: 420, userId: "usr_abc" }, "dump");
    const parsed = lastLine(lines);
    expect(parsed["hrv"]).toBe("[redacted]");
    expect(parsed["sleepDuration"]).toBe("[redacted]");
    expect(parsed["userId"]).toBe("usr_abc");
  });

  it("redacts a full ScoreResult-like object dump", () => {
    const { log, lines } = buildLogger();
    log.info(
      {
        biologicalScore: 82,
        hrv: 55,
        sleepDuration: 420,
        pillarScores: { recover: 78, move: 85, fuel: 72, mind: 66 },
        requestId: "req_xyz",
      },
      "score result dump",
    );
    const parsed = lastLine(lines);
    expect(parsed["biologicalScore"]).toBe("[redacted]");
    expect(parsed["hrv"]).toBe("[redacted]");
    expect(parsed["sleepDuration"]).toBe("[redacted]");
    expect(parsed["pillarScores"]).toBe("[redacted]");
    expect(parsed["requestId"]).toBe("req_xyz");
  });

  it("passes non-health objects through unchanged", () => {
    const { log, lines } = buildLogger();
    log.info({ event: "screen_view", screen: "today", platform: "ios" }, "nav");
    const parsed = lastLine(lines);
    expect(parsed["event"]).toBe("screen_view");
    expect(parsed["screen"]).toBe("today");
    expect(parsed["platform"]).toBe("ios");
  });

  it("does not alter string-only log calls (no merge object)", () => {
    const { log, lines } = buildLogger();
    log.info("plain string message");
    const parsed = lastLine(lines);
    expect(parsed["msg"]).toBe("plain string message");
  });

  it("does not corrupt Error objects passed as the first argument", () => {
    const { log, lines } = buildLogger();
    const err = new Error("boom");
    log.error(err, "uncaught error");
    const parsed = lastLine(lines);
    // pino serializes the error; the message and level must be intact
    expect(parsed["msg"]).toBe("uncaught error");
    expect(parsed["level"]).toBe(50);
  });

  it("redacts health keys nested inside an 'err' field object", () => {
    const { log, lines } = buildLogger();
    log.warn({ err: { code: "E_SCORE", biologicalScore: 82 }, op: "save" }, "save failed");
    const parsed = lastLine(lines);
    const err = parsed["err"] as Record<string, unknown>;
    expect(err["biologicalScore"]).toBe("[redacted]");
    expect(err["code"]).toBe("E_SCORE");
    expect(parsed["op"]).toBe("save");
  });
});
