/**
 * Cloud sync client for the FoodLoop app state.
 *
 * Thin wrapper over the /api/me/sync-state endpoints. Uses plain fetch with
 * the Clerk bearer token — no React Query, no SDK — so it can be called from
 * non-hook contexts (debounce callbacks, effect cleanup, background tasks).
 *
 * URL construction: uses EXPO_PUBLIC_DOMAIN to build an absolute URL, matching
 * the same pattern as weather.ts and other direct fetch clients. Relative URLs
 * are not reliably supported by React Native's fetch in production Expo builds.
 *
 * Conflict rule (documented, never silent):
 *   Server keeps whichever snapshot has the higher `clientUpdatedAt` timestamp.
 *   If this device uploads an older snapshot the server returns its current
 *   version and the caller must decide whether to apply it locally.
 *
 * Offline behaviour:
 *   All errors are caught and surfaced as null returns. The caller
 *   (AppStateSyncManager) drives the retry loop — nothing here throws.
 */

/**
 * Returns the absolute API base URL for the sync endpoint.
 * Falls back to a relative URL in development (Expo Go / Metro dev server),
 * where the reverse proxy handles path-based routing.
 */
function syncBase(): string {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  if (domain) return `https://${domain}/api/me/sync-state`;
  // Dev fallback: Expo Go / Metro proxy routes /api/* correctly.
  return "/api/me/sync-state";
}

export interface RemoteSnapshot {
  payload: unknown;
  clientUpdatedAt: string;
  serverUpdatedAt: string;
}

/**
 * Download the current server snapshot for the authenticated user.
 * Returns null on 404 (no snapshot yet) or any network/auth error.
 */
export async function downloadSyncState(token: string): Promise<RemoteSnapshot | null> {
  try {
    const res = await fetch(syncBase(), {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 404) return null;
    if (!res.ok) return null;
    return (await res.json()) as RemoteSnapshot;
  } catch {
    return null;
  }
}

/**
 * Upload the local snapshot to the server.
 *
 * Returns the authoritative snapshot after conflict resolution:
 * - If the upload wins (newest): returns the newly stored version.
 * - If the server is newer: returns the server's version (caller should merge + apply it).
 * - Returns null on network/auth errors.
 */
export async function uploadSyncState(
  token: string,
  payload: unknown,
  clientUpdatedAt: string,
): Promise<RemoteSnapshot | null> {
  try {
    const res = await fetch(syncBase(), {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ payload, clientUpdatedAt }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as RemoteSnapshot;
  } catch {
    return null;
  }
}
