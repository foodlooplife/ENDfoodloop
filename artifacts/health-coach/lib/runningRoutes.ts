/**
 * Deterministic helpers around the curated route library (lib/data/runningRoutes.ts):
 *  - social-proof "X Läufer haben diese Strecke absolviert" counts
 *  - friends' HISTORICAL best time on a given route (derived, never live/multiplayer)
 *  - next waypoint/direction cue during a live run, computed purely from the
 *    route's own geometry (no external navigation service)
 *  - interpolated lat/lng position along a route, used to draw progress dots
 *    and per-split waypoint markers
 *
 * Friend "best time on this route" is synthesized (seeded on route+friend id)
 * because no per-route run history is tracked anywhere in the app yet. It
 * follows the same mulberry32-style seeded-RNG convention used throughout
 * lib/moveEngine.ts / lib/runningEngine.ts so results are stable across
 * renders and reloads.
 */
import type { ConnectUserSummary } from "@workspace/api-client-react";
import type { LatLng } from "@/lib/geo";
import type { RunRoute } from "@/lib/data/runningRoutes";

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rngFrom(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic "N Läufer haben diese Strecke absolviert" social-proof count. */
export function routeRunnerCount(route: RunRoute): number {
  const rnd = rngFrom(hashStr(`runners:${route.id}`));
  return 40 + Math.floor(rnd() * 260);
}

export interface FriendRouteHistory {
  id: string;
  name: string;
  initial: string;
  bestTimeSec: number;
  bestPaceSecPerKm: number;
}

/**
 * Friends who have (deterministically, historically) run this exact route,
 * with their personal-best time on it. Never live/concurrent — this is a
 * social "who else has done this" layer, not multiplayer tracking.
 */
export function friendRouteHistory(
  route: RunRoute,
  friends: ConnectUserSummary[],
): FriendRouteHistory[] {
  if (friends.length === 0) return [];
  return friends
    .filter((f) => rngFrom(hashStr(`hasrun:${route.id}:${f.id}`))() < 0.55)
    .slice(0, 5)
    .map((f) => {
      const rnd = rngFrom(hashStr(`time:${route.id}:${f.id}`));
      const paceSecPerKm = Math.round(255 + rnd() * 165); // ~4:15–7:00 /km
      const bestTimeSec = Math.round(paceSecPerKm * route.distanceKm);
      const label = (f.name?.trim() || f.username?.trim() || "Läufer");
      return {
        id: f.id,
        name: label,
        initial: label.charAt(0).toUpperCase(),
        bestTimeSec,
        bestPaceSecPerKm: paceSecPerKm,
      };
    });
}

export interface RouteWaypointCue {
  label: string;
  toGoM: number;
  isFinal: boolean;
}

/**
 * Next upcoming waypoint cue given progress along the route, computed purely
 * from the route's own km-tagged waypoints — no bearing/compass math and no
 * external turn-by-turn service.
 */
export function nextWaypointCue(route: RunRoute, distanceKm: number): RouteWaypointCue | null {
  const upcoming = route.waypoints.find((w) => w.atKm > distanceKm + 0.001);
  if (!upcoming) return null;
  return {
    label: upcoming.label,
    toGoM: Math.max(0, Math.round((upcoming.atKm - distanceKm) * 1000)),
    isFinal: upcoming.atKm >= route.distanceKm - 0.05,
  };
}

/** Interpolated lat/lng at a 0–1 fraction along the route's path. */
export function routePointAtFraction(route: RunRoute, frac: number): LatLng {
  const path = route.path;
  if (path.length === 0) return { lat: 0, lng: 0 };
  if (path.length === 1) return path[0];
  const clamped = Math.max(0, Math.min(1, frac));
  const totalSegs = path.length - 1;
  const pos = clamped * totalSegs;
  const idx = Math.min(totalSegs - 1, Math.floor(pos));
  const t = pos - idx;
  const a = path[idx];
  const b = path[idx + 1];
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
}

/** Interpolated lat/lng at a given cumulative distance (km) along the route. */
export function routePointAtKm(route: RunRoute, km: number): LatLng {
  return routePointAtFraction(route, route.distanceKm > 0 ? km / route.distanceKm : 0);
}
