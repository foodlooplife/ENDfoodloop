/**
 * WHOOP OAuth 2.0 client + API data fetcher.
 *
 * When WHOOP_CLIENT_ID / WHOOP_CLIENT_SECRET are not set, the module
 * exports `isWhoopConfigured() === false` and callers fall back to demo mode.
 */

import type { RawSample } from "../normalize";
import { decryptToken } from "./tokenEncryption";
import { WearableAuthError } from "./errors";

const BASE_AUTH = "https://api.prod.whoop.com/oauth/oauth2/auth";
const BASE_TOKEN = "https://api.prod.whoop.com/oauth/oauth2/token";
const BASE_API = "https://api.prod.whoop.com/developer/v1";

const SCOPES = "offline read:profile read:recovery read:sleep read:workout read:body_measurement";

export function isWhoopConfigured(): boolean {
  return !!(process.env.WHOOP_CLIENT_ID && process.env.WHOOP_CLIENT_SECRET);
}

export function buildWhoopAuthUrl(redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.WHOOP_CLIENT_ID ?? "",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES,
    state,
  });
  return `${BASE_AUTH}?${params.toString()}`;
}

export interface WhoopTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

export async function exchangeWhoopCode(
  code: string,
  redirectUri: string,
): Promise<WhoopTokens> {
  const resp = await fetch(BASE_TOKEN, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization:
        "Basic " +
        Buffer.from(
          `${process.env.WHOOP_CLIENT_ID}:${process.env.WHOOP_CLIENT_SECRET}`,
        ).toString("base64"),
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
    }).toString(),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`WHOOP token exchange failed: ${resp.status} ${text}`);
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

