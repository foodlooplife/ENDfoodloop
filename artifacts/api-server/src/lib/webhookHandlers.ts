import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { getStripeSync, getUncachableStripeClient, isStripeConfigured } from "./stripeClient";
import { reconcileEntitlementByCustomerId } from "./billing";
import { hasConsentOrDefault } from "./consent";
import { sendPaymentFailedEmail } from "./mail";
import { logger } from "./logger";

/**
 * Stripe webhook handler. Delegates signature validation and stripe-schema
 * sync to stripe-replit-sync, then eagerly reconciles the affected user's
 * entitlement for payment-failure events so access is revoked without waiting
 * for the next request.
 *
 * Handled events (eager entitlement reconciliation):
 *   invoice.payment_failed          — card declined / retry exhausted
 *   customer.subscription.updated   — status transitions (active→past_due etc.)
 *   customer.subscription.deleted   — immediate cancellation; revokes access now
 *
 * All other events are still forwarded to stripe-replit-sync for schema
 * mirroring; we just skip the extra reconcile step for them.
 */

/**
 * Attempts to build a Stripe Billing Portal URL for the given customer so the
 * user can update their payment details directly. Falls back to a generic
 * deep-link if the portal session cannot be created (e.g. Stripe not fully
 * configured).
 */
async function billingPortalUrl(customerId: string): Promise<string> {
  const fallback =
    `https://${(process.env.REPLIT_DOMAINS ?? "").split(",")[0]?.trim() || "foodloop.life"}/billing`;

  if (!isStripeConfigured()) return fallback;

  try {
    const stripe = await getUncachableStripeClient();
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: fallback,
    });
    return session.url;
  } catch (err) {
    logger.warn({ err, customerId }, "Could not create billing portal session for payment-failed email; using fallback URL");
    return fallback;
  }
}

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
    // that indicate a payment status change. This covers:
    //   invoice.payment_failed          — card declined / retry exhausted
    //   customer.subscription.updated   — status transitions (active→past_due etc.)
    //   customer.subscription.deleted   — immediate cancellation revokes access
    const isEntitlementEvent =
      eventType === "invoice.payment_failed" ||
      eventType === "customer.subscription.updated" ||
      eventType === "customer.subscription.deleted";

    if (isEntitlementEvent && customerId) {
      try {
        await reconcileEntitlementByCustomerId(customerId);
      } catch {
        // Non-fatal: the next authenticated request will reconcile anyway.
      }

      // Send a payment-failed notification email only for the specific event
      // (not for generic subscription status updates). Fire-and-forget: a mail
      // failure must never block the webhook 200 response.
      if (eventType === "invoice.payment_failed") {
        void (async () => {
          try {
            const rows = await db
              .select({ id: usersTable.id, email: usersTable.email, name: usersTable.name })
              .from(usersTable)
              .where(eq(usersTable.stripeCustomerId, customerId!))
              .limit(1);
            const user = rows[0];

            // Skip if no user record or no email address on file.
            if (!user?.email) {
              logger.debug({ customerId }, "payment_failed email skipped: no user email");
              return;
            }

            // Skip if the user has revoked account_notifications consent.
            // This consent covers transactional billing/account emails and
            // defaults to granted (opt-out model) so new users — whose consent
            // rows may not yet be seeded — still receive critical payment alerts.
            // hasConsentOrDefault returns the catalogue's defaultGranted value
            // (true) when no row exists, preventing silent email suppression for
            // users who have never visited the Privacy Center.
            const canSend = await hasConsentOrDefault(user.id, "account_notifications");
            if (!canSend) {
              logger.debug({ userId: user.id, customerId }, "payment_failed email skipped: account_notifications consent revoked");
              return;
            }

            const portalUrl = await billingPortalUrl(customerId!);
            await sendPaymentFailedEmail(user.email, {
              name: user.name ?? null,
              portalUrl,
            });
          } catch (err) {
            // Non-fatal: log and continue. The webhook response is already sent.
            logger.warn({ err, customerId }, "payment_failed notification email failed");
          }
        })();
      }
    }
  }
}
