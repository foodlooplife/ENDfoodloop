/**
 * Wearable OAuth routes.
 *
 * GET  /health/oauth/url          — returns the authorization URL for the app
 *                                   to open in a browser (auth required)
 * GET  /health/oauth/callback     — browser redirect from the provider;
 *                                   exchanges the code for a token, imports
 *                                   data, then shows a success/error page
 * GET  /health/oauth/demo-connect — demo-mode shortcut: no real OAuth,
 *                                   imports seeded synthetic samples and
 *                                   redirects to the success page
 * POST /health/wearable-sync      — use stored token to pull fresh data
 *                                   (auth required)
 */

import { Router, type IRouter } from "express";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, healthConnectionsTable, rawHealthDataTable, healthMetricsTable, dailyHealthSummaryTable } from "@workspace/db";
import { GetWearableOAuthUrlResponse, SyncWearableDataBody, SyncWearableDataResponse } from "@workspace/api-zod";
import { requireAuth } from "../lib/auth";
import { hasConsent, requireConsent } from "../lib/consent";
import { writeAudit } from "../lib/audit";
import { logger } from "../lib/logger";
import { normalizeSamples, aggregateDay as aggregateDayFn } from "../lib/health/normalize";
import { recomputeScoresForUser } from "../lib/health/score";
import { sweepPendingOutcomeDeltas } from "../lib/health/outcomeFeedback";
import { generateDemoSamples, isWearableProvider, wearableDisplayName } from "../lib/health/wearable/demo";
import { encryptToken, decryptToken } from "../lib/health/wearable/tokenEncryption";
import {
  buildOuraAuthUrl,
  exchangeOuraCode,
  refreshToken as refreshOuraConnection,
  fetchOuraSamples,
  isOuraConfigured,
  OURA_GRANTED_PERMISSIONS,
} from "../lib/health/wearable/oura";
import {
  buildWhoopAuthUrl,
  exchangeWhoopCode,
  refreshToken as refreshWhoopConnection,
  fetchWhoopSamples,
  isWhoopConfigured,
  WHOOP_GRANTED_PERMISSIONS,
} from "../lib/health/wearable/whoop";
import {
  buildGarminAuthUrl,
  exchangeGarminCode,
  refreshGarminToken,
  fetchGarminSamples,
  generateGarminPkce,
  isGarminConfigured,
  GARMIN_GRANTED_PERMISSIONS,
} from "../lib/health/wearable/garmin";
import {
  buildFitbitAuthUrl,
  exchangeFitbitCode,
  refreshFitbitToken,
  fetchFitbitSamples,
  isFitbitConfigured,
  FITBIT_GRANTED_PERMISSIONS,
} from "../lib/health/wearable/fitbit";
import {
  buildDexcomAuthUrl,
  exchangeDexcomCode,
  refreshDexcomToken,
  fetchDexcomSamples,
  isDexcomConfigured,
  DEXCOM_GRANTED_PERMISSIONS,
  generateCgmDemoSamples,
} from "../lib/health/wearable/cgm";
import { WearableAuthError, ConnectionExpiredError } from "../lib/health/wearable/errors";
import type { HealthConnection } from "@workspace/db";
import type { RawSample } from "../lib/health/normalize";

const router: IRouter = Router();

/**
 * Number of days to backfill when a connection has no prior sync anchor
 * (i.e. `lastSyncAt === null`). This covers both first-time connects and
 * reconnects after a disconnect — the disconnect handler clears `lastSyncAt`
 * to null so a reconnecting provider always starts from a clean window rather
 * than resuming from stale history.
 */
export const WEARABLE_BACKFILL_DAYS = 90;

// ---------------------------------------------------------------------------
// State signing helpers (HMAC-SHA256, base64url)
// ---------------------------------------------------------------------------

const _rawStateSecret = process.env.WEARABLE_STATE_SECRET ?? process.env.SESSION_SECRET;
if (!_rawStateSecret && process.env.NODE_ENV === "production") {
  throw new Error(
    "WEARABLE_STATE_SECRET (or SESSION_SECRET) is not set. " +
    "Set it to a high-entropy random string before deploying to prevent forged OAuth state attacks.",
  );
}
if (!_rawStateSecret) {
  // Development only — log a loud warning so developers set this before shipping.
  logger.warn("WEARABLE_STATE_SECRET / SESSION_SECRET not set — using insecure dev fallback. Set the env var before deploying.");
}
const STATE_SECRET = _rawStateSecret ?? "foodloop-wearable-dev-state-secret-do-not-use-in-production";
const STATE_TTL_MS = 15 * 60 * 1000; // 15 minutes

