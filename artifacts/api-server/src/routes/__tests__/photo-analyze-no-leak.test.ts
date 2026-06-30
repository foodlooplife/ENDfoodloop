/**
 * Regression test: the /nutrition/photo-analyze endpoint must NEVER write the
 * raw base64 image (or any other request body) into the server logs.
 *
 * Why
 * ---
 * The endpoint receives a base64 JPEG and forwards it to GPT-4o. The HTTP
 * request logger (pino-http, configured in src/app.ts) only serializes
 * id/method/url and deliberately strips the body and query string, and the
 * route itself only logs an error object on failure — never req.body. This test
 * fails loudly if a future change starts dumping the request body (e.g. via a
 * body-logging middleware or `req.log.info({ body: req.body })`), or if the
 * OpenAI error path ever begins carrying the image.
 *
 * Scope
 * -----
 * The real route handler runs unmodified. Only its external dependencies are
 * stubbed: requireAuth (so we can exercise the authenticated path) and the
 * OpenAI client (so no network call is made). A recording logger is attached as
 * req.log to capture everything the handler logs.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import supertest from "supertest";

// The OpenAI completion mock — hoisted so it is available inside the vi.mock
// factory closure that runs before module resolution.
const { createMock } = vi.hoisted(() => ({ createMock: vi.fn() }));

vi.mock("../../lib/auth", () => ({
  // The photo-analyze handler only reads req.body and req.log, so the auth
  // stand-in just lets the request through to exercise the authenticated path.
  requireAuth: (_req: Request, _res: Response, next: NextFunction) => next(),
  requireRole:
    () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

vi.mock("../../lib/openaiClient", () => ({
  getCoachClient: () => ({
    chat: { completions: { create: createMock } },
  }),
  COACH_MODEL: "gpt-test",
}));

import nutritionRouter from "../nutrition";

// ---------------------------------------------------------------------------
// Recording logger: captures every log call as a flat string so we can assert
// the image never appears anywhere in the logged output. Errors are serialized
// including their non-enumerable own properties (message/stack) to simulate the
// worst case where a logger expands the full error object.
// ---------------------------------------------------------------------------
const logged: string[] = [];

function stringifyArg(a: unknown): string {
  if (typeof a === "string") return a;
  try {
    return JSON.stringify(a, Object.getOwnPropertyNames(a ?? {}));
  } catch {
    return String(a);
  }
}

function recordingLogger(): Record<string, unknown> {
  const rec = (...args: unknown[]) => {
    logged.push(args.map(stringifyArg).join(" "));
  };
  return {
    info: rec,
    warn: rec,
    error: rec,
    debug: rec,
    child: () => recordingLogger(),
  };
}

function makeApp() {
  const app = express();
  // Generous body limit so only the route's own 25 MB check fires on the
  // oversized-payload test (express itself must not reject first).
  app.use(express.json({ limit: "50mb" }));
  app.use((req: Request, _res: Response, next: NextFunction) => {
    (req as unknown as { log: unknown }).log = recordingLogger();
    next();
  });
  app.use("/nutrition", nutritionRouter);
  return app;
}

// A unique, easily-detectable sentinel that stands in for the base64 image.
// Length is comfortably above the 100-char floor and below the 5 MB ceiling
// the route enforces.
const SENTINEL_IMAGE = `SENTINEL_BASE64_IMAGE_${"QUJDREVG".repeat(40)}`;

function assertNoImageLeak() {
  const joined = logged.join("\n");
  expect(joined).not.toContain(SENTINEL_IMAGE);
  expect(joined).not.toContain("SENTINEL_BASE64_IMAGE_");
}

describe("/nutrition/photo-analyze — no raw image in logs", () => {
  beforeEach(() => {
    logged.length = 0;
    createMock.mockReset();
  });

  it("does not log the image on a successful analysis", async () => {
    createMock.mockResolvedValue({
      choices: [
        {
          message: {
            content:
              '[{"name":"Apfel","portion":"1 Stück","calories":52,"protein":0,"carbs":14,"fat":0,"fiber":2}]',
          },
        },
      ],
    });

    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ image: SENTINEL_IMAGE });

    expect(res.status).toBe(200);
    expect(res.body.foods).toHaveLength(1);
    assertNoImageLeak();
  });

  it("does not log the image when the OpenAI call fails", async () => {
    createMock.mockRejectedValue(new Error("upstream vision failure"));

    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ image: SENTINEL_IMAGE });

    expect(res.status).toBe(500);
    expect(res.body.error).toBe("analysis_failed");
    // The failure IS logged (so operators can see it happened)…
    expect(logged.join("\n")).toContain("photo-analyze failed");
    // …but the image must not be part of that (or any) log line.
    assertNoImageLeak();
  });

  it("rejects an oversized payload without logging it", async () => {
    // The route rejects when the SUM of all image lengths exceeds
    // 5_000_000 * 5 = 25_000_000 bytes.  A single 5 MB image does NOT trigger
    // the cap; we need at least 5 images of 5_000_001 chars each (total
    // 25_000_005 > 25_000_000) to reliably get a 413.
    const huge = "A".repeat(5_000_001);
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: [huge, huge, huge, huge, huge] });

    expect(res.status).toBe(413);
    // The handler returns before reaching OpenAI; the raw payload must not
    // appear anywhere in the logs.
    expect(logged.join("\n")).not.toContain("A".repeat(100));
  });
});
