// FoodLoop Shop Recommendation Engine — deterministic Score-to-Cart ranking.
//
// priority = pillarImpact × confidence × userGoalFit × actionability
//          × evidenceTier × affordability × nonSpamFactor × feedbackFit × restraint
//
// Every recommendation is explainable (trigger metric, reason, strength,
// confidence, optional flag, free alternative). No-spam rules are enforced here:
//   - no recommendation at low confidence / low data quality
//   - no re-pitch after 3× dismiss
//   - Mind & Recover are conservative; Recover shows the free routine first
//   - max N on the shop home, max 1 on Today.

import { partnerRecommendationsConsentGranted, shopPersonalizationConsentGranted } from "./consentGates";
import { sanitizeRecommendationText } from "./shopSafety";
import { EntitlementTier } from "./featureAccess";
import {
  ConsentBlock,
  PillarKey,
  Product,
  ProductRecommendation,
  ProductTierAccess,
  ProductUsageEvent,
  PurchaseEvent,
  Recommendation,
  ScoreResult,
  UserProfile,
} from "./types";

export const MIN_CONFIDENCE = 0.45; // below this → no shop recommendation
export const DISMISS_LIMIT = 3; // after this many dismissals → suppressed

const PILLAR_LABEL: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

// Map the onboarding goal onto the pillars it most cares about.
const GOAL_PILLARS: Record<string, PillarKey[]> = {
  Energie: ["recover", "fuel"],
  Performance: ["move", "fuel"],
  Leistung: ["move", "fuel"],
  Gewicht: ["fuel", "move"],
  Recovery: ["recover", "mind"],
  Erholung: ["recover", "mind"],
  Longevity: ["recover", "fuel", "mind"],
  Langlebigkeit: ["recover", "fuel", "mind"],
  Stress: ["mind", "recover"],
};

const EVIDENCE_WEIGHT: Record<number, number> = {
  1: 1.0,
  2: 0.85,
  3: 0.68,
  4: 0.5,
};

// Conservative multiplier for the gentler pillars.
const RESTRAINT: Record<PillarKey, number> = {
  recover: 0.82,
  move: 1.0,
  fuel: 1.0,
  mind: 0.78,
};

const METRIC_LABEL: Record<string, string> = {
  hrv: "HRV",
  resting_hr: "Ruhepuls",
  sleep_duration: "Schlafdauer",
  sleep_efficiency: "Schlafeffizienz",
  sleep_consistency: "Schlafrhythmus",
  subjective_recovery: "Gefühlte Erholung",
  activity: "Aktivität",
  load_balance: "Trainingslast",
  acwr: "Belastungsverhältnis",
  goal_adherence: "Plan-Treue",
  mobility_balance: "Mobility",
  soreness: "Muskelkater",
  protein: "Protein",
  fiber: "Ballaststoffe",
  hydration: "Hydration",
  calorie_consistency: "Kalorien-Konstanz",
  meal_timing: "Meal-Timing",
  micro_supplement: "Mikronährstoffe",
  stress: "Stress",
  mood: "Stimmung",
  focus: "Fokus",
  hrv_stress: "Autonome Belastung",
  mind_adherence: "Mind-Routine",
};

export interface ShopContext {
  score: ScoreResult;
  profile: UserProfile;
  products: Product[];
  consents: ConsentBlock[];
  purchases: PurchaseEvent[];
  usage: ProductUsageEvent[];
  dismissals: Record<string, number>; // productId → dismiss count
  tier?: EntitlementTier; // entitlement tier for product gating
}

/** Tier ordering for gating. */
const TIER_ORDER: Record<ProductTierAccess, number> = {
  free: 0,
  athlete: 1,
  longevity: 2,
};

function tierAllowed(productTier: ProductTierAccess | undefined, userTier: EntitlementTier | undefined): boolean {
  if (!productTier || productTier === "free") return true;
  if (!userTier) return false;
  const ut = userTier === "demo" ? "longevity" : userTier;
  return TIER_ORDER[ut as ProductTierAccess] >= TIER_ORDER[productTier];
}

interface Scored {
  rec: ProductRecommendation;
  priority: number;
}

function goalPillars(goal: string): PillarKey[] {
  for (const key of Object.keys(GOAL_PILLARS)) {
    if (goal.toLowerCase().includes(key.toLowerCase())) return GOAL_PILLARS[key];
  }
  return [];
}

function pillarConsentOk(consents: ConsentBlock[]): boolean {
  // Partner-data sharing rides on consent block "F"; default to allowed.
  return partnerRecommendationsConsentGranted(consents);
}

/**
 * Generic (non-personalized) fallback when shop_personalization consent is OFF.
 * Returns products sorted by evidence tier + affordability, no health data used.
 */
