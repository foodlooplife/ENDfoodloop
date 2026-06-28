// Deterministic regression tests for the Prevention Hub engine.
//
// These guard the rules that are easy to break silently:
//   1. Matching is deterministic (stable order) and favors the weakest pillar.
//   2. Consent gating: an offer that requiresConsent can NEVER be shared
//      without an explicit opt-in on consent block H. tryShareOffer is a no-op
//      until the block is enabled.
//   3. Offers that don't require consent are always allowed (no outward share).
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type {
  ConsentBlock,
  PillarKey,
  PillarResult,
  PreventionOffer,
  ScoreResult,
  UserProfile,
} from "./types";
import {
  buildPreventionMatches,
  canSharePreventionData,
  tryShareOffer,
  PREVENTION_CONSENT_ID,
} from "./preventionHub";

// ---------- fixtures ----------

function mkPillar(key: PillarKey, score: number): PillarResult {
  return { key, score, metrics: [] };
}

/** A score with controllable per-pillar values; recover is weakest by default. */
function mkScore(over: Partial<Record<PillarKey, number>> = {}): ScoreResult {
  const vals = { recover: 48, move: 72, fuel: 80, mind: 66, ...over };
  return {
    date: "2026-06-28",
    total: 65,
    category: "Balanced",
    confidence: 0.8,
    pillars: {
      recover: mkPillar("recover", vals.recover),
      move: mkPillar("move", vals.move),
      fuel: mkPillar("fuel", vals.fuel),
      mind: mkPillar("mind", vals.mind),
    },
    drivers: [],
  };
}

const profile: UserProfile = {
  displayName: "Anna",
  primaryGoal: "Performance & Recovery",
  trainingLevel: "Fortgeschritten",
  dietaryStyle: "Ausgewogen",
  city: "München",
  activities: [],
};

function mkOffer(over: Partial<PreventionOffer> = {}): PreventionOffer {
  return {
    id: "o1",
    title: "Offer",
    provider: "Kasse",
    category: "kurs",
    pillar: "recover",
    pillarTags: ["recover"],
    triggerTags: [],
    summary: "",
    payoff: "Payoff.",
    subsidyCents: 0,
    subsidyLabel: "",
    requiresConsent: true,
    evidenceNote: "",
    actionLabel: "Anfragen",
    ...over,
  };
}

const consents = (over: Partial<Record<string, boolean>> = {}): ConsentBlock[] =>
  ["A", "B", "F", "G", "H"].map((id) => ({
    id,
    title: id,
    purpose: "",
    enabled: over[id] ?? false,
  }));

// ---------- matching ----------

test("matching is deterministic — identical input yields identical order", () => {
  const offers = [
    mkOffer({ id: "a", pillar: "move" }),
    mkOffer({ id: "b", pillar: "recover" }),
    mkOffer({ id: "c", pillar: "fuel" }),
  ];
  const r1 = buildPreventionMatches(mkScore(), profile, offers).map((m) => m.offer.id);
  const r2 = buildPreventionMatches(mkScore(), profile, offers).map((m) => m.offer.id);
  assert.deepEqual(r1, r2);
});

test("weakest pillar offer ranks above a strong-pillar offer", () => {
  const offers = [
    mkOffer({ id: "strong", pillar: "fuel" }), // fuel = 80 (strong)
    mkOffer({ id: "weak", pillar: "recover" }), // recover = 48 (weakest)
  ];
  const ranked = buildPreventionMatches(mkScore(), profile, offers);
  assert.equal(ranked[0].offer.id, "weak");
  assert.equal(ranked[0].isLimiting, true);
});

test("isLimiting flips with the actual weakest pillar", () => {
  const offers = [mkOffer({ id: "m", pillar: "move" })];
  // Make move the weakest.
  const ranked = buildPreventionMatches(
    mkScore({ move: 30, recover: 90 }),
    profile,
    offers,
  );
  assert.equal(ranked[0].isLimiting, true);
  assert.ok(ranked[0].reason.includes("limitierender Faktor"));
});

test("strength stays within 0..1", () => {
  const offers = [mkOffer({ id: "x", pillar: "recover", subsidyCents: 30000 })];
  const ranked = buildPreventionMatches(mkScore({ recover: 1 }), profile, offers);
  assert.ok(ranked[0].strength >= 0 && ranked[0].strength <= 1);
});

// ---------- consent gating ----------

test("canSharePreventionData is false without opt-in, true after opt-in", () => {
  assert.equal(canSharePreventionData(consents()), false);
  assert.equal(canSharePreventionData(consents({ H: true })), true);
});

test("canSharePreventionData defaults to false when block H is absent", () => {
  const withoutH = consents().filter((c) => c.id !== PREVENTION_CONSENT_ID);
  assert.equal(canSharePreventionData(withoutH), false);
});

test("a consent-required offer cannot be shared without opt-in", () => {
  const offers = [mkOffer({ id: "o1", requiresConsent: true })];
  const res = tryShareOffer(consents(), offers, [], "o1");
  assert.equal(res.ok, false);
  assert.equal(res.reason, "no-consent");
  assert.deepEqual(res.next, []); // nothing shared
});

test("a consent-required offer shares only after opt-in", () => {
  const offers = [mkOffer({ id: "o1", requiresConsent: true })];
  const res = tryShareOffer(consents({ H: true }), offers, [], "o1");
  assert.equal(res.ok, true);
  assert.deepEqual(res.next, ["o1"]);
});

test("an offer without consent requirement is always allowed", () => {
  const offers = [mkOffer({ id: "rem", requiresConsent: false })];
  const res = tryShareOffer(consents(), offers, [], "rem");
  assert.equal(res.ok, true);
  assert.deepEqual(res.next, ["rem"]);
});

test("sharing the same offer twice does not duplicate it", () => {
  const offers = [mkOffer({ id: "o1", requiresConsent: true })];
  const res = tryShareOffer(consents({ H: true }), offers, ["o1"], "o1");
  assert.equal(res.ok, true);
  assert.deepEqual(res.next, ["o1"]);
});

test("an unknown offer id is a no-op", () => {
  const offers = [mkOffer({ id: "o1" })];
  const res = tryShareOffer(consents({ H: true }), offers, [], "nope");
  assert.equal(res.ok, false);
  assert.equal(res.reason, "unknown");
  assert.deepEqual(res.next, []);
});
