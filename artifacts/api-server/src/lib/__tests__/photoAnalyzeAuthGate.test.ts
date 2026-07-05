/**
 * Unit tests: photoAnalyzeAuthGate.
 *
 * Verifies unauthenticated callers are rejected with 401 BEFORE any body is
 * read/parsed, and authenticated callers pass through untouched. This gate
 * is what prevents an unauthenticated attacker from forcing the server to
 * buffer the 25 MB JSON body allowed on `/api/nutrition/photo-analyze`.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request } from "express";
import supertest from "supertest";

const { mockGetAuth } = vi.hoisted(() => ({
  mockGetAuth: vi.fn<() => { userId: string | null }>(),
}));

vi.mock("@clerk/express", () => ({
  getAuth: mockGetAuth,
}));

describe("photoAnalyzeAuthGate", () => {
  let agent: ReturnType<typeof supertest>;
  let bodyParserCalled: boolean;
  let handlerCalled: boolean;

  beforeEach(async () => {
    vi.resetModules();
    mockGetAuth.mockReset();
    bodyParserCalled = false;
    handlerCalled = false;

    const { photoAnalyzeAuthGate } = await import("../photoAnalyzeAuthGate");
    const app = express();
    app.use("/nutrition/photo-analyze", photoAnalyzeAuthGate);
    // Stand-in for the large-body JSON parser mounted after the gate in app.ts.
    app.use("/nutrition/photo-analyze", (_req: Request, _res, next) => {
      bodyParserCalled = true;
      next();
    });
    app.post("/nutrition/photo-analyze", (_req, res) => {
      handlerCalled = true;
      res.json({ ok: true });
    });
    agent = supertest(app);
  });

  it("rejects unauthenticated callers with 401 before the body parser runs", async () => {
    mockGetAuth.mockReturnValue({ userId: null });
    const res = await agent.post("/nutrition/photo-analyze").send({ image: "x".repeat(1000) });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "unauthorized" });
    expect(bodyParserCalled).toBe(false);
    expect(handlerCalled).toBe(false);
  });

  it("allows authenticated callers through to the body parser and handler", async () => {
    mockGetAuth.mockReturnValue({ userId: "user_123" });
    const res = await agent.post("/nutrition/photo-analyze").send({ image: "x".repeat(1000) });
    expect(res.status).toBe(200);
    expect(bodyParserCalled).toBe(true);
    expect(handlerCalled).toBe(true);
  });
});
