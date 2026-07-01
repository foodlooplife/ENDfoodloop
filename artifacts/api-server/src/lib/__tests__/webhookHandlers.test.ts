/**
 * Unit tests: WebhookHandlers.processWebhook business logic.
 *
 * Unlike the route-level billing-webhook.test.ts (which mocks the whole
 * WebhookHandlers class and only tests the Express route contract), these
 * tests call processWebhook directly with mocked lower-level dependencies so
 * we can assert the actual side-effect behaviour described in the task
 * acceptance criteria:
 *
 *   #234 - invoice.payment_failed triggers entitlement reconciliation
 *   #234 - invoice.payment_failed sends a notification email when user exists
 *          and has not revoked account_notifications consent
 *   #234 - email is skipped when no user record exists for the customer ID
 *   #234 - email is skipped when the user has revoked consent
 *   #234 - an email-send failure is non-fatal (processWebhook still resolves)
 *   #237 - customer.subscription.deleted triggers reconciliation
 *   #237 - customer.subscription.updated triggers reconciliation
 *   #239 - payment_intent.created does NOT trigger reconciliation or email
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ---------------------------------------------------------------------------
// Hoisted mock handles — referenced in both vi.mock factories and test bodies
// ---------------------------------------------------------------------------

const {
  limitMock,
  reconcileMock,
  hasConsentMock,
  sendEmailMock,
  stripeSyncProcessMock,
} = vi.hoisted(() => ({
  limitMock: vi.fn<() => Promise<Array<{ id: string; email: string | null; name: string | null }>>>(),
  reconcileMock: vi.fn<(customerId: string) => Promise<void>>(),
  hasConsentMock: vi.fn<(userId: string, type: string) => Promise<boolean>>(),
  sendEmailMock: vi.fn<(email: string, data: unknown) => Promise<void>>(),
  stripeSyncProcessMock: vi.fn<(payload: Buffer, sig: string) => Promise<void>>(),
}));

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

vi.mock("drizzle-orm", () => ({ eq: vi.fn() }));

vi.mock("@workspace/db", () => ({
  db: {
    select: vi.fn().mockImplementation(() => ({
      from: vi.fn().mockImplementation(() => ({
        where: vi.fn().mockImplementation(() => ({
          limit: limitMock,
        })),
      })),
    })),
  },
  usersTable: {
    id: "id",
    email: "email",
    name: "name",
    stripeCustomerId: "stripeCustomerId",
  },
}));

vi.mock("../stripeClient", () => ({
  getStripeSync: vi.fn().mockResolvedValue({ processWebhook: stripeSyncProcessMock }),
  getUncachableStripeClient: vi.fn(),
  isStripeConfigured: vi.fn().mockReturnValue(false),
}));

vi.mock("../billing", () => ({
  reconcileEntitlementByCustomerId: reconcileMock,
}));

vi.mock("../consent", () => ({
  hasConsentOrDefault: hasConsentMock,
}));

vi.mock("../mail", () => ({
  sendPaymentFailedEmail: sendEmailMock,
}));

vi.mock("../logger", () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }),
  },
}));

// ---------------------------------------------------------------------------
// Import SUT — must come AFTER all vi.mock calls
// ---------------------------------------------------------------------------

import { WebhookHandlers } from "../webhookHandlers";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeBuffer(type: string, customerId = "cus_test"): Buffer {
  return Buffer.from(
    JSON.stringify({
      id: `evt_${type.replace(/\./g, "_")}`,
      type,
      data: {
        object: {
          customer: customerId,
          id: type.startsWith("invoice") ? `in_${Date.now()}` : `sub_${Date.now()}`,
        },
      },
    }),
    "utf8",
  );
}

const FAKE_SIG = "t=1234,v1=abc";

/** Flush the micro-task and macro-task queues so fire-and-forget email resolves. */
const flushAsync = () => new Promise<void>((resolve) => setTimeout(resolve, 20));

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  limitMock.mockReset();
  reconcileMock.mockReset();
  hasConsentMock.mockReset();
  sendEmailMock.mockReset();
  stripeSyncProcessMock.mockReset();

  // Defaults: stripe sync succeeds, no user found, consent granted, email ok
  stripeSyncProcessMock.mockResolvedValue(undefined);
  limitMock.mockResolvedValue([]);
  hasConsentMock.mockResolvedValue(true);
  sendEmailMock.mockResolvedValue(undefined);
  reconcileMock.mockResolvedValue(undefined);
});

// ---------------------------------------------------------------------------
// Buffer contract
// ---------------------------------------------------------------------------

