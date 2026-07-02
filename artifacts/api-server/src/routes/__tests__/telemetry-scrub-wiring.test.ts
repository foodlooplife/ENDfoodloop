/**
 * Integration test: the server scrubber is actually wired into every outbound
 * Sentry event — both the low-level capture pipeline (src/instrument.ts) and the
 * public client error relay (src/routes/telemetry.ts).
 *
 * Why
 * ---
 * `src/lib/scrub.ts` is exhaustively unit-tested in isolation, but a unit test
 * cannot prove the scrubber is connected to the wire. A future refactor of
 * instrument.ts (the captureError → fetch path) or telemetry.ts (the
 * POST /telemetry/error handler) could silently drop the scrub call and the
 * scrub unit tests would still pass while raw health values / PII leaked to
 * Sentry. This test exercises the real code paths end-to-end with the network
 * call stubbed, and asserts that what would actually hit Sentry's ingest
 * endpoint is fully sanitized.
 *
 * Scope
 * -----
 * Nothing in instrument.ts or telemetry.ts is mocked. Only two external seams
 * are controlled:
 *   - `global.fetch` is stubbed to capture the outbound Sentry HTTP payload
 *     instead of making a network call.
 *   - `SENTRY_DSN` is set (via stubEnv + resetModules + dynamic import) so the
 *     otherwise-inert capture pipeline becomes live and actually emits an event.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import supertest from "supertest";

const TEST_DSN = "https://publicKey123@o0.ingest.sentry.io/4567";

// Sentinels that must NEVER survive into an outbound Sentry event.
const SECRET_EMAIL = "anna.leak@example.com";

interface OutboundEvent {
  exception?: {
    values?: Array<{
      type?: string;
      value?: string;
      stacktrace?: { frames?: Array<{ function?: string }> };
    }>;
  };
  extra?: Record<string, unknown>;
  tags?: Record<string, string>;
  [k: string]: unknown;
}

/**
 * Records every fetch call's body so we can inspect what would have been sent
 * to Sentry. Returns 200 so the fire-and-forget `.catch()` is satisfied.
 */
