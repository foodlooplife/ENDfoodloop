import express, { Router, type IRouter } from "express";
import {
  validateRevenueCatSignature,
  processRevenueCatWebhook,
} from "../lib/revenueCatWebhook";
import { logger } from "../lib/logger";

const router: IRouter = Router();

/**
 * POST /api/revenuecat/webhook
 *
 * RevenueCat sends lifecycle events here (INITIAL_PURCHASE, RENEWAL,
 * CANCELLATION, EXPIRATION, BILLING_ISSUE, etc.). We validate the optional
 * HMAC signature, then reconcile the user's entitlement in the database.
 *
 * Registration: set this URL in the RevenueCat dashboard under
 * Project Settings → Integrations → Webhooks.
 * Optional: set `REVENUECAT_WEBHOOK_SECRET` to enable signature validation.
 */
router.post(
  "/",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const signature =
      typeof req.headers["x-revenuecat-signature"] === "string"
        ? req.headers["x-revenuecat-signature"]
        : undefined;

    if (!validateRevenueCatSignature(req.body as Buffer, signature)) {
      res.status(401).send("Invalid signature");
      return;
    }

    let body: unknown;
    try {
      body = JSON.parse((req.body as Buffer).toString("utf8"));
    } catch {
      res.status(400).send("Invalid JSON");
      return;
    }

    try {
      await processRevenueCatWebhook(body as Parameters<typeof processRevenueCatWebhook>[0]);
      res.json({ received: true });
    } catch (err) {
      logger.error({ err }, "RevenueCat webhook processing failed");
      res.status(500).send("Internal error");
    }
  },
);

export default router;
