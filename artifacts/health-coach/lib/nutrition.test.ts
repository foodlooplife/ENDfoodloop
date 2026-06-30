/**
 * Unit tests for the `analyzePhoto` client function in lib/nutrition.ts.
 *
 * Locks in the guarantee that every server response (ok, unavailable, any
 * error, network failure) is mapped to a typed PhotoAnalyzeResult — never
 * silently dropped or ignored. Covers:
 *   - missing domain / missing auth token → "unavailable" (never throws)
 *   - empty images array → "error" (caller must provide at least one image)
 *   - server 503 → "unavailable"
 *   - non-ok server response (400, 401, 413, 500) → "error"
 *   - thrown fetch (network drop) → "error"
 *   - happy path (200 with foods array) → "ok" with parsed foods
 *   - 200 with missing / malformed foods field → "ok" with empty array
 *
 * Run with: pnpm --filter @workspace/health-coach run test
 */

import assert from "node:assert/strict";
import { describe, test, before, after } from "node:test";

import { analyzePhoto, type PhotoAnalyzeResult } from "./nutrition.js";

// ---------------------------------------------------------------------------
// Minimal base64-looking string above the 100-char floor the server enforces.
const IMG = `FakeBase64_${"QUJDREVG".repeat(20)}`;

// ---------------------------------------------------------------------------
// Helpers

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Builds a fetch stub that always returns a fixed Response. */
function fetchReturning(res: Response): typeof globalThis.fetch {
  return (async () => res) as unknown as typeof globalThis.fetch;
}

/** Builds a fetch stub that always throws (simulates a dropped connection). */
function fetchThrowing(err: unknown): typeof globalThis.fetch {
  return (async () => {
    throw err;
  }) as unknown as typeof globalThis.fetch;
}

// analyzePhoto reads process.env.EXPO_PUBLIC_DOMAIN at call-time (via apiBase()).
// We patch it per test so the module doesn't need to be re-imported.
const FAKE_DOMAIN = "test.foodloop.repl.co";
const AUTH_TOKEN = "test-bearer-token";

// ---------------------------------------------------------------------------
// Inject a custom fetch into the module via globalThis so we don't need
// dynamic imports or module re-mocking.  nutrition.ts calls the global `fetch`
// without any indirection, so patching globalThis.fetch is sufficient.

let originalFetch: typeof globalThis.fetch;
before(() => {
  originalFetch = globalThis.fetch;
});
after(() => {
  globalThis.fetch = originalFetch;
});

// ---------------------------------------------------------------------------

describe("analyzePhoto — no domain / no auth token → unavailable, never throws", () => {
  test("returns 'unavailable' when EXPO_PUBLIC_DOMAIN is not set", async () => {
    delete process.env["EXPO_PUBLIC_DOMAIN"];
    const result = await analyzePhoto([IMG], AUTH_TOKEN);
    assert.deepEqual(result satisfies PhotoAnalyzeResult, { status: "unavailable" });
  });

  test("returns 'unavailable' when authToken is empty", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    const result = await analyzePhoto([IMG], "");
    assert.deepEqual(result, { status: "unavailable" });
  });

  test("returns 'unavailable' when EXPO_PUBLIC_DOMAIN is not set and authToken is provided", async () => {
    delete process.env["EXPO_PUBLIC_DOMAIN"];
    const result = await analyzePhoto([IMG, IMG], AUTH_TOKEN);
    assert.deepEqual(result, { status: "unavailable" });
  });
});

describe("analyzePhoto — empty images array → 'error', never 'unavailable'", () => {
  test("returns 'error' when images is empty (domain + token present)", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    // No fetch call is made, so we don't need to stub it here.
    const result = await analyzePhoto([], AUTH_TOKEN);
    assert.deepEqual(result, { status: "error" });
  });
});

