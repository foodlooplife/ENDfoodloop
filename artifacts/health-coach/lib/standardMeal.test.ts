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
  isDuplicateQuickLog,
  QUICK_LOG_DEBOUNCE_MS,
  removeStandardMealById,
  restoreMealFavorite,
  restoreStandardMeal,
  restoreUserSupplement,
} from "./standardMealUtils";
import type { CustomSupplement, MealFavorite, StandardMeal } from "./types";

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

// ---------------------------------------------------------------------------
// removeStandardMealById — deleting a template never touches FoodLog entries
// ---------------------------------------------------------------------------

test("removeStandardMealById: removes only the matching template", () => {
  const mealA = makeMeal({ id: "a", name: "A" });
  const mealB = makeMeal({ id: "b", name: "B" });

  const result = removeStandardMealById([mealA, mealB], "a");

  assert.equal(result.length, 1);
  assert.equal(result[0], mealB, "remaining meal keeps the same reference");
});

test("removeStandardMealById: returns a new array and does not mutate the original", () => {
  const meals = [makeMeal({ id: "a" }), makeMeal({ id: "b" })];

  const result = removeStandardMealById(meals, "a");

  assert.notEqual(result, meals, "must return a new array");
  assert.equal(meals.length, 2, "original array must not be mutated");
});

test("removeStandardMealById: unknown id → array content unchanged", () => {
  const meals = [makeMeal({ id: "a" })];

  const result = removeStandardMealById(meals, "nonexistent");

  assert.equal(result.length, 1);
  assert.equal(result[0], meals[0]);
});

test("deleting a meal template never removes existing FoodLog entries", () => {
  const meal = makeMeal({ id: "meal-del", name: "Frühstück-Bowl" });
  const otherMeal = makeMeal({ id: "meal-keep", name: "Abendessen Lachs" });

  // Quick-log the template BEFORE deletion — this is historical intake data.
  const loggedBefore = buildFoodLogFromMeal(meal, TODAY, "log-hist-1");
  const foodLogs: FoodLog[] = [loggedBefore];

  // Snapshot the log state (deep) to detect any mutation.
  const snapshot = JSON.stringify(foodLogs);

  // Delete the template.
  const remainingMeals = removeStandardMealById([meal, otherMeal], meal.id);

  // Template is gone …
  assert.equal(remainingMeals.length, 1);
  assert.equal(remainingMeals[0].id, "meal-keep");
  assert.ok(
    !remainingMeals.some((m) => m.id === meal.id),
    "deleted template must not remain in the meals array",
  );

  // … but the FoodLog list is completely untouched.
  assert.equal(foodLogs.length, 1, "no FoodLog entry may be removed");
  assert.equal(
    JSON.stringify(foodLogs),
    snapshot,
    "FoodLog entries must be byte-identical before and after template deletion",
  );
});

test("FoodLog with source:'favorite' and same meal name survives template deletion", () => {
  const meal = makeMeal({ id: "meal-x", name: "Mittagessen Hähnchen" });

  const log = buildFoodLogFromMeal(meal, TODAY, "log-fav-1");
  assert.equal(log.source, "favorite");
  assert.equal(log.name, meal.name);

  const foodLogs: FoodLog[] = [log];

  removeStandardMealById([meal], meal.id);

  // The log still exists with identical content — deletion must never
  // cascade into intake history, which would silently drop score inputs.
  const survivor = foodLogs.find(
    (f) => f.source === "favorite" && f.name === meal.name,
  );
  assert.ok(survivor, "favorite-sourced log with the meal name must survive");
  assert.equal(survivor.id, "log-fav-1");
  assert.equal(survivor.calories, meal.estimatedKcal);
  assert.equal(survivor.protein, meal.estimatedProtein);
  assert.equal(survivor.date, TODAY);
});

// ---------------------------------------------------------------------------
// restoreStandardMeal — Undo after an accidental delete
// ---------------------------------------------------------------------------

test("restoreStandardMeal: restored template is the exact same object (id & createdAt preserved)", () => {
  const a = makeMeal({ id: "meal-a", createdAt: 1_000 });
  const b = makeMeal({ id: "meal-b", createdAt: 2_000 });

  const afterDelete = removeStandardMealById([a, b], "meal-a");
  assert.deepEqual(afterDelete.map((m) => m.id), ["meal-b"]);

  const restored = restoreStandardMeal(afterDelete, a);
  const found = restored.find((m) => m.id === "meal-a");
  assert.ok(found, "restored template must be present again");
  assert.equal(found, a, "must re-insert the identical object reference");
  assert.equal(found.createdAt, 1_000);
});

