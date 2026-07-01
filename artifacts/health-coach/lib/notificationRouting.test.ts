import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { resolveNotificationRoute } from "./notificationRouting.js";

describe("resolveNotificationRoute — deep-link routing for push notifications", () => {
  describe("route-based payloads (data.route)", () => {
    test('route="/" → Today tab', () => {
      assert.deepEqual(resolveNotificationRoute({ route: "/" }), { kind: "tabs" });
    });

    test('route="" (empty) → Today tab', () => {
      assert.deepEqual(resolveNotificationRoute({ route: "" }), { kind: "tabs" });
    });

    test('route="/checkin" → check-in screen', () => {
      assert.deepEqual(resolveNotificationRoute({ route: "/checkin" }), {
        kind: "checkin",
      });
    });

    test("arbitrary route → path pass-through", () => {
      assert.deepEqual(
        resolveNotificationRoute({ route: "/pillar/recover" }),
        { kind: "path", path: "/pillar/recover" },
      );
    });

    test("coach route → path pass-through", () => {
      assert.deepEqual(
        resolveNotificationRoute({ route: "/coach" }),
        { kind: "path", path: "/coach" },
      );
    });
  });

  describe("legacy twin payloads (data.screen)", () => {
    test('screen="twin" without tab → memory tab (default)', () => {
      assert.deepEqual(resolveNotificationRoute({ screen: "twin" }), {
        kind: "twin",
        tab: "memory",
      });
    });

    test('screen="twin", tab="loopy" → loopy tab', () => {
      assert.deepEqual(resolveNotificationRoute({ screen: "twin", tab: "loopy" }), {
        kind: "twin",
        tab: "loopy",
      });
    });
  });

  describe("empty / unknown payloads", () => {
    test("undefined payload → none", () => {
      assert.deepEqual(resolveNotificationRoute(undefined), { kind: "none" });
    });

    test("null payload → none", () => {
      assert.deepEqual(resolveNotificationRoute(null), { kind: "none" });
    });

    test("unknown keys only → none", () => {
      assert.deepEqual(resolveNotificationRoute({ foo: "bar" }), { kind: "none" });
    });

    test("unknown screen value → none", () => {
      assert.deepEqual(resolveNotificationRoute({ screen: "unknown" }), { kind: "none" });
    });
  });
});
