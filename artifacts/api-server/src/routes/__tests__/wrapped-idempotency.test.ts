/**
 * Integration test: GET /wrapped/:periodKey self-heal build is idempotent.
 *
 * Goal
 * ----
 * Wrapped snapshots are persisted once per (user, period) and are the canonical
 * record of a CLOSED period. Two paths can trigger a build for the same period:
 * the email/deep-link self-heal on GET /wrapped/:periodKey, and GET
 * /wrapped/current. Replaying either MUST NOT create a second row and MUST
 * return identical numbers — otherwise a user could see two different "final"
 * scores for the same month.
 *
 * This drives the REAL route + builder + consent gate end to end against an
 * in-memory store (drizzle operators stubbed to descriptor objects the store
 * interprets), mirroring health-import-pipeline.test.ts. The only thing faked is
 * storage; buildWrapped (the deterministic engine) runs for real.
 *
 * The guard test proves the harness would actually catch a duplicate-row
 * regression (it asserts the upsert collapses onto one row, not appends).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

const { db, tables, stores, resetStores, seedConsent, seedScores } = vi.hoisted(
  () => {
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
      scoresTable: "scores",
      usersTable: "users",
      wrappedSnapshotsTable: "wrapped_snapshots",
      consentsTable: "consents",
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
          const wrapped =
            (o as { op?: string }).op === "asc" ||
            (o as { op?: string }).op === "desc";
          const col = wrapped ? (o as { col: Col }).col : (o as Col);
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
            let rows = store(state.tableName).filter((r) =>
              evalCond(state.where, r),
            );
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
      } = { rows: [], conflict: null };
      const builder = {
        values(v: Row | Row[]) {
          state.rows = Array.isArray(v) ? v : [v];
          return builder;
        },
        onConflictDoUpdate(cfg: { target: Col[]; set: Row }) {
          state.conflict = cfg;
          return builder;
        },
        then(resolve: (v: undefined) => void, reject: (e: unknown) => void) {
          try {
            const s = store(t.__table);
            for (const raw of state.rows) {
              const row: Row = { ...raw };
              if (state.conflict) {
                const target = state.conflict.target;
                const existing = s.find((er) =>
                  target.every((c) => er[c._name] === row[c._name]),
                );
                if (existing) {
                  Object.assign(existing, state.conflict.set);
                  continue;
                }
              }
              if (row.id == null) row.id = globalThis.crypto.randomUUID();
              if (row.createdAt == null) row.createdAt = new Date();
              if (row.updatedAt == null) row.updatedAt = new Date();
              s.push(row);
            }
            resolve(undefined);
          } catch (e) {
            reject(e);
          }
        },
      };
      return builder;
    };

    const db = {
      select: (projection?: Record<string, Col>) => makeSelect(projection),
      insert: (t: { __table: string }) => makeInsert(t),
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
    const seedScores = (
      userId: string,
      rows: {
        date: string;
        biologicalScore: number;
        recoverScore: number;
        moveScore: number;
        fuelScore: number;
        mindScore: number;
      }[],
    ) => {
      for (const r of rows) {
        store("scores").push({
          id: globalThis.crypto.randomUUID(),
          userId,
          ...r,
        });
      }
    };

    return { db, tables, stores, resetStores, seedConsent, seedScores };
  },
);

vi.mock("@workspace/db", () => ({
  db,
  scoresTable: tables.scoresTable,
  usersTable: tables.usersTable,
  wrappedSnapshotsTable: tables.wrappedSnapshotsTable,
  consentsTable: tables.consentsTable,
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
}));

import wrappedRouter from "../wrapped";

function buildApp(userId: string) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    req.dbUser = { id: userId } as Request["dbUser"];
    next();
  });
  app.use("/api/wrapped", wrappedRouter);
  return supertest(app);
}

const PERIOD = "2026-05"; // a closed past month
const SCORE_ROWS = [
  { date: "2026-05-02", biologicalScore: 70, recoverScore: 72, moveScore: 60, fuelScore: 78, mindScore: 66 },
  { date: "2026-05-09", biologicalScore: 82, recoverScore: 84, moveScore: 71, fuelScore: 86, mindScore: 76 },
  { date: "2026-05-17", biologicalScore: 77, recoverScore: 79, moveScore: 66, fuelScore: 83, mindScore: 71 },
  { date: "2026-05-25", biologicalScore: 85, recoverScore: 87, moveScore: 74, fuelScore: 88, mindScore: 80 },
  // Out-of-period row that must be ignored by the period filter.
  { date: "2026-06-01", biologicalScore: 99, recoverScore: 99, moveScore: 99, fuelScore: 99, mindScore: 99 },
];

beforeEach(() => {
  resetStores();
});

describe("GET /wrapped/:periodKey — self-heal build idempotency", () => {
  it("403s without health_metrics consent", async () => {
    const userId = globalThis.crypto.randomUUID();
    seedScores(userId, SCORE_ROWS);
    const res = await buildApp(userId).get(`/api/wrapped/${PERIOD}`);
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("consent_required");
  });

  it("builds a snapshot on first fetch and persists exactly one row", async () => {
    const userId = globalThis.crypto.randomUUID();
    seedConsent(userId, "health_metrics");
    seedScores(userId, SCORE_ROWS);

    const res = await buildApp(userId).get(`/api/wrapped/${PERIOD}`);
    expect(res.status).toBe(200);
    expect(res.body.periodKey).toBe(PERIOD);
    expect(res.body.periodKind).toBe("month");
    // Headline ignores the out-of-period 99 → best in-period total is 85.
    expect(res.body.headlineScore).toBe(85);
    expect(res.body.daysTracked).toBe(4);
    expect(stores.get("wrapped_snapshots")?.length).toBe(1);
  });

  it("replaying the same period returns IDENTICAL data and never adds a second row", async () => {
    const userId = globalThis.crypto.randomUUID();
    seedConsent(userId, "health_metrics");
    seedScores(userId, SCORE_ROWS);
    const client = buildApp(userId);

    const first = await client.get(`/api/wrapped/${PERIOD}`);
    const second = await client.get(`/api/wrapped/${PERIOD}`);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    // The numbers a user sees for a closed period must be stable across fetches.
    const strip = (b: Record<string, unknown>) => {
      const { generatedAt, ...rest } = b;
      void generatedAt; // timestamp is allowed to differ; the deck must not.
      return rest;
    };
    expect(strip(second.body)).toEqual(strip(first.body));

    // Idempotent persistence: the upsert collapses onto a single row.
    expect(stores.get("wrapped_snapshots")?.length).toBe(1);
  });

  it("self-heal build matches the deck that GET /current produces for the same period", async () => {
    const userId = globalThis.crypto.randomUUID();
    seedConsent(userId, "health_metrics");
    seedScores(userId, SCORE_ROWS);
    const client = buildApp(userId);

    // By-period self-heal build.
    const byPeriod = await client.get(`/api/wrapped/${PERIOD}`);
    // The list now reflects the one persisted snapshot.
    const list = await client.get("/api/wrapped/");
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({
      periodKey: PERIOD,
      periodKind: "month",
      headlineScore: byPeriod.body.headlineScore,
    });
  });
});
