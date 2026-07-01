import type { Request, Response, NextFunction, RequestHandler } from "express";
import { sql, eq, and } from "drizzle-orm";
import {
  db,
  usersTable,
  purchasesTable,
  type User,
  type EntitlementTier,
} from "@workspace/db";
import { getUncachableStripeClient, isStripeConfigured } from "./stripeClient";
import { logger } from "./logger";

/**
 * Billing / entitlement service.
 *
 * The effective entitlement tier is the HIGHEST of:
 *   1. Stripe — mirrored locally into the `stripe` schema by stripe-replit-sync
 *      (kept fresh by webhooks). Reconciled at request time via
 *      `reconcileEntitlement` and denormalized onto `users.entitlement`.
 *   2. Store (RevenueCat / App Store / Google Play) — cached on
 *      `users.storeEntitlement` / `users.storeEntitlementExpiresAt`, set by
 *      the RevenueCat webhook handler. A lazy re-check in reconcileEntitlement
 *      ensures an expired `storeEntitlementExpiresAt` never counts, even when
 *      a webhook was missed.
 *
 * Cancellation / refund events downgrade gating promptly via the webhook
 * handler (`handleRevenueCatWebhook`). Any residual stale cache is cleared by
 * the lazy expiry check on every subsequent authenticated request.
 */

const ENTITLED_STATUSES = ["active", "trialing"];
const PAST_DUE_STATUSES = ["past_due", "unpaid"];

interface ActiveSubRow {
  subscription_id: string;
  status: string | null;
  current_period_end: number | null;
  cancel_at_period_end: boolean | null;
  price_id: string | null;
  unit_amount: number | null;
  currency: string | null;
  tier: string | null;
}

function isEntitlementTier(value: string | null): value is EntitlementTier {
  return (
    value === "free" ||
    value === "athlete" ||
    value === "longevity" ||
    value === "demo"
  );
}

const TIER_RANK: Record<EntitlementTier, number> = {
  free: 0,
  athlete: 1,
  longevity: 2,
  demo: 3,
};

function higherTier(a: EntitlementTier, b: EntitlementTier): EntitlementTier {
  return TIER_RANK[a] >= TIER_RANK[b] ? a : b;
}

/**
 * Resolves the entitling tier carried by an active/trialing Stripe subscription
 * row, applying a lazy grace-period cutoff for cancelled subscriptions.
 *
 * When a user cancels with `cancel_at_period_end = true`, Stripe keeps the
 * subscription `active` until `current_period_end` passes, then transitions it
 * to `canceled` (and fires `customer.subscription.deleted`). Normally the synced
 * `stripe` schema reflects that promptly, but if the webhook is delayed or lost
 * the row can linger as `active` with a `current_period_end` already in the
 * past. This guard ensures such a lapsed grace period downgrades to "free"
 * immediately — access stays open *during* the grace period and closes once it
 * lapses. Non-cancelling subscriptions are unaffected (their period_end is just
 * the next renewal date and is refreshed by renewal webhooks).
 */
function stripeRowTier(row: ActiveSubRow | null): EntitlementTier {
  if (!row || !isEntitlementTier(row.tier)) return "free";
  if (
    row.cancel_at_period_end === true &&
    row.current_period_end != null &&
    row.current_period_end * 1000 <= Date.now()
  ) {
    return "free";
  }
  return row.tier;
}

/**
 * Returns true when the local `stripe` schema has been provisioned (i.e. the
 * integration has been connected and migrations have run at least once).
 */
async function stripeSchemaReady(): Promise<boolean> {
  try {
    const res = await db.execute(
      sql`SELECT to_regclass('stripe.subscriptions') AS t`,
    );
    const rows = res.rows as Array<{ t: string | null }>;
    return !!rows[0]?.t;
  } catch {
    return false;
  }
}

/**
 * Finds the user's currently entitling subscription (active/trialing) joined
 * through to the product `tier` metadata.
 */
