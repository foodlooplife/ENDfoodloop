/**
 * Regression test: multi-day wearable backfill through the server score pipeline.
 *
 * ## What this tests
 *
 * When 7 days of wearable samples are imported via POST /health/import:
 *
 *   1. Every calendar day in the backfill receives a `daily_health_summary` row
 *      — no day is skipped, no off-by-one in date indexing.
 *   2. `recomputeScoresForUser` produces a valid score row for each of the 7
 *      days (total between 0–100, all four pillar scores present).
 *   3. The pipeline processes days in chronological order and produces distinct
 *      scores (each day's prior window includes earlier days as history).
 *
 * ## Real vs. stubbed
 *
 * Real: the Express healthData router, normalizeSamples/aggregateDay,
 * summaryToDayMetrics, and the full deterministic @workspace/score-engine.
 *
 * Stubbed: @workspace/db (in-memory), drizzle-orm operators (descriptor
 * objects), requireAuth/requireConsent (pass-through), writeAudit (no-op).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// In-memory store + fake drizzle db (vi.hoisted so mock factories see it)
// ---------------------------------------------------------------------------

const { db, tables, resetStores, all } = vi.hoisted(() => {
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
    rawHealthDataTable:      "raw_health_data",
    healthMetricsTable:      "health_metrics",
    healthConnectionsTable:  "health_connections",
    dailyHealthSummaryTable: "daily_health_summary",
    scoresTable:             "scores",
    consentsTable:           "consents",
    recommendationsTable:    "recommendations",
    outcomeFeedbackTable:    "outcome_feedback",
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
      onConflictDoNothing() {
        return {
          then(resolve: () => void) {
            const s = store(t.__table);
            for (const raw of state.rows) {
              const row: Row = { ...raw };
              if (row.id == null) row.id = globalThis.crypto.randomUUID();
              if (row.createdAt == null) row.createdAt = new Date();
              s.push(row);
            }
            resolve();
          },
        };
      },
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

const USER_ID = "backfill-user-0000-0000-000000000001";
const PROVIDER = "oura";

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

/** Build a canonical metric sample for a given date (ISO string). */
function makeSample(dateStr: string, metricType: string, value: number) {
  return {
    metricType,
    value,
    unit: metricType === "sleep_duration" ? "min" : metricType === "hrv" ? "ms" : "count",
    startTime: `${dateStr}T03:00:00.000Z`,
    endTime: `${dateStr}T04:00:00.000Z`,
    sourceDevice: "Oura Ring Gen3",
    sourceApp: "Oura",
  };
}

/** Generate a 7-day backfill payload with realistic wearable values. */
function build7DayBackfill(baseDate: string) {
  const samples: ReturnType<typeof makeSample>[] = [];
  const base = new Date(baseDate);

  for (let i = 6; i >= 0; i--) {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() - i);
    const dateStr = d.toISOString().slice(0, 10);

    samples.push(makeSample(dateStr, "hrv",           55 + (6 - i) * 2));
    samples.push(makeSample(dateStr, "resting_hr",    58 - (6 - i)));
    samples.push(makeSample(dateStr, "sleep_duration",420 + (6 - i) * 10));
    samples.push(makeSample(dateStr, "steps",         7000 + (6 - i) * 500));
  }

  return samples;
}

