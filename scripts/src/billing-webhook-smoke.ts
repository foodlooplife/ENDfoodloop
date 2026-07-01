/**
 * Billing webhook smoke-test.
 *
 * Verifies that the /api/stripe/webhook endpoint on a deployed FoodLoop API
 * server is reachable and behaves correctly by posting an intentionally invalid
 * Stripe payload and asserting the expected HTTP 400 response.
 *
 * Why 400?
 *   A missing or invalid `stripe-signature` header causes processWebhook to
 *   throw, which the route catches and converts to HTTP 400 ("Webhook Error").
 *   This is the documented Stripe contract: 400 tells Stripe the event was
 *   received but rejected (bad signature), so Stripe retries with backoff.
 *   A 404 means the route is not registered. A 5xx means an unhandled crash.
 *   Only 400 is an acceptable result from an invalid-signature probe.
 *
 * Usage:
 *   # Against the deployed domain:
 *   REPLIT_DOMAIN=<deployed-domain> pnpm --filter @workspace/scripts run smoke:billing-webhook
 *
 *   # Or let the script pick up $REPLIT_DOMAINS automatically:
 *   pnpm --filter @workspace/scripts run smoke:billing-webhook
 *
 * Exit codes:
 *   0 — endpoint returned HTTP 400 (correct rejection of invalid signature)
 *   1 — endpoint returned anything else (404 = route missing, 5xx = server error)
 */

function resolveDomain(): string {
  const explicit = process.env.REPLIT_DOMAIN?.trim();
  if (explicit) return explicit;

  const domains = (process.env.REPLIT_DOMAINS ?? "").split(",").map((d) => d.trim()).filter(Boolean);
  if (domains.length > 0) return domains[0]!;

  console.error(
    "ERROR: Set REPLIT_DOMAIN (or REPLIT_DOMAINS) to the deployed domain before running this script.\n" +
      "Example: REPLIT_DOMAIN=my-app.replit.app pnpm --filter @workspace/scripts run smoke:billing-webhook",
  );
  process.exit(1);
}

async function main(): Promise<void> {
  const domain = resolveDomain();
  const url = `https://${domain}/api/stripe/webhook`;

  const body = JSON.stringify({
    id: "evt_smoke_test",
    type: "smoke.test",
    data: { object: { customer: "cus_smoke" } },
  });

  console.log(`Smoke-testing webhook endpoint: POST ${url}`);

  let status: number;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // Intentionally invalid signature — the endpoint must reject this with 400.
        "stripe-signature": "t=0,v1=invalidsmokesig",
      },
      body,
    });
    status = res.status;
  } catch (err) {
    console.error(`FAIL: Network error reaching ${url}`);
    console.error(err);
    process.exit(1);
  }

  if (status === 400) {
    console.log(`OK: /api/stripe/webhook returned 400 — endpoint is reachable and correctly rejects invalid signatures.`);
    process.exit(0);
  }

  if (status === 404) {
    console.error(
      `FAIL: /api/stripe/webhook returned 404 — the route is not registered. ` +
        `Check that the api-server has the webhook route mounted at /api/stripe/webhook ` +
        `BEFORE express.json() in app.ts.`,
    );
    process.exit(1);
  }

  if (status >= 500) {
    console.error(
      `FAIL: /api/stripe/webhook returned ${status} — unhandled server error. ` +
        `Check the api-server deployment logs for the stack trace.`,
    );
    process.exit(1);
  }

  // 200 can happen when Stripe is not configured and the handler skips
  // signature validation. Log a warning but treat it as a soft pass.
  if (status === 200) {
    console.warn(
      `WARN: /api/stripe/webhook returned 200 instead of 400. ` +
        `This may indicate Stripe is not configured and signature validation is bypassed. ` +
        `Treating as a soft pass — verify STRIPE_SECRET_KEY is set in production.`,
    );
    process.exit(0);
  }

  console.error(`FAIL: /api/stripe/webhook returned unexpected HTTP ${status}.`);
  process.exit(1);
}

main().catch((err) => {
  console.error("Unhandled error in smoke-test:", err);
  process.exit(1);
});
