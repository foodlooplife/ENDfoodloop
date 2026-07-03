import React from "react";
import { useAuth } from "@clerk/expo";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useStableGetToken } from "@/hooks/useStableGetToken";

/**
 * useServerRole — fetches the canonical user role from GET /api/me.
 *
 * Follows the same Clerk-authenticated fetch pattern as useServerFeed and
 * useServerScore: `getToken()` is called before every request so the server
 * can verify the identity via its auth middleware (not just cookie-based
 * session state). Falls back to the locally-stored context role in demo mode,
 * offline, or when not authenticated.
 *
 * The hook provides a stable immediate value (local role) and the server role
 * replaces it once the fetch resolves, triggering a single re-render.
 */
export function useServerRole(): {
  role: string;
  serverRole: string | null;
  isLoading: boolean;
} {
  const { account, demoMode } = useFoodLoop();
  const { isSignedIn } = useAuth();
  const getToken = useStableGetToken();
  const localRole = account?.role ?? "user";

  const [serverRole, setServerRole] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(
    !demoMode && !!account && !!isSignedIn,
  );

  React.useEffect(() => {
    if (demoMode || !account || !isSignedIn) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);

    const baseUrl = (process.env.EXPO_PUBLIC_API_BASE_URL ?? "")
      .replace(/\/+$/, "")
      .replace(/\/api$/, "");
    const meUrl = baseUrl ? `${baseUrl}/api/me` : "/api/me";

    (async () => {
      try {
        const token = await getToken();
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;

        const res = await fetch(meUrl, { method: "GET", headers });
        if (!cancelled && res.ok) {
          const data: { role?: string } = await res.json();
          if (data?.role) setServerRole(data.role);
        }
      } catch {
        // Network failure — fall back silently to localRole
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [account, demoMode, isSignedIn, getToken]);

  return {
    role: serverRole ?? localRole,
    serverRole,
    isLoading,
  };
}