async function activeSubscriptionForCustomer(
  customerId: string,
): Promise<ActiveSubRow | null> {
  const res = await db.execute(sql`
    SELECT
      s.id AS subscription_id,
      s.status::text AS status,
      s.current_period_end,
      s.cancel_at_period_end,
      pr.id AS price_id,
      pr.unit_amount,
      pr.currency,
      prod.metadata->>'tier' AS tier
    FROM stripe.subscriptions s
    JOIN stripe.subscription_items si ON si.subscription = s.id
    JOIN stripe.prices pr ON pr.id = si.price
    JOIN stripe.products prod ON prod.id = pr.product
    WHERE s.customer = ${customerId}
      AND s.status::text IN ('active', 'trialing')
      AND prod.metadata->>'tier' IS NOT NULL
    ORDER BY s.created DESC
    LIMIT 1
  `);
  const rows = res.rows as unknown as ActiveSubRow[];
  return rows[0] ?? null;
}

/**
 * Finds the most recent past_due or unpaid subscription for this customer.
 * Used to surface a payment-failure banner in the app.
 */
async function pastDueSubscriptionForCustomer(
  customerId: string,
): Promise<ActiveSubRow | null> {
  const res = await db.execute(sql`
    SELECT
      s.id AS subscription_id,
      s.status::text AS status,
      s.current_period_end,
      s.cancel_at_period_end,
      pr.id AS price_id,
      pr.unit_amount,
      pr.currency,
      prod.metadata->>'tier' AS tier
    FROM stripe.subscriptions s
    JOIN stripe.subscription_items si ON si.subscription = s.id
    JOIN stripe.prices pr ON pr.id = si.price
    JOIN stripe.products prod ON prod.id = pr.product
    WHERE s.customer = ${customerId}
      AND s.status::text IN ('past_due', 'unpaid')
      AND prod.metadata->>'tier' IS NOT NULL
    ORDER BY s.created DESC
    LIMIT 1
  `);
  const rows = res.rows as unknown as ActiveSubRow[];
  return rows[0] ?? null;
}

/**
 * Looks up a user by their Stripe customer id and reconciles their entitlement.
 * Used by webhook handlers to eagerly sync after payment events.
 */
export async function reconcileEntitlementByCustomerId(
  customerId: string,
): Promise<void> {
  if (!(await stripeSchemaReady())) return;
  const res = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.stripeCustomerId, customerId))
    .limit(1);
  const user = res[0];
  if (!user) return;
  await reconcileEntitlement(user);
}

/**
 * Idempotently records a subscription as a `purchases` row. One row per
 * subscription id; re-reconciling does not create duplicates.
 */
async function recordSubscriptionPurchase(
  userId: string,
  row: ActiveSubRow,
): Promise<void> {
  const existing = await db
    .select({ id: purchasesTable.id })
    .from(purchasesTable)
    .where(
      and(
        eq(purchasesTable.userId, userId),
        eq(purchasesTable.provider, "stripe"),
        eq(purchasesTable.productId, row.subscription_id),
      ),
    )
    .limit(1);

  if (existing.length > 0) return;

  await db.insert(purchasesTable).values({
    userId,
    provider: "stripe",
    productId: row.subscription_id,
    amount:
      row.unit_amount != null ? (row.unit_amount / 100).toFixed(2) : null,
    currency: row.currency,
    status: row.status,
  });
}

// ---------------------------------------------------------------------------
// Store entitlement (RevenueCat / App Store / Google Play)
// ---------------------------------------------------------------------------

/**
 * Resolves the user's effective store entitlement tier by applying a lazy
 * expiry check to the cached `storeEntitlement` / `storeEntitlementExpiresAt`
 * columns.
 *
 * - If `storeEntitlementExpiresAt` is in the past → the subscription has
 *   lapsed (possibly with a missed webhook). Clear the cached columns and
 *   return "free" so gating is enforced immediately.
 * - If the entitlement is still valid → return the cached tier.
 * - If no store entitlement is recorded → return "free".
 *
 * This is the "lightweight lazy re-check" described in the task: it adds zero
 * external calls and runs on every authenticated request via reconcileEntitlement.
 */