interface StatePayload {
  userId: string;
  provider: string;
  ts: number;
  demo?: boolean;
  /** PKCE code_verifier (Garmin OAuth 2.0 PKCE). Signed, short-lived. */
  cv?: string;
}

/** Reason a signed state failed to verify — used for diagnostics + deep-link. */
type StateFailureReason = "malformed_state" | "invalid_signature" | "expired_state";

/** Best-effort, UNTRUSTED peek at the state contents for logging only. */
interface StatePeek {
  userId?: string;
  provider?: string;
}

type StateResult =
  | { ok: true; payload: StatePayload }
  | { ok: false; reason: StateFailureReason; peek: StatePeek | null };

function signState(payload: StatePayload): string {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", STATE_SECRET)
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

/**
 * Decode the data portion of a state string WITHOUT verifying the signature.
 * Used purely to enrich diagnostic logs (provider + redacted userId) when a
 * state fails to verify — never trust these values for any side effect.
 */
function peekState(state: string): StatePeek | null {
  try {
    const dot = state.lastIndexOf(".");
    const data = dot < 0 ? state : state.slice(0, dot);
    const obj = JSON.parse(Buffer.from(data, "base64url").toString()) as Partial<StatePayload>;
    return {
      userId: typeof obj.userId === "string" ? obj.userId : undefined,
      provider: typeof obj.provider === "string" ? obj.provider : undefined,
    };
  } catch {
    return null;
  }
}

function verifyState(state: string): StateResult {
  const dot = state.lastIndexOf(".");
  if (dot < 0) return { ok: false, reason: "malformed_state", peek: null };
  const data = state.slice(0, dot);
  const sig = state.slice(dot + 1);

  let expected: string;
  try {
    expected = crypto.createHmac("sha256", STATE_SECRET).update(data).digest("base64url");
  } catch {
    return { ok: false, reason: "malformed_state", peek: peekState(state) };
  }

  // timingSafeEqual throws on length mismatch, so guard the length first.
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { ok: false, reason: "invalid_signature", peek: peekState(state) };
  }

  let payload: StatePayload;
  try {
    payload = JSON.parse(Buffer.from(data, "base64url").toString()) as StatePayload;
  } catch {
    return { ok: false, reason: "malformed_state", peek: peekState(state) };
  }

  if (Date.now() - payload.ts > STATE_TTL_MS) {
    return {
      ok: false,
      reason: "expired_state",
      peek: { userId: payload.userId, provider: payload.provider },
    };
  }

  return { ok: true, payload };
}

/** First 8 chars of an id, for log correlation without exposing the full id. */
function redactUserId(userId: string | undefined): string {
  return userId ? `${userId.slice(0, 8)}…` : "unknown";
}

// ---------------------------------------------------------------------------
// Shared pipeline helpers
// ---------------------------------------------------------------------------

function serverOrigin(req: import("express").Request): string {
  const domain = (process.env.REPLIT_DOMAINS ?? "").split(",")[0]?.trim();
  if (domain) return `https://${domain}`;
  return `${req.protocol}://${req.headers.host ?? "localhost"}`;
}

async function upsertSummaryLocal(userId: string, date: string): Promise<void> {
  const dayStart = new Date(`${date}T00:00:00.000Z`);
  const dayEnd = new Date(dayStart.getTime() + 86_400_000);
  const { lt, gte } = await import("drizzle-orm");
  const rows = await db
    .select({ metricType: healthMetricsTable.metricType, value: healthMetricsTable.value })
    .from(healthMetricsTable)
    .where(
      and(
        eq(healthMetricsTable.userId, userId),
        gte(healthMetricsTable.startTime, dayStart),
        lt(healthMetricsTable.startTime, dayEnd),
      ),
    );
  const summary = aggregateDayFn(userId, date, rows);
  await db
    .insert(dailyHealthSummaryTable)
    .values(summary)
    .onConflictDoUpdate({
      target: [dailyHealthSummaryTable.userId, dailyHealthSummaryTable.date],
      set: (() => { const { userId: _u, date: _d, ...metrics } = summary; return metrics; })(),
    });
}

