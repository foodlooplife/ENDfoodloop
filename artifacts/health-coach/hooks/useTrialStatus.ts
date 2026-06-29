import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@clerk/expo";

const domain = process.env.EXPO_PUBLIC_DOMAIN ?? "";
function trialUrl(): string {
  if (domain) return `https://${domain}/api/billing/trial`;
  return `/api/billing/trial`;
}

interface TrialStatus {
  isActive: boolean;
  trialTier: string | null;
  trialEndsAt: string | null;
  daysLeft: number | null;
}

/**
 * Returns the user's server-side trial status from `GET /api/billing/trial`.
 * This is separate from Stripe's `trialing` status — it covers the 7-day
 * free trial started via `/api/billing/start-trial` without a payment method.
 *
 * - `isActive` — true when a trial is currently running
 * - `daysLeft` — number of days remaining (0 = ends today), null when no trial
 * - `dismissed` — whether the banner was dismissed this session
 * - `dismiss` — call to dismiss the banner
 */
export function useTrialStatus() {
  const { isSignedIn, getToken } = useAuth();
  const [dismissed, setDismissed] = useState(false);
  const [trial, setTrial] = useState<TrialStatus>({
    isActive: false,
    trialTier: null,
    trialEndsAt: null,
    daysLeft: null,
  });

  useEffect(() => {
    if (!isSignedIn) return;

    let cancelled = false;

    (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const resp = await fetch(trialUrl(), {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!resp.ok) return;
        const data: TrialStatus = await resp.json();
        if (!cancelled) setTrial(data);
      } catch {
      }
    })();

    return () => { cancelled = true; };
  }, [isSignedIn]);

  const dismiss = useCallback(() => setDismissed(true), []);

  return {
    isActive: trial.isActive,
    daysLeft: trial.daysLeft,
    dismissed,
    dismiss,
  };
}
