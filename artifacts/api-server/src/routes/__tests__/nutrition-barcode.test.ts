/**
 * Integration tests: GET /nutrition/barcode status-code contract.
 *
 * Goal
 * ----
 * Verify that the barcode route maps every upstream condition to the right
 * status code and never surfaces a 500:
 *
 *   1. Product found                 → 200 + { item }
 *   2. Product not in OFF (status 0) → 404 { error: "product_not_found" }
 *   3. OFF returns 5xx               → 502 { error: "nutrition_upstream_error" }
 *   4. Network failure / timeout     → 502 (fetchJson catches, ok:false)
 *   5. Invalid barcode format        → 400 { error: "invalid_barcode" } (no upstream call)
 *   6. Cache hit                     → second call served without upstream fetch
 *
 * What is real vs. stubbed
 * ------------------------
 * Real: the Express router, fetchJson (incl. its catch-all), mapOffProduct,
 * barcode validation, and the in-memory TTL cache.
 *
 * Stubbed: global `fetch` (vi.stubGlobal) so upstream calls never leave the
 * process; req.log via middleware.
 *
 * Cache isolation: each test uses a unique barcode so the module-level cache
 * never serves stale answers across tests.
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal OFF v2 product response (found). */
function offProductFound(code: string, overrides: Record<string, unknown> = {}) {
  return {
    status: 1,
    product: {
      code,
      product_name: "Haferdrink",
      brands: "Oatly",
      nutriments: {
        proteins_100g: 1.0,
        carbohydrates_100g: 6.7,
        fat_100g: 1.5,
        fiber_100g: 0.8,
        "energy-kcal_100g": 46,
      },
      nutriscore_grade: "b",
      ingredients_text: "Wasser, Hafer 10%, Rapsöl, Meersalz",
      allergens_tags: ["en:gluten"],
      ...overrides,
    },
  };
}

/** OFF v2 "product not found" response (HTTP 200, status 0). */
function offProductNotFound() {
  return { status: 0, status_verbose: "product not found" };
}

/** A mock fetch that returns a 200 JSON response. */
function jsonFetch(body: unknown): ReturnType<typeof fetch> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  ) as ReturnType<typeof fetch>;
}

/** A mock fetch that returns a non-OK status. */
function errorFetch(status = 500): ReturnType<typeof fetch> {
  return Promise.resolve(
    new Response("Internal Server Error", { status }),
  ) as ReturnType<typeof fetch>;
}

/** A mock fetch that rejects (simulates network failure / timeout / abort). */
function networkFailFetch(): ReturnType<typeof fetch> {
  return Promise.reject(new Error("fetch failed")) as ReturnType<typeof fetch>;
}

// ---------------------------------------------------------------------------
// App factory
// ---------------------------------------------------------------------------

let nutritionRouter: typeof import("../nutrition").default;

