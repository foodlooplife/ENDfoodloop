// Deterministic regression tests for the AI Coach's product safety.
//
// The Coach explains shop recommendations but it must NEVER pitch a
// consent-gated product (one with `requiresConsent: true`) when the
// partner-data consent block "F" is disabled. The Coach does not build its
// suggestions independently — it is fed `shopRecommendations`, which come from
// `buildShopRecommendations` (the engine that already enforces the consent
// gate). These tests lock in that guarantee end-to-end: build the recs through
// the real engine with consent F off, feed them to the Coach, and assert the
// gated product is never surfaced. A positive control with consent F on proves
// the Coach *does* explain the product once sharing is allowed.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type {
  ConsentBlock,
  PillarKey,
  PillarResult,
  Product,
  ProductUsageEvent,
  PurchaseEvent,
  ScoreResult,
  UserProfile,
} from "./types";
import { buildShopRecommendations, type ShopContext } from "./shopEngine";
import { generateCoachResponse, explainProductRecommendation } from "./coach";

const TODAY = "2026-06-28";
const GATED_NAME = "Partner Recovery Box";
const PRODUCT_QUESTION = "Welches Produkt empfiehlst du mir?";

// ---------- fixtures ----------

function mkPillar(key: PillarKey, score: number): PillarResult {
  return { key, score, metrics: [] };
}

/** A score where every pillar is weak (so products are eligible) unless overridden. */
function mkScore(over: {
  confidence?: number;
  pillars?: Partial<Record<PillarKey, number>>;
} = {}): ScoreResult {
  const p = { recover: 40, move: 40, fuel: 40, mind: 40, ...over.pillars };
  return {
    date: TODAY,
    total: 50,
    category: "Caution",
    confidence: over.confidence ?? 0.8,
    pillars: {
      recover: mkPillar("recover", p.recover),
      move: mkPillar("move", p.move),
      fuel: mkPillar("fuel", p.fuel),
      mind: mkPillar("mind", p.mind),
    },
    drivers: [],
  };
}

function mkProfile(over: Partial<UserProfile> = {}): UserProfile {
  return {
    displayName: "Anna",
    primaryGoal: "Energie",
    trainingLevel: "Fortgeschritten",
    dietaryStyle: "Ausgewogen",
    city: "Berlin",
    activities: [],
    ...over,
  };
}

function mkGatedProduct(): Product {
  return {
    id: "gated",
    name: GATED_NAME,
    brand: "Partner",
    category: "recover",
    pillar: "recover",
    pillarTags: ["recover"],
    triggerTags: [],
    evidenceTier: 1,
    priceCents: 5000,
    blurb: "blurb",
    reason: "hilft.",
    medicalClaimFree: true,
    requiresConsent: true,
    freeAlternative: { title: "Gratis", detail: "Routine" },
    usageInstructions: "anwenden",
    observe: "beobachten",
    active: true,
  };
}

function consentF(enabled: boolean): ConsentBlock {
  return {
    id: "F",
    title: "Partnerdaten",
    purpose: "Daten mit Partnern teilen",
    enabled,
  };
}

function mkCtx(consents: ConsentBlock[]): ShopContext {
  return {
    score: mkScore(),
    profile: mkProfile(),
    products: [mkGatedProduct()],
    consents,
    purchases: [] as PurchaseEvent[],
    usage: [] as ProductUsageEvent[],
    dismissals: {},
  };
}

// ---------- the Coach never pitches a consent-gated product ----------

test("Coach does not pitch a consent-gated product when consent F is disabled", () => {
  const ctx = mkCtx([consentF(false)]);
  const shopRecs = buildShopRecommendations(ctx, 6);
  // Sanity: the engine already filtered the gated product out.
  assert.deepEqual(shopRecs, []);

  const res = generateCoachResponse(PRODUCT_QUESTION, ctx.score, [], shopRecs);
  assert.ok(
    !res.text.includes(GATED_NAME),
    "the Coach must not name a consent-gated product when sharing is off",
  );
});

test("Coach explains the consent-gated product when consent F is enabled", () => {
  const ctx = mkCtx([consentF(true)]);
  const shopRecs = buildShopRecommendations(ctx, 6);
  // Positive control: with sharing on, the engine surfaces the product.
  assert.equal(shopRecs.length, 1);
  assert.equal(shopRecs[0].product.id, "gated");

  const res = generateCoachResponse(PRODUCT_QUESTION, ctx.score, [], shopRecs);
  assert.ok(
    res.text.includes(GATED_NAME),
    "with sharing on the Coach should be able to explain the product",
  );
});

test("Coach asked by name still does not pitch a gated product when F is off", () => {
  const ctx = mkCtx([consentF(false)]);
  const shopRecs = buildShopRecommendations(ctx, 6);
  // The user even names the gated product directly — it must still be withheld.
  const res = generateCoachResponse(
    `Warum empfiehlst du mir ${GATED_NAME}?`,
    ctx.score,
    [],
    shopRecs,
  );
  assert.ok(!res.text.includes(GATED_NAME));
});

test("a recommendation list that survives the gate is explainable by name", () => {
  // End-to-end: a gated product allowed by default (no consent blocks) flows
  // through the engine into the Coach's by-name explanation path.
  const ctx = mkCtx([]);
  const shopRecs = buildShopRecommendations(ctx, 6);
  assert.equal(shopRecs.length, 1);
  const res = explainProductRecommendation(shopRecs[0], ctx.score);
  assert.ok(res.text.includes(GATED_NAME));
});
