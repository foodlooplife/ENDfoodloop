import { useEffect } from "react";
import { useAuth } from "@clerk/expo";
import { getGetMeQueryKey, useGetMe } from "@workspace/api-client-react";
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

  useEffect(() => {
    if (isSignedIn && data) {
      setAccount({
        id: data.id,
        email: data.email,
        name: data.name ?? null,
        role: data.role,
      });
    } else if (!isSignedIn) {
      setAccount(null);
    }
  }, [isSignedIn, data, setAccount]);

  return null;
}
