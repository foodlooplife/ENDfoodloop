/**
 * End-to-end regression test for the MANUAL barcode-entry path
 * (PhotoFoodLogger.tsx — "Barcode eingeben" / unreadable-code fallback).
 *
 * The user types the digits printed under a barcode, submits, and the SAME
 * `doBarcodeLookup` the live scanner uses hits the Open Food Facts proxy. If the
 * lookup is slow or fails mid-flow the product must NEVER be silently dropped:
 * every outcome lands on an explicit screen state, the failure copy invites a
 * retry, and a found product flows all the way into the Fuel score.
 *
 * This test drives the REAL pure logic of every step (no re-implementation):
 *
 *   sanitizeBarcodeInput(raw) + isValidBarcode(code)   (type digits → submit gate)
 *     → lookupBarcode(code)                            (nutrition.ts — server proxy)
 *     → nextBarcodeStatus(res)                         (review | notfound | error)
 *     → scaleExternalFood(food, portion)               (review card portion)
 *     → externalToFoodLog(food, "barcode")             (addFoodLog payload)
 *     → addFoodLog  (simulated FoodLoopContext)        (FoodLog dated today)
 *     → applyActionsToDay + computeScore               (Biological Score reacts)
 *
 * Run with: pnpm --filter @workspace/health-coach run test
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import {
  BARCODE_ENTRY_COPY,
  isValidBarcode,
  nextBarcodeStatus,
  sanitizeBarcodeInput,
} from "./barcodeEntry.js";
import { externalToFoodLog, scaleExternalFood } from "./barcodeLog.js";
import { applyActionsToDay } from "./feedbackLoop.js";
import { lookupBarcode, type ExternalFood } from "./nutrition.js";
import { computeScore } from "./scoreEngine.js";
import type { DayMetrics, FoodLog } from "./types.js";

// ---------------------------------------------------------------------------
// Fixtures

const TODAY = "2026-06-28";
const FAKE_DOMAIN = "test.foodloop.repl.co";

const PRODUCT: ExternalFood = {
  id: "off:4008400404127",
  source: "openfoodfacts",
  name: "Skyr Natur",
  brand: "FoodLoop Dairy",
  barcode: "4008400404127",
  servingLabel: "100 g",
  protein: 11,
  carbs: 4,
  fat: 0.2,
  fiber: 0,
  calories: 63,
};

function baseDay(overrides: Partial<DayMetrics> = {}): DayMetrics {
  return {
    date: TODAY,
    hrv: 60,
    restingHR: 55,
    sleepDuration: 420,
    sleepEfficiency: 88,
    sleepConsistency: 70,
    subjectiveRecovery: 3,
    steps: 5000,
    activeMinutes: 30,
    trainingLoad: 40,
    mobilityMinutes: 0,
    soreness: 2,
    goalAdherence: 60,
    protein: 40,
    proteinTarget: 130,
    fiber: 12,
    hydration: 2,
    calories: 1400,
    calorieTarget: 2200,
    mealTimingScore: 70,
    supplementAdherence: 0.5,
    stress: 2,
    mood: 3,
    focus: 3,
    breathworkDone: false,
    ...overrides,
  };
}

/**
 * A minimal stand-in for FoodLoopContext.addFoodLog: it assigns id/date/at
 * exactly as the real context does and appends to an in-memory list, so we can
 * assert "the entry actually reached the context" without a React render.
 */
function makeContext() {
  const foodLogs: FoodLog[] = [];
  let n = 0;
  return {
    foodLogs,
    addFoodLog(f: Omit<FoodLog, "id" | "at" | "date">) {
      foodLogs.push({ ...f, id: `fl_${n++}`, date: TODAY, at: Date.now() });
    },
  };
}

// ---------------------------------------------------------------------------
// fetch stubbing for lookupBarcode (mirrors nutrition.test.ts)

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
function fetchReturning(res: Response): typeof globalThis.fetch {
  return (async () => res) as unknown as typeof globalThis.fetch;
}
/** A deliberately slow fetch — resolves only after `delayMs`. */
function fetchSlow(res: Response, delayMs: number): typeof globalThis.fetch {
  return (async () => {
    await new Promise((r) => setTimeout(r, delayMs));
    return res;
  }) as unknown as typeof globalThis.fetch;
}
function fetchThrowing(err: unknown): typeof globalThis.fetch {
  return (async () => {
    throw err;
  }) as unknown as typeof globalThis.fetch;
}

