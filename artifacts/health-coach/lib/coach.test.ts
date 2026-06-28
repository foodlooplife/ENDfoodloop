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
  LifeScoreResult,
  PillarKey,
  PillarResult,
  Product,
  ProductUsageEvent,
  PurchaseEvent,
  ScoreResult,
  SubScore,
  SubScoreKey,
  UserProfile,
} from "./types";
import { buildShopRecommendations, type ShopContext } from "./shopEngine";
import {
  buildCoachContext,
  dailySummary,
  generateCoachResponse,
  explainProductRecommendation,
  suggestedQuestions,
} from "./coach";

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

// ============================================================
// Supplementary Life Score sub-scores in the Coach
// ============================================================

function mkSub(key: SubScoreKey, score: number, summary: string): SubScore {
  return {
    key,
    label: { consistency: "Consistency", social: "Social", lifestyle: "Lifestyle" }[key],
    score,
    summary,
    factors: [
      { key: "f1", label: "Treiber", value: score, weight: 1, detail: `Treiber-Detail ${key}.` },
    ],
  };
}

function mkLife(over: {
  consistency?: number;
  social?: number;
  lifestyle?: number;
} = {}): LifeScoreResult {
  const consistency = mkSub("consistency", over.consistency ?? 50, "Konstanz-Summary.");
  const social = mkSub("social", over.social ?? 50, "Social-Summary.");
  const lifestyle = mkSub("lifestyle", over.lifestyle ?? 50, "Lifestyle-Summary.");
  return {
    date: TODAY,
    total: 60,
    category: "Caution",
    bioTotal: 62,
    consistency,
    social,
    lifestyle,
    components: [],
    deltaVsYesterday: null,
    topComponent: null,
    weakComponent: null,
  };
}

test("Coach explains the Consistency sub-score when asked about a streak", () => {
  const life = mkLife({ consistency: 84 });
  const res = generateCoachResponse(
    "Wie steht es um meinen Streak?",
    mkScore(),
    [],
    [],
    life,
  );
  assert.ok(res.text.includes("Consistency"), "names the Consistency sub-score");
  assert.ok(res.text.includes("84/100"), "reports the actual sub-score value");
  assert.ok(
    res.text.includes("verändert deinen Biological Score nicht"),
    "is explicit that it does not change the score",
  );
});

test("Coach nudges Social toward community/booking when asked", () => {
  const life = mkLife({ social: 32 });
  const res = generateCoachResponse(
    "Wie ist meine Community-Einbindung?",
    mkScore(),
    [],
    [],
    life,
  );
  assert.ok(res.text.includes("Social"));
  assert.ok(/gruppe|partner-session|community/i.test(res.text), "nudges toward a social action");
  assert.ok(res.chips.some((ch) => ch.value === "/discover"), "offers a Connect chip");
});

test("Coach flags an irregular Lifestyle rhythm when asked", () => {
  const life = mkLife({ lifestyle: 38 });
  const res = generateCoachResponse(
    "Wie sieht mein Schlafrhythmus aus?",
    mkScore(),
    [],
    [],
    life,
  );
  assert.ok(res.text.includes("Lifestyle"));
  assert.ok(/rhythmus|zeiten/i.test(res.text), "addresses the rhythm");
});

test("the default lever reply surfaces the weakest sub-score when it is low", () => {
  const life = mkLife({ consistency: 70, social: 28, lifestyle: 65 });
  const res = generateCoachResponse(
    "Was ist heute mein wichtigster Hebel?",
    mkScore(),
    [],
    [],
    life,
  );
  assert.ok(res.text.includes("Begleit-Score"), "appends a supplementary nudge");
  assert.ok(res.text.includes("Social"), "names the weakest sub-score");
  assert.ok(res.text.includes("28/100"));
});

test("no weak-sub nudge is appended when all sub-scores are healthy", () => {
  const life = mkLife({ consistency: 75, social: 72, lifestyle: 80 });
  const res = generateCoachResponse(
    "Was ist heute mein wichtigster Hebel?",
    mkScore(),
    [],
    [],
    life,
  );
  assert.ok(!res.text.includes("Begleit-Score"));
});

test("the Coach ignores sub-scores when no Life Score is supplied (backward compatible)", () => {
  const res = generateCoachResponse("Wie steht es um meinen Streak?", mkScore(), []);
  assert.ok(!res.text.includes("Consistency"), "no sub-score reference without a Life Score");
});

