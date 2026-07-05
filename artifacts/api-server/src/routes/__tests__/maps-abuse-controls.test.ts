/**
 * Integration tests: abuse controls on the public Google Maps proxy.
 *
 * Goal
 * ----
 * Verify that `GET /maps/static` and `GET /maps/geocode` are protected
 * against unauthenticated quota-burn abuse:
 *
 *   1. A shared per-IP rate limit covers BOTH endpoints (an attacker can't
 *      double their budget by splitting requests across /static + /geocode).
 *   2. Excess requests return 429 with a Retry-After header.
 *   3. Repeated geocode lookups of the same place are served from a local
 *      cache instead of re-querying the upstream Google API every time.
 *
 * Real vs. stubbed
 * ----------------
 * Real:    the Express router, the rate limiter, the geocode cache.
 * Stubbed: global `fetch` (Google Maps upstream) and req.log.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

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

function geocodeFetchStub() {
  return Promise.resolve(
    new Response(
      JSON.stringify({
        status: "OK",
        results: [
          {
            formatted_address: "Marienplatz, München",
            geometry: { location: { lat: 48.1373, lng: 11.5754 } },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    ),
  ) as ReturnType<typeof fetch>;
}

function staticMapFetchStub() {
  return Promise.resolve(
    new Response(new Uint8Array([1, 2, 3]), {
      status: 200,
      headers: { "Content-Type": "image/png" },
    }),
  ) as ReturnType<typeof fetch>;
}

describe("Maps proxy — abuse controls", () => {
  let agent: ReturnType<typeof supertest>;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.resetModules();
    vi.stubEnv("GOOGLE_API_KEY", "test-key");
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { default: mapsRouter } = await import("../maps");
    const app = express();
    addLogStub(app);
    app.use("/maps", mapsRouter);
    agent = supertest(app);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("allows requests under the shared limit", async () => {
    fetchMock.mockImplementation(() => geocodeFetchStub());
    const res = await agent.get("/maps/geocode?q=Marienplatz");
    expect(res.status).toBe(200);
  });

  it("returns 429 with Retry-After once the shared per-IP budget is exhausted", async () => {
    fetchMock.mockImplementation(() => geocodeFetchStub());
    const MAX = 30;
    for (let i = 0; i < MAX; i++) {
      const res = await agent.get(`/maps/geocode?q=place-${i}`);
      expect(res.status).toBe(200);
    }
    const blocked = await agent.get("/maps/geocode?q=overflow");
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe("rate_limit_exceeded");
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("the /static and /geocode budgets are shared (splitting requests doesn't double the quota)", async () => {
    fetchMock.mockImplementation((input: unknown) => {
      const url = String(input);
      return url.includes("staticmap") ? staticMapFetchStub() : geocodeFetchStub();
    });

    // 15 geocode + 15 static = 30 total, right at the shared limit.
    for (let i = 0; i < 15; i++) {
      const geo = await agent.get(`/maps/geocode?q=place-${i}`);
      expect(geo.status).toBe(200);
      const stat = await agent.get("/maps/static?center=48.1,11.5");
      expect(stat.status).toBe(200);
    }

    const blocked = await agent.get("/maps/geocode?q=overflow");
    expect(blocked.status).toBe(429);
  });

  it("caches repeated geocode lookups instead of re-hitting the upstream API", async () => {
    fetchMock.mockImplementation(() => geocodeFetchStub());

    const first = await agent.get("/maps/geocode?q=Marienplatz München");
    expect(first.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const second = await agent.get("/maps/geocode?q=Marienplatz München");
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    // Still only one upstream call — served from cache.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("caches case-insensitively (normalizes the query before keying the cache)", async () => {
    fetchMock.mockImplementation(() => geocodeFetchStub());

    await agent.get("/maps/geocode?q=Marienplatz");
    await agent.get("/maps/geocode?q=marienplatz");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects excessively long geocode queries before hitting upstream", async () => {
    fetchMock.mockImplementation(() => geocodeFetchStub());
    const longQuery = "a".repeat(500);
    const res = await agent.get(`/maps/geocode?q=${longQuery}`);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("query_too_long");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
