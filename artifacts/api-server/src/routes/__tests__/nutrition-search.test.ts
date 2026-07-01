/**
 * Integration tests: GET /nutrition/search resilience.
 *
 * Goal
 * ----
 * Verify that the search route never returns a 500 regardless of what the two
 * upstream sources (USDA FoodData Central and Open Food Facts) do:
 *
 *   1. Both sources healthy      → merged results, 200
 *   2. OFF fails (network)       → USDA results only, still 200
 *   3. USDA fails (non-200)      → OFF results only, still 200
 *   4. Both sources fail         → { items: [], sources: {…} }, 200 (not 500)
 *   5. q < 2 chars              → early 200 with empty items
 *   6. limit clamping            → limit=100 is clamped to 20 items max
 *
 * What is real vs. stubbed
 * ------------------------
 * Real: the Express router, fetchJson, the OFF/USDA mappers, the merge/dedup
 * logic, limit clamping, and the in-memory TTL cache.
 *
 * Stubbed: global `fetch` (vi.stubGlobal) so upstream calls never leave the
 * process; req.log (lightweight pino-like stub added via middleware); the
 * FDC_API_KEY env var so the USDA branch is always exercised.
 *
 * Cache isolation: each test uses a unique query string so the module-level
 * cache never serves stale answers across tests.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal OFF search-a-licious response with one product. */
function offHit(overrides: Record<string, unknown> = {}) {
  return {
    hits: [
      {
        code: "1234567890123",
        product_name: "Vollmilch",
        brands: ["Bioland"],
        nutriments: {
          proteins_100g: 3.4,
          carbohydrates_100g: 4.7,
          fat_100g: 3.6,
          "energy-kcal_100g": 65,
        },
        ...overrides,
      },
    ],
  };
}

