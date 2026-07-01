/**
 * Pure, platform-agnostic deep-link routing for push notification payloads.
 *
 * The app supports two payload shapes:
 *  - `data.route`  — route-based deep-link (e.g. "/", "/checkin", "/pillar/recover")
 *  - `data.screen` — legacy Loopy twin payload (screen="twin", optional tab=...)
 *
 * This module is intentionally free of React Native imports so it can be tested
 * with a plain Node.js test runner.
 */

export type NotificationPayload = Record<string, string> | undefined | null;

export type NotificationRoute =
  | { kind: "tabs" }
  | { kind: "checkin" }
  | { kind: "path"; path: string }
  | { kind: "twin"; tab: string }
  | { kind: "none" };

/**
 * Maps a raw notification `data` payload to a typed route descriptor.
 * The caller (e.g. `_layout.tsx`) translates the descriptor into actual
 * `router.push()` calls.
 */
export function resolveNotificationRoute(payload: NotificationPayload): NotificationRoute {
  if (!payload) return { kind: "none" };

  if (payload.route !== undefined) {
    const route = payload.route;
    if (route === "/" || route === "") return { kind: "tabs" };
    if (route === "/checkin") return { kind: "checkin" };
    return { kind: "path", path: route };
  }

  if (payload.screen === "twin") {
    const tab = payload.tab ?? "memory";
    return { kind: "twin", tab };
  }

  return { kind: "none" };
}
