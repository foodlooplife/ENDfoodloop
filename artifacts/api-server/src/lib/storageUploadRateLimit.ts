/**
 * Lightweight in-memory sliding-window rate limiter for the public storage
 * upload-URL endpoint. `POST /storage/uploads/request-url` must stay
 * reachable without a session (the partner-application flow uploads
 * documents/photos before an account exists), so it cannot be gated behind
 * `requireAuth`. This limiter bounds anonymous abuse instead.
 *
 * 20 requests per IP per 10-minute window — enough for a full partner
 * application (profile photo + up to 6 gallery photos + 2 documents) with
 * headroom for retries, but far below what a file-hosting abuse script needs.
 *
 * See `nutritionRateLimit.ts` for the `req.ip` / trust-proxy rationale this
 * limiter follows.
 */

import type { Request, Response, NextFunction } from "express";

const WINDOW_MS = 10 * 60_000;
const MAX_REQUESTS = 20;

interface WindowEntry {
  count: number;
  windowStart: number;
}

const ipWindows = new Map<string, WindowEntry>();

export function storageUploadRateLimit(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const ip = req.ip ?? req.socket?.remoteAddress ?? "unknown";
  const now = Date.now();
  const entry = ipWindows.get(ip);

  if (!entry || now - entry.windowStart >= WINDOW_MS) {
    ipWindows.set(ip, { count: 1, windowStart: now });
    next();
    return;
  }

  entry.count += 1;

  if (entry.count > MAX_REQUESTS) {
    const retryAfterSecs = Math.ceil(
      (entry.windowStart + WINDOW_MS - now) / 1000,
    );
    res.setHeader("Retry-After", String(retryAfterSecs));
    res
      .status(429)
      .json({ error: "rate_limit_exceeded", retryAfterSeconds: retryAfterSecs });
    return;
  }

  next();
}