async function lazyCheckStoreEntitlement(user: User): Promise<EntitlementTier> {
  if (!user.storeEntitlement) return "free";

  const expiresAt = user.storeEntitlementExpiresAt;

  // Treat as expired if expiry is set and has passed.
  if (expiresAt !== null && expiresAt <= new Date()) {
    await db
      .update(usersTable)
      .set({ storeEntitlement: null, storeEntitlementExpiresAt: null })
      .where(eq(usersTable.id, user.id));
    return "free";
  }

  const tier = user.storeEntitlement;
  return isEntitlementTier(tier) ? tier : "free";
}

/**
 * Persists a store entitlement grant from a RevenueCat webhook event.
 * Called by `handleRevenueCatWebhook` for purchase/renewal events.
 */
async function grantStoreEntitlement(
  userId: string,
  tier: EntitlementTier,
  expiresAt: Date | null,
): Promise<void> {
  await db
    .update(usersTable)
    .set({ storeEntitlement: tier, storeEntitlementExpiresAt: expiresAt })
    .where(eq(usersTable.id, userId));
}

/**
 * Clears the cached store entitlement immediately. Called by
 * `handleRevenueCatWebhook` for EXPIRATION and REFUND events.
 */
async function revokeStoreEntitlement(userId: string): Promise<void> {
  await db
    .update(usersTable)
    .set({ storeEntitlement: null, storeEntitlementExpiresAt: null })
    .where(eq(usersTable.id, userId));
}

// ---------------------------------------------------------------------------
// RevenueCat webhook payload types
// ---------------------------------------------------------------------------

interface RCWebhookEvent {
  type: string;
  app_user_id: string;
  original_app_user_id?: string;
  entitlement_id?: string | null;
  entitlement_ids?: string[] | null;
  expiration_at_ms?: number | null;
  product_id?: string | null;
  store?: string;
}

interface RCWebhookBody {
  api_version?: string;
  event?: RCWebhookEvent;
}

/**
 * Grants events: the user purchased or renewed a subscription. Set the store
 * entitlement using the event's expiry.
 */
const RC_GRANT_EVENTS = new Set([
  "INITIAL_PURCHASE",
  "RENEWAL",
  "PRODUCT_CHANGE",
  "UNCANCELLATION",
  "TRANSFER",
]);

/**
 * Cancellation events: the subscription was cancelled but remains valid until
 * `expiration_at_ms`. We update the expiry so the lazy check handles the
 * cutoff correctly (the entitlement itself stays set until the period ends).
 */
const RC_CANCEL_EVENTS = new Set(["CANCELLATION"]);

/**
 * Revocation events: access should be removed immediately.
 */
const RC_REVOKE_EVENTS = new Set([
  "EXPIRATION",
  "REFUND",
  "SUBSCRIBER_DELETED",
]);

/**
 * Processes a verified RevenueCat webhook body.
 *
 * Resolves the `app_user_id` to one of our `users` rows (the app should
 * identify RC customers using the internal user UUID so the two IDs match
 * directly). Applies the appropriate grant / update / revoke to the cached
 * store entitlement columns so gating is updated without waiting for the next
 * request.
 *
 * Signature / auth verification is done by the webhook route handler in
 * `app.ts` BEFORE this function is called.
 */
