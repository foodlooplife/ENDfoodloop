/**
 * Regression test: reconnecting provider starts from a clean sync anchor.
 *
 * ## What this tests
 *
 * The disconnect handler sets `lastSyncAt = null` on the connection row so
 * that a reconnecting provider does NOT resume from stale history. The sync
 * handler must treat `lastSyncAt === null` as "no prior anchor — fetch the
 * full WEARABLE_BACKFILL_DAYS window" (currently 90 days).
 *
 * Specifically:
 *
 *   1. After disconnect → reconnect (lastSyncAt = null), the first call to
 *      POST /health/wearable-sync passes a `since` date that is approximately
 *      WEARABLE_BACKFILL_DAYS ago — NOT a recent timestamp.
 *
 *   2. When lastSyncAt has a value (normal incremental sync), `since` matches
 *      that stored timestamp.
 *
 *   3. The backfill constant (WEARABLE_BACKFILL_DAYS) is exactly 90 — callers
 *      can rely on this to size provider-side rate-limit budgets.
 *
 * ## Real vs. stubbed
 *
 * Real: the Express wearableOAuth router + /wearable-sync handler + the
 * WEARABLE_BACKFILL_DAYS constant.
 *
 * Stubbed: @workspace/db (in-memory store), drizzle-orm operators, token
 * encryption (identity), auth/consent (pass-through), the normalize/score
 * pipeline (no-op), and provider SDK functions (vi.fn() so each test can
 * assert which `since` argument was passed).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// In-memory store + fake drizzle db (vi.hoisted so visible in mock factories).
// ---------------------------------------------------------------------------

const { db, tables, resetStores, seed } = vi.hoisted(() => {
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
    rawHealthDataTable:      "raw_health_data",
    healthMetricsTable:      "health_metrics",
    healthConnectionsTable:  "health_connections",
    dailyHealthSummaryTable: "daily_health_summary",
    consentsTable:           "consents",
    recommendationsTable:    "recommendations",
    outcomeFeedbackTable:    "outcome_feedback",
  };
  const tables: Record<string, ReturnType<typeof makeTable>> = {};
  for (const k of Object.keys(tableNames)) tables[k] = makeTable(tableNames[k]);

  const evalCond = (cond: Cond | null | undefined, row: Row): boolean => {
    if (!cond) return true;
    switch (cond.op) {
      case "and": return cond.conds.every((c) => evalCond(c, row));
      case "or":  return cond.conds.some((c) => evalCond(c, row));
      case "eq":  return row[cond.col._name] === cond.val;
      case "ne":  return row[cond.col._name] !== cond.val;
      default:    return true;
    }
  };

  const project = (row: Row, projection?: Record<string, Col> | null): Row => {
    if (!projection) return { ...row };
    const out: Row = {};
    for (const k of Object.keys(projection)) out[k] = row[projection[k]._name];
    return out;
  };

  const makeSelect = (projection?: Record<string, Col>) => {
    const state: { tableName: string; where: Cond | null; limit: number | null } =
      { tableName: "", where: null, limit: null };
    const builder = {
      from(t: { __table: string }) { state.tableName = t.__table; return builder; },
      where(c: Cond) { state.where = c; return builder; },
      limit(n: number) { state.limit = n; return builder; },
      then(resolve: (v: Row[]) => void, reject: (e: unknown) => void) {
        try {
          let rows = store(state.tableName).filter((r) => evalCond(state.where, r));
          if (state.limit != null) rows = rows.slice(0, state.limit);
          resolve(rows.map((r) => project(r, projection)));
        } catch (e) { reject(e); }
      },
    };
    return builder;
  };

  const makeInsert = (t: { __table: string }) => {
    const state: { rows: Row[] } = { rows: [] };
    const builder = {
      values(v: Row | Row[]) { state.rows = Array.isArray(v) ? v : [v]; return builder; },
      onConflictDoUpdate(_cfg: unknown) { return builder; },
      onConflictDoNothing() {
        return {
          then(resolve: () => void) {
            for (const raw of state.rows) {
              const row: Row = { ...raw };
              if (row.id == null) row.id = globalThis.crypto.randomUUID();
              store(t.__table).push(row);
            }
            resolve();
          },
        };
      },
      then(resolve: (v: undefined) => void, reject: (e: unknown) => void) {
        try {
          for (const raw of state.rows) {
            const row: Row = { ...raw };
            if (row.id == null) row.id = globalThis.crypto.randomUUID();
            store(t.__table).push(row);
          }
          resolve(undefined);
        } catch (e) { reject(e); }
      },
    };
    return builder;
  };

  const makeUpdate = (t: { __table: string }) => {
    const state: { where: Cond | null; set: Row | null } = { where: null, set: null };
    const builder = {
      set(v: Row) { state.set = v; return builder; },
      where(c: Cond) { state.where = c; return builder; },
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
  };
});

// Controllable provider SDK fetch functions.
const { fetchOuraSamples } = vi.hoisted(() => ({
  fetchOuraSamples: vi.fn(async (_token: string, _since: string) => [] as unknown[]),
}));

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

vi.mock("@workspace/db", () => ({
  db,
  rawHealthDataTable:      tables.rawHealthDataTable,
  healthMetricsTable:      tables.healthMetricsTable,
  healthConnectionsTable:  tables.healthConnectionsTable,
  dailyHealthSummaryTable: tables.dailyHealthSummaryTable,
  consentsTable:           tables.consentsTable,
  recommendationsTable:    tables.recommendationsTable,
  outcomeFeedbackTable:    tables.outcomeFeedbackTable,
}));

vi.mock("drizzle-orm", () => ({
  and: (...conds: unknown[]) => ({ op: "and", conds: conds.filter(Boolean) }),
  or:  (...conds: unknown[]) => ({ op: "or",  conds: conds.filter(Boolean) }),
  eq:  (col: unknown, val: unknown) => ({ op: "eq", col, val }),
  ne:  (col: unknown, val: unknown) => ({ op: "ne", col, val }),
  gt:  (col: unknown, val: unknown) => ({ op: "gt", col, val }),
  gte: (col: unknown, val: unknown) => ({ op: "gte", col, val }),
  lt:  (col: unknown, val: unknown) => ({ op: "lt", col, val }),
  lte: (col: unknown, val: unknown) => ({ op: "lte", col, val }),
  desc: (col: unknown) => ({ op: "desc", col }),
  asc:  (col: unknown) => ({ op: "asc",  col }),
  sql: (s: unknown) => s,
}));

vi.mock("../../lib/auth", () => ({
  requireAuth: (_req: Request, _res: Response, next: NextFunction) => next(),
}));

vi.mock("../../lib/consent", () => ({
  requireConsent: () => (_req: Request, _res: Response, next: NextFunction) => next(),
  hasConsent: vi.fn(async () => true),
}));

vi.mock("../../lib/audit", () => ({
  writeAudit: vi.fn(async () => {}),
}));

// Identity token encryption — no real key needed in tests.
vi.mock("../../lib/health/wearable/tokenEncryption", () => ({
  encryptToken: (s: string) => s,
  decryptToken: (s: string) => s,
}));

// Normalize/score pipeline — no-op to keep tests focused.
vi.mock("../../lib/health/normalize", () => ({
  normalizeSamples: () => ({ metrics: [], dates: [] }),
  aggregateDay: vi.fn(),
  sampleDate: (s: { startTime: string }) => s.startTime.slice(0, 10),
}));
vi.mock("../../lib/health/score", () => ({
  recomputeScoresForUser: vi.fn(async () => []),
}));

// Mock demo generator (not needed for live path, but prevents import errors).
vi.mock("../../lib/health/wearable/demo", () => ({
  generateDemoSamples: vi.fn(() => []),
  isWearableProvider: () => true,
  wearableDisplayName: (p: string) => p,
}));
vi.mock("../../lib/health/wearable/cgm", () => ({
  generateCgmDemoSamples: vi.fn(() => []),
  buildDexcomAuthUrl: vi.fn(),
  exchangeDexcomCode: vi.fn(),
  refreshDexcomToken: vi.fn(),
  fetchDexcomSamples: vi.fn(async () => []),
  isDexcomConfigured: () => false,
  DEXCOM_GRANTED_PERMISSIONS: [],
}));

vi.mock("../../lib/health/wearable/oura", () => ({
  buildOuraAuthUrl: vi.fn(),
  exchangeOuraCode: vi.fn(),
  refreshToken: vi.fn(),
  fetchOuraSamples,
  isOuraConfigured: () => true,
  OURA_GRANTED_PERMISSIONS: ["sleep_duration", "hrv", "resting_hr"],
}));
vi.mock("../../lib/health/wearable/whoop", () => ({
  buildWhoopAuthUrl: vi.fn(),
  exchangeWhoopCode: vi.fn(),
  refreshToken: vi.fn(),
  fetchWhoopSamples: vi.fn(async () => []),
  isWhoopConfigured: () => false,
  WHOOP_GRANTED_PERMISSIONS: [],
}));
vi.mock("../../lib/health/wearable/garmin", () => ({
  buildGarminAuthUrl: vi.fn(),
  exchangeGarminCode: vi.fn(),
  refreshGarminToken: vi.fn(),
  fetchGarminSamples: vi.fn(async () => []),
  generateGarminPkce: vi.fn(() => ({ verifier: "v", challenge: "c" })),
  isGarminConfigured: () => false,
  GARMIN_GRANTED_PERMISSIONS: [],
}));
vi.mock("../../lib/health/wearable/fitbit", () => ({
  buildFitbitAuthUrl: vi.fn(),
  exchangeFitbitCode: vi.fn(),
  refreshFitbitToken: vi.fn(),
  fetchFitbitSamples: vi.fn(async () => []),
  isFitbitConfigured: () => false,
  FITBIT_GRANTED_PERMISSIONS: [],
}));

// ---------------------------------------------------------------------------
// Import router + constant AFTER mocks are registered
// ---------------------------------------------------------------------------

import wearableRouter from "../wearableOAuth";
import { WEARABLE_BACKFILL_DAYS } from "../wearableOAuth";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const USER_ID  = "anchor-user-0000-0000-000000000001";
const PROVIDER = "oura";
const CONN_ID  = "anchor-conn-0000-0000-000000000001";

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

/** Seed a health_connections row for the test user. */
function seedConnection(overrides: Record<string, unknown> = {}) {
  seed("health_connections", {
    id:                   CONN_ID,
    userId:               USER_ID,
    provider:             PROVIDER,
    status:               "connected",
    accessTokenEncrypted: "tok-access",
    refreshTokenEncrypted:"tok-refresh",
    expiresAt:            new Date(Date.now() + 3_600_000),
    lastSyncAt:           null,
    createdAt:            new Date(),
    updatedAt:            new Date(),
    ...overrides,
  });
}

