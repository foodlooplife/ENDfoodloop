// Pure decision logic for what to do after the in-app billing browser
// (checkout or customer portal) session closes.
//
// After `WebBrowser.openAuthSessionAsync` returns, the membership screen must
// decide between two mutually-exclusive paths:
//
//   - "sync"    → the browser was redirected to our custom scheme, meaning the
//                 user completed checkout OR saved a change in the Stripe portal.
//                 We must hit POST /billing/sync (direct Stripe read) to pick up
//                 the new/changed subscription immediately, before the webhook
//                 fires, then refresh the cache. Otherwise the plan hero shows
//                 stale data.
//   - "refresh" → the user dismissed/cancelled without making a change. A plain
//                 cache invalidation is enough; a sync would be wasted work.
//
// Keeping this as a tiny pure function makes both branches independently
// exercisable in tests without mounting the React screen.

/**
 * The subset of `WebBrowser.WebBrowserAuthSessionResult["type"]` values we care
 * about. `openAuthSessionAsync` resolves with "success", "cancel", or "dismiss".
 */
export type BrowserSessionResultType = "success" | "cancel" | "dismiss" | string;

export type BillingPostBrowserAction = "sync" | "refresh";

/**
 * Decide whether to run the direct-Stripe sync or just refresh the cache after
 * the billing browser session closes.
 *
 * Only a `"success"` result (the browser hit our return URL because checkout
 * completed or a portal change was saved) triggers a sync. Every other result
 * type — `"cancel"`, `"dismiss"`, or anything unexpected — is treated as "no
 * change", so we only refresh from cache.
 */
export function billingActionForResult(
  resultType: BrowserSessionResultType,
): BillingPostBrowserAction {
  return resultType === "success" ? "sync" : "refresh";
}

/**
 * How many consecutive recovery syncs may fail silently before the membership
 * screen surfaces a gentle "we couldn't update your subscription" notice.
 *
 * The recovery sync (POST /billing/sync on relaunch/foreground) can fail for
 * transient reasons — the network is down, Stripe is briefly unavailable. A
 * single blip shouldn't alarm the user, so we keep retrying quietly. But once
 * the failures pile up the user is left staring at a stale tier with no
 * explanation, which looks broken. After this many consecutive failures we
 * stop staying silent and show a dismissible error/retry card.
 */
export const MAX_SILENT_SYNC_FAILS = 3;

/**
 * Decide whether the persisted consecutive-failure count has crossed the
 * threshold at which the stale-tier notice should be surfaced. Kept as a pure
 * function so the threshold behaviour is unit-testable without AsyncStorage or
 * the React screen.
 */
export function shouldSurfaceSyncFailure(
  consecutiveFails: number,
  threshold: number = MAX_SILENT_SYNC_FAILS,
): boolean {
  return Number.isFinite(consecutiveFails) && consecutiveFails >= threshold;
}

/**
 * Whether the post-checkout "features unlocked" celebration should be ARMED
 * after the in-app billing browser session closes.
 *
 * It is armed iff the browser reported a successful checkout return
 * (`resultType === "success"`, i.e. the same condition that triggers the
 * direct-Stripe sync). The follow-up sync's outcome (`syncSucceeded`) is
 * deliberately IGNORED: a failed sync only means we could not eagerly read the
 * fresh entitlement and fell back to a plain cache refresh — it is a read
 * hiccup, NOT a failed payment. Suppressing the celebration on a sync error
 * would wrongly hide it after a genuine upgrade (e.g. when the webhook-synced
 * cache already reflects the new tier). A cancel / dismiss never arms it.
 *
 * Arming is only half the gate. The render gate `shouldRenderUnlockCard`
 * (lib/unlockCard) is the authoritative guard: even when armed, the card never
 * actually appears until `currentTier` is a real, server-confirmed paid tier —
 * so a sync failure that leaves the user on "free" shows no celebration.
 */
export function shouldArmUnlockAfterCheckout(
  resultType: BrowserSessionResultType,
  _syncSucceeded: boolean,
): boolean {
  return billingActionForResult(resultType) === "sync";
}
