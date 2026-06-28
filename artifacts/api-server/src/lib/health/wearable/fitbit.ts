/**
 * Fitbit OAuth 2.0 client + Web API data fetcher.
 *
 * When FITBIT_CLIENT_ID / FITBIT_CLIENT_SECRET are not set, the module
 * exports `isFitbitConfigured() === false` and callers fall back to demo mode.
 *
 * Fitbit is a confidential client: the token endpoint is authenticated with
 * HTTP Basic (client_id:client_secret), so no PKCE is required.
 */

import type { RawSample } from "../normalize";

const BASE_AUTH = "https://www.fitbit.com/oauth2/authorize";
const BASE_TOKEN = "https://api.fitbit.com/oauth2/token";
const BASE_API = "https://api.fitbit.com";

const SCOPES = "sleep heartrate activity oxygen_saturation respiratory_rate profile";

export function isFitbitConfigured(): boolean {
  return !!(process.env.FITBIT_CLIENT_ID && process.env.FITBIT_CLIENT_SECRET);
}

function basicAuthHeader(): string {
  return (
    "Basic " +
    Buffer.from(
      `${process.env.FITBIT_CLIENT_ID}:${process.env.FITBIT_CLIENT_SECRET}`,
    ).toString("base64")
  );
}

export function buildFitbitAuthUrl(redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.FITBIT_CLIENT_ID ?? "",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES,
    state,
  });
  return `${BASE_AUTH}?${params.toString()}`;
}

export interface FitbitTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

export async function exchangeFitbitCode(
  code: string,
  redirectUri: string,
): Promise<FitbitTokens> {
  const resp = await fetch(BASE_TOKEN, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: basicAuthHeader(),
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
    }).toString(),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`Fitbit token exchange failed: ${resp.status} ${text}`);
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

