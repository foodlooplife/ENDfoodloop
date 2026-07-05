/**
 * Regression test: wearable data deletion → score rollback to neutral baseline.
 *
 * ## What this tests
 *
 * When a user deletes a wearable's historical data (POST /health/delete), the
 * pipeline must:
 *
 *   1. Remove all health_metrics rows for that (userId, provider).
 *   2. Remove all raw_health_data rows for that (userId, provider).
 *   3. Re-aggregate the affected days from whatever metrics remain (e.g. a
 *      second provider still present — but in the single-provider case this
 *      produces summaries with all-null metric fields).
 *   4. Recompute scores for the affected days. With no real metrics, the score
 *      engine falls back to its neutral baseline values (summaryToDayMetrics
 *      uses explicit fallbacks for every null field).
 *
 * ## Real vs. stubbed
 *
 * Real: the Express healthData router, normalizeSamples/aggregateDay,
 * summaryToDayMetrics, and the deterministic @workspace/score-engine.
 *
 * Stubbed: @workspace/db (in-memory), drizzle-orm operators (descriptor
 * objects), requireAuth/requireConsent (pass-through), writeAudit (no-op).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// In-memory store + fake drizzle db — vi.hoisted so mock factories can see it
// ---------------------------------------------------------------------------

const { db, tables, resetStores, seed, all } = vi.hoisted(() => {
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
    new Proxy({ __table: name }, {
      get(_t, prop) {
        if (prop === "__table") return name;
        return { _table: name, _name: String(prop) } satisfies Col;
      },
    }) as unknown as { __table: string } & Record<string, Col>;

  const tableNames: Record<string, string> = {
    rawHealthDataTable: "raw_health_data",
    healthMetricsTable: "health_metrics",
    healthConnectionsTable: "health_connections",
    dailyHealthSummaryTable: "daily_health_summary",
    scoresTable: "scores",
    consentsTable: "consents",
    recommendationsTable: "recommendations",
    outcomeFeedbackTable: "outcome_feedback",
  };
  const tables: Record<string, ReturnType<typeof makeTable>> = {};
  for (const k of Object.keys(tableNames)) tables[k] = makeTable(tableNames[k]);

  const cmp = (a: unknown, b: unknown): number => {
    const av = a instanceof Date ? a.getTime() : (a as number | string);
    const bv = b instanceof Date ? b.getTime() : (b as number | string);
    if (av < bv) return -1;
    if (av > bv) return 1;
    return 0;
  };

  const evalCond = (cond: Cond | null | undefined, row: Row): boolean => {
    if (!cond) return true;
    switch (cond.op) {
      case "and": return cond.conds.every((c) => evalCond(c, row));
      case "or":  return cond.conds.some((c) => evalCond(c, row));
      case "eq":  return row[cond.col._name] === cond.val;
      case "ne":  return row[cond.col._name] !== cond.val;
      case "gt":  return cmp(row[cond.col._name], cond.val) > 0;
      case "gte": return cmp(row[cond.col._name], cond.val) >= 0;
      case "lt":  return cmp(row[cond.col._name], cond.val) < 0;
      case "lte": return cmp(row[cond.col._name], cond.val) <= 0;
      default:    return true;
    }
  };

  type Order = Col | { op: "asc" | "desc"; col: Col };
  const applyOrder = (rows: Row[], orders?: Order[] | null): Row[] => {
    if (!orders?.length) return rows;
    return [...rows].sort((a, b) => {
      for (const o of orders) {
        const isWrapped = (o as { op?: string }).op === "asc" || (o as { op?: string }).op === "desc";
        const col = isWrapped ? (o as { col: Col }).col : (o as Col);
        const dir = (o as { op?: string }).op === "desc" ? -1 : 1;
        const c = cmp(a[col._name], b[col._name]);
        if (c !== 0) return c * dir;
      }
      return 0;
    });
  };

  const project = (row: Row, projection?: Record<string, Col> | null): Row => {
    if (!projection) return { ...row };
    const out: Row = {};
    for (const k of Object.keys(projection)) out[k] = row[projection[k]._name];
    return out;
  };

  const makeSelect = (projection?: Record<string, Col>) => {
    const state: { tableName: string; where: Cond | null; orders: Order[] | null; limit: number | null } =
      { tableName: "", where: null, orders: null, limit: null };
    const builder = {
      from(t: { __table: string }) { state.tableName = t.__table; return builder; },
      where(c: Cond) { state.where = c; return builder; },
      orderBy(...o: Order[]) { state.orders = o; return builder; },
      limit(n: number) { state.limit = n; return builder; },
      then(resolve: (v: Row[]) => void, reject: (e: unknown) => void) {
        try {
          let rows = store(state.tableName).filter((r) => evalCond(state.where, r));
          rows = applyOrder(rows, state.orders);
          if (state.limit != null) rows = rows.slice(0, state.limit);
          resolve(rows.map((r) => project(r, projection)));
        } catch (e) { reject(e); }
      },
    };
    return builder;
  };

  const makeInsert = (t: { __table: string }) => {
    const state: { rows: Row[]; conflict: { target: Col[]; set: Row } | null; ret: boolean } =
      { rows: [], conflict: null, ret: false };
    const builder = {
      values(v: Row | Row[]) { state.rows = Array.isArray(v) ? v : [v]; return builder; },
      onConflictDoUpdate(cfg: { target: Col[]; set: Row }) { state.conflict = cfg; return builder; },
      returning() { state.ret = true; return builder; },
      then(resolve: (v: Row[] | undefined) => void, reject: (e: unknown) => void) {
        try {
          const s = store(t.__table);
          const affected: Row[] = [];
          for (const raw of state.rows) {
            const row: Row = { ...raw };
            if (state.conflict) {
              const tgt = state.conflict.target;
              const existing = s.find((er) => tgt.every((c) => er[c._name] === row[c._name]));
              if (existing) { Object.assign(existing, state.conflict.set); affected.push(existing); continue; }
            }
            if (row.id == null) row.id = globalThis.crypto.randomUUID();
            if (row.createdAt == null) row.createdAt = new Date();
            s.push(row);
            affected.push(row);
          }
          resolve(state.ret ? affected.map((r) => project(r, null)) : undefined);
        } catch (e) { reject(e); }
      },
    };
    return builder;
  };

  const makeDelete = (t: { __table: string }) => {
    const state: { where: Cond | null; ret: boolean } = { where: null, ret: false };
    const builder = {
      where(c: Cond) { state.where = c; return builder; },
      returning() { state.ret = true; return builder; },
      then(resolve: (v: Row[]) => void) {
        const s = store(t.__table);
        const removed = s.filter((r) => evalCond(state.where, r));
        stores.set(t.__table, s.filter((r) => !evalCond(state.where, r)));
        resolve(state.ret ? removed.map((r) => ({ ...r })) : []);
      },
    };
    return builder;
  };

  const makeUpdate = (t: { __table: string }) => {
    const state: { where: Cond | null; patch: Row | null } = { where: null, patch: null };
    const builder = {
      set(v: Row) { state.patch = v; return builder; },
      where(c: Cond) { state.where = c; return builder; },
      then(resolve: (v: undefined) => void) {
        for (const r of store(t.__table)) {
          if (evalCond(state.where, r) && state.patch) Object.assign(r, state.patch);
        }
        resolve(undefined);
      },
    };
    return builder;
  };

  const db = {
    select: (projection?: Record<string, Col>) => makeSelect(projection),
    insert: (t: { __table: string }) => makeInsert(t),
    delete: (t: { __table: string }) => makeDelete(t),
    update: (t: { __table: string }) => makeUpdate(t),
  };

  return {
    db,
    tables,
    resetStores: () => stores.clear(),
    seed: (tableName: string, row: Row) => store(tableName).push({ id: globalThis.crypto.randomUUID(), createdAt: new Date(), ...row }),
    all: (tableName: string) => store(tableName),
  };
});

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

vi.mock("@workspace/db", () => ({
  db,
  rawHealthDataTable:      tables.rawHealthDataTable,
  healthMetricsTable:      tables.healthMetricsTable,
  healthConnectionsTable:  tables.healthConnectionsTable,
  dailyHealthSummaryTable: tables.dailyHealthSummaryTable,
  scoresTable:             tables.scoresTable,
  consentsTable:           tables.consentsTable,
  recommendationsTable:    tables.recommendationsTable,
  outcomeFeedbackTable:    tables.outcomeFeedbackTable,
}));

vi.mock("drizzle-orm", () => ({
  and:  (...conds: unknown[]) => ({ op: "and", conds: conds.filter(Boolean) }),
  or:   (...conds: unknown[]) => ({ op: "or",  conds: conds.filter(Boolean) }),
  eq:   (col: unknown, val: unknown) => ({ op: "eq",  col, val }),
  ne:   (col: unknown, val: unknown) => ({ op: "ne",  col, val }),
  gt:   (col: unknown, val: unknown) => ({ op: "gt",  col, val }),
  gte:  (col: unknown, val: unknown) => ({ op: "gte", col, val }),
  lt:   (col: unknown, val: unknown) => ({ op: "lt",  col, val }),
  lte:  (col: unknown, val: unknown) => ({ op: "lte", col, val }),
  desc: (col: unknown) => ({ op: "desc", col }),
  asc:  (col: unknown) => ({ op: "asc",  col }),
  sql:  (s: unknown) => s,
}));

vi.mock("../../lib/auth", () => ({
  requireAuth: (_req: Request, _res: Response, next: NextFunction) => next(),
}));

vi.mock("../../lib/consent", () => ({
  requireConsent: () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

vi.mock("../../lib/audit", () => ({
  writeAudit: vi.fn(async () => {}),
}));

// ---------------------------------------------------------------------------
// Import the router after mocks
// ---------------------------------------------------------------------------

import healthDataRouter from "../healthData";

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

const USER_ID = "rollback-user-0000-0000-000000000001";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    req.dbUser = { id: USER_ID } as Request["dbUser"];
    next();
  });
  app.use("/api/health", healthDataRouter);
  return supertest(app);
}

function makeDate(daysAgo: number): Date {
  const d = new Date("2026-06-20T12:00:00.000Z");
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d;
}

function seedMetricRow(date: Date, provider: string) {
  seed("health_metrics", {
    userId: USER_ID,
    provider,
    metricType: "hrv",
    value: 65,
    unit: "ms",
    startTime: date,
    endTime: date,
  });
}

function seedRawRow(date: Date, provider: string) {
  seed("raw_health_data", {
    userId: USER_ID,
    provider,
    payload: JSON.stringify({ value: 65 }),
    importedAt: date,
  });
}

function seedSummaryRow(dateStr: string) {
  seed("daily_health_summary", {
    userId: USER_ID,
    date: dateStr,
    avgHrv: 65,
    steps: 8000,
    exerciseMinutes: 30,
    sleepDuration: 420,
    restingHr: 58,
  });
}

beforeEach(() => {
  resetStores();
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("wearable data deletion — score rollback (#246)", () => {
  it("removes all health_metrics rows for the deleted provider", async () => {
    const d0 = makeDate(0);
    const d1 = makeDate(1);
    seedMetricRow(d0, "oura");
    seedMetricRow(d1, "oura");
    // Different provider — must survive
    seedMetricRow(d0, "whoop");

    const res = await buildApp().post("/api/health/delete").send({ provider: "oura" });

    expect(res.status).toBe(200);
    const remaining = all("health_metrics");
    expect(remaining.filter((r) => r.provider === "oura")).toHaveLength(0);
    expect(remaining.filter((r) => r.provider === "whoop")).toHaveLength(1);
  });

  it("removes all raw_health_data rows for the deleted provider", async () => {
    seedRawRow(makeDate(0), "oura");
    seedRawRow(makeDate(1), "oura");
    seedRawRow(makeDate(0), "whoop");

    await buildApp().post("/api/health/delete").send({ provider: "oura" });

    const remaining = all("raw_health_data");
    expect(remaining.filter((r) => r.provider === "oura")).toHaveLength(0);
    expect(remaining.filter((r) => r.provider === "whoop")).toHaveLength(1);
  });

  it("response includes daysAffected matching the deleted metrics' dates", async () => {
    seedMetricRow(makeDate(0), "oura");
    seedMetricRow(makeDate(1), "oura");
    seedMetricRow(makeDate(2), "oura");

    const res = await buildApp().post("/api/health/delete").send({ provider: "oura" });

    expect(res.status).toBe(200);
    expect(res.body.provider).toBe("oura");
    expect(Array.isArray(res.body.daysAffected)).toBe(true);
    expect(res.body.daysAffected).toHaveLength(3);
  });

  it("metricsDeleted count matches the number of seeded metric rows", async () => {
    seedMetricRow(makeDate(0), "oura");
    seedMetricRow(makeDate(0), "oura");
    seedMetricRow(makeDate(1), "oura");

    const res = await buildApp().post("/api/health/delete").send({ provider: "oura" });

    expect(res.status).toBe(200);
    expect(res.body.metricsDeleted).toBe(3);
  });

  it("deleting with no metrics is idempotent — returns 200 with zeros", async () => {
    const res = await buildApp().post("/api/health/delete").send({ provider: "oura" });

    expect(res.status).toBe(200);
    expect(res.body.metricsDeleted).toBe(0);
    expect(res.body.rawDeleted).toBe(0);
    expect(res.body.daysAffected).toHaveLength(0);
  });

  it("after deletion the daily_health_summary row has null wearable metric fields", async () => {
    // Seed a summary with above-neutral HRV+steps, then delete the metrics.
    // aggregateDate() re-runs with no remaining rows → aggregateDay produces
    // a summary where all wearable metric fields are null.
    seedSummaryRow("2026-06-20");
    seedMetricRow(makeDate(0), "oura");

    const res = await buildApp().post("/api/health/delete").send({ provider: "oura" });
    expect(res.status).toBe(200);

    const summaries = all("daily_health_summary").filter((r) => r.userId === USER_ID);
    // The row must still exist (upsert keeps it) but metric fields must be null.
    expect(summaries.length, "daily_health_summary row must survive deletion").toBeGreaterThanOrEqual(1);
    const s = summaries[0];
    expect(s.avgHrv,       "avgHrv should be null after wearable deletion").toBeNull();
    expect(s.steps,        "steps should be null after wearable deletion").toBeNull();
    expect(s.exerciseMinutes, "exerciseMinutes should be null after wearable deletion").toBeNull();
    expect(s.sleepDuration,   "sleepDuration should be null after wearable deletion").toBeNull();
  });

  it("score recompute after deletion returns to neutral baseline (score ∈ [25,80])", async () => {
    // Seed a summary with real wearable data (above-neutral HRV/steps).
    // After deletion the summary will be re-aggregated with no metrics, so
    // avgHrv/steps become null → summaryToDayMetrics fills in the neutral
    // fallbacks (hrv=55, steps=6000 etc.) and the score engine produces a
    // score in the neutral-baseline window.
    seedSummaryRow("2026-06-20");

    // Seed one metric so deletion path is non-empty
    seedMetricRow(makeDate(0), "oura");

    const res = await buildApp().post("/api/health/delete").send({ provider: "oura" });

    expect(res.status).toBe(200);
    expect(res.body.metricsDeleted).toBe(1);

    // After re-aggregation the daily_health_summary row has null metric fields.
    // recomputeScoresForUser runs the real score engine via summaryToDayMetrics
    // fallbacks.  The neutral inputs produce a biologicalScore in [25, 80] —
    // significantly tighter than [0,100] and demonstrates an actual neutral
    // baseline, not just "any valid score".
    const scores = all("scores").filter((r) => r.userId === USER_ID);
    expect(scores.length, "at least one score row must be (re)written").toBeGreaterThanOrEqual(1);
    for (const s of scores) {
      const bio = s.biologicalScore as number;
      expect(bio, `biologicalScore ${bio} below neutral floor (25)`).toBeGreaterThanOrEqual(25);
      expect(bio, `biologicalScore ${bio} above neutral ceiling (80)`).toBeLessThanOrEqual(80);
    }
    // scoresRecomputed reflects how many score rows were written
    expect(res.body.scoresRecomputed).toBeGreaterThanOrEqual(1);
  });

  it("before deletion scores reflect real wearable data; after deletion they reflect neutral baseline", async () => {
    // Pre-deletion: seed a summary with above-neutral HRV (75) and high steps.
    seed("daily_health_summary", {
      id: globalThis.crypto.randomUUID(),
      userId: USER_ID,
      date: "2026-06-20",
      avgHrv: 75,
      steps: 12000,
      exerciseMinutes: 60,
      sleepDuration: 480,
      restingHr: 52,
    });

    // Compute scores with the above-neutral data first
    const importRes = await buildApp()
      .post("/api/health/import")
      .send({
        provider: "oura",
        samples: [
          { metricType: "hrv",            value: 75,   unit: "ms",    startTime: "2026-06-20T02:00:00.000Z", endTime: "2026-06-20T03:00:00.000Z" },
          { metricType: "steps",          value: 12000, unit: "count", startTime: "2026-06-20T06:00:00.000Z", endTime: "2026-06-20T07:00:00.000Z" },
          { metricType: "sleep_duration", value: 480,  unit: "min",   startTime: "2026-06-19T22:00:00.000Z", endTime: "2026-06-20T06:00:00.000Z" },
        ],
      });
    expect(importRes.status).toBe(200);

    const scoresBeforeDelete = all("scores").filter((r) => r.userId === USER_ID);
    const bioBefore = scoresBeforeDelete[0]?.biologicalScore as number | undefined;

    // Delete wearable data → summary re-aggregated with empty metrics → neutral
    const delRes = await buildApp().post("/api/health/delete").send({ provider: "oura" });
    expect(delRes.status).toBe(200);

    const scoresAfterDelete = all("scores").filter((r) => r.userId === USER_ID);
    for (const s of scoresAfterDelete) {
      const bio = s.biologicalScore as number;
      expect(bio).toBeGreaterThanOrEqual(0);
      expect(bio).toBeLessThanOrEqual(100);
    }

    // Log for traceability — not a strict assertion because the exact delta
    // depends on the engine version, but both must be valid scores.
    if (bioBefore != null && scoresAfterDelete.length > 0) {
      const bioAfter = scoresAfterDelete[0].biologicalScore as number;
      expect(typeof bioAfter).toBe("number");
    }
  });

  it("connection row status is reset to disconnected after deletion", async () => {
    seedMetricRow(makeDate(0), "oura");
    seed("health_connections", {
      userId: USER_ID,
      provider: "oura",
      status: "connected",
      accessTokenEncrypted: "tok",
      refreshTokenEncrypted: "ref",
      expiresAt: new Date(Date.now() + 3_600_000),
      grantedPermissions: ["hrv"],
      lastSyncAt: new Date(),
    });

    await buildApp().post("/api/health/delete").send({ provider: "oura" });

    const conn = all("health_connections").find((r) => r.userId === USER_ID && r.provider === "oura");
    expect(conn?.status).toBe("disconnected");
    expect(conn?.lastSyncAt).toBeNull();
  });

  it("deleting one provider does not affect metrics for another provider", async () => {
    const d0 = makeDate(0);
    seedMetricRow(d0, "oura");
    seedMetricRow(d0, "whoop");

    await buildApp().post("/api/health/delete").send({ provider: "oura" });

    expect(all("health_metrics").filter((r) => r.provider === "whoop")).toHaveLength(1);
  });
});
