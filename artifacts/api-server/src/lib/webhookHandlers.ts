import { getStripeSync } from "./stripeClient";

/**
 * Minimal Stripe webhook handler. It does nothing beyond delegating to
 * stripe-replit-sync, which validates the signature and keeps the local
 * `stripe` schema in sync. All entitlement logic is derived from that synced
 * data at request time (see lib/billing.ts) — never inside this handler.
 */
export class WebhookHandlers {
  static async processWebhook(payload: Buffer, signature: string): Promise<void> {
    if (!Buffer.isBuffer(payload)) {
      throw new Error(
        "STRIPE WEBHOOK ERROR: Payload must be a Buffer. " +
          "Received type: " +
          typeof payload +
          ". This usually means express.json() parsed the body before reaching this handler. " +
          "FIX: Ensure webhook route is registered BEFORE app.use(express.json()).",
      );
    }

    const sync = await getStripeSync();
    await sync.processWebhook(payload, signature);
  }
}