export async function handleRevenueCatWebhook(
  body: RCWebhookBody,
): Promise<void> {
  const event = body.event;
  if (!event) return;

  const { type, app_user_id, original_app_user_id } = event;

  // Resolve the app_user_id to our users table. We try both the aliased id
  // and the original id (RC can alias users).
  const candidates = [app_user_id, original_app_user_id].filter(
    (id): id is string => typeof id === "string" && id.length > 0,
  );

  let user: User | undefined;
  for (const candidate of candidates) {
    const rows = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, candidate))
      .limit(1);
    if (rows[0]) {
      user = rows[0];
      break;
    }
  }

  if (!user) {
    // Unknown user — log at debug level and skip silently.
    logger.debug(
      { type, app_user_id, original_app_user_id },
      "RevenueCat webhook: no matching user found",
    );
    return;
  }

  // Determine which FoodLoop tier this entitlement maps to.
  const entitlementIds = [
    ...(event.entitlement_ids ?? []),
    event.entitlement_id,
  ].filter((id): id is string => typeof id === "string" && id.length > 0);

  // Pick the highest-ranked recognised tier from the entitlement list.
  let tier: EntitlementTier = "free";
  for (const id of entitlementIds) {
    if (isEntitlementTier(id) && TIER_RANK[id] > TIER_RANK[tier]) {
      tier = id;
    }
  }

  const expiresAtMs = event.expiration_at_ms;
  const expiresAt =
    typeof expiresAtMs === "number" && expiresAtMs > 0
      ? new Date(expiresAtMs)
      : null;

  if (RC_GRANT_EVENTS.has(type)) {
    if (tier === "free") {
      // No recognised entitlement in the payload — skip without clearing
      // (another entitlement for a different tier may still be active).
      logger.debug(
        { type, app_user_id: user.id, entitlementIds },
        "RevenueCat grant event with no recognised tier — skipped",
      );
      return;
    }
    await grantStoreEntitlement(user.id, tier, expiresAt);
    logger.info(
      { type, userId: user.id, tier, expiresAt },
      "RevenueCat: store entitlement granted",
    );
  } else if (RC_CANCEL_EVENTS.has(type)) {
    // Subscription was cancelled. Access is still valid until expiresAt.
    // Update the expiry so the lazy check enforces the cutoff even if the
    // EXPIRATION webhook is lost.
    if (user.storeEntitlement) {
      await db
        .update(usersTable)
        .set({ storeEntitlementExpiresAt: expiresAt })
        .where(eq(usersTable.id, user.id));
      logger.info(
        { type, userId: user.id, expiresAt },
        "RevenueCat: store entitlement cancellation recorded",
      );
    }
  } else if (RC_REVOKE_EVENTS.has(type)) {
    await revokeStoreEntitlement(user.id);
    logger.info(
      { type, userId: user.id },
      "RevenueCat: store entitlement revoked",
    );
  } else {
    // BILLING_ISSUE, PRODUCT_CHANGE_UPCOMING, etc. — no immediate action;
    // the lazy expiry check handles any access that should have lapsed.
    logger.debug(
      { type, userId: user.id },
      "RevenueCat: unhandled event type — no change to store entitlement",
    );
  }
}

// ---------------------------------------------------------------------------
// Core entitlement reconciliation
// ---------------------------------------------------------------------------

/**
 * Resolves the user's current entitlement tier from synced Stripe data and
 * denormalizes it onto the `users` row + a `purchases` record. Safe to call on
 * every request: it short-circuits when Stripe is not configured / has no
 * customer, and only writes when something actually changed.
 *
 * Resolution order (highest wins):
 *   0. Demo account flag → always "demo" (bypasses all payment checks)
 *   1. Active trial (trialTier + trialEndsAt in the future)
 *   2. Stripe-derived tier (from the webhook-synced local `stripe` schema)
 *   3. Store-derived tier (from cached `storeEntitlement`, after lazy expiry)
 */
