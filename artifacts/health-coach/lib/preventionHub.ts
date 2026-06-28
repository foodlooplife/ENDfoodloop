// Prevention Hub engine — the deterministic "Welche Gesundheitsangebote passen
// zu mir?" layer. It reads the live Biological Score and ranks prevention /
// insurance offers by the user's weakest pillar, goals and possible subsidy.
//
// Privacy is enforced here, not just in the UI:
//   - Browsing/matching never shares anything.
//   - SHARING an offer (applying / opting in) is gated behind an explicit
//     opt-in on consent block H. `canSharePreventionData` is the single source
//     of truth; `tryShareOffer` is a pure reducer the context + tests both use.
//
// Strictly monochrome by design: status is carried by wording, never by hue.

import {
  CONSENT_BLOCK_IDS,
  preventionSharingConsentGranted,
} from "./consentGates";
import { weakestPillar } from "./loopMatch";
import type {
  ConsentBlock,
  PillarKey,
  PreventionMatch,
  PreventionOffer,
  ScoreResult,
  UserProfile,
} from "./types";

/** Consent block that gates sharing prevention data with kasse/insurer/employer. */
export const PREVENTION_CONSENT_ID = CONSENT_BLOCK_IDS.prevention;

const PILLAR_LABEL: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

// Map the onboarding goal onto the pillars it most cares about (same mapping
// philosophy as the shop engine, kept local so the modules stay independent).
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

function goalPillars(goal: string): PillarKey[] {
  for (const key of Object.keys(GOAL_PILLARS)) {
    if (goal.toLowerCase().includes(key.toLowerCase())) return GOAL_PILLARS[key];
  }
  return [];
}

/**
 * Is the user allowed to SHARE prevention data (apply for an offer)? True only
 * when consent block H is explicitly enabled (opt-in, not opt-out). When the
 * block is absent we default to FALSE — sharing is never assumed.
 */
export function canSharePreventionData(consents: ConsentBlock[]): boolean {
  return preventionSharingConsentGranted(consents);
}

/**
 * Pure reducer for "share / apply for" an offer. Returns whether the share was
 * allowed plus the next set of shared offer ids. Without an explicit opt-in
 * (or for an unknown offer) it is a no-op — nothing is ever shared.
 */
export function tryShareOffer(
  consents: ConsentBlock[],
  offers: PreventionOffer[],
  current: string[],
  offerId: string,
): { ok: boolean; reason: "ok" | "no-consent" | "unknown"; next: string[] } {
  const offer = offers.find((o) => o.id === offerId);
  if (!offer) return { ok: false, reason: "unknown", next: current };
  // Offers flagged requiresConsent can only be shared after the opt-in. Offers
  // that don't require consent (e.g. a personal reminder) never share data
  // outward and are always allowed.
  if (offer.requiresConsent && !canSharePreventionData(consents)) {
    return { ok: false, reason: "no-consent", next: current };
  }
  if (current.includes(offerId)) return { ok: true, reason: "ok", next: current };
  return { ok: true, reason: "ok", next: [...current, offerId] };
}

/**
 * Deterministically rank prevention offers for the user. Higher strength =
 * better fit. The weakest pillar (limiting factor) and offers carrying a demo
 * subsidy are favored; ties break by offer id so the order is fully stable.
 */
export function buildPreventionMatches(
  score: ScoreResult,
  profile: UserProfile,
  offers: PreventionOffer[],
): PreventionMatch[] {
  const weak = weakestPillar(score);
  const goals = goalPillars(profile.primaryGoal);

  const matches: PreventionMatch[] = offers.map((offer) => {
    const pk = offer.pillar;
    const pillarScore = score.pillars[pk].score;
    // need: how much the targeted pillar wants help (0–1).
    const need = Math.max(0, (100 - pillarScore) / 100);
    const goalFit = goals.length === 0 ? 1 : goals.includes(pk) ? 1.15 : 0.9;
    const limiting = pk === weak;
    const limitingBoost = limiting ? 1.2 : 1;
    const subsidyBoost = offer.subsidyCents > 0 ? 1.1 : 1;
    const strength = Math.max(
      0,
      Math.min(1, need * goalFit * limitingBoost * subsidyBoost),
    );

    const reason = limiting
      ? `${PILLAR_LABEL[pk]} ist heute dein limitierender Faktor (${Math.round(pillarScore)}). ${offer.payoff}`
      : `${PILLAR_LABEL[pk]} liegt bei ${Math.round(pillarScore)}. ${offer.payoff}`;

    return {
      offer,
      pillar: pk,
      reason,
      strength,
      isLimiting: limiting,
      pillarScore,
    };
  });

  matches.sort(
    (a, b) => b.strength - a.strength || a.offer.id.localeCompare(b.offer.id),
  );
  return matches;
}

const CATEGORY_LABEL: Record<PreventionMatch["offer"]["category"], string> = {
  kurs: "Präventionskurs",
  erstattung: "Erstattungsfähig",
  kasse: "Kassenprogramm",
  corporate: "Corporate Benefit",
  versicherung: "Zusatzversicherung",
  vorsorge: "Vorsorge",
  bonus: "Bonusprogramm",
};

export function preventionCategoryLabel(
  category: PreventionMatch["offer"]["category"],
): string {
  return CATEGORY_LABEL[category];
}

export function preventionPillarLabel(pillar: PillarKey): string {
  return PILLAR_LABEL[pillar];
}

export function formatSubsidy(cents: number): string {
  return `${(cents / 100).toLocaleString("de-DE", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })} €`;
}
