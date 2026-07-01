/**
 * Pure, side-effect-free entitlement resolution logic extracted from
 * `hooks/useEntitlement.ts` so it can be unit-tested without React.
 *
 * The hook wires the React context + server query, then delegates to
 * `resolveEntitlement` for the actual decision.
 */

import type { EntitlementStatus } from "@/hooks/useEntitlement";
import { TEST_PHASE_FREE_PLANS } from "./featureAccess";

export interface ServerQueryState {
  isLoading: boolean;
  isPending: boolean;
  isError: boolean;
  errorStatus?: number;
  tier?: string;
}

export interface EntitlementResult {
  status: EntitlementStatus;
  isPremium: boolean;
  isDemo: boolean;
}

/**
 * Resolves the entitlement status from the raw inputs the hook receives.
 *
 * Rules (in priority order):
 * 1. Not signed in + test phase active → locally-stored selectedTier
 * 2. Not signed in                     → "demo" (full content)
 * 3. Server loading                    → "loading"
 * 4. Server error + test phase active  → locally-stored selectedTier
 * 5. Server error, status 402          → "free"
 * 6. Server error (other)              → "demo" (offline fallback)
 * 7. Server success                    → tier from server (default "athlete")
 */
export function resolveEntitlement(
  isSignedIn: boolean,
  selectedTier: string,
  isTestPlan: boolean,
  server: ServerQueryState,
): EntitlementResult {
  if (!isSignedIn) {
    if (TEST_PHASE_FREE_PLANS && isTestPlan) {
      return {
        status: selectedTier as EntitlementStatus,
        isPremium: selectedTier !== "free",
        isDemo: false,
      };
    }
    return { status: "demo", isPremium: true, isDemo: true };
  }

  if (server.isLoading || server.isPending) {
    return { status: "loading", isPremium: false, isDemo: false };
  }

  if (server.isError) {
    if (TEST_PHASE_FREE_PLANS && isTestPlan) {
      return {
        status: selectedTier as EntitlementStatus,
        isPremium: selectedTier !== "free",
        isDemo: false,
      };
    }
    if (server.errorStatus === 402) {
      return { status: "free", isPremium: false, isDemo: false };
    }
    return { status: "demo", isPremium: true, isDemo: false };
  }

  const tier = server.tier ?? "athlete";
  return {
    status: tier as EntitlementStatus,
    isPremium: true,
    isDemo: false,
  };
}

// ── Offline entitlement fallback (#251) ──────────────────────────────────────

/**
 * Resolve the entitlement to show while the device is offline.
 *
 * Rules:
 * - If the user has never held a premium tier (never-premium baseline), show
 *   "free" — free users must never see premium content even during an outage.
 * - If the user previously had a paid tier (cachedTier is "athlete" or
 *   "longevity"), show that cached tier with an "Offline" badge so the
 *   experience degrades gracefully instead of blocking access.
 *
 * @param cachedTier       The last server-confirmed tier stored locally.
 * @param hasEverBeenPremium  Whether this user has ever held a paid tier.
 *                             Must be set server-authoritatively, not
 *                             inferred from cachedTier alone (a stale cache
 *                             after a downgrade must not grant access).
 */
export function resolveOfflineEntitlement(
  cachedTier: string | null | undefined,
  hasEverBeenPremium: boolean,
): EntitlementStatus {
  if (!hasEverBeenPremium) {
    return "free";
  }
  if (cachedTier === "longevity" || cachedTier === "athlete") {
    return cachedTier;
  }
  return "free";
}

// ── Downgrade eviction (#250) ─────────────────────────────────────────────────

/**
 * Whether a user currently viewing a premium screen should be evicted (i.e.
 * navigated back to the paywall) because their resolved tier no longer meets
 * the screen's requirement.
 *
 * Called in a `useEffect` that runs on every foreground sync. Returns `true`
 * the moment the sync delivers a lower tier — the screen then calls
 * `router.replace("/membership")` so the user lands on the paywall.
 *
 * @param requiredTier   The minimum tier the screen needs (e.g. "athlete").
 * @param resolvedTier   The server-confirmed tier from the latest sync.
 */
export function shouldEvictOnDowngrade(
  requiredTier: string,
  resolvedTier: string,
): boolean {
  const order: Record<string, number> = {
    free: 0,
    athlete: 1,
    longevity: 2,
    demo: 99,
  };
  const required = order[requiredTier] ?? 0;
  const resolved = order[resolvedTier] ?? 0;
  return resolved < required;
}
