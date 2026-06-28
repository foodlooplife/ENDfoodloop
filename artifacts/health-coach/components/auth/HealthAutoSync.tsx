import { useCallback, useEffect, useRef } from "react";
import { AppState, type AppStateStatus } from "react-native";
import { useConnectedHealth } from "@/hooks/useConnectedHealth";

/**
 * Keeps the Biological Score fresh without user effort.
 *
 * Runs an anchor-based incremental sync (only new samples since the last sync
 * timestamp — already implemented in useConnectedHealth) for every connected
 * native provider whenever the app comes to the foreground, provided the last
 * sync is older than STALE_AFTER_MS. This is the automatic counterpart to the
 * manual "Jetzt syncen" button on the Connected-Apps screen.
 *
 * No UI. Degrades cleanly: does nothing when signed out, when no provider is
 * connected, or when native health is unavailable (web / Expo Go) — the sync
 * action itself guards those cases. A ref latch prevents a focus + AppState
 * "active" burst from firing overlapping syncs.
 */

// Only re-sync if the last sync is at least this old. Foregrounding the app a
// few seconds after backgrounding it shouldn't trigger a fresh import.
const STALE_AFTER_MS = 15 * 60 * 1000; // 15 minutes

export function HealthAutoSync() {
  const { signedIn, availability, connections, sync } = useConnectedHealth();
  const syncingRef = useRef(false);

  const maybeSync = useCallback(async () => {
    if (syncingRef.current) return;
    if (!signedIn || !availability.available) return;

    const now = Date.now();
    const due = connections.filter((conn) => {
      if (!conn.connected) return false;
      if (!conn.lastSyncAt) return true;
      return now - new Date(conn.lastSyncAt).getTime() >= STALE_AFTER_MS;
    });
    if (due.length === 0) return;

    syncingRef.current = true;
    try {
      for (const conn of due) {
        await sync(conn.provider);
      }
    } catch {
      // Best-effort background sync; errors surface on the manual sync screen.
    } finally {
      syncingRef.current = false;
    }
  }, [signedIn, availability.available, connections, sync]);

  useEffect(() => {
    // Run once on mount (covers cold start) and again on every foreground.
    void maybeSync();
    const handle = (state: AppStateStatus) => {
      if (state === "active") void maybeSync();
    };
    const subscription = AppState.addEventListener("change", handle);
    return () => subscription.remove();
  }, [maybeSync]);

  return null;
}
