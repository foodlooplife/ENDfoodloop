/**
 * Round-trip + conflict tests for GET/PUT /me/sync-state.
 *
 * Verifies:
 * - First download on a fresh account returns 404.
 * - Upload stores the payload and the correct timestamps.
 * - Conflict rule: server keeps the snapshot with the higher clientUpdatedAt.
 * - A losing upload returns the server's current (newer) snapshot.
 * - Different users' snapshots are isolated from each other.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// In-memory fake db — vi.hoisted so it's available inside vi.mock.
// Follows the same pattern as partner-profile.test.ts.
// ---------------------------------------------------------------------------

const { db, tables, resetStores } = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  type Col = { _table: string; _name: string };
  type EqCond = { op: "eq"; col: Col; val: unknown };
  type CompoundCond = { op: "and" | "or"; conds: Cond[] };
  type Cond = EqCond | CompoundCond;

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

  const tables: Record<string, ReturnType<typeof makeTable>> = {
    appStateSnapshotsTable: makeTable("app_state_snapshots"),
    auditLogTable: makeTable("audit_log"),
  };

  const evalCond = (cond: Cond | null | undefined, row: Row): boolean => {
    if (!cond) return true;
    switch (cond.op) {
      case "and": return (cond as CompoundCond).conds.every((c) => evalCond(c, row));
      case "or":  return (cond as CompoundCond).conds.some((c) => evalCond(c, row));
      case "eq":  return row[(cond as EqCond).col._name] === (cond as EqCond).val;
      default:    return true;
    }
  };

  // Fluent SELECT builder (thenable — awaitable directly).
  const makeSelect = () => {
    const state: { tableName: string; where: Cond | null; lim: number | null } = {
      tableName: "", where: null, lim: null,
    };
    const builder = {
      from(t: { __table: string }) { state.tableName = t.__table; return builder; },
      where(c: Cond) { state.where = c; return builder; },
      limit(n: number) { state.lim = n; return builder; },
      then(resolve: (v: Row[]) => void, reject: (e: unknown) => void) {
        try {
          let rows = store(state.tableName).filter((r) => evalCond(state.where, r));
          if (state.lim != null) rows = rows.slice(0, state.lim);
          resolve(rows.map((r) => ({ ...r })));
        } catch (e) { reject(e); }
      },
    };
    return builder;
  };

  // Fluent INSERT builder with onConflictDoUpdate + returning.
  // Simulates the atomic CASE/GREATEST SQL logic from the real route:
  // the row with the higher clientUpdatedAt always wins. This mirrors the server's
  // single-statement upsert without needing to evaluate Drizzle SQL template objects.
  const makeInsert = (t: { __table: string }) => {
    const state: { vals: Row | null; conflictKey: string | null } = {
      vals: null, conflictKey: null,
    };
    const upsertBuilder = {
      returning() {
        const s = store(t.__table);
        const ck = state.conflictKey!;
        const incoming = state.vals!;
        const existing = s.find((r) => r[ck] === incoming[ck]);
        let result: Row;
        if (existing) {
          // Simulate GREATEST(existing.client_updated_at, incoming.client_updated_at).
          // The row with the higher clientUpdatedAt wins.
          const existingTs = existing.clientUpdatedAt instanceof Date
            ? existing.clientUpdatedAt.getTime()
            : new Date(existing.clientUpdatedAt as string).getTime();
          const incomingTs = incoming.clientUpdatedAt instanceof Date
            ? (incoming.clientUpdatedAt as Date).getTime()
            : new Date(incoming.clientUpdatedAt as string).getTime();
          if (incomingTs > existingTs) {
            // Incoming wins — update existing row.
            Object.assign(existing, incoming);
          }
          // else: existing wins — leave row unchanged.
          result = { ...existing };
        } else {
          result = { ...incoming };
          s.push(result);
        }
        return Promise.resolve([{ ...result }]);
      },
    };
    const conflictBuilder = {
      // Accept unknown set since the real route passes Drizzle SQL AST objects,
      // not plain Row values. We ignore `set` and use our own GREATEST logic above.
      onConflictDoUpdate(opts: { target: Col; set: unknown }) {
        state.conflictKey = opts.target._name;
        return upsertBuilder;
      },
    };
    return {
      values(v: Row) { state.vals = v; return conflictBuilder; },
    };
  };

  const db = {
    // select() ignores partial-field args — we return full rows (fine for tests).
    select: (_fields?: unknown) => makeSelect(),
    insert: (t: { __table: string }) => makeInsert(t),
  };

  const resetStores = () => stores.clear();
  return { db, tables, resetStores };
});

// ---------------------------------------------------------------------------
// Mock drizzle-orm operators — eq must return a plain Cond the fake db understands.
// ---------------------------------------------------------------------------

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: (col: { _table: string; _name: string }, val: unknown) => ({
      op: "eq" as const,
      col,
      val,
    }),
  };
});

vi.mock("@workspace/db", () => ({
  db,
  appStateSnapshotsTable: tables.appStateSnapshotsTable,
  auditLogTable: tables.auditLogTable,
}));

vi.mock("../lib/audit", () => ({
  writeAudit: vi.fn().mockResolvedValue(undefined),
}));

// ---------------------------------------------------------------------------
// Build the test app — no requireAuth, we inject req.dbUser directly.
// ---------------------------------------------------------------------------

import syncStateRouter from "../syncState";

function makeApp(userId: string) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (req as any).dbUser = { id: userId };
    next();
  });
  app.use("/", syncStateRouter);
  return app;
}

const USER_A = "aaaaaaaa-0000-0000-0000-000000000001";
const USER_B = "bbbbbbbb-0000-0000-0000-000000000002";

beforeEach(() => {
  resetStores();
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("GET /me/sync-state", () => {
  it("returns 404 when no snapshot exists (first login on new device)", async () => {
    const res = await supertest(makeApp(USER_A)).get("/");
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("not_found");
  });

  it("returns 200 with the stored snapshot after an upload", async () => {
    const payload = { onboarded: true, profile: { displayName: "Lena" } };
    const clientUpdatedAt = "2025-01-15T10:00:00.000Z";
    await supertest(makeApp(USER_A)).put("/").send({ payload, clientUpdatedAt });

    const res = await supertest(makeApp(USER_A)).get("/");
    expect(res.status).toBe(200);
    expect(res.body.payload).toMatchObject(payload);
    expect(res.body.clientUpdatedAt).toBeTruthy();
  });
});

describe("PUT /me/sync-state", () => {
  it("stores a new snapshot and returns it (first upload)", async () => {
    const payload = { onboarded: true, weightLogs: [{ id: "w1", kg: 72, date: "2025-01-15" }] };
    const clientUpdatedAt = "2025-01-15T08:00:00.000Z";
    const res = await supertest(makeApp(USER_A)).put("/").send({ payload, clientUpdatedAt });
    expect(res.status).toBe(200);
    expect(res.body.payload).toMatchObject(payload);
    expect(res.body.serverUpdatedAt).toBeTruthy();
  });

  it("overwrites with a newer snapshot (same user, later timestamp)", async () => {
    const old = { checkin: null, onboarded: true };
    const newPayload = { checkin: { recovery: 4 }, onboarded: true };
    await supertest(makeApp(USER_A)).put("/").send({ payload: old, clientUpdatedAt: "2025-01-15T08:00:00.000Z" });
    const res = await supertest(makeApp(USER_A)).put("/").send({ payload: newPayload, clientUpdatedAt: "2025-01-15T09:00:00.000Z" });
    expect(res.status).toBe(200);
    expect(res.body.payload).toMatchObject(newPayload);
  });

  it("conflict: server keeps the newer snapshot and returns it to the loser", async () => {
    const newerPayload = { onboarded: true, source: "device-A" };
    const olderPayload = { onboarded: true, source: "device-B" };
    // Device A uploads with the newer timestamp first.
    await supertest(makeApp(USER_A)).put("/").send({ payload: newerPayload, clientUpdatedAt: "2025-01-15T12:00:00.000Z" });
    // Device B tries to upload with an older timestamp — it should lose.
    const res = await supertest(makeApp(USER_A)).put("/").send({ payload: olderPayload, clientUpdatedAt: "2025-01-15T10:00:00.000Z" });
    expect(res.status).toBe(200);
    // Server should return the winning (device-A) snapshot, not device-B's.
    expect((res.body.payload as Record<string, unknown>).source).toBe("device-A");
  });

  it("uploads from different users are isolated", async () => {
    await supertest(makeApp(USER_A)).put("/").send({ payload: { user: "A" }, clientUpdatedAt: "2025-01-15T08:00:00.000Z" });
    await supertest(makeApp(USER_B)).put("/").send({ payload: { user: "B" }, clientUpdatedAt: "2025-01-15T08:00:00.000Z" });
    const resA = await supertest(makeApp(USER_A)).get("/");
    const resB = await supertest(makeApp(USER_B)).get("/");
    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);
    expect((resA.body.payload as Record<string, unknown>).user).toBe("A");
    expect((resB.body.payload as Record<string, unknown>).user).toBe("B");
  });

  it("returns 400 for invalid body (missing clientUpdatedAt)", async () => {
    const res = await supertest(makeApp(USER_A)).put("/").send({ payload: { onboarded: true } });
    expect(res.status).toBe(400);
  });
});
