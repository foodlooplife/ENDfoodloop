/**
 * Coverage tests for POST /nutrition/photo-analyze.
 *
 * Covers every failure mode listed in the task:
 *   - multi-image happy path
 *   - legacy single `image` backward compatibility
 *   - max-5 image enforcement (extra images are silently dropped, not rejected)
 *   - 25 MB total-payload cap (413)
 *   - missing / invalid body (400)
 *   - AI unavailable / client missing (503)
 *
 * Auth is stubbed (requireAuth just calls next) so the tests exercise the real
 * route logic without a live database or Clerk session.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import supertest from "supertest";

// Hoist mutable mocks so they are available inside the vi.mock factory closures.
const { createMock, getClientMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  getClientMock: vi.fn(),
}));

vi.mock("../../lib/auth", () => ({
  requireAuth: (_req: Request, _res: Response, next: NextFunction) => next(),
  requireRole:
    () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

vi.mock("../../lib/openaiClient", () => ({
  getCoachClient: getClientMock,
  COACH_MODEL: "gpt-test",
}));

vi.mock("../../lib/llmLogger", () => ({
  logLlmUsage: vi.fn(),
}));

import nutritionRouter from "../nutrition";

// Minimal base64-looking string above the 100-char floor enforced by the route.
const IMG = `FakeBase64Image_${"QUJDREVG".repeat(20)}`;

/** Build a one-food completion response. */
function okCompletion(content: string) {
  return {
    choices: [{ message: { content } }],
    usage: { prompt_tokens: 10, completion_tokens: 20 },
  };
}

const SINGLE_FOOD =
  '[{"name":"Apfel","portion":"1 Stück","calories":52,"protein":0,"carbs":14,"fat":0,"fiber":2}]';

function makeApp() {
  const app = express();
  // Use a generous body limit so only the route's explicit 25 MB check fires.
  app.use(express.json({ limit: "50mb" }));
  app.use((req: Request, _res: Response, next: NextFunction) => {
    (req as unknown as { log: unknown }).log = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
      child: () => (req as unknown as { log: unknown }).log,
    };
    next();
  });
  app.use("/nutrition", nutritionRouter);
  return app;
}

describe("POST /nutrition/photo-analyze — multi-image happy path", () => {
  beforeEach(() => {
    createMock.mockReset();
    getClientMock.mockReset();
    getClientMock.mockReturnValue({
      chat: { completions: { create: createMock } },
    });
    createMock.mockResolvedValue(okCompletion(SINGLE_FOOD));
  });

  it("accepts multiple images and returns identified foods", async () => {
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: [IMG, IMG, IMG] });

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.foods)).toBe(true);
    expect(res.body.foods).toHaveLength(1);
    expect(res.body.foods[0].name).toBe("Apfel");
  });

  it("passes an optional description to the model alongside the images", async () => {
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: [IMG], description: "Olivenöl in der Pfanne" });

    expect(res.status).toBe(200);
    // Verify the model was called (with the description baked into userContent).
    expect(createMock).toHaveBeenCalledOnce();
    const call = createMock.mock.calls[0][0] as {
      messages: { role: string; content: unknown }[];
    };
    const userMsg = call.messages.find((m) => m.role === "user");
    expect(JSON.stringify(userMsg?.content)).toContain("Olivenöl");
  });

  it("returns up to 6 food items from the model response", async () => {
    const manyFoods = Array.from({ length: 8 }, (_, i) =>
      `{"name":"Food${i}","portion":"100g","calories":${100 + i},"protein":5,"carbs":10,"fat":3,"fiber":1}`,
    );
    createMock.mockResolvedValue(
      okCompletion(`[${manyFoods.join(",")}]`),
    );

    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: [IMG] });

    expect(res.status).toBe(200);
    expect(res.body.foods.length).toBeLessThanOrEqual(6);
  });
});

describe("POST /nutrition/photo-analyze — AI confidence field", () => {
  beforeEach(() => {
    createMock.mockReset();
    getClientMock.mockReset();
    getClientMock.mockReturnValue({
      chat: { completions: { create: createMock } },
    });
  });

  it("passes through a valid confidence level on each food", async () => {
    createMock.mockResolvedValue(
      okCompletion(
        '[{"name":"Apfel","portion":"1 Stück","calories":52,"protein":0,"carbs":14,"fat":0,"fiber":2,"confidence":"high"}]',
      ),
    );
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: [IMG] });

    expect(res.status).toBe(200);
    expect(res.body.foods[0].confidence).toBe("high");
  });

  it("normalizes case/whitespace on the confidence value", async () => {
    createMock.mockResolvedValue(
      okCompletion(
        '[{"name":"Reis","portion":"150g","calories":200,"protein":4,"carbs":44,"fat":1,"fiber":1,"confidence":" Medium "}]',
      ),
    );
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: [IMG] });

    expect(res.status).toBe(200);
    expect(res.body.foods[0].confidence).toBe("medium");
  });

  it("omits the confidence field when the model returns an unknown value", async () => {
    createMock.mockResolvedValue(
      okCompletion(
        '[{"name":"Suppe","portion":"1 Schüssel","calories":120,"protein":3,"carbs":18,"fat":2,"fiber":2,"confidence":"sehr-sicher"}]',
      ),
    );
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: [IMG] });

    expect(res.status).toBe(200);
    expect(res.body.foods[0]).not.toHaveProperty("confidence");
  });

  it("omits the confidence field on legacy responses without it", async () => {
    createMock.mockResolvedValue(okCompletion(SINGLE_FOOD));
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: [IMG] });

    expect(res.status).toBe(200);
    expect(res.body.foods[0]).not.toHaveProperty("confidence");
  });

  it("instructs the model to report a confidence level via the system prompt", async () => {
    createMock.mockResolvedValue(okCompletion(SINGLE_FOOD));
    await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: [IMG] });

    const call = createMock.mock.calls[0][0] as {
      messages: { role: string; content: unknown }[];
    };
    const sys = call.messages.find((m) => m.role === "system");
    expect(String(sys?.content)).toContain("confidence");
  });
});

