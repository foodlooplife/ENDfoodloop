/**
 * Integration tests: the post-checkout/portal return bridge (billingReturnRouter).
 *
 * Goal
 * ----
 * The upgrade confirmation ("features unlocked") card in membership.tsx only
 * appears when the deep-link the app is bounced back to carries `?success=1`.
 * That query param is appended by GET /api/billing/return — but ONLY on a
 * successful checkout, never on a cancel or a portal return. These tests lock
 * that contract down so a future change to the bridge can't silently stop the
 * card from ever showing (or, worse, show it after a cancel).
 *
 * What's covered
 * --------------
 *   1. status=success appends `?success=1` to a query-less redirect.
 *   2. status=success appends `&success=1` when the redirect already has a query.
 *   3. status=cancel does NOT append success (card must not show after cancel).
 *   4. status=portal does NOT append success (card must not show after portal).
 *   5. A missing/unsafe redirect never produces a `success=1` deep link.
 *   6. The redirect target is embedded in both the <meta refresh> and the
 *      location.replace script so the app actually receives the param.
 *
 * The bridge is a public (unauthenticated) router, so the harness just mounts it
 * directly — no auth/db/Stripe mocks needed.
 */

import { describe, it, expect } from "vitest";
import express from "express";
import supertest from "supertest";

import { billingReturnRouter } from "../billing";

function buildApp() {
  const app = express();
  app.use("/api/billing", billingReturnRouter);
  return supertest(app);
}

const APP_DEEP_LINK = "foodloop://expo-development-client/membership";

describe("GET /billing/return — ?success=1 append contract", () => {
  it("appends ?success=1 on a successful checkout with a query-less redirect", async () => {
    const client = buildApp();
    const res = await client
      .get("/api/billing/return")
      .query({ status: "success", redirect: APP_DEEP_LINK });

    expect(res.status).toBe(200);
    // The deep link the app is bounced to must carry success=1 so membership.tsx
    // flips showUnlock on.
    expect(res.text).toContain(`${APP_DEEP_LINK}?success=1`);
  });

  it("appends &success=1 when the redirect already contains a query string", async () => {
    const withQuery = `${APP_DEEP_LINK}?foo=bar`;
    const client = buildApp();
    const res = await client
      .get("/api/billing/return")
      .query({ status: "success", redirect: withQuery });

    expect(res.status).toBe(200);
    expect(res.text).toContain(`${withQuery}&success=1`);
    // Must not produce a second "?" — that would break param parsing.
    expect(res.text).not.toContain(`${withQuery}?success=1`);
  });

  it("does NOT append success=1 on a cancelled checkout", async () => {
    const client = buildApp();
    const res = await client
      .get("/api/billing/return")
      .query({ status: "cancel", redirect: APP_DEEP_LINK });

    expect(res.status).toBe(200);
    expect(res.text).not.toContain("success=1");
    // The cancel copy is shown instead.
    expect(res.text).toContain("Vorgang abgebrochen");
    // The plain deep link (no success param) is still present so the app closes.
    expect(res.text).toContain(APP_DEEP_LINK);
  });

  it("does NOT append success=1 on a portal return", async () => {
    const client = buildApp();
    const res = await client
      .get("/api/billing/return")
      .query({ status: "portal", redirect: APP_DEEP_LINK });

    expect(res.status).toBe(200);
    expect(res.text).not.toContain("success=1");
    expect(res.text).toContain(APP_DEEP_LINK);
  });

  it("never produces a success=1 deep link when no redirect is supplied", async () => {
    const client = buildApp();
    const res = await client
      .get("/api/billing/return")
      .query({ status: "success" });

    expect(res.status).toBe(200);
    expect(res.text).not.toContain("success=1");
  });

  it("ignores an unsafe (non-scheme) redirect and emits no success deep link", async () => {
    const client = buildApp();
    const res = await client
      .get("/api/billing/return")
      .query({ status: "success", redirect: "/relative/path" });

    expect(res.status).toBe(200);
    expect(res.text).not.toContain("success=1");
    // The relative path must not be treated as a redirect target.
    expect(res.text).not.toContain("location.replace");
  });

  it("embeds the success deep link in both the meta refresh and the redirect script", async () => {
    const client = buildApp();
    const res = await client
      .get("/api/billing/return")
      .query({ status: "success", redirect: APP_DEEP_LINK });

    expect(res.status).toBe(200);
    // <meta http-equiv="refresh" ...> carries the success deep link.
    expect(res.text).toMatch(/http-equiv="refresh"[^>]*success=1/);
    // The location.replace script also targets the success deep link.
    expect(res.text).toContain("location.replace");
    expect(res.text).toContain(`${APP_DEEP_LINK}?success=1`);
  });
});
