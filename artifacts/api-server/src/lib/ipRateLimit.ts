/**
 * Reusable in-memory sliding-window per-IP rate limiter for public routes.
 *
 * Each call to `createIpRateLimit()` returns an independent Express middleware
 * with its own process-local counter map — use one instance per protected
 * route group so limits don't bleed across unrelated endpoints.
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
 * burst-abuse protection. The counter map itself is bounded (see
 * `MAX_TRACKED_IPS`) so a distributed attacker spraying requests from many
 * distinct source IPs cannot grow this map without limit either.
 */

import type { Request, Response, NextFunction, RequestHandler } from "express";
import { BoundedTtlCache } from "./boundedCache";

interface WindowEntry {
  count: number;
  windowStart: number;
}

export interface IpRateLimitOptions {
  /** Sliding window size in milliseconds. */
  windowMs: number;
  /** Max requests allowed per IP per window. */
  max: number;
  /** Error code returned in the 429 JSON body. Defaults to "rate_limit_exceeded". */
  errorCode?: string;
}

// Ceiling on distinct tracked IPs per limiter instance. Bounded + TTL'd (via
// BoundedTtlCache) so a botnet spraying requests from many distinct source
// IPs can't grow this map without limit — old/idle IPs are evicted LRU-style
// once the cap is hit, on top of the window's own natural expiry.
const MAX_TRACKED_IPS = 50_000;

/**
 * Builds a fresh Express middleware with its own per-IP counter map. Manages a
 * per-IP sliding window (keyed on `req.ip`) and returns 429 + Retry-After on
 * excess. Requires the calling `app` to have `trust proxy` configured
 * correctly so `req.ip` resolves to the real client address.
 */
export function createIpRateLimit(options: IpRateLimitOptions): RequestHandler {
  const { windowMs, max, errorCode = "rate_limit_exceeded" } = options;
  const ipWindows = new BoundedTtlCache<WindowEntry>(MAX_TRACKED_IPS, windowMs);

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip ?? req.socket?.remoteAddress ?? "unknown";
    const now = Date.now();
    const entry = ipWindows.get(ip);

    if (!entry || now - entry.windowStart >= windowMs) {
      ipWindows.set(ip, { count: 1, windowStart: now });
      next();
      return;
    }

    entry.count += 1;

    if (entry.count > max) {
      const retryAfterSecs = Math.ceil((entry.windowStart + windowMs - now) / 1000);
      res.setHeader("Retry-After", String(retryAfterSecs));
      res.status(429).json({ error: errorCode, retryAfterSeconds: retryAfterSecs });
      return;
    }

    next();
  };
}
