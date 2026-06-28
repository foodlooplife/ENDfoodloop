// Deterministic regression tests for the Score-to-Cart impact engine.
//
// These guard the rules in scoreImpact.ts that are easy to break silently:
//   1. A purchase ALONE yields only a tiny *expected* contribution (≈ invisible);
//      it must never visibly move the score on its own.
//   2. Genuine usage + plausible positive feedback yields a larger *observed* /
//      *confirmed* contribution — but it stays bounded by PILLAR_IMPACT_CAP.
//   3. Negative usage produces a signed-negative contribution; a "not used"
//      event is *dismissed* (zero impact) and never raises the score.
//   4. Aggregation is confidence-weighted and capped per pillar.
//   5. Purchases outside PURCHASE_WINDOW_DAYS stop nudging the score.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type {
  ProductUsageEvent,
  PurchaseEvent,
  UsageScoreChange,
} from "./types";
import {
  buildImpactEvents,
  aggregateImpact,
  PILLAR_IMPACT_CAP,
  PURCHASE_WINDOW_DAYS,
} from "./scoreImpact";

const TODAY = "2026-06-28";

// ---------- fixtures ----------

function mkPurchase(over: Partial<PurchaseEvent> = {}): PurchaseEvent {
  return {
    id: "pur1",
    productId: "prod1",
    pillar: "recover",
    triggerTags: [],
    qty: 1,
    priceCents: 5000,
    walletCreditCents: 0,
    paidCents: 5000,
    date: TODAY,
    at: 0,
    routineAdded: true,
    ...over,
  };
}

function mkUsage(over: Partial<ProductUsageEvent> = {}): ProductUsageEvent {
  return {
    id: "use1",
    productId: "prod1",
    purchaseId: "pur1",
    pillar: "recover",
    date: TODAY,
    at: 0,
    used: true,
    tolerated: true,
    helpful: 5,
    scoreChange: "besser" as UsageScoreChange,
    recommendAgain: true,
    ...over,
  };
}

function emptyInput(over: Partial<Parameters<typeof buildImpactEvents>[0]> = {}) {
  return {
    todayDate: TODAY,
    baseConfidence: 0.8,
    purchases: [],
    usage: [],
    sessions: [],
    protocols: [],
    ...over,
  };
}

// ---------- 1. purchase alone is near-zero ----------

test("a bare purchase produces only a tiny 'expected' contribution", () => {
  const events = buildImpactEvents(emptyInput({ purchases: [mkPurchase()] }));
  assert.equal(events.length, 1);
  assert.equal(events[0].kind, "expected");

  const summary = aggregateImpact(events);
  // The contribution must be effectively invisible (well under 0.3 points).
  assert.ok(
    Math.abs(summary.perPillar.recover) < 0.3,
    `purchase-only impact too large: ${summary.perPillar.recover}`,
  );
  assert.ok(summary.perPillar.recover > 0, "expected impact should be positive");
});

test("a purchase alone is much smaller than genuine usage", () => {
  const purchaseOnly = aggregateImpact(
    buildImpactEvents(emptyInput({ purchases: [mkPurchase()] })),
  );
  const withUsage = aggregateImpact(
    buildImpactEvents(emptyInput({ usage: [mkUsage()] })),
  );
  assert.ok(
    withUsage.perPillar.recover > purchaseOnly.perPillar.recover * 3,
    "usage should contribute meaningfully more than a bare purchase",
  );
});

// ---------- 2. usage + positive feedback ----------

test("usage with strong positive feedback yields a 'confirmed' contribution", () => {
  const events = buildImpactEvents(emptyInput({ usage: [mkUsage()] }));
  assert.equal(events.length, 1);
  assert.equal(events[0].kind, "confirmed");

  const summary = aggregateImpact(events);
  assert.ok(
    summary.perPillar.recover > 0.5,
    `confirmed impact too small: ${summary.perPillar.recover}`,
  );
});

test("usage without the confirmed criteria stays 'observed'", () => {
  const events = buildImpactEvents(
    emptyInput({
      usage: [mkUsage({ scoreChange: "gleich", recommendAgain: false })],
    }),
  );
  assert.equal(events[0].kind, "observed");
});

// ---------- 3. negative / dismissed ----------

test("intolerable usage produces a signed-negative contribution", () => {
  const events = buildImpactEvents(
    emptyInput({ usage: [mkUsage({ tolerated: false })] }),
  );
  assert.equal(events[0].kind, "negative");

  const summary = aggregateImpact(events);
  assert.ok(
    summary.perPillar.recover < 0,
    "negative feedback must lower the pillar contribution",
  );
});

test("'used: false' is dismissed and never raises the score", () => {
  const events = buildImpactEvents(
    emptyInput({ usage: [mkUsage({ used: false })] }),
  );
  assert.equal(events[0].kind, "dismissed");

  const summary = aggregateImpact(events);
  assert.equal(summary.perPillar.recover, 0);
});

// ---------- 4. capping & confidence weighting ----------

test("a flood of strong positive events is capped at PILLAR_IMPACT_CAP", () => {
  const usage = Array.from({ length: 20 }, (_, i) =>
    mkUsage({ id: `use${i}`, productId: `prod${i}` }),
  );
  const summary = aggregateImpact(
    buildImpactEvents(emptyInput({ usage })),
  );
  assert.ok(summary.perPillar.recover <= PILLAR_IMPACT_CAP);
  assert.equal(summary.perPillar.recover, PILLAR_IMPACT_CAP);
});

test("zero base confidence zeroes every contribution", () => {
  const summary = aggregateImpact(
    buildImpactEvents(
      emptyInput({
        baseConfidence: 0,
        purchases: [mkPurchase()],
        usage: [mkUsage()],
      }),
    ),
  );
  assert.equal(summary.total, 0);
});

// ---------- 5. purchase window ----------

test("purchases older than PURCHASE_WINDOW_DAYS stop nudging the score", () => {
  const stale = mkPurchase({
    date: "2026-06-01", // 27 days before TODAY > 21-day window
  });
  const events = buildImpactEvents(emptyInput({ purchases: [stale] }));
  assert.equal(events.length, 0, "stale purchase should emit no impact event");
});

test("a purchase exactly at the window edge still counts; one day past does not", () => {
  const onEdge = mkPurchase({
    id: "edge",
    date: addDays(TODAY, -PURCHASE_WINDOW_DAYS),
  });
  const justPast = mkPurchase({
    id: "past",
    date: addDays(TODAY, -(PURCHASE_WINDOW_DAYS + 1)),
  });
  assert.equal(
    buildImpactEvents(emptyInput({ purchases: [onEdge] })).length,
    1,
  );
  assert.equal(
    buildImpactEvents(emptyInput({ purchases: [justPast] })).length,
    0,
  );
});

// ---------- determinism ----------

test("the engine is deterministic for the same input", () => {
  const input = emptyInput({
    purchases: [mkPurchase()],
    usage: [mkUsage({ id: "u2", productId: "p2" })],
  });
  const a = aggregateImpact(buildImpactEvents(input));
  const b = aggregateImpact(buildImpactEvents(input));
  assert.deepEqual(a, b);
});

function addDays(iso: string, delta: number): string {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
}
