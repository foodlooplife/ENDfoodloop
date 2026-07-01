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

// ── Checkout timeout & stuck-checkout recovery ───────────────────────────────

/**
 * How long (ms) the checkout WebView is given to complete before the "Zurück"
 * recovery button is surfaced. 30 s is long enough for Stripe's hosted page to
 * load on a slow connection but short enough that a stuck session does not
 * permanently block the UI.
 */
export const CHECKOUT_TIMEOUT_MS = 30_000;

/**
 * Whether the checkout UI should reveal its "Zurück" escape hatch.
 *
 * After `CHECKOUT_TIMEOUT_MS` the WebView is considered potentially stuck and
 * the user should be offered a clear exit path. The caller is responsible for
 * cancelling the in-flight session and returning the user to the paywall.
 *
 * @param elapsedMs  How long (ms) the checkout has been open.
 * @param timeoutMs  Configurable threshold; defaults to CHECKOUT_TIMEOUT_MS.
 */
export function shouldShowCheckoutTimeoutUI(
  elapsedMs: number,
  timeoutMs: number = CHECKOUT_TIMEOUT_MS,
): boolean {
  return Number.isFinite(elapsedMs) && elapsedMs >= timeoutMs;
}

// ── Force-quit checkout resume ───────────────────────────────────────────────

/**
 * Whether there is a persisted Stripe checkout session that the app should
 * offer to resume on the next launch.
 *
 * When the user force-quits during an active checkout, the in-progress
 * `sessionId` is persisted to AsyncStorage. On the next launch this pure check
 * tells the membership screen whether to render the "Bestellung abschließen?"
 * prompt, without side-effects or AsyncStorage access.
 *
 * @param persistedSessionId  The value read from AsyncStorage (null/undefined
 *                            means nothing was persisted or it was already used).
 */
export function shouldResumeCheckout(
  persistedSessionId: string | null | undefined,
): boolean {
  return typeof persistedSessionId === "string" && persistedSessionId.trim().length > 0;
}

// ── Foreground re-validation ──────────────────────────────────────────────────

/**
 * Whether a foreground transition should trigger a fresh entitlement sync.
 *
 * Every time the app comes to the foreground the membership screen re-runs the
 * sync to catch subscription changes that occurred while the app was
 * backgrounded (cancellation, failed payment, webhook-driven downgrade).
 * This pure function guards the trigger so it can be tested without AppState.
 *
 * @param appState  The current AppState value ("active", "background", etc.).
 * @param wasBackground  Whether the previous state was "background" or "inactive".
 */
export function shouldForegroundSync(
  appState: string,
  wasBackground: boolean,
): boolean {
  return appState === "active" && wasBackground;
}
