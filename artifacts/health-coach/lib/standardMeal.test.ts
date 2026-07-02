// Unit tests for StandardMeal template mutation and quick-logging.
//
// Guards two regression paths:
//   1. updateStandardMeal (via applyStandardMealUpdate) preserves id/createdAt
//      while applying the patch to every other field.
//   2. Quick-logging after an edit uses the *updated* macro values, not the
//      stale pre-edit values — ruling out double-logging or score drift.
//
// Run with: pnpm --filter @workspace/health-coach run test

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  applyStandardMealUpdate,
  buildFoodLogFromMeal,
} from "./standardMealUtils";
import type { StandardMeal } from "./types";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const TODAY = "2026-07-02";

function makeMeal(overrides: Partial<StandardMeal> = {}): StandardMeal {
  return {
    id: "meal-1",
    name: "Frühstück",
    ingredients: [],
    estimatedKcal: 400,
    estimatedProtein: 20,
    estimatedCarbs: 50,
    estimatedFat: 10,
    estimatedFiber: 5,
    precision: "exact",
    createdAt: 1_700_000_000_000,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// applyStandardMealUpdate — preserves id & createdAt
// ---------------------------------------------------------------------------

test("applyStandardMealUpdate: id and createdAt are preserved after patch", () => {
  const original = makeMeal();
  const patch: Omit<StandardMeal, "id" | "createdAt"> = {
    name: "Protein-Frühstück",
    ingredients: [],
    estimatedKcal: 500,
    estimatedProtein: 40,
    estimatedCarbs: 30,
    estimatedFat: 15,
    estimatedFiber: 6,
    precision: "rough",
  };

  const result = applyStandardMealUpdate([original], original.id, patch);

  assert.equal(result.length, 1);
  const updated = result[0];
  assert.equal(updated.id, original.id, "id must not change");
  assert.equal(
    updated.createdAt,
    original.createdAt,
    "createdAt must not change",
  );
});

test("applyStandardMealUpdate: patch fields are applied correctly", () => {
  const original = makeMeal();
  const patch: Omit<StandardMeal, "id" | "createdAt"> = {
    name: "Neues Frühstück",
    ingredients: [],
    estimatedKcal: 600,
    estimatedProtein: 35,
    estimatedCarbs: 60,
    estimatedFat: 18,
    estimatedFiber: 8,
    precision: "rough",
  };

  const [updated] = applyStandardMealUpdate([original], original.id, patch);

  assert.equal(updated.name, patch.name);
  assert.equal(updated.estimatedKcal, 600);
  assert.equal(updated.estimatedProtein, 35);
  assert.equal(updated.estimatedCarbs, 60);
  assert.equal(updated.estimatedFat, 18);
  assert.equal(updated.estimatedFiber, 8);
  assert.equal(updated.precision, "rough");
});

test("applyStandardMealUpdate: returns a new array reference", () => {
  const meals = [makeMeal()];
  const patch: Omit<StandardMeal, "id" | "createdAt"> = {
    ...meals[0],
    name: "Updated",
  };

  const result = applyStandardMealUpdate(meals, meals[0].id, patch);
  assert.notEqual(result, meals, "must return a new array");
});

test("applyStandardMealUpdate: non-matching meals are returned unchanged", () => {
  const mealA = makeMeal({ id: "a", name: "A" });
  const mealB = makeMeal({ id: "b", name: "B" });
  const patch: Omit<StandardMeal, "id" | "createdAt"> = {
    ...mealA,
    name: "A patched",
  };

  const result = applyStandardMealUpdate([mealA, mealB], "a", patch);

  assert.equal(result[0].name, "A patched");
  assert.equal(result[1], mealB, "unrelated meal must be the same reference");
});

test("applyStandardMealUpdate: unknown id → array is returned unchanged in content", () => {
  const meal = makeMeal();
  const patch: Omit<StandardMeal, "id" | "createdAt"> = {
    ...meal,
    name: "Should not appear",
  };

  const result = applyStandardMealUpdate([meal], "nonexistent", patch);

  assert.equal(result.length, 1);
  assert.equal(result[0].name, meal.name, "no meal should be modified");
});

// ---------------------------------------------------------------------------
// buildFoodLogFromMeal — uses *current* macro values
// ---------------------------------------------------------------------------

test("buildFoodLogFromMeal: macros come from the current meal state", () => {
  const meal = makeMeal({
    estimatedKcal: 550,
    estimatedProtein: 42,
    estimatedCarbs: 55,
    estimatedFat: 12,
    estimatedFiber: 7,
  });

  const log = buildFoodLogFromMeal(meal, TODAY, "log-id-1");

  assert.equal(log.calories, 550);
  assert.equal(log.protein, 42);
  assert.equal(log.carbs, 55);
  assert.equal(log.fat, 12);
  assert.equal(log.fiber, 7);
});

test("buildFoodLogFromMeal: after edit, log reflects updated values not stale ones", () => {
  const original = makeMeal({
    estimatedKcal: 400,
    estimatedProtein: 20,
  });

  const patch: Omit<StandardMeal, "id" | "createdAt"> = {
    ...original,
    estimatedKcal: 650,
    estimatedProtein: 45,
  };

  // Simulate the update path used by updateStandardMeal in the context.
  const [updated] = applyStandardMealUpdate([original], original.id, patch);

  // Quick-log AFTER the edit — must use updated values.
  const log = buildFoodLogFromMeal(updated, TODAY, "log-id-2");

  assert.equal(log.calories, 650, "log must use new kcal, not old 400");
  assert.equal(log.protein, 45, "log must use new protein, not old 20");
  assert.equal(updated.id, original.id, "template id must be unchanged after edit");
  assert.equal(log.source, "favorite");
});

test("buildFoodLogFromMeal: does not create duplicate entries on repeated calls", () => {
  const meal = makeMeal();

  const logA = buildFoodLogFromMeal(meal, TODAY, "log-a");
  const logB = buildFoodLogFromMeal(meal, TODAY, "log-b");

  assert.notEqual(logA.id, logB.id, "each call produces a unique log id");
  assert.equal(logA.calories, logB.calories, "macro values are identical");
});

// ---------------------------------------------------------------------------
// mealType derivation from name
// ---------------------------------------------------------------------------

test("buildFoodLogFromMeal: mealType derived correctly from German name keywords", () => {
  const cases: [string, FoodLog["mealType"]][] = [
    ["Frühstück-Bowl", "Frühstück"],
    ["Mittagessen Hähnchen", "Mittag"],
    ["Abendessen Lachs", "Abend"],
    ["Protein-Snack", "Snack"],
    ["Random Meal", "Snack"],
  ];

  for (const [name, expected] of cases) {
    const log = buildFoodLogFromMeal(makeMeal({ name }), TODAY, `log-${name}`);
    assert.equal(log.mealType, expected, `name "${name}" → mealType "${expected}"`);
  }
});

test("buildFoodLogFromMeal: servings is always 1", () => {
  const log = buildFoodLogFromMeal(makeMeal(), TODAY, "log-s");
  assert.equal(log.servings, 1);
});

test("buildFoodLogFromMeal: date is set to the provided todayDate", () => {
  const log = buildFoodLogFromMeal(makeMeal(), TODAY, "log-d");
  assert.equal(log.date, TODAY);
});

// TypeScript helper — import FoodLog for mealType assertion in tests above.
import type { FoodLog } from "./types";
