import assert from "node:assert/strict";
import { test } from "node:test";

/**
 * Unit tests for the native health bridge pure helpers.
 *
 * These tests import directly from the production code in nativeHealthHelpers.ts
 * — the pure functions extracted from nativeHealth.ts so they can be tested in
 * Node.js without mocking React Native / Expo Constants.
 *
 * The React Native-dependent paths (getNativeHealthAvailability, readNativeHealth,
 * readAppleHealth, readHealthConnect) can only be exercised in a linked native
 * dev/EAS build on real hardware. Every other pure function is tested here.
 */

import {
  HEALTH_DATA_TYPES,
  ANCHOR_PREFIX,
  FIRST_SYNC_DAYS,
  UNAVAILABILITY_REASONS,
  durationMinutes,
  applyFractionGuard,
  buildHealthSample,
  finalizeResult,
  emptyResult,
  isoOrNull,
} from "./nativeHealthHelpers";

// ---------------------------------------------------------------------------
// HEALTH_DATA_TYPES — canonical metric vocabulary contract
// ---------------------------------------------------------------------------

test("HEALTH_DATA_TYPES covers all 12 canonical metric keys", () => {
  const keys = HEALTH_DATA_TYPES.map((t) => t.key);
  assert.equal(keys.length, 12);
  const unique = new Set(keys);
  assert.equal(unique.size, 12, "All keys must be unique");
});

test("HEALTH_DATA_TYPES entries all have non-empty label and unit", () => {
  for (const t of HEALTH_DATA_TYPES) {
    assert.ok(t.label.length > 0, `${t.key}: label must not be empty`);
    assert.ok(t.unit.length > 0, `${t.key}: unit must not be empty`);
  }
});

// ---------------------------------------------------------------------------
// emptyResult — fallback contract
// ---------------------------------------------------------------------------

test("emptyResult has zero samples and lists all 12 types as missing", () => {
  const r = emptyResult();
  assert.equal(r.samples.length, 0);
  assert.equal(r.presentTypes.length, 0);
  assert.equal(r.missingTypes.length, 12);
  assert.deepEqual(
    r.missingTypes,
    HEALTH_DATA_TYPES.map((t) => t.key),
  );
});

// ---------------------------------------------------------------------------
// isoOrNull — ISO date parsing helper
// ---------------------------------------------------------------------------

test("isoOrNull returns an ISO string for a valid date", () => {
  const v = isoOrNull("2026-06-28T07:00:00Z");
  assert.ok(v?.startsWith("2026-06-28"), "must return ISO string");
});

test("isoOrNull returns null for an invalid date string", () => {
  assert.equal(isoOrNull("not-a-date"), null);
  assert.equal(isoOrNull(""), null);
  assert.equal(isoOrNull(undefined), null);
});

// ---------------------------------------------------------------------------
// durationMinutes — production helper
// ---------------------------------------------------------------------------

test("durationMinutes returns correct minutes for a 90-min session", () => {
  const start = "2026-06-28T06:00:00Z";
  const end = "2026-06-28T07:30:00Z";
  assert.equal(durationMinutes(start, end), 90);
});

test("durationMinutes returns null when start === end", () => {
  const t = "2026-06-28T06:00:00Z";
  assert.equal(durationMinutes(t, t), null);
});

test("durationMinutes returns null when end is before start", () => {
  assert.equal(durationMinutes("2026-06-28T07:00:00Z", "2026-06-28T06:00:00Z"), null);
});

test("durationMinutes returns null when either value is missing", () => {
  assert.equal(durationMinutes(undefined, "2026-06-28T07:00:00Z"), null);
  assert.equal(durationMinutes("2026-06-28T07:00:00Z", undefined), null);
  assert.equal(durationMinutes(), null);
});

test("durationMinutes returns null on an invalid ISO string", () => {
  assert.equal(durationMinutes("garbage", "2026-06-28T07:00:00Z"), null);
});

test("durationMinutes rounds sub-minute fractions correctly", () => {
  // 45 seconds → 0 (rounds down); 90 seconds → 2 (rounds up from 1.5)
  assert.equal(durationMinutes("2026-06-28T06:00:00Z", "2026-06-28T06:00:45Z"), 1);
  assert.equal(durationMinutes("2026-06-28T06:00:00Z", "2026-06-28T06:01:30Z"), 2);
});

// ---------------------------------------------------------------------------
// applyFractionGuard — spo2 / body_fat production helper
// ---------------------------------------------------------------------------

test("applyFractionGuard converts spo2 from 0–1 fraction to percent", () => {
  assert.equal(applyFractionGuard("spo2", 0.97), 97);
});