let originalFetch: typeof globalThis.fetch;
before(() => {
  originalFetch = globalThis.fetch;
  process.env["EXPO_PUBLIC_DOMAIN"] = FAKE_DOMAIN;
});
after(() => {
  globalThis.fetch = originalFetch;
});

// ---------------------------------------------------------------------------
// 1. Type digits → submit gate

describe("manual entry — typed digits are sanitized and gated before lookup", () => {
  test("sanitizeBarcodeInput strips spaces, letters and punctuation", () => {
    assert.equal(sanitizeBarcodeInput("4 008400 404127"), "4008400404127");
    assert.equal(sanitizeBarcodeInput("ean:4008400404127"), "4008400404127");
    assert.equal(sanitizeBarcodeInput("abc"), "");
  });

  test("isValidBarcode accepts 6–14 digit codes (EAN-8 … GTIN-14)", () => {
    assert.equal(isValidBarcode("123456"), true); // 6 digits (floor)
    assert.equal(isValidBarcode("4008400404127"), true); // 13-digit EAN
    assert.equal(isValidBarcode("12345678901234"), true); // 14 digits (ceiling)
    assert.equal(isValidBarcode("  4008400404127  "), true); // trims first
  });

  test("isValidBarcode rejects empty / too-short / too-long / non-numeric", () => {
    assert.equal(isValidBarcode(""), false);
    assert.equal(isValidBarcode("12345"), false); // 5 digits
    assert.equal(isValidBarcode("123456789012345"), false); // 15 digits
    assert.equal(isValidBarcode("ABC1234567"), false);
  });

  test("an invalid entry never reaches the network (gate before lookup)", async () => {
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return jsonResponse({ item: PRODUCT });
    }) as unknown as typeof globalThis.fetch;

    const typed = sanitizeBarcodeInput("12x3"); // → "123", too short
    // The component early-returns before doBarcodeLookup when invalid.
    if (isValidBarcode(typed)) await lookupBarcode(typed);
    assert.equal(fetchCalled, false, "no lookup may fire for an invalid code");
  });
});

// ---------------------------------------------------------------------------
// 2. Happy path: submit → lookup → review → log → context receives entry

describe("manual entry — a valid scan reaches the Fuel score", () => {
  test("type → submit → lookup → review → log → FoodLoopContext gets a scoring entry", async () => {
    globalThis.fetch = fetchReturning(jsonResponse({ item: PRODUCT }));

    // type digits → submit gate
    const code = sanitizeBarcodeInput("4008400404127");
    assert.equal(isValidBarcode(code), true);

    // lookup → screen state
    const res = await lookupBarcode(code);
    assert.equal(nextBarcodeStatus(res), "review");
    assert.equal(res.status, "found");
    if (res.status !== "found") return;

    // review card: portion 2 → confirm log into the context
    const ctx = makeContext();
    ctx.addFoodLog(externalToFoodLog(scaleExternalFood(res.food, 2), "barcode"));

    // the entry actually landed in the context, dated today, source "barcode"
    assert.equal(ctx.foodLogs.length, 1);
    const log = ctx.foodLogs[0]!;
    assert.equal(log.source, "barcode");
    assert.equal(log.date, TODAY);
    assert.equal(log.protein, 22);
    assert.equal(log.calories, 126);

    // …and it visibly moves the Biological Score (Fuel pillar + total).
    const day = baseDay();
    const hist = [baseDay({ date: "2026-06-27" }), day];
    const before = computeScore(day, hist);
    const afterDay = applyActionsToDay(day, { foodLogs: ctx.foodLogs });
    const afterScore = computeScore(afterDay, hist);

    assert.equal(afterDay.protein, day.protein + log.protein);
    assert.equal(afterDay.calories, day.calories + log.calories);
    assert.ok(
      afterScore.pillars.fuel.score > before.pillars.fuel.score,
      `Fuel pillar should rise (was ${before.pillars.fuel.score}, now ${afterScore.pillars.fuel.score})`,
    );
    assert.ok(afterScore.total > before.total, "total score should rise");
  });
});

// ---------------------------------------------------------------------------
// 3. Slow network: the product is never dropped in the spinner

