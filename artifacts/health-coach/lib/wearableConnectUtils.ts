/**
 * Pure (no React Native imports) helpers for the wearable Connect screen.
 *
 * Extracted from `hooks/useWearableConnect.ts` so the connection-state
 * derivation can be tested in the Node.js test runner without bundling any
 * Expo / React Native modules.
 */

/** Minimal shape from GET /health/connections that this function cares about. */
export interface ApiConnectionRow {
  provider: string;
  status?: string | null;
  lastSyncAt?: string | Date | null;
  grantedPermissions?: string[] | null;
  /** Server-side flag: true when the provider was recently disconnected and the
   *  replacement hasn't delivered its first successful import yet. */
  pendingProviderSwitch?: boolean | null;
}

/** Minimal provider-metadata shape (subset of WearableProviderMeta). */
export interface ProviderMeta<ID extends string = string> {
  id: ID;
  name: string;
  tagline: string;
  grantedPermissions: string[];
}

/**
 * UI state for a single wearable provider row in the Connect screen.
 *
 * - `connected: true`  → show active-state chip
 * - `connected: false` → hide chip, show "Reconnect" CTA
 *
 * The `ID` generic flows from the provider-metadata list so callers using a
 * typed union (e.g. `WearableProviderId`) get back a typed `provider` field
 * without an unsafe cast.
 */
export interface ConnectionDisplayState<ID extends string = string> {
  provider: ID;
  name: string;
  tagline: string;
  /** True only when status === "connected". Used by the UI to toggle the active chip. */
  connected: boolean;
  /** Raw status from the server: "connected" | "disconnected" | "expired". */
  status: string;
  lastSyncAt: string | null;
  grantedPermissions: string[];
  /** True when the provider was recently disconnected and no new import has arrived yet. */
  pendingProviderSwitch: boolean;
}

/**
 * Map raw API rows onto the per-provider display states shown by the Connect
 * tab.
 *
 * Providers not present in `apiRows` default to `status: "disconnected"` and
 * `connected: false` so the "Reconnect" CTA is shown rather than a stale
 * active chip.
 *
 * The generic `ID` parameter flows from the providers array so callers using
 * a typed union (e.g. `WearableProviderId`) receive a typed result without
 * an explicit cast.
 */
export function buildConnectionStates<ID extends string>(
  apiRows: ApiConnectionRow[],
  providers: ProviderMeta<ID>[],
): ConnectionDisplayState<ID>[] {
  const byProvider = new Map<string, ApiConnectionRow>(
    apiRows.map((r) => [r.provider, r]),
  );
  return providers.map((meta) => {
    const row = byProvider.get(meta.id);
    const rawSyncAt = row?.lastSyncAt;
    return {
      provider: meta.id,
      name: meta.name,
      tagline: meta.tagline,
      connected: row?.status === "connected",
      status: row?.status ?? "disconnected",
      lastSyncAt: rawSyncAt ? new Date(rawSyncAt).toISOString() : null,
      grantedPermissions: row?.grantedPermissions ?? meta.grantedPermissions,
      pendingProviderSwitch: row?.pendingProviderSwitch ?? false,
    };
  });
}
