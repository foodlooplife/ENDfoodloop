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