describe("manual entry — a SLOW lookup still reaches the score, never dropped", () => {
  test("a lookup that resolves only after a delay still maps to 'review' and logs", async () => {
    globalThis.fetch = fetchSlow(jsonResponse({ item: PRODUCT }), 60);

    const code = sanitizeBarcodeInput("4008400404127");
    const started = Date.now();
    const res = await lookupBarcode(code); // awaits the slow response
    const elapsed = Date.now() - started;

    assert.ok(elapsed >= 50, `lookup should have waited for the slow network (${elapsed}ms)`);
    assert.equal(nextBarcodeStatus(res), "review");
    assert.equal(res.status, "found");
    if (res.status !== "found") return;

    const ctx = makeContext();
    ctx.addFoodLog(externalToFoodLog(scaleExternalFood(res.food, 1), "barcode"));
    assert.equal(ctx.foodLogs.length, 1, "the slow product must still reach the context");
    assert.equal(ctx.foodLogs[0]!.source, "barcode");
  });
});

// ---------------------------------------------------------------------------
// 4. Not-found stays non-silent: correct copy, retry, nothing logged

describe("manual entry — not-found is explicit and retryable", () => {
  test("a 404 maps to 'notfound' with the correct German copy and logs nothing", async () => {
    globalThis.fetch = fetchReturning(new Response(null, { status: 404 }));
    const res = await lookupBarcode(PRODUCT.barcode!);

    assert.equal(nextBarcodeStatus(res), "notfound");
    assert.equal(
      BARCODE_ENTRY_COPY.notfound,
      "Produkt nicht in der Datenbank gefunden. Prüfe die Ziffern oder versuche einen anderen Barcode.",
    );

    const ctx = makeContext();
    // The component only logs on a "found" result; nothing to log here.
    assert.equal(res.status, "not_found");
    assert.equal("food" in res, false);
    assert.equal(ctx.foodLogs.length, 0, "a not-found scan must never write a FoodLog");
  });

  test("retry after not-found re-arms for a fresh, valid code", async () => {
    // First a 404…
    globalThis.fetch = fetchReturning(new Response(null, { status: 404 }));
    const first = await lookupBarcode(PRODUCT.barcode!);
    assert.equal(nextBarcodeStatus(first), "notfound");

    // …then the user re-enters a code (retry) and it now resolves.
    const retried = sanitizeBarcodeInput("4008400404127");
    assert.equal(isValidBarcode(retried), true);
    globalThis.fetch = fetchReturning(jsonResponse({ item: PRODUCT }));
    const second = await lookupBarcode(retried);
    assert.equal(nextBarcodeStatus(second), "review");
  });
});

// ---------------------------------------------------------------------------
// 5. Error (incl. slow timeout) stays non-silent: correct copy, retry, nothing logged

describe("manual entry — lookup errors are explicit and retryable", () => {
  test("a server 500 maps to 'error' with the correct German copy and logs nothing", async () => {
    globalThis.fetch = fetchReturning(new Response(null, { status: 500 }));
    const res = await lookupBarcode(PRODUCT.barcode!);

    assert.equal(nextBarcodeStatus(res), "error");
    assert.equal(
      BARCODE_ENTRY_COPY.error,
      "Suche fehlgeschlagen. Bitte Verbindung prüfen und nochmal versuchen.",
    );

    const ctx = makeContext();
    assert.equal(res.status, "error");
    assert.equal("food" in res, false);
    assert.equal(ctx.foodLogs.length, 0, "an errored scan must never write a FoodLog");
  });

  test("a dropped connection (network) maps to 'error', never throws", async () => {
    globalThis.fetch = fetchThrowing(new TypeError("Network request failed"));
    const res = await lookupBarcode(PRODUCT.barcode!);
    assert.equal(nextBarcodeStatus(res), "error");
  });

  test("a slow lookup that times out (AbortError) maps to 'error'", async () => {
    const abort = new DOMException("The operation was aborted.", "AbortError");
    globalThis.fetch = fetchThrowing(abort);
    const res = await lookupBarcode(PRODUCT.barcode!);
    assert.equal(nextBarcodeStatus(res), "error");
  });

  test("retry after an error eventually succeeds and reaches 'review'", async () => {
    globalThis.fetch = fetchThrowing(new TypeError("Network request failed"));
    const first = await lookupBarcode(PRODUCT.barcode!);
    assert.equal(nextBarcodeStatus(first), "error");

    globalThis.fetch = fetchReturning(jsonResponse({ item: PRODUCT }));
    const second = await lookupBarcode(PRODUCT.barcode!);
    assert.equal(nextBarcodeStatus(second), "review");
    assert.equal(second.status, "found");
  });
});