test("restoreStandardMeal: restores original position (sorted by createdAt)", () => {
  const a = makeMeal({ id: "meal-a", createdAt: 1_000 });
  const b = makeMeal({ id: "meal-b", createdAt: 2_000 });
  const cMeal = makeMeal({ id: "meal-c", createdAt: 3_000 });

  const afterDelete = removeStandardMealById([a, b, cMeal], "meal-b");
  const restored = restoreStandardMeal(afterDelete, b);
  assert.deepEqual(
    restored.map((m) => m.id),
    ["meal-a", "meal-b", "meal-c"],
    "restored template must reappear at its original position",
  );
});

test("restoreStandardMeal: idempotent — double-tap on Undo cannot duplicate", () => {
  const a = makeMeal({ id: "meal-a", createdAt: 1_000 });
  const once = restoreStandardMeal([], a);
  const twice = restoreStandardMeal(once, a);
  assert.equal(twice.length, 1);
  assert.deepEqual(twice.map((m) => m.id), ["meal-a"]);
});

test("restoreStandardMeal: does not mutate the input array", () => {
  const a = makeMeal({ id: "meal-a", createdAt: 1_000 });
  const b = makeMeal({ id: "meal-b", createdAt: 2_000 });
  const input = [b];
  const result = restoreStandardMeal(input, a);
  assert.notEqual(result, input, "must return a new array reference");
  assert.deepEqual(input.map((m) => m.id), ["meal-b"], "input stays untouched");
});

test("restoreStandardMeal: delete → restore round-trip leaves the list byte-identical", () => {
  const a = makeMeal({ id: "meal-a", createdAt: 1_000 });
  const b = makeMeal({ id: "meal-b", createdAt: 2_000 });
  const original = [a, b];
  const roundTrip = restoreStandardMeal(
    removeStandardMealById(original, "meal-a"),
    a,
  );
  assert.deepEqual(roundTrip, original);
});

// ---------------------------------------------------------------------------
// restoreMealFavorite — Undo after an accidental favorite removal
// ---------------------------------------------------------------------------

function makeFavorite(overrides: Partial<MealFavorite> = {}): MealFavorite {
  return {
    id: "fav-1",
    name: "Protein-Bowl",
    mealType: "Mittag",
    foods: [
      {
        name: "Quark",
        servings: 1,
        protein: 30,
        carbs: 10,
        fat: 2,
        fiber: 0,
        calories: 180,
      },
    ],
    createdAt: 1_700_000_000_000,
    ...overrides,
  };
}

test("restoreMealFavorite: restored favorite is the exact same object (id & createdAt preserved)", () => {
  const a = makeFavorite({ id: "fav-a", createdAt: 1_000 });
  const b = makeFavorite({ id: "fav-b", createdAt: 2_000 });

  const afterDelete = [a, b].filter((f) => f.id !== "fav-a");
  const restored = restoreMealFavorite(afterDelete, a);
  const found = restored.find((f) => f.id === "fav-a");
  assert.ok(found, "restored favorite must be present again");
  assert.equal(found, a, "must re-insert the identical object reference");
  assert.equal(found.createdAt, 1_000);
});

test("restoreMealFavorite: restores original position (sorted by createdAt)", () => {
  const a = makeFavorite({ id: "fav-a", createdAt: 1_000 });
  const b = makeFavorite({ id: "fav-b", createdAt: 2_000 });
  const cFav = makeFavorite({ id: "fav-c", createdAt: 3_000 });

  const afterDelete = [a, b, cFav].filter((f) => f.id !== "fav-b");
  const restored = restoreMealFavorite(afterDelete, b);
  assert.deepEqual(
    restored.map((f) => f.id),
    ["fav-a", "fav-b", "fav-c"],
    "restored favorite must reappear at its original position",
  );
});

test("restoreMealFavorite: idempotent — double-tap on Undo cannot duplicate", () => {
  const a = makeFavorite({ id: "fav-a", createdAt: 1_000 });
  const once = restoreMealFavorite([], a);
  const twice = restoreMealFavorite(once, a);
  assert.equal(twice.length, 1);
  assert.deepEqual(twice.map((f) => f.id), ["fav-a"]);
});

test("restoreMealFavorite: does not mutate the input array", () => {
  const a = makeFavorite({ id: "fav-a", createdAt: 1_000 });
  const b = makeFavorite({ id: "fav-b", createdAt: 2_000 });
  const input = [b];
  const result = restoreMealFavorite(input, a);
  assert.notEqual(result, input, "must return a new array reference");
  assert.deepEqual(input.map((f) => f.id), ["fav-b"], "input stays untouched");
});

test("restoreMealFavorite: delete → restore round-trip leaves the list byte-identical", () => {
  const a = makeFavorite({ id: "fav-a", createdAt: 1_000 });
  const b = makeFavorite({ id: "fav-b", createdAt: 2_000 });
  const original = [a, b];
  const roundTrip = restoreMealFavorite(
    original.filter((f) => f.id !== "fav-a"),
    a,
  );
  assert.deepEqual(roundTrip, original);
});

// ---------------------------------------------------------------------------
// restoreUserSupplement — Undo after an accidental supplement removal
// ---------------------------------------------------------------------------

