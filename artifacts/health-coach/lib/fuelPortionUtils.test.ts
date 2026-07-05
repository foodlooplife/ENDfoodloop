/**
 * Regression tests for the Fuel portion scaling (MicroFoodSheet /
 * ManualMealSection in FuelDetailScreen).
 *
 * Contract (upper half — see lib/feedbackLoop.test.ts for the lower half):
 * the score pipeline consumes FoodLog macros as FINAL values and never
 * multiplies by `servings`. Therefore the UI must scale macros by the
 * portion multiplier BEFORE logging, and `servings` is metadata only.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clampPortionMult,
  formatPortionMult,
  MAX_PORTION_MULT,
  MIN_PORTION_MULT,
  parsePortionGrams,
  resolvePortionInput,
  scaleMealPortion,
  scalePortionMacros,
  stepPortionMult,
} from "./fuelPortionUtils";

const BASE = { protein: 21, carbs: 13, fat: 7, fiber: 3.5, calories: 305 };

describe("scalePortionMacros", () => {
  it("1x returns the base macros unchanged", () => {
    const r = scalePortionMacros(BASE, 1);
    assert.deepEqual(r, { servings: 1, protein: 21, carbs: 13, fat: 7, fiber: 3.5, calories: 305 });
  });

  it("0.5x halves every macro with correct rounding", () => {
    const r = scalePortionMacros(BASE, 0.5);
    assert.equal(r.servings, 0.5);
    assert.equal(r.protein, Math.round(21 * 0.5)); // 11 (10.5 rounds up)
    assert.equal(r.carbs, Math.round(13 * 0.5)); // 7 (6.5 rounds up)
    assert.equal(r.fat, Math.round(7 * 0.5)); // 4 (3.5 rounds up)
    assert.equal(r.fiber, 1.8); // 1.75 → one decimal, rounds to 1.8
    assert.equal(r.calories, Math.round(305 * 0.5)); // 153
  });

  it("2x doubles every macro", () => {
    const r = scalePortionMacros(BASE, 2);
    assert.deepEqual(r, { servings: 2, protein: 42, carbs: 26, fat: 14, fiber: 7, calories: 610 });
  });

  it("1.5x scales with grams rounded whole and fiber to one decimal", () => {
    const r = scalePortionMacros({ protein: 10, carbs: 9, fat: 3, fiber: 2.7, calories: 111 }, 1.5);
    assert.deepEqual(r, { servings: 1.5, protein: 15, carbs: 14, fat: 5, fiber: 4.1, calories: 167 });
  });

  it("servings echoes the multiplier as metadata, never re-applied to macros", () => {
    // If the score path multiplied macros × servings again, a 2x log would
    // count 4x. The contract: macros are already final, servings is metadata.
    const r = scalePortionMacros(BASE, 2);
    assert.equal(r.servings, 2);
    assert.equal(r.calories, 610); // final value, NOT 305 (base to be multiplied later)
  });

  it("clamps out-of-range multipliers into 0.5x–2x", () => {
    assert.equal(scalePortionMacros(BASE, 0).servings, MIN_PORTION_MULT);
    assert.equal(scalePortionMacros(BASE, 5).servings, MAX_PORTION_MULT);
    assert.equal(scalePortionMacros(BASE, 5).calories, 610);
  });

  it("fiber never gains float noise (single decimal)", () => {
    for (const mult of [0.5, 1, 1.5, 2]) {
      const r = scalePortionMacros({ ...BASE, fiber: 0.3 }, mult);
      assert.equal(r.fiber, Math.round(0.3 * clampPortionMult(mult) * 10) / 10);
      assert.equal(Math.round(r.fiber * 10) / 10, r.fiber);
    }
  });
});

describe("scaleMealPortion (manual meal library subset)", () => {
  it("scales protein/fiber/calories with the same rounding rules", () => {
    const meal = { protein: 42, fiber: 11, calories: 560 };
    assert.deepEqual(scaleMealPortion(meal, 0.5), { protein: 21, fiber: 5.5, calories: 280 });
    assert.deepEqual(scaleMealPortion(meal, 1), meal);
    assert.deepEqual(scaleMealPortion(meal, 2), { protein: 84, fiber: 22, calories: 1120 });
  });

  it("clamps the multiplier", () => {
    assert.deepEqual(scaleMealPortion({ protein: 10, fiber: 2, calories: 100 }, 99), {
      protein: 20,
      fiber: 4,
      calories: 200,
    });
  });
});

describe("stepPortionMult", () => {
  it("steps in 0.5 increments within 0.5x–2x", () => {
    assert.equal(stepPortionMult(1, 0.5), 1.5);
    assert.equal(stepPortionMult(1.5, 0.5), 2);
    assert.equal(stepPortionMult(2, 0.5), 2); // clamped at max
    assert.equal(stepPortionMult(1, -0.5), 0.5);
    assert.equal(stepPortionMult(0.5, -0.5), 0.5); // clamped at min
  });
});

describe("parsePortionGrams", () => {
  it("parses gram-unit portions", () => {
    assert.equal(parsePortionGrams("150 g"), 150);
    assert.equal(parsePortionGrams("80g"), 80);
    assert.equal(parsePortionGrams("30 G"), 30);
  });

  it("returns null for non-gram units", () => {
    assert.equal(parsePortionGrams("1 Stück"), null);
    assert.equal(parsePortionGrams("2 EL"), null);
    assert.equal(parsePortionGrams("½ Frucht"), null);
    assert.equal(parsePortionGrams(""), null);
  });
});

describe("resolvePortionInput", () => {
  it("interprets input as grams when baseGrams is known", () => {
    assert.equal(resolvePortionInput("130", 150), 130 / 150);
    assert.equal(resolvePortionInput("150", 150), 1);
  });

  it("accepts German comma decimals", () => {
    assert.equal(resolvePortionInput("1,5", null), 1.5);
    assert.equal(resolvePortionInput("75,5", 150), 75.5 / 150);
  });

  it("interprets input as a direct multiplier when baseGrams is null", () => {
    assert.equal(resolvePortionInput("1.3", null), 1.3);
  });

  it("clamps grams input outside the allowed multiplier range", () => {
    assert.equal(resolvePortionInput("10", 150), MIN_PORTION_MULT); // 10/150 far below 0.5x
    assert.equal(resolvePortionInput("600", 150), MAX_PORTION_MULT); // 600/150 = 4x, clamped to 2x
  });

  it("returns null for empty, non-numeric or non-positive input", () => {
    assert.equal(resolvePortionInput("", 150), null);
    assert.equal(resolvePortionInput("   ", null), null);
    assert.equal(resolvePortionInput("abc", 150), null);
    assert.equal(resolvePortionInput("0", 150), null);
    assert.equal(resolvePortionInput("-5", null), null);
  });
});

describe("formatPortionMult", () => {
  it("formats with German decimal comma", () => {
    assert.equal(formatPortionMult(1), "1x");
    assert.equal(formatPortionMult(0.5), "0,5x");
    assert.equal(formatPortionMult(1.5), "1,5x");
    assert.equal(formatPortionMult(2), "2x");
  });
});
