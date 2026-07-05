/**
 * Integration test: wearable-sync transparent OAuth token refresh.
 *
 * Goal
 * ----
 * Oura/WHOOP access tokens expire. The /wearable-sync handler must keep them
 * fresh automatically so a connection never silently stops importing:
 *
 *   1. Reactive refresh — a 401 from the provider API triggers a token refresh
 *      and a single retry of the fetch.
 *   2. Proactive refresh — a token already past its stored expiry is refreshed
 *      before the first fetch.
 *   3. Expired connection — when the refresh itself fails (revoked refresh
 *      token) the connection row is flipped to status = "expired", an audit
 *      entry is written, and the handler answers 409 so the app can prompt a
 *      reconnect.
 *
 * What is real vs. stubbed
 * ------------------------
 * Real: the Express router + the /wearable-sync handler, the new refresh helpers
 * (refreshAndPersist / fetchLiveProviderSamples), the WearableAuthError /
 * ConnectionExpiredError contract, and the api-zod request/response validation.
 *
 * Stubbed: the storage layer (@workspace/db → in-memory store, drizzle-orm
 * operators → descriptor objects), the provider SDK functions (refreshToken /
 * fetchOuraSamples / fetchWhoopSamples are vi.fn() so each test scripts the
 * 401/refresh/retry sequence), token encryption (identity), auth/consent gates
 * (pass-through), and the normalize/score pipeline (no-op — these are covered by
 * health-import-pipeline.test.ts and are irrelevant to the refresh logic).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// In-memory store + fake drizzle db (vi.hoisted so available in mock factories).
// ---------------------------------------------------------------------------

const { db, tables, resetStores, seed, all, writeAuditMock } = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  type Col = { _table: string; _name: string };
  type Cond =
    | { op: "and" | "or"; conds: Cond[] }
    | { op: "eq" | "ne" | "gt" | "gte" | "lt" | "lte"; col: Col; val: unknown };

  const stores = new Map<string, Row[]>();
  const store = (name: string): Row[] => {
    if (!stores.has(name)) stores.set(name, []);
    return stores.get(name)!;
  };

  const makeTable = (name: string) =>
    new Proxy(
      { __table: name },
      {
        get(_t, prop) {
          if (prop === "__table") return name;
          return { _table: name, _name: String(prop) } satisfies Col;
        },
      },
    ) as unknown as { __table: string } & Record<string, Col>;

  const tableNames: Record<string, string> = {
    rawHealthDataTable: "raw_health_data",
    healthMetricsTable: "health_metrics",
    healthConnectionsTable: "health_connections",
    dailyHealthSummaryTable: "daily_health_summary",
    recommendationsTable: "recommendations",
    outcomeFeedbackTable: "outcome_feedback",
  };
  const tables: Record<string, ReturnType<typeof makeTable>> = {};
  for (const k of Object.keys(tableNames)) tables[k] = makeTable(tableNames[k]);

  const evalCond = (cond: Cond | null | undefined, row: Row): boolean => {
    if (!cond) return true;
    switch (cond.op) {
      case "and":
        return cond.conds.every((c) => evalCond(c, row));
      case "or":
        return cond.conds.some((c) => evalCond(c, row));
      case "eq":
        return row[cond.col._name] === cond.val;
      case "ne":
        return row[cond.col._name] !== cond.val;
      default:
        return true;
    }
  };

  const project = (row: Row, projection?: Record<string, Col> | null): Row => {
    if (!projection) return { ...row };
    const out: Row = {};
    for (const k of Object.keys(projection)) out[k] = row[projection[k]._name];
    return out;
  };

  const makeSelect = (projection?: Record<string, Col>) => {
    const state: { tableName: string; where: Cond | null; limit: number | null } = {
      tableName: "",
      where: null,
      limit: null,
    };
    const builder = {
      from(t: { __table: string }) {
        state.tableName = t.__table;
        return builder;
      },
      where(c: Cond) {
        state.where = c;
        return builder;
      },
      limit(n: number) {
        state.limit = n;
        return builder;
      },
      then(resolve: (v: Row[]) => void, reject: (e: unknown) => void) {
        try {
          let rows = store(state.tableName).filter((r) => evalCond(state.where, r));
          if (state.limit != null) rows = rows.slice(0, state.limit);
          resolve(rows.map((r) => project(r, projection)));
        } catch (e) {
          reject(e);
        }
      },
    };
    return builder;
  };

  const makeInsert = (t: { __table: string }) => {
    const state: { rows: Row[]; ret: boolean; retCols: Record<string, Col> | null } = {
      rows: [],
      ret: false,
      retCols: null,
    };
    const builder = {
      values(v: Row | Row[]) {
        state.rows = Array.isArray(v) ? v : [v];
        return builder;
      },
      returning(cols?: Record<string, Col>) {
        state.ret = true;
        state.retCols = cols ?? null;
        return builder;
      },
      then(resolve: (v: Row[] | undefined) => void, reject: (e: unknown) => void) {
        try {
          const s = store(t.__table);
          const affected: Row[] = [];
          for (const raw of state.rows) {
            const row: Row = { ...raw };
            if (row.id == null) row.id = globalThis.crypto.randomUUID();
            if (row.createdAt == null) row.createdAt = new Date();
            s.push(row);
            affected.push(row);
          }
          resolve(state.ret ? affected.map((r) => project(r, state.retCols)) : undefined);
        } catch (e) {
          reject(e);
        }
      },
    };
    return builder;
  };

  const makeUpdate = (t: { __table: string }) => {
    const state: { where: Cond | null; set: Row | null } = { where: null, set: null };
    const builder = {
      set(v: Row) {
        state.set = v;
        return builder;
      },
      where(c: Cond) {
        state.where = c;
        return builder;
      },
      then(resolve: (v: undefined) => void) {
        const matched = store(t.__table).filter((r) => evalCond(state.where, r));
        for (const r of matched) if (state.set) Object.assign(r, state.set);
        resolve(undefined);
      },
    };
    return builder;
  };

  const db = {
    select: (projection?: Record<string, Col>) => makeSelect(projection),
    insert: (t: { __table: string }) => makeInsert(t),
    update: (t: { __table: string }) => makeUpdate(t),
  };

  return {
    db,
    tables,
    resetStores: () => stores.clear(),
    seed: (tableName: string, row: Row) => store(tableName).push(row),
    all: (tableName: string) => store(tableName),
    writeAuditMock: vi.fn(async () => {}),
  };
});

// Controllable provider SDK functions (vi.hoisted so visible in mock factories).
const { fetchOuraSamples, fetchWhoopSamples, refreshOura, refreshWhoop } = vi.hoisted(() => ({
  fetchOuraSamples: vi.fn(),
  fetchWhoopSamples: vi.fn(),
  refreshOura: vi.fn(),
  refreshWhoop: vi.fn(),
}));

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

vi.mock("@workspace/db", () => ({
  db,
  rawHealthDataTable: tables.rawHealthDataTable,
  healthMetricsTable: tables.healthMetricsTable,
  healthConnectionsTable: tables.healthConnectionsTable,
  dailyHealthSummaryTable: tables.dailyHealthSummaryTable,
  recommendationsTable: tables.recommendationsTable,
  outcomeFeedbackTable: tables.outcomeFeedbackTable,
}));

vi.mock("drizzle-orm", () => ({
  and: (...conds: unknown[]) => ({ op: "and", conds: conds.filter(Boolean) }),
  or: (...conds: unknown[]) => ({ op: "or", conds: conds.filter(Boolean) }),
  eq: (col: unknown, val: unknown) => ({ op: "eq", col, val }),
  ne: (col: unknown, val: unknown) => ({ op: "ne", col, val }),
}));

vi.mock("../../lib/auth", () => ({
  requireAuth: (_req: Request, _res: Response, next: NextFunction) => next(),
}));

vi.mock("../../lib/consent", () => ({
  requireConsent: () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

vi.mock("../../lib/audit", () => ({
  writeAudit: writeAuditMock,
}));

// Identity token encryption — no real key needed.
vi.mock("../../lib/health/wearable/tokenEncryption", () => ({
  encryptToken: (s: string) => s,
  decryptToken: (s: string) => s,
}));

// Normalize/score pipeline is irrelevant here — keep it a no-op.
vi.mock("../../lib/health/normalize", () => ({
  normalizeSamples: () => ({ metrics: [], dates: [] }),
  aggregateDay: vi.fn(),
}));
vi.mock("../../lib/health/score", () => ({
  recomputeScoresForUser: vi.fn(async () => []),
}));

vi.mock("../../lib/health/wearable/oura", () => ({
  buildOuraAuthUrl: vi.fn(),
  exchangeOuraCode: vi.fn(),
  refreshToken: refreshOura,
  fetchOuraSamples,
  isOuraConfigured: () => true,
  OURA_GRANTED_PERMISSIONS: ["sleep_duration", "hrv", "resting_hr"],
}));

vi.mock("../../lib/health/wearable/whoop", () => ({
  buildWhoopAuthUrl: vi.fn(),
  exchangeWhoopCode: vi.fn(),
  refreshToken: refreshWhoop,
  fetchWhoopSamples,
  isWhoopConfigured: () => true,
  WHOOP_GRANTED_PERMISSIONS: ["sleep_duration", "hrv", "resting_hr"],
}));

// ---------------------------------------------------------------------------
// Import the router + the REAL error classes after mocks are registered
// ---------------------------------------------------------------------------

import wearableRouter from "../wearableOAuth";
import { WearableAuthError } from "../../lib/health/wearable/errors";

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

const USER_ID = "11111111-1111-1111-1111-111111111111";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    req.dbUser = { id: USER_ID } as Request["dbUser"];
    next();
  });
  app.use("/api/health", wearableRouter);
  return supertest(app);
}

function seedConnection(provider: "oura" | "whoop", opts: { expiresAt: Date }) {
  seed("health_connections", {
    id: globalThis.crypto.randomUUID(),
    userId: USER_ID,
    provider,
    status: "connected",
    accessTokenEncrypted: "stale-access",
    refreshTokenEncrypted: "stored-refresh",
    expiresAt: opts.expiresAt,
    grantedPermissions: ["sleep_duration", "hrv", "resting_hr"],
    lastSyncAt: new Date(Date.now() - 86_400_000),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

function connectionRow() {
  return all("health_connections").find((r) => r.userId === USER_ID)!;
}

const sample = { metricType: "hrv", value: 60, startTime: "2026-06-20T03:00:00.000Z" };
const future = () => new Date(Date.now() + 3_600_000);
const past = () => new Date(Date.now() - 3_600_000);

beforeEach(() => {
  resetStores();
  fetchOuraSamples.mockReset();
  fetchWhoopSamples.mockReset();
  refreshOura.mockReset();
  refreshWhoop.mockReset();
  writeAuditMock.mockClear();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("wearable-sync token refresh", () => {
  it("refreshes the token and retries once when the provider returns 401", async () => {
    seedConnection("oura", { expiresAt: future() }); // not proactively expired
    // First fetch is rejected with a 401, second (after refresh) succeeds.
    fetchOuraSamples
      .mockRejectedValueOnce(new WearableAuthError("oura"))
      .mockResolvedValueOnce([sample]);
    refreshOura.mockResolvedValueOnce({
      accessToken: "fresh-access",
      refreshToken: "fresh-refresh",
      expiresAt: future(),
    });

    const res = await buildApp().post("/api/health/wearable-sync").send({ provider: "oura" });

    expect(res.status).toBe(200);
    expect(res.body.provider).toBe("oura");
    // Refreshed exactly once, fetched twice (original + single retry).
    expect(refreshOura).toHaveBeenCalledTimes(1);
    expect(fetchOuraSamples).toHaveBeenCalledTimes(2);
    // Retry used the fresh access token.
    expect(fetchOuraSamples).toHaveBeenLastCalledWith("fresh-access", expect.any(String));
    // Fresh tokens were persisted and the connection stays connected.
    const row = connectionRow();
    expect(row.status).toBe("connected");
    expect(row.accessTokenEncrypted).toBe("fresh-access");
    expect(row.refreshTokenEncrypted).toBe("fresh-refresh");
  });

  it("proactively refreshes before fetching when the stored token is already expired", async () => {
    seedConnection("oura", { expiresAt: past() }); // already past expiry
    fetchOuraSamples.mockResolvedValueOnce([sample]); // succeeds on first (post-refresh) call
    refreshOura.mockResolvedValueOnce({
      accessToken: "fresh-access",
      refreshToken: "fresh-refresh",
      expiresAt: future(),
    });

    const res = await buildApp().post("/api/health/wearable-sync").send({ provider: "oura" });

    expect(res.status).toBe(200);
    expect(refreshOura).toHaveBeenCalledTimes(1);
    // No 401 round-trip needed: fetched exactly once, with the fresh token.
    expect(fetchOuraSamples).toHaveBeenCalledTimes(1);
    expect(fetchOuraSamples).toHaveBeenCalledWith("fresh-access", expect.any(String));
  });

  it("marks the connection expired and answers 409 when the refresh fails (revoked token)", async () => {
    seedConnection("oura", { expiresAt: future() });
    fetchOuraSamples.mockRejectedValue(new WearableAuthError("oura"));
    // Refresh fails — e.g. the user revoked access at the provider.
    refreshOura.mockRejectedValueOnce(new Error("invalid_grant"));

    const res = await buildApp().post("/api/health/wearable-sync").send({ provider: "oura" });

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      error: "connection_expired",
      message: "Verbindung abgelaufen — erneut verbinden",
      provider: "oura",
    });
    // No retry beyond the first fetch; the connection is flipped to expired.
    expect(fetchOuraSamples).toHaveBeenCalledTimes(1);
    expect(connectionRow().status).toBe("expired");
    // An audit entry records the expiry.
    expect(writeAuditMock).toHaveBeenCalledWith(USER_ID, "health_source_expired", "oura");
  });

  it("applies the same 401 → refresh → retry flow to WHOOP", async () => {
    seedConnection("whoop", { expiresAt: future() });
    fetchWhoopSamples
      .mockRejectedValueOnce(new WearableAuthError("whoop"))
      .mockResolvedValueOnce([sample]);
    refreshWhoop.mockResolvedValueOnce({
      accessToken: "fresh-access",
      refreshToken: "fresh-refresh",
      expiresAt: future(),
    });

    const res = await buildApp().post("/api/health/wearable-sync").send({ provider: "whoop" });

    expect(res.status).toBe(200);
    expect(refreshWhoop).toHaveBeenCalledTimes(1);
    expect(fetchWhoopSamples).toHaveBeenCalledTimes(2);
    expect(connectionRow().status).toBe("connected");
  });
});
