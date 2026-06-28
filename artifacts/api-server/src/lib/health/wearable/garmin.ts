/**
 * Garmin OAuth 2.0 (PKCE) client + Health API data fetcher.
 *
 * When GARMIN_CLIENT_ID / GARMIN_CLIENT_SECRET are not set, the module
 * exports `isGarminConfigured() === false` and callers fall back to demo mode.
 *
 * NOTE on the auth flow: the Garmin Connect Developer Program migrated the
 * Health API to OAuth 2.0 with PKCE (the legacy OAuth 1.0a flow is deprecated),
 * so this implements OAuth 2.0 + PKCE (S256). The caller persists the PKCE
 * `code_verifier` inside the HMAC-signed OAuth state so the stateless callback
 * can complete the exchange.
 */

import crypto from "node:crypto";
import type { RawSample } from "../normalize";

const BASE_AUTH = "https://connect.garmin.com/oauth2Confirm";
const BASE_TOKEN = "https://diauth.garmin.com/di-oauth2-service/oauth/token";
const BASE_API = "https://apis.garmin.com";

export function isGarminConfigured(): boolean {
  return !!(process.env.GARMIN_CLIENT_ID && process.env.GARMIN_CLIENT_SECRET);
}

export interface GarminPkce {
  verifier: string;
  challenge: string;
}

/** Generate a PKCE verifier + S256 challenge pair. */
export function generateGarminPkce(): GarminPkce {
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function buildGarminAuthUrl(
  redirectUri: string,
  state: string,
  codeChallenge: string,
): string {
  const params = new URLSearchParams({
    client_id: process.env.GARMIN_CLIENT_ID ?? "",
    redirect_uri: redirectUri,
    response_type: "code",
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    state,
  });
  return `${BASE_AUTH}?${params.toString()}`;
}

export interface GarminTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

export async function exchangeGarminCode(
  code: string,
  redirectUri: string,
  codeVerifier: string,
): Promise<GarminTokens> {
  const resp = await fetch(BASE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: process.env.GARMIN_CLIENT_ID ?? "",
      client_secret: process.env.GARMIN_CLIENT_SECRET ?? "",
      code,
      code_verifier: codeVerifier,
      redirect_uri: redirectUri,
    }).toString(),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`Garmin token exchange failed: ${resp.status} ${text}`);
  }
  const json = (await resp.json()) as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
  };
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: new Date(Date.now() + json.expires_in * 1000),
  };
}

export async function refreshGarminToken(
  refreshToken: string,
): Promise<GarminTokens> {
  const resp = await fetch(BASE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: process.env.GARMIN_CLIENT_ID ?? "",
      client_secret: process.env.GARMIN_CLIENT_SECRET ?? "",
      refresh_token: refreshToken,
    }).toString(),
  });
  if (!resp.ok) {
    throw new Error(`Garmin token refresh failed: ${resp.status}`);
  }
  const json = (await resp.json()) as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
  };
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: new Date(Date.now() + json.expires_in * 1000),
  };
}

// The Garmin Health API summary endpoints accept an upload-time window of at
// most 24 hours per request, so we walk the range one day at a time. We bound
// the snapshot to a recent window to keep the request count sane.
const MAX_SNAPSHOT_DAYS = 7;

/**
 * Fetch a recent daily health snapshot from the Garmin Health API and map it
 * onto canonical samples. Every request is tolerant: a non-OK response is
 * skipped rather than failing the whole import.
 */