test("the Coach never changes the score while explaining a sub-score", () => {
  const life = mkLife({ consistency: 20 });
  const score = mkScore();
  const before = score.total;
  generateCoachResponse("Wie ist meine Konstanz?", score, [], [], life);
  assert.equal(score.total, before, "the score object is untouched");
});

test("buildCoachContext exposes the supplementary sub-scores read-only", () => {
  const life = mkLife({ consistency: 80, social: 30, lifestyle: 55 });
  const ctx = buildCoachContext(mkScore(), mkProfile(), life);
  assert.ok(ctx.lifeScore, "context carries the Life Score summary");
  assert.equal(ctx.lifeScore?.subScores.length, 3);
  assert.equal(ctx.lifeScore?.weakestSub?.key, "social");
  assert.equal(ctx.lifeScore?.strongestSub?.key, "consistency");
});

test("buildCoachContext omits the Life Score when none is supplied", () => {
  const ctx = buildCoachContext(mkScore(), mkProfile());
  assert.equal(ctx.lifeScore, undefined);
});

// ============================================================
// suggestedQuestions — Life Score awareness
// ============================================================

test("suggestedQuestions without a life score returns the 4 static questions", () => {
  const qs = suggestedQuestions();
  assert.equal(qs.length, 4);
  assert.ok(qs.includes("Was ist heute mein wichtigster Hebel?"));
  assert.ok(qs.includes("Warum ist mein Recovery niedrig?"));
});

test("suggestedQuestions replaces the last question with a streak prompt when Consistency is the weakest low sub-score", () => {
  const life = mkLife({ consistency: 35, social: 70, lifestyle: 65 });
  const qs = suggestedQuestions(life);
  assert.equal(qs.length, 4, "list length stays constant");
  assert.ok(qs.includes("Wie steht es um meinen Streak?"), "includes the consistency question");
  assert.ok(!qs.includes("Warum ist mein Recovery niedrig?"), "replaced the last static entry");
});

test("suggestedQuestions injects community question when Social is the weakest low sub-score", () => {
  const life = mkLife({ consistency: 72, social: 28, lifestyle: 68 });
  const qs = suggestedQuestions(life);
  assert.ok(qs.includes("Wie ist meine Community-Einbindung?"));
});

test("suggestedQuestions injects rhythm question when Lifestyle is the weakest low sub-score", () => {
  const life = mkLife({ consistency: 75, social: 70, lifestyle: 42 });
  const qs = suggestedQuestions(life);
  assert.ok(qs.includes("Wie ist mein Alltag-Rhythmus?"));
});

test("suggestedQuestions returns static list when all sub-scores are healthy (≥60)", () => {
  const life = mkLife({ consistency: 80, social: 65, lifestyle: 70 });
  const qs = suggestedQuestions(life);
  assert.ok(qs.includes("Warum ist mein Recovery niedrig?"), "unchanged last entry");
  assert.ok(!qs.includes("Wie steht es um meinen Streak?"));
  assert.ok(!qs.includes("Wie ist meine Community-Einbindung?"));
  assert.ok(!qs.includes("Wie ist mein Alltag-Rhythmus?"));
});

// ============================================================
// dailySummary — Life Score awareness
// ============================================================

test("dailySummary without a life score produces a clean biological-only sentence", () => {
  const score = mkScore({ pillars: { recover: 40, move: 60, fuel: 60, mind: 60 } });
  const text = dailySummary(score);
  assert.ok(text.includes("50/100"), "includes the total");
  assert.ok(!text.includes("Begleit-Score"), "no sub-score mention without life");
});

test("dailySummary appends a sub-score nudge when the weakest sub-score is below 60", () => {
  const life = mkLife({ consistency: 80, social: 25, lifestyle: 72 });
  const score = mkScore();
  const text = dailySummary(score, life);
  assert.ok(text.includes("Begleit-Score"), "appends the nudge");
  assert.ok(text.includes("Social"), "names the weakest sub-score");
  assert.ok(text.includes("25/100"), "includes the value");
});

test("dailySummary does not append a nudge when all sub-scores are healthy", () => {
  const life = mkLife({ consistency: 75, social: 68, lifestyle: 80 });
  const score = mkScore();
  const text = dailySummary(score, life);
  assert.ok(!text.includes("Begleit-Score"), "no nudge when all subs are ≥60");
});

test("dailySummary with null life is identical to calling without a life score", () => {
  const score = mkScore();
  assert.equal(dailySummary(score, null), dailySummary(score));
});
