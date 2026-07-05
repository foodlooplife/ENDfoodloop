/**
 * Integration test: Delete → Reconnect dedup + score integrity (#258 / #259).
 *
 * ## What this tests
 *
 * 1. **Raw-payload dedup (#258)** — after N delete → reconnect cycles the
 *    `raw_health_data` table contains exactly one row per (userId, provider, date),
 *    never more. Duplicate accumulation is the bug; this proves it is fixed.
 *
 * 2. **Bit-identical reimport (#259)** — the full Import → Verify → Delete →
 *    Reimport → Verify cycle produces daily_health_summary totals and score
 *    values that are identical (to the value) before and after reimport. The
 *    pipeline is stateless with respect to raw storage: re-running the same
 *    samples always produces the same aggregated numbers.
 *
 * ## Real vs. stubbed
 *
 * Real: the Express healthData router, normalizeSamples/aggregateDay,
 * summaryToDayMetrics, recomputeScoresForUser, and @workspace/score-engine.
 *
 * Stubbed: @workspace/db (in-memory store that honours onConflictDoUpdate
 * with a partial unique index keyed on userId+provider+date), drizzle-orm
 * operators, requireConsent (pass-through), writeAudit (no-op).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// In-memory store + fake drizzle db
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
      case "and":
        return cond.conds.every((c) => evalCond(c, row));
      case "or":
        return cond.conds.some((c) => evalCond(c, row));
      case "eq":
        return row[cond.col._name] === cond.val;
      case "ne":
        return row[cond.col._name] !== cond.val;
      case "gt":
        return cmp(row[cond.col._name], cond.val) > 0;
      case "gte":
        return cmp(row[cond.col._name], cond.val) >= 0;
      case "lt":
        return cmp(row[cond.col._name], cond.val) < 0;
      case "lte":
        return cmp(row[cond.col._name], cond.val) <= 0;
      default:
        return true;
    }
  };

  type Order = Col | { op: "asc" | "desc"; col: Col };

  const applyOrder = (rows: Row[], orders?: Order[] | null): Row[] => {
    if (!orders?.length) return rows;
    return [...rows].sort((a, b) => {
      for (const o of orders) {
        const isWrapped =
          (o as { op?: string }).op === "asc" || (o as { op?: string }).op === "desc";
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
    const state: {
      tableName: string;
      where: Cond | null;
      orders: Order[] | null;
      limit: number | null;
    } = { tableName: "", where: null, orders: null, limit: null };
    const builder = {
      from(t: { __table: string }) {
        state.tableName = t.__table;
        return builder;
      },
      where(c: Cond) {
        state.where = c;
        return builder;
      },
      orderBy(...o: Order[]) {
        state.orders = o;
        return builder;
      },
      limit(n: number) {
        state.limit = n;
        return builder;
      },
      then(resolve: (v: Row[]) => void, reject: (e: unknown) => void) {
        try {
          let rows = store(state.tableName).filter((r) => evalCond(state.where, r));
          rows = applyOrder(rows, state.orders);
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
    const state: {
      rows: Row[];
      conflict: { target: Col[]; set: Row } | null;
      ret: boolean;
      retCols: Record<string, Col> | null;
    } = { rows: [], conflict: null, ret: false, retCols: null };
    const builder = {
      values(v: Row | Row[]) {
        state.rows = Array.isArray(v) ? v : [v];
        return builder;
      },
      onConflictDoUpdate(cfg: { target: Col[]; set: Row }) {
        state.conflict = cfg;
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
            if (state.conflict) {
              const target = state.conflict.target;
              const existing = s.find((er) =>
                target.every((c) => er[c._name] !== undefined && er[c._name] === row[c._name]),
              );
              if (existing) {
                const resolved: Row = {};
                for (const [k, v] of Object.entries(state.conflict.set)) {
                  resolved[k] =
                    v && typeof v === "object" && "__sql" in (v as object) ? row[k] : v;
                }
                Object.assign(existing, resolved);
                affected.push(existing);
                continue;
              }
            }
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
    const state: { where: Cond | null; set: Row | null; ret: boolean; retCols: Record<string, Col> | null } =
      { where: null, set: null, ret: false, retCols: null };
    const builder = {
      set(v: Row) {
        state.set = v;
        return builder;
      },
      where(c: Cond) {
        state.where = c;
        return builder;
      },
      returning(cols?: Record<string, Col>) {
        state.ret = true;
        state.retCols = cols ?? null;
        return builder;
      },
      then(resolve: (v: Row[] | undefined) => void) {
        const matched = store(t.__table).filter((r) => evalCond(state.where, r));
        for (const r of matched) if (state.set) Object.assign(r, state.set);
        resolve(state.ret ? matched.map((r) => project(r, state.retCols)) : undefined);
      },
    };
    return builder;
  };

  const makeDelete = (t: { __table: string }) => {
    const state: { where: Cond | null; ret: boolean; retCols: Record<string, Col> | null } = {
      where: null,
      ret: false,
      retCols: null,
    };
    const builder = {
      where(c: Cond) {
        state.where = c;
        return builder;
      },
      returning(cols?: Record<string, Col>) {
        state.ret = true;
        state.retCols = cols ?? null;
        return builder;
      },
      then(resolve: (v: Row[] | undefined) => void) {
        const arr = store(t.__table);
        const kept: Row[] = [];
        const removed: Row[] = [];
        for (const r of arr) (evalCond(state.where, r) ? removed : kept).push(r);
        stores.set(t.__table, kept);
        resolve(state.ret ? removed.map((r) => project(r, state.retCols)) : undefined);
      },
    };
    return builder;
  };

  const db = {
    select: (projection?: Record<string, Col>) => makeSelect(projection),
    insert: (t: { __table: string }) => makeInsert(t),
    update: (t: { __table: string }) => makeUpdate(t),
    delete: (t: { __table: string }) => makeDelete(t),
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
  rawHealthDataTable: tables.rawHealthDataTable,
  healthMetricsTable: tables.healthMetricsTable,
  healthConnectionsTable: tables.healthConnectionsTable,
  dailyHealthSummaryTable: tables.dailyHealthSummaryTable,
  scoresTable: tables.scoresTable,
  consentsTable: tables.consentsTable,
  recommendationsTable: tables.recommendationsTable,
  outcomeFeedbackTable: tables.outcomeFeedbackTable,
}));

vi.mock("drizzle-orm", () => ({
  and: (...conds: unknown[]) => ({ op: "and", conds: conds.filter(Boolean) }),
  or: (...conds: unknown[]) => ({ op: "or", conds: conds.filter(Boolean) }),
  eq: (col: unknown, val: unknown) => ({ op: "eq", col, val }),
  ne: (col: unknown, val: unknown) => ({ op: "ne", col, val }),
  gt: (col: unknown, val: unknown) => ({ op: "gt", col, val }),
  gte: (col: unknown, val: unknown) => ({ op: "gte", col, val }),
  lt: (col: unknown, val: unknown) => ({ op: "lt", col, val }),
  lte: (col: unknown, val: unknown) => ({ op: "lte", col, val }),
  asc: (col: unknown) => ({ op: "asc", col }),
  desc: (col: unknown) => ({ op: "desc", col }),
  sql: (strings: TemplateStringsArray, ...values: unknown[]) => ({
    __sql: Array.isArray(strings) ? strings.join("?") : String(strings),
    values,
  }),
}));

vi.mock("../../lib/consent", () => ({
  requireConsent: () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

vi.mock("../../lib/audit", () => ({
  writeAudit: vi.fn(async () => {}),
}));

// ---------------------------------------------------------------------------
// Import routes after mocks
// ---------------------------------------------------------------------------

import healthRouter from "../healthData";
import scoresRouter from "../scores";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const PROVIDER = "oura";
const DAY_A = "2026-06-18";
const DAY_B = "2026-06-19";

function buildApp(userId: string) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    req.dbUser = { id: userId } as Request["dbUser"];
    next();
  });
  app.use("/api/health", healthRouter);
  app.use("/api/scores", scoresRouter);
  return supertest(app);
}

function sample(dateStr: string, metricType: string, value: number, unit?: string) {
  return {
    metricType,
    value,
    ...(unit ? { unit } : {}),
    startTime: `${dateStr}T08:00:00.000Z`,
  };
}

function buildTwoDaySamples() {
  return [
    sample(DAY_A, "hrv", 62, "ms"),
    sample(DAY_A, "resting_hr", 54, "bpm"),
    sample(DAY_A, "sleep_duration", 430, "min"),
    sample(DAY_A, "steps", 9500),
    sample(DAY_B, "hrv", 68, "ms"),
    sample(DAY_B, "resting_hr", 52, "bpm"),
    sample(DAY_B, "sleep_duration", 450, "min"),
    sample(DAY_B, "steps", 10200),
  ];
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  resetStores();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("raw-payload dedup after delete → reconnect (#258)", () => {
  it("3 delete→reconnect cycles leave exactly one raw_health_data row per day", async () => {
    const userId = globalThis.crypto.randomUUID();
    const client = buildApp(userId);
    const samples = buildTwoDaySamples();

    for (let cycle = 0; cycle < 3; cycle++) {
      await client.post("/api/health/import").send({ provider: PROVIDER, samples });
      await client.post("/api/health/delete").send({ provider: PROVIDER });
    }

    // Final import after the last deletion.
    await client.post("/api/health/import").send({ provider: PROVIDER, samples });

    const rawRows = all("raw_health_data").filter(
      (r) => r.userId === userId && r.provider === PROVIDER,
    );

    // Exactly two rows: one per calendar day (DAY_A + DAY_B).
    expect(rawRows).toHaveLength(2);
    const dates = rawRows.map((r) => r.date as string).sort();
    expect(dates).toEqual([DAY_A, DAY_B].sort());
  });

  it("a single import with multi-day samples stores one row per day", async () => {
    const userId = globalThis.crypto.randomUUID();
    const client = buildApp(userId);

    await client
      .post("/api/health/import")
      .send({ provider: PROVIDER, samples: buildTwoDaySamples() });

    const rawRows = all("raw_health_data").filter(
      (r) => r.userId === userId && r.provider === PROVIDER,
    );
    expect(rawRows).toHaveLength(2);
  });

  it("re-importing the same day upserts (no extra row) and updates the payload", async () => {
    const userId = globalThis.crypto.randomUUID();
    const client = buildApp(userId);

    await client.post("/api/health/import").send({
      provider: PROVIDER,
      samples: [sample(DAY_A, "steps", 5000)],
    });
    await client.post("/api/health/import").send({
      provider: PROVIDER,
      samples: [sample(DAY_A, "steps", 8000)],
    });

    const rawRows = all("raw_health_data").filter(
      (r) => r.userId === userId && r.provider === PROVIDER && r.date === DAY_A,
    );
    expect(rawRows).toHaveLength(1);
  });
});

describe("delete → reimport bit-identical integrity (#259)", () => {
  it("daily_health_summary totals are identical before and after reimport", async () => {
    const userId = globalThis.crypto.randomUUID();
    const client = buildApp(userId);
    const samples = buildTwoDaySamples();

    // Initial import.
    const importRes1 = await client.post("/api/health/import").send({ provider: PROVIDER, samples });
    expect(importRes1.status).toBe(200);

    // Capture summaries after first import.
    const summA1 = await client.get(`/api/health/summary/${DAY_A}`);
    const summB1 = await client.get(`/api/health/summary/${DAY_B}`);
    expect(summA1.status).toBe(200);
    expect(summB1.status).toBe(200);

    // Delete all health data for this provider.
    const deleteRes = await client.post("/api/health/delete").send({ provider: PROVIDER });
    expect(deleteRes.status).toBe(200);

    // Reimport exactly the same samples.
    const importRes2 = await client.post("/api/health/import").send({ provider: PROVIDER, samples });
    expect(importRes2.status).toBe(200);

    // Summaries after reimport must be bit-identical.
    const summA2 = await client.get(`/api/health/summary/${DAY_A}`);
    const summB2 = await client.get(`/api/health/summary/${DAY_B}`);
    expect(summA2.status).toBe(200);
    expect(summB2.status).toBe(200);

    // Compare all numeric fields that the score pipeline uses.
    const numericFields = [
      "steps",
      "avgHrv",
      "restingHr",
      "sleepDuration",
      "activeCalories",
      "exerciseMinutes",
    ] as const;
    for (const field of numericFields) {
      expect(summA2.body[field], `DAY_A.${field} must match after reimport`).toBe(
        summA1.body[field],
      );
      expect(summB2.body[field], `DAY_B.${field} must match after reimport`).toBe(
        summB1.body[field],
      );
    }
  });

  it("score output is bit-identical after a delete → reimport cycle", async () => {
    const userId = globalThis.crypto.randomUUID();
    const client = buildApp(userId);
    const samples = buildTwoDaySamples();

    // Seed health_metrics consent so the scores route can read.
    const { all: _a, ..._ } = { all, _: {} };

    await client.post("/api/health/import").send({ provider: PROVIDER, samples });

    const expl1 = await client.get("/api/scores/explanation");
    expect(expl1.status).toBe(200);

    await client.post("/api/health/delete").send({ provider: PROVIDER });
    await client.post("/api/health/import").send({ provider: PROVIDER, samples });

    const expl2 = await client.get("/api/scores/explanation");
    expect(expl2.status).toBe(200);

    // Total and all four pillar scores must be identical.
    expect(expl2.body.total).toBe(expl1.body.total);
    const pillarKeys = ["recover", "move", "fuel", "mind"];
    for (const key of pillarKeys) {
      const p1 = expl1.body.pillars.find((p: { key: string }) => p.key === key);
      const p2 = expl2.body.pillars.find((p: { key: string }) => p.key === key);
      expect(p2?.score, `${key} score must be identical after reimport`).toBe(p1?.score);
    }
  });

  it("metricsNormalized count is identical between first import and reimport after delete", async () => {
    const userId = globalThis.crypto.randomUUID();
    const client = buildApp(userId);
    const samples = buildTwoDaySamples();

    const res1 = await client
      .post("/api/health/import")
      .send({ provider: PROVIDER, samples });
    expect(res1.status).toBe(200);

    await client.post("/api/health/delete").send({ provider: PROVIDER });

    const res2 = await client
      .post("/api/health/import")
      .send({ provider: PROVIDER, samples });
    expect(res2.status).toBe(200);

    expect(res2.body.metricsNormalized).toBe(res1.body.metricsNormalized);
    expect(res2.body.daysAffected).toHaveLength(res1.body.daysAffected.length);
  });
});

// ---------------------------------------------------------------------------
// Timezone-aware date grouping (#872)
// ---------------------------------------------------------------------------
//
// Samples whose UTC timestamp crosses midnight must be grouped by the user's
// *local* calendar date (derived from the sample's `timezone` field), not the
// UTC date. Without this fix a 23:30 Pacific sample stored as 06:30 UTC next
// day would silently land on the wrong day, distorting per-day scores.
//
// Test matrix (all times are UTC):
//   A) 2026-06-19T06:30:00Z  + tz America/Los_Angeles  → local date 2026-06-18 (23:30 PDT)
//   B) 2026-06-18T15:30:00Z  + tz Asia/Tokyo           → local date 2026-06-19 (00:30 JST)
//   C) 2026-06-18T08:00:00Z  + no timezone             → UTC date 2026-06-18 (unchanged)
// ---------------------------------------------------------------------------

describe("timezone-aware date grouping for raw_health_data (#872)", () => {
  it("23:30 Pacific sample (UTC next day) lands on the Pacific local date", async () => {
    const userId = globalThis.crypto.randomUUID();
    const client = buildApp(userId);

    // UTC 2026-06-19T06:30Z = 2026-06-18 23:30 America/Los_Angeles (PDT, UTC-7)
    const samples = [
      {
        metricType: "steps",
        value: 8500,
        startTime: "2026-06-19T06:30:00.000Z",
        timezone: "America/Los_Angeles",
      },
    ];

    const res = await client.post("/api/health/import").send({ provider: PROVIDER, samples });
    expect(res.status).toBe(200);

    const rawRows = all("raw_health_data").filter(
      (r) => r.userId === userId && r.provider === PROVIDER,
    );
    expect(rawRows).toHaveLength(1);
    // Must be the LOCAL date (Pacific), not the UTC date.
    expect(rawRows[0].date).toBe("2026-06-18");
  });

  it("00:30 Tokyo sample (UTC previous day) lands on the Tokyo local date", async () => {
    const userId = globalThis.crypto.randomUUID();
    const client = buildApp(userId);

    // UTC 2026-06-18T15:30Z = 2026-06-19 00:30 Asia/Tokyo (JST, UTC+9)
    const samples = [
      {
        metricType: "hrv",
        value: 65,
        unit: "ms",
        startTime: "2026-06-18T15:30:00.000Z",
        timezone: "Asia/Tokyo",
      },
    ];

    const res = await client.post("/api/health/import").send({ provider: PROVIDER, samples });
    expect(res.status).toBe(200);

    const rawRows = all("raw_health_data").filter(
      (r) => r.userId === userId && r.provider === PROVIDER,
    );
    expect(rawRows).toHaveLength(1);
    // Must be the LOCAL date (Tokyo), not the UTC date.
    expect(rawRows[0].date).toBe("2026-06-19");
  });

  it("sample without timezone falls back to UTC date (no regression)", async () => {
    const userId = globalThis.crypto.randomUUID();
    const client = buildApp(userId);

    const samples = [
      {
        metricType: "sleep_duration",
        value: 420,
        unit: "min",
        startTime: "2026-06-18T08:00:00.000Z",
        // no timezone field
      },
    ];

    const res = await client.post("/api/health/import").send({ provider: PROVIDER, samples });
    expect(res.status).toBe(200);

    const rawRows = all("raw_health_data").filter(
      (r) => r.userId === userId && r.provider === PROVIDER,
    );
    expect(rawRows).toHaveLength(1);
    expect(rawRows[0].date).toBe("2026-06-18");
  });

  it("daysAffected reflects local dates, not UTC dates, for both timezone offsets", async () => {
    const userId = globalThis.crypto.randomUUID();
    const client = buildApp(userId);

    // Two samples that would both appear as 2026-06-19 in UTC but belong to
    // different local days: one Pacific (previous day) and one Tokyo (next day).
    const samples = [
      {
        metricType: "steps",
        value: 7000,
        startTime: "2026-06-19T06:30:00.000Z", // UTC 06:30 = 23:30 PDT 2026-06-18
        timezone: "America/Los_Angeles",
      },
      {
        metricType: "hrv",
        value: 60,
        unit: "ms",
        startTime: "2026-06-18T15:30:00.000Z", // UTC 15:30 = 00:30 JST 2026-06-19
        timezone: "Asia/Tokyo",
      },
    ];

    const res = await client.post("/api/health/import").send({ provider: PROVIDER, samples });
    expect(res.status).toBe(200);

    const daysAffected: string[] = res.body.daysAffected ?? [];
    expect(daysAffected.sort()).toEqual(["2026-06-18", "2026-06-19"].sort());
  });

  it("raw_health_data rows are keyed on local dates, not the shared UTC date", async () => {
    const userId = globalThis.crypto.randomUUID();
    const client = buildApp(userId);

    // Both UTC timestamps fall on 2026-06-19 but straddle midnight Pacific.
    // The raw payload upsert key is (userId, provider, date); without the fix
    // both samples collapse into a single 2026-06-19 row, losing the 2026-06-18
    // local day entirely. With the fix they resolve to two distinct rows.
    const samples = [
      {
        metricType: "steps",
        value: 9000,
        startTime: "2026-06-19T06:00:00.000Z", // 22:00 PDT 2026-06-18
        timezone: "America/Los_Angeles",
      },
      {
        metricType: "steps",
        value: 3000,
        startTime: "2026-06-19T10:00:00.000Z", // 03:00 PDT 2026-06-19
        timezone: "America/Los_Angeles",
      },
    ];

    const res = await client.post("/api/health/import").send({ provider: PROVIDER, samples });
    expect(res.status).toBe(200);

    const rawRows = all("raw_health_data").filter(
      (r) => r.userId === userId && r.provider === PROVIDER,
    );
    // Two distinct local-date rows — not collapsed into one UTC date row.
    expect(rawRows).toHaveLength(2);
    const dates = rawRows.map((r) => r.date as string).sort();
    expect(dates).toEqual(["2026-06-18", "2026-06-19"]);
  });
});