export async function fetchGarminSamples(
  accessToken: string,
  since: string,
): Promise<RawSample[]> {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const samples: RawSample[] = [];

  const now = Date.now();
  const sinceMs = new Date(since).getTime();
  const spanDays = Math.ceil((now - sinceMs) / 86_400_000);
  const days = Math.max(1, Math.min(MAX_SNAPSHOT_DAYS, Number.isFinite(spanDays) ? spanDays : MAX_SNAPSHOT_DAYS));

  async function getArray(path: string, startSec: number, endSec: number): Promise<Record<string, unknown>[]> {
    try {
      const url = `${BASE_API}${path}?uploadStartTimeInSeconds=${startSec}&uploadEndTimeInSeconds=${endSec}`;
      const r = await fetch(url, { headers });
      if (!r.ok) return [];
      const json = await r.json();
      return Array.isArray(json) ? (json as Record<string, unknown>[]) : [];
    } catch {
      return [];
    }
  }

  for (let i = 0; i < days; i++) {
    const endSec = Math.floor((now - i * 86_400_000) / 1000);
    const startSec = endSec - 86_400;

    // Daily summaries: steps, active energy, resting HR, stress.
    for (const d of await getArray("/wellness-api/rest/dailies", startSec, endSec)) {
      const date = (d.calendarDate as string | undefined) ?? null;
      if (!date) continue;
      const start = `${date}T08:00:00.000Z`;
      const end = `${date}T20:00:00.000Z`;
      if (typeof d.steps === "number")
        samples.push({ metricType: "steps", value: d.steps, unit: "count", startTime: start, endTime: end, sourceApp: "Garmin Connect" });
      if (typeof d.activeKilocalories === "number")
        samples.push({ metricType: "active_energy", value: d.activeKilocalories, unit: "kcal", startTime: start, endTime: end, sourceApp: "Garmin Connect" });
      if (typeof d.restingHeartRate === "number")
        samples.push({ metricType: "resting_hr", value: d.restingHeartRate, unit: "bpm", startTime: `${date}T07:00:00.000Z`, endTime: `${date}T07:00:00.000Z`, sourceApp: "Garmin Connect" });
      if (typeof d.averageStressLevel === "number" && d.averageStressLevel >= 0)
        samples.push({ metricType: "stress_index", value: d.averageStressLevel, unit: "%", startTime: start, endTime: end, sourceApp: "Garmin Connect" });
    }

    // Sleep summaries: duration + deep/rem stages.
    for (const s of await getArray("/wellness-api/rest/sleeps", startSec, endSec)) {
      const date = (s.calendarDate as string | undefined) ?? null;
      if (!date) continue;
      const start = `${date}T23:00:00.000Z`;
      const end = `${date}T07:00:00.000Z`;
      if (typeof s.durationInSeconds === "number")
        samples.push({ metricType: "sleep_duration", value: s.durationInSeconds / 60, unit: "min", startTime: start, endTime: end, sourceApp: "Garmin Connect" });
      if (typeof s.deepSleepDurationInSeconds === "number")
        samples.push({ metricType: "deep_sleep", value: s.deepSleepDurationInSeconds / 60, unit: "min", startTime: start, endTime: end, sourceApp: "Garmin Connect" });
      const rem = (s.remSleepInSeconds ?? s.remSleepDurationInSeconds) as number | undefined;
      if (typeof rem === "number")
        samples.push({ metricType: "rem_sleep", value: rem / 60, unit: "min", startTime: start, endTime: end, sourceApp: "Garmin Connect" });
    }

    // HRV summaries.
    for (const h of await getArray("/wellness-api/rest/hrv", startSec, endSec)) {
      const date = (h.calendarDate as string | undefined) ?? null;
      if (!date) continue;
      const avg = (h.lastNightAvg ?? h.weeklyAvg) as number | undefined;
      if (typeof avg === "number") {
        const ts = `${date}T07:00:00.000Z`;
        samples.push({ metricType: "hrv", value: avg, unit: "ms", startTime: ts, endTime: ts, sourceApp: "Garmin Connect" });
      }
    }

    // User metrics: VO2max.
    for (const m of await getArray("/wellness-api/rest/userMetrics", startSec, endSec)) {
      const date = (m.calendarDate as string | undefined) ?? null;
      if (!date) continue;
      if (typeof m.vo2Max === "number") {
        const ts = `${date}T07:00:00.000Z`;
        samples.push({ metricType: "vo2max", value: m.vo2Max, unit: "ml/kg/min", startTime: ts, endTime: ts, sourceApp: "Garmin Connect" });
      }
    }
  }

  return samples;
}

/** Canonical metric types provided by Garmin (for display). */
export const GARMIN_GRANTED_PERMISSIONS = [
  "steps",
  "active_energy",
  "resting_hr",
  "stress_index",
  "sleep_duration",
  "deep_sleep",
  "rem_sleep",
  "hrv",
  "vo2max",
];
