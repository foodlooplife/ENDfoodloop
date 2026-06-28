/**
 * Unit tests for the Garmin (OAuth 2.0 PKCE) and Fitbit (OAuth 2.0) wearable
 * clients: configuration gating, auth-URL/PKCE construction, token exchange,
 * and provider→canonical sample mapping (with `fetch` stubbed).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import crypto from "node:crypto";

import {
  isGarminConfigured,
  generateGarminPkce,
  buildGarminAuthUrl,
  exchangeGarminCode,
  fetchGarminSamples,
  GARMIN_GRANTED_PERMISSIONS,
} from "./garmin";
import {
  isFitbitConfigured,
  buildFitbitAuthUrl,
  exchangeFitbitCode,
  fetchFitbitSamples,
  FITBIT_GRANTED_PERMISSIONS,
} from "./fitbit";

const REDIRECT = "https://example.com/api/health/oauth/callback";

beforeEach(() => {
  delete process.env.GARMIN_CLIENT_ID;
  delete process.env.GARMIN_CLIENT_SECRET;
  delete process.env.FITBIT_CLIENT_ID;
  delete process.env.FITBIT_CLIENT_SECRET;
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function okJson(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}
function notOk(status = 400): Response {
  return { ok: false, status, json: async () => ({}), text: async () => "" } as unknown as Response;
}

describe("Garmin client", () => {
  it("isGarminConfigured gates on both env vars", () => {
    expect(isGarminConfigured()).toBe(false);
    process.env.GARMIN_CLIENT_ID = "id";
    expect(isGarminConfigured()).toBe(false);
    process.env.GARMIN_CLIENT_SECRET = "secret";
    expect(isGarminConfigured()).toBe(true);
  });

  it("generateGarminPkce produces a valid S256 verifier/challenge pair", () => {
    const { verifier, challenge } = generateGarminPkce();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    const expected = crypto.createHash("sha256").update(verifier).digest("base64url");
    expect(challenge).toBe(expected);
    // base64url: no +, /, or = padding
    expect(challenge).not.toMatch(/[+/=]/);
  });

  it("buildGarminAuthUrl includes PKCE params", () => {
    process.env.GARMIN_CLIENT_ID = "cid";
    const url = new URL(buildGarminAuthUrl(REDIRECT, "state123", "chal123"));
    expect(url.origin + url.pathname).toBe("https://connect.garmin.com/oauth2Confirm");
    expect(url.searchParams.get("client_id")).toBe("cid");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("code_challenge")).toBe("chal123");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("state")).toBe("state123");
    expect(url.searchParams.get("redirect_uri")).toBe(REDIRECT);
  });

  it("exchangeGarminCode sends the verifier and maps the token response", async () => {
    process.env.GARMIN_CLIENT_ID = "cid";
    process.env.GARMIN_CLIENT_SECRET = "csecret";
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      okJson({ access_token: "at", refresh_token: "rt", expires_in: 3600 }),
    );
    const tokens = await exchangeGarminCode("authcode", REDIRECT, "verifier99");
    expect(tokens.accessToken).toBe("at");
    expect(tokens.refreshToken).toBe("rt");
    expect(tokens.expiresAt.getTime()).toBeGreaterThan(Date.now());
    const body = (spy.mock.calls[0]![1] as RequestInit).body as string;
    expect(body).toContain("grant_type=authorization_code");
    expect(body).toContain("code_verifier=verifier99");
    expect(body).toContain("code=authcode");
  });

  it("fetchGarminSamples maps dailies/sleeps/hrv/userMetrics and tolerates failures", async () => {
    const date = "2026-06-20";
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input: string | URL | Request) => {
      const u = String(input);
      if (u.includes("/dailies"))
        return okJson([{ calendarDate: date, steps: 9000, activeKilocalories: 400, restingHeartRate: 52, averageStressLevel: 30 }]);
      if (u.includes("/sleeps"))
        return okJson([{ calendarDate: date, durationInSeconds: 27000, deepSleepDurationInSeconds: 6000, remSleepInSeconds: 5400 }]);
      if (u.includes("/hrv"))
        return okJson([{ calendarDate: date, lastNightAvg: 65 }]);
      if (u.includes("/userMetrics"))
        return notOk(500); // tolerated: dropped, not thrown
      return notOk();
    });

    const since = new Date(Date.now() - 86_400_000).toISOString();
    const samples = await fetchGarminSamples("at", since);
    const types = new Set(samples.map((s) => s.metricType));
    expect(types.has("steps")).toBe(true);
    expect(types.has("active_energy")).toBe(true);
    expect(types.has("resting_hr")).toBe(true);
    expect(types.has("stress_index")).toBe(true);
    expect(types.has("sleep_duration")).toBe(true);
    expect(types.has("deep_sleep")).toBe(true);
    expect(types.has("rem_sleep")).toBe(true);
    expect(types.has("hrv")).toBe(true);
    expect(types.has("vo2max")).toBe(false); // userMetrics failed → no fabricated data

    const sleep = samples.find((s) => s.metricType === "sleep_duration")!;
    expect(sleep.value).toBe(450); // 27000s → 450 min
    expect(sleep.sourceApp).toBe("Garmin Connect");
  });

  it("GARMIN_GRANTED_PERMISSIONS lists canonical metric keys", () => {
    expect(GARMIN_GRANTED_PERMISSIONS).toContain("hrv");
    expect(GARMIN_GRANTED_PERMISSIONS).toContain("vo2max");
  });
});

describe("Fitbit client", () => {
  it("isFitbitConfigured gates on both env vars", () => {
    expect(isFitbitConfigured()).toBe(false);
    process.env.FITBIT_CLIENT_ID = "id";
    expect(isFitbitConfigured()).toBe(false);
    process.env.FITBIT_CLIENT_SECRET = "secret";
    expect(isFitbitConfigured()).toBe(true);
  });

  it("buildFitbitAuthUrl produces the authorize URL with scopes", () => {
    process.env.FITBIT_CLIENT_ID = "cid";
    const url = new URL(buildFitbitAuthUrl(REDIRECT, "st"));
    expect(url.origin + url.pathname).toBe("https://www.fitbit.com/oauth2/authorize");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toContain("sleep");
    expect(url.searchParams.get("state")).toBe("st");
  });

  it("exchangeFitbitCode uses HTTP Basic auth and maps the token response", async () => {
    process.env.FITBIT_CLIENT_ID = "cid";
    process.env.FITBIT_CLIENT_SECRET = "csecret";
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      okJson({ access_token: "at", refresh_token: "rt", expires_in: 28800 }),
    );
    const tokens = await exchangeFitbitCode("code1", REDIRECT);
    expect(tokens.accessToken).toBe("at");
    const headers = (spy.mock.calls[0]![1] as RequestInit).headers as Record<string, string>;
    const expectedAuth = "Basic " + Buffer.from("cid:csecret").toString("base64");
    expect(headers.Authorization).toBe(expectedAuth);
  });

  it("fetchFitbitSamples maps sleep/heart/steps/spo2 and tolerates failures", async () => {
    const date = "2026-06-20";
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input: string | URL | Request) => {
      const u = String(input);
      if (u.includes("/sleep/date"))
        return okJson({ sleep: [{ dateOfSleep: date, duration: 27000000, startTime: `${date}T23:00:00.000`, endTime: `${date}T07:00:00.000`, levels: { summary: { deep: { minutes: 90 }, rem: { minutes: 80 } } } }] });
      if (u.includes("/activities/heart/date"))
        return okJson({ "activities-heart": [{ dateTime: date, value: { restingHeartRate: 55 } }] });
      if (u.includes("/activities/steps/date"))
        return okJson({ "activities-steps": [{ dateTime: date, value: "8500" }] });
      if (u.includes("/spo2/date"))
        return okJson([{ dateTime: date, value: { avg: 97.5 } }]);
      return notOk(); // everything else tolerated
    });

    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const samples = await fetchFitbitSamples("at", since);
    const byType = (t: string) => samples.find((s) => s.metricType === t);
    expect(byType("sleep_duration")!.value).toBe(450); // 27000000ms → 450 min
    expect(byType("deep_sleep")!.value).toBe(90);
    expect(byType("rem_sleep")!.value).toBe(80);
    expect(byType("resting_hr")!.value).toBe(55);
    expect(byType("steps")!.value).toBe(8500);
    expect(byType("spo2")!.value).toBe(97.5);
    expect(byType("active_energy")).toBeUndefined(); // failed call → no data fabricated
  });

  it("FITBIT_GRANTED_PERMISSIONS lists canonical metric keys", () => {
    expect(FITBIT_GRANTED_PERMISSIONS).toContain("sleep_duration");
    expect(FITBIT_GRANTED_PERMISSIONS).toContain("spo2");
  });
});
