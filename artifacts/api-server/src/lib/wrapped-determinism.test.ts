/**
 * Determinism test for the shared Wrapped engine (`@workspace/wrapped`).
 *
 * Goal
 * ----
 * The Wrapped deck is the user-facing summary of a CLOSED period: its numbers
 * must never wobble. `buildWrapped` is a pure function of its input, so the same
 * input — in ANY point order — must always yield byte-identical output. This
 * guards against three regressions that would silently make Wrapped non-stable:
 *
 *   1. Input order leaking into the output (e.g. dropping the internal sort).
 *   2. Non-deterministic derivations sneaking in (Date.now, Math.random, Set
 *      iteration order) — the engine must set no timestamp itself.
 *   3. Aggregate drift (avg / max / streak / pillar ranking) for fixed data.
 *
 * Pure by construction: this file imports ONLY @workspace/wrapped (no DB, no
 * react-native), so it runs under `node --import tsx --test`.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  buildWrapped,
  type WrappedScorePoint,
  type WrappedInput,
} from "@workspace/wrapped";

// A fixed, deterministic set of June-2026 score points (chronological).
const POINTS: WrappedScorePoint[] = [
  { date: "2026-06-01", total: 71, recover: 74, move: 60, fuel: 80, mind: 68 },
  { date: "2026-06-02", total: 76, recover: 78, move: 66, fuel: 82, mind: 70 },
  { date: "2026-06-03", total: 69, recover: 72, move: 58, fuel: 78, mind: 66 },
  { date: "2026-06-04", total: 84, recover: 86, move: 74, fuel: 88, mind: 79 },
  { date: "2026-06-05", total: 80, recover: 82, move: 70, fuel: 85, mind: 75 },
  { date: "2026-06-06", total: 77, recover: 79, move: 67, fuel: 83, mind: 71 },
  { date: "2026-06-07", total: 82, recover: 84, move: 72, fuel: 86, mind: 77 },
];

function baseInput(): WrappedInput {
  return {
    periodKind: "month",
    periodKey: "2026-06",
    name: "Mara",
    points: POINTS,
    engagement: { challenges: 2, bookings: 1, buddies: 3, checkins: 5 },
  };
}

test("buildWrapped is deterministic for identical input", () => {
  const a = buildWrapped(baseInput());
  const b = buildWrapped(baseInput());
  assert.deepEqual(a, b);
});

test("buildWrapped is invariant to input point order", () => {
  const ordered = buildWrapped(baseInput());

  const shuffled = buildWrapped({
    ...baseInput(),
    // Reverse + rotate to make order genuinely different from the input array.
    points: [...POINTS].reverse(),
  });

  assert.deepEqual(shuffled, ordered);
});

test("buildWrapped sets no self-generated timestamp (stays pure)", () => {
  const out = buildWrapped(baseInput());
  // generatedAt is assigned by the persistence layer, never by the pure engine.
  assert.equal(out.generatedAt, undefined);
});

test("aggregates are the expected fixed values for the fixture", () => {
  const out = buildWrapped(baseInput());
  assert.equal(out.daysTracked, 7);
  // Headline = best daily total in the period.
  assert.equal(out.headlineScore, 84);
  // Average of the 7 totals, rounded.
  const expectedAvg = Math.round(
    POINTS.reduce((s, p) => s + p.total, 0) / POINTS.length,
  );
  assert.equal(out.avgScore, expectedAvg);
  // Deck shape: intro + 4 pillars + streak + community + rewards + summary.
  assert.equal(out.cards.length, 9);
  // Strongest pillar (highest average) for this fixture is fuel.
  const firstPillar = out.cards.find((c) => c.kind === "pillar");
  assert.equal(firstPillar?.id, "pillar:fuel");
});

test("empty period degrades to zeroes without throwing", () => {
  const out = buildWrapped({
    periodKind: "year",
    periodKey: "2026",
    points: [],
  });
  assert.equal(out.daysTracked, 0);
  assert.equal(out.headlineScore, 0);
  assert.equal(out.avgScore, 0);
  assert.equal(out.name, "Du");
  assert.ok(out.cards.length > 0);
});