export async function refreshWhoopToken(
  refreshToken: string,
): Promise<WhoopTokens> {
  const resp = await fetch(BASE_TOKEN, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization:
        "Basic " +
        Buffer.from(
          `${process.env.WHOOP_CLIENT_ID}:${process.env.WHOOP_CLIENT_SECRET}`,
        ).toString("base64"),
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }).toString(),
  });
  if (!resp.ok) {
    throw new Error(`WHOOP token refresh failed: ${resp.status}`);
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
 * Refresh a WHOOP connection's access token using its stored (encrypted)
 * refresh token. Decrypts the refresh token, calls the provider, and returns
 * the fresh token set. The caller is responsible for persisting the result.
 *
 * Throws if no refresh token is stored or the provider rejects the refresh
 * (revoked token) — callers treat the latter as an expired connection.
 */
export async function refreshToken(conn: {
  refreshTokenEncrypted: string | null;
}): Promise<WhoopTokens> {
  if (!conn.refreshTokenEncrypted) {
    throw new Error("WHOOP connection has no stored refresh token");
  }
  const refresh = decryptToken(conn.refreshTokenEncrypted);
  return refreshWhoopToken(refresh);
}

/**
 * Fetch recent WHOOP data since `since` (ISO date) and map to canonical samples.
 *
 * Throws {@link WearableAuthError} on a 401 so the sync handler can refresh
 * the token and retry once.
 */
export async function fetchWhoopSamples(
  accessToken: string,
  since: string,
): Promise<RawSample[]> {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };
  const startTime = new Date(since).toISOString();
  const endTime = new Date().toISOString();
  const samples: RawSample[] = [];

  async function paginateAll(path: string): Promise<unknown[]> {
    const all: unknown[] = [];
    let next: string | null = `${BASE_API}${path}?start=${startTime}&end=${endTime}&limit=25`;
    while (next) {
      const r = await fetch(next, { headers });
      if (r.status === 401) throw new WearableAuthError("whoop");
      if (!r.ok) break;
      const body = (await r.json()) as {
        records?: unknown[];
        next_token?: string | null;
      };
      all.push(...(body.records ?? []));
      next = body.next_token
        ? `${BASE_API}${path}?start=${startTime}&end=${endTime}&limit=25&nextToken=${body.next_token}`
        : null;
    }
    return all;
  }

  // Recovery cycles
  const recoveries = await paginateAll("/recovery");
  for (const rec of recoveries) {
    const r = rec as Record<string, unknown>;
    const score = r.score as Record<string, unknown> | undefined;
    if (!score) continue;
    const ts = (r.updated_at ?? r.created_at) as string | undefined;
    if (!ts) continue;
    if (typeof score.recovery_score === "number")
      samples.push({ metricType: "recovery_index", value: score.recovery_score, unit: "%", startTime: ts, endTime: ts, sourceApp: "WHOOP" });
    if (typeof score.hrv_rmssd_milli === "number")
      samples.push({ metricType: "hrv", value: score.hrv_rmssd_milli, unit: "ms", startTime: ts, endTime: ts, sourceApp: "WHOOP" });
    if (typeof score.resting_heart_rate === "number")
      samples.push({ metricType: "resting_hr", value: score.resting_heart_rate, unit: "bpm", startTime: ts, endTime: ts, sourceApp: "WHOOP" });
    if (typeof score.skin_temp_celsius === "number")
      samples.push({ metricType: "skin_temperature", value: score.skin_temp_celsius, unit: "°C", startTime: ts, endTime: ts, sourceApp: "WHOOP" });
  }

  // Sleep
  const sleeps = await paginateAll("/activity/sleep");
  for (const s of sleeps) {
    const sl = s as Record<string, unknown>;
    const score = sl.score as Record<string, unknown> | undefined;
    const start = sl.start as string | undefined;
    const end = sl.end as string | undefined;
    if (!start) continue;
    if (typeof score?.stage_summary === "object" && score.stage_summary) {
      const ss = score.stage_summary as Record<string, unknown>;
      if (typeof ss.total_in_bed_time_milli === "number")
        samples.push({ metricType: "sleep_duration", value: ss.total_in_bed_time_milli / 60000, unit: "min", startTime: start, endTime: end ?? start, sourceApp: "WHOOP" });
      if (typeof ss.total_slow_wave_sleep_time_milli === "number")
        samples.push({ metricType: "deep_sleep", value: ss.total_slow_wave_sleep_time_milli / 60000, unit: "min", startTime: start, endTime: end ?? start, sourceApp: "WHOOP" });
      if (typeof ss.total_rem_sleep_time_milli === "number")
        samples.push({ metricType: "rem_sleep", value: ss.total_rem_sleep_time_milli / 60000, unit: "min", startTime: start, endTime: end ?? start, sourceApp: "WHOOP" });
    }
    if (typeof score?.respiratory_rate === "number")
      samples.push({ metricType: "respiratory_rate", value: score.respiratory_rate, unit: "rpm", startTime: start, endTime: end ?? start, sourceApp: "WHOOP" });
  }

  // Workouts (strain)
  const workouts = await paginateAll("/activity/workout");
  for (const w of workouts) {
    const wk = w as Record<string, unknown>;
    const score = wk.score as Record<string, unknown> | undefined;
    const start = wk.start as string | undefined;
    const end = wk.end as string | undefined;
    if (!start) continue;
    const startMs = new Date(start).getTime();
    const endMs = end ? new Date(end).getTime() : startMs;
    const durationMin = Math.round((endMs - startMs) / 60000);
    samples.push({ metricType: "workouts_count", value: 1, unit: "count", startTime: start, endTime: end ?? start, sourceApp: "WHOOP" });
    if (durationMin > 0)
      samples.push({ metricType: "exercise_minutes", value: durationMin, unit: "min", startTime: start, endTime: end ?? start, sourceApp: "WHOOP" });
    if (typeof score?.kilojoule === "number")
      samples.push({ metricType: "active_energy", value: score.kilojoule / 4.184, unit: "kcal", startTime: start, endTime: end ?? start, sourceApp: "WHOOP" });
    if (typeof score?.strain === "number")
      samples.push({ metricType: "training_load", value: score.strain, unit: "au", startTime: start, endTime: end ?? start, sourceApp: "WHOOP" });
  }

  return samples;
}

/** Canonical metric types provided by WHOOP (for display). */
export const WHOOP_GRANTED_PERMISSIONS = [
  "sleep_duration",
  "deep_sleep",
  "rem_sleep",
  "hrv",
  "resting_hr",
  "respiratory_rate",
  "recovery_index",
  "training_load",
  "exercise_minutes",
  "workouts_count",
  "active_energy",
];
