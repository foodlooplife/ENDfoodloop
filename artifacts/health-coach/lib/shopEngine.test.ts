// Deterministic regression tests for the Shop recommendation engine.
//
// These guard the no-spam rules in shopEngine.ts that are easy to break:
//   1. Data-quality gate — nothing is recommended below MIN_CONFIDENCE.
//   2. No re-pitch — a product dismissed DISMISS_LIMIT times is suppressed.
//   3. Slot caps — at most 1 on Today, at most 3 on the Shop home.
//   4. Negative usage / prior ownership lowers a product's ranking.
//   5. Strong pillars are skipped; only weak pillars get pitched.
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
import {
  buildShopRecommendations,
  topShopRecommendation,
  MIN_CONFIDENCE,
  DISMISS_LIMIT,
  type ShopContext,
} from "./shopEngine";

const TODAY = "2026-06-28";

// ---------- fixtures ----------

function mkPillar(key: PillarKey, score: number): PillarResult {
  return { key, score, metrics: [], confidence: 0.9, dataIncomplete: false, weight: 0.25 };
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
    topDriver: null,
    topBlocker: null,
    bestNextAction: "Heute stabil halten, keine Anpassung nötig.",
    safety: {
      biologicalScoreCapped: false,
      cappedAt: null,
      recoverMovePenaltyApplied: 0,
      moveIntenseBlocked: false,
      moveCapZone: null,
      recoverPriorityBoost: false,
      notes: [],
    },
    crossPillarSignals: [],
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

let productSeq = 0;
function mkProduct(over: Partial<Product> = {}): Product {
  productSeq += 1;
  const pillar = over.pillar ?? "recover";
  return {
    id: `prod${productSeq}`,
    name: `Produkt ${productSeq}`,
    brand: "Marke",
    category: pillar,
    pillar,
    pillarTags: [pillar],
    triggerTags: [],
    evidenceTier: 1,
    priceCents: 5000,
    blurb: "blurb",
    reason: "hilft.",
    medicalClaimFree: true,
    requiresConsent: false,
    freeAlternative: { title: "Gratis", detail: "Routine" },
    usageInstructions: "anwenden",
    observe: "beobachten",
    active: true,
    ...over,
  };
}

// Block "K" — shop personalization (default OFF). The personalized ranking
// engine (confidence gate, pillar-strength skip, feedback weighting) only runs
// when this consent is granted; otherwise buildShopRecommendations falls back to
// a generic popularity ranking. These tests target the personalized engine, so
// every fixture grants it by default; tests that exercise the generic/consent-off
// paths override `consents` explicitly.
function consentK(enabled: boolean): ConsentBlock {
  return {
    id: "K",
    title: "Shop-Personalisierung",
    purpose: "Gesundheitsdaten für Produktempfehlungen nutzen",
    enabled,
  };
}

function mkCtx(over: Partial<ShopContext> = {}): ShopContext {
  return {
    score: mkScore(),
    profile: mkProfile(),
    products: [],
    consents: [consentK(true)] as ConsentBlock[],
    purchases: [] as PurchaseEvent[],
    usage: [] as ProductUsageEvent[],
    dismissals: {},
    ...over,
  };
}

// One product per pillar — useful for cap / diversification tests.
function fourPillarProducts(): Product[] {
  return [
    mkProduct({ pillar: "recover" }),
    mkProduct({ pillar: "move" }),
    mkProduct({ pillar: "fuel" }),
    mkProduct({ pillar: "mind" }),
  ];
}

// ---------- 1. data-quality gate ----------

test("nothing is recommended below MIN_CONFIDENCE", () => {
  const ctx = mkCtx({
    products: fourPillarProducts(),
    score: mkScore({ confidence: MIN_CONFIDENCE - 0.01 }),
  });
  assert.deepEqual(buildShopRecommendations(ctx, 3), []);
  assert.equal(topShopRecommendation(ctx), null);
});

test("at MIN_CONFIDENCE the gate opens", () => {
  const ctx = mkCtx({
    products: fourPillarProducts(),
    score: mkScore({ confidence: MIN_CONFIDENCE }),
  });
  assert.ok(buildShopRecommendations(ctx, 3).length > 0);
});

// ---------- 2. no re-pitch after DISMISS_LIMIT ----------

test("a product dismissed DISMISS_LIMIT times is suppressed", () => {
  const product = mkProduct({ pillar: "recover" });
  const ctx = mkCtx({
    products: [product],
    dismissals: { [product.id]: DISMISS_LIMIT },
  });
  assert.deepEqual(buildShopRecommendations(ctx, 3), []);
});

test("one fewer dismissal than the limit still allows a pitch", () => {
  const product = mkProduct({ pillar: "recover" });
  const ctx = mkCtx({
    products: [product],
    dismissals: { [product.id]: DISMISS_LIMIT - 1 },
  });
  assert.equal(buildShopRecommendations(ctx, 3).length, 1);
});

// ---------- 3. slot caps ----------

test("the Today slot returns at most 1 recommendation", () => {
  const ctx = mkCtx({ products: fourPillarProducts() });
  assert.ok(buildShopRecommendations(ctx, 1).length <= 1);
  const top = topShopRecommendation(ctx);
  assert.ok(top !== null);
});

test("the Shop home returns at most 3 recommendations", () => {
  // More than 3 eligible products across pillars.
  const products = [
    ...fourPillarProducts(),
    mkProduct({ pillar: "fuel" }),
    mkProduct({ pillar: "move" }),
  ];
  const ctx = mkCtx({ products });
  assert.ok(buildShopRecommendations(ctx, 3).length <= 3);
});

// ---------- 4. negative feedback / ownership lowers ranking ----------

test("negative usage drops a product below an otherwise identical one", () => {
  const bad = mkProduct({ pillar: "recover" });
  const good = mkProduct({ pillar: "recover" });
  const usage: ProductUsageEvent[] = [
    {
      id: "u1",
      productId: bad.id,
      purchaseId: "p1",
      pillar: "recover",
      date: TODAY,
      at: 0,
      used: true,
      tolerated: false,
      helpful: 1,
      scoreChange: "schlechter",
      recommendAgain: false,
    },
  ];
  const ctx = mkCtx({ products: [bad, good], usage });
  const recs = buildShopRecommendations(ctx, 3);
  assert.equal(recs[0].product.id, good.id, "the unflagged product should rank first");
  const badRec = recs.find((r) => r.product.id === bad.id);
  assert.ok(badRec, "the flagged product is still listed but ranked lower");
  assert.ok(badRec!.strength < recs[0].strength);
});

test("already-owned products are pitched more gently than new ones", () => {
  const owned = mkProduct({ pillar: "recover" });
  const fresh = mkProduct({ pillar: "recover" });
  const purchases: PurchaseEvent[] = [
    {
      id: "p1",
      productId: owned.id,
      pillar: "recover",
      triggerTags: [],
      qty: 1,
      priceCents: 5000,
      walletCreditCents: 0,
      paidCents: 5000,
      date: TODAY,
      at: 0,
      routineAdded: true,
    },
  ];
  const ctx = mkCtx({ products: [owned, fresh], purchases });
  const recs = buildShopRecommendations(ctx, 3);
  assert.equal(recs[0].product.id, fresh.id);
});

// ---------- 5. strong pillars are skipped ----------

test("a product whose pillar is already strong is not pitched", () => {
  const product = mkProduct({ pillar: "recover" });
  const ctx = mkCtx({
    products: [product],
    score: mkScore({ pillars: { recover: 95 } }),
  });
  assert.deepEqual(buildShopRecommendations(ctx, 3), []);
});

// ---------- 6. consent gate (partner-data block "F") ----------

function consentF(enabled: boolean): ConsentBlock {
  return {
    id: "F",
    title: "Partnerdaten",
    purpose: "Daten mit Partnern teilen",
    enabled,
  };
}

test("a consent-gated product is excluded when consent F is disabled", () => {
  const product = mkProduct({ pillar: "recover", requiresConsent: true });
  const ctx = mkCtx({ products: [product], consents: [consentK(true), consentF(false)] });
  assert.deepEqual(buildShopRecommendations(ctx, 3), []);
});

test("a consent-gated product is included when consent F is enabled", () => {
  const product = mkProduct({ pillar: "recover", requiresConsent: true });
  const ctx = mkCtx({ products: [product], consents: [consentK(true), consentF(true)] });
  const recs = buildShopRecommendations(ctx, 3);
  assert.equal(recs.length, 1);
  assert.equal(recs[0].product.id, product.id);
});

test("a consent-gated product is allowed by default when consent F is absent", () => {
  const product = mkProduct({ pillar: "recover", requiresConsent: true });
  // Partner-data block F absent → partner-data sharing defaults to allowed
  // (block K stays granted so the personalized path is exercised).
  const ctx = mkCtx({ products: [product], consents: [consentK(true)] });
  const recs = buildShopRecommendations(ctx, 3);
  assert.equal(recs.length, 1);
  assert.equal(recs[0].product.id, product.id);
});

test("disabled consent F only suppresses consent-gated products, not others", () => {
  const gated = mkProduct({ pillar: "recover", requiresConsent: true });
  const open = mkProduct({ pillar: "move", requiresConsent: false });
  const ctx = mkCtx({ products: [gated, open], consents: [consentK(true), consentF(false)] });
  const recs = buildShopRecommendations(ctx, 3);
  assert.equal(recs.length, 1);
  assert.equal(recs[0].product.id, open.id);
});

// ---------- 7. inactive / placeholder products are never recommended ----------

test("an inactive product is never recommended", () => {
  const product = mkProduct({ pillar: "recover", active: false });
  const ctx = mkCtx({ products: [product] });
  assert.deepEqual(buildShopRecommendations(ctx, 3), []);
});

test("a placeholder product is never recommended", () => {
  const product = mkProduct({ pillar: "recover", placeholder: true });
  const ctx = mkCtx({ products: [product] });
  assert.deepEqual(buildShopRecommendations(ctx, 3), []);
});

// ---------- determinism ----------

test("the recommendation engine is deterministic", () => {
  const products = fourPillarProducts();
  const a = buildShopRecommendations(mkCtx({ products }), 3);
  const b = buildShopRecommendations(mkCtx({ products }), 3);
  assert.deepEqual(a, b);
});
