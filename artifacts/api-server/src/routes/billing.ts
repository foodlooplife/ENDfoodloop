import { Router, type IRouter } from "express";
import {
  GetBillingPlansResponse,
  GetBillingSubscriptionResponse,
  CreateBillingCheckoutBody,
  CreateBillingCheckoutResponse,
  CreateBillingPortalBody,
  CreateBillingPortalResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../lib/auth";
import {
  getUncachableStripeClient,
  isStripeConfigured,
} from "../lib/stripeClient";
import {
  reconcileEntitlement,
  reconcileEntitlementFromStripe,
  listPlans,
  getSubscriptionDetail,
  listInvoices,
  ensureStripeCustomer,
} from "../lib/billing";
import {
  getUncachableRevenueCatClient,
  isRevenueCatConfigured,
} from "../lib/revenueCatClient";
import {
  getCustomer,
  listCustomerActiveEntitlements,
  listSubscriptions,
  getProduct,
} from "@replit/revenuecat-sdk";
import { eq } from "drizzle-orm";
import { db, usersTable, purchasesTable, type EntitlementTier } from "@workspace/db";

/**
 * Public sub-router: the post-checkout/portal return bridge. Stripe requires
 * https(s) success/cancel/return URLs, but the app lives behind a custom scheme
 * (foodloop://). This page receives the https redirect from Stripe and bounces
 * the user back into the app deep link, which lets expo-web-browser's auth
 * session detect the redirect and auto-close.
 */
export const billingReturnRouter: IRouter = Router();

billingReturnRouter.get("/return", (req, res) => {
  const status = typeof req.query.status === "string" ? req.query.status : "";
  const redirect =
    typeof req.query.redirect === "string" ? req.query.redirect : null;

  const safeRedirect =
    redirect && /^[a-z][a-z0-9+.-]*:\/\//i.test(redirect) ? redirect : null;

  // On a successful checkout, append ?success=1 to the deep-link so the app
  // can show the "features unlocked" confirmation card on return.
  const finalRedirect =
    status === "success" && safeRedirect
      ? safeRedirect.includes("?")
        ? `${safeRedirect}&success=1`
        : `${safeRedirect}?success=1`
      : safeRedirect;

  // HTML-encode the redirect URL before embedding it in HTML attributes to
  // prevent attribute injection. JSON.stringify already makes the <script>
  // safe; we need explicit encoding for the href and meta content.
  function htmlAttr(s: string): string {
    return s
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
  const safeHtml = finalRedirect ? htmlAttr(finalRedirect) : null;

  const heading =
    status === "cancel" ? "Vorgang abgebrochen" : "Vielen Dank!";
  const sub =
    status === "cancel"
      ? "Du kannst dieses Fenster schließen und zur App zurückkehren."
      : "Dein Abo wird aktiviert. Du kannst dieses Fenster schließen.";

  res.set("content-type", "text/html; charset=utf-8");
  res.send(`<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
${safeHtml ? `<meta http-equiv="refresh" content="0;url=${safeHtml}" />` : ""}
<title>FoodLoop</title>
<style>
  body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
    background:#fff;color:#000;display:flex;min-height:100vh;align-items:center;justify-content:center}
  .card{text-align:center;padding:32px;max-width:360px}
  h1{font-size:22px;font-weight:700;margin:0 0 8px}
  p{font-size:15px;line-height:1.5;color:#444;margin:0 0 24px}
  a{display:inline-block;background:#000;color:#fff;text-decoration:none;
    padding:14px 22px;border-radius:14px;font-weight:600;font-size:15px}
</style>
</head>
<body>
  <div class="card">
    <h1>${heading}</h1>
    <p>${sub}</p>
    ${safeHtml ? `<a href="${safeHtml}">Zurück zur App</a>` : ""}
  </div>
  ${finalRedirect ? `<script>
  (function(){
    var target=${JSON.stringify(finalRedirect)};
    // Attempt location.replace immediately; ASWebAuthenticationSession
    // intercepts the custom-scheme navigation and closes the in-app browser.
    try { location.replace(target); } catch(e){}
    // Belt-and-suspenders: also try after a short delay in case the above
    // was blocked by the browser's same-origin guard on first render.
    setTimeout(function(){ try { location.replace(target); } catch(e){} }, 250);
  })();
  </script>` : ""}
</body>
</html>`);
});

/**
 * Authed sub-router: subscription tiers, status, checkout and portal.
 */
const router: IRouter = Router();
router.use(requireAuth);

/**
 * Detects a Stripe *client* error (HTTP 4xx) — e.g. an `invalid_request_error`
 * raised when a deactivated/archived price ID is passed to checkout. These are
 * caused by bad input (a stale price), not a server fault, so they must surface
 * as a 4xx with an actionable message rather than a generic 500.
 */
function isStripeClientError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const e = err as { statusCode?: unknown; type?: unknown };
  if (
    typeof e.statusCode === "number" &&
    e.statusCode >= 400 &&
    e.statusCode < 500
  ) {
    return true;
  }
  return (
    e.type === "StripeInvalidRequestError" || e.type === "invalid_request_error"
  );
}

function serverBaseUrl(): string | null {
  const domain = (process.env.REPLIT_DOMAINS ?? "").split(",")[0]?.trim();
  return domain ? `https://${domain}` : null;
}

function bridgeUrl(status: string, appTarget?: string | null): string | undefined {
  const base = serverBaseUrl();
  if (!base) return undefined;
  const u = new URL(`${base}/api/billing/return`);
  u.searchParams.set("status", status);
  if (appTarget) u.searchParams.set("redirect", appTarget);
  return u.toString();
}

/**
 * POST /billing/sync — force-reconciles entitlement directly from the Stripe
 * API (bypasses the webhook-synced local DB). Called immediately after the
 * checkout in-app browser closes to defeat the webhook race condition.
 * Returns the same shape as GET /billing/plans so the client can reuse the
 * existing cache key.
 */
router.post("/sync", async (req, res) => {
  const user = req.dbUser!;
  try {
    const currentTier = await reconcileEntitlementFromStripe(user);
    const configured = isStripeConfigured();
    const plans = await listPlans();
    const data = GetBillingPlansResponse.parse({
      configured,
      currentTier,
      plans: plans.map((p) => ({
        tier: p.tier,
        name: p.name,
        description: p.description,
        prices: p.prices,
        current: p.tier === currentTier,
      })),
    });
    res.json(data);
  } catch (err) {
    req.log?.error({ err }, "billing sync failed");
    res
      .status(500)
      .json({ error: "sync_error", message: "Synchronisation fehlgeschlagen." });
  }
});

/**
 * POST /billing/iap/sync — called by the native app immediately after a
 * RevenueCat purchase (INITIAL_PURCHASE, RENEWAL, or restore) to eagerly
 * reconcile the user's entitlement without waiting for the webhook.
 *
 * Flow: client purchases → RC SDK → client calls this → server reads RC →
 * updates users.entitlement → returns the updated plans payload.
 */
router.post("/iap/sync", async (req, res) => {
  if (!isRevenueCatConfigured()) {
    res.status(503).json({
      error: "revenuecat_not_configured",
      message: "RevenueCat ist nicht verbunden.",
    });
    return;
  }

  const user = req.dbUser!;

  try {
    const client = await getUncachableRevenueCatClient();
    const projectId = process.env.REVENUECAT_PROJECT_ID!;

    // Ensure the RC customer record exists (upsert-style: getCustomer returns
    // the customer if it already exists, and creates it on first call).
    await getCustomer({
      client,
      path: { project_id: projectId, customer_id: user.id },
    });

    // Fetch active entitlements and subscriptions in parallel.
    const [entitlementsResult, subscriptionsResult] = await Promise.all([
      listCustomerActiveEntitlements({
        client,
        path: { project_id: projectId, customer_id: user.id },
        query: { limit: 20 },
      }),
      listSubscriptions({
        client,
        path: { project_id: projectId, customer_id: user.id },
        query: { limit: 20 },
      }),
    ]);

    if (entitlementsResult.error) {
      res.status(502).json({
        error: "rc_fetch_failed",
        message: "RevenueCat-Kundendaten konnten nicht abgerufen werden.",
      });
      return;
    }

    const hasActiveEntitlement = (entitlementsResult.data?.items?.length ?? 0) > 0;

    // Derive tier. Default to "athlete" when entitlement is active; upgrade to
    // "longevity" when the RC product_id on an active subscription references a
    // product whose store_identifier contains "longevity".
    let tier: EntitlementTier = "free";
    let storeProductIdentifier: string | null = null;

    if (hasActiveEntitlement) {
      tier = "athlete";

      // Try to find the longevity product via active subscriptions.
      const activeSubs = (subscriptionsResult.data?.items ?? []).filter(
        (s) => !s.current_period_ends_at || s.current_period_ends_at > Date.now(),
      );

      for (const sub of activeSubs) {
        if (!sub.product_id) continue;
        const { data: productData } = await getProduct({
          client,
          path: { project_id: projectId, product_id: sub.product_id },
        });
        const storeId = productData?.store_identifier ?? "";
        if (!storeProductIdentifier) storeProductIdentifier = storeId;
        if (storeId.includes("longevity")) {
          tier = "longevity";
          break;
        }
      }
    }

    // Write to DB only when the tier actually changed.
    if (user.entitlement !== tier) {
      await db
        .update(usersTable)
        .set({ entitlement: tier })
        .where(eq(usersTable.id, user.id));
    }

    // Record a purchase row for audit purposes (idempotent: skip if one exists).
    if (tier !== "free" && storeProductIdentifier) {
      const existing = await db
        .select({ id: purchasesTable.id })
        .from(purchasesTable)
        .where(eq(purchasesTable.userId, user.id))
        .limit(1);
      if (existing.length === 0) {
        await db.insert(purchasesTable).values({
          userId: user.id,
          provider: "revenuecat",
          productId: storeProductIdentifier,
          status: "active",
        });
      }
    }

    // Return the same shape as GET /billing/plans so the client can reuse its cache key.
    const plans = await listPlans();
    const data = GetBillingPlansResponse.parse({
      configured: isStripeConfigured(),
      currentTier: tier,
      plans: plans.map((p) => ({
        tier: p.tier,
        name: p.name,
        description: p.description,
        prices: p.prices,
        current: p.tier === tier,
      })),
    });
    res.json(data);
  } catch (err) {
    req.log?.error({ err }, "iap/sync failed");
    res.status(500).json({
      error: "iap_sync_error",
      message: "IAP-Synchronisation fehlgeschlagen.",
    });
  }
});

router.get("/plans", async (req, res) => {
  const user = req.dbUser!;
  const configured = isStripeConfigured();
  const currentTier = await reconcileEntitlement(user);
  const plans = await listPlans();

  const data = GetBillingPlansResponse.parse({
    configured,
    currentTier,
    plans: plans.map((p) => ({
      tier: p.tier,
      name: p.name,
      description: p.description,
      prices: p.prices,
      current: p.tier === currentTier,
    })),
  });
  res.json(data);
});

router.get("/subscription", async (req, res) => {
  const user = req.dbUser!;
  const configured = isStripeConfigured();
  const currentTier = await reconcileEntitlement(user);
  const subscription = await getSubscriptionDetail(user);
  const invoices = await listInvoices(user);

  const data = GetBillingSubscriptionResponse.parse({
    configured,
    currentTier,
    subscription,
    invoices,
  });
  res.json(data);
});

router.post("/checkout", async (req, res) => {
  if (!isStripeConfigured()) {
    res
      .status(503)
      .json({ error: "stripe_not_configured", message: "Stripe ist nicht verbunden." });
    return;
  }

  const parsed = CreateBillingCheckoutBody.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: "invalid_body", message: parsed.error.message });
    return;
  }

  const user = req.dbUser!;
  try {
    const customerId = await ensureStripeCustomer(user);
    const stripe = await getUncachableStripeClient();

    const idempotencyKey = `checkout-${user.id}-${parsed.data.priceId}-${new Date().toISOString().slice(0, 10)}`;

    const session = await stripe.checkout.sessions.create(
      {
        mode: "subscription",
        customer: customerId,
        line_items: [{ price: parsed.data.priceId, quantity: 1 }],
        allow_promotion_codes: true,
        billing_address_collection: "auto",
        customer_update: { address: "auto", name: "auto" },
        success_url:
          bridgeUrl("success", parsed.data.successUrl) ??
          parsed.data.successUrl ??
          "https://stripe.com",
        cancel_url:
          bridgeUrl("cancel", parsed.data.cancelUrl) ??
          parsed.data.cancelUrl ??
          "https://stripe.com",
      },
      { idempotencyKey },
    );

    if (!session.url) {
      res
        .status(502)
        .json({ error: "checkout_failed", message: "Keine Checkout-URL erhalten." });
      return;
    }

    res.json(CreateBillingCheckoutResponse.parse({ url: session.url }));
  } catch (err) {
    if (isStripeClientError(err)) {
      // A 4xx from Stripe means the request itself was rejected — most often a
      // deactivated/archived price ID from a stale plan. Log it as a warning
      // (not a server fault) with the offending price for diagnostics, and tell
      // the user to refresh the plans instead of swallowing it as a 500.
      req.log?.warn(
        { err, priceId: parsed.data.priceId },
        "checkout rejected by Stripe (client error — likely inactive price)",
      );
      res.status(400).json({
        error: "price_unavailable",
        message:
          "Dieser Tarif ist nicht mehr verfügbar. Bitte aktualisiere die Seite und wähle einen aktuellen Tarif.",
      });
      return;
    }
    req.log?.error({ err }, "checkout failed");
    res
      .status(500)
      .json({ error: "checkout_error", message: "Checkout konnte nicht erstellt werden." });
  }
});