async function runImportPipeline(
  userId: string,
  provider: string,
  rawSamples: RawSample[],
): Promise<{ metricsNormalized: number; daysAffected: string[]; scoresRecomputed: number }> {
  if (!rawSamples.length) return { metricsNormalized: 0, daysAffected: [], scoresRecomputed: 0 };

  // Persist raw payload
  await db.insert(rawHealthDataTable).values({ userId, provider, rawPayloadJson: rawSamples });

  // Normalize
  const { metrics, dates } = normalizeSamples(userId, provider, rawSamples);
  if (metrics.length) {
    await db.insert(healthMetricsTable).values(metrics);
  }

  // Aggregate
  const affected = [...dates];
  for (const date of affected) {
    await upsertSummaryLocal(userId, date);
  }

  // Recompute scores
  const scores = affected.length ? await recomputeScoresForUser(userId, affected) : [];

  // Backfill outcome_delta for tracked recommendations whose day t+1 just
  // landed via this provider sync — never blocks the pipeline if it fails.
  if (affected.length) {
    await sweepPendingOutcomeDeltas(userId).catch((err) => {
      logger.warn({ err }, "outcome-delta sweep failed after wearable import");
      return 0;
    });
  }

  // Clear pending-provider-switch for ALL the user's connections so that the
  // common switch flow (disconnect A → connect/import B) exits the migration
  // window as soon as B delivers data, even though A's row still has the flag.
  if (metrics.length > 0) {
    await db
      .update(healthConnectionsTable)
      .set({ pendingProviderSwitch: false, updatedAt: new Date() })
      .where(eq(healthConnectionsTable.userId, userId));
  }

  return { metricsNormalized: metrics.length, daysAffected: affected, scoresRecomputed: scores.length };
}

async function upsertConnection(
  userId: string,
  provider: string,
  accessToken: string,
  refreshToken: string,
  expiresAt: Date,
  grantedPermissions: string[],
): Promise<void> {
  const encAccess = encryptToken(accessToken);
  const encRefresh = encryptToken(refreshToken);

  const existing = await db
    .select()
    .from(healthConnectionsTable)
    .where(and(eq(healthConnectionsTable.userId, userId), eq(healthConnectionsTable.provider, provider)))
    .limit(1);

  if (existing[0]) {
    await db
      .update(healthConnectionsTable)
      .set({
        status: "connected",
        grantedPermissions,
        accessTokenEncrypted: encAccess,
        refreshTokenEncrypted: encRefresh,
        expiresAt,
        lastSyncAt: new Date(),
        pendingProviderSwitch: false,
        updatedAt: new Date(),
      })
      .where(eq(healthConnectionsTable.id, existing[0].id));
  } else {
    await db.insert(healthConnectionsTable).values({
      userId,
      provider,
      status: "connected",
      grantedPermissions,
      accessTokenEncrypted: encAccess,
      refreshTokenEncrypted: encRefresh,
      expiresAt,
      lastSyncAt: new Date(),
      pendingProviderSwitch: false,
    });
  }
}

async function upsertDemoConnection(
  userId: string,
  provider: string,
  grantedPermissions: string[],
): Promise<void> {
  const existing = await db
    .select()
    .from(healthConnectionsTable)
    .where(and(eq(healthConnectionsTable.userId, userId), eq(healthConnectionsTable.provider, provider)))
    .limit(1);

  if (existing[0]) {
    await db
      .update(healthConnectionsTable)
      .set({ status: "connected", grantedPermissions, lastSyncAt: new Date(), pendingProviderSwitch: false, updatedAt: new Date() })
      .where(eq(healthConnectionsTable.id, existing[0].id));
  } else {
    await db.insert(healthConnectionsTable).values({
      userId,
      provider,
      status: "connected",
      grantedPermissions,
      lastSyncAt: new Date(),
      pendingProviderSwitch: false,
    });
  }
}

/**
 * Providers with a real live health API + OAuth token refresh. Strava is
 * intentionally excluded — it has no live integration yet and always falls back
 * to demo data.
 */
type LiveProvider = "oura" | "whoop" | "garmin" | "fitbit" | "dexcom";

const LIVE_PROVIDERS: readonly LiveProvider[] = ["oura", "whoop", "garmin", "fitbit", "dexcom"];

function isLiveProvider(provider: string): provider is LiveProvider {
  return (LIVE_PROVIDERS as readonly string[]).includes(provider);
}

interface FreshTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

/**
 * Refresh the OAuth tokens for a live connection using the provider-specific
 * refresh call. Oura/WHOOP expose a `refreshToken(conn)` helper that decrypts
 * internally; Garmin/Fitbit take the raw refresh token, so we decrypt first.
 */
