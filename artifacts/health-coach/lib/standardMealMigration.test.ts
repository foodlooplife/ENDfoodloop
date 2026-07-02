// Regression tests for the standard-meal hydrate rule.
// Runs under `node --import tsx --test` (see package.json "test" script).

import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveStandardMeals } from "./standardMealMigration";
import type { StandardMeal } from "./types";

function meal(id: string, name: string): StandardMeal {
  return {
    id,
    name,
    ingredients: [
      { id: `${id}-i1`, name: "Zutat", kcal: 100, protein: 5, carbs: 10, fat: 3 },
    ],
    estimatedKcal: 100,
    estimatedProtein: 5,
    estimatedCarbs: 10,
    estimatedFat: 3,
    estimatedFiber: 2,
    precision: "exact",
    createdAt: 1_700_000_000_000,
  };
}

const DEMO_SEEDS: StandardMeal[] = [meal("demo-1", "Demo Bowl"), meal("demo-2", "Demo Salat")];

test("key absent → undefined (state untouched, demo seeds stay)", () => {
  assert.equal(resolveStandardMeals({}, DEMO_SEEDS), undefined);
});

test("present key wins: user meals replace the demo seeds", () => {
  const mine = [meal("m1", "Meine Bowl")];
  assert.deepEqual(resolveStandardMeals({ standardMeals: mine }, DEMO_SEEDS), mine);
});

test("deliberately emptied list survives a reload (NOT replaced by demo seeds)", () => {
  const result = resolveStandardMeals({ standardMeals: [] }, DEMO_SEEDS);
  assert.deepEqual(result, []);
});

test("present-but-null falls back to the demo seeds (corrupt-blob defense)", () => {
  assert.deepEqual(resolveStandardMeals({ standardMeals: null }, DEMO_SEEDS), DEMO_SEEDS);
});

test("round trip: emptied list stays empty across repeated hydrations", () => {
  // Simulates reload after the user deleted every Standardmahlzeit: each
  // hydrate must keep yielding [] and never resurrect the seeds.
  let blob: { standardMeals?: StandardMeal[] } = { standardMeals: [] };
  for (let i = 0; i < 3; i++) {
    const resolved = resolveStandardMeals(blob, DEMO_SEEDS);
    assert.deepEqual(resolved, []);
    blob = { standardMeals: resolved };
  }
});
