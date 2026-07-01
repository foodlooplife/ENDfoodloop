// Pure decision logic for the lapsed-subscription / payment-failed warning.
//
// When a payment fails (webhook `invoice.payment_failed`) the server sends a
// notification email AND the app should surface a persistent in-app warning
// banner. The warning lifecycle has three requirements:
//
//   1. The banner appears whenever there is a new (unseen) failed payment.
//   2. Dismissing it persists a flag so it does NOT reappear on every launch
//      for the SAME failure event (#235).
//   3. A NEW failure event (different invoiceId) always re-shows the banner,
//      even if the user previously dismissed a warning for an earlier failure
//      (#241).
//
// Keeping this as pure functions lets the lifecycle be tested without
// AsyncStorage, push-notification SDKs, or the React screen.

/**
 * The AsyncStorage key under which the "last dismissed invoice ID" is stored.
 * Stable and collision-free: only one payment-failed dismissal is tracked at
 * a time (the latest failure is always the most relevant one).
 */
export const PAYMENT_WARNING_DISMISS_KEY = "@foodloop/payment_warning_dismissed_for";

/**
 * Derive the AsyncStorage key for the persisted dismiss flag.
 *
 * The invoiceId is appended so that clearing a warning for one invoice never
 * silently suppresses a warning for a DIFFERENT invoice that comes in later.
 * The hook reads this key from storage; if it matches the latest failed
 * invoiceId, the warning is hidden; otherwise it is shown.
 *
 * @param invoiceId  The Stripe invoice ID for the failed payment event.
 */
export function paymentWarningDismissKey(invoiceId: string): string {
  return `${PAYMENT_WARNING_DISMISS_KEY}:${invoiceId}`;
}

/**
 * Whether the payment-failed warning banner should be shown.
 *
 * Rules:
 * - No `latestFailedInvoiceId` → no active failure → hide the banner.
 * - `dismissedForInvoiceId` matches `latestFailedInvoiceId` → user already
 *   dismissed this specific failure → hide the banner.
 * - Anything else (new failure, never dismissed, or dismissed for a different
 *   invoice) → show the banner.
 *
 * @param latestFailedInvoiceId   The most recent `invoice.payment_failed`
 *                                 invoice ID received from the server (null
 *                                 means no active failure).
 * @param dismissedForInvoiceId   The invoiceId the user last dismissed
 *                                 (from AsyncStorage; null means never dismissed).
 */
export function shouldShowPaymentFailedWarning(
  latestFailedInvoiceId: string | null | undefined,
  dismissedForInvoiceId: string | null | undefined,
): boolean {
  if (!latestFailedInvoiceId) return false;
  return latestFailedInvoiceId !== dismissedForInvoiceId;
}

/**
 * Whether a billing-portal URL fetch error should surface a toast to the user.
 *
 * The portal URL fetch can fail for transient reasons (network down, Stripe
 * unavailable). A blank screen would look broken; instead the screen should
 * show a clear error toast and remain on the membership screen. This function
 * is the single source of truth for whether the error state warrants a toast.
 *
 * @param error  The error thrown by the portal URL fetch (null = no error).
 */
export function shouldShowPortalErrorToast(
  error: Error | null | undefined,
): boolean {
  return error != null;
}

/**
 * Whether an "unavailable plan" error should be shown before opening checkout.
 *
 * The checkout route returns HTTP 400 with `error: "price_unavailable"` when
 * the selected price has been deactivated in Stripe. The screen should catch
 * this and surface a clear German-language error rather than letting the
 * WebView open a broken Stripe session.
 *
 * @param errorCode  The `error` field from the checkout API response body.
 */
export function isUnavailablePlanError(errorCode: string | undefined): boolean {
  return errorCode === "price_unavailable";
}
