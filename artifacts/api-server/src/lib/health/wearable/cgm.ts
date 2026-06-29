/**
 * CGM (Continuous Glucose Monitor) provider scaffold.
 *
 * Supports Dexcom (G6/G7/ONE+) and Abbott FreeStyle LibreLink (via LibreLinkUp
 * partner API). When the provider credentials are not configured the module
 * reports `isConfigured() === false` and the wearable-OAuth route falls back to
 * demo mode — the same clean no-op pattern used by Oura and WHOOP.
 *
 * Unit normalisation is handled by the shared normalize pipeline:
 *   - Dexcom API v3 reports mg/dL natively → no conversion needed.
 *   - Abbott LibreLinkUp reports mmol/L → `toCanonicalValue()` converts automatically.
 *
 * Neither CGM provider uses a standard token exchange endpoint identical to
 * Oura/WHOOP. Their authentication steps are sketched here so they can be
 * completed once the API credentials are available.
 */

import type { RawSample } from "../normalize";
import { WearableAuthError } from "./errors";

// ---------------------------------------------------------------------------
// Dexcom (G6 / G7 / ONE+) — OAuth 2.0 PKCE
// ---------------------------------------------------------------------------

const DEXCOM_BASE_AUTH = "https://api.dexcom.com/v2/oauth2/login";
const DEXCOM_BASE_TOKEN = "https://api.dexcom.com/v2/oauth2/token";
const DEXCOM_BASE_API = "https://api.dexcom.com/v3";
const DEXCOM_SANDBOX_BASE_API = "https://sandbox-api.dexcom.com/v3";
const DEXCOM_SCOPES = "offline_access";

export const DEXCOM_GRANTED_PERMISSIONS = ["egv", "calibrations", "events", "statistics"];

export function isDexcomConfigured(): boolean {
  return !!(process.env.DEXCOM_CLIENT_ID && process.env.DEXCOM_CLIENT_SECRET);
}

export function buildDexcomAuthUrl(redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.DEXCOM_CLIENT_ID ?? "",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: DEXCOM_SCOPES,
    state,
  });
  return `${DEXCOM_BASE_AUTH}?${params.toString()}`;
}

export interface DexcomTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

export async function exchangeDexcomCode(
  code: string,
  redirectUri: string,
): Promise<DexcomTokens> {
  const resp = await fetch(DEXCOM_BASE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: process.env.DEXCOM_CLIENT_ID ?? "",
      client_secret: process.env.DEXCOM_CLIENT_SECRET ?? "",
    }).toString(),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`Dexcom token exchange failed: ${resp.status} ${text}`);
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

export async function refreshDexcomToken(refreshToken: string): Promise<DexcomTokens> {
  const resp = await fetch(DEXCOM_BASE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: process.env.DEXCOM_CLIENT_ID ?? "",
      client_secret: process.env.DEXCOM_CLIENT_SECRET ?? "",
    }).toString(),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new WearableAuthError(`Dexcom refresh failed: ${resp.status} ${text}`);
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
 * Fetch Dexcom EGV (estimated glucose value) samples for the given `since` date.
 * Returns `RawSample[]` with metricType = "blood_glucose", unit = "mg/dL".
 * Sandbox mode is activated when `DEXCOM_SANDBOX=true` is set.
 */
