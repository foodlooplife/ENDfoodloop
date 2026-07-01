---
name: Billing pure-function contracts
description: Pure functions added for billing edge cases — where they live, what they decide, and why each one is isolated from React/AsyncStorage.
---

# Billing pure-function contracts

## Why pure functions
The Expo component environment cannot run under `node --test`. Billing edge-case logic is extracted into pure, side-effect-free functions so the full decision surface is unit-testable without mounting screens or touching AsyncStorage.

## billingSync.ts additions

| Function | What it decides |
|---|---|
| `CHECKOUT_TIMEOUT_MS = 30_000` | Stable 30s timeout constant for stuck-checkout UI |
| `shouldShowCheckoutTimeoutUI(elapsedMs, timeoutMs?)` | When to reveal the "Zurück" escape hatch (#186) |
| `shouldResumeCheckout(persistedSessionId)` | Whether a force-quit left a resumable session (#253) |
| `shouldForegroundSync(appState, wasBackground)` | Whether a foreground transition should trigger re-validation (#185) |

**Why:** checkout timeout and resume are React Native AppState + AsyncStorage concerns; the decision logic is extracted so tests never need those APIs.

## entitlementUtils.ts additions

| Function | What it decides |
|---|---|
| `resolveOfflineEntitlement(cachedTier, hasEverBeenPremium)` | Offline fallback tier (#251, #248) |
| `shouldEvictOnDowngrade(requiredTier, resolvedTier)` | Whether a screen should navigate to paywall (#250) |

**Key rule:** `hasEverBeenPremium` must come from the server, NOT be inferred from `cachedTier` alone — a stale cache after a downgrade must not grant access.

**Tier order (for eviction):** free(0) < athlete(1) < longevity(2) < demo(99 — passes all gates).

## unlockCard.ts additions

| Function | What it decides |
|---|---|
| `shouldShowUnlockOnTierChange(previousTier, newTier)` | Upgrade-only unlock card — same-tier renewals never fire (#249) |

**Key rule:** demo tier excluded from both sides of the comparison; any `demo` argument returns false immediately.

## warningLifecycle.ts (new file)

| Function | What it decides |
|---|---|
| `shouldShowPaymentFailedWarning(latestFailedInvoiceId, dismissedForInvoiceId)` | Per-invoice dismiss — new failure always re-shows (#234, #235, #241) |
| `paymentWarningDismissKey(invoiceId)` | Stable AsyncStorage key including invoiceId |
| `shouldShowPortalErrorToast(error)` | Whether portal URL fetch error warrants a toast (#240) |
| `isUnavailablePlanError(errorCode)` | Pre-checkout plan availability check (#239) |

## vitest config
`wrapped-determinism.test.ts` uses `node:test` format and must be in the vitest `exclude` list — it's run separately via `node --import tsx --test`. Without exclusion vitest reports "No test suite found" and fails the run.