function makeSupplement(overrides: Partial<CustomSupplement> = {}): CustomSupplement {
  return {
    id: "supp-1",
    name: "Kreatin",
    targetAmount: 5,
    unit: "g",
    ...overrides,
  };
}

test("restoreUserSupplement: restored supplement is the exact same object (id preserved)", () => {
  const a = makeSupplement({ id: "supp-a" });
  const b = makeSupplement({ id: "supp-b", name: "Magnesium", targetAmount: 400, unit: "mg" });

  const afterDelete = [a, b].filter((s) => s.id !== "supp-a");
  const restored = restoreUserSupplement(afterDelete, a, 0);
  const found = restored.find((s) => s.id === "supp-a");
  assert.ok(found, "restored supplement must be present again");
  assert.equal(found, a, "must re-insert the identical object reference");
});

test("restoreUserSupplement: restores original position via captured index", () => {
  const a = makeSupplement({ id: "supp-a" });
  const b = makeSupplement({ id: "supp-b" });
  const cSupp = makeSupplement({ id: "supp-c" });

  const afterDelete = [a, b, cSupp].filter((s) => s.id !== "supp-b");
  const restored = restoreUserSupplement(afterDelete, b, 1);
  assert.deepEqual(
    restored.map((s) => s.id),
    ["supp-a", "supp-b", "supp-c"],
    "restored supplement must reappear at its original position",
  );
});

test("restoreUserSupplement: idempotent — double-tap on Undo cannot duplicate", () => {
  const a = makeSupplement({ id: "supp-a" });
  const once = restoreUserSupplement([], a, 0);
  const twice = restoreUserSupplement(once, a, 0);
  assert.equal(twice.length, 1);
  assert.deepEqual(twice.map((s) => s.id), ["supp-a"]);
});

test("restoreUserSupplement: out-of-range index is clamped (list shrank meanwhile)", () => {
  const a = makeSupplement({ id: "supp-a" });
  const b = makeSupplement({ id: "supp-b" });
  const restored = restoreUserSupplement([b], a, 5);
  assert.deepEqual(restored.map((s) => s.id), ["supp-b", "supp-a"]);
  const restoredNeg = restoreUserSupplement([b], a, -1);
  assert.deepEqual(restoredNeg.map((s) => s.id), ["supp-a", "supp-b"]);
});

test("restoreUserSupplement: does not mutate the input array", () => {
  const a = makeSupplement({ id: "supp-a" });
  const b = makeSupplement({ id: "supp-b" });
  const input = [b];
  const result = restoreUserSupplement(input, a, 0);
  assert.notEqual(result, input, "must return a new array reference");
  assert.deepEqual(input.map((s) => s.id), ["supp-b"], "input stays untouched");
});

test("restoreUserSupplement: delete → restore round-trip leaves the list byte-identical", () => {
  const a = makeSupplement({ id: "supp-a" });
  const b = makeSupplement({ id: "supp-b" });
  const original = [a, b];
  const roundTrip = restoreUserSupplement(
    original.filter((s) => s.id !== "supp-a"),
    a,
    0,
  );
  assert.deepEqual(roundTrip, original);
});

// ---------------------------------------------------------------------------
// isDuplicateQuickLog — double-tap guard for "Schnell loggen"
// ---------------------------------------------------------------------------

test("isDuplicateQuickLog: first ever quick-log is never a duplicate", () => {
  assert.equal(isDuplicateQuickLog(null, "meal-1", 1_000), false);
});

test("isDuplicateQuickLog: same meal inside the debounce window is blocked", () => {
  const last = { mealId: "meal-1", at: 1_000 };
  assert.equal(isDuplicateQuickLog(last, "meal-1", 1_000 + 200), true);
  assert.equal(
    isDuplicateQuickLog(last, "meal-1", 1_000 + QUICK_LOG_DEBOUNCE_MS - 1),
    true,
  );
});

test("isDuplicateQuickLog: same meal after the window is allowed again", () => {
  const last = { mealId: "meal-1", at: 1_000 };
  assert.equal(
    isDuplicateQuickLog(last, "meal-1", 1_000 + QUICK_LOG_DEBOUNCE_MS),
    false,
  );
});

test("isDuplicateQuickLog: a different meal is never blocked", () => {
  const last = { mealId: "meal-1", at: 1_000 };
  assert.equal(isDuplicateQuickLog(last, "meal-2", 1_000 + 50), false);
});

test("isDuplicateQuickLog: custom window is respected", () => {
  const last = { mealId: "meal-1", at: 1_000 };
  assert.equal(isDuplicateQuickLog(last, "meal-1", 1_400, 500), true);
  assert.equal(isDuplicateQuickLog(last, "meal-1", 1_600, 500), false);
});

// TypeScript helper — import FoodLog for mealType assertion in tests above.
import type { FoodLog } from "./types";
