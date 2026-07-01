/**
 * Regression tests for the scanned-barcode → food-log → score/rewards path.
 *
 * The unified camera's barcode flow turns a scanned product into a FoodLog via
 * the SAME context logger the Biological Score and rewards depend on:
 *
 *   lookupBarcode(code)            (nutrition.ts — server proxy)
 *     → scaleExternalFood(food, n) (portion multiplier)
 *     → externalToFoodLog(food, "barcode")  (addFoodLog payload)
 *     → addFoodLog                  (FoodLog dated today)
 *     → applyActionsToDay + computeScore     (Biological Score reacts)
 *     → computeEarnEntries          (rewards react)
 *
 * These tests exercise the REAL pure logic of every step (no re-implementation)
 * and lock in the guarantees:
 *   1. A confirmed scan produces a FoodLog with source "barcode" and the
 *      correct portion-scaled macros.
 *   2. That FoodLog visibly moves the Biological Score (Fuel pillar) AND earns
 *      a "meal" reward for the day.
 *   3. The not-found and error scan outcomes stay non-silent: nothing is ever
 *      turned into a FoodLog (no silent drop, no phantom log).
 *
 * Run with: pnpm --filter @workspace/health-coach run test
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import {
  externalToFoodLog,
  photoToFoodLog,
  scaleExternalFood,
} from "./barcodeLog.js";
import { applyActionsToDay } from "./feedbackLoop.js";
import {
  lookupBarcode,
  type ExternalFood,
  type PhotoFood,
} from "./nutrition.js";
import { computeEarnEntries, type RewardContext } from "./rewardsEngine.js";
import { computeScore } from "./scoreEngine.js";
import type { DayMetrics, FoodLog } from "./types.js";

// ---------------------------------------------------------------------------
// Fixtures

const TODAY = "2026-06-28";
const FAKE_DOMAIN = "test.foodloop.repl.co";

// A real branded product as Open Food Facts would resolve it (per 100 g).
const PRODUCT: ExternalFood = {
  id: "off:737628064502",
  source: "openfoodfacts",
  name: "Skyr Natur",
  brand: "FoodLoop Dairy",
  barcode: "737628064502",
  servingLabel: "100 g",
  protein: 11,
  carbs: 4,
  fat: 0.2,
  fiber: 0,
  calories: 63,
};

// A meal as the photo-AI endpoint would identify it (macros for the portion).
const PHOTO_MEAL: PhotoFood = {
  name: "Hähnchenbrust mit Reis",
  portion: "1 Teller",
  protein: 45,
  carbs: 60,
  fat: 8,
  fiber: 4,
  calories: 520,
  confidence: "high",
};

function baseDay(overrides: Partial<DayMetrics> = {}): DayMetrics {
  return {
    date: TODAY,
    // Recover
    hrv: 60,
    restingHR: 55,
    sleepDuration: 420,
    sleepEfficiency: 88,
    sleepConsistency: 70,
    subjectiveRecovery: 3,
    // Move
    steps: 5000,
    activeMinutes: 30,
    trainingLoad: 40,
    mobilityMinutes: 0,
    soreness: 2,
    goalAdherence: 60,
    // Fuel — protein deliberately well below target so a logged scan can lift it
    protein: 40,
    proteinTarget: 130,
    fiber: 12,
    hydration: 2,
    calories: 1400,
    calorieTarget: 2200,
    mealTimingScore: 70,
    supplementAdherence: 0.5,
    // Mind
    stress: 2,
    mood: 3,
    focus: 3,
    breathworkDone: false,
    ...overrides,
  };
}

/** A full FoodLog (id/date/at filled) built exactly as addFoodLog would. */
function asFoodLog(payload: Omit<FoodLog, "id" | "at" | "date">): FoodLog {
  return { ...payload, id: "fl_test", date: TODAY, at: 0 };
}

