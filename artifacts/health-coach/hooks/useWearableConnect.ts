/**
 * Wearable OAuth connection hook.
 *
 * Manages the connect → OAuth browser flow → sync cycle for third-party
 * wearable providers (Oura, WHOOP, Garmin, Fitbit, Strava). Works alongside
 * `useConnectedHealth` which owns the native providers (Apple Health / Health
 * Connect).
 *
 * The OAuth flow:
 *  1. Fetch the authorization URL from the server (GET /health/oauth/url).
 *  2. Open it in a browser via expo-web-browser.
 *  3. The server handles the callback: exchanges code → token, imports data.
 *  4. Browser shows a success page; user closes it.
 *  5. This hook invalidates the connections query so the UI refreshes.
 *
 * Sync outcomes per provider are tracked so the UI can show inline progress
 * and result feedback without relying on server data refresh timing.
 */

import { useCallback, useMemo, useRef, useState } from "react";
import * as WebBrowser from "expo-web-browser";
import { useAuth } from "@clerk/expo";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetWearableOAuthUrlQueryKey,
  getListHealthConnectionsQueryKey,
  getListPrivacyConnectionsQueryKey,
  useDeleteHealthData,
  useDisconnectHealthSource,
  useSyncWearableData,
  useListHealthConnections,
  type WearableOAuthUrl,
  type HealthConnection,
} from "@workspace/api-client-react";

import { WEARABLE_PROVIDERS, type WearableProviderId } from "@/lib/wearableProviders";

export interface WearableConnectionState {
  provider: WearableProviderId;
  name: string;
  tagline: string;
  connected: boolean;
  status: string;
  lastSyncAt: string | null;
  grantedPermissions: string[];
  /** True when the provider was recently disconnected and no new import has arrived yet. */
  pendingProviderSwitch: boolean;
}

export interface WearableConnectOutcome {
  ok: boolean;
  demoMode?: boolean;
  reason?: "signed_out" | "fetch_error" | "browser_cancelled" | "sync_error" | "not_connected" | "expired";
}

/** Real-time outcome state for a single provider's last sync/connect operation. */
export type WearableSyncPhase = "idle" | "syncing" | "success" | "error";

export interface WearableSyncState {
  phase: WearableSyncPhase;
  /** Unix timestamp (ms) of when the last successful sync completed. */
  justSyncedAt: number | null;
  /** Why the last sync/connect failed. */
  errorReason: WearableConnectOutcome["reason"] | null;
}

export interface UseWearableConnect {
  loading: boolean;
  connections: WearableConnectionState[];
  busyProvider: WearableProviderId | null;
  /** Per-provider real-time sync outcome. Keyed by WearableProviderId. */
  syncStates: Partial<Record<WearableProviderId, WearableSyncState>>;
  /** True when any provider is actively syncing. */
  anyActive: boolean;
  /**
   * True when at least one connection has `pendingProviderSwitch` set — i.e.
   * a provider was disconnected but the replacement provider has not yet
   * delivered its first successful import. The score may be temporarily low
   * during this window; the UI should show a syncing indicator instead.
   */
  anyPendingSwitch: boolean;
  connect: (provider: WearableProviderId) => Promise<WearableConnectOutcome>;
  sync: (provider: WearableProviderId) => Promise<WearableConnectOutcome>;
  disconnect: (provider: WearableProviderId) => Promise<void>;
  deleteData: (provider: WearableProviderId) => Promise<void>;
  /** Clear the outcome state for a provider (e.g. after user dismisses error). */
  clearSyncState: (provider: WearableProviderId) => void;
}

const IDLE: WearableSyncState = { phase: "idle", justSyncedAt: null, errorReason: null };

