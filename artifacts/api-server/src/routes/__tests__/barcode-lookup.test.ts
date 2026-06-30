/**
 * Coverage tests for GET /nutrition/barcode.
 *
 * Locks in the guarantee that every failure path in the barcode route returns
 * an explicit HTTP error — never a 200 with a blank body or a hung response.
 * Covers all four outcomes listed in the task:
 *   - valid barcode hit (200 with item)
 *   - barcode 404 from OFF (OFF status=0 → 404 product_not_found)
 *   - invalid barcode format (400 invalid_barcode, no upstream call)
 *   - upstream timeout / network error (502 nutrition_upstream_error)
 *
 * The route calls `fetch` internally inside `fetchJson`. We stub `globalThis.fetch`
 * via vi.stubGlobal so no real network calls are made. Auth is not required for
 * this endpoint (it is intentionally public), so no auth stub is needed.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import supertest from "supertest";

// Stub auth and LLM modules that the nutrition router imports transitively.
vi.mock("../../lib/auth", () => ({
  requireAuth: (_req: Request, _res: Response, next: NextFunction) => next(),
  requireRole:
    () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

vi.mock("../../lib/openaiClient", () => ({
  getCoachClient: vi.fn().mockReturnValue(null),
  COACH_MODEL: "gpt-test",
}));

vi.mock("../../lib/llmLogger", () => ({
  logLlmUsage: vi.fn(),
}));

import nutritionRouter from "../nutrition";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal express app that mounts the nutrition router. */
function makeApp() {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    (req as unknown as { log: unknown }).log = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
      child: function () {
        return this;
      },
    };
    next();
  });
  app.use("/nutrition", nutritionRouter);
  return app;
}

/** Build a Fetch API Response whose JSON body represents an Open Food Facts product hit. */
function offFoundResponse(barcode: string) {
  const body = {
    status: 1,
    product: {
      code: barcode,
      product_name: "Testprodukt",
      brands: "TestBrand",
      nutriments: {
        proteins_100g: 3.2,
        carbohydrates_100g: 12.1,
        fat_100g: 1.5,
        fiber_100g: 0.8,
        "energy-kcal_100g": 74,
      },
      nutriscore_grade: "b",
      ingredients_text: "Wasser, Zucker",
      allergens_tags: [],
    },
  };
  return new globalThis.Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

/** Build a Fetch API Response representing an OFF "not found" reply (status=0). */
function offNotFoundResponse() {
  return new globalThis.Response(JSON.stringify({ status: 0 }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

// Use a distinct barcode per test group so the route's in-memory TTL cache
// never serves a cached hit to a test that expects a miss or an error.
const BARCODE_FOUND = "737628064502"; // 12-digit EAN/UPC — happy-path group
const BARCODE_NOT_FOUND = "4006381333931"; // 13-digit EAN — not-found group
const BARCODE_UPSTREAM_ERR = "5000112637922"; // 13-digit EAN — upstream-error group
const BARCODE_FORMAT_ERR = "737628064502"; // format tests never reach the cache

// ---------------------------------------------------------------------------
// Save and restore real fetch around each test.
// ---------------------------------------------------------------------------

let originalFetch: typeof globalThis.fetch;
beforeEach(() => {
  originalFetch = globalThis.fetch;
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("GET /nutrition/barcode — invalid barcode format → 400", () => {
  it("returns 400 invalid_barcode for a missing code parameter", async () => {
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return offFoundResponse(BARCODE_FORMAT_ERR);
    }) as unknown as typeof globalThis.fetch;

    const res = await supertest(makeApp()).get("/nutrition/barcode");

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("invalid_barcode");
    expect(fetchCalled).toBe(false);
  });

  it("returns 400 invalid_barcode for a barcode that is too short (< 6 digits)", async () => {
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return offFoundResponse(BARCODE_FORMAT_ERR);
    }) as unknown as typeof globalThis.fetch;

    const res = await supertest(makeApp()).get(
      "/nutrition/barcode?code=12345",
    );

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("invalid_barcode");
    expect(fetchCalled).toBe(false);
  });

  it("returns 400 invalid_barcode for a code with non-digit characters", async () => {
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return offFoundResponse(BARCODE_FORMAT_ERR);
    }) as unknown as typeof globalThis.fetch;

    const res = await supertest(makeApp()).get(
      "/nutrition/barcode?code=ABC1234567",
    );

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("invalid_barcode");
    expect(fetchCalled).toBe(false);
  });

  it("returns 400 invalid_barcode for a code that is too long (> 14 digits)", async () => {
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return offFoundResponse(BARCODE_FORMAT_ERR);
    }) as unknown as typeof globalThis.fetch;

    const res = await supertest(makeApp()).get(
      "/nutrition/barcode?code=123456789012345",
    );

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("invalid_barcode");
    expect(fetchCalled).toBe(false);
  });
});

