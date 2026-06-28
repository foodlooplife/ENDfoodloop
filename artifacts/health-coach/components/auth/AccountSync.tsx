import { useEffect, useRef } from "react";
import { useAuth } from "@clerk/expo";
import { getGetMeQueryKey, useGetMe } from "@workspace/api-client-react";
import { showToast } from "@/components/StatusToast";
import { useFoodLoop } from "@/context/FoodLoopContext";

/**
 * Bridges the authenticated backend user (/api/me) into FoodLoopContext so the
 * app's displayed identity reflects the real signed-in account instead of the
 * former hardcoded demo user. JIT user provisioning happens server-side in
 * requireAuth, so the first /me call after sign-in returns a linked record.
 */
export function AccountSync() {
  const { isSignedIn } = useAuth();
  const { setAccount } = useFoodLoop();
  const { data } = useGetMe({
    query: { queryKey: getGetMeQueryKey(), enabled: !!isSignedIn },
  });

  const syncedRef = useRef(false);

  useEffect(() => {
    if (isSignedIn && data) {
      setAccount({
        id: data.id,
        email: data.email,
        name: data.name ?? null,
        role: data.role,
      });
      if (!syncedRef.current) {
        syncedRef.current = true;
        showToast({ message: "Sync abgeschlossen", icon: "refresh-cw" });
      }
    } else if (!isSignedIn) {
      setAccount(null);
      syncedRef.current = false;
    }
  }, [isSignedIn, data, setAccount]);

  return null;
}