describe("analyzePhoto — server 503 → 'unavailable'", () => {
  test("maps a 503 response to 'unavailable'", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    globalThis.fetch = fetchReturning(new Response(null, { status: 503 }));
    const result = await analyzePhoto([IMG], AUTH_TOKEN);
    assert.deepEqual(result, { status: "unavailable" });
  });
});

describe("analyzePhoto — non-ok server responses → 'error', never silent", () => {
  for (const status of [400, 401, 413, 500, 502]) {
    test(`maps ${status} to 'error'`, async () => {
      process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
      globalThis.fetch = fetchReturning(new Response(null, { status }));
      const result = await analyzePhoto([IMG], AUTH_TOKEN);
      assert.deepEqual(
        result,
        { status: "error" },
        `HTTP ${status} should produce status:'error', not silent success`,
      );
    });
  }
});

describe("analyzePhoto — network failure → 'error', never throws", () => {
  test("a thrown fetch (TypeError: Network request failed) maps to 'error'", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    globalThis.fetch = fetchThrowing(new TypeError("Network request failed"));
    const result = await analyzePhoto([IMG], AUTH_TOKEN);
    assert.deepEqual(result, { status: "error" });
  });

  test("a rejected promise from fetch also maps to 'error'", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    globalThis.fetch = (() =>
      Promise.reject(new Error("ECONNRESET"))) as unknown as typeof globalThis.fetch;
    const result = await analyzePhoto([IMG], AUTH_TOKEN);
    assert.deepEqual(result, { status: "error" });
  });
});

describe("analyzePhoto — happy path → 'ok' with foods", () => {
  const sampleFoods = [
    {
      name: "Haferflocken",
      portion: "80g",
      calories: 300,
      protein: 10,
      carbs: 54,
      fat: 5,
      fiber: 7,
    },
    {
      name: "Banane",
      portion: "1 Stück",
      calories: 89,
      protein: 1,
      carbs: 23,
      fat: 0,
      fiber: 3,
    },
  ];

  test("returns 'ok' with the parsed foods array on a 200 response", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    globalThis.fetch = fetchReturning(jsonResponse({ foods: sampleFoods }));
    const result = await analyzePhoto([IMG], AUTH_TOKEN);
    assert.equal(result.status, "ok");
    if (result.status === "ok") {
      assert.equal(result.foods.length, 2);
      assert.equal(result.foods[0]!.name, "Haferflocken");
      assert.equal(result.foods[1]!.name, "Banane");
    }
  });

  test("sends multiple images in the request body", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    let capturedBody: unknown;
    globalThis.fetch = (async (
      _url: string | URL | Request,
      init?: RequestInit,
    ) => {
      capturedBody = JSON.parse(init?.body as string);
      return jsonResponse({ foods: sampleFoods });
    }) as unknown as typeof globalThis.fetch;

    await analyzePhoto([IMG, IMG, IMG], AUTH_TOKEN);
    const body = capturedBody as { images?: unknown[] };
    assert.equal(Array.isArray(body.images), true);
    assert.equal((body.images ?? []).length, 3);
  });

  test("includes the description in the request body when provided", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    let capturedBody: unknown;
    globalThis.fetch = (async (
      _url: string | URL | Request,
      init?: RequestInit,
    ) => {
      capturedBody = JSON.parse(init?.body as string);
      return jsonResponse({ foods: [] });
    }) as unknown as typeof globalThis.fetch;

    await analyzePhoto([IMG], AUTH_TOKEN, "Olivenöl in der Pfanne");
    const body = capturedBody as { description?: string };
    assert.equal(body.description, "Olivenöl in der Pfanne");
  });

  test("omits description from the body when it is empty or whitespace-only", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    let capturedBody: unknown;
    globalThis.fetch = (async (
      _url: string | URL | Request,
      init?: RequestInit,
    ) => {
      capturedBody = JSON.parse(init?.body as string);
      return jsonResponse({ foods: [] });
    }) as unknown as typeof globalThis.fetch;

    await analyzePhoto([IMG], AUTH_TOKEN, "   ");
    const body = capturedBody as Record<string, unknown>;
    assert.equal("description" in body, false);
  });

  test("sends the Bearer token in the Authorization header", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    let capturedHeaders: Record<string, string> = {};
    globalThis.fetch = (async (
      _url: string | URL | Request,
      init?: RequestInit,
    ) => {
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
      return jsonResponse({ foods: [] });
    }) as unknown as typeof globalThis.fetch;

    await analyzePhoto([IMG], "my-token-xyz");
    assert.equal(capturedHeaders["Authorization"], "Bearer my-token-xyz");
  });
});

