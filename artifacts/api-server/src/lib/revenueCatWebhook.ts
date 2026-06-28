import crypto from "crypto";
import { eq } from "drizzle-orm";
import { db, usersTable, purchasesTable, type EntitlementTier } from "@workspace/db";

/**
 * RevenueCat webhook payload shape (subset we act on).
 * Full schema: https://www.revenuecat.com/docs/webhooks
 */
interface RCWebhookBody {
  event?: {
    type?: string;
    app_user_id?: string;
    aliases?: string[];
    entitlement_ids?: string[];
    product_id?: string;
    currency?: string;
    price?: number;
    period_type?: string;
    expiration_at_ms?: number;
    store?: string;
    environment?: string;
  };
  api_version?: string;
}

const GRANT_EVENTS = new Set([
  "INITIAL_PURCHASE",
  "RENEWAL",
  "PRODUCT_CHANGE",
  "RESUBSCRIBE",
  "UNCANCELLATION",
  "SUBSCRIBER_ALIAS",
]);

const REVOKE_EVENTS = new Set([
  "CANCELLATION",
  "EXPIRATION",
  "BILLING_ISSUE",
]);

/**
 * Maps a RevenueCat `event.type` to the entitlement action we should take.
 */
function eventAction(eventType: string): "grant" | "revoke" | "ignore" {
  if (GRANT_EVENTS.has(eventType)) return "grant";
  if (REVOKE_EVENTS.has(eventType)) return "revoke";
  return "ignore";
}

/**
 * Derives the FoodLoop EntitlementTier from RevenueCat entitlement IDs.
 * RevenueCat uses a single "premium" entitlement; we map it to "athlete"
 * (the base paid tier) unless the product ID indicates "longevity".
 */
function tierFromEntitlements(
  entitlementIds: string[] | undefined,
  productId: string | undefined,
): EntitlementTier {
  if (!entitlementIds || entitlementIds.length === 0) return "free";
  if (productId?.includes("longevity")) return "longevity";
  return "athlete";
}

/**
 * Validates a RevenueCat webhook request.
 *
 * RevenueCat signs webhooks with HMAC-SHA256 using the shared secret set in
 * the RC dashboard under Project Settings → Webhooks. The signature is in the
 * `X-RevenueCat-Signature` header.
 *
 * If `REVENUECAT_WEBHOOK_SECRET` is not set, signature validation is skipped
 * (useful in development / test-store flows where the header may be absent).
 */
export function validateRevenueCatSignature(
  rawBody: Buffer,
  signature: string | undefined,
): boolean {
  const secret = process.env.REVENUECAT_WEBHOOK_SECRET;
  if (!secret) return true; // No secret configured → accept (dev/test mode)
  if (!signature) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  return crypto.timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"));
}

/**
 * Processes a RevenueCat webhook event:
 *  1. Extracts the app_user_id (which we set to the Clerk userId on the client)
 *  2. Grants or revokes the premium entitlement on the user record
 *  3. Optionally records a purchase row for audit
 */
export async function processRevenueCatWebhook(body: RCWebhookBody): Promise<void> {
  const event = body.event;
  if (!event?.type) return;

  const action = eventAction(event.type);
  if (action === "ignore") return;

  const appUserId = event.app_user_id;
  if (!appUserId) return;

  const users = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, appUserId))
    .limit(1);

  const user = users[0];
  if (!user) return;

  if (action === "grant") {
    const tier = tierFromEntitlements(event.entitlement_ids, event.product_id);

    if (user.entitlement !== tier) {
      await db
        .update(usersTable)
        .set({ entitlement: tier })
        .where(eq(usersTable.id, user.id));
    }

    if (event.product_id) {
      const existing = await db
        .select({ id: purchasesTable.id })
        .from(purchasesTable)
        .where(eq(purchasesTable.userId, user.id))
        .limit(1);

      if (existing.length === 0) {
        await db.insert(purchasesTable).values({
          userId: user.id,
          provider: "revenuecat",
          productId: event.product_id,
          amount: event.price != null ? String(event.price) : null,
          currency: event.currency ?? null,
          status: "active",
        });
      }
    }
  } else {
    if (user.entitlement !== "free") {
      await db
        .update(usersTable)
        .set({ entitlement: "free" })
        .where(eq(usersTable.id, user.id));
    }
  }
}