export async function reconcileEntitlement(
  user: User,
): Promise<EntitlementTier> {
  // 0. Demo account short-circuit — no payment checks required.
  if (user.isDemoAccount) {
    if (user.entitlement !== "demo") {
      await db
        .update(usersTable)
        .set({ entitlement: "demo" })
        .where(eq(usersTable.id, user.id));
    }
    return "demo";
  }

  // 0b. Time-limited demo mode — 30-day grant via POST /billing/demo.
  if (user.demoExpiresAt !== null && user.demoExpiresAt !== undefined) {
    if (user.demoExpiresAt > new Date()) {
      if (user.entitlement !== "demo") {
        await db
          .update(usersTable)
          .set({ entitlement: "demo" })
          .where(eq(usersTable.id, user.id));
      }
      return "demo";
    }
    // Expired — clear the flag so subsequent requests skip this branch.
    await db
      .update(usersTable)
      .set({ demoExpiresAt: null })
      .where(eq(usersTable.id, user.id));
  }

  // 1. Active trial check.
  let trialTier: EntitlementTier = "free";
  if (
    user.trialTier &&
    isEntitlementTier(user.trialTier) &&
    user.trialEndsAt !== null &&
    user.trialEndsAt > new Date()
  ) {
    trialTier = user.trialTier as EntitlementTier;
  }

  // 2. Lazy store-entitlement expiry check (no external call).
  const storeTier = await lazyCheckStoreEntitlement(user);

  // 2. Stripe-derived tier.
  let stripeTier: EntitlementTier = "free";

  if (user.stripeCustomerId && (await stripeSchemaReady())) {
    const row = await activeSubscriptionForCustomer(user.stripeCustomerId);
    stripeTier = stripeRowTier(row);
    const subId = row?.subscription_id ?? null;

    if (user.stripeSubscriptionId !== subId) {
      await db
        .update(usersTable)
        .set({ stripeSubscriptionId: subId })
        .where(eq(usersTable.id, user.id));
    }

    if (row && stripeTier !== "free") {
      await recordSubscriptionPurchase(user.id, row);
    }
  } else if (!user.stripeCustomerId && user.stripeSubscriptionId) {
    // Orphaned subscription id — clear it.
    await db
      .update(usersTable)
      .set({ stripeSubscriptionId: null })
      .where(eq(usersTable.id, user.id));
  }

  // 3. Effective tier = highest of all sources (trial, Stripe, store).
  const effectiveTier = [stripeTier, storeTier, trialTier].reduce(higherTier);

  // 4. Denormalize onto the users row only when something changed.
  if (user.entitlement !== effectiveTier) {
    await db
      .update(usersTable)
      .set({ entitlement: effectiveTier })
      .where(eq(usersTable.id, user.id));
  }

  return effectiveTier;
}

/**
 * Resolves entitlement by querying the **live Stripe API** directly (not the
 * webhook-synced local `stripe` schema). Use this on the success return path
 * from the checkout in-app browser to eliminate the webhook race condition —
 * the app calls this immediately after the browser closes, before the webhook
 * has had time to arrive and be processed.
 *
 * The function lists the customer's active subscriptions from Stripe, maps
 * the first entitled one to a tier via product metadata, persists the result,
 * and returns the new tier.
 */
export async function reconcileEntitlementFromStripe(
  user: User,
): Promise<EntitlementTier> {
  // 0. Demo account — same short-circuit as reconcileEntitlement.
  if (user.isDemoAccount) {
    if (user.entitlement !== "demo") {
      await db
        .update(usersTable)
        .set({ entitlement: "demo" })
        .where(eq(usersTable.id, user.id));
    }
    return "demo";
  }

  if (!user.stripeCustomerId || !isStripeConfigured()) {
    return reconcileEntitlement(user);
  }

  try {
    const stripe = await getUncachableStripeClient();
    const subs = await stripe.subscriptions.list({
      customer: user.stripeCustomerId,
      status: "active",
      expand: ["data.items.data.price.product"],
      limit: 5,
    });

    let stripeTier: EntitlementTier = "free";
    let subId: string | null = null;

    for (const sub of subs.data) {
      for (const item of sub.items.data) {
        const product = item.price.product;
        if (typeof product === "object" && "metadata" in product) {
          const t = (product as { metadata: Record<string, string> }).metadata
            .tier;
          if (isEntitlementTier(t) && t !== "free") {
            stripeTier = t;
            subId = sub.id;
            break;
          }
        }
      }
      if (stripeTier !== "free") break;
    }

    // Also check trialing subscriptions
    if (stripeTier === "free") {
      const trialSubs = await stripe.subscriptions.list({
        customer: user.stripeCustomerId,
        status: "trialing",
        expand: ["data.items.data.price.product"],
        limit: 5,
      });
      for (const sub of trialSubs.data) {
        for (const item of sub.items.data) {
          const product = item.price.product;
          if (typeof product === "object" && "metadata" in product) {
            const t = (product as { metadata: Record<string, string> }).metadata
              .tier;
            if (isEntitlementTier(t) && t !== "free") {
              stripeTier = t;
              subId = sub.id;
              break;
            }
          }
        }
        if (stripeTier !== "free") break;
      }
    }

    if (user.stripeSubscriptionId !== subId) {
      await db
        .update(usersTable)
        .set({ stripeSubscriptionId: subId })
        .where(eq(usersTable.id, user.id));
    }

    // 1. Active trial tier (same logic as reconcileEntitlement).
    let trialTier: EntitlementTier = "free";
    if (
      user.trialTier &&
      isEntitlementTier(user.trialTier) &&
      user.trialEndsAt !== null &&
      user.trialEndsAt > new Date()
    ) {
      trialTier = user.trialTier as EntitlementTier;
    }

    // Merge Stripe + store + trial — highest tier wins.
    const storeTier = await lazyCheckStoreEntitlement(user);
    const effectiveTier = [stripeTier, storeTier, trialTier].reduce(higherTier);

    if (user.entitlement !== effectiveTier) {
      await db
        .update(usersTable)
        .set({ entitlement: effectiveTier })
        .where(eq(usersTable.id, user.id));
    }

    return effectiveTier;
  } catch {
    // Fall back to the DB-synced path if Stripe API call fails
    return reconcileEntitlement(user);
  }
}

