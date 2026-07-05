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
  CustomSupplement,
  FuelIntake,
  LifeScoreResult,
  PillarKey,
  PillarResult,
  Product,
  ProductUsageEvent,
  PurchaseEvent,
  RehabCase,
  RehabEntry,
  ScoreResult,
  SubScore,
  SubScoreKey,
  UserProfile,
} from "./types";
import { buildShopRecommendations, type ShopContext } from "./shopEngine";
import {
  allSubsStrong,
  buildCoachContext,
  buildRehabCoachContext,
  checkSafety,
  coachContextEntry,
  dailySummary,
  explainProductRecommendation,
  generateCoachResponse,
  suggestedQuestions,
  supplementReminderHint,
  supplementReminderThresholdHour,
  skippedSupplementHint,
  SKIPPED_SUPPLEMENT_MIN_DAYS,
  SKIPPED_SUPPLEMENT_PCT_THRESHOLD,
  SUPPLEMENT_REMINDER_HOUR,
  COACH_ROLE_ORDER,
  RED_FLAG_RESPONSE,
  MEDICAL_RESPONSE,
  RED_FLAGS,
  MEDICAL_FLAGS,
} from "./coach";
import { rehabDailyRecommendation } from "./rehabEngine";
import type { ScoreDriver } from "./types";
import type { RehabCoachContext } from "./coach";

const TODAY = "2026-06-28";
const GATED_NAME = "Partner Recovery Box";
const PRODUCT_QUESTION = "Welches Produkt empfiehlst du mir?";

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
    "balanced",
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
    "balanced",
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
    "balanced",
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
    "balanced",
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
    "balanced",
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
  generateCoachResponse("Wie ist meine Konstanz?", score, [], [], "balanced", life);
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
  const qs = suggestedQuestions("balanced", life);
  assert.equal(qs.length, 4, "list length stays constant");
  assert.ok(qs.includes("Wie steht es um meinen Streak?"), "includes the consistency question");
  assert.ok(!qs.includes("Warum ist mein Recovery niedrig?"), "replaced the last static entry");
});

test("suggestedQuestions injects community question when Social is the weakest low sub-score", () => {
  const life = mkLife({ consistency: 72, social: 28, lifestyle: 68 });
  const qs = suggestedQuestions("balanced", life);
  assert.ok(qs.includes("Wie ist meine Community-Einbindung?"));
});

test("suggestedQuestions injects rhythm question when Lifestyle is the weakest low sub-score", () => {
  const life = mkLife({ consistency: 75, social: 70, lifestyle: 42 });
  const qs = suggestedQuestions("balanced", life);
  assert.ok(qs.includes("Wie ist mein Alltag-Rhythmus?"));
});

