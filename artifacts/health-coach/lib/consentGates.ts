// Privacy Center consent gates — the single source of truth that maps each
// Privacy Center block (A–J) to the feature it controls, plus the pure helpers
// used to read and flip consent state.
//
// Why this exists: every feature gate (analytics, AI coach, partner
// recommendations, prevention sharing, push reminders) used to inline its own
// `consents.find((c) => c.id === "X")?.enabled` check with a hardcoded id. That
// made it possible for a regression in one gate to silently read or mutate the
// wrong block. Centralising the block ids and the toggle reducer here means:
//   - every consumer reads its block through ONE named selector, and
//   - toggling a block is a pure, isolated map that only ever touches the
//     matching id.
// `lib/consentIsolation.test.ts` exercises these helpers directly to guarantee
// that revoking one consent never changes another.

import type { ConsentBlock } from "./types.js";

/** Feature → Privacy Center block id. The block ids are stable and mirror the
 *  server-side machine consent types (e.g. block G = `anonymous_research`,
 *  block J = `ai_processing`). */
export const CONSENT_BLOCK_IDS = {
  baseProfile: "A",
  healthMetrics: "B",
  wearableSync: "C",
  nutritionData: "D",
  mentalCheckins: "E",
  partnerRecommendations: "F",
  anonymousResearch: "G",
  prevention: "H",
  pushReminders: "I",
  aiProcessing: "J",
  shopPersonalization: "K",
  digitalTwin: "L",
  clinicalData: "M",
} as const;

export type ConsentFeature = keyof typeof CONSENT_BLOCK_IDS;

/** Read a single block's state by id. `fallback` is returned when the block is
 *  absent (returning users may predate a newly-added block). */
export function isConsentEnabled(
  consents: ConsentBlock[],
  id: string,
  fallback = false,
): boolean {
  const block = consents.find((c) => c.id === id);
  return block ? block.enabled : fallback;
}

/** Pure reducer: flip exactly one block by id, leaving every other block
 *  untouched. This is the ONLY way consent state is toggled. */
export function toggleConsentBlock(
  consents: ConsentBlock[],
  id: string,
): ConsentBlock[] {
  return consents.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c));
}

/** Pure reducer: set exactly one block to an explicit value. */
export function setConsentEnabled(
  consents: ConsentBlock[],
  id: string,
  enabled: boolean,
): ConsentBlock[] {
  return consents.map((c) => (c.id === id ? { ...c, enabled } : c));
}

// ---- Per-feature selectors -------------------------------------------------
// Each carries the historical default for its block: analytics / AI / prevention
// / push default to OFF (opt-in), partner recommendations default to ON when the
// block is missing (the shop engine has always defaulted to allowed).

/** Privacy Center block G — anonymous research / product analytics. */
export function analyticsConsentGranted(consents: ConsentBlock[]): boolean {
  return isConsentEnabled(consents, CONSENT_BLOCK_IDS.anonymousResearch, false);
}

/** Privacy Center block J — KI-Verarbeitung (server `ai_processing`). */
export function aiProcessingConsentGranted(consents: ConsentBlock[]): boolean {
  return isConsentEnabled(consents, CONSENT_BLOCK_IDS.aiProcessing, false);
}

/** Privacy Center block F — partner recommendations (Connect & Shop). */
export function partnerRecommendationsConsentGranted(
  consents: ConsentBlock[],
): boolean {
  return isConsentEnabled(consents, CONSENT_BLOCK_IDS.partnerRecommendations, true);
}

/** Privacy Center block H — prevention / reimbursement data sharing (opt-in). */
export function preventionSharingConsentGranted(consents: ConsentBlock[]): boolean {
  return isConsentEnabled(consents, CONSENT_BLOCK_IDS.prevention, false);
}

/** Privacy Center block I — push reminders. */
export function pushRemindersConsentGranted(consents: ConsentBlock[]): boolean {
  return isConsentEnabled(consents, CONSENT_BLOCK_IDS.pushReminders, false);
}

/** Privacy Center block K — shop personalization (health data → product recs). */
export function shopPersonalizationConsentGranted(consents: ConsentBlock[]): boolean {
  return isConsentEnabled(consents, CONSENT_BLOCK_IDS.shopPersonalization, false);
}

/** Privacy Center block L — Digital Twin (body model + cross-pillar patterns, opt-in). */
export function digitalTwinConsentGranted(consents: ConsentBlock[]): boolean {
  return isConsentEnabled(consents, CONSENT_BLOCK_IDS.digitalTwin, false);
}

/** Privacy Center block M — Klinische Daten (CGM, Labor, EKG, opt-in). */
export function clinicalDataConsentGranted(consents: ConsentBlock[]): boolean {
  return isConsentEnabled(consents, CONSENT_BLOCK_IDS.clinicalData, false);
}