export interface PlanPrice {
  id: string;
  unitAmount: number | null;
  currency: string;
  interval: string | null;
  intervalCount: number | null;
}

export interface Plan {
  tier: EntitlementTier;
  name: string;
  description: string | null;
  prices: PlanPrice[];
}

const FREE_PLAN: Plan = {
  tier: "free",
  name: "FoodLoop Free",
  description:
    "Dein Biological Score, der tägliche Check-in und die Basis-Insights — kostenlos.",
  prices: [],
};

interface PlanRow {
  product_id: string;
  name: string | null;
  description: string | null;
  tier: string | null;
  price_id: string;
  unit_amount: number | null;
  currency: string | null;
  interval: string | null;
  interval_count: number | null;
}

/**
 * Lists the purchasable tiers (Free synthetic + Stripe products carrying a
 * `tier` metadata key). Degrades to Free-only when Stripe isn't connected.
 */
export async function listPlans(): Promise<Plan[]> {
  if (!isStripeConfigured() || !(await stripeSchemaReady())) {
    return [FREE_PLAN];
  }

  const res = await db.execute(sql`
    SELECT
      prod.id AS product_id,
      prod.name,
      prod.description,
      prod.metadata->>'tier' AS tier,
      pr.id AS price_id,
      pr.unit_amount,
      pr.currency,
      pr.recurring->>'interval' AS interval,
      (pr.recurring->>'interval_count')::int AS interval_count
    FROM stripe.products prod
    JOIN stripe.prices pr ON pr.product = prod.id
    WHERE prod.active = true
      AND pr.active = true
      AND prod.metadata->>'tier' IN ('athlete', 'longevity')
    ORDER BY pr.unit_amount ASC NULLS FIRST
  `);
  const rows = res.rows as unknown as PlanRow[];

  const byTier = new Map<EntitlementTier, Plan>();
  for (const r of rows) {
    if (!isEntitlementTier(r.tier) || r.tier === "free") continue;
    let plan = byTier.get(r.tier);
    if (!plan) {
      plan = {
        tier: r.tier,
        name: r.name ?? r.tier,
        description: r.description,
        prices: [],
      };
      byTier.set(r.tier, plan);
    }
    plan.prices.push({
      id: r.price_id,
      unitAmount: r.unit_amount,
      currency: r.currency ?? "eur",
      interval: r.interval,
      intervalCount: r.interval_count,
    });
  }

  // Deterministic order: Free, Athlete, Longevity.
  const order: EntitlementTier[] = ["athlete", "longevity"];
  const paid = order
    .map((t) => byTier.get(t))
    .filter((p): p is Plan => !!p);

  return [FREE_PLAN, ...paid];
}

export interface SubscriptionDetail {
  subscriptionId: string;
  tier: EntitlementTier;
  status: string | null;
  priceId: string | null;
  currentPeriodEnd: number | null;
  cancelAtPeriodEnd: boolean | null;
}

export interface InvoiceDetail {
  id: string;
  number: string | null;
  total: number | null;
  currency: string | null;
  status: string | null;
  created: number | null;
  hostedInvoiceUrl: string | null;
  invoicePdf: string | null;
}

