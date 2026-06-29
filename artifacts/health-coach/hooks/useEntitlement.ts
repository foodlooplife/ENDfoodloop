import { useAuth } from "@clerk/expo";
import {
  useGetCoachSummary,
  getGetCoachSummaryQueryKey,
} from "@workspace/api-client-react";

import { useFoodLoop } from "@/context/FoodLoopContext";
import { TEST_PHASE_FREE_PLANS } from "@/lib/featureAccess";

export type EntitlementStatus =
  | "loading"
  | "demo"
  | "free"
  | "athlete"
  | "longevity";

/**
 * Determines the user's entitlement status by probing the premium
 * `GET /api/coach/summary` endpoint.
 *
 * - "demo"     — not signed in, full content shown (offline demo)
 * - "free"     — signed in, server returned 402 → show upgrade gate
 * - "athlete"  — signed in, premium Athlete tier
 * - "longevity"— signed in, premium Longevity tier
 * - "loading"  — request in flight
 *
 * During the Testphase (TEST_PHASE_FREE_PLANS=true), unauthenticated users
 * see the tier they chose in onboarding instead of the generic "demo" tier.
 */
export function useEntitlement(): {
  status: EntitlementStatus;
  isPremium: boolean;
  isDemo: boolean;
} {
  const { isSignedIn } = useAuth();
  const { selectedTier, isTestPlan } = useFoodLoop();

  const q = useGetCoachSummary({
    query: {
      enabled: !!isSignedIn,
      queryKey: getGetCoachSummaryQueryKey(),
      retry: false,
      staleTime: 5 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
    },
  });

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

  if (q.isLoading || q.isPending) {
    return { status: "loading", isPremium: false, isDemo: false };
  }

  if (q.isError) {
    const err = q.error as { status?: number } | null;
    // During test phase the server has no real entitlements yet, so any
    // server-side failure (including 402) should resolve to the locally-stored
    // selectedTier rather than hard-gating the user at "free".
    if (TEST_PHASE_FREE_PLANS && isTestPlan) {
      return {
        status: selectedTier as EntitlementStatus,
        isPremium: selectedTier !== "free",
        isDemo: false,
      };
    }
    if (err?.status === 402) {
      return { status: "free", isPremium: false, isDemo: false };
    }
    // Non-402, non-test-phase error: grant demo-level access so offline users
    // are not hard-blocked.
    return { status: "demo", isPremium: true, isDemo: false };
  }

  const tier = q.data?.tier ?? "athlete";
  return {
    status: tier as EntitlementStatus,
    isPremium: true,
    isDemo: false,
  };
}