beforeEach(() => {
  resetStores();
  vi.clearAllMocks();
  // Default: fetchOuraSamples returns empty list (no samples to import).
  fetchOuraSamples.mockResolvedValue([]);
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("WEARABLE_BACKFILL_DAYS constant", () => {
  it("is exactly 90", () => {
    expect(WEARABLE_BACKFILL_DAYS).toBe(90);
  });
});

describe("POST /health/wearable-sync — clean sync anchor after reconnect", () => {
  it("uses the full backfill window when lastSyncAt is null (first-ever connect)", async () => {
    seedConnection({ lastSyncAt: null });

    const before = Date.now();
    const res = await buildApp()
      .post("/api/health/wearable-sync")
      .send({ provider: PROVIDER });

    expect(res.status).toBe(200);
    expect(fetchOuraSamples).toHaveBeenCalledOnce();

    const [, since] = fetchOuraSamples.mock.calls[0] as [string, string];
    const sinceMs = new Date(since).getTime();

    // The `since` date must be approximately WEARABLE_BACKFILL_DAYS ago.
    // We allow ±5 seconds of clock drift from test execution time.
    const expectedMs = before - WEARABLE_BACKFILL_DAYS * 86_400_000;
    expect(sinceMs).toBeGreaterThanOrEqual(expectedMs - 5_000);
    expect(sinceMs).toBeLessThanOrEqual(expectedMs + 5_000);
  });

  it("uses the full backfill window after disconnect → reconnect (lastSyncAt cleared to null)", async () => {
    // Simulate: provider was previously synced, then disconnected (lastSyncAt = null)
    // and then reconnected. The connection row has status=connected but lastSyncAt=null.
    const staleTimestamp = new Date(Date.now() - 2 * 86_400_000); // 2 days ago
    seedConnection({ lastSyncAt: null, updatedAt: staleTimestamp });

    const before = Date.now();
    const res = await buildApp()
      .post("/api/health/wearable-sync")
      .send({ provider: PROVIDER });

    expect(res.status).toBe(200);
    expect(fetchOuraSamples).toHaveBeenCalledOnce();

    const [, since] = fetchOuraSamples.mock.calls[0] as [string, string];
    const sinceMs = new Date(since).getTime();

    const expectedMs = before - WEARABLE_BACKFILL_DAYS * 86_400_000;

    // Must NOT be the stale 2-day anchor; must reach back the full backfill window.
    const staleCutoffMs = Date.now() - 3 * 86_400_000; // anything older than 3d is "full window"
    expect(sinceMs).toBeLessThan(staleCutoffMs);

    // Must be within the expected 90-day window (±5 seconds).
    expect(sinceMs).toBeGreaterThanOrEqual(expectedMs - 5_000);
    expect(sinceMs).toBeLessThanOrEqual(expectedMs + 5_000);
  });

  it("uses lastSyncAt as the anchor for a normal incremental sync", async () => {
    // A normal sync: lastSyncAt is set from a previous successful sync.
    const lastSync = new Date(Date.now() - 6 * 3_600_000); // 6 hours ago
    seedConnection({ lastSyncAt: lastSync });

    const res = await buildApp()
      .post("/api/health/wearable-sync")
      .send({ provider: PROVIDER });

    expect(res.status).toBe(200);
    expect(fetchOuraSamples).toHaveBeenCalledOnce();

    const [, since] = fetchOuraSamples.mock.calls[0] as [string, string];

    // The `since` must be exactly the lastSyncAt value (within 1 second).
    expect(new Date(since).getTime()).toBeCloseTo(lastSync.getTime(), -3);
  });

  it("uses lastSyncAt for an incremental sync — NOT the backfill window", async () => {
    // Sanity check: lastSyncAt set to 1 day ago should yield a ~1 day window,
    // not the 90-day backfill.
    const lastSync = new Date(Date.now() - 86_400_000); // exactly 1 day ago
    seedConnection({ lastSyncAt: lastSync });

    await buildApp().post("/api/health/wearable-sync").send({ provider: PROVIDER });

    const [, since] = fetchOuraSamples.mock.calls[0] as [string, string];
    const sinceDays = (Date.now() - new Date(since).getTime()) / 86_400_000;

    // Should be ~1 day — definitely not 90 days.
    expect(sinceDays).toBeLessThan(2);
    expect(sinceDays).toBeGreaterThan(0.9);
  });

  it("returns 404 when provider is not connected", async () => {
    // No connection row seeded at all.
    const res = await buildApp()
      .post("/api/health/wearable-sync")
      .send({ provider: PROVIDER });

    expect(res.status).toBe(404);
    expect(fetchOuraSamples).not.toHaveBeenCalled();
  });

  it("returns 404 when provider connection status is disconnected", async () => {
    seedConnection({ status: "disconnected", lastSyncAt: null });

    const res = await buildApp()
      .post("/api/health/wearable-sync")
      .send({ provider: PROVIDER });

    expect(res.status).toBe(404);
    expect(fetchOuraSamples).not.toHaveBeenCalled();
  });
});
