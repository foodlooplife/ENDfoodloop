/**
 * Integration tests: GET /api/storage/objects/* access control.
 *
 * Confirms the two fixed vulnerabilities stay closed:
 *   1. Anonymous/unauthenticated requests are rejected before any object is
 *      served (401), and requests from authenticated non-partner/admin
 *      users are rejected (403) — objects are never reachable by role
 *      guessing or a valid-but-wrong-role session.
 *   2. Even for an authorized (partner/admin) caller, an object whose
 *      actual GCS metadata violates the upload policy (defense-in-depth,
 *      independent of what was declared at upload time) is never streamed
 *      back — it's deleted and 404'd instead.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

const getObjectEntityFile = vi.fn(async (_objectPath: string) => ({ __fakeFile: true }));
const downloadObject = vi.fn(
  async (_file: unknown) =>
    new Response("file-bytes", { headers: { "Content-Type": "image/png" } }),
);
const assertUploadedObjectMeetsPolicy = vi.fn(async (_objectPath: string) => {});

vi.mock("../../lib/objectStorage", async () => {
  const actual = await vi.importActual<typeof import("../../lib/objectStorage")>(
    "../../lib/objectStorage",
  );
  return {
    ...actual,
    ObjectStorageService: class {
      getObjectEntityFile(objectPath: string) {
        return getObjectEntityFile(objectPath);
      }
      downloadObject(file: unknown) {
        return downloadObject(file);
      }
      assertUploadedObjectMeetsPolicy(objectPath: string) {
        return assertUploadedObjectMeetsPolicy(objectPath);
      }
    },
  };
});

vi.mock("../../lib/storageUploadRateLimit", () => ({
  storageUploadRateLimit: (_req: Request, _res: Response, next: NextFunction) => next(),
}));

// Minimal auth stand-in that mirrors the real requireAuth/requireRole
// contract: requireAuth checks for a session, requireRole checks req.dbUser.role.
vi.mock("../../lib/auth", () => ({
  requireAuth: (req: Request, res: Response, next: NextFunction) => {
    if (!req.dbUser) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    next();
  },
  requireRole:
    (...roles: string[]) =>
    (req: Request, res: Response, next: NextFunction) => {
      if (!req.dbUser || !roles.includes(req.dbUser.role as string)) {
        res.status(403).json({ error: "forbidden" });
        return;
      }
      next();
    },
}));

import storageRouter from "../storage";
import { UploadPolicyViolationError } from "../../lib/objectStorage";

function buildApp(dbUser?: { id: string; role: string }) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (dbUser) req.dbUser = dbUser as Request["dbUser"];
    req.log = { warn: () => {}, error: () => {}, info: () => {}, debug: () => {} } as unknown as Request["log"];
    next();
  });
  app.use("/api/storage", storageRouter);
  return supertest(app);
}

beforeEach(() => {
  getObjectEntityFile.mockClear();
  downloadObject.mockClear();
  assertUploadedObjectMeetsPolicy.mockReset();
  assertUploadedObjectMeetsPolicy.mockResolvedValue(undefined);
});

describe("GET /api/storage/objects/* — access control", () => {
  it("returns 401 for an anonymous (unauthenticated) request", async () => {
    const res = await buildApp().get("/api/storage/objects/uploads/doc-1");

    expect(res.status).toBe(401);
    expect(getObjectEntityFile).not.toHaveBeenCalled();
    expect(downloadObject).not.toHaveBeenCalled();
  });

  it("returns 403 for an authenticated user without partner/admin role", async () => {
    const res = await buildApp({ id: "user-1", role: "user" }).get(
      "/api/storage/objects/uploads/doc-1",
    );

    expect(res.status).toBe(403);
    expect(getObjectEntityFile).not.toHaveBeenCalled();
  });

  it("serves the object for an authenticated partner when policy passes", async () => {
    const res = await buildApp({ id: "partner-1", role: "partner" }).get(
      "/api/storage/objects/uploads/doc-1",
    );

    expect(res.status).toBe(200);
    expect(assertUploadedObjectMeetsPolicy).toHaveBeenCalledWith(
      "/objects/uploads/doc-1",
    );
    expect(getObjectEntityFile).toHaveBeenCalledWith("/objects/uploads/doc-1");
  });

  it("serves the object for an authenticated admin when policy passes", async () => {
    const res = await buildApp({ id: "admin-1", role: "admin" }).get(
      "/api/storage/objects/uploads/doc-1",
    );

    expect(res.status).toBe(200);
  });

  it("never serves an object whose actual metadata violates upload policy, even to an authorized caller", async () => {
    assertUploadedObjectMeetsPolicy.mockRejectedValue(
      new UploadPolicyViolationError('content type "application/x-msdownload" is not allowed'),
    );

    const res = await buildApp({ id: "admin-1", role: "admin" }).get(
      "/api/storage/objects/uploads/malicious",
    );

    expect(res.status).toBe(404);
    expect(getObjectEntityFile).not.toHaveBeenCalled();
    expect(downloadObject).not.toHaveBeenCalled();
  });
});
