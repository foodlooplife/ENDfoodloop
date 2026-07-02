---
name: stripe-replit-sync integration quirks
description: Credential proxy field names, esbuild externalization, and backfill method choices for stripe-replit-sync in this monorepo.
---

## Credential proxy field names

The Replit connectors API (`/api/v2/connection?connector_names=stripe`) returns:
- `items[0].settings.secret` — the Stripe secret key (NOT `secret_key`)
- `items[0].settings.publishable` — the publishable key
- Header must be `"x-replit-token": xReplitToken` (hyphen, not underscore `X_REPLIT_TOKEN`)

**Why:** The live API was verified via curl. Using `X_REPLIT_TOKEN` or `settings.secret_key` silently returned "not connected" even when credentials existed.

## esbuild must externalize stripe-replit-sync

Add `"stripe-replit-sync"` to the `external` array in `artifacts/api-server/build.mjs`.

**Why:** esbuild bundles the library into `dist/index.mjs`, which shifts `__dirname`. Inside `runMigrations`, the migrations directory is resolved via `path.resolve(__dirname, "./migrations")`. When bundled, this resolves to `api-server/dist/migrations` (which doesn't exist), so migrations silently skip with no error — the server logs "Stripe schema ready" but the stripe schema is empty. Externalizing keeps the library resolved from `node_modules` at runtime, preserving the correct `__dirname`.

## Use explicit sync methods instead of syncBackfill

Call `syncProducts()`, `syncPrices()`, `syncSubscriptions()` in parallel instead of `syncBackfill()`.

**Why:** `syncBackfill()` completed instantly and left tables empty. The targeted sync methods reliably pulled data from the Stripe API (verified: "4 items synced" in logs).

## Symptom if this regresses

Membership/plans screen shows ONLY the Free plan even though Stripe products exist and `isStripeConfigured()` is true. `isStripeConfigured()` only checks env presence, not that credential fetch actually succeeds — a wrong field name fails silently inside `syncProducts`/`syncBackfill`, leaving `stripe.products`/`stripe.prices` empty while startup logs still say "Stripe schema ready". Diagnose by querying `stripe.products`/`stripe.prices` directly, not just checking `isStripeConfigured()`.

## How to apply

In `artifacts/api-server/src/index.ts` `initStripe`:
```ts
Promise.all([
  stripeSync.syncProducts(),
  stripeSync.syncPrices(),
  stripeSync.syncSubscriptions(),
])
```

In `artifacts/api-server/src/lib/stripeClient.ts` and `scripts/src/stripeClient.ts`:
```ts
headers: { "x-replit-token": xReplitToken }
// ...
const settings = data.items?.[0]?.settings;
if (!settings?.secret) throw new Error(...);
return { secretKey: settings.secret };
```
