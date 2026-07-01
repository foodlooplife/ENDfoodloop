/**
 * usePartners — returns the merged partner list (demo + live server partners).
 *
 * Fetches /api/connect/partners (requires auth + partner_recommendations consent).
 * Falls back to demoPartners silently when offline, unauthenticated, or when
 * the user has not granted the consent (API returns 403).
 */

import { useAuth } from "@clerk/expo";
import { useEffect, useRef, useState } from "react";

import { demoPartners } from "@/context/FoodLoopContext";
import type { PartnerLocation } from "@/lib/types";

export interface UsePartnersResult {
  partners: PartnerLocation[];
  isLoading: boolean;
}

function partnersApiUrl(): string {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  if (domain) return `https://${domain}/api/connect/partners`;
  return "/api/connect/partners";
}

export function usePartners(): UsePartnersResult {
  const { isSignedIn, getToken } = useAuth();
  const [livePartners, setLivePartners] = useState<PartnerLocation[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const fetchingRef = useRef(false);

  useEffect(() => {
    if (!isSignedIn || fetchingRef.current) return;
    fetchingRef.current = true;
    setIsLoading(true);

    (async () => {
      try {
        let token: string | null = null;
        try {
          token = await getToken();
        } catch {
          return;
        }
        if (!token) return;

        const res = await fetch(partnersApiUrl(), {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { partners: PartnerLocation[] };
        if (Array.isArray(data.partners) && data.partners.length > 0) {
          setLivePartners(data.partners);
        }
      } catch {
        // network error or parse failure → keep demoPartners
      } finally {
        fetchingRef.current = false;
        setIsLoading(false);
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn]);

  return {
    partners: livePartners ? [...demoPartners, ...livePartners] : demoPartners,
    isLoading,
  };
}