export function useWearableConnect(): UseWearableConnect {
  const { isSignedIn, getToken } = useAuth();
  const qc = useQueryClient();
  const syncM = useSyncWearableData();
  const disconnectM = useDisconnectHealthSource();
  const deleteM = useDeleteHealthData();
  const [busyProvider, setBusyProvider] = useState<WearableProviderId | null>(null);
  const [syncStates, setSyncStates] = useState<Partial<Record<WearableProviderId, WearableSyncState>>>({});
  // Auto-clear success state after 5 minutes so the "gerade eben" label doesn't
  // persist indefinitely.
  const clearTimers = useRef<Partial<Record<WearableProviderId, ReturnType<typeof setTimeout>>>>({});

  const connectionsQ = useListHealthConnections({
    query: { enabled: !!isSignedIn, queryKey: getListHealthConnectionsQueryKey() },
  });

  const connections = useMemo<WearableConnectionState[]>(() => {
    const byProvider = new Map<string, HealthConnection>(
      (connectionsQ.data ?? []).map((c) => [c.provider, c]),
    );
    return WEARABLE_PROVIDERS.map((meta) => {
      const row = byProvider.get(meta.id);
      return {
        provider: meta.id,
        name: meta.name,
        tagline: meta.tagline,
        connected: row?.status === "connected",
        status: row?.status ?? "disconnected",
        lastSyncAt: row?.lastSyncAt ? new Date(row.lastSyncAt).toISOString() : null,
        grantedPermissions: row?.grantedPermissions ?? meta.grantedPermissions,
        pendingProviderSwitch: row?.pendingProviderSwitch ?? false,
      };
    });
  }, [connectionsQ.data]);

  const anyActive = useMemo(
    () => Object.values(syncStates).some((s) => s?.phase === "syncing"),
    [syncStates],
  );

  const anyPendingSwitch = useMemo(
    () => connections.some((c) => c.pendingProviderSwitch),
    [connections],
  );

  const setSyncPhase = useCallback(
    (provider: WearableProviderId, state: WearableSyncState) => {
      setSyncStates((prev) => ({ ...prev, [provider]: state }));
      // Schedule auto-clear for success state after 5 minutes.
      if (state.phase === "success") {
        clearTimeout(clearTimers.current[provider]);
        clearTimers.current[provider] = setTimeout(() => {
          setSyncStates((prev) => {
            const cur = prev[provider];
            if (cur?.phase === "success") return { ...prev, [provider]: IDLE };
            return prev;
          });
        }, 5 * 60 * 1000);
      }
    },
    [],
  );

  const clearSyncState = useCallback((provider: WearableProviderId) => {
    clearTimeout(clearTimers.current[provider]);
    setSyncStates((prev) => ({ ...prev, [provider]: IDLE }));
  }, []);

  const invalidate = useCallback(() => {
    void qc.invalidateQueries({ queryKey: getListHealthConnectionsQueryKey() });
    void qc.invalidateQueries({ queryKey: getListPrivacyConnectionsQueryKey() });
    void qc.invalidateQueries({ queryKey: getGetWearableOAuthUrlQueryKey() });
  }, [qc]);

  /**
   * Fetch the OAuth URL from the server using the current auth token.
   * We call the API manually (not via the generated query hook) so we can
   * supply the Bearer token and handle errors inline without caching.
   */
  const fetchOAuthUrl = useCallback(
    async (provider: WearableProviderId): Promise<WearableOAuthUrl | null> => {
      try {
        const token = await getToken();
        if (!token) return null;
        const base = process.env.EXPO_PUBLIC_API_BASE_URL ?? "/api";
        const url = `${base}/health/oauth/url?provider=${encodeURIComponent(provider)}`;
        const resp = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!resp.ok) return null;
        return (await resp.json()) as WearableOAuthUrl;
      } catch {
        return null;
      }
    },
    [getToken],
  );

  /**
   * Fetch the current connection rows directly (bypassing the cache) so we can
   * compare the state before and after the OAuth browser flow. Returns `null`
   * when the request can't be made or fails — callers must treat `null` as
   * "unknown", never as "no connections".
   */
  const fetchConnectionsSnapshot = useCallback(async (): Promise<HealthConnection[] | null> => {
    try {
      const token = await getToken();
      if (!token) return null;
      const base = process.env.EXPO_PUBLIC_API_BASE_URL ?? "/api";
      const resp = await fetch(`${base}/health/connections`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) return null;
      return (await resp.json()) as HealthConnection[];
    } catch {
      return null;
    }
  }, [getToken]);

  const connect = useCallback(
    async (provider: WearableProviderId): Promise<WearableConnectOutcome> => {
      if (!isSignedIn) return { ok: false, reason: "signed_out" };
      setBusyProvider(provider);
      setSyncPhase(provider, { phase: "syncing", justSyncedAt: null, errorReason: null });
      try {
        const oauthData = await fetchOAuthUrl(provider);
        if (!oauthData) {
          setSyncPhase(provider, { phase: "error", justSyncedAt: null, errorReason: "fetch_error" });
          return { ok: false, reason: "fetch_error" };
        }

        // Snapshot the connection state BEFORE the browser flow so we can tell
        // afterwards whether the callback actually created/refreshed it.
        const before = await fetchConnectionsSnapshot();
        const beforeRow = before?.find((row) => row.provider === provider);

        // Open the OAuth URL in an in-app browser.
        // For demo-connect the server immediately imports synthetic data and
        // shows a success page; for real OAuth the provider shows a login form.
        const result = await WebBrowser.openBrowserAsync(oauthData.authUrl, {
          showTitle: false,
          toolbarColor: "#ffffff",
          enableBarCollapsing: true,
        });

        if (result.type === "cancel") {
          setSyncPhase(provider, IDLE);
          return { ok: false, reason: "browser_cancelled" };
        }

        // After the browser closes (success page or silent error page), the
        // callback may have failed (e.g. expired/invalid state) without the app
        // ever learning. Re-read the connection state and confirm it actually
        // changed; if it didn't, surface a clear failure instead of stale data.
        const after = await fetchConnectionsSnapshot();
        invalidate();

        if (after !== null) {
          const afterRow = after.find((row) => row.provider === provider);
          const nowConnected = afterRow?.status === "connected";
          const wasConnected = beforeRow?.status === "connected";
          const syncAdvanced =
            !!afterRow?.lastSyncAt && afterRow.lastSyncAt !== (beforeRow?.lastSyncAt ?? null);
          // Success = the provider is connected AND either it was just connected
          // for the first time or its lastSyncAt moved forward (fresh import).
          const connected = nowConnected && (!wasConnected || syncAdvanced);
          if (!connected) {
            setSyncPhase(provider, { phase: "error", justSyncedAt: null, errorReason: "not_connected" });
            return { ok: false, reason: "not_connected" };
          }
        }

        setSyncPhase(provider, { phase: "success", justSyncedAt: Date.now(), errorReason: null });
        return { ok: true, demoMode: oauthData.demoMode };
      } catch {
        setSyncPhase(provider, { phase: "error", justSyncedAt: null, errorReason: "fetch_error" });
        return { ok: false, reason: "fetch_error" };
      } finally {
        setBusyProvider(null);
      }
    },
    [isSignedIn, fetchOAuthUrl, fetchConnectionsSnapshot, invalidate, setSyncPhase],
  );

  const sync = useCallback(
    async (provider: WearableProviderId): Promise<WearableConnectOutcome> => {
      if (!isSignedIn) return { ok: false, reason: "signed_out" };
      setBusyProvider(provider);
      setSyncPhase(provider, { phase: "syncing", justSyncedAt: null, errorReason: null });
      try {
        await syncM.mutateAsync({ data: { provider } });
        setSyncPhase(provider, { phase: "success", justSyncedAt: Date.now(), errorReason: null });
        return { ok: true };
      } catch (err) {
        // The server marks a connection "expired" (HTTP 409) when its OAuth
        // token can no longer be refreshed; surface that so the UI can prompt
        // a reconnect rather than a generic retry.
        const status = (err as { status?: number } | null)?.status;
        const reason: WearableConnectOutcome["reason"] = status === 409 ? "expired" : "sync_error";
        setSyncPhase(provider, { phase: "error", justSyncedAt: null, errorReason: reason });
        return { ok: false, reason };
      } finally {
        // Always refresh the connection list — on an expired sync the server
        // has flipped the row's status, which the cards render reactively.
        invalidate();
        setBusyProvider(null);
      }
    },
    [isSignedIn, syncM, invalidate, setSyncPhase],
  );

  const disconnect = useCallback(
    async (provider: WearableProviderId): Promise<void> => {
      if (!isSignedIn) return;
      setBusyProvider(provider);
      clearSyncState(provider);
      try {
        await disconnectM.mutateAsync({ data: { provider } });
        invalidate();
      } catch {
        // surfaced via mutation error state
      } finally {
        setBusyProvider(null);
      }
    },
    [isSignedIn, disconnectM, invalidate, clearSyncState],
  );

  const deleteData = useCallback(
    async (provider: WearableProviderId): Promise<void> => {
      if (!isSignedIn) return;
      setBusyProvider(provider);
      clearSyncState(provider);
      try {
        await deleteM.mutateAsync({ data: { provider } });
        invalidate();
      } catch {
        // surfaced via mutation error state
      } finally {
        setBusyProvider(null);
      }
    },
    [isSignedIn, deleteM, invalidate, clearSyncState],
  );

  return {
    loading: connectionsQ.isLoading,
    connections,
    busyProvider,
    syncStates,
    anyActive,
    anyPendingSwitch,
    connect,
    sync,
    disconnect,
    deleteData,
    clearSyncState,
  };
}
