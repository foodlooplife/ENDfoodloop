/**
 * Oura Ring OAuth 2.0 client + API data fetcher.
 *
 * When OURA_CLIENT_ID / OURA_CLIENT_SECRET are not set, the module
 * exports `isConfigured() === false` and callers fall back to demo mode.
 */

import type { RawSample } from "../normalize";
import { decryptToken } from "./tokenEncryption";
import { WearableAuthError } from "./errors";

const BASE_AUTH = "https://cloud.ouraring.com/oauth/authorize";
const BASE_TOKEN = "https://api.ouraring.com/oauth/token";
const BASE_API = "https://api.ouraring.com/v2";

const SCOPES = "email daily heartrate workout tag personal";

export function isOuraConfigured(): boolean {
  return !!(process.env.OURA_CLIENT_ID && process.env.OURA_CLIENT_SECRET);
}

export function buildOuraAuthUrl(redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.OURA_CLIENT_ID ?? "",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES,
    state,
  });
  return `${BASE_AUTH}?${params.toString()}`;
}

export interface OuraTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

export async function exchangeOuraCode(
  code: string,
  redirectUri: string,
): Promise<OuraTokens> {
  const resp = await fetch(BASE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: process.env.OURA_CLIENT_ID ?? "",
      client_secret: process.env.OURA_CLIENT_SECRET ?? "",
    }).toString(),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`Oura token exchange failed: ${resp.status} ${text}`);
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

