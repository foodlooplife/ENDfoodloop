import { useEffect, useState } from "react";

import { localSocialProofCount } from "@/lib/shareCard";
import { useStableGetToken } from "@/hooks/useStableGetToken";

const API_BASE = (process.env["EXPO_PUBLIC_API_BASE_URL"] ?? "").replace(/\/$/, "");

/**
 * Returns a social-proof count for a product.
 * Starts with a deterministic local value (instant, offline-safe),
 * then updates with the real API count if available.
 */
export function useSocialProofCount(productId: string): number {
  const getToken = useStableGetToken();
  const [count, setCount] = useState(() => localSocialProofCount(productId));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken().catch(() => null);
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;
        const r = await fetch(
          `${API_BASE}/api/shop/products/${encodeURIComponent(productId)}/social-proof`,
          { headers },
        );
        if (!cancelled && r.ok) {
          const json: unknown = await r.json();
          if (json !== null && typeof json === "object" && "count" in json && typeof (json as { count: unknown }).count === "number") {
            setCount((json as { count: number }).count);
          }
        }
      } catch {
        // keep local fallback
      }
    })();
    return () => { cancelled = true; };
  }, [productId, getToken]);

  return count;
}
