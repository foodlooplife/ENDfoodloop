/**
 * useEvictOnDowngrade
 *
 * Navigation guard for premium screens: navigates the user to /membership
 * (the paywall) the moment the server-confirmed entitlement tier drops below
 * `requiredTier`. Runs on every entitlement change, including mid-session
 * foreground syncs, so a downgrade is reflected within one sync cycle.
 *
 * Usage (at the top of any premium screen component):
 *   useEvictOnDowngrade("athlete");
 */

import { useEffect } from "react";
import { router } from "expo-router";

import { useEntitlement } from "@/hooks/useEntitlement";
import { shouldEvictOnDowngrade } from "@/lib/entitlementUtils";

/**
 * @param requiredTier  Minimum tier the screen requires ("athlete" | "longevity").
 */
export function useEvictOnDowngrade(requiredTier: string): void {
  const { status } = useEntitlement();

  useEffect(() => {
    // Skip while still loading — handled by the auth gate, not this guard.
    if (status === "loading") return;
    if (shouldEvictOnDowngrade(requiredTier, status)) {
      router.replace("/membership");
    }
  }, [status, requiredTier]);
}
