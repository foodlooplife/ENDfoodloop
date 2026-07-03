import { useAuth } from "@clerk/expo";
import { useCallback, useRef } from "react";

/**
 * @clerk/expo's `useAuth()` returns a brand-new `getToken` function on every
 * render (it is not memoized upstream). Any `useEffect`/`useCallback` that
 * lists the raw `getToken` from `useAuth()` in its dependency array will
 * therefore re-run on every render — if that effect also calls `setState`,
 * it creates an infinite fetch loop (observed as hundreds of requests/min
 * against the API and an eventual crash to the ErrorFallback screen).
 *
 * This hook returns a referentially stable function that always calls the
 * latest underlying `getToken` under the hood, so it is safe to depend on.
 */
export function useStableGetToken(): (options?: Parameters<ReturnType<typeof useAuth>["getToken"]>[0]) => Promise<string | null> {
  const { getToken } = useAuth();
  const ref = useRef(getToken);
  ref.current = getToken;

  return useCallback((options?: Parameters<typeof getToken>[0]) => ref.current(options), []);
}
