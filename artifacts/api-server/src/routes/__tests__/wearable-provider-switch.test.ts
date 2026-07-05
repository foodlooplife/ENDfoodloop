/**
 * Regression test: provider disconnect purges stale data and recomputes scores.
 *
 * ## What this tests
 *
 * When a user disconnects a wearable provider (POST /health/disconnect), the
 * pipeline must:
 *
 *   1. Mark the health_connections row as status="disconnected" and clear
 *      lastSyncAt (so a reconnect starts from a clean anchor).
 *   2. Delete all health_metrics rows for that (userId, provider) so they no
 *      longer feed the daily aggregate.
 *   3. Delete all raw_health_data rows for that (userId, provider).
 *   4. Re-aggregate the affected days from whatever metrics remain (e.g. a
 *      second provider still connected).
 *   5. Recompute scores for those days so the new score reflects only active
 *      providers.
 *
 * The critical regression scenario ("provider switch") is:
 *   - User has Oura data imported → scores reflect Oura metrics.
 *   - User disconnects Oura and connects WHOOP.
 *   - Scores must reflect only WHOOP metrics, not a blend of both.
 *
 * ## Real vs. stubbed
 *
 * Real: the Express healthData router, normalizeSamples/aggregateDay,
 * summaryToDayMetrics, and the deterministic @workspace/score-engine.
 *
 * Stubbed: @workspace/db (in-memory), drizzle-orm operators, requireAuth /
 * requireConsent (pass-through), writeAudit (no-op).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// In-memory store + fake drizzle db
// ---------------------------------------------------------------------------

const { db, tables, resetStores, seed, all } = vi.hoisted(() => {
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
              if (existing) {
                const resolved: Row = {};
                for (const [k, v] of Object.entries(state.conflict.set)) {
                  resolved[k] = v && typeof v === "object" && "__sql" in (v as object) ? row[k] : v;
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
          resolve(state.ret ? affected.map((r) => project(r, null)) : undefined);
        } catch (e) { reject(e); }
      },
    };
    return builder;
  };

  const makeUpdate = (t: { __table: string }) => {
    const state: { where: Cond | null; patch: Row | null; ret: boolean } = { where: null, patch: null, ret: false };
    const builder = {
      set(v: Row) { state.patch = v; return builder; },
      where(c: Cond) { state.where = c; return builder; },
      returning() { state.ret = true; return builder; },
      then(resolve: (v: Row[] | undefined) => void) {
        const matched = store(t.__table).filter((r) => evalCond(state.where, r));
        for (const r of matched) if (state.patch) Object.assign(r, state.patch);
        resolve(state.ret ? matched.map((r) => ({ ...r })) : undefined);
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
    seed: (tableName: string, row: Row) =>
      store(tableName).push({ id: globalThis.crypto.randomUUID(), createdAt: new Date(), ...row }),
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
  sql:  (strings: TemplateStringsArray, ...values: unknown[]) => ({ __sql: strings.join("?"), values }),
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

import healthDataRouter, { PENDING_PROVIDER_SWITCH_TTL_MS } from "../healthData";

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

const USER_ID = "a0000001-0000-4000-a000-000000000001";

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

function seedConnection(provider: string, status = "connected") {
  seed("health_connections", {
    userId: USER_ID,
    provider,
    status,
    lastSyncAt: new Date(),
    grantedPermissions: ["hrv"],
    updatedAt: new Date(),
  });
}

function seedMetric(provider: string, date: Date, metricType = "hrv", value = 65) {
  seed("health_metrics", {
    userId: USER_ID,
    provider,
    metricType,
    value,
    unit: "ms",
    startTime: date,
    endTime: date,
  });
}

function seedRaw(provider: string, date: Date) {
  seed("raw_health_data", {
    userId: USER_ID,
    provider,
    date: date.toISOString().slice(0, 10),
    rawPayloadJson: [{ value: 65 }],
    receivedAt: date,
  });
}

const DAY = new Date("2026-06-20T12:00:00.000Z");

beforeEach(() => {
  resetStores();
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("provider disconnect — stale data purge (#870)", () => {
  it("marks the connection as disconnected and clears lastSyncAt", async () => {
    seedConnection("oura");

    const res = await buildApp().post("/api/health/disconnect").send({ provider: "oura" });

    expect(res.status).toBe(200);
    const conn = all("health_connections").find((r) => r.provider === "oura");
    expect(conn?.status).toBe("disconnected");
    expect(conn?.lastSyncAt).toBeNull();
  });

  it("returns 404 when no connection exists for the provider", async () => {
    const res = await buildApp().post("/api/health/disconnect").send({ provider: "oura" });
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: "not_connected" });
  });

  it("removes all health_metrics rows for the disconnected provider", async () => {
    seedConnection("oura");
    seedMetric("oura", DAY);
    seedMetric("oura", new Date("2026-06-19T12:00:00.000Z"));
    seedMetric("whoop", DAY);

    await buildApp().post("/api/health/disconnect").send({ provider: "oura" });

    const remaining = all("health_metrics");
    expect(remaining.filter((r) => r.provider === "oura")).toHaveLength(0);
    expect(remaining.filter((r) => r.provider === "whoop")).toHaveLength(1);
  });

  it("removes all raw_health_data rows for the disconnected provider", async () => {
    seedConnection("oura");
    seedRaw("oura", DAY);
    seedRaw("oura", new Date("2026-06-19T12:00:00.000Z"));
    seedRaw("whoop", DAY);

    await buildApp().post("/api/health/disconnect").send({ provider: "oura" });

    const remaining = all("raw_health_data");
    expect(remaining.filter((r) => r.provider === "oura")).toHaveLength(0);
    expect(remaining.filter((r) => r.provider === "whoop")).toHaveLength(1);
  });

  it("does not touch data belonging to other users", async () => {
    const OTHER = "other-user-id-0000-0000-000000000002";
    seedConnection("oura");
    seedMetric("oura", DAY);
    seed("health_metrics", {
      userId: OTHER,
      provider: "oura",
      metricType: "hrv",
      value: 70,
      unit: "ms",
      startTime: DAY,
      endTime: DAY,
    });

    await buildApp().post("/api/health/disconnect").send({ provider: "oura" });

    const remaining = all("health_metrics");
    expect(remaining.filter((r) => r.userId === USER_ID && r.provider === "oura")).toHaveLength(0);
    expect(remaining.filter((r) => r.userId === OTHER && r.provider === "oura")).toHaveLength(1);
  });

  it("recomputes scores after disconnecting — at least one score row written", async () => {
    seedConnection("oura");
    seedMetric("oura", DAY, "hrv", 75);
    seed("daily_health_summary", {
      userId: USER_ID,
      date: "2026-06-20",
      avgHrv: 75,
      steps: 10000,
      exerciseMinutes: 45,
      sleepDuration: 450,
      restingHr: 52,
    });

    const res = await buildApp().post("/api/health/disconnect").send({ provider: "oura" });

    expect(res.status).toBe(200);
    const scores = all("scores").filter((r) => r.userId === USER_ID);
    expect(scores.length).toBeGreaterThanOrEqual(1);
    for (const s of scores) {
      expect(typeof s.biologicalScore).toBe("number");
      expect(s.biologicalScore as number).toBeGreaterThanOrEqual(0);
      expect(s.biologicalScore as number).toBeLessThanOrEqual(100);
    }
  });

  it("disconnect with no prior data is idempotent — returns 200, no data left", async () => {
    seedConnection("oura");

    const res = await buildApp().post("/api/health/disconnect").send({ provider: "oura" });

    expect(res.status).toBe(200);
    expect(all("health_metrics").filter((r) => r.provider === "oura")).toHaveLength(0);
    expect(all("raw_health_data").filter((r) => r.provider === "oura")).toHaveLength(0);
  });

  it("GET /connections reflects status=disconnected immediately after disconnect", async () => {
    seedConnection("oura");
    const client = buildApp();

    // Before disconnect: the provider row must appear as "connected".
    const before = await client.get("/api/health/connections");
    expect(before.status).toBe(200);
    const beforeOura = (before.body as { provider: string; status: string }[]).find(
      (r) => r.provider === "oura",
    );
    expect(beforeOura?.status).toBe("connected");

    // Disconnect via the API.
    const disconnectRes = await client.post("/api/health/disconnect").send({ provider: "oura" });
    expect(disconnectRes.status).toBe(200);

    // Immediately after disconnect: GET /connections must return status="disconnected"
    // so the Connect UI can hide the active-state chip and show a reconnect CTA.
    const after = await client.get("/api/health/connections");
    expect(after.status).toBe(200);
    const afterOura = (after.body as { provider: string; status: string }[]).find(
      (r) => r.provider === "oura",
    );
    expect(afterOura?.status).toBe("disconnected");
  });

  it("GET /connections only shows disconnected for the disconnected provider — other providers stay connected", async () => {
    seedConnection("oura");
    seedConnection("whoop");
    const client = buildApp();

    await client.post("/api/health/disconnect").send({ provider: "oura" });

    const res = await client.get("/api/health/connections");
    expect(res.status).toBe(200);
    const body = res.body as { provider: string; status: string }[];
    const oura = body.find((r) => r.provider === "oura");
    const whoop = body.find((r) => r.provider === "whoop");
    expect(oura?.status).toBe("disconnected");
    expect(whoop?.status).toBe("connected");
  });

  it("GET /connections returns an empty array — not a 404 — when the user has no connections", async () => {
    const res = await buildApp().get("/api/health/connections");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect((res.body as unknown[]).length).toBe(0);
  });

  it("GET /connections includes pendingProviderSwitch=true after a disconnect (regression: field was stripped by the response schema)", async () => {
    seedConnection("oura");
    const client = buildApp();

    // Sanity: the flag actually got set in the store by the disconnect route.
    await client.post("/api/health/disconnect").send({ provider: "oura" });
    const stored = all("health_connections").find((r) => r.provider === "oura");
    expect(stored?.pendingProviderSwitch).toBe(true);

    // Core regression: the field must survive ListHealthConnectionsResponse.parse
    // and arrive in the API response — previously it was silently stripped
    // because it was missing from the OpenAPI HealthConnection schema, so the
    // app could never show its "syncing" state after a provider switch.
    const res = await client.get("/api/health/connections");
    expect(res.status).toBe(200);
    const oura = (res.body as { provider: string; pendingProviderSwitch?: boolean }[]).find(
      (r) => r.provider === "oura",
    );
    expect(oura).toBeDefined();
    expect(Object.prototype.hasOwnProperty.call(oura, "pendingProviderSwitch")).toBe(true);
    expect(oura?.pendingProviderSwitch).toBe(true);
  });

  it("GET /connections reports pendingProviderSwitch=false again after reconnecting via /connect", async () => {
    seedConnection("oura");
    const client = buildApp();

    await client.post("/api/health/disconnect").send({ provider: "oura" });
    const reconnect = await client.post("/api/health/connect").send({ provider: "oura" });
    expect(reconnect.status).toBe(200);

    const res = await client.get("/api/health/connections");
    const oura = (res.body as { provider: string; pendingProviderSwitch?: boolean; status: string }[]).find(
      (r) => r.provider === "oura",
    );
    expect(oura?.status).toBe("connected");
    expect(oura?.pendingProviderSwitch).toBe(false);
  });

  it("provider switch end-to-end: flag is true during the migration gap and cleared on ALL connections once the new provider imports", async () => {
    // Phase 1 — Oura connected, then disconnected → migration gap begins.
    seedConnection("oura");
    const client = buildApp();
    await client.post("/api/health/disconnect").send({ provider: "oura" });

    // During the gap the app must be able to see the flag via GET /connections
    // (this is what useServerScore's pendingProviderSwitch and the Home
    // "SYNC LÄUFT" badge key off).
    const during = await client.get("/api/health/connections");
    const gapConns = during.body as { provider: string; pendingProviderSwitch?: boolean }[];
    expect(gapConns.some((c) => c.pendingProviderSwitch === true)).toBe(true);

    // Phase 2 — WHOOP connects and delivers its first import.
    seedConnection("whoop");
    const importRes = await client.post("/api/health/import").send({
      provider: "whoop",
      samples: [
        { metricType: "hrv", value: 55, unit: "ms", startTime: "2026-06-20T02:00:00.000Z", endTime: "2026-06-20T03:00:00.000Z" },
      ],
    });
    expect(importRes.status).toBe(200);

    // The gap is over: the flag must be cleared on ALL connections — including
    // the disconnected Oura row where it was originally set.
    const after = await client.get("/api/health/connections");
    const conns = after.body as { provider: string; pendingProviderSwitch?: boolean }[];
    expect(conns.some((c) => c.pendingProviderSwitch === true)).toBe(false);
    const oura = conns.find((c) => c.provider === "oura");
    expect(oura?.pendingProviderSwitch).toBe(false);
  });

  it("an import with zero normalized metrics does NOT end the migration gap", async () => {
    seedConnection("oura");
    const client = buildApp();
    await client.post("/api/health/disconnect").send({ provider: "oura" });

    seedConnection("whoop");
    // Empty import — no real data arrived, so the score is still in the gap.
    await client.post("/api/health/import").send({ provider: "whoop", samples: [] });

    const res = await client.get("/api/health/connections");
    const oura = (res.body as { provider: string; pendingProviderSwitch?: boolean }[]).find(
      (r) => r.provider === "oura",
    );
    expect(oura?.pendingProviderSwitch).toBe(true);
  });

  it("provider switch: scores after WHOOP connect do not include Oura data", async () => {
    // Phase 1 — Oura connected and data imported via /import.
    seedConnection("oura");
    const client = buildApp();

    await client.post("/api/health/import").send({
      provider: "oura",
      samples: [
        { metricType: "hrv",   value: 90, unit: "ms",  startTime: "2026-06-20T02:00:00.000Z", endTime: "2026-06-20T03:00:00.000Z" },
        { metricType: "steps", value: 12000,            startTime: "2026-06-20T08:00:00.000Z", endTime: "2026-06-20T09:00:00.000Z" },
      ],
    });

    const ouraMetricsBefore = all("health_metrics").filter((r) => r.provider === "oura");
    expect(ouraMetricsBefore.length).toBeGreaterThan(0);

    // Phase 2 — user disconnects Oura.
    const disconnectRes = await client.post("/api/health/disconnect").send({ provider: "oura" });
    expect(disconnectRes.status).toBe(200);

    // Oura data must be gone.
    expect(all("health_metrics").filter((r) => r.provider === "oura")).toHaveLength(0);
    expect(all("raw_health_data").filter((r) => r.provider === "oura")).toHaveLength(0);

    // Phase 3 — WHOOP connected with modest metrics.
    seedConnection("whoop");
    await client.post("/api/health/import").send({
      provider: "whoop",
      samples: [
        { metricType: "hrv",   value: 45, unit: "ms", startTime: "2026-06-20T02:00:00.000Z", endTime: "2026-06-20T03:00:00.000Z" },
        { metricType: "steps", value: 3000,            startTime: "2026-06-20T08:00:00.000Z", endTime: "2026-06-20T09:00:00.000Z" },
      ],
    });

    // Only WHOOP metrics should be present.
    expect(all("health_metrics").filter((r) => r.provider === "oura")).toHaveLength(0);
    expect(all("health_metrics").filter((r) => r.provider === "whoop")).toHaveLength(2);

    // The daily summary must reflect WHOOP's lower HRV, not Oura's high value.
    const summary = all("daily_health_summary").find(
      (r) => r.userId === USER_ID && r.date === "2026-06-20",
    );
    expect(summary).toBeDefined();
    expect(summary!.avgHrv as number).toBeLessThan(90);
  });
});

describe("pendingProviderSwitch expiry — abandoned switch does not hang forever (#987)", () => {
  /** Rewind a connection's updatedAt so its migration gap looks `ageMs` old. */
  function ageConnection(provider: string, ageMs: number) {
    const row = all("health_connections").find((r) => r.provider === provider);
    expect(row).toBeDefined();
    row!.updatedAt = new Date(Date.now() - ageMs);
  }

  it("keeps pendingProviderSwitch=true while the disconnect is younger than the TTL", async () => {
    seedConnection("oura");
    const client = buildApp();
    await client.post("/api/health/disconnect").send({ provider: "oura" });

    // Just inside the TTL — the migration gap is still plausible.
    ageConnection("oura", PENDING_PROVIDER_SWITCH_TTL_MS - 60_000);

    const res = await client.get("/api/health/connections");
    expect(res.status).toBe(200);
    const oura = (res.body as { provider: string; pendingProviderSwitch?: boolean }[]).find(
      (r) => r.provider === "oura",
    );
    expect(oura?.pendingProviderSwitch).toBe(true);
  });

  it("clears pendingProviderSwitch once the disconnect is older than the TTL — user never connected a new provider", async () => {
    seedConnection("oura");
    const client = buildApp();
    await client.post("/api/health/disconnect").send({ provider: "oura" });

    // The user walked away: no /connect, no /import, no /sync, no OAuth
    // callback ever cleared the flag. After the TTL the switch counts as
    // abandoned.
    ageConnection("oura", PENDING_PROVIDER_SWITCH_TTL_MS + 60_000);

    const res = await client.get("/api/health/connections");
    expect(res.status).toBe(200);
    const oura = (res.body as { provider: string; pendingProviderSwitch?: boolean; status: string }[]).find(
      (r) => r.provider === "oura",
    );
    // The response no longer reports a pending switch → Home leaves the
    // "SYNC LÄUFT" state and shows the regular demo/server score again.
    expect(oura?.pendingProviderSwitch).toBe(false);
    // The connection itself stays disconnected — expiry only ends the gap.
    expect(oura?.status).toBe("disconnected");
    // And the flag is actually cleared in the store, not just in the response.
    const stored = all("health_connections").find((r) => r.provider === "oura");
    expect(stored?.pendingProviderSwitch).toBe(false);
  });

  it("expiry is per-user: another user's fresh migration gap is untouched", async () => {
    const OTHER = "b0000002-0000-4000-a000-000000000002";
    seedConnection("oura");
    seed("health_connections", {
      userId: OTHER,
      provider: "whoop",
      status: "disconnected",
      lastSyncAt: null,
      pendingProviderSwitch: true,
      updatedAt: new Date(Date.now() - PENDING_PROVIDER_SWITCH_TTL_MS - 60_000),
    });
    const client = buildApp();
    await client.post("/api/health/disconnect").send({ provider: "oura" });
    ageConnection("oura", PENDING_PROVIDER_SWITCH_TTL_MS + 60_000);

    await client.get("/api/health/connections");

    // Our user's stale flag is cleared…
    const mine = all("health_connections").find(
      (r) => r.userId === USER_ID && r.provider === "oura",
    );
    expect(mine?.pendingProviderSwitch).toBe(false);
    // …but the other user's row was not touched by our request.
    const theirs = all("health_connections").find((r) => r.userId === OTHER);
    expect(theirs?.pendingProviderSwitch).toBe(true);
  });

  it("expiry does not clear the flag on a connection where the gap is still fresh, even if another row is stale", async () => {
    seedConnection("oura");
    seedConnection("whoop");
    const client = buildApp();
    await client.post("/api/health/disconnect").send({ provider: "oura" });
    await client.post("/api/health/disconnect").send({ provider: "whoop" });

    // Oura's gap is stale, WHOOP's disconnect just happened.
    ageConnection("oura", PENDING_PROVIDER_SWITCH_TTL_MS + 60_000);

    const res = await client.get("/api/health/connections");
    const body = res.body as { provider: string; pendingProviderSwitch?: boolean }[];
    expect(body.find((r) => r.provider === "oura")?.pendingProviderSwitch).toBe(false);
    expect(body.find((r) => r.provider === "whoop")?.pendingProviderSwitch).toBe(true);
  });

  it("a real provider switch still works after an expired gap — reconnect + import behave normally", async () => {
    seedConnection("oura");
    const client = buildApp();
    await client.post("/api/health/disconnect").send({ provider: "oura" });
    ageConnection("oura", PENDING_PROVIDER_SWITCH_TTL_MS + 60_000);

    // Expiry fires.
    await client.get("/api/health/connections");

    // Much later the user does connect WHOOP after all.
    seedConnection("whoop");
    await client.post("/api/health/import").send({
      provider: "whoop",
      samples: [
        { metricType: "hrv", value: 55, unit: "ms", startTime: "2026-06-20T02:00:00.000Z", endTime: "2026-06-20T03:00:00.000Z" },
      ],
    });

    const res = await client.get("/api/health/connections");
    const conns = res.body as { provider: string; status: string; pendingProviderSwitch?: boolean }[];
    expect(conns.some((c) => c.pendingProviderSwitch === true)).toBe(false);
    expect(conns.find((c) => c.provider === "whoop")?.status).toBe("connected");
  });
});
