/**
 * Unit tests: Connect-screen state derivation after a wearable disconnect.
 *
 * Goal
 * ----
 * The Connect tab calls GET /health/connections and maps the response through
 * `buildConnectionStates` (extracted from `hooks/useWearableConnect.ts`) to
 * decide which UI elements to render:
 *
 *   connected: true  → active-state chip visible, no reconnect CTA
 *   connected: false → active-state chip hidden, reconnect CTA shown
 *
 * These tests prove that:
 *   1. A "connected" API row produces connected=true (chip visible).
 *   2. After disconnect, the "disconnected" API row immediately produces
 *      connected=false (chip hidden, reconnect CTA).
 *   3. An "expired" row also produces connected=false (same reconnect CTA).
 *   4. A provider absent from the API response defaults to connected=false
 *      so the UI never shows a stale chip for an un-connected device.
 *   5. Disconnecting one provider does not affect the display state of others.
 *   6. lastSyncAt is cleared (null) for a disconnected row, matching the
 *      server's disconnect handler which sets lastSyncAt=null.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildConnectionStates,
  type ApiConnectionRow,
  type ProviderMeta,
} from "./wearableConnectUtils";

const PROVIDERS: ProviderMeta[] = [
  { id: "oura",  name: "Oura Ring", tagline: "Schlaf · HRV · Readiness", grantedPermissions: ["hrv", "sleep_duration"] },
  { id: "whoop", name: "WHOOP",     tagline: "Recovery · Strain · Schlaf", grantedPermissions: ["hrv", "resting_hr"] },
  { id: "garmin",name: "Garmin",    tagline: "Aktivität · VO₂max · Stress", grantedPermissions: ["steps"] },
];

function row(provider: string, status: string, lastSyncAt: string | null = "2026-06-20T08:00:00.000Z"): ApiConnectionRow {
  return { provider, status, lastSyncAt, grantedPermissions: ["hrv"] };
}

describe("buildConnectionStates — Connect screen display logic", () => {
  it("connected API row → active-state chip visible (connected: true)", () => {
    const states = buildConnectionStates([row("oura", "connected")], PROVIDERS);
    const oura = states.find((s) => s.provider === "oura")!;
    assert.equal(oura.connected, true, "connected should be true when status=connected");
    assert.equal(oura.status, "connected");
  });

  it("disconnected API row → active chip hidden, reconnect CTA shown (connected: false)", () => {
    const states = buildConnectionStates([row("oura", "disconnected", null)], PROVIDERS);
    const oura = states.find((s) => s.provider === "oura")!;
    assert.equal(oura.connected, false, "connected must be false so reconnect CTA is shown");
    assert.equal(oura.status, "disconnected");
    assert.equal(oura.lastSyncAt, null, "lastSyncAt must be null after disconnect");
  });

  it("expired API row → active chip hidden, reconnect CTA shown (connected: false)", () => {
    const states = buildConnectionStates([row("oura", "expired", null)], PROVIDERS);
    const oura = states.find((s) => s.provider === "oura")!;
    assert.equal(oura.connected, false, "expired connection must not show active chip");
    assert.equal(oura.status, "expired");
  });

  it("provider absent from API response defaults to disconnected — no stale chip", () => {
    const states = buildConnectionStates([], PROVIDERS);
    for (const s of states) {
      assert.equal(s.connected, false, `${s.provider} should default to connected=false when absent`);
      assert.equal(s.status, "disconnected");
    }
  });

  it("Connect state after provider switch: disconnect Oura → Oura chip hidden, WHOOP chip stays visible", () => {
    const beforeDisconnect: ApiConnectionRow[] = [
      row("oura",  "connected"),
      row("whoop", "connected"),
    ];
    const beforeStates = buildConnectionStates(beforeDisconnect, PROVIDERS);
    assert.equal(beforeStates.find((s) => s.provider === "oura")!.connected, true);
    assert.equal(beforeStates.find((s) => s.provider === "whoop")!.connected, true);

    const afterDisconnect: ApiConnectionRow[] = [
      row("oura",  "disconnected", null),
      row("whoop", "connected"),
    ];
    const afterStates = buildConnectionStates(afterDisconnect, PROVIDERS);
    assert.equal(
      afterStates.find((s) => s.provider === "oura")!.connected,
      false,
      "Oura chip must hide after disconnect",
    );
    assert.equal(
      afterStates.find((s) => s.provider === "whoop")!.connected,
      true,
      "WHOOP chip must remain visible after Oura disconnect",
    );
  });

  it("all configured providers appear in the output regardless of API rows", () => {
    const states = buildConnectionStates([row("oura", "connected")], PROVIDERS);
    assert.equal(states.length, PROVIDERS.length, "every provider meta must produce a display row");
    const ids = states.map((s) => s.provider).sort();
    assert.deepEqual(ids, PROVIDERS.map((p) => p.id).sort());
  });

  it("grantedPermissions falls back to provider defaults when row is absent", () => {
    const states = buildConnectionStates([], PROVIDERS);
    const garmin = states.find((s) => s.provider === "garmin")!;
    assert.deepEqual(garmin.grantedPermissions, ["steps"]);
  });

  it("grantedPermissions from API row overrides provider defaults when present", () => {
    const r: ApiConnectionRow = { provider: "oura", status: "connected", lastSyncAt: null, grantedPermissions: ["hrv", "spo2"] };
    const states = buildConnectionStates([r], PROVIDERS);
    const oura = states.find((s) => s.provider === "oura")!;
    assert.deepEqual(oura.grantedPermissions, ["hrv", "spo2"]);
  });
});
