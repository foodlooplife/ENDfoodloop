import { useAuth } from "@clerk/expo";
import {
  useGetCoachSummary,
  getGetCoachSummaryQueryKey,
} from "@workspace/api-client-react";

import { useFoodLoop } from "@/context/FoodLoopContext";
import { TEST_PHASE_FREE_PLANS } from "@/lib/featureAccess";

export type EntitlementStatus = "loading" | "free" | "athlete" | "longevity";

/**
 * Determines the user's entitlement status by probing the premium
 * `GET /api/coach/summary` endpoint.
 *
 * - "free"     — not signed in, or signed in with no premium tier
 * - "athlete"  — signed in, premium Athlete tier
 * - "longevity"— signed in, premium Longevity tier
 * - "loading"  — request in flight
 *
 * Real login is required for any premium access — there is no offline or
 * unauthenticated bypass.
 *
 * During the Testphase (TEST_PHASE_FREE_PLANS=true), unauthenticated users
 * see the tier they chose in onboarding instead of the generic "free" tier.
 */
export function useEntitlement(): {
  status: EntitlementStatus;
  isPremium: boolean;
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
      };
    }
    return { status: "free", isPremium: false };
  }

  if (q.isLoading || q.isPending) {
    return { status: "loading", isPremium: false };
  }

  if (q.isError) {
    // During test phase the server has no real entitlements yet, so any
    // server-side failure (including 402) should resolve to the locally-stored
    // selectedTier rather than hard-gating the user at "free".
    if (TEST_PHASE_FREE_PLANS && isTestPlan) {
      return {
        status: selectedTier as EntitlementStatus,
        isPremium: selectedTier !== "free",
      };
    }
    // Any server-side failure (including 402) hard-gates to free — no bypass.
    return { status: "free", isPremium: false };
  }

  const tier = q.data?.tier ?? "free";
  return {
    status: tier as EntitlementStatus,
    isPremium: tier !== "free",
  };
}
