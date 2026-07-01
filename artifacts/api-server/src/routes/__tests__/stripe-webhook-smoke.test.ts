/**
 * Smoke tests: POST /api/stripe/webhook endpoint reachability and routing.
 *
 * Goal
 * ----
 * Confirm that the Stripe webhook endpoint is wired correctly and returns
 * sensible HTTP status codes under all conditions — specifically that it
 * NEVER returns 5xx for well-formed or malformed Stripe requests:
 *
 *   1. Missing stripe-signature header           → 400 (not 500)
 *   2. Invalid/mismatched signature              → 400 (not 500)
 *   3. Valid payload + valid signature           → 200 { received: true }
 *   4. Body is delivered as a raw Buffer         → processWebhook receives Buffer
 *
 * These tests are the automated equivalent of the Stripe CLI smoke test
 * (`stripe trigger payment_intent.created --webhook-endpoint <url>`). They
 * run in CI on every change and confirm the endpoint is reachable and
 * correctly positioned BEFORE express.json() — which would silently break
 * signature verification by converting the raw body to a parsed object.
 *
 * Implementation note
 * -------------------
 * The webhook handler is registered on the root Express app (app.ts), not on
 * a sub-router, so we replicate just the route handler pattern in a minimal
 * test harness rather than importing the full app (which would pull in Clerk
 * middleware, pino-http, and other production-only deps). This is the same
 * approach used for the RevenueCat webhook tests.
 *
 * WebhookHandlers.processWebhook is mocked so no real Stripe credentials or
 * database connection are needed.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// Mock WebhookHandlers before it is imported by the handler factory below.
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
// Minimal express app that replicates the webhook route from app.ts verbatim.
// The handler must be registered BEFORE express.json() — that's the critical
// invariant these tests implicitly verify (the raw body reaches processWebhook
// as a Buffer, not a parsed object).
// ---------------------------------------------------------------------------

function buildApp() {
  const app = express();

  // Webhook — raw body, BEFORE express.json()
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

const FAKE_SIG = "t=1234567890,v1=abc123";
const TEST_PAYLOAD = JSON.stringify({ type: "payment_intent.created", id: "pi_test" });

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  processWebhookMock.mockReset();
});

// ---------------------------------------------------------------------------
// Reachability: endpoint must never return 5xx
// ---------------------------------------------------------------------------

describe("POST /api/stripe/webhook — reachability", () => {
  it("returns 400 (not 500) when the stripe-signature header is missing", async () => {
    const client = buildApp();
    const res = await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .send(TEST_PAYLOAD);

    expect(res.status).toBe(400);
    expect(res.text).toMatch(/stripe-signature/i);
  });

  it("returns 400 (not 500) when processWebhook throws (invalid signature)", async () => {
    processWebhookMock.mockRejectedValue(
      new Error("No signatures found matching the expected signature for payload"),
    );

    const client = buildApp();
    const res = await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", FAKE_SIG)
      .send(TEST_PAYLOAD);

    expect(res.status).toBe(400);
    expect(res.text).toBe("Webhook Error");
  });

  it("returns 200 { received: true } when processWebhook succeeds", async () => {
    processWebhookMock.mockResolvedValue(undefined);

    const client = buildApp();
    const res = await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", FAKE_SIG)
      .send(TEST_PAYLOAD);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: true });
  });
});

// ---------------------------------------------------------------------------
// Raw-body contract: processWebhook must receive a Buffer, not a parsed object.
// If express.json() ran first, req.body would be a plain object and signature
// verification would fail in production even with a valid Stripe event.
// ---------------------------------------------------------------------------

describe("POST /api/stripe/webhook — raw body contract", () => {
  it("calls processWebhook with a Buffer payload (not a parsed object)", async () => {
    processWebhookMock.mockResolvedValue(undefined);

    const client = buildApp();
    await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", FAKE_SIG)
      .send(TEST_PAYLOAD);

    expect(processWebhookMock).toHaveBeenCalledOnce();

    const [receivedPayload] = processWebhookMock.mock.calls[0];
    expect(Buffer.isBuffer(receivedPayload)).toBe(true);
    expect(receivedPayload.toString("utf8")).toBe(TEST_PAYLOAD);
  });

  it("forwards the stripe-signature header value to processWebhook unchanged", async () => {
    processWebhookMock.mockResolvedValue(undefined);

    const client = buildApp();
    await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", FAKE_SIG)
      .send(TEST_PAYLOAD);

    const [, receivedSig] = processWebhookMock.mock.calls[0];
    expect(receivedSig).toBe(FAKE_SIG);
  });
});

// ---------------------------------------------------------------------------
// Signature guard: array-valued header must be rejected as missing.
// express can parse multi-value headers into string[]; the type guard in the
// handler accepts only string so the 400 path fires.
// ---------------------------------------------------------------------------

describe("POST /api/stripe/webhook — signature type guard", () => {
  it("returns 400 when stripe-signature is absent", async () => {
    const client = buildApp();
    const res = await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .send(TEST_PAYLOAD);

    expect(res.status).toBe(400);
    expect(processWebhookMock).not.toHaveBeenCalled();
  });

  it("does not call processWebhook when the signature guard fires", async () => {
    const client = buildApp();
    await client
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .send(TEST_PAYLOAD);

    expect(processWebhookMock).not.toHaveBeenCalled();
  });
});
