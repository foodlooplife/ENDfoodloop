/**
 * Integration tests: the upload-policy "finalize" checkpoint in
 * POST /api/partner/apply.
 *
 * Why this exists
 * ----------------
 * Signed PUT upload URLs cannot bind size/content-type at the storage layer
 * (see objectStorage-upload-policy.test.ts), so a client can request an
 * upload URL declaring "image/png" and then PUT arbitrary bytes/type. This
 * checkpoint re-validates the actual uploaded object's real GCS metadata the
 * moment it's referenced by an application submission — before anything is
 * persisted — and rejects the whole submission if any referenced upload
 * violates policy.
 *
 * What is real vs. stubbed
 * ------------------------
 * Real: the Express router, Zod validation, checkRequiredDocuments, and the
 * assertReferencedUploadsAreValid finalize check.
 * Stubbed: @workspace/db (in-memory insert), drizzle-orm operators, mailer,
 * audit, logger, and — crucially — `ObjectStorageService`, so tests can
 * simulate "actual GCS metadata differs from declared metadata" without a
 * live bucket.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response } from "express";
import supertest from "supertest";

const insertedRows: Record<string, unknown>[] = [];

vi.mock("@workspace/db", () => ({
  db: {
    insert: () => ({
      values: (v: Record<string, unknown>) => ({
        returning: async () => {
          const row = { id: globalThis.crypto.randomUUID(), createdAt: new Date(), ...v };
          insertedRows.push(row);
          return [row];
        },
      }),
    }),
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    }),
  },
  partnerApplicationsTable: {},
  adminPartnerNotesTable: {},
  usersTable: {},
}));

vi.mock("drizzle-orm", () => ({
  and: (...c: unknown[]) => ({ op: "and", c }),
  or: (...c: unknown[]) => ({ op: "or", c }),
  eq: (col: unknown, val: unknown) => ({ op: "eq", col, val }),
  ilike: (col: unknown, val: unknown) => ({ op: "ilike", col, val }),
  desc: (col: unknown) => ({ op: "desc", col }),
}));

vi.mock("../../lib/auth", () => ({
  requireAuth: (_req: Request, _res: Response, next: () => void) => next(),
  requireRole: () => (_req: Request, _res: Response, next: () => void) => next(),
}));

vi.mock("../../lib/audit", () => ({ writeAudit: vi.fn(async () => {}) }));

vi.mock("../../lib/logger", () => ({
  logger: {
    info: () => {},
    warn: () => {},
    error: () => {},
    debug: () => {},
    child: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }),
  },
}));

vi.mock("../../lib/mail/mailer", () => ({
  sendEmail: vi.fn(async () => {}),
  sendPartnerApprovedEmail: vi.fn(async () => {}),
}));

// The object-storage mock is the crux of these tests: it lets us simulate
// "the object referenced by this URL actually violates upload policy" or
// "doesn't exist" independent of what the client declared.
const assertUploadedObjectMeetsPolicy = vi.fn(async (_objectPath: string) => {});

vi.mock("../../lib/objectStorage", async () => {
  const actual = await vi.importActual<typeof import("../../lib/objectStorage")>(
    "../../lib/objectStorage",
  );
  return {
    ...actual,
    ObjectStorageService: class {
      assertUploadedObjectMeetsPolicy(objectPath: string) {
        return assertUploadedObjectMeetsPolicy(objectPath);
      }
    },
  };
});

import partnerApplicationsRouter from "../partnerApplications";
import { UploadPolicyViolationError } from "../../lib/objectStorage";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/partner", partnerApplicationsRouter);
  return supertest(app);
}

const validBody = {
  partnerType: "gym" as const,
  companyName: "FitStudio Berlin",
  contactPerson: "Anna Müller",
  email: "anna@fitstudio.de",
  country: "DE",
  city: "Berlin",
  offerDescription: "Premium gym offering personal training and group classes.",
  supportedPillars: ["move"] as const,
  documents: [{ name: "Gewerbeanmeldung", url: "/api/storage/objects/uploads/doc-1" }],
  complianceAccepted: true as const,
  termsAccepted: true as const,
};

beforeEach(() => {
  insertedRows.length = 0;
  assertUploadedObjectMeetsPolicy.mockReset();
  assertUploadedObjectMeetsPolicy.mockResolvedValue(undefined);
});

describe("POST /api/partner/apply — upload finalize checkpoint", () => {
  it("accepts a submission when all referenced uploads pass policy", async () => {
    const res = await buildApp().post("/api/partner/apply").send(validBody);

    expect(res.status).toBe(201);
    expect(assertUploadedObjectMeetsPolicy).toHaveBeenCalledWith(
      "/objects/uploads/doc-1",
    );
    expect(insertedRows).toHaveLength(1);
  });

  it("rejects the whole submission when a document's actual upload violates policy (declared vs. actual mismatch)", async () => {
    assertUploadedObjectMeetsPolicy.mockRejectedValue(
      new UploadPolicyViolationError('content type "application/x-msdownload" is not allowed'),
    );

    const res = await buildApp().post("/api/partner/apply").send(validBody);

    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/invalid or exceed/i);
    // Must never persist a submission referencing a policy-violating upload.
    expect(insertedRows).toHaveLength(0);
  });

  it("rejects when a photo URL's actual object exceeds the size ceiling", async () => {
    assertUploadedObjectMeetsPolicy.mockImplementation(async (path: string) => {
      if (path === "/objects/uploads/photo-1") {
        throw new UploadPolicyViolationError("size 99999999 bytes exceeds the limit");
      }
    });

    const res = await buildApp()
      .post("/api/partner/apply")
      .send({ ...validBody, photoUrls: ["/api/storage/objects/uploads/photo-1"] });

    expect(res.status).toBe(422);
    expect(insertedRows).toHaveLength(0);
  });

  it("rejects when the logo URL references a missing/deleted object", async () => {
    assertUploadedObjectMeetsPolicy.mockRejectedValue(new Error("Object not found"));

    const res = await buildApp()
      .post("/api/partner/apply")
      .send({ ...validBody, logoUrl: "/api/storage/objects/uploads/missing" });

    expect(res.status).toBe(422);
    expect(insertedRows).toHaveLength(0);
  });

  it("does not validate (and does not reject) external/legacy URLs unrelated to our storage", async () => {
    const res = await buildApp()
      .post("/api/partner/apply")
      .send({ ...validBody, logoUrl: "https://cdn.example.com/logo.png" });

    expect(res.status).toBe(201);
    // Only the document's storage URL should have been checked, not the
    // external logo URL.
    expect(assertUploadedObjectMeetsPolicy).toHaveBeenCalledTimes(1);
    expect(assertUploadedObjectMeetsPolicy).toHaveBeenCalledWith(
      "/objects/uploads/doc-1",
    );
  });
});
