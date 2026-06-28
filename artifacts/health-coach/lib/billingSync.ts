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