function installFetchRecorder() {
  const bodies: OutboundEvent[] = [];
  const urls: string[] = [];
  const fetchMock = vi.fn(
    async (url: string | URL, init?: { body?: unknown }) => {
      urls.push(String(url));
      if (init?.body && typeof init.body === "string") {
        try {
          bodies.push(JSON.parse(init.body) as OutboundEvent);
        } catch {
          /* non-JSON body — ignore */
        }
      }
      return new Response(null, { status: 200 });
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return { bodies, urls, fetchMock };
}

/**
 * Loads a fresh instrument + telemetry module graph with SENTRY_DSN applied so
 * the capture pipeline is live. resetModules guarantees instrument.ts re-reads
 * process.env at evaluation time.
 */
async function loadLive() {
  vi.resetModules();
  vi.stubEnv("SENTRY_DSN", TEST_DSN);
  const instrument = await import("../../instrument");
  const telemetry = (await import("../telemetry")).default;
  return { instrument, telemetry };
}

/** Flatten an outbound event to a single string for leak assertions. */
function flatten(ev: OutboundEvent): string {
  return JSON.stringify(ev);
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

// ---------------------------------------------------------------------------
// captureError pipeline (src/instrument.ts)
// ---------------------------------------------------------------------------

describe("instrument.captureError — scrubber is wired into the outbound event", () => {
  it("redacts health metrics in the error message before it leaves the process", async () => {
    const { bodies } = installFetchRecorder();
    const { instrument } = await loadLive();

    expect(instrument.sentryEnabled).toBe(true);

    instrument.captureError(
      new Error(`compute failed for ${SECRET_EMAIL}: score=82 hrv=55 sleep=420`),
    );

    expect(bodies).toHaveLength(1);
    const value = bodies[0].exception?.values?.[0]?.value ?? "";
    // The raw email and the health key=value pairs must all be gone.
    expect(value).not.toContain(SECRET_EMAIL);
    expect(value).not.toMatch(/score=\d+/);
    expect(value).not.toMatch(/hrv=\d+/);
    expect(value).not.toMatch(/sleep=\d+/);
    expect(value).toContain("[redacted]");
  });

  it("redacts health-value keys passed via extra", async () => {
    const { bodies } = installFetchRecorder();
    const { instrument } = await loadLive();

    instrument.captureError(new Error("api error"), {
      extra: {
        biologicalScore: 82,
        hrv: 55,
        sleepDuration: 420,
        pillarScores: { recover: 78, move: 85 },
        requestId: "req_abc", // safe — must survive
      },
    });

    expect(bodies).toHaveLength(1);
    const extra = bodies[0].extra ?? {};
    expect(extra.biologicalScore).toBe("[redacted]");
    expect(extra.hrv).toBe("[redacted]");
    expect(extra.sleepDuration).toBe("[redacted]");
    expect(extra.pillarScores).toBe("[redacted]");
    // A non-sensitive field is preserved so we know scrubbing is selective.
    expect(extra.requestId).toBe("req_abc");
  });

  it("scrubs PII / health values out of the stack trace frame", async () => {
    const { bodies } = installFetchRecorder();
    const { instrument } = await loadLive();

    const err = new Error("boom");
    err.stack =
      "Error: boom\n  at computeScore (scoreEngine.ts:42) score=82 hrv=55\n  contact anna.leak@example.com";
    instrument.captureError(err);

    const frame =
      bodies[0].exception?.values?.[0]?.stacktrace?.frames?.[0]?.function ?? "";
    expect(frame).not.toContain(SECRET_EMAIL);
    expect(frame).not.toMatch(/score=\d+/);
    expect(frame).not.toMatch(/hrv=\d+/);
    // The structural part of the frame survives so the trace stays useful.
    expect(frame).toContain("at computeScore");
  });

  it("is fully inert (no outbound fetch) when SENTRY_DSN is unset", async () => {
    const { fetchMock } = installFetchRecorder();
    vi.resetModules();
    vi.stubEnv("SENTRY_DSN", "");
    const instrument = await import("../../instrument");

    expect(instrument.sentryEnabled).toBe(false);
    instrument.captureError(new Error("score=82 hrv=55"));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// telemetry route (src/routes/telemetry.ts) → instrument → Sentry
// ---------------------------------------------------------------------------

function makeApp(telemetryRouter: express.Router) {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  // Attach a no-op req.log so the route's req.log?.warn path runs.
  app.use((req: Request, _res: Response, next: NextFunction) => {
    (req as unknown as { log: unknown }).log = {
      warn: () => {},
      info: () => {},
      error: () => {},
      debug: () => {},
    };
    next();
  });
  app.use("/telemetry", telemetryRouter);
  return app;
}

describe("POST /telemetry/error — scrubbed before it is forwarded to Sentry", () => {
  it("strips PII and health metrics from a synthetic client crash report", async () => {
    const { bodies } = installFetchRecorder();
    const { telemetry } = await loadLive();

    const res = await supertest(makeApp(telemetry))
      .post("/telemetry/error")
      .send({
        name: "ScoreError",
        message: `crash for ${SECRET_EMAIL}: score=82 hrv=55 sleep=420`,
        stack:
          "ScoreError: crash\n  at render (Today.tsx:10) score=82\n  anna.leak@example.com",
        componentStack:
          "in TodayScreen\n  hrv=55 weight=72.5 contact anna.leak@example.com",
        platform: "ios",
        appVersion: "1.0.0",
        fatal: true,
      });

    expect(res.status).toBe(204);
    expect(bodies).toHaveLength(1);

    const joined = flatten(bodies[0]);
    // No raw email anywhere in the outbound payload.
    expect(joined).not.toContain(SECRET_EMAIL);
    // No raw health key=value pairs anywhere in the outbound payload.
    expect(joined).not.toMatch(/score=\d+/);
    expect(joined).not.toMatch(/hrv=\d+/);
    expect(joined).not.toMatch(/sleep=\d+/);
    expect(joined).not.toMatch(/weight=\d+/);
    expect(joined).toContain("[redacted]");

    // Structural fields still make it through so the report stays actionable.
    expect(bodies[0].tags?.source).toBe("mobile");
    expect(bodies[0].tags?.platform).toBe("ios");
    expect(bodies[0].exception?.values?.[0]?.type).toBe("ScoreError");
  });

  it("rejects an empty report before reaching Sentry", async () => {
    const { fetchMock } = installFetchRecorder();
    const { telemetry } = await loadLive();

    const res = await supertest(makeApp(telemetry))
      .post("/telemetry/error")
      .send({ platform: "ios" });

    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("drops smuggled health JSON keys — hrv, recoveryScore are absent from the outbound event", async () => {
    // A malicious or buggy client sends health fields as top-level JSON body
    // keys alongside the legitimate crash fields. The route must not forward
    // them to Sentry — they should be absent from the outbound event entirely.
    const { bodies } = installFetchRecorder();
    const { telemetry } = await loadLive();

    const res = await supertest(makeApp(telemetry))
      .post("/telemetry/error")
      .send({
        name: "SyncError",
        message: "health data sync failed",
        platform: "ios",
        appVersion: "1.2.0",
        // Smuggled health fields — must never appear in the Sentry event.
        hrv: 55,
        recoveryScore: 78,
        biologicalScore: 82,
        sleepDuration: 420,
        pillarScores: { recover: 78, move: 85, fuel: 72, mind: 66 },
      });

    expect(res.status).toBe(204);
    expect(bodies).toHaveLength(1);

    const raw = flatten(bodies[0]);
    // Health keys must not appear anywhere in the serialized event.
    expect(raw).not.toContain('"hrv"');
    expect(raw).not.toContain('"recoveryScore"');
    expect(raw).not.toContain('"biologicalScore"');
    expect(raw).not.toContain('"sleepDuration"');
    expect(raw).not.toContain('"pillarScores"');

    // Legitimate structural metadata must still be present.
    expect(bodies[0].tags?.source).toBe("mobile");
    expect(bodies[0].tags?.platform).toBe("ios");
    expect(bodies[0].exception?.values?.[0]?.type).toBe("SyncError");
  });
});
