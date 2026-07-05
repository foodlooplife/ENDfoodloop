/**
 * Integration test: wearable connect → import → recompute still moves the score.
 *
 * Goal
 * ----
 * The connect → import → normalize → aggregate → score-recompute pipeline spans
 * five layers. A regression in any one of them would silently produce a stale or
 * wrong score. This test drives the REAL server path end to end:
 *
 *   POST /api/health/import   (real route + real normalizeSamples/aggregateDay)
 *   GET  /api/health/summary/:date  (asserts day aggregation)
 *   GET  /api/scores/explanation     (asserts the recomputed score reflects the
 *                                     imported metrics)
 *
 * What is real vs. stubbed
 * ------------------------
 * Real: the Express routers, requireConsent (the consent gate genuinely runs and
 * is seeded), normalizeSamples + aggregateDay (lib/health/normalize), the score
 * pipeline (summaryToDayMetrics + recomputeScoresForUser + computeScoreResultForDate
 * in lib/health/score), and the deterministic @workspace/score-engine.
 *
 * Stubbed: only the storage layer. @workspace/db is replaced by a small in-memory
 * store and drizzle-orm's query operators (eq/and/gte/lt/desc/…) are replaced with
 * plain descriptor objects the store interprets. This exercises every real query
 * the routes make (filters, ordering, upserts, returning) without a live Postgres.
 *
 * Auth/audit: requireAuth is not mounted on these routers (the real app mounts it
 * upstream); the test sets req.dbUser directly. writeAudit is a no-op so we don't
 * need an audit-log table.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// In-memory store + fake drizzle db (vi.hoisted so it is available inside the
// vi.mock factory closures that run before module resolution).
// ---------------------------------------------------------------------------

const { db, tables, resetStores, seedConsent } = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  type Col = { _table: string; _name: string };
  type Cond =
    | { op: "and" | "or"; conds: Cond[] }
    | { op: "eq" | "ne" | "gt" | "gte" | "lt" | "lte"; col: Col; val: unknown };
  type Order = Col | { op: "asc" | "desc"; col: Col };

  const stores = new Map<string, Row[]>();
  const store = (name: string): Row[] => {
    if (!stores.has(name)) stores.set(name, []);
    return stores.get(name)!;
  };

  const makeTable = (name: string) =>
    new Proxy(
      { __table: name },
      {
        get(_target, prop) {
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

  const applyOrder = (rows: Row[], orders?: Order[] | null): Row[] => {
    if (!orders || !orders.length) return rows;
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
                target.every((c) => er[c._name] === row[c._name]),
              );
              if (existing) {
                const resolved: Row = {};
                for (const [k, v] of Object.entries(state.conflict.set)) {
                  // `sql\`excluded.<col>\`` always references the same column being
                  // set, so resolve it to the incoming row's value for that key.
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

  const resetStores = () => stores.clear();
  const seedConsent = (userId: string, consentType: string) => {
    store("consents").push({
      id: globalThis.crypto.randomUUID(),
      userId,
      consentType,
      status: "granted",
    });
  };

  return { db, tables, resetStores, seedConsent };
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
    __sql: strings.join("?"),
    values,
  }),
}));

vi.mock("../../lib/audit", () => ({
  writeAudit: vi.fn(async () => {}),
}));

// ---------------------------------------------------------------------------
// Import routes after all mocks are registered
// ---------------------------------------------------------------------------

import healthRouter from "../healthData";
import scoresRouter from "../scores";

// ---------------------------------------------------------------------------
// Test app factory
// ---------------------------------------------------------------------------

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

// A fixed, deterministic import day (in the past so it never collides with the
// real "today" rollover logic).
const DAY = "2026-06-20";

function sampleAt(metricType: string, value: number, unit?: string, hourUTC = 8) {
  return {
    metricType,
    value,
    ...(unit ? { unit } : {}),
    startTime: `${DAY}T${String(hourUTC).padStart(2, "0")}:00:00.000Z`,
  };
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

describe("wearable import → aggregate → score pipeline", () => {
  it("normalizes provider metric names, aggregates the day, and recomputes the score", async () => {
    const userId = globalThis.crypto.randomUUID();
    seedConsent(userId, "health_metrics");
    const client = buildApp(userId);

    // Provider-specific identifiers that must map onto the canonical vocabulary:
    // steps (sum), sleep_duration (h→min), hrv (avg), resting_hr (avg). Plus one
    // unknown metric that must be dropped (we never invent data).
    const importRes = await client.post("/api/health/import").send({
      provider: "apple_health",
      samples: [
        sampleAt("HKQuantityTypeIdentifierStepCount", 5000, undefined, 9),
        sampleAt("HKQuantityTypeIdentifierStepCount", 6200, undefined, 18),
        sampleAt("HKCategoryTypeIdentifierSleepAnalysis", 7.5, "h", 2),
        sampleAt("HKQuantityTypeIdentifierHeartRateVariabilitySDNN", 60, "ms", 3),
        sampleAt("HKQuantityTypeIdentifierHeartRateVariabilitySDNN", 80, "ms", 7),
        sampleAt("HKQuantityTypeIdentifierRestingHeartRate", 50, "bpm", 4),
        sampleAt("HKQuantityTypeIdentifierRestingHeartRate", 54, "bpm", 6),
        sampleAt("HKQuantityTypeIdentifierBloodAlcoholContent", 0.0, undefined, 12), // unknown → dropped
      ],
    });

    expect(importRes.status).toBe(200);
    expect(importRes.body).toMatchObject({
      provider: "apple_health",
      rawStored: 8,
      metricsNormalized: 7, // 8 posted, 1 unknown dropped
      daysAffected: [DAY],
      summariesUpserted: 1,
      scoresRecomputed: 1,
    });

    // Day aggregation: steps sum, sleep h→min, hrv avg, resting_hr avg.
    const summaryRes = await client.get(`/api/health/summary/${DAY}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.steps).toBe(11200); // 5000 + 6200
    expect(summaryRes.body.sleepDuration).toBe(450); // 7.5 h → 450 min
    expect(summaryRes.body.avgHrv).toBe(70); // (60 + 80) / 2
    expect(summaryRes.body.restingHr).toBe(52); // (50 + 54) / 2

    // Score recompute reflects the import.
    const explRes = await client.get("/api/scores/explanation");
    expect(explRes.status).toBe(200);
    expect(explRes.body.total).toBeGreaterThan(0);
    expect(explRes.body.total).toBeLessThanOrEqual(100);
    expect(explRes.body.pillars).toHaveLength(4);

    const weightSum = explRes.body.pillars.reduce(
      (acc: number, p: { weight: number }) => acc + p.weight,
      0,
    );
    expect(weightSum).toBeCloseTo(1, 5);

    const keys = explRes.body.pillars.map((p: { key: string }) => p.key).sort();
    expect(keys).toEqual(["fuel", "mind", "move", "recover"]);
  });

  it("a strong-recovery import scores higher than a weak-recovery import (metrics genuinely move the score)", async () => {
    // Strong day: high HRV, low resting HR, long sleep, good step count.
    const strongUser = globalThis.crypto.randomUUID();
    seedConsent(strongUser, "health_metrics");
    const strongClient = buildApp(strongUser);
    await strongClient.post("/api/health/import").send({
      provider: "oura",
      samples: [
        sampleAt("hrv", 95, "ms"),
        sampleAt("resting_heart_rate", 46, "bpm"),
        sampleAt("sleep_duration", 480, "min"),
        sampleAt("steps", 12000),
      ],
    });
    const strongExpl = await strongClient.get("/api/scores/explanation");
    expect(strongExpl.status).toBe(200);

    // Weak day: low HRV, high resting HR, short sleep, few steps.
    const weakUser = globalThis.crypto.randomUUID();
    seedConsent(weakUser, "health_metrics");
    const weakClient = buildApp(weakUser);
    await weakClient.post("/api/health/import").send({
      provider: "oura",
      samples: [
        sampleAt("hrv", 28, "ms"),
        sampleAt("resting_heart_rate", 74, "bpm"),
        sampleAt("sleep_duration", 300, "min"),
        sampleAt("steps", 1500),
      ],
    });
    const weakExpl = await weakClient.get("/api/scores/explanation");
    expect(weakExpl.status).toBe(200);

    // The whole pipeline must let the imported metrics move the score.
    expect(strongExpl.body.total).toBeGreaterThan(weakExpl.body.total);

    const recover = (body: { pillars: { key: string; score: number }[] }) =>
      body.pillars.find((p) => p.key === "recover")!.score;
    expect(recover(strongExpl.body)).toBeGreaterThan(recover(weakExpl.body));
  });

  it("blocks import without the health_metrics consent (the gate genuinely runs)", async () => {
    const userId = globalThis.crypto.randomUUID();
    // No consent seeded.
    const client = buildApp(userId);
    const res = await client.post("/api/health/import").send({
      provider: "apple_health",
      samples: [sampleAt("steps", 5000)],
    });
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: "consent_required" });
  });

  it("import-summary reports per-provider sample counts and a per-metric-type breakdown", async () => {
    const userId = globalThis.crypto.randomUUID();
    seedConsent(userId, "health_metrics");
    const client = buildApp(userId);

    await client.post("/api/health/import").send({
      provider: "oura",
      samples: [
        sampleAt("steps", 5000, undefined, 9),
        sampleAt("steps", 6200, undefined, 18),
        sampleAt("hrv", 60, "ms", 3),
        sampleAt("hrv", 80, "ms", 7),
        sampleAt("resting_heart_rate", 50, "bpm", 4),
      ],
    });

    const res = await client.get("/api/health/import-summary");
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);

    const entry = res.body[0];
    expect(entry.provider).toBe("oura");
    expect(entry.sampleCount).toBe(5);
    expect(new Date(entry.lastSampleAt).toISOString()).toBe(`${DAY}T18:00:00.000Z`);
    expect(new Date(entry.firstSampleAt).toISOString()).toBe(`${DAY}T03:00:00.000Z`);

    const byType = Object.fromEntries(
      entry.metricTypes.map((t: { metricType: string }) => [t.metricType, t]),
    );
    expect(byType.steps.count).toBe(2);
    expect(byType.hrv.count).toBe(2);
    expect(byType.resting_hr.count).toBe(1);
    // Latest sample wins for the displayed value (steps at 18:00 = 6200).
    expect(byType.steps.lastValue).toBe(6200);
    expect(byType.hrv.unit).toBe("ms");
    // Breakdown is ordered by descending count.
    expect(entry.metricTypes[0].count).toBeGreaterThanOrEqual(
      entry.metricTypes[entry.metricTypes.length - 1].count,
    );
  });

  it("import-summary requires the health_metrics consent", async () => {
    const userId = globalThis.crypto.randomUUID();
    const client = buildApp(userId);
    const res = await client.get("/api/health/import-summary");
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: "consent_required" });
  });

  it("explanation reflects the latest imported day and re-importing the same day re-aggregates without duplicating", async () => {
    const userId = globalThis.crypto.randomUUID();
    seedConsent(userId, "health_metrics");
    const client = buildApp(userId);

    await client.post("/api/health/import").send({
      provider: "apple_health",
      samples: [sampleAt("steps", 4000, undefined, 9)],
    });

    // Re-import the same day with more steps; aggregation should sum across both
    // imports (metrics accumulate), and there must still be exactly one summary.
    const second = await client.post("/api/health/import").send({
      provider: "apple_health",
      samples: [sampleAt("steps", 3500, undefined, 18)],
    });
    expect(second.status).toBe(200);
    expect(second.body.summariesUpserted).toBe(1);

    const summaryRes = await client.get(`/api/health/summary/${DAY}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.steps).toBe(7500); // 4000 + 3500 across both imports

    const explRes = await client.get("/api/scores/explanation");
    expect(explRes.status).toBe(200);
    expect(new Date(explRes.body.date).toISOString().slice(0, 10)).toBe(DAY);
  });
});