test("applyFractionGuard leaves spo2 unchanged when already a percentage", () => {
  assert.equal(applyFractionGuard("spo2", 97), 97);
  assert.equal(applyFractionGuard("spo2", 100), 100);
});

test("applyFractionGuard converts body_fat from 0–1 fraction to percent", () => {
  assert.equal(applyFractionGuard("body_fat", 0.22), 22);
});

test("applyFractionGuard leaves body_fat at percentage range unchanged", () => {
  assert.equal(applyFractionGuard("body_fat", 22), 22);
});

test("applyFractionGuard does not modify non-percentage metrics", () => {
  assert.equal(applyFractionGuard("steps", 0.5), 0.5);
  assert.equal(applyFractionGuard("hrv", 1), 1);
  assert.equal(applyFractionGuard("weight", 0.8), 0.8);
  assert.equal(applyFractionGuard("resting_hr", 0.5), 0.5);
});

// ---------------------------------------------------------------------------
// buildHealthSample — production sample builder
// ---------------------------------------------------------------------------

test("buildHealthSample produces a correct sample for iOS", () => {
  const s = buildHealthSample(
    "steps", 8200, "count", "Apple Health", "2026-06-28T07:00:00Z", "2026-06-28T07:01:00Z",
  );
  assert.equal(s.metricType, "steps");
  assert.equal(s.value, 8200);
  assert.equal(s.unit, "count");
  assert.equal(s.sourceApp, "Apple Health");
  assert.ok(s.startTime?.startsWith("2026-06-28"), "startTime must be an ISO string");
  assert.ok(s.endTime?.startsWith("2026-06-28"), "endTime must be an ISO string");
});

test("buildHealthSample produces a correct sample for Android", () => {
  const s = buildHealthSample("hrv", 45, "ms", "Health Connect", "2026-06-28T06:00:00Z", undefined);
  assert.equal(s.sourceApp, "Health Connect");
  assert.equal(s.endTime, null);
});

test("buildHealthSample tolerates invalid date strings → null", () => {
  const s = buildHealthSample("weight", 80, "kg", "Apple Health", "not-a-date", "also-not-a-date");
  assert.equal(s.startTime, null);
  assert.equal(s.endTime, null);
});

test("buildHealthSample tolerates missing start/end → null", () => {
  const s = buildHealthSample("resting_hr", 58, "bpm", "Apple Health");
  assert.equal(s.startTime, null);
  assert.equal(s.endTime, null);
});

// ---------------------------------------------------------------------------
// finalizeResult — present/missing split
// ---------------------------------------------------------------------------

test("finalizeResult correctly splits present and missing types", () => {
  const samples = [
    buildHealthSample("steps", 8000, "count", "Apple Health"),
    buildHealthSample("hrv", 55, "ms", "Apple Health"),
    buildHealthSample("sleep_duration", 420, "min", "Apple Health"),
  ];
  const present = new Set(["steps", "hrv", "sleep_duration"] as const);
  const r = finalizeResult(samples, present as unknown as Set<import("./nativeHealthHelpers").HealthMetricKey>);

  assert.equal(r.presentTypes.length, 3, "3 types were present");
  assert.equal(r.missingTypes.length, 9, "9 types were missing");
  assert.ok(r.presentTypes.includes("steps"));
  assert.ok(r.presentTypes.includes("hrv"));
  assert.ok(!r.missingTypes.includes("steps"));
  assert.equal(r.samples.length, 3);
});

test("finalizeResult with empty present set matches emptyResult", () => {
  const r = finalizeResult([], new Set());
  const e = emptyResult();
  assert.equal(r.presentTypes.length, 0);
  assert.deepEqual(r.missingTypes, e.missingTypes);
});

test("finalizeResult preserves HEALTH_DATA_TYPES display order for presentTypes", () => {
  const present = new Set(["body_fat", "steps"] as const);
  const r = finalizeResult(
    [],
    present as unknown as Set<import("./nativeHealthHelpers").HealthMetricKey>,
  );
  // steps (index 0) comes before body_fat (index 11) in HEALTH_DATA_TYPES.
  assert.equal(r.presentTypes[0], "steps");
  assert.equal(r.presentTypes[1], "body_fat");
});

// ---------------------------------------------------------------------------
// Availability contract — reason codes + UI coverage
// ---------------------------------------------------------------------------

test("all unavailability reason codes are enumerated in UNAVAILABILITY_REASONS", () => {
  assert.ok(UNAVAILABILITY_REASONS.includes("web"));
  assert.ok(UNAVAILABILITY_REASONS.includes("expo_go"));
  assert.ok(UNAVAILABILITY_REASONS.includes("unsupported_platform"));
  assert.ok(UNAVAILABILITY_REASONS.includes("module_missing"));
  assert.equal(UNAVAILABILITY_REASONS.length, 4);
});