describe("analyzePhoto — malformed / missing foods field → 'ok' with empty array", () => {
  test("returns 'ok' with empty foods when the server omits the foods field", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    globalThis.fetch = fetchReturning(jsonResponse({}));
    const result = await analyzePhoto([IMG], AUTH_TOKEN);
    assert.deepEqual(result, { status: "ok", foods: [] });
  });

  test("returns 'ok' with empty foods when foods is null", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    globalThis.fetch = fetchReturning(jsonResponse({ foods: null }));
    const result = await analyzePhoto([IMG], AUTH_TOKEN);
    assert.deepEqual(result, { status: "ok", foods: [] });
  });

  test("returns 'ok' with empty foods when the server returns an empty array", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    globalThis.fetch = fetchReturning(jsonResponse({ foods: [] }));
    const result = await analyzePhoto([IMG], AUTH_TOKEN);
    assert.deepEqual(result, { status: "ok", foods: [] });
  });
});

// ---------------------------------------------------------------------------
// lookupBarcode tests
//
// Locks in the guarantee that every outcome of a barcode scan maps to one of
// the three typed states: "found" | "not_found" | "error". A user must never
// see a blank screen or infinite spinner after a scan — every failure path
// must return { status: "error" } so the caller can show an explicit message.
// ---------------------------------------------------------------------------

import { lookupBarcode, type BarcodeLookup } from "./nutrition.js";

const VALID_BARCODE = "737628064502"; // 12-digit EAN/UPC
const SAMPLE_FOOD = {
  id: "off:737628064502",
  source: "openfoodfacts" as const,
  name: "Testprodukt",
  servingLabel: "100 g",
  protein: 3.2,
  carbs: 12.1,
  fat: 1.5,
  fiber: 0.8,
  calories: 74,
};

describe("lookupBarcode — invalid barcode format → 'error', no fetch", () => {
  test("returns 'error' for an empty string without making a network call", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return jsonResponse({});
    }) as unknown as typeof globalThis.fetch;
    const result = await lookupBarcode("");
    assert.deepEqual(result satisfies BarcodeLookup, { status: "error" });
    assert.equal(fetchCalled, false, "fetch must not be called for an empty barcode");
  });

  test("returns 'error' for a barcode that is too short (< 6 digits)", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return jsonResponse({});
    }) as unknown as typeof globalThis.fetch;
    const result = await lookupBarcode("12345");
    assert.deepEqual(result, { status: "error" });
    assert.equal(fetchCalled, false);
  });

  test("returns 'error' for a barcode that contains non-digit characters", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return jsonResponse({});
    }) as unknown as typeof globalThis.fetch;
    const result = await lookupBarcode("ABC1234567");
    assert.deepEqual(result, { status: "error" });
    assert.equal(fetchCalled, false);
  });

  test("returns 'error' when EXPO_PUBLIC_DOMAIN is not set (no base URL)", async () => {
    delete process.env["EXPO_PUBLIC_DOMAIN"];
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return jsonResponse({});
    }) as unknown as typeof globalThis.fetch;
    const result = await lookupBarcode(VALID_BARCODE);
    assert.deepEqual(result, { status: "error" });
    assert.equal(fetchCalled, false, "fetch must not be called without a domain");
  });
});

