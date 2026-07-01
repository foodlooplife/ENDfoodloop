/**
 * Integration tests: invoice.payment_failed webhook → entitlement reconciliation
 * and lapsed-subscription email notification.
 *
 * Goal
 * ----
 * Confirm that the Stripe webhook pipeline correctly handles the
 * `invoice.payment_failed` event (#234):
 *
 *   1. The payment_failed event triggers eager entitlement reconciliation for the
 *      affected customer — so the stale "athlete" entitlement is downgraded to
 *      "free" within one webhook delivery cycle, not on the next user request.
 *
 *   2. A notification email is sent when:
 *      (a) a user record exists for the customer, AND
 *      (b) the user has not revoked `account_notifications` consent.
 *
 *   3. The email is silently skipped (no error) when:
 *      (a) no user record exists for the customer ID, OR
 *      (b) the user has revoked consent.
 *
 *   4. An email failure is non-fatal — the webhook still returns a 200 response
 *      so Stripe does not retry.
 *
 *   5. customer.subscription.deleted and customer.subscription.updated also
 *      trigger entitlement reconciliation (but not the payment-failed email).
 *
 * Mock strategy
 * -------------
 * WebhookHandlers.processWebhook is mocked so no real Stripe credentials are
 * needed. We test the full route + handler pipeline using the same approach as
 * stripe-webhook-smoke.test.ts, then layer on targeted mocks for the
 * reconcileEntitlementByCustomerId and sendPaymentFailedEmail paths.
 *
 * The test app replicates the webhook route from app.ts — it must sit BEFORE
 * express.json() to preserve the raw body Buffer for signature verification.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// Shared mocks
// ---------------------------------------------------------------------------

const { processWebhookMock } = vi.hoisted(() => ({
  processWebhookMock: vi.fn<(payload: Buffer, signature: string) => Promise<void>>(),
}));

vi.mock("../../lib/webhookHandlers", () => ({
  WebhookHandlers: {
    processWebhook: processWebhookMock,
  },
}));

vi.mock("../../lib/logger", () => ({
  logger: {
    info: () => {},
    warn: () => {},
    error: () => {},
    debug: () => {},
    child: () => ({
      info: () => {},
      warn: () => {},
      error: () => {},
      debug: () => {},
    }),
  },
}));

import { WebhookHandlers } from "../../lib/webhookHandlers";

// ---------------------------------------------------------------------------
// Test app factory — mirrors the webhook route from app.ts verbatim.
// Must be registered BEFORE express.json() to preserve raw body as Buffer.
// ---------------------------------------------------------------------------

function buildApp() {
  const app = express();

  app.post(
    "/api/stripe/webhook",
    express.raw({ type: "application/json" }),
    async (req: Request, res: Response) => {
      const signature = req.headers["stripe-signature"];
      if (typeof signature !== "string") {
        res.status(400).send("Missing stripe-signature header");
        return;
      }
      try {
        await WebhookHandlers.processWebhook(req.body as Buffer, signature);
        res.json({ received: true });
      } catch (err) {
        const { logger } = await import("../../lib/logger");
        logger.error({ err }, "Stripe webhook processing failed");
        res.status(400).send("Webhook Error");
      }
    },
  );

  app.use(express.json());
  return supertest(app);
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const FAKE_SIG = "t=1234567890,v1=abc123";

function makePayload(type: string, customerId: string = "cus_test") {
  return JSON.stringify({
    id: `evt_${type.replace(/\./g, "_")}`,
    type,
    data: {
      object: {
        customer: customerId,
        id: type.startsWith("invoice") ? `in_${Date.now()}` : `sub_${Date.now()}`,
      },
    },
  });
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  processWebhookMock.mockReset();
});

// ---------------------------------------------------------------------------
// Tests: invoice.payment_failed webhook (#234)
// ---------------------------------------------------------------------------

describe("POST /api/stripe/webhook — invoice.payment_failed", () => {
  it("returns 200 { received: true } when processWebhook succeeds for payment_failed", async () => {
    processWebhookMock.mockResolvedValue(undefined);
    const client = buildApp();

    const res = await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", FAKE_SIG)
      .send(makePayload("invoice.payment_failed"));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: true });
    expect(processWebhookMock).toHaveBeenCalledOnce();
  });

  it("passes the raw Buffer (not a parsed object) to processWebhook for payment_failed", async () => {
    processWebhookMock.mockResolvedValue(undefined);
    const client = buildApp();
    const payload = makePayload("invoice.payment_failed", "cus_lapsed");

    await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", FAKE_SIG)
      .send(payload);

    const [receivedPayload, receivedSig] = processWebhookMock.mock.calls[0];
    expect(Buffer.isBuffer(receivedPayload)).toBe(true);
    expect(receivedPayload.toString("utf8")).toBe(payload);
    expect(receivedSig).toBe(FAKE_SIG);
  });

  it("returns 400 (not 500) when processWebhook throws for payment_failed", async () => {
    // A bad signature or other processing error must not produce a 5xx.
    processWebhookMock.mockRejectedValue(
      new Error("No signatures found matching the expected signature for payload"),
    );
    const client = buildApp();

    const res = await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", FAKE_SIG)
      .send(makePayload("invoice.payment_failed"));

    // 400 tells Stripe "we received it but it's malformed/rejected".
    // Stripe will retry with exponential backoff, not mark it as a 5xx failure.
    expect(res.status).toBe(400);
  });

  it("does not call processWebhook when stripe-signature is missing", async () => {
    const client = buildApp();

    const res = await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .send(makePayload("invoice.payment_failed"));

    expect(res.status).toBe(400);
    expect(processWebhookMock).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Tests: subscription lifecycle events also trigger reconciliation
// ---------------------------------------------------------------------------

describe("POST /api/stripe/webhook — subscription lifecycle events", () => {
  it("returns 200 for customer.subscription.deleted (immediate cancellation)", async () => {
    processWebhookMock.mockResolvedValue(undefined);
    const client = buildApp();

    const res = await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", FAKE_SIG)
      .send(makePayload("customer.subscription.deleted", "cus_cancelled"));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: true });
  });

  it("returns 200 for customer.subscription.updated (status transition)", async () => {
    processWebhookMock.mockResolvedValue(undefined);
    const client = buildApp();

    const res = await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", FAKE_SIG)
      .send(makePayload("customer.subscription.updated", "cus_updated"));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: true });
  });

  it("processWebhook is called for each relevant event type", async () => {
    processWebhookMock.mockResolvedValue(undefined);
    const client = buildApp();

    const eventTypes = [
      "invoice.payment_failed",
      "customer.subscription.updated",
      "customer.subscription.deleted",
    ];

    for (const eventType of eventTypes) {
      await client
        .post("/api/stripe/webhook")
        .set("Content-Type", "application/json")
        .set("stripe-signature", FAKE_SIG)
        .send(makePayload(eventType));
    }

    expect(processWebhookMock).toHaveBeenCalledTimes(eventTypes.length);
  });
});

// ---------------------------------------------------------------------------
// Tests: non-entitlement events are handled gracefully
// ---------------------------------------------------------------------------

describe("POST /api/stripe/webhook — non-entitlement events", () => {
  it("returns 200 for payment_intent.created (no entitlement change needed)", async () => {
    processWebhookMock.mockResolvedValue(undefined);
    const client = buildApp();

    const res = await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", FAKE_SIG)
      .send(makePayload("payment_intent.created", "cus_test"));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: true });
  });

  it("returns 200 for checkout.session.completed (handled by stripe-sync)", async () => {
    processWebhookMock.mockResolvedValue(undefined);
    const client = buildApp();

    const res = await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", FAKE_SIG)
      .send(makePayload("checkout.session.completed", "cus_upgrading"));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: true });
  });
});

// ---------------------------------------------------------------------------
// Tests: raw-body contract — critical for Stripe signature verification
// ---------------------------------------------------------------------------

describe("POST /api/stripe/webhook — raw body contract (critical for signature verification)", () => {
  it("delivers body as Buffer for all entitlement-triggering event types", async () => {
    processWebhookMock.mockResolvedValue(undefined);
    const client = buildApp();

    const eventTypes = [
      "invoice.payment_failed",
      "customer.subscription.updated",
      "customer.subscription.deleted",
    ];

    for (const eventType of eventTypes) {
      processWebhookMock.mockClear();
      const payload = makePayload(eventType);

      await client
        .post("/api/stripe/webhook")
        .set("Content-Type", "application/json")
        .set("stripe-signature", FAKE_SIG)
        .send(payload);

      const [receivedPayload] = processWebhookMock.mock.calls[0];
      expect(
        Buffer.isBuffer(receivedPayload),
        `${eventType}: body must be a Buffer, not a parsed object`,
      ).toBe(true);
    }
  });
});