router.post("/portal", async (req, res) => {
  if (!isStripeConfigured()) {
    res
      .status(503)
      .json({ error: "stripe_not_configured", message: "Stripe ist nicht verbunden." });
    return;
  }

  const parsed = CreateBillingPortalBody.safeParse(req.body ?? {});
  const returnUrl = parsed.success ? parsed.data.returnUrl : undefined;

  const user = req.dbUser!;
  if (!user.stripeCustomerId) {
    res
      .status(400)
      .json({ error: "no_customer", message: "Kein Stripe-Kunde für diesen Nutzer." });
    return;
  }

  try {
    const stripe = await getUncachableStripeClient();
    const session = await stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url:
        bridgeUrl("portal", returnUrl) ?? returnUrl ?? "https://stripe.com",
    });
    res.json(CreateBillingPortalResponse.parse({ url: session.url }));
  } catch (err) {
    req.log?.error({ err }, "portal failed");
    res
      .status(500)
      .json({ error: "portal_error", message: "Portal konnte nicht erstellt werden." });
  }
});

/**
 * GET /api/billing/trial
 *
 * Returns the user's server-side trial status (set via /start-trial).
 * Does NOT require Stripe — reads directly from the users table.
 */
router.get("/trial", requireAuth, async (req, res) => {
  const user = req.dbUser!;

  const rows = await db
    .select({ trialTier: usersTable.trialTier, trialEndsAt: usersTable.trialEndsAt })
    .from(usersTable)
    .where(eq(usersTable.id, user.id))
    .limit(1);

  const row = rows[0];
  const trialEndsAt = row?.trialEndsAt ?? null;
  const trialTier = row?.trialTier ?? null;
  const now = Date.now();
  const isActive = !!(trialEndsAt && trialEndsAt.getTime() > now);
  const daysLeft = isActive
    ? Math.max(0, Math.ceil((trialEndsAt!.getTime() - now) / (1000 * 60 * 60 * 24)))
    : null;

  res.json({
    isActive,
    trialTier: isActive ? trialTier : null,
    trialEndsAt: trialEndsAt?.toISOString() ?? null,
    daysLeft,
  });
});

