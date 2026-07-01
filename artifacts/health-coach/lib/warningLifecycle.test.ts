// Regression tests for the lapsed-subscription / payment-failed warning lifecycle.
//
// Guards the three requirements from the task spec:
//   1. Banner appears whenever there is a new (unseen) failure.
//   2. Dismissing persists a flag so it does NOT re-appear for the SAME invoice.
//   3. A NEW failure (different invoiceId) always re-shows the banner.
//
// Also covers the portal-error toast and unavailable-plan pre-check logic.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  PAYMENT_WARNING_DISMISS_KEY,
  paymentWarningDismissKey,
  shouldShowPaymentFailedWarning,
  shouldShowPortalErrorToast,
  isUnavailablePlanError,
} from "./warningLifecycle";

// ── paymentWarningDismissKey ──────────────────────────────────────────────────

test("paymentWarningDismissKey includes the base key and invoice id", () => {
  const key = paymentWarningDismissKey("in_001");
  assert.ok(key.includes(PAYMENT_WARNING_DISMISS_KEY));
  assert.ok(key.includes("in_001"));
});

test("paymentWarningDismissKey produces different keys for different invoices", () => {
  const k1 = paymentWarningDismissKey("in_001");
  const k2 = paymentWarningDismissKey("in_002");
  assert.notEqual(k1, k2);
});

// ── shouldShowPaymentFailedWarning — no active failure ────────────────────────

test("no latestFailedInvoiceId → banner is hidden (no active failure)", () => {
  assert.equal(shouldShowPaymentFailedWarning(null, null), false);
  assert.equal(shouldShowPaymentFailedWarning(undefined, null), false);
  assert.equal(shouldShowPaymentFailedWarning("", null), false);
});

// ── shouldShowPaymentFailedWarning — first-time failure ───────────────────────

test("new failure, never dismissed → banner is shown", () => {
  assert.equal(shouldShowPaymentFailedWarning("in_001", null), true);
  assert.equal(shouldShowPaymentFailedWarning("in_001", undefined), true);
});

// ── shouldShowPaymentFailedWarning — dismiss persists (#235) ──────────────────

test("dismissed for the same invoice → banner is hidden (dismiss persists)", () => {
  // User dismissed the warning for invoice in_001; on next launch the banner
  // must not reappear for the same failure event.
  assert.equal(shouldShowPaymentFailedWarning("in_001", "in_001"), false);
});

// ── shouldShowPaymentFailedWarning — new failure after dismiss (#241) ─────────

test("new failure (different invoiceId) after a prior dismiss → banner re-shows", () => {
  // A second failed payment (in_002) must always show the banner even if
  // the user already dismissed the warning for the earlier failure (in_001).
  assert.equal(shouldShowPaymentFailedWarning("in_002", "in_001"), true);
});

test("repeated failures cycle: each new invoice ID overrides the prior dismiss", () => {
  const invoices = ["in_001", "in_002", "in_003"];
  for (let i = 0; i < invoices.length; i++) {
    const current = invoices[i];
    const previousDismiss = invoices[i - 1] ?? null;
    // Each new invoice shows the banner even though the prior one was dismissed.
    assert.equal(
      shouldShowPaymentFailedWarning(current, previousDismiss),
      true,
      `Invoice ${current} should show banner when dismissed=${String(previousDismiss)}`,
    );
    // After dismissing the current invoice, the banner hides.
    assert.equal(
      shouldShowPaymentFailedWarning(current, current),
      false,
      `Invoice ${current} should hide banner after self-dismissal`,
    );
  }
});

// ── shouldShowPortalErrorToast (#240) ─────────────────────────────────────────

test("portal error toast: shown when an error object is present", () => {
  assert.equal(shouldShowPortalErrorToast(new Error("network error")), true);
  assert.equal(shouldShowPortalErrorToast(new Error("")), true);
});

test("portal error toast: hidden when there is no error", () => {
  assert.equal(shouldShowPortalErrorToast(null), false);
  assert.equal(shouldShowPortalErrorToast(undefined), false);
});

// ── isUnavailablePlanError (#239) ─────────────────────────────────────────────

test("isUnavailablePlanError: true for price_unavailable code", () => {
  assert.equal(isUnavailablePlanError("price_unavailable"), true);
});

test("isUnavailablePlanError: false for other error codes and missing code", () => {
  assert.equal(isUnavailablePlanError("checkout_error"), false);
  assert.equal(isUnavailablePlanError("stripe_not_configured"), false);
  assert.equal(isUnavailablePlanError(undefined), false);
  assert.equal(isUnavailablePlanError(""), false);
});