describe("WebhookHandlers.processWebhook — payload contract", () => {
  it("throws synchronously when payload is not a Buffer", async () => {
    await expect(
      WebhookHandlers.processWebhook("not a buffer" as unknown as Buffer, FAKE_SIG),
    ).rejects.toThrow(/Payload must be a Buffer/);
  });

  it("accepts a Buffer payload and does not throw from the contract check", async () => {
    const payload = makeBuffer("payment_intent.created");
    await expect(WebhookHandlers.processWebhook(payload, FAKE_SIG)).resolves.toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Entitlement reconciliation
// ---------------------------------------------------------------------------

describe("WebhookHandlers.processWebhook — entitlement reconciliation", () => {
  it("calls reconcileEntitlementByCustomerId for invoice.payment_failed (#234)", async () => {
    const payload = makeBuffer("invoice.payment_failed", "cus_lapsed");

    await WebhookHandlers.processWebhook(payload, FAKE_SIG);

    expect(reconcileMock).toHaveBeenCalledOnce();
    expect(reconcileMock).toHaveBeenCalledWith("cus_lapsed");
  });

  it("calls reconcileEntitlementByCustomerId for customer.subscription.deleted (#237)", async () => {
    const payload = makeBuffer("customer.subscription.deleted", "cus_cancelled");

    await WebhookHandlers.processWebhook(payload, FAKE_SIG);

    expect(reconcileMock).toHaveBeenCalledOnce();
    expect(reconcileMock).toHaveBeenCalledWith("cus_cancelled");
  });

  it("calls reconcileEntitlementByCustomerId for customer.subscription.updated (#237)", async () => {
    const payload = makeBuffer("customer.subscription.updated", "cus_updated");

    await WebhookHandlers.processWebhook(payload, FAKE_SIG);

    expect(reconcileMock).toHaveBeenCalledOnce();
    expect(reconcileMock).toHaveBeenCalledWith("cus_updated");
  });

  it("does NOT call reconcileEntitlementByCustomerId for payment_intent.created (#239)", async () => {
    const payload = makeBuffer("payment_intent.created", "cus_test");

    await WebhookHandlers.processWebhook(payload, FAKE_SIG);

    expect(reconcileMock).not.toHaveBeenCalled();
  });

  it("does NOT call reconcileEntitlementByCustomerId for checkout.session.completed", async () => {
    const payload = makeBuffer("checkout.session.completed", "cus_test");

    await WebhookHandlers.processWebhook(payload, FAKE_SIG);

    expect(reconcileMock).not.toHaveBeenCalled();
  });

  it("is non-fatal when reconciliation throws — processWebhook still resolves (#234)", async () => {
    reconcileMock.mockRejectedValueOnce(new Error("DB unavailable"));
    const payload = makeBuffer("invoice.payment_failed", "cus_lapsed");

    await expect(WebhookHandlers.processWebhook(payload, FAKE_SIG)).resolves.toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Payment-failed email notification
// ---------------------------------------------------------------------------

describe("WebhookHandlers.processWebhook — payment-failed email (#234)", () => {
  it("sends a notification email when user exists and has account_notifications consent", async () => {
    limitMock.mockResolvedValueOnce([{ id: "u1", email: "user@example.com", name: "Test User" }]);
    hasConsentMock.mockResolvedValueOnce(true);

    const payload = makeBuffer("invoice.payment_failed", "cus_lapsed");
    await WebhookHandlers.processWebhook(payload, FAKE_SIG);
    await flushAsync();

    expect(sendEmailMock).toHaveBeenCalledOnce();
    expect(sendEmailMock).toHaveBeenCalledWith(
      "user@example.com",
      expect.objectContaining({ name: "Test User" }),
    );
  });

  it("skips the email when the user has revoked account_notifications consent (#234b)", async () => {
    limitMock.mockResolvedValueOnce([{ id: "u2", email: "user@example.com", name: null }]);
    hasConsentMock.mockResolvedValueOnce(false);

    const payload = makeBuffer("invoice.payment_failed", "cus_revoked");
    await WebhookHandlers.processWebhook(payload, FAKE_SIG);
    await flushAsync();

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("skips the email when no user record exists for the customer ID (#234c)", async () => {
    limitMock.mockResolvedValueOnce([]);

    const payload = makeBuffer("invoice.payment_failed", "cus_unknown");
    await WebhookHandlers.processWebhook(payload, FAKE_SIG);
    await flushAsync();

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("skips the email when the user has no email address on file (#234d)", async () => {
    limitMock.mockResolvedValueOnce([{ id: "u3", email: null, name: "No Email" }]);

    const payload = makeBuffer("invoice.payment_failed", "cus_noemail");
    await WebhookHandlers.processWebhook(payload, FAKE_SIG);
    await flushAsync();

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("is non-fatal when sendPaymentFailedEmail throws — processWebhook still resolves (#234e)", async () => {
    limitMock.mockResolvedValueOnce([{ id: "u4", email: "user@example.com", name: null }]);
    hasConsentMock.mockResolvedValueOnce(true);
    sendEmailMock.mockRejectedValueOnce(new Error("Resend rate limit"));

    const payload = makeBuffer("invoice.payment_failed", "cus_emailfail");
    await expect(WebhookHandlers.processWebhook(payload, FAKE_SIG)).resolves.toBeUndefined();
    await flushAsync();
    // sendEmail was attempted — the error was swallowed, not propagated.
    expect(sendEmailMock).toHaveBeenCalledOnce();
  });

  it("does NOT send a payment-failed email for subscription.deleted (different event type)", async () => {
    limitMock.mockResolvedValueOnce([{ id: "u5", email: "user@example.com", name: null }]);
    hasConsentMock.mockResolvedValueOnce(true);

    const payload = makeBuffer("customer.subscription.deleted", "cus_cancelled");
    await WebhookHandlers.processWebhook(payload, FAKE_SIG);
    await flushAsync();

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("checks hasConsentOrDefault with correct args: userId + 'account_notifications'", async () => {
    limitMock.mockResolvedValueOnce([{ id: "u6", email: "u@example.com", name: null }]);
    hasConsentMock.mockResolvedValueOnce(true);

    const payload = makeBuffer("invoice.payment_failed", "cus_consent_check");
    await WebhookHandlers.processWebhook(payload, FAKE_SIG);
    await flushAsync();

    expect(hasConsentMock).toHaveBeenCalledWith("u6", "account_notifications");
  });
});
