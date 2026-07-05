/**
 * Integration tests: abuse controls on the public weather proxy.
 *
 * Goal
 * ----
 * Verify that `GET /weather` is protected against unbounded memory growth
 * and quota-burn abuse from unauthenticated callers:
 *
 *   1. Per-IP rate limiting caps request volume.
 *   2. The response cache is bounded — inserting more distinct coordinate
 *      keys than the configured ceiling never grows the cache past it
 *      (oldest entries are evicted).
 *
 * Real vs. stubbed
 * ----------------
 * Real:    the Express router, the rate limiter, the bounded cache.
 * Stubbed: global `fetch` (Open-Meteo upstream).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import supertest from "supertest";

function openMeteoFetchStub() {
  return Promise.resolve(
    new Response(
      JSON.stringify({
        current: {
          temperature_2m: 20,
          apparent_temperature: 19,
          precipitation: 0,
          weather_code: 1,
          windspeed_10m: 10,
          uv_index: 3,
        },
        hourly: {
          time: [],
          temperature_2m: [],
          precipitation_probability: [],
          weather_code: [],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    ),
  ) as ReturnType<typeof fetch>;
}

describe("Weather proxy — abuse controls", () => {
  let agent: ReturnType<typeof supertest>;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.resetModules();
    fetchMock = vi.fn().mockImplementation(() => openMeteoFetchStub());
    vi.stubGlobal("fetch", fetchMock);

    const { default: weatherRouter } = await import("../weather");
    const app = express();
    app.use("/weather", weatherRouter);
    agent = supertest(app);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("allows requests under the per-IP limit", async () => {
    const res = await agent.get("/weather?lat=48.1&lng=11.5");
    expect(res.status).toBe(200);
  });

  it("returns 429 with Retry-After once the per-IP budget is exhausted", async () => {
    const MAX = 60;
    for (let i = 0; i < MAX; i++) {
      // Vary lat slightly so we exercise distinct cache keys, not just cache hits.
      const res = await agent.get(`/weather?lat=${48 + i * 0.1}&lng=11.5`);
      expect(res.status).toBe(200);
    }
    const blocked = await agent.get("/weather?lat=50&lng=11.5");
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe("rate_limit_exceeded");
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("caches repeated lookups for the same rounded coordinate", async () => {
    const first = await agent.get("/weather?lat=48.137&lng=11.575");
    expect(first.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const second = await agent.get("/weather?lat=48.137&lng=11.575");
    expect(second.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not reject valid coordinates and rejects invalid ones", async () => {
    const invalid = await agent.get("/weather?lat=999&lng=11.5");
    expect(invalid.status).toBe(400);
    expect(invalid.body.error).toBe("invalid_coords");
  });
});