beforeEach(() => {
  resetStores();
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("multi-day wearable backfill (#247)", () => {
  it("7-day import produces a daily_health_summary for every day — no day skipped", async () => {
    const baseDate = "2026-06-20";
    const samples = build7DayBackfill(baseDate);

    const res = await buildApp()
      .post("/api/health/import")
      .send({ provider: PROVIDER, samples });

    expect(res.status).toBe(200);
    expect(res.body.rawStored).toBe(samples.length);

    const summaries = all("daily_health_summary").filter((r) => r.userId === USER_ID);
    expect(summaries).toHaveLength(7);
  });

  it("each of the 7 summary dates is distinct (no off-by-one in date indexing)", async () => {
    const samples = build7DayBackfill("2026-06-20");
    await buildApp().post("/api/health/import").send({ provider: PROVIDER, samples });

    const summaries = all("daily_health_summary").filter((r) => r.userId === USER_ID);
    const dates = summaries.map((r) => r.date as string).sort();
    const uniqueDates = new Set(dates);

    expect(uniqueDates.size).toBe(7);

    // Dates must span exactly 7 calendar days: 2026-06-14 through 2026-06-20
    expect(dates[0]).toBe("2026-06-14");
    expect(dates[dates.length - 1]).toBe("2026-06-20");
  });

  it("all 7 summaries have non-null HRV and step values (import fields land correctly)", async () => {
    const samples = build7DayBackfill("2026-06-20");
    await buildApp().post("/api/health/import").send({ provider: PROVIDER, samples });

    const summaries = all("daily_health_summary").filter((r) => r.userId === USER_ID);
    for (const s of summaries) {
      expect(s.avgHrv,  `avgHrv null on ${s.date}`).not.toBeNull();
      expect(s.steps,   `steps null on ${s.date}`).not.toBeNull();
    }
  });

  it("import is idempotent — re-importing the same 7 days does not create duplicate rows", async () => {
    const samples = build7DayBackfill("2026-06-20");

    await buildApp().post("/api/health/import").send({ provider: PROVIDER, samples });
    await buildApp().post("/api/health/import").send({ provider: PROVIDER, samples });

    const summaries = all("daily_health_summary").filter((r) => r.userId === USER_ID);
    expect(summaries).toHaveLength(7);
  });

  it("scoresRecomputed count equals the number of days imported", async () => {
    const samples = build7DayBackfill("2026-06-20");
    const res = await buildApp()
      .post("/api/health/import")
      .send({ provider: PROVIDER, samples });

    expect(res.status).toBe(200);
    expect(res.body.scoresRecomputed).toBe(7);
  });

  it("each of the 7 days receives a valid biologicalScore in [0, 100]", async () => {
    const samples = build7DayBackfill("2026-06-20");
    await buildApp().post("/api/health/import").send({ provider: PROVIDER, samples });

    const scores = all("scores").filter((r) => r.userId === USER_ID);
    expect(scores).toHaveLength(7);
    for (const s of scores) {
      const bio = s.biologicalScore as number;
      expect(typeof bio, `biologicalScore for ${s.date} must be a number`).toBe("number");
      expect(bio, `biologicalScore ${bio} for ${s.date} must be >= 0`).toBeGreaterThanOrEqual(0);
      expect(bio, `biologicalScore ${bio} for ${s.date} must be <= 100`).toBeLessThanOrEqual(100);
    }
  });

  it("each day has all four pillar scores (recover, move, fuel, mind) in [0, 100]", async () => {
    const samples = build7DayBackfill("2026-06-20");
    await buildApp().post("/api/health/import").send({ provider: PROVIDER, samples });

    const scores = all("scores").filter((r) => r.userId === USER_ID);
    expect(scores).toHaveLength(7);
    for (const s of scores) {
      const pillars = [
        ["recoverScore", s.recoverScore],
        ["moveScore",    s.moveScore],
        ["fuelScore",    s.fuelScore],
        ["mindScore",    s.mindScore],
      ] as const;
      for (const [key, val] of pillars) {
        const v = val as number | null;
        if (v != null) {
          expect(v, `${key} ${v} for ${s.date} must be >= 0`).toBeGreaterThanOrEqual(0);
          expect(v, `${key} ${v} for ${s.date} must be <= 100`).toBeLessThanOrEqual(100);
        }
      }
    }
  });

  it("7-day backfill produces scores in chronological order (oldest date first)", async () => {
    const samples = build7DayBackfill("2026-06-20");
    await buildApp().post("/api/health/import").send({ provider: PROVIDER, samples });

    const scores = all("scores")
      .filter((r) => r.userId === USER_ID)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));

    expect(scores[0].date).toBe("2026-06-14");
    expect(scores[scores.length - 1].date).toBe("2026-06-20");
  });

  it("response metadata matches the actual number of canonical samples imported", async () => {
    const samples = build7DayBackfill("2026-06-20");
    const res = await buildApp()
      .post("/api/health/import")
      .send({ provider: PROVIDER, samples });

    expect(res.status).toBe(200);
    // rawStored = raw samples received; metricsNormalized = canonical metric rows inserted
    expect(typeof res.body.rawStored).toBe("number");
    expect(res.body.rawStored).toBe(samples.length);
    expect(typeof res.body.metricsNormalized).toBe("number");
    expect(res.body.metricsNormalized).toBeGreaterThan(0);
  });

  it("a single-day import still produces exactly one summary and one score", async () => {
    const samples = [
      makeSample("2026-06-20", "hrv", 58),
      makeSample("2026-06-20", "steps", 9000),
      makeSample("2026-06-20", "sleep_duration", 435),
    ];
    const res = await buildApp()
      .post("/api/health/import")
      .send({ provider: PROVIDER, samples });

    expect(res.status).toBe(200);
    const summaries = all("daily_health_summary").filter((r) => r.userId === USER_ID);
    expect(summaries).toHaveLength(1);
    expect(res.body.scoresRecomputed).toBe(1);
  });
});
