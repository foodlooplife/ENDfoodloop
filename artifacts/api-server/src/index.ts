// Sentry must initialise before any other application module loads.
import "./instrument";
import { runMigrations } from "stripe-replit-sync";
import { pool, runAppMigrations } from "@workspace/db";
import app from "./app";
import { logger } from "./lib/logger";
import { getStripeSync, isStripeConfigured } from "./lib/stripeClient";
import { startWeeklyReviewScheduler } from "./lib/weeklyReviewScheduler";
import { startPartnerProfileReminderScheduler } from "./lib/partnerProfileReminderScheduler";
import { startDailyReminderScheduler } from "./lib/dailyReminderScheduler";
import { startArticleGenerationScheduler } from "./lib/articleGenerationScheduler";
import { startWrappedScheduler } from "./lib/wrappedScheduler";

/**
 * Initialize the Stripe sync schema, register the managed webhook and kick off
 * a background backfill — all NON-FATAL. When Stripe is not connected (no
 * Replit connector), this logs a warning and the server starts normally so the
 * app, typecheck and the rest of the API keep working before Stripe is wired up.
 */
async function initStripe(): Promise<void> {
  if (!isStripeConfigured()) {
    logger.warn(
      "Stripe integration not connected — skipping Stripe init. " +
        "Connect Stripe via the Integrations tab to enable subscriptions.",
    );
    return;
  }

  try {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) throw new Error("DATABASE_URL is required for Stripe");

    await runMigrations({ databaseUrl });
    logger.info("Stripe schema ready");

    const stripeSync = await getStripeSync();

    const domain = (process.env.REPLIT_DOMAINS ?? "").split(",")[0]?.trim();
    if (domain) {
      const webhook = await stripeSync.findOrCreateManagedWebhook(
        `https://${domain}/api/stripe/webhook`,
      );
      logger.info({ url: webhook?.url }, "Stripe managed webhook configured");
    } else {
      logger.warn("REPLIT_DOMAINS not set — skipping managed webhook setup");
    }

    // Backfill in the background so startup is not blocked. Explicit sync
    // methods are used instead of syncBackfill(), which has been observed to
    // complete instantly without actually populating the local tables.
    Promise.all([
      stripeSync.syncProducts(),
      stripeSync.syncPrices(),
      stripeSync.syncSubscriptions(),
    ])
      .then(() => logger.info("Stripe data backfill complete"))
      .catch((err) => logger.error({ err }, "Stripe backfill failed"));
  } catch (err) {
    logger.warn(
      { err },
      "Stripe init failed — continuing without Stripe (subscriptions disabled)",
    );
  }
}

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// Apply any pending schema migrations before accepting traffic. This is
// idempotent and non-fatal so a re-deploy against an already-migrated
// production database is always safe.
await runAppMigrations(pool, logger);

await initStripe();

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  startWeeklyReviewScheduler();
  startPartnerProfileReminderScheduler();
  startArticleGenerationScheduler();
  startWrappedScheduler();
  startDailyReminderScheduler();
});
