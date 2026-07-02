// Regression tests for the gut-health quick-source defaults merge.
// Runs under `node --import tsx --test` (see package.json "test" script).

import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeGutHealthQuickSources } from "./gutSourceMerge";
import type { GutHealthQuickSource } from "./types";

function curated(id: string, name: string, infoText: string): GutHealthQuickSource {
  return { id, name, unit: "Portion", amount: 1, category: "fermented", isCustom: false, infoText };
}

function custom(id: string, name: string, addedAt?: number): GutHealthQuickSource {
  return { id, name, unit: "g", amount: 100, category: "prebiotic", isCustom: true, addedAt };
}

const DEFAULTS: GutHealthQuickSource[] = [
  curated("gut-kefir", "Kefir", "Fermentiertes Milchgetränk."),
  curated("gut-sauerkraut", "Sauerkraut", "Fermentierter Kohl."),
];

test("empty/no persisted entries → exactly the curated defaults", () => {
  assert.deepEqual(mergeGutHealthQuickSources(DEFAULTS, []), DEFAULTS);
  assert.deepEqual(mergeGutHealthQuickSources(DEFAULTS, undefined), DEFAULTS);
  assert.deepEqual(mergeGutHealthQuickSources(DEFAULTS, null), DEFAULTS);
});

test("custom entries survive, appended after the defaults in persisted order", () => {
  const c1 = custom("c1", "Kimchi Deluxe", 100);
  const c2 = custom("c2", "Flohsamenschalen", 200);
  const merged = mergeGutHealthQuickSources(DEFAULTS, [c2, c1]);
  assert.deepEqual(merged, [...DEFAULTS, c2, c1]);
});

test("new curated defaults appear even for old blobs (defaults come fresh from code)", () => {
  const oldCustom = custom("c1", "Kimchi", 100);
  const newDefaults = [...DEFAULTS, curated("gut-kombucha", "Kombucha", "Fermentierter Tee.")];
  const merged = mergeGutHealthQuickSources(newDefaults, [oldCustom]);
  assert.equal(merged.length, 4);
  assert.ok(merged.some((s) => s.id === "gut-kombucha"));
  assert.ok(merged.some((s) => s.id === "c1"));
});

test("no duplicates: persisted copies of curated defaults are dropped, code version wins", () => {
  const staleCopy: GutHealthQuickSource = {
    ...curated("gut-kefir", "Kefir", "VERALTETER Info-Text."),
    isCustom: false,
  };
  const merged = mergeGutHealthQuickSources(DEFAULTS, [staleCopy, custom("c1", "Kimchi")]);
  assert.equal(merged.filter((s) => s.id === "gut-kefir").length, 1);
  assert.equal(merged.find((s) => s.id === "gut-kefir")?.infoText, "Fermentiertes Milchgetränk.");
});

test("tombstone suppresses a removed custom entry (raw server snapshot)", () => {
  const removed = custom("c1", "Kimchi", 100);
  const merged = mergeGutHealthQuickSources(DEFAULTS, [removed], { c1: 200 });
  assert.deepEqual(merged, DEFAULTS);
});

test("re-add beats an older tombstone (fresh addedAt > removedAt)", () => {
  const readded = custom("c1", "Kimchi", 300);
  const merged = mergeGutHealthQuickSources(DEFAULTS, [readded], { c1: 200 });
  assert.ok(merged.some((s) => s.id === "c1"));
});

test("legacy entry without addedAt is suppressed by any tombstone", () => {
  const legacy = custom("c1", "Kimchi"); // no addedAt → treated as 0
  const merged = mergeGutHealthQuickSources(DEFAULTS, [legacy], { c1: 1 });
  assert.deepEqual(merged, DEFAULTS);
});

test("no tombstones argument defaults to keeping all customs", () => {
  const c1 = custom("c1", "Kimchi");
  assert.deepEqual(mergeGutHealthQuickSources(DEFAULTS, [c1]), [...DEFAULTS, c1]);
});
