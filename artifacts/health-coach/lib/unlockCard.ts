// Pure decision logic for the post-upgrade "features unlocked" confirmation
// card shown on the Membership screen.
//
// The card is the visible payoff of a completed Stripe checkout. Whether it
// appears, for which tier, and when it disappears, is the kind of round-trip
// behaviour that's easy to break silently in the React screen. Keeping the
// decisions here as tiny pure functions lets them be tested without mounting
// the Expo component (which can't run in the Node test environment).
//
// The round-trip:
//   1. The billing return bridge (api-server) appends `?success=1` to the app
//      deep link ONLY on a successful checkout.
//   2. expo-router surfaces that as a `success` local search param.
//   3. parseSuccessParam() turns it into a boolean → drives `showUnlock`.
//   4. shouldRenderUnlockCard() gates the actual render so the card never shows
//      for the free tier (a "welcome to Free" card would be nonsense).
//   5. UNLOCK_DISMISS_MS is how long the card lingers before auto-dismissing.

import type { EntitlementTier } from "@workspace/api-client-react";

/**
 * How long (ms) the unlock card stays on screen before it auto-dismisses.
 * Tapping the card dismisses it immediately; this is only the fallback timeout.
 * The dismiss timer must be stored in a ref and cleared on component unmount so
 * a navigation-away does not fire setState on an unmounted component.
 */
export const UNLOCK_DISMISS_MS = 4000;

/**
 * The 2–3 newly unlocked features shown in the card, per paid tier. Free has no
 * entry on purpose — there is nothing to "unlock" on the free tier.
 */
export const UNLOCK_FEATURES: Partial<Record<EntitlementTier, string[]>> = {
  athlete: [
    "Voller AI-Coach mit täglichem Zusammenfassung",
    "Trainings-Kalibrierung & Belastungssteuerung",
    "Vollständige Säulen-Protokoll-Schritte",
  ],
  longevity: [
    "Longevity-Protokolle & Biohacking",
    "Vollständige Ernährungsplattform",
    "Priorisierte Coach-Empfehlungen",
  ],
};

/**
 * Parse the expo-router `success` local search param into a boolean.
 *
 * expo-router can surface a param as a string OR a string[] (when it appears
 * more than once), so we normalise both. Only the literal "1" appended by the
 * billing return bridge counts as success — any other value is ignored.
 */
export function parseSuccessParam(raw: string | string[] | undefined): boolean {
  const val = Array.isArray(raw) ? raw[0] : raw;
  return val === "1";
}

/**
 * Whether the unlock card should actually render.
 *
 * It renders only when (a) a successful checkout flipped `showUnlock` on AND
 * (b) the synced entitlement is a paid tier. Gating on the *current* tier (not
 * the param) means the card reflects the real, server-confirmed upgrade and is
 * never shown for free.
 */
export function shouldRenderUnlockCard(
  showUnlock: boolean,
  currentTier: EntitlementTier,
): boolean {
  return showUnlock && currentTier !== "free";
}

/** The unlock features for a tier (empty array for tiers with nothing to unlock). */
export function unlockFeaturesFor(tier: EntitlementTier): string[] {
  return UNLOCK_FEATURES[tier] ?? [];
}

// ── Upgrade-only unlock card (#249) ──────────────────────────────────────────

/**
 * Whether an unlock card should be shown after a tier change.
 *
 * The card only appears when the tier INCREASES — i.e. when a user genuinely
 * upgrades to a higher plan. A same-tier renewal (e.g. monthly auto-renew) or
 * a downgrade must never re-show the celebration.
 *
 * Tier ordering: free < athlete < longevity. The "demo" tier is excluded from
 * the upgrade path because demo users are not paying subscribers.
 *
 * @param previousTier  The tier before the sync/change event.
 * @param newTier       The server-confirmed tier after the sync.
 */
export function shouldShowUnlockOnTierChange(
  previousTier: EntitlementTier,
  newTier: EntitlementTier,
): boolean {
  if (previousTier === "demo" || newTier === "demo") return false;
  const order: Record<EntitlementTier, number> = {
    free: 0,
    athlete: 1,
    longevity: 2,
    demo: -1,
  };
  const prev = order[previousTier] ?? 0;
  const next = order[newTier] ?? 0;
  return next > prev && next > 0;
}