async function refreshProviderTokens(
  conn: HealthConnection,
  provider: LiveProvider,
): Promise<FreshTokens> {
  switch (provider) {
    case "oura":
      return refreshOuraConnection(conn);
    case "whoop":
      return refreshWhoopConnection(conn);
    case "garmin":
      return refreshGarminToken(decryptToken(conn.refreshTokenEncrypted!));
    case "fitbit":
      return refreshFitbitToken(decryptToken(conn.refreshTokenEncrypted!));
    case "dexcom":
      return refreshDexcomToken(decryptToken(conn.refreshTokenEncrypted!));
  }
}

/**
 * Refresh the stored OAuth token for a live connection (oura/whoop/garmin/
 * fitbit), persist the new tokens, and return the fresh access token.
 *
 * If the refresh itself fails (revoked / expired refresh token) the connection
 * row is marked `status = "expired"` and a {@link ConnectionExpiredError} is
 * thrown so the sync handler can respond 409 and the app can prompt a reconnect.
 */
async function refreshAndPersist(
  conn: HealthConnection,
  provider: LiveProvider,
): Promise<string> {
  try {
    const fresh = await refreshProviderTokens(conn, provider);
    await db
      .update(healthConnectionsTable)
      .set({
        status: "connected",
        accessTokenEncrypted: encryptToken(fresh.accessToken),
        refreshTokenEncrypted: encryptToken(fresh.refreshToken),
        expiresAt: fresh.expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(healthConnectionsTable.id, conn.id));
    return fresh.accessToken;
  } catch (err) {
    if (err instanceof ConnectionExpiredError) throw err;
    await db
      .update(healthConnectionsTable)
      .set({ status: "expired", updatedAt: new Date() })
      .where(eq(healthConnectionsTable.id, conn.id));
    await writeAudit(conn.userId, "health_source_expired", provider).catch(() => {});
    throw new ConnectionExpiredError(provider);
  }
}

/**
 * Fetch fresh samples from a live connection (oura/whoop/garmin/fitbit),
 * transparently handling token refresh: proactively when the stored token is
 * already past its expiry, and reactively on a 401 from the provider API
 * (refresh + single retry — only Oura/WHOOP surface a {@link WearableAuthError}
 * on 401 today). Throws {@link ConnectionExpiredError} when the connection can
 * no longer be refreshed.
 */
async function fetchLiveProviderSamples(
  conn: HealthConnection,
  provider: LiveProvider,
  since: string,
): Promise<RawSample[]> {
  const fetchSamples = (token: string): Promise<RawSample[]> => {
    switch (provider) {
      case "oura":
        return fetchOuraSamples(token, since);
      case "whoop":
        return fetchWhoopSamples(token, since);
      case "garmin":
        return fetchGarminSamples(token, since);
      case "fitbit":
        return fetchFitbitSamples(token, since);
      case "dexcom":
        return fetchDexcomSamples(token, since);
    }
  };

  let accessToken = decryptToken(conn.accessTokenEncrypted!);

  // Proactive refresh when we already know the token is past expiry.
  if (conn.refreshTokenEncrypted && conn.expiresAt && conn.expiresAt <= new Date()) {
    accessToken = await refreshAndPersist(conn, provider);
  }

  try {
    return await fetchSamples(accessToken);
  } catch (err) {
    // Reactive refresh: the provider rejected the token with a 401. Refresh
    // once and retry the fetch a single time.
    if (err instanceof WearableAuthError) {
      const refreshed = await refreshAndPersist(conn, provider);
      return fetchSamples(refreshed);
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// HTML pages
// ---------------------------------------------------------------------------

function successPage(provider: string): string {
  const name = wearableDisplayName(provider);
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Verbunden</title><style>body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#fff;color:#111}.box{text-align:center;max-width:340px;padding:40px 24px}.icon{font-size:48px;margin-bottom:16px}h1{font-size:22px;font-weight:700;margin:0 0 8px}p{font-size:15px;color:#555;margin:0 0 28px}button{background:#111;color:#fff;border:none;border-radius:14px;padding:14px 32px;font-size:15px;font-weight:600;cursor:pointer}button:hover{opacity:.85}</style></head><body><div class="box"><div class="icon">✓</div><h1>${name} verbunden</h1><p>Deine Daten wurden erfolgreich importiert. Du kannst dieses Fenster jetzt schließen.</p><button onclick="window.close()">Fenster schließen</button></div></body></html>`;
}

function htmlAttr(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Server-rendered error page with a clear CTA. When a `reason` is supplied it
 * also offers a "Zurück zur App" button that opens the `foodloop://oauth-error`
 * deep link so a user who landed here from the in-app browser has an explicit
 * way back. Always shows a "Fenster schließen" fallback CTA.
 */
function errorPage(message: string, reason?: StateFailureReason): string {
  const deepLink = reason ? `foodloop://oauth-error?reason=${encodeURIComponent(reason)}` : null;
  const safeLink = deepLink ? htmlAttr(deepLink) : null;
  const retryBtn = safeLink
    ? `<a class="btn primary" href="${safeLink}">Zurück zur App</a>`
    : "";
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fehler</title><style>body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#fff;color:#111}.box{text-align:center;max-width:340px;padding:40px 24px}.icon{font-size:48px;margin-bottom:16px}h1{font-size:22px;font-weight:700;margin:0 0 8px}p{font-size:15px;color:#555;margin:0 0 28px}.btns{display:flex;flex-direction:column;gap:10px}.btn{display:block;border-radius:14px;padding:14px 32px;font-size:15px;font-weight:600;cursor:pointer;text-decoration:none;border:1px solid #111}.primary{background:#111;color:#fff}.secondary{background:#fff;color:#111}.btn:hover{opacity:.85}</style></head><body><div class="box"><div class="icon">⚠</div><h1>Verbindung fehlgeschlagen</h1><p>${message}</p><div class="btns">${retryBtn}<button class="btn secondary" onclick="window.close()">Fenster schließen</button></div></div></body></html>`;
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

/**
 * GET /health/oauth/url?provider=oura
 * Auth required — resolves req.dbUser before the handler.
 */
router.get("/oauth/url", requireAuth, requireConsent("wearable_sync"), async (req, res) => {
  const provider = typeof req.query.provider === "string" ? req.query.provider : "";
  if (!isWearableProvider(provider)) {
    res.status(400).json({ error: "unsupported_provider", message: `Unsupported wearable provider: ${provider}` });
    return;
  }

  const userId = req.dbUser!.id;

  // CGM providers (dexcom/abbott) require explicit clinical_data consent before
  // we issue an OAuth URL or store any glucose time-series on the server.
  if (provider === "dexcom" || provider === "abbott") {
    const clinicalOk = await hasConsent(userId, "clinical_data");
    if (!clinicalOk) {
      res.status(403).json({
        error: "consent_required",
        consentType: "clinical_data",
        message: "Klinische Daten-Einwilligung (Block M) erforderlich, um CGM-Gerät zu verknüpfen.",
      });
      return;
    }
  }
  const origin = serverOrigin(req);
  const callbackUrl = `${origin}/api/health/oauth/callback`;

  const state = signState({ userId, provider, ts: Date.now() });

  let authUrl: string;
  let demoMode = false;

  if (provider === "oura") {
    if (isOuraConfigured()) {
      authUrl = buildOuraAuthUrl(callbackUrl, state);
    } else {
      demoMode = true;
      const demoState = signState({ userId, provider, ts: Date.now(), demo: true });
      authUrl = `${origin}/api/health/oauth/demo-connect?state=${encodeURIComponent(demoState)}`;
    }
  } else if (provider === "whoop") {
    if (isWhoopConfigured()) {
      authUrl = buildWhoopAuthUrl(callbackUrl, state);
    } else {
      demoMode = true;
      const demoState = signState({ userId, provider, ts: Date.now(), demo: true });
      authUrl = `${origin}/api/health/oauth/demo-connect?state=${encodeURIComponent(demoState)}`;
    }
  } else if (provider === "garmin") {
    if (isGarminConfigured()) {
      // OAuth 2.0 PKCE: stash the verifier in the signed (tamper-proof) state.
      const { verifier, challenge } = generateGarminPkce();
      const pkceState = signState({ userId, provider, ts: Date.now(), cv: verifier });
      authUrl = buildGarminAuthUrl(callbackUrl, pkceState, challenge);
    } else {
      demoMode = true;
      const demoState = signState({ userId, provider, ts: Date.now(), demo: true });
      authUrl = `${origin}/api/health/oauth/demo-connect?state=${encodeURIComponent(demoState)}`;
    }
  } else if (provider === "fitbit") {
    if (isFitbitConfigured()) {
      authUrl = buildFitbitAuthUrl(callbackUrl, state);
    } else {
      demoMode = true;
      const demoState = signState({ userId, provider, ts: Date.now(), demo: true });
      authUrl = `${origin}/api/health/oauth/demo-connect?state=${encodeURIComponent(demoState)}`;
    }
  } else if (provider === "dexcom") {
    if (isDexcomConfigured()) {
      authUrl = buildDexcomAuthUrl(callbackUrl, state);
    } else {
      demoMode = true;
      const demoState = signState({ userId, provider, ts: Date.now(), demo: true });
      authUrl = `${origin}/api/health/oauth/demo-connect?state=${encodeURIComponent(demoState)}`;
    }
  } else if (provider === "abbott") {
    // Abbott LibreLink does not use standard OAuth 2.0; their LibreLinkUp partner
    // integration requires credential approval. Until approved, always demo mode.
    demoMode = true;
    const demoState = signState({ userId, provider, ts: Date.now(), demo: true });
    authUrl = `${origin}/api/health/oauth/demo-connect?state=${encodeURIComponent(demoState)}`;
  } else {
    // strava — demo mode only (fitness-tracking platform, not a health API)
    demoMode = true;
    const demoState = signState({ userId, provider, ts: Date.now(), demo: true });
    authUrl = `${origin}/api/health/oauth/demo-connect?state=${encodeURIComponent(demoState)}`;
  }

  const result = GetWearableOAuthUrlResponse.parse({ provider, authUrl, demoMode });
  res.json(result);
});

/**
 * GET /health/oauth/callback?code=...&state=...
 * Public endpoint — hit by the OAuth provider's browser redirect.
 */
router.get("/oauth/callback", async (req, res) => {
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const stateStr = typeof req.query.state === "string" ? req.query.state : "";

  const stateResult = verifyState(stateStr);
  if (!stateResult.ok) {
    (req.log ?? logger).warn(
      {
        provider: stateResult.peek?.provider ?? "unknown",
        reason: stateResult.reason,
        userId: redactUserId(stateResult.peek?.userId),
      },
      "wearable oauth callback rejected: state verification failed",
    );
    const message =
      stateResult.reason === "expired_state"
        ? "Der Autorisierungslink ist abgelaufen. Bitte starte die Verbindung erneut."
        : "Ungültiger Autorisierungslink. Bitte starte die Verbindung erneut.";
    res.status(400).send(errorPage(message, stateResult.reason));
    return;
  }
  const { userId, provider } = stateResult.payload;

  // Re-check consent at callback time — the user may have revoked it after the
  // OAuth URL was issued. This closes the race-condition bypass window.
  const syncOk = await hasConsent(userId, "wearable_sync");
  if (!syncOk) {
    (req.log ?? logger).warn(
      { provider, userId: redactUserId(userId) },
      "wearable oauth callback blocked: wearable_sync consent revoked",
    );
    res.status(403).send(errorPage("Wearable-Sync-Einwilligung wurde widerrufen. Bitte erneut in den Datenschutzeinstellungen aktivieren."));
    return;
  }
  // CGM providers additionally require clinical_data consent.
  if (provider === "dexcom" || provider === "abbott") {
    const clinicalOk = await hasConsent(userId, "clinical_data");
    if (!clinicalOk) {
      (req.log ?? logger).warn(
        { provider, userId: redactUserId(userId) },
        "wearable oauth callback blocked: clinical_data consent revoked",
      );
      res.status(403).send(errorPage("Klinische Daten-Einwilligung wurde widerrufen. Bitte erneut in den Datenschutzeinstellungen aktivieren."));
      return;
    }
  }

  const origin = serverOrigin(req);
  const callbackUrl = `${origin}/api/health/oauth/callback`;

  try {
    let samples: RawSample[] = [];
    let grantedPermissions: string[] = [];
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();

    if (provider === "oura") {
      const tokens = await exchangeOuraCode(code, callbackUrl);
      samples = await fetchOuraSamples(tokens.accessToken, since);
      grantedPermissions = OURA_GRANTED_PERMISSIONS;
      await upsertConnection(userId, provider, tokens.accessToken, tokens.refreshToken, tokens.expiresAt, grantedPermissions);
    } else if (provider === "whoop") {
      const tokens = await exchangeWhoopCode(code, callbackUrl);
      samples = await fetchWhoopSamples(tokens.accessToken, since);
      grantedPermissions = WHOOP_GRANTED_PERMISSIONS;
      await upsertConnection(userId, provider, tokens.accessToken, tokens.refreshToken, tokens.expiresAt, grantedPermissions);
    } else if (provider === "garmin") {
      if (!stateResult.payload.cv) {
        res.status(400).send(errorPage("Fehlender PKCE-Code. Bitte erneut verbinden."));
        return;
      }
      const tokens = await exchangeGarminCode(code, callbackUrl, stateResult.payload.cv);
      samples = await fetchGarminSamples(tokens.accessToken, since);
      grantedPermissions = GARMIN_GRANTED_PERMISSIONS;
      await upsertConnection(userId, provider, tokens.accessToken, tokens.refreshToken, tokens.expiresAt, grantedPermissions);
    } else if (provider === "fitbit") {
      const tokens = await exchangeFitbitCode(code, callbackUrl);
      samples = await fetchFitbitSamples(tokens.accessToken, since);
      grantedPermissions = FITBIT_GRANTED_PERMISSIONS;
      await upsertConnection(userId, provider, tokens.accessToken, tokens.refreshToken, tokens.expiresAt, grantedPermissions);
    } else if (provider === "dexcom") {
      const tokens = await exchangeDexcomCode(code, callbackUrl);
      samples = await fetchDexcomSamples(tokens.accessToken, since);
      grantedPermissions = DEXCOM_GRANTED_PERMISSIONS;
      await upsertConnection(userId, provider, tokens.accessToken, tokens.refreshToken, tokens.expiresAt, grantedPermissions);
    } else {
      res.status(400).send(errorPage("Unbekannter Anbieter."));
      return;
    }

    await runImportPipeline(userId, provider, samples);
    await writeAudit(userId, "health_source_connected", provider);
    res.send(successPage(provider));
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unbekannter Fehler";
    res.status(500).send(errorPage(`Verbindung fehlgeschlagen: ${msg}`));
  }
});

/**
 * GET /health/oauth/demo-connect?state=...
 * Public endpoint — demo-mode shortcut that imports synthetic data.
 */
router.get("/oauth/demo-connect", async (req, res) => {
  const stateStr = typeof req.query.state === "string" ? req.query.state : "";
  const stateResult = verifyState(stateStr);
  if (!stateResult.ok) {
    (req.log ?? logger).warn(
      {
        provider: stateResult.peek?.provider ?? "unknown",
        reason: stateResult.reason,
        userId: redactUserId(stateResult.peek?.userId),
      },
      "wearable oauth demo-connect rejected: state verification failed",
    );
    const message =
      stateResult.reason === "expired_state"
        ? "Der Demo-Link ist abgelaufen. Bitte starte die Verbindung erneut."
        : "Ungültiger Demo-Link. Bitte starte die Verbindung erneut.";
    res.status(400).send(errorPage(message, stateResult.reason));
    return;
  }
  if (!stateResult.payload.demo) {
    (req.log ?? logger).warn(
      {
        provider: stateResult.payload.provider,
        reason: "not_demo_state",
        userId: redactUserId(stateResult.payload.userId),
      },
      "wearable oauth demo-connect rejected: non-demo state",
    );
    res.status(400).send(errorPage("Ungültiger Demo-Link. Bitte starte die Verbindung erneut."));
    return;
  }

  const { userId, provider } = stateResult.payload;

  // Re-check consent at import time — the user may have revoked it after the
  // demo URL was issued.
  const syncOk = await hasConsent(userId, "wearable_sync");
  if (!syncOk) {
    (req.log ?? logger).warn(
      { provider, userId: redactUserId(userId) },
      "wearable oauth demo-connect blocked: wearable_sync consent revoked",
    );
    res.status(403).send(errorPage("Wearable-Sync-Einwilligung wurde widerrufen. Bitte erneut in den Datenschutzeinstellungen aktivieren."));
    return;
  }
  // CGM providers additionally require clinical_data consent — the demo
  // fallback must not be able to seed synthetic glucose samples without it.
  if (provider === "dexcom" || provider === "abbott") {
    const clinicalOk = await hasConsent(userId, "clinical_data");
    if (!clinicalOk) {
      (req.log ?? logger).warn(
        { provider, userId: redactUserId(userId) },
        "wearable oauth demo-connect blocked: clinical_data consent missing",
      );
      res.status(403).send(errorPage("Klinische Daten-Einwilligung (Block M) erforderlich, um CGM-Demo-Daten zu verbinden."));
      return;
    }
  }

  try {
    const grantedPermissions = demoPermissionsFor(provider);
    await upsertDemoConnection(userId, provider, grantedPermissions);
    const samples = generateDemoSamplesForProvider(userId, provider);
    await runImportPipeline(userId, provider, samples);
    await writeAudit(userId, "health_source_connected", `${provider}:demo`);
    res.send(successPage(provider));
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unbekannter Fehler";
    res.status(500).send(errorPage(`Demo-Verbindung fehlgeschlagen: ${msg}`));
  }
});

function demoPermissionsFor(provider: string): string[] {
  switch (provider) {
    case "oura":
      return OURA_GRANTED_PERMISSIONS;
    case "whoop":
      return WHOOP_GRANTED_PERMISSIONS;
    case "garmin":
      return GARMIN_GRANTED_PERMISSIONS;
    case "fitbit":
      return FITBIT_GRANTED_PERMISSIONS;
    case "strava":
      return ["exercise_minutes", "active_energy", "workouts_count", "training_load", "vo2max"];
    case "dexcom":
    case "abbott":
      return DEXCOM_GRANTED_PERMISSIONS;
    default:
      return [];
  }
}

function generateDemoSamplesForProvider(userId: string, provider: string): RawSample[] {
  if (provider === "dexcom" || provider === "abbott") {
    return generateCgmDemoSamples(userId);
  }
  return generateDemoSamples(userId, provider);
}

/**
 * POST /health/wearable-sync
 * Auth required — uses stored token to pull fresh data.
 */
router.post("/wearable-sync", requireAuth, requireConsent("wearable_sync"), async (req, res) => {
  const userId = req.dbUser!.id;
  const body = SyncWearableDataBody.parse(req.body);
  const provider = body.provider;

  // CGM providers keep requiring `clinical_data` on every sync, not just at
  // connect time — a user who revoked block M after connecting Dexcom/Abbott
  // must not be able to keep pulling fresh glucose data through this route.
  if (provider === "dexcom" || provider === "abbott") {
    const clinicalOk = await hasConsent(userId, "clinical_data");
    if (!clinicalOk) {
      res.status(403).json({
        error: "consent_required",
        consentType: "clinical_data",
        message: "Klinische Daten-Einwilligung (Block M) erforderlich, um CGM-Daten zu synchronisieren.",
      });
      return;
    }
  }

  const [conn] = await db
    .select()
    .from(healthConnectionsTable)
    .where(and(eq(healthConnectionsTable.userId, userId), eq(healthConnectionsTable.provider, provider)))
    .limit(1);

  if (!conn || conn.status !== "connected") {
    res.status(404).json({ error: "not_connected", message: `${provider} is not connected` });
    return;
  }

  const since = conn.lastSyncAt
    ? conn.lastSyncAt.toISOString()
    : new Date(Date.now() - WEARABLE_BACKFILL_DAYS * 86_400_000).toISOString();

  try {
    let samples: RawSample[] = [];

    if (!conn.accessTokenEncrypted) {
      // Demo connection (no real token) — use provider-aware generator so CGM
      // providers (dexcom/abbott) get glucose time-series, not empty results.
      samples = generateDemoSamplesForProvider(userId + Date.now(), provider);
    } else if (isLiveProvider(provider)) {
      // Live connection (oura/whoop/garmin/fitbit) — fetch with transparent
      // token refresh (proactive + reactive 401 retry) and expired handling.
      samples = await fetchLiveProviderSamples(conn, provider, since);
    } else {
      // strava: demo data only (no live health API integration)
      samples = generateDemoSamples(userId, provider);
    }

    const { metricsNormalized, daysAffected, scoresRecomputed } = await runImportPipeline(userId, provider, samples);

    // Stamp lastSyncAt and clear the pending-provider-switch flag.
    // runImportPipeline already clears it user-wide when metrics arrive, but
    // we also clear it here as a belt-and-suspenders guard in case samples was
    // empty (no new data window) so the sync still signals "provider is live."
    const syncedAt = new Date();
    await db
      .update(healthConnectionsTable)
      .set({ lastSyncAt: syncedAt, pendingProviderSwitch: false, updatedAt: syncedAt })
      .where(eq(healthConnectionsTable.id, conn.id));

    await writeAudit(userId, "health_data_synced", provider);

    res.json(
      SyncWearableDataResponse.parse({
        provider,
        imported: metricsNormalized,
        daysAffected,
        scoresRecomputed,
        syncedAt,
      }),
    );
  } catch (err) {
    if (err instanceof ConnectionExpiredError) {
      req.log?.warn({ provider }, "wearable token refresh failed — connection marked expired");
      res.status(409).json({
        error: "connection_expired",
        message: "Verbindung abgelaufen — erneut verbinden",
        provider,
      });
      return;
    }
    req.log?.error({ err, provider }, "wearable sync failed");
    res.status(500).json({ error: "sync_failed", message: "Sync fehlgeschlagen" });
  }
});

export default router;