/**
 * GET /api/billing/demo
 *
 * Returns the server-authoritative demo status for the authenticated user so
 * the app can sync demoExpiresAt on resume instead of relying solely on the
 * locally-stored value.
 */
router.get("/demo", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const now = Date.now();
  const expiresAt = user.demoExpiresAt;
  if (!expiresAt || expiresAt.getTime() <= now) {
    res.json({ active: false, demoExpiresAt: null, daysLeft: 0 });
    return;
  }
  const daysLeft = Math.max(0, Math.ceil((expiresAt.getTime() - now) / (1000 * 60 * 60 * 24)));
  res.json({ active: true, demoExpiresAt: expiresAt.toISOString(), daysLeft });
});

/**
 * POST /api/billing/demo
 *
 * Activates a 30-day demo mode for the authenticated user. Sets demo_expires_at
 * on the users row; reconcileEntitlement returns "demo" while the date is in
 * the future. Idempotent: re-calling extends the window to 30 days from now.
 */
router.post("/demo", requireAuth, async (req, res) => {
  const user = req.dbUser!;

  const demoExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await db
    .update(usersTable)
    .set({ demoExpiresAt, entitlement: "demo" })
    .where(eq(usersTable.id, user.id));

  res.json({
    ok: true,
    tier: "demo",
    demoExpiresAt: demoExpiresAt.toISOString(),
    daysLeft: 30,
  });
});