describe("GET /nutrition/barcode — valid barcode hit → 200 with item", () => {
  it("returns 200 with a mapped item when OFF finds the product", async () => {
    globalThis.fetch = (async () =>
      offFoundResponse(BARCODE_FOUND)) as unknown as typeof globalThis.fetch;

    const res = await supertest(makeApp()).get(
      `/nutrition/barcode?code=${BARCODE_FOUND}`,
    );

    expect(res.status).toBe(200);
    expect(res.body.item).toBeDefined();
    expect(res.body.item.id).toBe(`off:${BARCODE_FOUND}`);
    expect(res.body.item.source).toBe("openfoodfacts");
    expect(res.body.item.name).toBe("Testprodukt");
    expect(res.body.item.barcode).toBe(BARCODE_FOUND);
  });

  it("maps macros (protein, carbs, fat, fiber, calories) from the OFF nutriments", async () => {
    // Second test in this group — served from cache set by first test, which is fine:
    // the cache holds the same well-formed item, so assertions still hold.
    globalThis.fetch = (async () =>
      offFoundResponse(BARCODE_FOUND)) as unknown as typeof globalThis.fetch;

    const res = await supertest(makeApp()).get(
      `/nutrition/barcode?code=${BARCODE_FOUND}`,
    );

    expect(res.status).toBe(200);
    const item = res.body.item as {
      protein: number;
      carbs: number;
      fat: number;
      fiber: number;
      calories: number;
    };
    expect(item.protein).toBeCloseTo(3.2, 1);
    expect(item.carbs).toBeCloseTo(12.1, 1);
    expect(item.fat).toBeCloseTo(1.5, 1);
    expect(typeof item.calories).toBe("number");
  });

  it("sets Cache-Control to a long TTL for found products", async () => {
    globalThis.fetch = (async () =>
      offFoundResponse(BARCODE_FOUND)) as unknown as typeof globalThis.fetch;

    const res = await supertest(makeApp()).get(
      `/nutrition/barcode?code=${BARCODE_FOUND}`,
    );

    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toMatch(/max-age=\d+/);
  });
});

describe("GET /nutrition/barcode — barcode 404 from OFF → 404 product_not_found", () => {
  it("returns 404 product_not_found when OFF reports status=0 (product unknown)", async () => {
    globalThis.fetch = (async () =>
      offNotFoundResponse()) as unknown as typeof globalThis.fetch;

    const res = await supertest(makeApp()).get(
      `/nutrition/barcode?code=${BARCODE_NOT_FOUND}`,
    );

    expect(res.status).toBe(404);
    expect(res.body.error).toBe("product_not_found");
  });

  it("returns 404 product_not_found when OFF returns 200 but product field is absent", async () => {
    // Uses a distinct barcode so the cache from the status=0 test above doesn't apply.
    const barcode = "4006381333932"; // neighbouring barcode, guaranteed uncached
    globalThis.fetch = (async () =>
      new globalThis.Response(
        JSON.stringify({ status: 1 /* product key missing */ }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as unknown as typeof globalThis.fetch;

    const res = await supertest(makeApp()).get(
      `/nutrition/barcode?code=${barcode}`,
    );

    expect(res.status).toBe(404);
    expect(res.body.error).toBe("product_not_found");
  });

  it("returns 404 product_not_found when the product has no name (unmappable)", async () => {
    // mapOffProduct returns null when product_name is empty — route maps that to 404.
    const barcode = "4006381333933"; // another fresh barcode
    globalThis.fetch = (async () =>
      new globalThis.Response(
        JSON.stringify({
          status: 1,
          product: {
            code: barcode,
            product_name: "",
            nutriments: {},
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as unknown as typeof globalThis.fetch;

    const res = await supertest(makeApp()).get(
      `/nutrition/barcode?code=${barcode}`,
    );

    expect(res.status).toBe(404);
    expect(res.body.error).toBe("product_not_found");
  });
});

describe("GET /nutrition/barcode — upstream error / timeout → 502", () => {
  it("returns 502 nutrition_upstream_error when the upstream fetch throws (network drop)", async () => {
    globalThis.fetch = (async () => {
      throw new TypeError("Network request failed");
    }) as unknown as typeof globalThis.fetch;

    const res = await supertest(makeApp()).get(
      `/nutrition/barcode?code=${BARCODE_UPSTREAM_ERR}`,
    );

    expect(res.status).toBe(502);
    expect(res.body.error).toBe("nutrition_upstream_error");
  });

  it("returns 502 nutrition_upstream_error when OFF returns a non-ok status (e.g. 503)", async () => {
    const barcode = "5000112637923"; // fresh barcode — upstream-error group
    globalThis.fetch = (async () =>
      new globalThis.Response(null, {
        status: 503,
      })) as unknown as typeof globalThis.fetch;

    const res = await supertest(makeApp()).get(
      `/nutrition/barcode?code=${barcode}`,
    );

    expect(res.status).toBe(502);
    expect(res.body.error).toBe("nutrition_upstream_error");
  });

  it("returns 502 nutrition_upstream_error when OFF returns 500 (internal server error)", async () => {
    const barcode = "5000112637924"; // fresh barcode — upstream-error group
    globalThis.fetch = (async () =>
      new globalThis.Response(null, {
        status: 500,
      })) as unknown as typeof globalThis.fetch;

    const res = await supertest(makeApp()).get(
      `/nutrition/barcode?code=${barcode}`,
    );

    expect(res.status).toBe(502);
    expect(res.body.error).toBe("nutrition_upstream_error");
  });

  it("returns 502 when the fetch is aborted (simulated timeout via AbortError)", async () => {
    const barcode = "5000112637925"; // fresh barcode — upstream-error group
    globalThis.fetch = (async () => {
      throw new DOMException("The operation was aborted.", "AbortError");
    }) as unknown as typeof globalThis.fetch;

    const res = await supertest(makeApp()).get(
      `/nutrition/barcode?code=${barcode}`,
    );

    expect(res.status).toBe(502);
    expect(res.body.error).toBe("nutrition_upstream_error");
  });
});