export async function refreshOuraToken(refreshToken: string): Promise<OuraTokens> {
  const resp = await fetch(BASE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: process.env.OURA_CLIENT_ID ?? "",
      client_secret: process.env.OURA_CLIENT_SECRET ?? "",
    }).toString(),
  });
  if (!resp.ok) {
    throw new Error(`Oura token refresh failed: ${resp.status}`);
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

/**
 * Refresh an Oura connection's access token using its stored (encrypted)
 * refresh token. Decrypts the refresh token, calls the provider, and returns
 * the fresh token set. The caller is responsible for persisting the result.
 *
 * Throws if no refresh token is stored or the provider rejects the refresh
 * (revoked token) — callers treat the latter as an expired connection.
 */
export async function refreshToken(conn: {
  refreshTokenEncrypted: string | null;
}): Promise<OuraTokens> {
  if (!conn.refreshTokenEncrypted) {
    throw new Error("Oura connection has no stored refresh token");
  }
  const refresh = decryptToken(conn.refreshTokenEncrypted);
  return refreshOuraToken(refresh);
}

/**
 * Fetch recent Oura data (last 30 days) using the given access token.
 * Maps Oura v2 API responses onto canonical RawSample format.
 *
 * Throws {@link WearableAuthError} on a 401 so the sync handler can refresh
 * the token and retry once.
 */
export async function fetchOuraSamples(
  accessToken: string,
  since: string,
): Promise<RawSample[]> {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const startDate = since.slice(0, 10);
  const endDate = new Date().toISOString().slice(0, 10);
  const samples: RawSample[] = [];

  async function getJson(path: string): Promise<unknown> {
    const url = `${BASE_API}${path}?start_date=${startDate}&end_date=${endDate}`;
    const r = await fetch(url, { headers });
    if (r.status === 401) throw new WearableAuthError("oura");
    if (!r.ok) return null;
    return r.json();
  }

  type OuraDoc = { data?: unknown[] } | null;

  // Daily sleep
  const sleep = (await getJson("/usercollection/daily_sleep")) as OuraDoc;
  for (const d of sleep?.data ?? []) {
    const doc = d as Record<string, unknown>;
    if (typeof doc.day !== "string") continue;
    const date = doc.day as string;
    const startTime = `${date}T22:00:00.000Z`;
    const endTime = `${date}T06:00:00.000Z`;
    if (typeof doc.total_sleep_duration === "number")
      samples.push({ metricType: "sleep_duration", value: doc.total_sleep_duration / 60, unit: "min", startTime, endTime, sourceApp: "Oura Ring" });
    if (typeof doc.deep_sleep_duration === "number")
      samples.push({ metricType: "deep_sleep", value: doc.deep_sleep_duration / 60, unit: "min", startTime, endTime, sourceApp: "Oura Ring" });
    if (typeof doc.rem_sleep_duration === "number")
      samples.push({ metricType: "rem_sleep", value: doc.rem_sleep_duration / 60, unit: "min", startTime, endTime, sourceApp: "Oura Ring" });
    if (typeof doc.average_hrv === "number")
      samples.push({ metricType: "hrv", value: doc.average_hrv, unit: "ms", startTime, endTime, sourceApp: "Oura Ring" });
    if (typeof doc.lowest_heart_rate === "number")
      samples.push({ metricType: "resting_hr", value: doc.lowest_heart_rate, unit: "bpm", startTime, endTime, sourceApp: "Oura Ring" });
    if (typeof doc.average_breath === "number")
      samples.push({ metricType: "respiratory_rate", value: doc.average_breath, unit: "rpm", startTime, endTime, sourceApp: "Oura Ring" });
    if (typeof doc.average_saturation === "number")
      samples.push({ metricType: "spo2", value: doc.average_saturation, unit: "%", startTime, endTime, sourceApp: "Oura Ring" });
  }

  // Daily readiness (recovery score)
  const readiness = (await getJson("/usercollection/daily_readiness")) as OuraDoc;
  for (const d of readiness?.data ?? []) {
    const doc = d as Record<string, unknown>;
    if (typeof doc.day !== "string") continue;
    const date = doc.day as string;
    const ts = `${date}T06:00:00.000Z`;
    if (typeof doc.score === "number")
      samples.push({ metricType: "recovery_index", value: doc.score, unit: "%", startTime: ts, endTime: ts, sourceApp: "Oura Ring" });
  }

  // Daily activity
  const activity = (await getJson("/usercollection/daily_activity")) as OuraDoc;
  for (const d of activity?.data ?? []) {
    const doc = d as Record<string, unknown>;
    if (typeof doc.day !== "string") continue;
    const date = doc.day as string;
    const startTime = `${date}T08:00:00.000Z`;
    const endTime = `${date}T20:00:00.000Z`;
    if (typeof doc.steps === "number")
      samples.push({ metricType: "steps", value: doc.steps, unit: "count", startTime, endTime, sourceApp: "Oura Ring" });
    if (typeof doc.active_calories === "number")
      samples.push({ metricType: "active_energy", value: doc.active_calories, unit: "kcal", startTime, endTime, sourceApp: "Oura Ring" });
    if (typeof doc.high_activity_time === "number")
      samples.push({ metricType: "exercise_minutes", value: doc.high_activity_time / 60, unit: "min", startTime, endTime, sourceApp: "Oura Ring" });
  }

  // Sessions (workouts)
  const sessions = (await getJson("/usercollection/session")) as OuraDoc;
  for (const d of sessions?.data ?? []) {
    const doc = d as Record<string, unknown>;
    if (typeof doc.start_datetime !== "string") continue;
    const startTime = doc.start_datetime as string;
    const endTime = (doc.end_datetime as string | undefined) ?? startTime;
    samples.push({ metricType: "workouts_count", value: 1, unit: "count", startTime, endTime, sourceApp: "Oura Ring" });
    if (typeof doc.calories === "number")
      samples.push({ metricType: "active_energy", value: doc.calories, unit: "kcal", startTime, endTime, sourceApp: "Oura Ring" });
  }

  return samples;
}

/** Canonical metric types provided by Oura (for display in the app). */
export const OURA_GRANTED_PERMISSIONS = [
  "sleep_duration",
  "deep_sleep",
  "rem_sleep",
  "hrv",
  "resting_hr",
  "spo2",
  "respiratory_rate",
  "recovery_index",
  "steps",
  "active_energy",
  "exercise_minutes",
  "workouts_count",
];