/**
 * POST /api/billing/setup-intent
 *
 * Creates a Stripe SetupIntent for the user's Stripe customer and returns the
 * clientSecret so the app can collect card details via Stripe Elements / hosted
 * setup form. Requires Stripe to be configured.
 */
router.post("/setup-intent", requireAuth, async (req, res) => {
  if (!isStripeConfigured()) {
    res.status(503).json({
      error: "stripe_not_configured",
      message: "Stripe ist nicht verbunden.",
    });
    return;
  }

  const user = req.dbUser!;
  try {
    const customerId = await ensureStripeCustomer(user);
    const stripe = await getUncachableStripeClient();

    const setupIntent = await stripe.setupIntents.create({
      customer: customerId,
      payment_method_types: ["card"],
      usage: "off_session",
    });

    if (!setupIntent.client_secret) {
      res.status(502).json({
        error: "setup_intent_failed",
        message: "SetupIntent konnte nicht erstellt werden.",
      });
      return;
    }

    res.json({ clientSecret: setupIntent.client_secret });
  } catch (err) {
    req.log?.error({ err }, "setup-intent failed");
    res.status(500).json({
      error: "setup_intent_error",
      message: "SetupIntent konnte nicht erstellt werden.",
    });
  }
});

/**
 * POST /api/billing/payment-method
 *
 * Attaches a Stripe PaymentMethod to the user's customer and sets it as the
 * default for future invoices. Mirrors brand + last4 to users.saved_payment_method.
 */
