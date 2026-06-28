import { useAuth } from "@clerk/expo";
import {
  useGetCoachSummary,
  getGetCoachSummaryQueryKey,
} from "@workspace/api-client-react";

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
 */
export function useEntitlement(): {
  status: EntitlementStatus;
  isPremium: boolean;
  isDemo: boolean;
} {
  const { isSignedIn } = useAuth();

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
    return { status: "demo", isPremium: true, isDemo: true };
  }

  if (q.isLoading || q.isPending) {
    return { status: "loading", isPremium: false, isDemo: false };
  }

  if (q.isError) {
    const err = q.error as { status?: number } | null;
    if (err?.status === 402) {
      return { status: "free", isPremium: false, isDemo: false };
    }
    // Network / server error → optimistically allow content through.
    return { status: "demo", isPremium: true, isDemo: false };
  }

  const tier = q.data?.tier ?? "athlete";
  return {
    status: tier as EntitlementStatus,
    isPremium: true,
    isDemo: false,
  };
}