export async function fetchDexcomSamples(
  accessToken: string,
  since: string,
): Promise<RawSample[]> {
  const baseApi = process.env.DEXCOM_SANDBOX === "true" ? DEXCOM_SANDBOX_BASE_API : DEXCOM_BASE_API;
  const endDate = new Date().toISOString();
  const startDate = new Date(since).toISOString();

  const url = `${baseApi}/users/self/egvs?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (resp.status === 401) throw new WearableAuthError("Dexcom 401 — token expired");
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`Dexcom EGV fetch failed: ${resp.status} ${text}`);
  }

  const json = (await resp.json()) as {
    egvs?: Array<{
      systemTime: string;
      displayTime: string;
      value: number;
      unit: string;
      status: string | null;
      trend: string;
      trendRate: number | null;
    }>;
  };

  const samples: RawSample[] = [];
  for (const egv of json.egvs ?? []) {
    if (typeof egv.value !== "number") continue;
    samples.push({
      metricType: "blood_glucose",
      value: egv.value,
      unit: egv.unit ?? "mg/dL",
      startTime: egv.systemTime,
      endTime: egv.systemTime,
      sourceApp: "Dexcom",
    });
  }
  return samples;
}

// ---------------------------------------------------------------------------
// Abbott FreeStyle LibreLink (LibreLinkUp partner API)
// ---------------------------------------------------------------------------
// Abbott does not expose a public OAuth 2.0 API for third-party developers.
// LibreLinkUp is their partner API — it requires a separate credential set
// and a patient-link workflow. The scaffold is provided here so the full
// pipeline can be completed once Abbott credentials are approved.

const ABBOTT_BASE_API = "https://api.libreview.io";
const ABBOTT_REGION_US = "https://api-us.libreview.io";

export function isAbbottConfigured(): boolean {
  return !!(process.env.ABBOTT_CLIENT_ID && process.env.ABBOTT_CLIENT_SECRET);
}

export async function authenticateAbbott(
  email: string,
  password: string,
): Promise<{ token: string; accountId: string }> {
  const baseUrl = process.env.ABBOTT_REGION === "us" ? ABBOTT_REGION_US : ABBOTT_BASE_API;
  const resp = await fetch(`${baseUrl}/llu/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "product": "llu.ios",
      "version": "4.7.0",
    },
    body: JSON.stringify({ email, password }),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`Abbott auth failed: ${resp.status} ${text}`);
  }
  const json = (await resp.json()) as {
    data?: { authTicket?: { token?: string }; user?: { id?: string } };
    status?: number;
  };
  const token = json.data?.authTicket?.token;
  const accountId = json.data?.user?.id;
  if (!token || !accountId) {
    throw new Error("Abbott auth response missing token or accountId");
  }
  return { token, accountId };
}

/**
 * Fetch Abbott LibreLink glucose readings (CGM samples).
 * The LibreLinkUp API returns mmol/L — the normalize pipeline converts to mg/dl.
 */
export async function fetchAbbottSamples(
  token: string,
  _since: string,
): Promise<RawSample[]> {
  const baseUrl = process.env.ABBOTT_REGION === "us" ? ABBOTT_REGION_US : ABBOTT_BASE_API;
  const resp = await fetch(`${baseUrl}/llu/connections`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "product": "llu.ios",
      "version": "4.7.0",
    },
  });
  if (resp.status === 401) throw new WearableAuthError("Abbott 401 — token expired");
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`Abbott connections fetch failed: ${resp.status} ${text}`);
  }

  const json = (await resp.json()) as {
    data?: Array<{
      patientId: string;
      glucoseMeasurement?: {
        FactoryTimestamp: string;
        Value: number;
        GlucoseUnits: number;
      };
    }>;
  };

  const samples: RawSample[] = [];
  for (const conn of json.data ?? []) {
    const g = conn.glucoseMeasurement;
    if (!g || typeof g.Value !== "number") continue;
    samples.push({
      metricType: "blood_glucose",
      value: g.Value,
      // GlucoseUnits: 0 = mmol/L, 1 = mg/dL
      unit: g.GlucoseUnits === 0 ? "mmol/L" : "mg/dL",
      startTime: g.FactoryTimestamp,
      endTime: g.FactoryTimestamp,
      sourceApp: "Abbott LibreLink",
    });
  }
  return samples;
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

export const CGM_PROVIDERS = {
  dexcom: { id: "dexcom", displayName: "Dexcom" },
  abbott: { id: "abbott", displayName: "Abbott LibreLink" },
} as const;

export type CgmProviderId = keyof typeof CGM_PROVIDERS;

export function isCgmProvider(provider: string): provider is CgmProviderId {
  return provider in CGM_PROVIDERS;
}

/** Generate demo CGM samples (30 days, mulberry32-seeded for determinism). */
function mulberry32(seed: number): () => number {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export function generateCgmDemoSamples(userId: string, days = 30): RawSample[] {
  const rng = mulberry32(hashStr(`cgm:${userId}`));
  const samples: RawSample[] = [];
  const now = Date.now();

  for (let d = days; d >= 0; d--) {
    const dayTs = now - d * 86_400_000;
    // ~6 readings per day (every 4 hours) — realistic CGM cadence for demo
    for (let h = 0; h < 24; h += 4) {
      const ts = new Date(dayTs + h * 3_600_000).toISOString();
      // Fasting glucose baseline 85–95 mg/dl, meal spikes +20–50, trend improvement
      const base = 85 + rng() * 10 + (h >= 8 && h <= 14 ? rng() * 40 : 0);
      const trend = ((days - d) / days) * -8; // slight improvement over time
      const value = Math.round(Math.max(70, Math.min(200, base + trend)));
      samples.push({
        metricType: "blood_glucose",
        value,
        unit: "mg/dL",
        startTime: ts,
        endTime: ts,
        sourceApp: "Dexcom",
      });
    }
  }
  return samples;
}
