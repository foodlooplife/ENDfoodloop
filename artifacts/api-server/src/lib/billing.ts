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

/**
 * Billing / entitlement service.
 *
 * The single source of truth for what a user is paying for is Stripe, mirrored
 * locally into the `stripe` schema by stripe-replit-sync (kept fresh by
 * webhooks). We DERIVE the entitlement tier from that synced data at request
 * time (`reconcileEntitlement`) and denormalize the result onto `users`
 * (`entitlement`, `stripeSubscriptionId`) plus record a `purchases` row, so the
 * rest of the app can gate cheaply on `users.entitlement` without re-querying
 * Stripe. We never compute entitlement inside the webhook handler itself.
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
  return value === "free" || value === "athlete" || value === "longevity";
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

/**
 * Resolves the user's current entitlement tier from synced Stripe data and
 * denormalizes it onto the `users` row + a `purchases` record. Safe to call on
 * every request: it short-circuits when Stripe is not configured / has no
 * customer, and only writes when something actually changed.
 */
export async function reconcileEntitlement(
  user: User,
): Promise<EntitlementTier> {
  if (!user.stripeCustomerId || !(await stripeSchemaReady())) {
    if (user.entitlement !== "free" || user.stripeSubscriptionId) {
      await db
        .update(usersTable)
        .set({ entitlement: "free", stripeSubscriptionId: null })
        .where(eq(usersTable.id, user.id));
    }
    return "free";
  }

  const row = await activeSubscriptionForCustomer(user.stripeCustomerId);
  const tier: EntitlementTier =
    row && isEntitlementTier(row.tier) ? row.tier : "free";
  const subId = row?.subscription_id ?? null;

  if (user.entitlement !== tier || user.stripeSubscriptionId !== subId) {
    await db
      .update(usersTable)
      .set({ entitlement: tier, stripeSubscriptionId: subId })
      .where(eq(usersTable.id, user.id));
  }

  if (row && tier !== "free") {
    await recordSubscriptionPurchase(user.id, row);
  }

  return tier;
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

    let tier: EntitlementTier = "free";
    let subId: string | null = null;

    for (const sub of subs.data) {
      for (const item of sub.items.data) {
        const product = item.price.product;
        if (typeof product === "object" && "metadata" in product) {
          const t = (product as { metadata: Record<string, string> }).metadata
            .tier;
          if (isEntitlementTier(t) && t !== "free") {
            tier = t;
            subId = sub.id;
            break;
          }
        }
      }
      if (tier !== "free") break;
    }

    // Also check trialing subscriptions
    if (tier === "free") {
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
              tier = t;
              subId = sub.id;
              break;
            }
          }
        }
        if (tier !== "free") break;
      }
    }

    if (user.entitlement !== tier || user.stripeSubscriptionId !== subId) {
      await db
        .update(usersTable)
        .set({ entitlement: tier, stripeSubscriptionId: subId })
        .where(eq(usersTable.id, user.id));
    }

    return tier;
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
      if (!tiers.includes(tier)) {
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
