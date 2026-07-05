/**
 * Pre-body-parsing auth gate for `/api/nutrition/photo-analyze`.
 *
 * That route accepts up to 5 base64-encoded JPEGs (~25 MB JSON body) and
 * requires authentication. Without this gate, the oversized JSON parser would
 * buffer the full body for ANY caller — including unauthenticated ones —
 * before the route-level `requireAuth` check ever runs, letting an attacker
 * force repeated 25 MB parses with no account.
 *
 * This middleware runs BEFORE the 25 MB `express.json()` parser and only
 * reads the Clerk auth state already resolved from headers/cookies by
 * `clerkMiddleware` (mounted earlier in the chain) — no body access, so it is
 * safe to run ahead of body parsing.
 */

import type { Request, Response, NextFunction, RequestHandler } from "express";
import { getAuth } from "@clerk/express";

export const photoAnalyzeAuthGate: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  const auth = getAuth(req);
  if (!auth?.userId) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  next();
};