export async function getSubscriptionDetail(
  user: User,
): Promise<SubscriptionDetail | null> {
  if (!user.stripeCustomerId || !(await stripeSchemaReady())) return null;

  // Prefer an active/trialing subscription; fall back to past_due/unpaid so
  // the app can surface a payment-failure banner to the user.
  const activeRow = await activeSubscriptionForCustomer(user.stripeCustomerId);
  if (activeRow && isEntitlementTier(activeRow.tier) && activeRow.tier !== "free") {
    return {
      subscriptionId: activeRow.subscription_id,
      tier: activeRow.tier,
      status: activeRow.status,
      priceId: activeRow.price_id,
      currentPeriodEnd: activeRow.current_period_end,
      cancelAtPeriodEnd: activeRow.cancel_at_period_end,
    };
  }

  const pastDueRow = await pastDueSubscriptionForCustomer(user.stripeCustomerId);
  if (pastDueRow && isEntitlementTier(pastDueRow.tier) && pastDueRow.tier !== "free") {
    return {
      subscriptionId: pastDueRow.subscription_id,
      // Entitlement is effectively free while past_due; the tier here reflects
      // what the user was subscribed to (so the banner can name the plan).
      tier: pastDueRow.tier,
      status: pastDueRow.status,
      priceId: pastDueRow.price_id,
      currentPeriodEnd: pastDueRow.current_period_end,
      cancelAtPeriodEnd: pastDueRow.cancel_at_period_end,
    };
  }

  return null;
}

export async function listInvoices(user: User): Promise<InvoiceDetail[]> {
  if (!user.stripeCustomerId || !(await stripeSchemaReady())) return [];
  const res = await db.execute(sql`
    SELECT
      id, number, total, currency, status::text AS status,
      created, hosted_invoice_url, invoice_pdf
    FROM stripe.invoices
    WHERE customer = ${user.stripeCustomerId}
    ORDER BY created DESC NULLS LAST
    LIMIT 20
  `);
  const rows = res.rows as unknown as Array<{
    id: string;
    number: string | null;
    total: number | null;
    currency: string | null;
    status: string | null;
    created: number | null;
    hosted_invoice_url: string | null;
    invoice_pdf: string | null;
  }>;
  return rows.map((r) => ({
    id: r.id,
    number: r.number,
    total: r.total,
    currency: r.currency,
    status: r.status,
    created: r.created,
    hostedInvoiceUrl: r.hosted_invoice_url,
    invoicePdf: r.invoice_pdf,
  }));
}

/**
 * Ensures the user has a Stripe customer, creating one (and denormalizing the
 * id onto `users`) on first use. Returns the customer id.
 */
export async function ensureStripeCustomer(user: User): Promise<string> {
  if (user.stripeCustomerId) return user.stripeCustomerId;

  const stripe = await getUncachableStripeClient();
  const customer = await stripe.customers.create({
    email: user.email,
    name: user.name ?? undefined,
    metadata: { userId: user.id },
  });

  await db
    .update(usersTable)
    .set({ stripeCustomerId: customer.id })
    .where(eq(usersTable.id, user.id));

  return customer.id;
}

/**
 * Reusable server-side gate for premium features. Mount AFTER requireAuth.
 * Reconciles the live entitlement, then 402s when the user's tier is not in the
 * allowed set. Example: `requireEntitlement("athlete", "longevity")`.
 */
export function requireEntitlement(
  ...tiers: EntitlementTier[]
): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    const user = req.dbUser;
    if (!user) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    try {
      const tier = await reconcileEntitlement(user);
      req.dbUser = { ...user, entitlement: tier };
      // "demo" tier bypasses all entitlement gates (rank 3 > all paid tiers).
      const allowed = tier === "demo" || tiers.includes(tier);
      if (!allowed) {
        res.status(402).json({
          error: "upgrade_required",
          message: `Diese Funktion erfordert ein Abo: ${tiers.join(" oder ")}.`,
        });
        return;
      }
      next();
    } catch (err) {
      req.log?.error({ err }, "requireEntitlement failed");
      res.status(500).json({ error: "entitlement_error" });
    }
  };
}

export { ENTITLED_STATUSES };
