import { useCallback, useEffect } from "react";
import { AppState } from "react-native";
import { useAuth } from "@clerk/expo";
import { useFoodLoop } from "@/context/FoodLoopContext";

/**
 * useDemoSync — syncs the server-authoritative demoExpiresAt on mount and
 * every time the app comes to the foreground.
 *
 * Only fires for authenticated users (isSignedIn). Non-authenticated demo
 * users keep their locally-computed expiry — the server endpoint requires
 * auth and returns 401 otherwise, which is silently ignored.
 *
 * When the server reports active=false (expired), demoExpiresAt is cleared
 * so the entitlement falls back to "free" on the next render cycle.
 */
export function useDemoSync(): void {
  const { isSignedIn, getToken } = useAuth();
  const { setDemoExpiresAt } = useFoodLoop();

  const doSync = useCallback(async () => {
    if (!isSignedIn) return;
    try {
      const token = await getToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/billing/demo", { method: "GET", headers });
      if (!res.ok) return;
      const data = await res.json() as { active?: boolean; demoExpiresAt?: string | null };
      if (data.active && data.demoExpiresAt) {
        setDemoExpiresAt(new Date(data.demoExpiresAt).toISOString());
      } else if (data.active === false) {
        setDemoExpiresAt(null);
      }
    } catch {
      // Network failure — keep local value
    }
  }, [isSignedIn, getToken, setDemoExpiresAt]);

  useEffect(() => {
    void doSync();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void doSync();
    });
    return () => sub.remove();
  }, [doSync]);
}