describe("lookupBarcode — 200 found → 'found' with food", () => {
  test("maps a 200 response with item to { status: 'found', food }", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    globalThis.fetch = fetchReturning(jsonResponse({ item: SAMPLE_FOOD }));
    const result = await lookupBarcode(VALID_BARCODE);
    assert.equal(result.status, "found");
    if (result.status === "found") {
      assert.equal(result.food.id, SAMPLE_FOOD.id);
      assert.equal(result.food.name, SAMPLE_FOOD.name);
      assert.equal(result.food.calories, SAMPLE_FOOD.calories);
    }
  });

  test("sends the barcode as a query param in the request URL", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    let capturedUrl = "";
    globalThis.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return jsonResponse({ item: SAMPLE_FOOD });
    }) as unknown as typeof globalThis.fetch;
    await lookupBarcode(VALID_BARCODE);
    assert.ok(
      capturedUrl.includes(`code=${VALID_BARCODE}`),
      `URL should contain code=${VALID_BARCODE}, got: ${capturedUrl}`,
    );
  });

  test("trims whitespace from the barcode before sending", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    let capturedUrl = "";
    globalThis.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return jsonResponse({ item: SAMPLE_FOOD });
    }) as unknown as typeof globalThis.fetch;
    await lookupBarcode(`  ${VALID_BARCODE}  `);
    assert.ok(capturedUrl.includes(`code=${VALID_BARCODE}`));
  });
});

describe("lookupBarcode — 404 from server → 'not_found', never 'error'", () => {
  test("maps a 404 response to { status: 'not_found' }", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    globalThis.fetch = fetchReturning(new Response(null, { status: 404 }));
    const result = await lookupBarcode(VALID_BARCODE);
    assert.deepEqual(result, { status: "not_found" });
  });

  test("also returns 'not_found' when the server returns 200 but item is absent", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    globalThis.fetch = fetchReturning(jsonResponse({}));
    const result = await lookupBarcode(VALID_BARCODE);
    assert.deepEqual(result, { status: "not_found" });
  });

  test("also returns 'not_found' when item is explicitly null", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    globalThis.fetch = fetchReturning(jsonResponse({ item: null }));
    const result = await lookupBarcode(VALID_BARCODE);
    assert.deepEqual(result, { status: "not_found" });
  });
});

describe("lookupBarcode — non-ok HTTP response → 'error', never blank", () => {
  for (const status of [400, 500, 502, 503]) {
    test(`maps HTTP ${status} to { status: 'error' }`, async () => {
      process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
      globalThis.fetch = fetchReturning(
        new Response(JSON.stringify({ error: "server_error" }), { status }),
      );
      const result = await lookupBarcode(VALID_BARCODE);
      assert.deepEqual(
        result,
        { status: "error" },
        `HTTP ${status} must produce status:'error', not a blank/undefined result`,
      );
    });
  }
});

describe("lookupBarcode — thrown fetch (network failure) → 'error', never throws", () => {
  test("a dropped connection (TypeError) maps to 'error' and does not propagate", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    globalThis.fetch = fetchThrowing(new TypeError("Network request failed"));
    const result = await lookupBarcode(VALID_BARCODE);
    assert.deepEqual(result, { status: "error" });
  });

  test("a rejected promise from fetch also maps to 'error'", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    globalThis.fetch = (() =>
      Promise.reject(new Error("ECONNRESET"))) as unknown as typeof globalThis.fetch;
    const result = await lookupBarcode(VALID_BARCODE);
    assert.deepEqual(result, { status: "error" });
  });

  test("an AbortError (timeout) maps to 'error'", async () => {
    process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
    const abortErr = new DOMException("The operation was aborted.", "AbortError");
    globalThis.fetch = fetchThrowing(abortErr);
    const result = await lookupBarcode(VALID_BARCODE);
    assert.deepEqual(result, { status: "error" });
  });
});
