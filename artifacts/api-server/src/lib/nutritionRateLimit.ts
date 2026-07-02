/**
 * Lightweight in-memory sliding-window rate limiter for the public nutrition
 * endpoints. Protects USDA FoodData Central API quota and Open Food Facts from
 * being hammered by a single client.
 *
 * 60 requests per IP per 60-second window. Excess requests receive a 429 with
 * a Retry-After header so well-behaved clients can back off cleanly.
 *
 * IP derivation
 * -------------
 * `req.ip` is used as the rate-limit key — NOT raw `X-Forwarded-For`. Express
 * resolves `req.ip` according to the `trust proxy` application setting:
 *   - When `app.set("trust proxy", N)` is configured (e.g. N=1 for one reverse
 *     proxy), Express takes the first unverified IP left of the last N trusted
 *     hops in XFF, which is the real client IP and cannot be spoofed by adding
 *     extra entries to the left side of the header.
 *   - When trust proxy is NOT configured, `req.ip` equals the raw socket
 *     address (the immediately connecting peer), which also cannot be spoofed.
 *
 * Never read `req.headers["x-forwarded-for"]` directly here — that is trivially
 * spoofable on a public endpoint.
 *
 * In-memory only — state resets on server restart, which is acceptable for
 * burst-abuse protection. For durable limits across restarts see #867.
 */

import type { Request, Response, NextFunction } from "express";

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 60;

interface WindowEntry {
  count: number;
  windowStart: number;
}

const ipWindows = new Map<string, WindowEntry>();

/**
 * Express middleware — apply before route handlers on public nutrition routes.
 * Manages a per-IP sliding window (keyed on `req.ip`) and returns 429 +
 * Retry-After on excess. Requires the calling `app` to have `trust proxy`
 * configured correctly so `req.ip` resolves to the real client address.
 */
export function nutritionRateLimit(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // req.ip is resolved by Express using the trust proxy setting. Falling back
  // to the raw socket address ensures the limiter never no-ops even when
  // trust proxy is unconfigured.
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
