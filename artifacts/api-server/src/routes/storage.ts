import { Router, type IRouter, type Request, type Response } from "express";
import { Readable } from "stream";
import {
  RequestUploadUrlBody,
  RequestUploadUrlResponse,
} from "@workspace/api-zod";
import {
  ObjectStorageService,
  ObjectNotFoundError,
  UploadPolicyViolationError,
  ALLOWED_OBJECT_CONTENT_TYPES,
  MAX_OBJECT_SIZE_BYTES,
} from "../lib/objectStorage";
import { requireAuth, requireRole } from "../lib/auth";
import { storageUploadRateLimit } from "../lib/storageUploadRateLimit";

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();

// Uploads must stay reachable pre-account (the public partner-application
// flow uploads documents/photos before the applicant has a session), so this
// route cannot be gated behind requireAuth. Instead it is bounded: a per-IP
// rate limit, a strict content-type allowlist, and a hard size ceiling. This
// keeps FoodLoop from being usable as an anonymous, unbounded file-hosting
// relay while leaving the legitimate flow intact.
//
// This declared-metadata check alone is NOT sufficient: the Replit storage
// sidecar's signed PUT URLs cannot carry GCS extension-header conditions
// (e.g. `x-goog-content-length-range`), so nothing stops a client from
// PUTting different bytes than it declared here. The actual enforcement
// point is `assertUploadedObjectMeetsPolicy`, which re-checks the real GCS
// object metadata (and deletes on violation) both defensively on every read
// below, and — more importantly — at the point objects get persisted into
// an app record (see partnerApplications.ts / partner.ts).
const ALLOWED_UPLOAD_CONTENT_TYPES = ALLOWED_OBJECT_CONTENT_TYPES;
const MAX_UPLOAD_SIZE_BYTES = MAX_OBJECT_SIZE_BYTES;

/**
 * POST /storage/uploads/request-url
 *
 * Request a presigned URL for file upload.
 * The client sends JSON metadata (name, size, contentType) — NOT the file.
 * Then uploads the file directly to the returned presigned URL.
 */
router.post(
  "/uploads/request-url",
  storageUploadRateLimit,
  async (req: Request, res: Response) => {
    const parsed = RequestUploadUrlBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Missing or invalid required fields" });
      return;
    }

    const { name, size, contentType } = parsed.data;

    if (!ALLOWED_UPLOAD_CONTENT_TYPES.has(contentType)) {
      res.status(400).json({ error: "unsupported_content_type" });
      return;
    }
    if (!Number.isFinite(size) || size <= 0 || size > MAX_UPLOAD_SIZE_BYTES) {
      res.status(400).json({ error: "invalid_file_size" });
      return;
    }

    try {
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);

      res.json(
        RequestUploadUrlResponse.parse({
          uploadURL,
          objectPath,
          metadata: { name, size, contentType },
        }),
      );
    } catch (error) {
      req.log.error({ err: error }, "Error generating upload URL");
      res.status(500).json({ error: "Failed to generate upload URL" });
    }
  },
);

/**
 * GET /storage/public-objects/*
 *
 * Serve public assets from PUBLIC_OBJECT_SEARCH_PATHS.
 * These are unconditionally public — no authentication or ACL checks.
 * IMPORTANT: Always provide this endpoint when object storage is set up.
 */
router.get("/public-objects/*filePath", async (req: Request, res: Response) => {
  try {
    const raw = req.params.filePath;
    const filePath = Array.isArray(raw) ? raw.join("/") : raw;
    const file = await objectStorageService.searchPublicObject(filePath);
    if (!file) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    const response = await objectStorageService.downloadObject(file);

    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));

    if (response.body) {
      const nodeStream = Readable.fromWeb(response.body as ReadableStream<Uint8Array>);
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (error) {
    req.log.error({ err: error }, "Error serving public object");
    res.status(500).json({ error: "Failed to serve public object" });
  }
});

/**
 * GET /storage/objects/*
 *
 * Serve object entities from PRIVATE_OBJECT_DIR.
 *
 * These objects include partner verification documents (business
 * registrations, certifications, medical licenses) uploaded before the
 * applicant has an account, so there is no per-object owner to check against
 * an ACL policy at read time. Instead this route requires an authenticated
 * session AND restricts access to the roles that legitimately review this
 * material — partners (their own dashboard/profile assets) and admins
 * (application review). Object paths are random UUIDs that are never listed,
 * so this closes the anonymous-read path without a per-object ACL system.
 */
router.get(
  "/objects/*path",
  requireAuth,
  requireRole("partner", "admin"),
  async (req: Request, res: Response) => {
    try {
      const raw = req.params.path;
      const wildcardPath = Array.isArray(raw) ? raw.join("/") : raw;
      const objectPath = `/objects/${wildcardPath}`;

      // Defense in depth: re-validate the actual stored object against the
      // upload policy before ever serving it, and delete it if it violates
      // policy. This is a backstop for objects that were somehow persisted
      // into an app record without going through the finalize checks in
      // partnerApplications.ts / partner.ts.
      await objectStorageService.assertUploadedObjectMeetsPolicy(objectPath);

      const objectFile = await objectStorageService.getObjectEntityFile(objectPath);
      const response = await objectStorageService.downloadObject(objectFile);

      res.status(response.status);
      response.headers.forEach((value, key) => res.setHeader(key, value));

      if (response.body) {
        const nodeStream = Readable.fromWeb(response.body as ReadableStream<Uint8Array>);
        nodeStream.pipe(res);
      } else {
        res.end();
      }
    } catch (error) {
      if (error instanceof ObjectNotFoundError) {
        req.log.warn({ err: error }, "Object not found");
        res.status(404).json({ error: "Object not found" });
        return;
      }
      if (error instanceof UploadPolicyViolationError) {
        req.log.warn({ err: error }, "Object violates upload policy; deleted");
        res.status(404).json({ error: "Object not found" });
        return;
      }
      req.log.error({ err: error }, "Error serving object");
      res.status(500).json({ error: "Failed to serve object" });
    }
  },
);

export default router;