export async function refreshFitbitToken(
  refreshToken: string,
): Promise<FitbitTokens> {
  const resp = await fetch(BASE_TOKEN, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: basicAuthHeader(),
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }).toString(),
  });
  if (!resp.ok) {
    throw new Error(`Fitbit token refresh failed: ${resp.status}`);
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

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Fetch recent Fitbit data since `since` (ISO date) and map to canonical samples.
 *
 * Uses date-range time-series endpoints (one request per metric) so a 30-day
 * window is just a handful of calls. Every request is tolerant: a non-OK
 * response is skipped rather than failing the whole import (Fitbit returns 4xx
 * for scopes the user didn't grant).
 */
export async function fetchFitbitSamples(
  accessToken: string,
  since: string,
): Promise<RawSample[]> {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Accept-Language": "en_US",
  };
  const startDate = since.slice(0, 10);
  const endDate = ymd(new Date());
  const samples: RawSample[] = [];

  async function getJson(path: string): Promise<Record<string, unknown> | null> {
    try {
      const r = await fetch(`${BASE_API}${path}`, { headers });
      if (!r.ok) return null;
      return (await r.json()) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  const dayWindow = (date: string) => ({
    startTime: `${date}T08:00:00.000Z`,
    endTime: `${date}T22:00:00.000Z`,
  });

  // --- Sleep (sleep stages) ---
  const sleep = await getJson(`/1.2/user/-/sleep/date/${startDate}/${endDate}.json`);
  for (const s of (sleep?.sleep as unknown[] | undefined) ?? []) {
    const sl = s as Record<string, unknown>;
    const date = (sl.dateOfSleep as string | undefined) ?? null;
    if (!date) continue;
    const start = (sl.startTime as string | undefined) ?? `${date}T23:00:00.000`;
    const end = (sl.endTime as string | undefined) ?? `${date}T07:00:00.000`;
    if (typeof sl.duration === "number")
      samples.push({ metricType: "sleep_duration", value: sl.duration / 60000, unit: "min", startTime: start, endTime: end, sourceApp: "Fitbit" });
    const levels = sl.levels as Record<string, unknown> | undefined;
    const summary = levels?.summary as Record<string, unknown> | undefined;
    const deep = (summary?.deep as Record<string, unknown> | undefined)?.minutes;
    const rem = (summary?.rem as Record<string, unknown> | undefined)?.minutes;
    if (typeof deep === "number")
      samples.push({ metricType: "deep_sleep", value: deep, unit: "min", startTime: start, endTime: end, sourceApp: "Fitbit" });
    if (typeof rem === "number")
      samples.push({ metricType: "rem_sleep", value: rem, unit: "min", startTime: start, endTime: end, sourceApp: "Fitbit" });
  }

  // --- Resting heart rate ---
  const heart = await getJson(`/1/user/-/activities/heart/date/${startDate}/${endDate}.json`);
  for (const d of (heart?.["activities-heart"] as unknown[] | undefined) ?? []) {
    const doc = d as Record<string, unknown>;
    const date = doc.dateTime as string | undefined;
    if (!date) continue;
    const value = doc.value as Record<string, unknown> | undefined;
    const rhr = value?.restingHeartRate;
    if (typeof rhr === "number") {
      const ts = `${date}T07:00:00.000Z`;
      samples.push({ metricType: "resting_hr", value: rhr, unit: "bpm", startTime: ts, endTime: ts, sourceApp: "Fitbit" });
    }
  }

  // --- Steps ---
  const steps = await getJson(`/1/user/-/activities/steps/date/${startDate}/${endDate}.json`);
  for (const d of (steps?.["activities-steps"] as unknown[] | undefined) ?? []) {
    const doc = d as Record<string, unknown>;
    const date = doc.dateTime as string | undefined;
    const value = Number(doc.value);
    if (!date || !Number.isFinite(value) || value <= 0) continue;
    const { startTime, endTime } = dayWindow(date);
    samples.push({ metricType: "steps", value, unit: "count", startTime, endTime, sourceApp: "Fitbit" });
  }

  // --- Active energy (activityCalories) ---
  const cals = await getJson(`/1/user/-/activities/activityCalories/date/${startDate}/${endDate}.json`);
  for (const d of (cals?.["activities-activityCalories"] as unknown[] | undefined) ?? []) {
    const doc = d as Record<string, unknown>;
    const date = doc.dateTime as string | undefined;
    const value = Number(doc.value);
    if (!date || !Number.isFinite(value) || value <= 0) continue;
    const { startTime, endTime } = dayWindow(date);
    samples.push({ metricType: "active_energy", value, unit: "kcal", startTime, endTime, sourceApp: "Fitbit" });
  }

  // --- Exercise minutes (very + fairly active) ---
  const veryActive = await getJson(`/1/user/-/activities/minutesVeryActive/date/${startDate}/${endDate}.json`);
  const fairlyActive = await getJson(`/1/user/-/activities/minutesFairlyActive/date/${startDate}/${endDate}.json`);
  const activeByDate = new Map<string, number>();
  for (const series of [veryActive?.["activities-minutesVeryActive"], fairlyActive?.["activities-minutesFairlyActive"]]) {
    for (const d of (series as unknown[] | undefined) ?? []) {
      const doc = d as Record<string, unknown>;
      const date = doc.dateTime as string | undefined;
      const value = Number(doc.value);
      if (!date || !Number.isFinite(value)) continue;
      activeByDate.set(date, (activeByDate.get(date) ?? 0) + value);
    }
  }
  for (const [date, minutes] of activeByDate) {
    if (minutes <= 0) continue;
    samples.push({ metricType: "exercise_minutes", value: minutes, unit: "min", startTime: `${date}T08:00:00.000Z`, endTime: `${date}T09:00:00.000Z`, sourceApp: "Fitbit" });
  }

  // --- SpO2 ---
  const spo2 = await getJson(`/1/user/-/spo2/date/${startDate}/${endDate}.json`);
  for (const d of (Array.isArray(spo2) ? spo2 : []) as unknown[]) {
    const doc = d as Record<string, unknown>;
    const date = doc.dateTime as string | undefined;
    const value = doc.value as Record<string, unknown> | undefined;
    const avg = value?.avg;
    if (!date || typeof avg !== "number") continue;
    const ts = `${date}T07:00:00.000Z`;
    samples.push({ metricType: "spo2", value: avg, unit: "%", startTime: ts, endTime: ts, sourceApp: "Fitbit" });
  }

  // --- Respiratory rate ---
  const br = await getJson(`/1/user/-/br/date/${startDate}/${endDate}.json`);
  for (const d of (br?.br as unknown[] | undefined) ?? []) {
    const doc = d as Record<string, unknown>;
    const date = doc.dateTime as string | undefined;
    const value = doc.value as Record<string, unknown> | undefined;
    const rate = value?.breathingRate;
    if (!date || typeof rate !== "number") continue;
    const ts = `${date}T07:00:00.000Z`;
    samples.push({ metricType: "respiratory_rate", value: rate, unit: "rpm", startTime: ts, endTime: ts, sourceApp: "Fitbit" });
  }

  return samples;
}

/** Canonical metric types provided by Fitbit (for display). */
export const FITBIT_GRANTED_PERMISSIONS = [
  "sleep_duration",
  "deep_sleep",
  "rem_sleep",
  "resting_hr",
  "steps",
  "active_energy",
  "exercise_minutes",
  "spo2",
  "respiratory_rate",
];