function buildGenericRecommendations(
  ctx: ShopContext,
  limit: number,
): ProductRecommendation[] {
  const partnerConsent = pillarConsentOk(ctx.consents);
  const eligible = ctx.products.filter(
    (p) =>
      p.active &&
      !p.placeholder &&
      !(p.requiresConsent && !partnerConsent) &&
      (ctx.dismissals[p.id] ?? 0) < DISMISS_LIMIT &&
      tierAllowed(p.tierAccess, ctx.tier),
  );
  // Sort by evidence tier asc (1=best) then price asc
  const sorted = [...eligible].sort(
    (a, b) => a.evidenceTier - b.evidenceTier || a.priceCents - b.priceCents,
  );
  return sorted.slice(0, limit).map((product) => ({
    id: `srec_generic_${product.id}`,
    product,
    pillar: product.pillar,
    triggerKey: product.triggerTags[0],
    triggerLabel: PILLAR_LABEL[product.pillar],
    reason: sanitizeRecommendationText(product.reason),
    strength: 0.5,
    confidence: 0.6,
    optional: true,
    freeFirst: product.pillar === "recover" || product.pillar === "mind",
    observe: product.observe,
  }));
}

/** Build the ranked, explainable shop recommendations (no-spam enforced). */
export function buildShopRecommendations(
  ctx: ShopContext,
  limit: number,
): ProductRecommendation[] {
  // shop_personalization consent gate: without consent use generic popularity ranking
  const personalized = shopPersonalizationConsentGranted(ctx.consents);
  if (!personalized) return buildGenericRecommendations(ctx, limit);

  // Data-quality gate: never push products when confidence is low.
  if (ctx.score.confidence < MIN_CONFIDENCE) return [];

  const goals = goalPillars(ctx.profile.primaryGoal);
  const partnerConsent = pillarConsentOk(ctx.consents);
  const negatives = ctx.score.drivers.filter((d) => d.direction === "negative");
  const weakestScore = Math.min(
    ...(["recover", "move", "fuel", "mind"] as PillarKey[]).map(
      (k) => ctx.score.pillars[k].score,
    ),
  );

  const scored: Scored[] = [];

  for (const product of ctx.products) {
    if (!product.active || product.placeholder) continue;
    if (product.requiresConsent && !partnerConsent) continue;
    // Tier gating
    if (!tierAllowed(product.tierAccess, ctx.tier)) continue;

    const dismissed = ctx.dismissals[product.id] ?? 0;
    if (dismissed >= DISMISS_LIMIT) continue; // no re-pitch after 3× dismiss

    const pk = product.pillar;
    const pillarScore = ctx.score.pillars[pk].score;

    // pillarImpact: how much the targeted pillar needs help (0-1), boosted when
    // the product's trigger tag matches an active negative driver.
    const need = Math.max(0, (100 - pillarScore) / 100);
    const driverMatch = negatives.find(
      (d) => d.pillar === pk && product.triggerTags.includes(d.metricKey),
    );
    const driverBoost = driverMatch
      ? Math.min(0.35, Math.abs(driverMatch.impact) / 20)
      : 0;
    const pillarImpact = Math.min(1, need + driverBoost);
    if (pillarImpact < 0.18) continue; // pillar already strong → skip

    const confidence = ctx.score.confidence;
    const userGoalFit = goals.length === 0 ? 0.85 : goals.includes(pk) ? 1 : 0.7;
    const actionability = 0.9;
    const evidence = EVIDENCE_WEIGHT[product.evidenceTier] ?? 0.5;

    // Affordability: cheaper items rank slightly higher; mild effect only.
    const affordability = Math.max(
      0.7,
      1 - Math.min(0.3, product.priceCents / 200_000),
    );

    // nonSpamFactor: each prior dismissal halves the pull.
    const nonSpamFactor = dismissed === 0 ? 1 : dismissed === 1 ? 0.5 : 0.22;

    // feedbackFit: prior usage of this exact product tunes future pull;
    // already owning it (purchased, not yet bad) gently lowers re-pitch.
    let feedbackFit = 1;
    const owned = ctx.purchases.some((p) => p.productId === product.id);
    if (owned) feedbackFit *= 0.5;
    for (const u of ctx.usage) {
      if (u.productId !== product.id) continue;
      if (!u.used || !u.tolerated || u.scoreChange === "schlechter")
        feedbackFit *= 0.4;
      else if (u.scoreChange === "besser" && u.recommendAgain)
        feedbackFit *= 1.15;
    }

    const restraint = RESTRAINT[pk];

    const priority =
      pillarImpact *
      confidence *
      userGoalFit *
      actionability *
      evidence *
      affordability *
      nonSpamFactor *
      feedbackFit *
      restraint;

    const triggerKey = driverMatch?.metricKey ?? product.triggerTags[0];
    const triggerLabel = METRIC_LABEL[triggerKey] ?? PILLAR_LABEL[pk];
    const isLimiting = pillarScore <= weakestScore + 1;
    const optional = !(isLimiting && pillarScore < 60);
    // Recover (and Mind) lead with the free routine first.
    const freeFirst = pk === "recover" || pk === "mind";

    const rawReason = driverMatch
      ? `${triggerLabel} limitiert deinen ${PILLAR_LABEL[pk]}-Score (${Math.round(pillarScore)}). ${product.reason}`
      : `${PILLAR_LABEL[pk]} liegt bei ${Math.round(pillarScore)}. ${product.reason}`;
    const reason = sanitizeRecommendationText(rawReason);

    scored.push({
      priority,
      rec: {
        id: `srec_${product.id}`,
        product,
        pillar: pk,
        triggerKey,
        triggerLabel,
        reason,
        strength: 0, // filled after normalization
        confidence,
        optional,
        freeFirst,
        observe: product.observe,
      },
    });
  }

  scored.sort((a, b) => b.priority - a.priority);

  // Diversify: prefer at most one product per pillar in the top slots, then fill.
  const maxPriority = scored.length ? scored[0].priority : 1;
  const seenPillars = new Set<PillarKey>();
  const primary: Scored[] = [];
  const overflow: Scored[] = [];
  for (const s of scored) {
    if (!seenPillars.has(s.rec.pillar)) {
      seenPillars.add(s.rec.pillar);
      primary.push(s);
    } else {
      overflow.push(s);
    }
  }
  const ordered = [...primary, ...overflow].slice(0, limit);

  return ordered.map((s) => ({
    ...s.rec,
    strength: maxPriority > 0 ? round2(s.priority / maxPriority) : 0,
  }));
}