async function buildApp() {
  if (!nutritionRouter) {
    nutritionRouter = (await import("../nutrition")).default;
  }
  const app = express();
  app.use(express.json());
  // Attach a minimal req.log so the route's req.log.warn() calls don't throw.
  app.use((req: Request, _res: Response, next: NextFunction) => {
    req.log = {
      warn: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      fatal: vi.fn(),
      debug: vi.fn(),
      trace: vi.fn(),
      level: "info",
      silent: vi.fn(),
      child: vi.fn(),
    } as unknown as typeof req.log;
    next();
  });
  app.use("/nutrition", nutritionRouter);
  return supertest(app);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("GET /nutrition/barcode — status-code contract", () => {
  it("returns 200 with the mapped item when the product is found", async () => {
    const code = "4000417025005";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => jsonFetch(offProductFound(code))),
    );

    const app = await buildApp();
    const res = await app.get(`/nutrition/barcode?code=${code}`);

    expect(res.status).toBe(200);
    expect(res.body.item).toMatchObject({
      id: `off:${code}`,
      source: "openfoodfacts",
      name: "Haferdrink",
      brand: "Oatly",
      barcode: code,
      calories: 46,
      nutriScore: "b",
    });
    expect(res.body.item.allergens).toContain("gluten");
  });

  it("returns 404 when OFF reports the product as not found (HTTP 200, status 0)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => jsonFetch(offProductNotFound())),
    );

    const app = await buildApp();
    const res = await app.get("/nutrition/barcode?code=9999999900001");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "product_not_found" });
  });

  it("returns 404 when the found product cannot be mapped (no name)", async () => {
    const code = "9999999900002";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() =>
        jsonFetch(offProductFound(code, { product_name: "", product_name_de: "" })),
      ),
    );

    const app = await buildApp();
    const res = await app.get(`/nutrition/barcode?code=${code}`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "product_not_found" });
  });

  it("returns 502 (not 500) when OFF responds with a 5xx", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => errorFetch(503)));

    const app = await buildApp();
    const res = await app.get("/nutrition/barcode?code=9999999900003");

    expect(res.status).toBe(502);
    expect(res.body).toEqual({ error: "nutrition_upstream_error" });
  });

  it("returns 502 (not 500) when the upstream fetch rejects (network failure/timeout)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => networkFailFetch()));

    const app = await buildApp();
    const res = await app.get("/nutrition/barcode?code=9999999900004");

    expect(res.status).toBe(502);
    expect(res.body).toEqual({ error: "nutrition_upstream_error" });
  });

  it("returns 502 (not 500) when the fetch aborts like the internal timeout does", async () => {
    // Simulate what AbortController.abort() produces after UPSTREAM_TIMEOUT_MS:
    // fetch rejects with a DOMException-like AbortError. fetchJson's catch-all
    // must map this to ok:false → 502, never an unhandled rejection.
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => {
        const err = new Error("This operation was aborted");
        err.name = "AbortError";
        return Promise.reject(err) as ReturnType<typeof fetch>;
      }),
    );

    const app = await buildApp();
    const res = await app.get("/nutrition/barcode?code=9999999900005");

    expect(res.status).toBe(502);
    expect(res.body).toEqual({ error: "nutrition_upstream_error" });
  });

  it("returns 400 without calling upstream for an invalid barcode format", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const app = await buildApp();
    const cases = [
      "abc",             // non-numeric
      "12345",           // too short (< 6 digits)
      "123456789012345", // too long (> 14 digits)
      "1234x67890",      // embedded letter
      "",                // missing entirely
    ];
    for (const bad of cases) {
      const res = await app.get(
        `/nutrition/barcode?code=${encodeURIComponent(bad)}`,
      );
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "invalid_barcode" });
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("serves a repeat lookup from cache without a second upstream call", async () => {
    const code = "9999999900006";
    const fetchSpy = vi
      .fn()
      .mockImplementation(() => jsonFetch(offProductFound(code)));
    vi.stubGlobal("fetch", fetchSpy);

    const app = await buildApp();
    const first = await app.get(`/nutrition/barcode?code=${code}`);
    expect(first.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const second = await app.get(`/nutrition/barcode?code=${code}`);
    expect(second.status).toBe(200);
    expect(second.body.item.id).toBe(`off:${code}`);
    // Cache hit — no additional upstream call.
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("does not cache failures — a 502 lookup retries upstream on the next call", async () => {
    const code = "9999999900007";
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => {
        calls++;
        return calls === 1 ? errorFetch(500) : jsonFetch(offProductFound(code));
      }),
    );

    const app = await buildApp();
    const first = await app.get(`/nutrition/barcode?code=${code}`);
    expect(first.status).toBe(502);

    const second = await app.get(`/nutrition/barcode?code=${code}`);
    expect(second.status).toBe(200);
    expect(second.body.item.barcode).toBe(code);
  });

  it("negative-caches 404s — repeated scans of an unknown barcode skip upstream", async () => {
    const code = "9999999900008";
    const fetchSpy = vi
      .fn()
      .mockImplementation(() => jsonFetch(offProductNotFound()));
    vi.stubGlobal("fetch", fetchSpy);

    const app = await buildApp();

    // First scan reaches upstream and returns 404.
    const first = await app.get(`/nutrition/barcode?code=${code}`);
    expect(first.status).toBe(404);
    expect(first.body).toEqual({ error: "product_not_found" });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Subsequent scans are answered from the negative cache — no extra upstream call.
    for (let i = 0; i < 3; i++) {
      const repeat = await app.get(`/nutrition/barcode?code=${code}`);
      expect(repeat.status).toBe(404);
      expect(repeat.body).toEqual({ error: "product_not_found" });
    }
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("negative-caches unmappable products (found but no name) — repeat scans skip upstream", async () => {
    const code = "9999999900009";
    const fetchSpy = vi
      .fn()
      .mockImplementation(() =>
        jsonFetch(offProductFound(code, { product_name: "", product_name_de: "" })),
      );
    vi.stubGlobal("fetch", fetchSpy);

    const app = await buildApp();

    const first = await app.get(`/nutrition/barcode?code=${code}`);
    expect(first.status).toBe(404);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const second = await app.get(`/nutrition/barcode?code=${code}`);
    expect(second.status).toBe(404);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