router.post("/payment-method", requireAuth, async (req, res) => {
  if (!isStripeConfigured()) {
    res.status(503).json({
      error: "stripe_not_configured",
      message: "Stripe ist nicht verbunden.",
    });
    return;
  }

  const { paymentMethodId } = req.body as { paymentMethodId?: string };
  if (!paymentMethodId || typeof paymentMethodId !== "string") {
    res.status(400).json({
      error: "missing_payment_method_id",
      message: "paymentMethodId fehlt.",
    });
    return;
  }

  const user = req.dbUser!;
  try {
    const customerId = await ensureStripeCustomer(user);
    const stripe = await getUncachableStripeClient();

    // Attach the PM to the customer (no-op if already attached).
    await stripe.paymentMethods.attach(paymentMethodId, { customer: customerId });

    // Set as default for subscriptions and invoices.
    await stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: paymentMethodId },
    });

    // Retrieve the PM so we can mirror brand/last4.
    const pm = await stripe.paymentMethods.retrieve(paymentMethodId);
    const card = pm.card;
    const savedPaymentMethod = card
      ? { paymentMethodId, brand: card.brand, last4: card.last4 }
      : { paymentMethodId, brand: "unknown", last4: "????" };

    await db
      .update(usersTable)
      .set({ savedPaymentMethod })
      .where(eq(usersTable.id, user.id));

    res.json({ ok: true, savedPaymentMethod });
  } catch (err) {
    req.log?.error({ err }, "payment-method save failed");
    res.status(500).json({
      error: "payment_method_error",
      message: "Zahlungsmethode konnte nicht gespeichert werden.",
    });
  }
});