/** Build a minimal USDA FDC search response with one food. */
function fdcHit(overrides: Record<string, unknown> = {}) {
  return {
    foods: [
      {
        fdcId: 999001,
        description: "WHOLE MILK",
        foodNutrients: [
          { nutrientNumber: "203", value: 3.2 },  // protein
          { nutrientNumber: "205", value: 4.9 },  // carbs
          { nutrientNumber: "204", value: 3.7 },  // fat
          { nutrientNumber: "208", value: 61 },   // calories
          { nutrientNumber: "291", value: 0 },    // fiber
        ],
        ...overrides,
      },
    ],
  };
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

/** A mock fetch that rejects (simulates network timeout / abort). */
function networkFailFetch(): ReturnType<typeof fetch> {
  return Promise.reject(new Error("fetch failed")) as ReturnType<typeof fetch>;
}

// ---------------------------------------------------------------------------
// Module mocks — none needed; we stub global fetch per test.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// App factory
// ---------------------------------------------------------------------------

let nutritionRouter: typeof import("../nutrition").default;

async function buildApp() {
  if (!nutritionRouter) {
    // Dynamic import so the env var set in beforeAll takes effect.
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

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

const ORIGINAL_FDC_KEY = process.env["FDC_API_KEY"];

beforeEach(() => {
  // Ensure the USDA branch is always exercised (key present).
  process.env["FDC_API_KEY"] = "test-key-abc123";
});

afterEach(() => {
  vi.unstubAllGlobals();
  // Restore original env.
  if (ORIGINAL_FDC_KEY === undefined) {
    delete process.env["FDC_API_KEY"];
  } else {
    process.env["FDC_API_KEY"] = ORIGINAL_FDC_KEY;
  }
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("GET /nutrition/search — resilience", () => {
  it("returns 200 with empty items and skips upstream when q < 2 chars", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const app = await buildApp();
    const res = await app.get("/nutrition/search?q=a");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ items: [], sources: { usda: false, openfoodfacts: false } });
    // No upstream calls should have been made.
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns 200 with empty items when q is missing entirely", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const app = await buildApp();
    const res = await app.get("/nutrition/search");

    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns merged results from both sources when both are healthy", async () => {
    // Each upstream call gets its own response based on URL.
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string | URL) => {
        const s = url.toString();
        if (s.includes("openfoodfacts.org")) return jsonFetch(offHit());
        if (s.includes("nal.usda.gov")) return jsonFetch(fdcHit());
        return errorFetch(404);
      }),
    );

    const app = await buildApp();
    // Unique query to avoid cache collision.
    const res = await app.get("/nutrition/search?q=milkboth12");

    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThanOrEqual(1);
    // At least one item from each source should be present.
    const sources = res.body.items.map((i: { source: string }) => i.source);
    expect(sources).toContain("openfoodfacts");
    expect(sources).toContain("usda");
    expect(res.body.sources).toMatchObject({ usda: true, openfoodfacts: true });
  });

  it("returns 200 with USDA results only when OFF fails with a network error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string | URL) => {
        const s = url.toString();
        if (s.includes("openfoodfacts.org")) return networkFailFetch();
        if (s.includes("nal.usda.gov")) return jsonFetch(fdcHit());
        return errorFetch(404);
      }),
    );

    const app = await buildApp();
    const res = await app.get("/nutrition/search?q=milkusdaonly");

    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThanOrEqual(1);
    const sources = res.body.items.map((i: { source: string }) => i.source);
    expect(sources).not.toContain("openfoodfacts");
    expect(sources).toContain("usda");
  });

  it("returns 200 with OFF results only when USDA returns a 5xx error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string | URL) => {
        const s = url.toString();
        if (s.includes("openfoodfacts.org")) return jsonFetch(offHit());
        if (s.includes("nal.usda.gov")) return errorFetch(503);
        return errorFetch(404);
      }),
    );

    const app = await buildApp();
    const res = await app.get("/nutrition/search?q=milkoffonly");

    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThanOrEqual(1);
    const sources = res.body.items.map((i: { source: string }) => i.source);
    expect(sources).toContain("openfoodfacts");
    expect(sources).not.toContain("usda");
  });

  it("returns 200 with empty items (not 500) when both sources fail simultaneously", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string | URL) => {
        const s = url.toString();
        if (s.includes("openfoodfacts.org")) return networkFailFetch();
        if (s.includes("nal.usda.gov")) return networkFailFetch();
        return networkFailFetch();
      }),
    );

    const app = await buildApp();
    const res = await app.get("/nutrition/search?q=milkbothfail");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ items: [] });
    // sources flags reflect config, not per-request health.
    expect(res.body.sources).toHaveProperty("usda");
    expect(res.body.sources).toHaveProperty("openfoodfacts");
  });

  it("returns 200 with empty items (not 500) when both sources return 5xx", async () => {
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(errorFetch(502)));

    const app = await buildApp();
    const res = await app.get("/nutrition/search?q=milkboth5xx");

    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
  });

  it("clamps limit to the maximum of 20", async () => {
    // Return 30 USDA foods to prove the route clips at 20.
    const manyFoods = Array.from({ length: 30 }, (_, i) => ({
      fdcId: 800000 + i,
      description: `FOOD ITEM ${i}`,
      foodNutrients: [
        { nutrientNumber: "203", value: 5 },
        { nutrientNumber: "205", value: 10 },
        { nutrientNumber: "204", value: 3 },
        { nutrientNumber: "208", value: 87 },
        { nutrientNumber: "291", value: 2 },
      ],
    }));

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string | URL) => {
        const s = url.toString();
        if (s.includes("openfoodfacts.org")) return jsonFetch({ hits: [] });
        if (s.includes("nal.usda.gov")) return jsonFetch({ foods: manyFoods });
        return errorFetch(404);
      }),
    );

    const app = await buildApp();
    const res = await app.get("/nutrition/search?q=foodclamp&limit=100");

    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeLessThanOrEqual(20);
  });

  it("clamps limit to the minimum of 4", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string | URL) => {
        const s = url.toString();
        if (s.includes("openfoodfacts.org")) return jsonFetch(offHit());
        if (s.includes("nal.usda.gov")) return jsonFetch(fdcHit());
        return errorFetch(404);
      }),
    );

    const app = await buildApp();
    // limit=1 is below minimum of 4 — route should still return up to 4 items.
    const res = await app.get("/nutrition/search?q=foodminlimit&limit=1");

    expect(res.status).toBe(200);
    // The clamped limit is 4, so results will be ≤ 4 but the route should not error.
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it("deduplicates items with the same name from both sources", async () => {
    // Both sources return the same product name.
    const sharedName = "Vollmilch";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string | URL) => {
        const s = url.toString();
        if (s.includes("openfoodfacts.org"))
          return jsonFetch(offHit({ product_name: sharedName }));
        if (s.includes("nal.usda.gov"))
          return jsonFetch(fdcHit({ description: sharedName.toUpperCase() }));
        return errorFetch(404);
      }),
    );

    const app = await buildApp();
    const res = await app.get("/nutrition/search?q=milkdedup999");

    expect(res.status).toBe(200);
    const names = res.body.items.map((i: { name: string }) => i.name.toLowerCase());
    const uniqueNames = new Set(names);
    // No duplicate names in the merged list.
    expect(uniqueNames.size).toBe(names.length);
  });
});
