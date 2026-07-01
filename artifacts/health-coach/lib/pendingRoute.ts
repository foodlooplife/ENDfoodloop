/**
 * Stores a single "pending deep link" path so the auth flow can navigate
 * to the originally-requested screen after a successful sign-in.
 *
 * Usage:
 *   – Call `storePendingRoute(href)` in _layout.tsx when a protected deep link
 *     arrives and the user is not yet signed in. Pass the full normalized href
 *     including leading slash and any query string (e.g. "/pillar/recover?tab=track").
 *   – Call `consumePendingRoute()` inside handleSuccess() to get (and clear)
 *     the stored href. Returns null when no pending route exists.
 *
 * Normalization: always ensure a leading slash before calling this function.
 * Paths without a leading slash resolve incorrectly from inside the (auth) group.
 */

let _pendingPath: string | null = null;

/**
 * Builds a normalized absolute path from the raw Expo Linking parse result.
 * `Linking.parse` returns `path` without a leading slash; this helper adds it
 * and appends any query params so the full intent is preserved.
 *
 * Returns null for paths that should not be stored (root, auth, oauth).
 */
export function buildPendingHref(
  rawPath: string | null | undefined,
  queryParams?: Record<string, string | string[]> | null,
): string | null {
  if (!rawPath) return null;

  // Ensure absolute path (Expo Linking returns paths without leading slash)
  const absPath = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;

  // Skip root, auth screens, and OAuth redirect paths
  if (absPath === "/" || absPath.startsWith("/(auth)") || absPath.startsWith("/oauth")) {
    return null;
  }

  if (!queryParams || Object.keys(queryParams).length === 0) {
    return absPath;
  }

  // Reconstruct query string, excluding Clerk internal params
  const CLERK_PARAMS = new Set(["__clerk_ticket", "__clerk_status", "code"]);
  const qs = Object.entries(queryParams)
    .filter(([k]) => !CLERK_PARAMS.has(k))
    .map(([k, v]) => {
      const val = Array.isArray(v) ? v[0] : v;
      return `${encodeURIComponent(k)}=${encodeURIComponent(val ?? "")}`;
    })
    .join("&");

  return qs ? `${absPath}?${qs}` : absPath;
}

export function storePendingRoute(href: string | null): void {
  if (!href) return;
  _pendingPath = href;
}

export function consumePendingRoute(): string | null {
  const p = _pendingPath;
  _pendingPath = null;
  return p;
}
