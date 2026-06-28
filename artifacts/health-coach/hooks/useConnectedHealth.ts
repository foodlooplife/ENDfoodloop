import { useCallback, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "@clerk/expo";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetScoreExplanationQueryKey,
  getListHealthConnectionsQueryKey,
  getListPrivacyConnectionsQueryKey,
  getListRecommendationsTodayQueryKey,
  getListScoreHistoryQueryKey,
  useConnectHealthSource,
  useDeleteHealthData,
  useDisconnectHealthSource,
  useImportHealthData,
  useListHealthConnections,
  useSyncHealthData,
  type HealthConnection,
} from "@workspace/api-client-react";

import {
  getNativeHealthAvailability,
  readNativeHealth,
  type HealthMetricKey,
  type NativeHealthAvailability,
  type NativeHealthProvider,
} from "@/lib/nativeHealth";

/**
 * Connected-Apps orchestration.
 *
 * Owns the real connect → read → import → sync flow against the API server for
 * the two native providers (Apple Health, Health Connect) and exposes their
 * live connection state. Degrades cleanly: when native health is unavailable
 * (web / Expo Go / unlinked module) the connect action reports why, and when
 * the user is signed out everything is read-only.
 */

// 90 days of history on first connect; afterwards we sync from the last anchor.
const FIRST_SYNC_DAYS = 90;
const ANCHOR_PREFIX = "foodloop.health.lastSync.";

export interface NativeConnectionState {
  provider: NativeHealthProvider;
  name: string;
  connected: boolean;
  status: string;
  lastSyncAt: string | null;
  grantedPermissions: string[];
}

export interface ConnectOutcome {
  ok: boolean;
  /** Why it failed / what to tell the user. */
  reason?: NativeHealthAvailability["reason"] | "signed_out" | "no_data" | "error";
  /** Canonical types we received data for (baseline confirmation). */
  presentTypes: HealthMetricKey[];
  /** Canonical types with no data (missing-data hint). */
  missingTypes: HealthMetricKey[];
  /** Raw samples imported. */
  imported: number;
}

const PROVIDER_NAMES: Record<NativeHealthProvider, string> = {
  apple_health: "Apple Health",
  google_health_connect: "Google Health Connect",
};

async function getAnchor(provider: string): Promise<string> {
  try {
    const v = await AsyncStorage.getItem(ANCHOR_PREFIX + provider);
    if (v) return v;
  } catch {
    // ignore
  }
  const d = new Date();
  d.setDate(d.getDate() - FIRST_SYNC_DAYS);
  return d.toISOString();
}

async function setAnchor(provider: string, iso: string): Promise<void> {
  try {
    await AsyncStorage.setItem(ANCHOR_PREFIX + provider, iso);
  } catch {
    // ignore
  }
}

export interface UseConnectedHealth {
  availability: NativeHealthAvailability;
  signedIn: boolean;
  loading: boolean;
  /** Live native-provider connection rows (server-backed). */
  connections: NativeConnectionState[];
  /** A provider action is in flight. */
  busyProvider: NativeHealthProvider | null;
  connect: (provider: NativeHealthProvider) => Promise<ConnectOutcome>;
  sync: (provider: NativeHealthProvider) => Promise<ConnectOutcome>;
  disconnect: (provider: NativeHealthProvider) => Promise<void>;
  deleteData: (provider: NativeHealthProvider) => Promise<void>;
}

