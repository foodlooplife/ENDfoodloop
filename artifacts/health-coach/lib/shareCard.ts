import type { PillarKey } from "./types";

// ── Share card data types ──────────────────────────────────────────────────

export type ScoreShareData = {
  kind: "score";
  total: number;
  topPillar: PillarKey;
  topPillarScore: number;
  streakDays: number;
  name: string;
};

export type ChallengeShareData = {
  kind: "challenge";
  title: string;
  pillar: PillarKey;
  progress: number;
  daysLogged: number;
  targetDays: number;
  remainingDays: number;
};

export type ShareData = ScoreShareData | ChallengeShareData;

// ── Fallback share text (used on web or when image capture fails) ──────────

export function scoreShareText(d: ScoreShareData): string {
  const pillarLabel = d.topPillar.charAt(0).toUpperCase() + d.topPillar.slice(1);
  return (
    `Mein FoodLoop Score: ${d.total}/100\n` +
    `Stärkster Pillar: ${pillarLabel} (${d.topPillarScore})\n` +
    `Serie: ${d.streakDays} Tage\n\n` +
    `Mein KI-Gesundheitscoach: https://foodloop.life`
  );
}

export function challengeShareText(d: ChallengeShareData): string {
  return (
    `Ich nehme an der "${d.title}" Challenge in FoodLoop teil!\n` +
    `${d.daysLogged}/${d.targetDays} Tage abgeschlossen — noch ${d.remainingDays} Tag${d.remainingDays === 1 ? "" : "e"} bis zum Ziel.\n\n` +
    `Mein KI-Gesundheitscoach: https://foodloop.life`
  );
}

// ── Deterministic social-proof count (stable for the current week) ─────────
// Seeded from productId + ISO week so it changes weekly without API calls.

export function localSocialProofCount(productId: string): number {
  const weekNum = Math.floor(Date.now() / (7 * 24 * 60 * 60 * 1000));
  let h = weekNum ^ 2166136261;
  for (let i = 0; i < productId.length; i++) {
    h ^= productId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 47;
}