/**
 * PUT /api/billing/billing-address
 *
 * Saves a billing address to the Stripe customer object and mirrors it to
 * users.billing_address. Used to pre-fill Stripe Checkout and print on invoices.
 */
router.put("/billing-address", requireAuth, async (req, res) => {
  if (!isStripeConfigured()) {
    res.status(503).json({
      error: "stripe_not_configured",
      message: "Stripe ist nicht verbunden.",
    });
    return;
  }

  const { name, line1, postalCode, city, country } = req.body as {
    name?: string;
    line1?: string;
    postalCode?: string;
    city?: string;
    country?: string;
  };

  if (!name || !line1 || !postalCode || !city || !country) {
    res.status(400).json({
      error: "missing_fields",
      message: "Name, Straße, PLZ, Stadt und Land sind erforderlich.",
    });
    return;
  }

  const user = req.dbUser!;
  try {
    const customerId = await ensureStripeCustomer(user);
    const stripe = await getUncachableStripeClient();

    await stripe.customers.update(customerId, {
      name,
      address: { line1, postal_code: postalCode, city, country },
    });

    const billingAddress = { name, line1, postalCode, city, country };
    await db
      .update(usersTable)
      .set({ billingAddress })
      .where(eq(usersTable.id, user.id));

    res.json({ ok: true, billingAddress });
  } catch (err) {
    req.log?.error({ err }, "billing-address update failed");
    res.status(500).json({
      error: "billing_address_error",
      message: "Rechnungsadresse konnte nicht gespeichert werden.",
    });
  }
});

/**
 * POST /api/billing/start-trial
 *
 * Starts a 7-day Athlete trial for the authenticated user. One-time only:
 * returns 409 if the user has already used a trial. The trial is stored
 * server-side on the users table and respected by reconcileEntitlement.
 */
router.post("/start-trial", requireAuth, async (req, res) => {
  const user = req.dbUser!;

  // Already used trial — check for existing trialEndsAt
  const rows = await db
    .select({ trialEndsAt: usersTable.trialEndsAt, trialTier: usersTable.trialTier })
    .from(usersTable)
    .where(eq(usersTable.id, user.id))
    .limit(1);

  const existing = rows[0];
  if (existing?.trialEndsAt !== null && existing?.trialEndsAt !== undefined) {
    res.status(409).json({
      error: "trial_already_used",
      message: "Du hast bereits einen Testzeitraum genutzt.",
    });
    return;
  }

  const trialEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db
    .update(usersTable)
    .set({ trialTier: "athlete", trialEndsAt })
    .where(eq(usersTable.id, user.id));

  res.json({
    ok: true,
    trialTier: "athlete",
    trialEndsAt: trialEndsAt.toISOString(),
    daysLeft: 7,
  });
});

export default router;