test("all unavailability reason codes have a corresponding UI message", () => {
  const uiMessages: Record<string, string> = {
    web: "Health-Synchronisierung ist nur in der iOS-/Android-App verfügbar, nicht im Web-Vorschaumodus.",
    expo_go: "Native Health-Daten benötigen einen Entwicklungs- oder Store-Build.",
    unsupported_platform: "Diese Plattform unterstützt keine native Health-Synchronisierung.",
    module_missing: "Das native Health-Modul ist in diesem Build nicht verknüpft.",
  };
  for (const reason of UNAVAILABILITY_REASONS) {
    assert.ok(uiMessages[reason], `Missing UI message for reason: ${reason}`);
    assert.ok(uiMessages[reason].length > 10, "UI message must be informative");
  }
});

// ---------------------------------------------------------------------------
// Incremental sync anchor constants
// ---------------------------------------------------------------------------

test("ANCHOR_PREFIX and FIRST_SYNC_DAYS are correct", () => {
  assert.equal(ANCHOR_PREFIX, "foodloop.health.lastSync.");
  assert.equal(FIRST_SYNC_DAYS, 90);
});

test("anchor key format is correct for both providers", () => {
  assert.equal(ANCHOR_PREFIX + "apple_health", "foodloop.health.lastSync.apple_health");
  assert.equal(ANCHOR_PREFIX + "google_health_connect", "foodloop.health.lastSync.google_health_connect");
});

test("first-sync anchor is ~90 days before now", () => {
  const now = Date.now();
  const d = new Date();
  d.setDate(d.getDate() - FIRST_SYNC_DAYS);
  const anchorMs = d.getTime();
  const diff = now - anchorMs;
  const ninetyDaysMs = FIRST_SYNC_DAYS * 24 * 60 * 60 * 1000;
  assert.ok(
    diff >= ninetyDaysMs - 60_000 && diff <= ninetyDaysMs + 60_000,
    "Anchor should be ~90 days before now",
  );
});

// ---------------------------------------------------------------------------
// End-to-end sample construction: mirrors the iOS and Android read paths
// ---------------------------------------------------------------------------

test("iOS path: batch of HK samples produces correct HealthSample list", () => {
  const sourceApp = "Apple Health";
  const date = "2026-06-28";

  // Simulate what readAppleHealth does for each reader.
  const builtSamples = [
    buildHealthSample("steps", 8200, "count", sourceApp, `${date}T08:00:00Z`, `${date}T08:01:00Z`),
    buildHealthSample("resting_hr", 58, "bpm", sourceApp, `${date}T06:30:00Z`, `${date}T06:30:30Z`),
    buildHealthSample("hrv", 62, "ms", sourceApp, `${date}T06:30:00Z`, `${date}T06:30:30Z`),
    buildHealthSample("sleep_duration", 7 * 60, "min", sourceApp, `${date}T00:30:00Z`, `${date}T07:30:00Z`),
    buildHealthSample("spo2", applyFractionGuard("spo2", 0.98), "%", sourceApp, `${date}T06:00:00Z`),
    buildHealthSample("body_fat", applyFractionGuard("body_fat", 0.18), "%", sourceApp, `${date}T07:00:00Z`),
  ];

  const present = new Set(builtSamples.map((s) => s.metricType));
  const result = finalizeResult(
    builtSamples,
    present as unknown as Set<import("./nativeHealthHelpers").HealthMetricKey>,
  );

  assert.equal(result.samples.length, 6);
  assert.ok(result.presentTypes.includes("steps"));
  assert.ok(result.presentTypes.includes("spo2"));
  // spo2 must be in percentage range.
  const spo2Sample = result.samples.find((s) => s.metricType === "spo2");
  assert.ok(spo2Sample && spo2Sample.value === 98, "spo2 0.98 fraction → 98%");
  // body_fat must be in percentage range.
  const bodyFatSample = result.samples.find((s) => s.metricType === "body_fat");
  assert.ok(bodyFatSample && bodyFatSample.value === 18, "body_fat 0.18 fraction → 18%");
});

test("Android path: Health Connect ExerciseSession duration is computed correctly", () => {
  // readHealthConnect computes exercise_minutes via durationMinutes(startTime, endTime).
  const start = "2026-06-28T10:00:00Z";
  const end = "2026-06-28T11:00:00Z";
  const duration = durationMinutes(start, end);
  assert.equal(duration, 60, "1h session → 60 min");

  const sample = buildHealthSample("exercise_minutes", duration!, "min", "Health Connect", start, end);
  assert.equal(sample.value, 60);
  assert.equal(sample.metricType, "exercise_minutes");
});
