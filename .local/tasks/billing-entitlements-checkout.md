# Billing: Full Entitlement, Checkout & Test Suite

## What & Why
The Stripe billing integration has a complete set of edge-case gaps: premium features stay unlocked after cancellation, a stuck checkout can permanently block the UI, webhooks may be unreachable after deployment, and over a dozen entitlement edge cases (grace period, offline fallback, tier self-correction, downgrade eviction) have no test coverage. Additionally, the billing test typecheck is broken, silently hiding real regressions.

## Done looks like
- **Premium lock after cancellation (#185):** on subscription cancellation the entitlement check immediately returns `free` (not on next webhook); `billingSync` re-validates on every app foreground; test confirms features are locked within one sync cycle after cancellation.
- **Stuck checkout recovery (#186, #252):** a 30 s timeout in the Stripe checkout WebView shows a "Zurück" button that cancels the pending intent and returns the user to the paywall cleanly; `resume-checkout` survives a force-quit and a re-open.
- **Checkout resume after force-quit (#253):** if the app is force-quit during checkout, the pending `sessionId` is persisted; on next launch the user is offered "Bestellung abschließen?" with a direct link back into the Stripe session.
- **Stripe webhook reachability (#187):** a deployment smoke-test script (runnable via the validation skill) sends a test webhook event to `$REPLIT_DOMAINS/api/billing/webhook` and asserts a 200 response; documented in `EAS_BUILD.md`.
- **Unlock card dismiss timer (#254):** a test asserts the unlock card closes after its 4 s timer AND on explicit tap; the timer is clearable on unmount.
- **Offline entitlement fallback (#251):** when the entitlement check fails offline, the last known tier is shown (not `free`); a test mocks network failure and asserts the cached tier is used with a "Offline" badge.
- **Downgrade eviction (#250):** when a user downgrades, premium-only screens they're already viewing navigate back to the paywall within one sync cycle; test covers the navigation event.
- **Lapsed subscription warning (#234):** a push notification is sent when a payment fails (webhook `invoice.payment_failed`); dismissing the warning persists a flag so it doesn't reappear on every launch (#235) but reappears on a new failure (#241).
- **Unavailable plan warning (#239):** before opening Stripe checkout, the app verifies the selected plan is still active; shows a clear "Nicht mehr verfügbar" error instead of a failed checkout.
- **Billing portal error (#240):** if the billing-portal URL can't be fetched, a clear error toast is shown (not a blank screen).
- **Grace period reliability (#232):** the cancel grace period uses the Stripe `cancel_at_period_end` timestamp (server-authoritative), never a client-side timer; test confirms it survives a race with a concurrent sync.
- **Stale tier self-correction (#243):** after an interrupted payment flow, the next foreground sync always re-fetches the tier from the server; test confirms stale `premium` reverts to `free` on reconnect.
- **Free user premium block during outage (#248):** free users never see premium content even when the entitlement server is down; offline fallback defaults to `free` for users who have never had a premium tier.
- **Upgrade-only unlock card (#249):** the unlock card only reappears when the user's tier increases (not on every login); test confirms it stays hidden after a same-tier renewal.
- **Billing test typecheck fixed (#233, #255):** the billing test file typechecks cleanly under `pnpm run typecheck`; no `any` suppressions hiding real type errors.
- **Billing tests run in CI (#256):** the billing test suite is registered as a validation step and confirmed to run (not skip) in the normal `pnpm test` / vitest invocation.
- All typechecks pass.

## Out of scope
- Adding new subscription tiers or pricing changes.
- Shopify or RevenueCat integration.

## Steps
1. **Fix billing typecheck + test runner (#233, #255, #256)** — fix the type errors in billing test files; register the suite as a validation step; confirm all billing tests actually execute.
2. **Cancellation & grace period entitlement (#185, #232)** — re-validate on foreground; use server `cancel_at_period_end`; test covers lock-within-one-sync and grace-period race.
3. **Stuck checkout recovery & resume (#186, #252, #253)** — 30 s timeout + "Zurück" button; persist `sessionId`; resume-on-launch prompt; confirm force-quit round-trip.
4. **Offline fallback & stale-tier correction (#243, #248, #251)** — cached tier for offline; `free` default for never-premium; server re-fetch on reconnect clears stale premium.
5. **Warning lifecycle (#234, #235, #239, #240, #241)** — push on `invoice.payment_failed`; dismiss persists; re-shows on new failure; unavailable-plan pre-check; portal error toast.
6. **Downgrade & tier-change edge cases (#249, #250, #254)** — downgrade navigation eviction; upgrade-only unlock card; unlock card dismiss timer test.
7. **Stripe webhook smoke-test (#187)** — validation-skill script that hits the webhook endpoint post-deployment and asserts 200.

## Relevant files
- `artifacts/health-coach/lib/billingSync.ts`
- `artifacts/health-coach/lib/billingSync.test.ts`
- `artifacts/health-coach/lib/entitlementUtils.ts`
- `artifacts/health-coach/lib/entitlementUtils.test.ts`
- `artifacts/health-coach/lib/unlockCard.ts`
- `artifacts/health-coach/lib/unlockCard.test.ts`
- `artifacts/api-server/src/lib/billing.test.ts`
- `artifacts/api-server/src/routes/__tests__/billing-webhook.test.ts`
- `artifacts/api-server/src/routes/__tests__/billing-sync.test.ts`
- `artifacts/api-server/src/routes/__tests__/billing-return.test.ts`
- `artifacts/api-server/src/routes/__tests__/checkout-idempotency.test.ts`