export function useConnectedHealth(): UseConnectedHealth {
  const { isSignedIn } = useAuth();
  const qc = useQueryClient();
  const [busyProvider, setBusyProvider] = useState<NativeHealthProvider | null>(null);

  const enabled = !!isSignedIn;
  const availability = useMemo(() => getNativeHealthAvailability(), []);

  const connectionsQ = useListHealthConnections({
    query: { enabled, queryKey: getListHealthConnectionsQueryKey() },
  });

  const connectM = useConnectHealthSource();
  const disconnectM = useDisconnectHealthSource();
  const importM = useImportHealthData();
  const syncM = useSyncHealthData();
  const deleteM = useDeleteHealthData();

  const invalidate = useCallback(() => {
    void qc.invalidateQueries({ queryKey: getListHealthConnectionsQueryKey() });
    void qc.invalidateQueries({ queryKey: getListPrivacyConnectionsQueryKey() });
    // A sync recomputes the server-side score, so the score caches must refetch
    // too — otherwise the Today screen shows the stale value until a manual reload.
    void qc.invalidateQueries({ queryKey: getGetScoreExplanationQueryKey() });
    void qc.invalidateQueries({ queryKey: getListScoreHistoryQueryKey() });
    void qc.invalidateQueries({ queryKey: getListRecommendationsTodayQueryKey() });
  }, [qc]);

  const connections = useMemo<NativeConnectionState[]>(() => {
    const byProvider = new Map<string, HealthConnection>(
      (connectionsQ.data ?? []).map((c) => [c.provider, c]),
    );
    // Only surface the provider that matches the current platform. Exposing
    // both on every platform would let users "connect" the wrong one, causing
    // imported samples to be tagged with a mismatched provider name.
    const platformProvider = availability.provider;
    const providers =
      platformProvider != null
        ? [platformProvider]
        : (Object.keys(PROVIDER_NAMES) as NativeHealthProvider[]);
    return providers.map((provider) => {
      const row = byProvider.get(provider);
      return {
        provider,
        name: PROVIDER_NAMES[provider],
        connected: row?.status === "connected",
        status: row?.status ?? "disconnected",
        lastSyncAt: row?.lastSyncAt ? new Date(row.lastSyncAt).toISOString() : null,
        grantedPermissions: row?.grantedPermissions ?? [],
      };
    });
  }, [connectionsQ.data, availability.provider]);

  /** Read native samples since the anchor and import them; stamp a new anchor. */
  const readAndImport = useCallback(
    async (provider: NativeHealthProvider): Promise<ConnectOutcome> => {
      const since = await getAnchor(provider);
      const result = await readNativeHealth(since);

      let imported = 0;
      if (result.samples.length) {
        await importM.mutateAsync({ data: { provider, samples: result.samples } });
        imported = result.samples.length;
      }
      // Advance the incremental anchor only after a successful import.
      await setAnchor(provider, new Date().toISOString());

      return {
        ok: true,
        presentTypes: result.presentTypes,
        missingTypes: result.missingTypes,
        imported,
        reason: imported === 0 ? "no_data" : undefined,
      };
    },
    [importM],
  );

  const connect = useCallback(
    async (provider: NativeHealthProvider): Promise<ConnectOutcome> => {
      if (!enabled) {
        return { ok: false, reason: "signed_out", presentTypes: [], missingTypes: [], imported: 0 };
      }
      if (!availability.available) {
        return {
          ok: false,
          reason: availability.reason ?? "error",
          presentTypes: [],
          missingTypes: [],
          imported: 0,
        };
      }
      // Guard: the caller must match the platform-native provider. If they
      // mismatch, imported samples would be tagged with the wrong provider id.
      if (availability.provider && provider !== availability.provider) {
        return {
          ok: false,
          reason: "unsupported_platform",
          presentTypes: [],
          missingTypes: [],
          imported: 0,
        };
      }
      setBusyProvider(provider);
      try {
        const outcome = await readAndImport(provider);
        // Register the connection with the permissions we obtained.
        await connectM.mutateAsync({
          data: { provider, grantedPermissions: outcome.presentTypes },
        });
        // Sync stamps lastSyncAt and recomputes scores.
        await syncM.mutateAsync({ data: { provider } });
        invalidate();
        return outcome;
      } catch {
        return { ok: false, reason: "error", presentTypes: [], missingTypes: [], imported: 0 };
      } finally {
        setBusyProvider(null);
      }
    },
    [enabled, availability, readAndImport, connectM, syncM, invalidate],
  );

  const sync = useCallback(
    async (provider: NativeHealthProvider): Promise<ConnectOutcome> => {
      if (!enabled) {
        return { ok: false, reason: "signed_out", presentTypes: [], missingTypes: [], imported: 0 };
      }
      if (!availability.available) {
        return {
          ok: false,
          reason: availability.reason ?? "error",
          presentTypes: [],
          missingTypes: [],
          imported: 0,
        };
      }
      if (availability.provider && provider !== availability.provider) {
        return {
          ok: false,
          reason: "unsupported_platform",
          presentTypes: [],
          missingTypes: [],
          imported: 0,
        };
      }
      setBusyProvider(provider);
      try {
        const outcome = await readAndImport(provider);
        await syncM.mutateAsync({ data: { provider } });
        invalidate();
        return outcome;
      } catch {
        return { ok: false, reason: "error", presentTypes: [], missingTypes: [], imported: 0 };
      } finally {
        setBusyProvider(null);
      }
    },
    [enabled, availability, readAndImport, syncM, invalidate],
  );

  const disconnect = useCallback(
    async (provider: NativeHealthProvider): Promise<void> => {
      if (!enabled) return;
      setBusyProvider(provider);
      try {
        await disconnectM.mutateAsync({ data: { provider } });
        invalidate();
      } catch {
        // surfaced via mutation error state
      } finally {
        setBusyProvider(null);
      }
    },
    [enabled, disconnectM, invalidate],
  );

  const deleteData = useCallback(
    async (provider: NativeHealthProvider): Promise<void> => {
      if (!enabled) return;
      setBusyProvider(provider);
      try {
        await deleteM.mutateAsync({ data: { provider } });
        await setAnchor(provider, new Date(Date.now() - FIRST_SYNC_DAYS * 86_400_000).toISOString());
        invalidate();
      } catch {
        // surfaced via mutation error state
      } finally {
        setBusyProvider(null);
      }
    },
    [enabled, deleteM, invalidate],
  );

  return {
    availability,
    signedIn: enabled,
    loading: connectionsQ.isLoading,
    connections,
    busyProvider,
    connect,
    sync,
    disconnect,
    deleteData,
  };
}
