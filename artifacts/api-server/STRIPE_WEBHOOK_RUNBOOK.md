# Stripe Webhook Runbook

## Endpoint

```
POST /api/stripe/webhook
```

Handles all Stripe lifecycle events: subscription renewals, cancellations, payment failures, etc. If this endpoint is unreachable, entitlement silently drifts (users keep paid access after cancellation, or lose it without notification).

---

## How the Webhook Is Registered

The webhook URL is **automatically registered** on every server startup via `stripe-replit-sync`:

```typescript
// artifacts/api-server/src/index.ts
const domain = process.env.REPLIT_DOMAINS?.split(",")[0];
await stripeSync.findOrCreateManagedWebhook(`https://${domain}/api/stripe/webhook`);
```

`findOrCreateManagedWebhook` is idempotent — if a webhook for that URL already exists in the Stripe dashboard, it is reused; otherwise a new one is created. The signing secret is stored in the Replit Stripe connector (not a raw env var) and fetched via the connector API on every call.

---

## Webhook Secret

The `STRIPE_WEBHOOK_SECRET` is **not** stored as a plain environment variable. It lives inside the **Stripe Replit Integration** (Integrations tab → Stripe) under `settings.webhook_secret`. The server fetches it on every webhook call via the Replit connectors API.

To confirm the secret is set:

1. Open the **Integrations** tab in the Replit workspace.
2. Select **Stripe → Manage**.
3. Confirm the connection status is **Connected** (green).
4. In the Stripe Dashboard → **Developers → Webhooks**, find the endpoint for your deployed domain and confirm **Signing secret** is populated.

If the secret is missing or the integration is disconnected, all webhook calls will return `400 Webhook Error` (signature verification fails) — never 500, so the endpoint is reachable but events are not processed.

---

## After Deployment: Checklist

Run this checklist after every deploy (initial or re-deploy to a new domain):

### 1. Confirm the Stripe integration is connected in production

The deployed environment must have the Stripe integration connected. In the Replit **Publish** pane, ensure the Stripe integration is included in the deployment environment variables. The server logs `"Stripe managed webhook configured"` on successful startup — check production logs for this line.

### 2. Verify the webhook URL in Stripe Dashboard

1. Go to [https://dashboard.stripe.com/webhooks](https://dashboard.stripe.com/webhooks).
2. Find the entry for `https://<your-deployed-domain>/api/stripe/webhook`.
3. Confirm the **Status** is **Enabled**.
4. Confirm the **Signing secret** is present (click "Reveal").

If the entry is missing, restart the deployed server — `initStripe()` runs `findOrCreateManagedWebhook` on every startup.

### 3. Send a test event from the Stripe Dashboard

1. Click the webhook endpoint entry in the Stripe Dashboard.
2. Click **Send test event**.
3. Select `payment_intent.created` (or any event).
4. Click **Send test webhook**.
5. Confirm the response shows **200** in the Stripe Dashboard event log.

### 4. Smoke test via CLI (optional)

```bash
# Install Stripe CLI: https://stripe.com/docs/stripe-cli
stripe login
stripe listen --forward-to https://<your-deployed-domain>/api/stripe/webhook &

# Trigger a test event
stripe trigger payment_intent.created
```

Expected output in Stripe CLI:
```
[200] payment_intent.created [evt_xxx]
```

### 5. Confirm server logs show no errors

In the deployment logs, search for `"Stripe webhook processing failed"`. This message only appears for genuine errors (bad signature, sync failure) — it should be absent for healthy test events.

---

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| `400 Missing stripe-signature header` | Request did not come from Stripe (or health-check without header) | Expected behaviour for non-Stripe callers. No action needed. |
| `400 Webhook Error` | Signature mismatch — webhook secret in connector does not match Stripe Dashboard | Reconnect the Stripe integration; restart the server to re-register the webhook. |
| `503` or no response | Server is down or the route path is wrong | Confirm the server is running (`/api/healthz` should respond). Confirm the deployed domain matches `REPLIT_DOMAINS`. |
| Stripe Dashboard shows 5xx | `express.json()` ran before the webhook route | This is a hard invariant — see `app.ts`. Do **not** move `express.json()` above the webhook route. |
| Subscription events are not updating entitlement | Webhook fires but events are not `invoice.payment_failed` / `customer.subscription.*` | Only those events trigger eager reconciliation; all events still sync the Stripe schema. Check `webhookHandlers.ts` for the event list. |

---

## Key Files

| File | Purpose |
|------|---------|
| `artifacts/api-server/src/app.ts` | Webhook route registration (must be before `express.json()`) |
| `artifacts/api-server/src/lib/webhookHandlers.ts` | Signature verification + event dispatch |
| `artifacts/api-server/src/lib/stripeClient.ts` | Credential fetching from Replit connector |
| `artifacts/api-server/src/index.ts` | `initStripe()` — managed webhook auto-registration on startup |
| `artifacts/api-server/src/routes/__tests__/stripe-webhook-smoke.test.ts` | Automated smoke tests (run in CI) |