function rewardCtx(foodLogs: FoodLog[]): RewardContext {
  return {
    todayDate: TODAY,
    history: [{ date: TODAY, sleepDuration: 420, subjectiveRecovery: 3 }],
    scoreSeries: [],
    checkin: null,
    loggedMeals: [],
    foodLogs,
    workoutSessions: [],
    runSessions: [],
    protocolCompletions: [],
    bookings: [],
    joinedChallenges: [],
    challenges: [],
    challengeCheckins: [],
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

describe("scaleExternalFood — portion multiplier scales & rounds every macro", () => {
  test("portion 1 returns the reference-serving macros unchanged", () => {
    const scaled = scaleExternalFood(PRODUCT, 1);
    assert.equal(scaled.protein, 11);
    assert.equal(scaled.carbs, 4);
    assert.equal(scaled.calories, 63);
  });

  test("portion 2 doubles macros (rounded to whole units)", () => {
    const scaled = scaleExternalFood(PRODUCT, 2);
    assert.equal(scaled.protein, 22);
    assert.equal(scaled.carbs, 8);
    assert.equal(scaled.fat, 0); // 0.2 * 2 = 0.4 → 0
    assert.equal(scaled.calories, 126);
  });

  test("a fractional portion rounds each macro to whole units", () => {
    const scaled = scaleExternalFood(PRODUCT, 1.5);
    assert.equal(scaled.protein, 17); // 11 * 1.5 = 16.5 → 17
    assert.equal(scaled.carbs, 6); // 4 * 1.5 = 6
    assert.equal(scaled.calories, 95); // 63 * 1.5 = 94.5 → 95
  });

  test("scaling preserves identity fields (id, source, barcode, brand)", () => {
    const scaled = scaleExternalFood(PRODUCT, 3);
    assert.equal(scaled.id, PRODUCT.id);
    assert.equal(scaled.source, PRODUCT.source);
    assert.equal(scaled.barcode, PRODUCT.barcode);
    assert.equal(scaled.brand, PRODUCT.brand);
  });
});

describe("externalToFoodLog — maps a scanned product to a barcode FoodLog", () => {
  test("produces source 'barcode' with the portion-scaled macros", () => {
    const payload = externalToFoodLog(scaleExternalFood(PRODUCT, 2), "barcode");
    assert.equal(payload.source, "barcode");
    assert.equal(payload.protein, 22);
    assert.equal(payload.carbs, 8);
    assert.equal(payload.calories, 126);
    assert.equal(payload.servings, 1);
    assert.equal(payload.mealType, "Snack");
  });

  test("keeps the brand in the logged name when present", () => {
    const payload = externalToFoodLog(PRODUCT, "barcode");
    assert.equal(payload.name, "Skyr Natur (FoodLoop Dairy)");
  });

  test("falls back to the plain name when the product has no brand", () => {
    const noBrand: ExternalFood = { ...PRODUCT, brand: undefined };
    const payload = externalToFoodLog(noBrand, "barcode");
    assert.equal(payload.name, "Skyr Natur");
  });

  test("persists absolute grams alongside the computed macros (never the multiplier)", () => {
    // 150 g of a per-100g product → macros scaled by 1.5×, grams stored as 150.
    const payload = externalToFoodLog(scaleExternalFood(PRODUCT, 150 / 100), "barcode", 150);
    assert.equal(payload.grams, 150);
    assert.equal(payload.protein, Math.round(PRODUCT.protein * 1.5));
    assert.equal(payload.calories, Math.round(PRODUCT.calories * 1.5));
    // The raw per-100g multiplier (1.5) is never persisted anywhere.
    assert.equal(payload.servings, 1);
  });

  test("rounds the stored grams to a whole number", () => {
    const payload = externalToFoodLog(PRODUCT, "barcode", 149.6);
    assert.equal(payload.grams, 150);
  });

  test("omits grams entirely when none is supplied (search path)", () => {
    const payload = externalToFoodLog(PRODUCT, "search");
    assert.equal(payload.grams, undefined);
  });
});

describe("scanned barcode reaches the score & rewards (happy path)", () => {
  test("lookup → scale → FoodLog carries source 'barcode' and scaled macros", async () => {
    globalThis.fetch = fetchReturning(jsonResponse({ item: PRODUCT }));
    const res = await lookupBarcode(PRODUCT.barcode!);
    assert.equal(res.status, "found");
    if (res.status !== "found") return;

    const payload = externalToFoodLog(scaleExternalFood(res.food, 2), "barcode");
    assert.equal(payload.source, "barcode");
    assert.equal(payload.protein, 22);
    assert.equal(payload.calories, 126);
  });

  test("the logged scan visibly raises the Biological Score (Fuel pillar)", () => {
    const day = baseDay();
    const hist = [baseDay({ date: "2026-06-27" }), day];
    const before = computeScore(day, hist);

    const log = asFoodLog(
      externalToFoodLog(scaleExternalFood(PRODUCT, 3), "barcode"),
    );
    const afterDay = applyActionsToDay(day, { foodLogs: [log] });
    const afterScore = computeScore(afterDay, hist);

    // The macros must actually flow into the day's Fuel inputs…
    assert.equal(afterDay.protein, day.protein + log.protein);
    assert.equal(afterDay.calories, day.calories + log.calories);
    assert.equal(afterDay.fiber, day.fiber + log.fiber);
    // …and visibly move the score (Fuel pillar up, overall up).
    assert.ok(
      afterScore.pillars.fuel.score > before.pillars.fuel.score,
      `Fuel pillar should rise after a logged scan (was ${before.pillars.fuel.score}, now ${afterScore.pillars.fuel.score})`,
    );
    assert.ok(
      afterScore.total > before.total,
      `Total score should rise after a logged scan (was ${before.total}, now ${afterScore.total})`,
    );
  });

  test("a barcode FoodLog earns a 'meal' reward for the day", () => {
    const log = asFoodLog(
      externalToFoodLog(scaleExternalFood(PRODUCT, 1), "barcode"),
    );
    const withLog = computeEarnEntries(rewardCtx([log]));
    const without = computeEarnEntries(rewardCtx([]));

    const mealEntries = withLog.filter((e) => e.ruleId === "meal");
    assert.equal(
      mealEntries.length,
      1,
      "a logged scan should produce exactly one 'meal' earn entry",
    );
    assert.equal(mealEntries[0]!.date, TODAY);
    assert.ok(
      mealEntries[0]!.points > 0,
      "the meal reward must carry positive points",
    );
    assert.ok(
      withLog.length > without.length,
      "logging a scan must add a reward entry that isn't there otherwise",
    );
  });
});

describe("photoToFoodLog — maps a photo-AI meal to a photo FoodLog", () => {
  test("produces source 'photo' with the meal's macros unchanged", () => {
    const payload = photoToFoodLog(PHOTO_MEAL);
    assert.equal(payload.source, "photo");
    assert.equal(payload.protein, 45);
    assert.equal(payload.carbs, 60);
    assert.equal(payload.fat, 8);
    assert.equal(payload.fiber, 4);
    assert.equal(payload.calories, 520);
    assert.equal(payload.servings, 1);
    assert.equal(payload.mealType, "Snack");
    assert.equal(payload.name, "Hähnchenbrust mit Reis");
  });
});

describe("photographed meal reaches the score & rewards (happy path)", () => {
  test("the logged photo meal visibly raises the Biological Score (Fuel pillar)", () => {
    const day = baseDay();
    const hist = [baseDay({ date: "2026-06-27" }), day];
    const before = computeScore(day, hist);

    const log = asFoodLog(photoToFoodLog(PHOTO_MEAL));
    const afterDay = applyActionsToDay(day, { foodLogs: [log] });
    const afterScore = computeScore(afterDay, hist);

    // The macros must actually flow into the day's Fuel inputs…
    assert.equal(afterDay.protein, day.protein + log.protein);
    assert.equal(afterDay.calories, day.calories + log.calories);
    assert.equal(afterDay.fiber, day.fiber + log.fiber);
    // …and visibly move the score (Fuel pillar up, overall up).
    assert.ok(
      afterScore.pillars.fuel.score > before.pillars.fuel.score,
      `Fuel pillar should rise after a logged photo meal (was ${before.pillars.fuel.score}, now ${afterScore.pillars.fuel.score})`,
    );
    assert.ok(
      afterScore.total > before.total,
      `Total score should rise after a logged photo meal (was ${before.total}, now ${afterScore.total})`,
    );
  });

  test("a photo FoodLog earns a 'meal' reward for the day", () => {
    const log = asFoodLog(photoToFoodLog(PHOTO_MEAL));
    const withLog = computeEarnEntries(rewardCtx([log]));
    const without = computeEarnEntries(rewardCtx([]));

    const mealEntries = withLog.filter((e) => e.ruleId === "meal");
    assert.equal(
      mealEntries.length,
      1,
      "a logged photo meal should produce exactly one 'meal' earn entry",
    );
    assert.equal(mealEntries[0]!.date, TODAY);
    assert.ok(
      mealEntries[0]!.points > 0,
      "the meal reward must carry positive points",
    );
    assert.ok(
      withLog.length > without.length,
      "logging a photo meal must add a reward entry that isn't there otherwise",
    );
  });
});

describe("not-found / error scans stay non-silent — no FoodLog is written", () => {
  // The component sets `barcodeFood` ONLY on a "found" lookup; the confirm
  // button early-returns otherwise. We assert the same rule on the real lookup:
  // any non-"found" outcome carries no food, so nothing can become a FoodLog.

  test("a 404 (product unknown) → 'not_found', no food to log", async () => {
    globalThis.fetch = fetchReturning(new Response(null, { status: 404 }));
    const res = await lookupBarcode(PRODUCT.barcode!);
    assert.equal(res.status, "not_found");
    assert.equal("food" in res, false);
  });

  test("a server error → 'error', no food to log", async () => {
    globalThis.fetch = fetchReturning(new Response(null, { status: 500 }));
    const res = await lookupBarcode(PRODUCT.barcode!);
    assert.equal(res.status, "error");
    assert.equal("food" in res, false);
  });

  test("a dropped connection → 'error', no food to log (never throws)", async () => {
    globalThis.fetch = fetchThrowing(new TypeError("Network request failed"));
    const res = await lookupBarcode(PRODUCT.barcode!);
    assert.equal(res.status, "error");
    assert.equal("food" in res, false);
  });

  test("a not-found scan leaves the score and rewards untouched", () => {
    // No FoodLog is produced, so the day and rewards are identical to baseline.
    const day = baseDay();
    const hist = [baseDay({ date: "2026-06-27" }), day];
    const baseline = computeScore(day, hist);
    const unchanged = computeScore(applyActionsToDay(day, { foodLogs: [] }), hist);
    assert.equal(unchanged.total, baseline.total);

    const rewards = computeEarnEntries(rewardCtx([]));
    assert.equal(
      rewards.filter((e) => e.ruleId === "meal").length,
      0,
      "no meal reward may appear when nothing was logged",
    );
  });
});
