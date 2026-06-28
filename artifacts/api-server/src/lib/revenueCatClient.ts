/**
 * Lightweight RevenueCat REST API v1 client.
 *
 * Only used server-side. The integration is optional: when
 * REVENUECAT_SECRET_KEY is not set every exported function gracefully
 * degrades (isRevenueCatConfigured() returns false; getSubscriberInfo returns
 * null).
 *
 * Entitlement identifiers in RevenueCat must match the tier names used in
 * FoodLoop ("athlete", "longevity"). Any unrecognised entitlement id is
 * ignored.
 */

import { logger } from "./logger";
import type { EntitlementTier } from "@workspace/db";

const RC_API_BASE = "https://api.revenuecat.com/v1";

export function isRevenueCatConfigured(): boolean {
  return !!process.env.REVENUECAT_SECRET_KEY;
}

/**
 * Raw shape of a single entitlement object inside the RevenueCat subscriber
 * response. We only read the fields we care about.
 */
interface RCEntitlement {
  expires_date: string | null;
  purchase_date: string | null;
  product_identifier: string | null;
}

export interface RCSubscriberInfo {
  appUserId: string;
  entitlements: Record<string, RCEntitlement>;
}

/**
 * Fetches live subscriber data from the RevenueCat REST API.
 * Returns null when RC is not configured or the call fails.
 */
export async function getSubscriberInfo(
  appUserId: string,
): Promise<RCSubscriberInfo | null> {
  if (!isRevenueCatConfigured()) return null;
  const key = process.env.REVENUECAT_SECRET_KEY!;

  try {
    const resp = await fetch(
      `${RC_API_BASE}/subscribers/${encodeURIComponent(appUserId)}`,
      {
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          "X-Platform": "ios",
        },
      },
    );

    if (!resp.ok) {
      if (resp.status !== 404) {
        logger.warn(
          { status: resp.status, appUserId },
          "RevenueCat getSubscriberInfo non-ok response",
        );
      }
      return null;
    }

    const body = (await resp.json()) as {
      subscriber?: {
        entitlements?: Record<string, RCEntitlement>;
      };
    };

    return {
      appUserId,
      entitlements: body.subscriber?.entitlements ?? {},
    };
  } catch (err) {
    logger.warn({ err, appUserId }, "RevenueCat getSubscriberInfo failed");
    return null;
  }
}

/**
 * Given a RevenueCat subscriber info object, resolves the highest active
 * entitlement tier. An entitlement is considered active when its
 * `expires_date` is null (lifetime) or in the future.
 *
 * Returns "free" when no active entitlement is found.
 */
export function resolveRCTier(
  info: RCSubscriberInfo,
): { tier: EntitlementTier; expiresAt: Date | null } {
  const TIER_RANK: Record<EntitlementTier, number> = {
    free: 0,
    athlete: 1,
    longevity: 2,
  };

  let bestTier: EntitlementTier = "free";
  let bestExpiry: Date | null = null;

  for (const [id, ent] of Object.entries(info.entitlements)) {
    if (!isTier(id)) continue;

    const expiry = ent.expires_date ? new Date(ent.expires_date) : null;
    const expired = expiry !== null && expiry <= new Date();
    if (expired) continue;

    if (TIER_RANK[id] > TIER_RANK[bestTier]) {
      bestTier = id;
      bestExpiry = expiry;
    }
  }

  return { tier: bestTier, expiresAt: bestExpiry };
}

function isTier(value: string): value is EntitlementTier {
  return value === "athlete" || value === "longevity";
}