describe("POST /nutrition/photo-analyze — legacy single image field", () => {
  beforeEach(() => {
    createMock.mockReset();
    getClientMock.mockReset();
    getClientMock.mockReturnValue({
      chat: { completions: { create: createMock } },
    });
    createMock.mockResolvedValue(okCompletion(SINGLE_FOOD));
  });

  it("accepts the legacy single `image` field", async () => {
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ image: IMG });

    expect(res.status).toBe(200);
    expect(res.body.foods).toHaveLength(1);
  });

  it("treats a single `image` as equivalent to images array with one element", async () => {
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ image: IMG });

    expect(createMock).toHaveBeenCalledOnce();
    const call = createMock.mock.calls[0][0] as {
      messages: { role: string; content: unknown[] }[];
    };
    const userMsg = call.messages.find((m) => m.role === "user");
    // userContent should have exactly one image_url part (no text, no description).
    const parts = userMsg?.content as { type: string }[];
    expect(parts.filter((p) => p.type === "image_url")).toHaveLength(1);
  });
});

describe("POST /nutrition/photo-analyze — max-5 image enforcement", () => {
  beforeEach(() => {
    createMock.mockReset();
    getClientMock.mockReset();
    getClientMock.mockReturnValue({
      chat: { completions: { create: createMock } },
    });
    createMock.mockResolvedValue(okCompletion(SINGLE_FOOD));
  });

  it("silently drops images beyond the 5-image cap and still succeeds", async () => {
    const sixImages = Array(6).fill(IMG);
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: sixImages });

    expect(res.status).toBe(200);
    // The model is still called — extra images are dropped, not rejected.
    expect(createMock).toHaveBeenCalledOnce();
    const call = createMock.mock.calls[0][0] as {
      messages: { role: string; content: unknown[] }[];
    };
    const userMsg = call.messages.find((m) => m.role === "user");
    const parts = userMsg?.content as { type: string }[];
    expect(parts.filter((p) => p.type === "image_url")).toHaveLength(5);
  });

  it("is idempotent — exactly 5 images pass through unchanged", async () => {
    const fiveImages = Array(5).fill(IMG);
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: fiveImages });

    expect(res.status).toBe(200);
    const call = createMock.mock.calls[0][0] as {
      messages: { role: string; content: unknown[] }[];
    };
    const userMsg = call.messages.find((m) => m.role === "user");
    const parts = userMsg?.content as { type: string }[];
    expect(parts.filter((p) => p.type === "image_url")).toHaveLength(5);
  });
});

describe("POST /nutrition/photo-analyze — 25 MB payload cap", () => {
  beforeEach(() => {
    getClientMock.mockReset();
    getClientMock.mockReturnValue({
      chat: { completions: { create: createMock } },
    });
  });

  it("rejects a payload whose total base64 length exceeds 25 MB with 413", async () => {
    // 5 images × 5_000_001 chars each = 25_000_005 bytes > 25 MB cap.
    const hugeImg = "A".repeat(5_000_001);
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: [hugeImg, hugeImg, hugeImg, hugeImg, hugeImg] });

    expect(res.status).toBe(413);
    expect(res.body.error).toBe("image_too_large");
  });

  it("allows a single image just under the per-image limit", async () => {
    createMock.mockResolvedValue(okCompletion(SINGLE_FOOD));
    // 4_999_900 chars is well within the 5_000_000 × 5 = 25 MB total cap.
    const okImg = "B".repeat(4_999_900);
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: [okImg] });

    // The image is above the 100-char floor and within the cap, so it should proceed.
    expect(res.status).toBe(200);
  });
});

describe("POST /nutrition/photo-analyze — missing / invalid body", () => {
  beforeEach(() => {
    getClientMock.mockReset();
    getClientMock.mockReturnValue({
      chat: { completions: { create: createMock } },
    });
  });

  it("returns 400 when neither images nor image is provided", async () => {
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("image_required");
  });

  it("returns 400 when images is an empty array", async () => {
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: [] });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("image_required");
  });

  it("returns 400 when images contains only non-string values", async () => {
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: [null, 42, true] });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("image_required");
  });

  it("returns 400 when images contains only short strings (below 100-char floor)", async () => {
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ images: ["too-short", "also-too-short"] });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("image_required");
  });

  it("returns 400 when the body is sent as plain text (no images)", async () => {
    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .set("Content-Type", "application/json")
      .send("{}");

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("image_required");
  });
});

describe("POST /nutrition/photo-analyze — AI unavailable (503)", () => {
  it("returns 503 with ai_unavailable when getCoachClient returns null", async () => {
    getClientMock.mockReset();
    getClientMock.mockReturnValue(null);

    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ image: IMG });

    expect(res.status).toBe(503);
    expect(res.body.error).toBe("ai_unavailable");
    // The foods array should still be present (empty) so the client can handle it.
    expect(Array.isArray(res.body.foods)).toBe(true);
  });

  it("includes an empty foods array in the 503 body for safe client handling", async () => {
    getClientMock.mockReset();
    getClientMock.mockReturnValue(null);

    const res = await supertest(makeApp())
      .post("/nutrition/photo-analyze")
      .send({ image: IMG });

    expect(res.body.foods).toEqual([]);
  });
});