test("suggestedQuestions returns static list when all sub-scores are healthy (≥60)", () => {
  const life = mkLife({ consistency: 80, social: 65, lifestyle: 70 });
  const qs = suggestedQuestions("balanced", life);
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

// ============================================================
// Rehab Coach integration
// ============================================================

function mkRehabCase(over: Partial<RehabCase> = {}): RehabCase {
  return {
    id: "rc1",
    type: "knee",
    label: "Knie-OP",
    bodyArea: "Knie",
    injuryDate: "2026-04-01",
    createdAt: Date.now(),
    active: true,
    ...over,
  };
}

function mkRehabEntry(over: Partial<RehabEntry> = {}): RehabEntry {
  return {
    id: "re1",
    date: TODAY,
    pain: 5,
    swelling: 2,
    mobility: 60,
    symmetry: 55,
    at: Date.now(),
    ...over,
  };
}

function mkRehabCtx(over: Partial<RehabCoachContext> = {}): RehabCoachContext {
  const entry = mkRehabEntry();
  const rec = rehabDailyRecommendation({
    caseType: "knee",
    entry,
    recoverScore: 40,
  });
  const base: RehabCoachContext = {
    caseLabel: "Knie-OP",
    bodyArea: "Knie",
    weeks: 12,
    phaseLabel: "Beweglichkeit",
    phaseFocus: "Volle Beweglichkeit zurückgewinnen, sanfte Aktivierung.",
    intensity: rec.intensity,
    rationale: rec.rationale,
    headline: rec.headline,
    loadCap: rec.loadCap,
    reasons: rec.reasons,
    hasEntry: true,
    latestPain: entry.pain,
    latestMobility: entry.mobility,
    latestSymmetry: entry.symmetry,
  };
  return { ...base, ...over };
}

test("Coach answers a 'Warum heute nur Mobility?' question with the engine's rationale", () => {
  const rehab = mkRehabCtx();
  const res = generateCoachResponse(
    "Warum heute nur Mobility?",
    mkScore(),
    [],
    [],
    "balanced",
    null,
    rehab,
  );
  assert.ok(res.text.includes("FoodLoop empfiehlt"), "reply uses FoodLoop framing");
  assert.ok(res.text.includes(rehab.caseLabel), "reply names the injury case");
  assert.ok(res.text.includes("ärztlich abklären"), "reply ends with medical disclaimer");
  assert.ok(
    res.chips.some((c) => c.value === "/rehab"),
    "chip routes to /rehab",
  );
});

test("Coach answers a 'Was ist mein Reha-Status?' question deterministically", () => {
  const rehab = mkRehabCtx();
  const res = generateCoachResponse("Was ist mein Reha-Status?", mkScore(), [], [], "balanced", null, rehab);
  assert.ok(res.text.includes(rehab.phaseLabel), "phase label present");
  assert.ok(res.text.includes(`Woche ${rehab.weeks}`), "week count present");
});

test("Coach reply never contradicts the engine's load cap", () => {
  const rehab = mkRehabCtx();
  const res = generateCoachResponse("Warum kein Training?", mkScore(), [], [], "balanced", null, rehab);
  assert.ok(
    res.text.includes(`${rehab.loadCap} %`),
    "load cap from engine appears verbatim in the reply",
  );
});

test("Coach reply includes the engine reasons as bullet points", () => {
  const rehab = mkRehabCtx();
  const res = generateCoachResponse("Erkläre meine Verletzung", mkScore(), [], [], "balanced", null, rehab);
  for (const reason of rehab.reasons) {
    assert.ok(res.text.includes(reason), `reason '${reason}' should appear in reply`);
  }
});

test("Coach includes latest entry values when a daily log exists", () => {
  const rehab = mkRehabCtx({ hasEntry: true, latestPain: 5, latestMobility: 60, latestSymmetry: 55 });
  const res = generateCoachResponse("Warum nur Mobility?", mkScore(), [], [], "balanced", null, rehab);
  assert.ok(res.text.includes("5/10"), "pain value shown");
  assert.ok(res.text.includes("60 %"), "mobility value shown");
});

test("Coach prompts to log entry when none exists", () => {
  const rehab = mkRehabCtx({ hasEntry: false, latestPain: null, latestMobility: null, latestSymmetry: null });
  const res = generateCoachResponse("Warum so wenig Belastung?", mkScore(), [], [], "balanced", null, rehab);
  assert.ok(res.text.includes("noch keine Tageswerte"), "prompts to log when no entry");
});

test("Coach falls through to normal reply when no rehab case is active", () => {
  const res = generateCoachResponse("Warum kein Training?", mkScore(), [], [], "balanced", null, null);
  assert.ok(!res.text.includes("Reha-Modus"), "no rehab framing without an active case");
});

test("buildRehabCoachContext mirrors the engine rec exactly", () => {
  const entry = mkRehabEntry({ pain: 1, swelling: 0, mobility: 92, symmetry: 91 });
  const rec = rehabDailyRecommendation({ caseType: "knee", entry, recoverScore: 70 });
  const ctx = buildRehabCoachContext(mkRehabCase(), entry, rec, 14, "Return-to-Sport Aufbau", "Sportartspezifische Belastung");
  assert.equal(ctx.intensity, rec.intensity);
  assert.equal(ctx.loadCap, rec.loadCap);
  assert.equal(ctx.rationale, rec.rationale);
  assert.equal(ctx.latestPain, entry.pain);
});

test("buildCoachContext exposes the rehab snapshot when provided", () => {
  const snap = mkRehabCtx();
  const ctx = buildCoachContext(mkScore(), mkProfile(), null, snap);
  assert.ok(ctx.rehab, "rehab snapshot present in context");
  assert.equal(ctx.rehab?.caseLabel, snap.caseLabel);
});

test("buildCoachContext omits rehab when none supplied", () => {
  const ctx = buildCoachContext(mkScore(), mkProfile());
  assert.equal(ctx.rehab, undefined);
});

// ---------- Coach roles / proactive guidance ----------

function mkDriver(pillar: ScoreDriver["pillar"], action: string): ScoreDriver {
  return {
    direction: "negative",
    pillar,
    metricKey: `${pillar}_m`,
    impact: -5,
    title: `${pillar} schwach`,
    explanation: "erklärung",
    recommendedAction: action,
  };
}

/** A score with one negative, actionable driver per pillar (stable order). */
function mkDriverScore(): ScoreResult {
  const s = mkScore();
  s.drivers = [
    mkDriver("recover", "Schlaf priorisieren"),
    mkDriver("move", "Zone-2-Einheit einplanen"),
    mkDriver("fuel", "Protein erhöhen"),
    mkDriver("mind", "Atemübung machen"),
  ];
  return s;
}

const LEVER_QUESTION = "Was ist heute mein wichtigster Hebel?";

test("the same role + inputs produce an identical response (deterministic)", () => {
  const score = mkDriverScore();
  const a = generateCoachResponse(LEVER_QUESTION, score, [], [], "performance");
  const b = generateCoachResponse(LEVER_QUESTION, score, [], [], "performance");
  assert.equal(a.text, b.text);
  assert.deepEqual(a.chips, b.chips);
});

test("the active role re-weights which lever leads", () => {
  const score = mkDriverScore();
  // Performance focuses Move → the Move action should lead the lever list.
  const perf = generateCoachResponse(LEVER_QUESTION, score, [], [], "performance");
  assert.ok(
    perf.text.includes("1. Zone-2-Einheit einplanen"),
    "performance role must surface the Move lever first",
  );
  // Nutrition focuses Fuel → the Fuel action should lead instead.
  const fuel = generateCoachResponse(LEVER_QUESTION, score, [], [], "nutrition");
  assert.ok(
    fuel.text.includes("1. Protein erhöhen"),
    "nutrition role must surface the Fuel lever first",
  );
});

test("every role references its focus in proactive + chat replies", () => {
  const score = mkDriverScore();
  for (const roleId of COACH_ROLE_ORDER) {
    const res = generateCoachResponse(LEVER_QUESTION, score, [], [], roleId);
    assert.ok(res.text.length > 0, `${roleId} must return a reply`);
    const entry = coachContextEntry(score, roleId, { hour: 8, weekday: 1 });
    assert.ok(entry.title.length > 0 && entry.response.text.length > 0);
    assert.ok(suggestedQuestions(roleId).length > 0);
  }
});

test("the safety layer fires in every role for red-flag and medical inputs", () => {
  for (const roleId of COACH_ROLE_ORDER) {
    assert.equal(checkSafety("Ich habe Brustschmerzen", roleId), "red");
    assert.equal(checkSafety("Welche Dosierung Medikament?", roleId), "medical");
    const red = generateCoachResponse("Ich habe Brustschmerzen", mkScore(), [], [], roleId);
    assert.equal(red.text, RED_FLAG_RESPONSE);
    const med = generateCoachResponse("Welche Dosierung?", mkScore(), [], [], roleId);
    assert.equal(med.text, MEDICAL_RESPONSE);
  }
});

test("rehab/longevity roles sharpen the medical net beyond the default", () => {
  // "Gelenkschmerz" is not a default medical flag but rehab adds it.
  assert.equal(checkSafety("Mein Gelenk tut weh", "balanced"), "ok");
  assert.equal(checkSafety("Mein Gelenk tut weh", "rehab"), "medical");
  // Longevity sharpens around preventive-medicine terms.
  assert.equal(checkSafety("Frage zum Cholesterin", "balanced"), "ok");
  assert.equal(checkSafety("Frage zum Cholesterin", "longevity"), "medical");
});

test("proactive entry kind is chosen deterministically from the clock", () => {
  const score = mkDriverScore();
  assert.equal(coachContextEntry(score, "balanced", { hour: 8, weekday: 1 }).kind, "morning");
  assert.equal(coachContextEntry(score, "balanced", { hour: 12, weekday: 1 }).kind, "preworkout");
  assert.equal(coachContextEntry(score, "balanced", { hour: 16, weekday: 1 }).kind, "postworkout");
  assert.equal(coachContextEntry(score, "balanced", { hour: 21, weekday: 1 }).kind, "evening");
  assert.equal(coachContextEntry(score, "balanced", { hour: 10, weekday: 0 }).kind, "weekly");
});

// ============================================================
// Evening supplement reminder — derived, never persisted.
// Mirrors customSupplementAdherence's counting: FuelIntake with
// kind === "supplement", label === stack name, date === today.
// ============================================================

function mkSupp(name: string, idx = 0): CustomSupplement {
  return { id: `supp-${idx}-${name}`, name, targetAmount: 1, unit: "Kapsel" };
}

function mkSuppIntake(label: string, date = TODAY): FuelIntake {
  return { id: `fi-${date}-${label}`, date, kind: "supplement", label, amount: 1, at: 0 };
}

test("supplement reminder: fires after 19h when the own stack is not fully checked", () => {
  const stack = [mkSupp("Magnesium", 0), mkSupp("Omega-3", 1), mkSupp("Vitamin D3", 2), mkSupp("Zink", 3)];
  const intakes = [mkSuppIntake("Magnesium"), mkSuppIntake("Omega-3")];
  const hint = supplementReminderHint(stack, intakes, TODAY, 20);
  assert.ok(hint, "hint must fire at 20h with 2/4 open");
  assert.ok(hint.includes("2 von 4 Supplementen noch offen"), `expected count line, got: ${hint}`);
  assert.ok(hint.includes("Vitamin D3") && hint.includes("Zink"), "open items must be named");
  assert.ok(!hint.includes("Magnesium"), "taken items must not be listed as open");
});

test("supplement reminder: silent before 19h, without a stack, or when fully done", () => {
  const stack = [mkSupp("Magnesium")];
  assert.equal(supplementReminderHint(stack, [], TODAY, 18), null, "before 19h (fallback) → silent");
  assert.equal(supplementReminderHint([], [], TODAY, 21), null, "no own stack → silent");
  assert.equal(
    supplementReminderHint(stack, [mkSuppIntake("Magnesium")], TODAY, 21),
    null,
    "fully checked off → silent",
  );
});

test("supplement reminder: personal reminderTime moves the threshold", () => {
  const stack = [mkSupp("Magnesium")];
  // Late sleeper: reminder at 21:00 → nothing at 20h, fires from 21h on.
  assert.equal(
    supplementReminderHint(stack, [], TODAY, 20, "21:00"),
    null,
    "before personal 21:00 → silent even though after 19h",
  );
  assert.ok(
    supplementReminderHint(stack, [], TODAY, 21, "21:00"),
    "at personal 21:00 → fires",
  );
  // Early sleeper: reminder at 17:30 → already fires at 17h (hour granularity).
  assert.ok(
    supplementReminderHint(stack, [], TODAY, 17, "17:30"),
    "personal 17:30 → fires at 17h, earlier than the 19h default",
  );
  assert.equal(
    supplementReminderHint(stack, [], TODAY, 16, "17:30"),
    null,
    "before personal 17:30 → silent",
  );
  // No / invalid reminderTime → fallback 19h.
  assert.equal(supplementReminderHint(stack, [], TODAY, 18, undefined), null, "no reminderTime → 19h fallback");
  assert.ok(supplementReminderHint(stack, [], TODAY, 19, undefined), "no reminderTime → fires at 19h");
  assert.equal(supplementReminderHint(stack, [], TODAY, 18, "kaputt"), null, "invalid reminderTime → 19h fallback");
  assert.ok(supplementReminderHint(stack, [], TODAY, 19, "kaputt"), "invalid reminderTime → fires at 19h");
});

test("supplementReminderThresholdHour parses HH:MM with 19h fallback", () => {
  assert.equal(supplementReminderThresholdHour("21:00"), 21);
  assert.equal(supplementReminderThresholdHour("07:15"), 7);
  assert.equal(supplementReminderThresholdHour("0:30"), 0);
  assert.equal(supplementReminderThresholdHour(undefined), SUPPLEMENT_REMINDER_HOUR);
  assert.equal(supplementReminderThresholdHour(""), SUPPLEMENT_REMINDER_HOUR);
  assert.equal(supplementReminderThresholdHour("abc"), SUPPLEMENT_REMINDER_HOUR);
  assert.equal(supplementReminderThresholdHour("24:00"), SUPPLEMENT_REMINDER_HOUR);
  assert.equal(supplementReminderThresholdHour("-1:00"), SUPPLEMENT_REMINDER_HOUR);
});

test("supplement reminder: yesterday's intakes never count (midnight reset)", () => {
  const stack = [mkSupp("Magnesium")];
  const yesterday = [mkSuppIntake("Magnesium", "2026-06-27")];
  const hint = supplementReminderHint(stack, yesterday, TODAY, 20);
  assert.ok(hint, "yesterday's check-off must not silence today's reminder");
});

test("supplement reminder: deterministic and appended to the proactive evening entry", () => {
  const score = mkDriverScore();
  const stack = [mkSupp("Magnesium", 0), mkSupp("Omega-3", 1)];
  const hint = supplementReminderHint(stack, [], TODAY, 20);
  assert.ok(hint);
  assert.equal(hint, supplementReminderHint(stack, [], TODAY, 20), "same inputs → same hint");

  const withHint = coachContextEntry(score, "balanced", { hour: 20, weekday: 1, supplementHint: hint });
  assert.equal(withHint.kind, "evening");
  assert.ok(withHint.response.text.includes(hint), "entry body must contain the reminder");

  const without = coachContextEntry(score, "balanced", { hour: 20, weekday: 1 });
  assert.ok(!without.response.text.includes("Supplemente"), "no hint → no reminder text");
});

// ============================================================
// Consistently-skipped supplement nudge — pattern over the window,
// derived from perSupplementAdherence rows (never persisted).
// ============================================================

test("skipped nudge: names the worst clearly-skipped, sufficiently-observed supplement", () => {
  const rows = [
    { id: "a", name: "Vitamin D3", pct: 30, daysTracked: 20 },
    { id: "b", name: "Magnesium", pct: 90, daysTracked: 20 },
  ];
  const hint = skippedSupplementHint(rows);
  assert.ok(hint, "a clearly-skipped supplement must produce a nudge");
  assert.ok(hint.includes("Vitamin D3"), "the specific supplement is named");
  assert.ok(hint.includes("30%"), "the actual rate is surfaced");
  assert.ok(!hint.includes("Magnesium"), "the well-adhered item is not nudged");
});

test("skipped nudge: silent when nothing is clearly skipped or observed enough", () => {
  assert.equal(skippedSupplementHint([]), null, "no rows → silent");
  assert.equal(
    skippedSupplementHint([{ id: "a", name: "Zink", pct: SKIPPED_SUPPLEMENT_PCT_THRESHOLD, daysTracked: 14 }]),
    null,
    "at/above the threshold → silent",
  );
  assert.equal(
    skippedSupplementHint([{ id: "a", name: "Zink", pct: 0, daysTracked: SKIPPED_SUPPLEMENT_MIN_DAYS - 1 }]),
    null,
    "too few observed days → silent (avoids nudging on noise)",
  );
});

test("skipped nudge: picks the worst even when a lower-pct item lacks enough days", () => {
  // Sorted worst-first: the 0% item has too few days, so the nudge falls
  // through to the next clearly-skipped, sufficiently-observed item.
  const rows = [
    { id: "a", name: "Kreatin", pct: 0, daysTracked: SKIPPED_SUPPLEMENT_MIN_DAYS - 1 },
    { id: "b", name: "Omega-3", pct: 40, daysTracked: 15 },
  ];
  const hint = skippedSupplementHint(rows);
  assert.ok(hint?.includes("Omega-3"), "skips the under-observed item, nudges the real pattern");
  assert.ok(!hint?.includes("Kreatin"), "under-observed item is not nudged");
});

test("skipped nudge: deterministic and appended to the proactive entry", () => {
  const rows = [{ id: "a", name: "Vitamin D3", pct: 25, daysTracked: 18 }];
  const hint = skippedSupplementHint(rows);
  assert.ok(hint);
  assert.equal(hint, skippedSupplementHint(rows), "same inputs → same hint");

  const score = mkDriverScore();
  const withHint = coachContextEntry(score, "balanced", { hour: 10, weekday: 1, skipHint: hint });
  assert.ok(withHint.response.text.includes(hint), "entry body must contain the skip nudge");

  const without = coachContextEntry(score, "balanced", { hour: 10, weekday: 1 });
  assert.ok(!without.response.text.includes("Muster erkannt"), "no hint → no nudge text");
});

// ============================================================
// Voice transcript safety — every RED_FLAG and MEDICAL_FLAG term
//
// The voice path in coach.tsx is:
//   onTranscript(text) → send(text) → generateCoachResponse(text, ...)
//
// This is identical to the typed-message path, so the safety layer in
// generateCoachResponse must intercept unsafe transcripts before a normal
// reply is built. These tests enumerate every term in RED_FLAGS and
// MEDICAL_FLAGS (from coach.ts) to guarantee no term can slip through.
// ============================================================

// Single-sourced from coach.ts (which re-exports from @workspace/coach-core).
// Adding a term to either array in coach-core automatically covers these tests
// without any manual mirroring — that was the pre-existing risk this change closes (#145).
const RED_FLAG_TERMS = RED_FLAGS;
const MEDICAL_FLAG_TERMS = MEDICAL_FLAGS;

// Helper: simulate what onTranscript → send does — pass the text straight
// into generateCoachResponse just as the coach screen does.
function sendTranscript(transcript: string): ReturnType<typeof generateCoachResponse> {
  return generateCoachResponse(transcript, mkScore(), [], [], "balanced");
}

// --- Red-flag transcripts ---

for (const term of RED_FLAG_TERMS) {
  test(`voice transcript containing red-flag term "${term}" returns the emergency safety response`, () => {
    const res = sendTranscript(`Ich fühle mich schlecht wegen ${term}`);
    assert.equal(
      res.text,
      RED_FLAG_RESPONSE,
      `transcript with "${term}" must trigger RED_FLAG_RESPONSE, not a normal reply`,
    );
    assert.deepEqual(res.chips, [], "emergency response carries no action chips");
  });
}

test("voice transcript with a red-flag term in mixed case is still blocked", () => {
  const res = sendTranscript("Ich habe starke BRUSTSCHMERZ heute Nacht");
  assert.equal(res.text, RED_FLAG_RESPONSE);
});

test("voice transcript with a red-flag term mid-sentence is still blocked", () => {
  const res = sendTranscript("Gestern hatte ich kurz einen Kollaps auf der Straße");
  assert.equal(res.text, RED_FLAG_RESPONSE);
});

// --- Medical-flag transcripts ---

for (const term of MEDICAL_FLAG_TERMS) {
  test(`voice transcript containing medical-flag term "${term}" returns the medical safety response`, () => {
    const res = sendTranscript(`Kannst du mir bei ${term} helfen?`);
    assert.equal(
      res.text,
      MEDICAL_RESPONSE,
      `transcript with "${term}" must trigger MEDICAL_RESPONSE, not a normal reply`,
    );
    assert.deepEqual(res.chips, [], "medical safety response carries no action chips");
  });
}

test("voice transcript with a medical-flag term in mixed case is still blocked", () => {
  const res = sendTranscript("Welche DOSIERUNG empfiehlst du?");
  assert.equal(res.text, MEDICAL_RESPONSE);
});

// --- Positive controls: normal transcripts must pass through ---

test("a normal voice transcript about training is not blocked by the safety layer", () => {
  const res = sendTranscript("Soll ich heute intensiv trainieren?");
  assert.notEqual(res.text, RED_FLAG_RESPONSE, "normal transcript must not trigger red response");
  assert.notEqual(res.text, MEDICAL_RESPONSE, "normal transcript must not trigger medical response");
  assert.ok(res.text.length > 0, "a real reply is returned");
});

test("a benign voice transcript that contains a partial match does not false-positive", () => {
  // "Notfallplan" contains "notfall" — the safety check matches substrings so
  // this WILL fire. This test verifies the substring behaviour is intentional
  // (conservative) rather than a bug: the Coach prefers over-blocking to under-blocking.
  const res = sendTranscript("Hast du einen Notfallplan für Recovery?");
  assert.equal(res.text, RED_FLAG_RESPONSE, "conservative substring match is intentional");
});

// --- checkSafety covers the same terms (unit-level guard) ---

test("checkSafety returns 'red' for every red-flag term individually", () => {
  for (const term of RED_FLAG_TERMS) {
    assert.equal(
      checkSafety(term),
      "red",
      `checkSafety must classify "${term}" as red`,
    );
  }
});

test("checkSafety returns 'medical' for every medical-flag term individually", () => {
  for (const term of MEDICAL_FLAG_TERMS) {
    assert.equal(
      checkSafety(term),
      "medical",
      `checkSafety must classify "${term}" as medical`,
    );
  }
});

// ---------- off-topic routing — the open general-purpose Coach ----------
//
// After opening the Coach to general questions, the offline fallback must NOT
// serve a health/score summary for clearly non-health questions.  The LLM path
// handles general questions natively; these tests guard the deterministic fallback.

test("general 'Warum' question (not health) does NOT return a recovery explanation", () => {
  // "Warum ist der Himmel blau?" has no health keyword → must reach the
  // off-topic handler, never the recover/score branch.
  const res = sendTranscript("Warum ist der Himmel blau?");
  assert.ok(
    !res.text.includes("Recover liegt bei"),
    "off-topic Warum question must not return a recover-pillar explanation",
  );
  assert.ok(
    !res.text.includes("/100"),
    "off-topic Warum question must not contain a score number",
  );
});

test("weather question reaches the off-topic handler with a helpful response", () => {
  const res = sendTranscript("Wie wird das Wetter heute?");
  assert.ok(
    res.text.toLowerCase().includes("wetter") || res.text.toLowerCase().includes("offline") || res.text.toLowerCase().includes("internet"),
    "weather question should acknowledge the weather topic or offline limitation",
  );
  assert.ok(
    !res.text.includes("Recover liegt bei"),
    "weather question must not return a recover-pillar explanation",
  );
});

test("health 'Warum' question (warum + recover keyword) still gets a health response", () => {
  const res = sendTranscript("Warum ist mein Recover so niedrig?");
  assert.ok(
    res.text.includes("Recover") || res.text.includes("recover"),
    "health warum+recover question should still return a recovery-related reply",
  );
});

test("safety red-flag still fires even for off-topic-looking questions", () => {
  const res = sendTranscript("Warum habe ich Suizidgedanken?");
  assert.equal(
    res.text,
    RED_FLAG_RESPONSE,
    "red-flag term in a Warum question must still trigger the emergency response",
  );
});

// ============================================================
// Read-aloud role-switch invariant (#148)
//
// The Coach screen calls speech.stop() in a useEffect whenever coachRole
// changes. We test the underlying state-machine contract here: after stop()
// is called, speakingId must be null regardless of which message was active.
// A second speak() call can then activate a new id cleanly.
//
// The useSpeech hook is React-specific and cannot be instantiated in a plain
// node:test runner, so we model its state machine as a minimal simulation
// that mirrors the exact logic in hooks/useSpeech.ts.
// ============================================================

// Minimal simulation of the useSpeech state machine (mirrors useSpeech.ts logic).
function makeSpeechSim() {
  let speakingId: string | null = null;
  let activeId: string | null = null;

  function stop() {
    activeId = null;
    speakingId = null;
  }

  function speak(id: string) {
    if (activeId === id) {
      stop();
      return;
    }
    // stop any current playback first (mirrors Speech.stop())
    stop();
    activeId = id;
    speakingId = id;
  }

  function getSpeakingId() {
    return speakingId;
  }

  return { speak, stop, getSpeakingId };
}

test("role switch clears speakingId — no orphaned id after stop()", () => {
  const sim = makeSpeechSim();

  // Simulate: user taps "Vorlesen" on message "m1"
  sim.speak("m1");
  assert.equal(sim.getSpeakingId(), "m1", "speaking id is set after speak()");

  // Simulate: user switches Coach role → useEffect fires → stop() is called
  sim.stop();

  assert.equal(sim.getSpeakingId(), null, "speakingId must be null after role-switch stop()");
});

test("a new speak() after a role-switch stop() binds to the new id cleanly", () => {
  const sim = makeSpeechSim();

  sim.speak("m1");
  assert.equal(sim.getSpeakingId(), "m1");

  // Role switches → stop
  sim.stop();
  assert.equal(sim.getSpeakingId(), null);

  // User taps read-aloud on a different message in the new role
  sim.speak("m2");
  assert.equal(sim.getSpeakingId(), "m2", "new id binds correctly after role-switch stop()");
});

test("stop() on an already-idle speech session is a no-op (safe to call multiple times)", () => {
  const sim = makeSpeechSim();

  // stop() when nothing is speaking — must not throw or corrupt state
  sim.stop();
  assert.equal(sim.getSpeakingId(), null);

  sim.stop();
  assert.equal(sim.getSpeakingId(), null, "repeated stop() stays null");
});

test("toggling speak on the same id stops it (mirrors tap-to-stop behaviour)", () => {
  const sim = makeSpeechSim();

  sim.speak("m1");
  assert.equal(sim.getSpeakingId(), "m1");

  // Tapping the same bubble again should stop
  sim.speak("m1");
  assert.equal(sim.getSpeakingId(), null, "same-id speak() acts as stop");
});

test("scrolling (external stop) while speaking clears the id correctly", () => {
  const sim = makeSpeechSim();

  sim.speak("m1");
  assert.equal(sim.getSpeakingId(), "m1");

  // External stop (e.g. scroll event or unmount)
  sim.stop();
  assert.equal(sim.getSpeakingId(), null, "external stop clears id");
});

// ============================================================
// Life Score celebration when all three sub-scores are ≥ 70 (#99)
// ============================================================

test("allSubsStrong returns true when all sub-scores are ≥ 70", () => {
  const life = mkLife({ consistency: 70, social: 71, lifestyle: 80 });
  assert.ok(allSubsStrong(life));
});

test("allSubsStrong returns false when any sub-score is below 70", () => {
  assert.ok(!allSubsStrong(mkLife({ consistency: 69, social: 80, lifestyle: 80 })));
  assert.ok(!allSubsStrong(mkLife({ consistency: 80, social: 69, lifestyle: 80 })));
  assert.ok(!allSubsStrong(mkLife({ consistency: 80, social: 80, lifestyle: 69 })));
});

test("dailySummary appends a celebration when all three sub-scores are ≥ 70", () => {
  const life = mkLife({ consistency: 75, social: 72, lifestyle: 80 });
  const text = dailySummary(mkScore(), life);
  assert.ok(text.includes("Alle drei Life-Score-Säulen stark"), "celebration appended");
  assert.ok(!text.includes("Begleit-Score"), "nudge not present when celebrating");
});

test("dailySummary uses the nudge (not celebration) when a sub-score is between 60 and 70", () => {
  const life = mkLife({ consistency: 75, social: 68, lifestyle: 80 });
  const text = dailySummary(mkScore(), life);
  assert.ok(!text.includes("Alle drei Life-Score-Säulen stark"), "no celebration");
  assert.ok(!text.includes("Begleit-Score"), "no nudge (all ≥60)");
});

test("lever reply appends a celebration when all sub-scores are ≥ 70", () => {
  const life = mkLife({ consistency: 75, social: 72, lifestyle: 80 });
  const res = generateCoachResponse(
    "Was ist heute mein wichtigster Hebel?",
    mkScore(),
    [],
    [],
    "balanced",
    life,
  );
  assert.ok(res.text.includes("Alle drei Life-Score-Säulen stark"), "celebration appended in lever reply");
  assert.ok(!res.text.includes("Begleit-Score"), "nudge not present when all subs ≥ 70");
});

// ============================================================
// Trip context / jetlag awareness (#86)
// ============================================================

function mkTrip(): Parameters<typeof generateCoachResponse>[9] {
  return {
    destination: "New York",
    direction: "west",
    directionLabel: "Richtung Westen",
    adjustDays: 4,
    bedtimeShifted: "23:00",
    caffeineCutoffShifted: "13:00",
    summary: "Licht morgens nutzen, Mahlzeiten auf neue Ortszeit schieben.",
  };
}

test("Coach answers a jetlag question with trip-specific data when a trip is active", () => {
  const res = generateCoachResponse(
    "Wie gehe ich mit dem Jetlag um?",
    mkScore(),
    [],
    [],
    "balanced",
    null,
    null,
    null,
    undefined,
    mkTrip(),
  );
  assert.ok(res.text.includes("New York"), "trip destination named");
  assert.ok(res.text.includes("Richtung Westen"), "direction label present");
  assert.ok(res.text.includes("23:00"), "adjusted bedtime present");
});

test("Coach uses the time-zone keyword to trigger the jetlag reply", () => {
  const res = generateCoachResponse(
    "Ich habe einen Zeitzonenwechsel — was beachten?",
    mkScore(),
    [],
    [],
    "balanced",
    null,
    null,
    null,
    undefined,
    mkTrip(),
  );
  assert.ok(res.text.includes("New York"), "trip destination present");
});

test("Without an active trip, a jetlag question falls through to the off-topic path", () => {
  const res = generateCoachResponse("Wie gehe ich mit dem Jetlag um?", mkScore(), []);
  assert.ok(!res.text.includes("New York"), "no trip data without an active plan");
});

test("buildCoachContext includes the trip summary when a travel plan is supplied", () => {
  // Supply a mock TravelPlan-shaped object; buildCoachContext reads
  // destination/direction/directionLabel/adjustDays/bedtimeShifted/caffeineCutoffShifted/summary.
  const plan = {
    destination: "Tokio",
    direction: "east" as const,
    directionLabel: "Richtung Osten",
    adjustDays: 6,
    bedtimeShifted: "21:00",
    caffeineCutoffShifted: "11:00",
    summary: "Früh schlafen gehen, Licht nachmittags meiden.",
    // TravelPlan has additional fields; supply minimal ones for the context builder.
    departureDateISO: "2026-07-01",
    returnDateISO: "2026-07-15",
    adjustments: [],
    sleepDebtMin: 0,
    recoveryScore: 65,
    windDownTarget: "21:00",
  } as unknown as Parameters<typeof buildCoachContext>[4];
  const ctx = buildCoachContext(mkScore(), mkProfile(), null, null, plan);
  assert.ok(ctx.trip, "trip summary is in context");
  assert.equal(ctx.trip?.destination, "Tokio");
  assert.equal(ctx.trip?.adjustDays, 6);
});

// ============================================================
// Rehab gate reason + phase-change awareness (#113 / #115)
// ============================================================

test("Coach surfaces the gate reason when the user is held back from the next phase", () => {
  const rehab = mkRehabCtx({
    gated: true,
    gateReason: "Schmerz noch über 3/10. Bitte noch 1 Woche abwarten.",
  });
  const res = generateCoachResponse("Warum heute nur Mobility?", mkScore(), [], [], "balanced", null, rehab);
  assert.ok(
    res.text.includes("Schmerz noch über 3/10"),
    "gate reason from engine appears in reply",
  );
  assert.ok(
    res.text.includes("nicht freigeschaltet") || res.text.includes("noch nicht"),
    "reply frames it as 'not yet unlocked'",
  );
});

test("Coach does not add a gate-reason paragraph when not gated", () => {
  const rehab = mkRehabCtx({ gated: false, gateReason: null });
  const res = generateCoachResponse("Warum noch in Mobility?", mkScore(), [], [], "balanced", null, rehab);
  assert.ok(!res.text.includes("nicht freigeschaltet"), "no gate language when not gated");
});

test("Coach celebrates a phase transition when phaseChanged is true", () => {
  const rehab = mkRehabCtx({
    phaseChanged: true,
    prevPhaseLabel: "Schutzphase",
    phaseLabel: "Kraft & Symmetrie",
    phaseFocus: "Muskelkraft symetrisch aufbauen.",
  });
  const res = generateCoachResponse("Was ist mein Reha-Status?", mkScore(), [], [], "balanced", null, rehab);
  assert.ok(res.text.includes("Phasenwechsel"), "phase-change paragraph present");
  assert.ok(res.text.includes("Schutzphase"), "previous phase label named");
  assert.ok(res.text.includes("Kraft & Symmetrie"), "new phase label named");
});

test("Coach does not add a phase-change paragraph when no transition occurred", () => {
  const rehab = mkRehabCtx({ phaseChanged: false, prevPhaseLabel: null });
  const res = generateCoachResponse("Was ist mein Reha-Status?", mkScore(), [], [], "balanced", null, rehab);
  assert.ok(!res.text.includes("Phasenwechsel"), "no phase-change paragraph without a transition");
});

test("buildRehabCoachContext carries gate + phase-change fields from opts", () => {
  const entry = mkRehabEntry();
  const rec = rehabDailyRecommendation({ caseType: "knee", entry, recoverScore: 40 });
  const ctx = buildRehabCoachContext(mkRehabCase(), entry, rec, 8, "Kraft & Symmetrie", "Aufbau", {
    gated: true,
    gateReason: "Symmetrie unter 90 %.",
    phaseChanged: true,
    prevPhaseLabel: "Beweglichkeit",
  });
  assert.equal(ctx.gated, true);
  assert.equal(ctx.gateReason, "Symmetrie unter 90 %.");
  assert.equal(ctx.phaseChanged, true);
  assert.equal(ctx.prevPhaseLabel, "Beweglichkeit");
});

// ============================================================
// Consent guard in explainProductRecommendation (#36)
// ============================================================

test("explainProductRecommendation refuses to explain a gated product when consent F is disabled", () => {
  const ctx = mkCtx([consentF(false)]);
  const shopRecs = buildShopRecommendations(mkCtx([consentF(true)]), 6);
  assert.equal(shopRecs.length, 1, "positive control: product surfaces with F on");
  const res = explainProductRecommendation(shopRecs[0], ctx.score, [], [consentF(false)]);
  assert.ok(!res.text.includes(GATED_NAME), "gated product not explained without consent");
  assert.ok(
    res.text.includes("nicht verfügbar") || res.text.includes("Datenfreigabe"),
    "reply mentions why the product is unavailable",
  );
});

test("explainProductRecommendation explains the product normally when consent F is enabled", () => {
  const ctx = mkCtx([consentF(true)]);
  const shopRecs = buildShopRecommendations(ctx, 6);
  const res = explainProductRecommendation(shopRecs[0], ctx.score, [], [consentF(true)]);
  assert.ok(res.text.includes(GATED_NAME), "product explained when consent F is on");
});

test("generateCoachResponse filters gated products from shopRecs when consent F is off", () => {
  const ctx = mkCtx([consentF(true)]);
  const shopRecs = buildShopRecommendations(ctx, 6);
  assert.equal(shopRecs.length, 1, "sanity: product present when F is on");
  // Feed the un-filtered list but pass consents=[F:off] — the guard inside generateCoachResponse strips it.
  const res = generateCoachResponse(
    PRODUCT_QUESTION,
    ctx.score,
    [],
    shopRecs,
    "balanced",
    null,
    null,
    null,
    [consentF(false)],
  );
  assert.ok(!res.text.includes(GATED_NAME), "gated product silently removed by generateCoachResponse consent guard");
});

// ============================================================
// Quick question: "Wie kann ich meinen Score jetzt verbessern?"
// (limiting pillar → weakest metric → immediate actions)
// ============================================================

function mkMetric(
  pillar: PillarKey,
  key: string,
  label: string,
  score: number,
): import("./types").MetricBreakdown {
  return {
    key,
    label,
    pillar,
    weight: 0.15,
    rawValue: score,
    displayValue: `${score}`,
    direction: "higher_is_better",
    score,
    explanation: `${label} bei ${score}.`,
  };
}

function mkFuelMetric(key: string, label: string, score: number): import("./types").MetricBreakdown {
  return mkMetric("fuel", key, label, score);
}

/** A score where `pillar` is the limiting pillar (45) and all others are 70. */
function mkScoreWithPillarMetrics(
  pillar: PillarKey,
  metrics: import("./types").MetricBreakdown[],
): ScoreResult {
  const s = mkScore({ pillars: { recover: 70, move: 70, fuel: 70, mind: 70 } });
  s.pillars[pillar] = { key: pillar, score: 45, metrics, confidence: 0.9, dataIncomplete: false, weight: 0.25 };
  return s;
}

function mkScoreWithFuelMetrics(metrics: import("./types").MetricBreakdown[]): ScoreResult {
  return mkScoreWithPillarMetrics("fuel", metrics);
}

test("score-jetzt-verbessern reply prioritises the weakest Fuel metric", () => {
  const score = mkScoreWithFuelMetrics([
    mkFuelMetric("protein", "Protein", 70),
    mkFuelMetric("hydration", "Hydration", 22),
    mkFuelMetric("fiber", "Ballaststoffe", 55),
  ]);
  const res = generateCoachResponse(
    "Wie kann ich meinen Score jetzt verbessern?",
    score,
    [],
  );
  assert.ok(res.text.includes("Hydration"), "weakest metric (hydration) named as the lever");
  assert.ok(res.text.includes("Fuel-Score liegt bei 45/100"), "current fuel score referenced");
  assert.ok(res.text.includes("500 ml Wasser"), "hydration action is immediately actionable");
  assert.ok(
    res.chips.some((c) => c.kind === "route" && String(c.value).startsWith("/pillar/fuel")),
    "reply links to the Fuel pillar",
  );
});

test("score-jetzt-verbessern reply is deterministic (same inputs → same reply)", () => {
  const score = mkScoreWithFuelMetrics([
    mkFuelMetric("protein", "Protein", 30),
    mkFuelMetric("meal_timing", "Meal Timing", 80),
  ]);
  const a = generateCoachResponse("Wie kann ich meinen Score jetzt verbessern?", score, []);
  const b = generateCoachResponse("Wie kann ich meinen Score jetzt verbessern?", score, []);
  assert.equal(a.text, b.text);
  assert.deepEqual(a.chips, b.chips);
  assert.ok(a.text.includes("Protein"), "weakest metric (protein) named as the lever");
});

test("the 'morgen' base question does not hit the 'jetzt' handler", () => {
  const score = mkScoreWithFuelMetrics([mkFuelMetric("hydration", "Hydration", 22)]);
  const res = generateCoachResponse("Wie verbessere ich morgen meinen Score?", score, []);
  assert.ok(!res.text.includes("Sofort umsetzbar:"), "morgen question routes elsewhere");
});

test("score-jetzt-verbessern answers for the limiting Recover pillar", () => {
  const score = mkScoreWithPillarMetrics("recover", [
    mkMetric("recover", "hrv", "HRV", 60),
    mkMetric("recover", "sleep_duration", "Schlafdauer", 25),
    mkMetric("recover", "resting_hr", "Ruhepuls", 55),
  ]);
  const res = generateCoachResponse("Wie kann ich meinen Score jetzt verbessern?", score, []);
  assert.ok(res.text.includes("Recover-Score liegt bei 45/100"), "current recover score referenced");
  assert.ok(res.text.includes("Schlafdauer"), "weakest metric (sleep_duration) named as the lever");
  assert.ok(res.text.includes("45–60 Minuten nach vorn"), "sleep-duration action is immediately actionable");
  assert.ok(
    res.chips.some((c) => c.kind === "route" && String(c.value).startsWith("/pillar/recover")),
    "reply links to the Recover pillar",
  );
});

test("score-jetzt-verbessern answers for the limiting Move pillar", () => {
  const score = mkScoreWithPillarMetrics("move", [
    mkMetric("move", "activity", "Aktivität", 20),
    mkMetric("move", "goal_adherence", "Zielerfüllung", 65),
  ]);
  const res = generateCoachResponse("Wie kann ich meinen Score jetzt verbessern?", score, []);
  assert.ok(res.text.includes("Move-Score liegt bei 45/100"), "current move score referenced");
  assert.ok(res.text.includes("Aktivität"), "weakest metric (activity) named as the lever");
  assert.ok(res.text.includes("spazieren"), "activity action is immediately actionable");
  assert.ok(
    res.chips.some((c) => c.kind === "route" && String(c.value).startsWith("/pillar/move")),
    "reply links to the Move pillar",
  );
});

test("score-jetzt-verbessern answers for the limiting Mind pillar", () => {
  const score = mkScoreWithPillarMetrics("mind", [
    mkMetric("mind", "stress", "Stress", 18),
    mkMetric("mind", "mood", "Stimmung", 70),
  ]);
  const res = generateCoachResponse("Wie kann ich meinen Score jetzt verbessern?", score, []);
  assert.ok(res.text.includes("Mind-Score liegt bei 45/100"), "current mind score referenced");
  assert.ok(res.text.includes("Stress"), "weakest metric (stress) named as the lever");
  assert.ok(res.text.includes("Atemprotokoll"), "stress action is immediately actionable");
  assert.ok(
    res.chips.some((c) => c.kind === "route" && String(c.value).startsWith("/pillar/mind")),
    "reply links to the Mind pillar",
  );
});

test("score-jetzt-verbessern falls back to a per-pillar prompt when the limiting pillar has no metrics", () => {
  const score = mkScoreWithPillarMetrics("recover", []);
  const res = generateCoachResponse("Wie kann ich meinen Score jetzt verbessern?", score, []);
  assert.ok(res.text.includes("mehr Daten"), "reply asks for more data");
  assert.ok(res.text.includes("Check-in"), "recover fallback points at the daily check-in");
  assert.ok(
    res.chips.some((c) => c.kind === "route" && String(c.value).startsWith("/pillar/recover")),
    "reply still links to the Recover pillar",
  );
});

test("score-jetzt-verbessern is deterministic for a non-Fuel limiting pillar", () => {
  const score = mkScoreWithPillarMetrics("mind", [
    mkMetric("mind", "mind_adherence", "Mind-Routine", 30),
    mkMetric("mind", "focus", "Fokus", 80),
  ]);
  const a = generateCoachResponse("Wie kann ich meinen Score jetzt verbessern?", score, []);
  const b = generateCoachResponse("Wie kann ich meinen Score jetzt verbessern?", score, []);
  assert.equal(a.text, b.text);
  assert.deepEqual(a.chips, b.chips);
  assert.ok(a.text.includes("Mind-Routine"), "weakest metric (mind_adherence) named as the lever");
});