/** The single best shop recommendation for the Today screen (or null). */
export function topShopRecommendation(
  ctx: ShopContext,
): ProductRecommendation | null {
  const top = buildShopRecommendations(ctx, 1);
  return top.length ? top[0] : null;
}

// ---- Feedback-loop reminder -------------------------------------------------
// A purchase only yields observed/confirmed impact once the user logs real usage
// via the feedback screen. These constants keep the nudge gentle (same restraint
// spirit as the Mind/Recover product rules above): wait a few days, surface at
// most ONE reminder at a time, and give up gracefully after a window so it never
// nags forever.
export const FEEDBACK_REMINDER_DELAY_DAYS = 3; // wait N days before nudging
export const FEEDBACK_REMINDER_WINDOW_DAYS = 14; // stop nudging after this

export interface FeedbackReminder {
  purchase: PurchaseEvent;
  daysSince: number;
}

function isoDaysBetween(fromISO: string, toISO: string): number {
  const a = Date.parse(`${fromISO}T00:00:00Z`);
  const b = Date.parse(`${toISO}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

/**
 * The single oldest purchase that has a routine added but no usage feedback yet,
 * within the gentle reminder window. Returns null when nothing should be nudged.
 * Deterministic — purely a function of the persisted purchases/usage + today.
 */
export function pendingFeedbackReminder(args: {
  purchases: PurchaseEvent[];
  usage: ProductUsageEvent[];
  todayDate: string;
}): FeedbackReminder | null {
  const { purchases, usage, todayDate } = args;
  const haveFeedback = new Set(usage.map((u) => u.purchaseId));

  const eligible = purchases
    .filter((p) => p.routineAdded && !haveFeedback.has(p.id))
    .map((p) => ({ purchase: p, daysSince: isoDaysBetween(p.date, todayDate) }))
    .filter(
      (r) =>
        r.daysSince >= FEEDBACK_REMINDER_DELAY_DAYS &&
        r.daysSince <= FEEDBACK_REMINDER_WINDOW_DAYS,
    )
    // Nudge the one that has been waiting longest first.
    .sort((a, b) => b.daysSince - a.daysSince);

  return eligible.length ? eligible[0] : null;
}

/** Adapt a shop recommendation into the Today "Empfohlene Aktionen" rail. */
export function shopRecToRecommendation(
  rec: ProductRecommendation,
): Recommendation {
  return {
    id: `shop_${rec.product.id}`,
    type: "shop",
    kind: "daily_action",
    title: rec.product.name,
    reason: rec.reason,
    action: "Ansehen",
    pillar: rec.pillar,
    confidence: rec.confidence,
    priority: rec.strength,
    whyNow: rec.reason,
    whatExactly: `${rec.product.name} ansehen und bei Bedarf in deine Routine aufnehmen.`,
    effort: "gering",
    expectedEffect: `Unterstützt ${rec.pillar} passend zu deinem aktuellen Stand.`,
    feedbackOptions: ["Hilfreich", "Nicht jetzt", "Nicht hilfreich"],
    dataConfidence: rec.confidence,
    utility: {
      impact: rec.strength,
      urgency: 0.5,
      feasibility: 0.9,
      safety: 1,
      confidence: rec.confidence,
      preferenceFit: 0.9,
      friction: 0.1,
      score: rec.strength,
    },
  };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
