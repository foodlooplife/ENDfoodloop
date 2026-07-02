/**
 * Integration tests: rate limiting on the public nutrition endpoints.
 *
 * Goal
 * ----
 * Verify that `GET /nutrition/search` and `GET /nutrition/barcode` are
 * protected by an in-memory sliding-window rate limiter:
 *
 *   1. Requests under the limit are passed through (no 429).
 *   2. The (N+1)th request within the window returns 429.
 *   3. The 429 response includes a `Retry-After` header.
 *   4. A spoofed X-Forwarded-For header does NOT bypass the per-IP limit —
 *      the rate limiter keys on `req.ip` (resolved by Express's trust proxy
 *      policy), not on a raw XFF header value.
 *   5. The barcode endpoint is independently rate-limited.
 *
 * What is real vs. stubbed
 * ------------------------
 * Real:    the Express router, the nutritionRateLimit middleware.
 * Stubbed: global `fetch` so upstream calls (OFF, USDA) never leave the
 *          process; req.log via a lightweight middleware.
 *
 * The rate limiter module maintains a process-level Map. To isolate test
 * state we force module reloads via vi.resetModules() before each test group
 * so each test gets a clean counter state.
 *
 * Trust proxy note: in the test app we do NOT set `trust proxy`, so
 * `req.ip` = socket remote address (the supertest loopback, "::ffff:127.0.0.1"
 * or "127.0.0.1"). This correctly models the "trust proxy not spoofable" case:
 * a forged X-Forwarded-For header is ignored and the limit is keyed on the
 * actual socket address.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** A fetch stub that returns a well-formed OFF search-a-licious 200 response. */
function offSearchFetch() {
  return Promise.resolve(
    new Response(JSON.stringify({ hits: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  ) as ReturnType<typeof fetch>;
}

/** A fetch stub that returns a well-formed OFF product 404 (no product). */
function offBarcodeFetch() {
  return Promise.resolve(
    new Response(JSON.stringify({ status: 0 }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  ) as ReturnType<typeof fetch>;
}

function addLogStub(app: express.Application) {
  app.use((req: Request, _res: Response, next: NextFunction) => {
    (req as unknown as { log: unknown }).log = {
      warn: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      debug: vi.fn(),
      fatal: vi.fn(),
      trace: vi.fn(),
      level: "info",
      silent: vi.fn(),
      child: vi.fn(),
    };
    next();
  });
}

// ---------------------------------------------------------------------------
// /nutrition/search rate-limiting
// ---------------------------------------------------------------------------

describe("GET /nutrition/search — rate limiting", () => {
  let agent: ReturnType<typeof supertest>;

  beforeEach(async () => {
    vi.resetModules();
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => offSearchFetch()));
    vi.stubEnv("FDC_API_KEY", "test-key");

    const { default: nutritionRouter } = await import("../nutrition");
    const app = express();
    // trust proxy intentionally NOT set here — req.ip = socket address.
    // This is the correct model for the spoof-resistance test.
    app.use(express.json());
    addLogStub(app);
    app.use("/nutrition", nutritionRouter);
    agent = supertest(app);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("allows requests under the limit (first request → 200)", async () => {
    const res = await agent.get("/nutrition/search?q=apfel");
    expect(res.status).toBe(200);
  });

  it("returns 429 after exceeding the per-IP window limit", async () => {
    const MAX = 60;
    for (let i = 0; i < MAX; i++) {
      const res = await agent.get(`/nutrition/search?q=x${i}`);
      expect(res.status).toBe(200);
    }
    const blocked = await agent.get("/nutrition/search?q=overflow");
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe("rate_limit_exceeded");
  });

  it("includes a Retry-After header on 429", async () => {
    const MAX = 60;
    for (let i = 0; i < MAX; i++) {
      await agent.get(`/nutrition/search?q=y${i}`);
    }
    const blocked = await agent.get("/nutrition/search?q=overflow");
    expect(blocked.status).toBe(429);
    const retryAfter = Number(blocked.headers["retry-after"]);
    expect(Number.isFinite(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(60);
  });

  it("spoofed X-Forwarded-For header does NOT bypass the rate limit", async () => {
    // Without app.set("trust proxy"), Express ignores X-Forwarded-For and
    // resolves req.ip to the raw socket address. All requests come from the
    // same socket (supertest loopback), so the limit is not bypassable by
    // adding a spoofed XFF header that claims a "different" IP.
    const MAX = 60;
    for (let i = 0; i < MAX; i++) {
      await agent.get(`/nutrition/search?q=z${i}`);
    }

    // Attacker tries to bypass by injecting a fake client IP in XFF.
    const blocked = await agent
      .get("/nutrition/search?q=bypass_attempt")
      .set("X-Forwarded-For", "1.2.3.4");

    // Must still be blocked — the XFF spoof is ignored.
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe("rate_limit_exceeded");
  });
});

// ---------------------------------------------------------------------------
// /nutrition/barcode rate-limiting
// ---------------------------------------------------------------------------

describe("GET /nutrition/barcode — rate limiting", () => {
  let agent: ReturnType<typeof supertest>;

  beforeEach(async () => {
    vi.resetModules();
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => offBarcodeFetch()));

    const { default: nutritionRouter } = await import("../nutrition");
    const app = express();
    app.use(express.json());
    addLogStub(app);
    app.use("/nutrition", nutritionRouter);
    agent = supertest(app);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("allows barcode requests under the limit → passes through to route handler", async () => {
    const res = await agent.get("/nutrition/barcode?code=737628064502");
    // OFF returns status:0 → 404 product_not_found, but NOT 429.
    expect([200, 404]).toContain(res.status);
    expect(res.status).not.toBe(429);
  });

  it("returns 429 after exceeding the per-IP window limit on barcode endpoint", async () => {
    const MAX = 60;
    for (let i = 0; i < MAX; i++) {
      const code = `400638133390${String(i).padStart(2, "0")}`.slice(0, 13);
      await agent.get(`/nutrition/barcode?code=${code}`);
    }
    const blocked = await agent.get("/nutrition/barcode?code=4006381333999");
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe("rate_limit_exceeded");
    expect(blocked.headers["retry-after"]).toBeDefined();
  });
});
