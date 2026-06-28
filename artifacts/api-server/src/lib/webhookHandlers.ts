import { getStripeSync } from "./stripeClient";
import { reconcileEntitlementByCustomerId } from "./billing";

/**
 * Stripe webhook handler. Delegates signature validation and stripe-schema
 * sync to stripe-replit-sync, then eagerly reconciles the affected user's
 * entitlement for payment-failure events so access is revoked without waiting
 * for the next request.
 *
 * Handled events:
 *   invoice.payment_failed          — card declined / retry exhausted
 *   customer.subscription.updated   — status transition to past_due / unpaid
 *
 * All other events are still forwarded to stripe-replit-sync for schema
 * mirroring; we just skip the extra reconcile step for them.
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

    // Parse the raw JSON to extract the event type + customer id BEFORE
    // delegating to sync (which validates the signature and throws on forgery).
    // If sync throws, we never reach the reconcile call, so there is no risk of
    // acting on an unverified payload.
    let eventType: string | undefined;
    let customerId: string | undefined;
    try {
      const body = JSON.parse(payload.toString("utf8")) as Record<string, unknown>;
      eventType = typeof body.type === "string" ? body.type : undefined;
      const dataObj = (body.data as Record<string, unknown> | undefined)?.object as
        | Record<string, unknown>
        | undefined;
      if (dataObj) {
        // invoice.payment_failed  → dataObj.customer
        // customer.subscription.updated → dataObj.customer
        const raw = dataObj.customer;
        customerId = typeof raw === "string" ? raw : undefined;
      }
    } catch {
      // Non-JSON body — let sync handle validation and raise its own error.
    }

    // Validate signature + mirror stripe schema (may throw on invalid sig).
    const sync = await getStripeSync();
    await sync.processWebhook(payload, signature);

    // After the schema is updated, eagerly reconcile entitlement for events
    // that indicate a payment problem.
    const isPaymentFailure =
      eventType === "invoice.payment_failed" ||
      (eventType === "customer.subscription.updated" &&
        customerId !== undefined);

    if (isPaymentFailure && customerId) {
      try {
        await reconcileEntitlementByCustomerId(customerId);
      } catch {
        // Non-fatal: the next authenticated request will reconcile anyway.
      }
    }
  }
}
