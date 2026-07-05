/**
 * Unit tests: ObjectStorageService.assertUploadedObjectMeetsPolicy and
 * extractObjectPathFromStorageUrl.
 *
 * Goal
 * ----
 * The signed PUT URL minted for uploads cannot bind size/content-type
 * constraints (the Replit storage sidecar's signing API only takes
 * bucket/object/method/expiry — no GCS extension-header conditions like
 * `x-goog-content-length-range`). This means a client can request a signed
 * URL declaring "image/png, 2MB" and then PUT arbitrary bytes/type instead.
 *
 * `assertUploadedObjectMeetsPolicy` closes that gap by re-checking the real
 * GCS object metadata (not the client's declared metadata) and deleting any
 * object that violates policy. These tests prove:
 *   1. A compliant object (allowed type, size within ceiling) passes and is
 *      NOT deleted.
 *   2. An object whose actual content-type differs from every allowed type
 *      (e.g. declared as image/png but actually application/x-msdownload)
 *      is rejected AND deleted.
 *   3. An object whose actual size exceeds the ceiling (regardless of what
 *      was declared at request-url time) is rejected AND deleted.
 *   4. extractObjectPathFromStorageUrl only matches our own storage URLs.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../objectAcl", () => ({
  canAccessObject: vi.fn(async () => false),
  getObjectAclPolicy: vi.fn(async () => null),
  setObjectAclPolicy: vi.fn(async () => {}),
}));

const existsMock = vi.fn(async () => [true]);
const deleteMock = vi.fn(async () => {});
const getMetadataMock = vi.fn();

const fileMock = {
  exists: existsMock,
  delete: deleteMock,
  getMetadata: getMetadataMock,
};

const bucketMock = { file: vi.fn(() => fileMock) };

vi.mock("@google-cloud/storage", () => ({
  Storage: class {
    bucket() {
      return bucketMock;
    }
  },
  File: class {},
}));

process.env.PRIVATE_OBJECT_DIR = "/test-bucket/.private";

import {
  ObjectStorageService,
  UploadPolicyViolationError,
  extractObjectPathFromStorageUrl,
  ALLOWED_OBJECT_CONTENT_TYPES,
  MAX_OBJECT_SIZE_BYTES,
} from "../objectStorage";

describe("ObjectStorageService.assertUploadedObjectMeetsPolicy", () => {
  const service = new ObjectStorageService();
  const objectPath = "/objects/uploads/some-uuid";

  beforeEach(() => {
    vi.clearAllMocks();
    existsMock.mockResolvedValue([true]);
  });

  it("passes and does NOT delete a compliant object", async () => {
    getMetadataMock.mockResolvedValue([
      { size: 1024 * 1024, contentType: "image/png" },
    ]);

    await expect(
      service.assertUploadedObjectMeetsPolicy(objectPath),
    ).resolves.toBeUndefined();
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it("rejects AND deletes an object whose actual content-type is not allowed, even if a valid type was declared at request-url time", async () => {
    // Simulates: client requested a signed URL declaring "image/png", but
    // actually PUT an executable. The declared metadata is irrelevant here —
    // only the real GCS-reported contentType is checked.
    getMetadataMock.mockResolvedValue([
      { size: 1024, contentType: "application/x-msdownload" },
    ]);

    await expect(
      service.assertUploadedObjectMeetsPolicy(objectPath),
    ).rejects.toThrow(UploadPolicyViolationError);
    expect(deleteMock).toHaveBeenCalledTimes(1);
  });

  it("rejects AND deletes an object whose actual size exceeds the ceiling, even if a small size was declared", async () => {
    // Simulates: client declared size=1024 to get past the request-url
    // check, then PUT a much larger file.
    getMetadataMock.mockResolvedValue([
      { size: MAX_OBJECT_SIZE_BYTES + 1, contentType: "image/png" },
    ]);

    await expect(
      service.assertUploadedObjectMeetsPolicy(objectPath),
    ).rejects.toThrow(UploadPolicyViolationError);
    expect(deleteMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a zero-byte object", async () => {
    getMetadataMock.mockResolvedValue([{ size: 0, contentType: "image/png" }]);

    await expect(
      service.assertUploadedObjectMeetsPolicy(objectPath),
    ).rejects.toThrow(UploadPolicyViolationError);
    expect(deleteMock).toHaveBeenCalledTimes(1);
  });

  it("every entry in ALLOWED_OBJECT_CONTENT_TYPES passes at the size boundary", async () => {
    for (const contentType of ALLOWED_OBJECT_CONTENT_TYPES) {
      vi.clearAllMocks();
      existsMock.mockResolvedValue([true]);
      getMetadataMock.mockResolvedValue([
        { size: MAX_OBJECT_SIZE_BYTES, contentType },
      ]);
      await expect(
        service.assertUploadedObjectMeetsPolicy(objectPath),
      ).resolves.toBeUndefined();
    }
  });
});

describe("extractObjectPathFromStorageUrl", () => {
  it("extracts the objects path from a FoodLoop storage URL", () => {
    expect(
      extractObjectPathFromStorageUrl("/api/storage/objects/uploads/abc-123"),
    ).toBe("/objects/uploads/abc-123");
  });

  it("returns null for external/legacy URLs", () => {
    expect(
      extractObjectPathFromStorageUrl("https://cdn.example.com/logo.png"),
    ).toBeNull();
  });

  it("returns null for the public-objects route (not a private object)", () => {
    expect(
      extractObjectPathFromStorageUrl("/api/storage/public-objects/logo.png"),
    ).toBeNull();
  });

  it("returns null for an unrelated path", () => {
    expect(extractObjectPathFromStorageUrl("/api/me")).toBeNull();
  });
});
