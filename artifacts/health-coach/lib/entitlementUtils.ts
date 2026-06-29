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
