/**
 * Integration tests: consent + privacy endpoint invariants that must never
 * silently regress.
 *
 * ## Guarantees under test
 *
 * Consent:
 *   1. seed-on-first-read — GET /consents seeds all catalogue entries the first
 *      time a user touches their consents; opt-in defaults (defaultGranted: true)
 *      land as "granted", opt-out defaults (defaultGranted: false) land as "pending".
 *   2. Subsequent GET does NOT re-seed (idempotency).
 *   3. grant/revoke round-trip — POST /grant sets "granted"; POST /revoke sets
 *      "revoked"; the returned block reflects the new status immediately.
 *   4. Revoking a required consent is rejected with 400 consent_required.
 *   5. Unknown consent type returns 400 unknown_consent_type on both /grant
 *      and /revoke.
 *   6. Different users' consent rows are fully isolated from each other.
 *
 * Privacy:
 *   7. GET /export returns every data section for the requesting user and
 *      writes a data_exported audit entry.
 *   8. DELETE /account returns 204 and cascades (consents, connections, scores,
 *      etc. are gone from every store after the deletion).
 *
 * ## What is real vs. stubbed
 *
 * Real: the Express consent + privacy routers, the CONSENT_CATALOG logic and
 * required-consent guard, the seedIfEmpty / loadRows / toBlock helpers, and
 * the full grant/revoke / export / delete handler logic.
 *
 * Stubbed: @workspace/db (in-memory store), drizzle-orm operators (plain
 * descriptor objects), and writeAudit (no-op spy). No live Postgres required.
 *
 * Auth: requireAuth is not mounted on the test routers; req.dbUser is injected
 * by a tiny middleware, matching the real app contract.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// In-memory store + fake drizzle db
// ---------------------------------------------------------------------------

const { db, tables, resetStores, seedRow, getStore } = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  type Col = { _table: string; _name: string };
  type Cond =
    | { op: "and" | "or"; conds: Cond[] }
    | { op: "eq"; col: Col; val: unknown };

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

  const tableNames = {
    usersTable:              "users",
    consentsTable:           "consents",
    healthConnectionsTable:  "health_connections",
    dailyHealthSummaryTable: "daily_health_summary",
    scoresTable:             "scores",
    recommendationsTable:    "recommendations",
    partnerEventsTable:      "partner_events",
    purchasesTable:          "purchases",
    auditLogTable:           "audit_log",
  };

  const tables: Record<string, ReturnType<typeof makeTable>> = {};
  for (const [k, v] of Object.entries(tableNames)) tables[k] = makeTable(v);

  const evalCond = (cond: Cond | null | undefined, row: Row): boolean => {
    if (!cond) return true;
    switch (cond.op) {
      case "and": return cond.conds.every((c) => evalCond(c, row));
      case "or":  return cond.conds.some((c) => evalCond(c, row));
      case "eq":  return row[cond.col._name] === cond.val;
      default:    return true;
    }
  };

  const makeSelect = (projection?: Record<string, Col>) => {
    const state: { tableName: string; where: Cond | null; lim: number | null; orders: unknown[] } =
      { tableName: "", where: null, lim: null, orders: [] };
    const builder = {
      from(t: { __table: string }) { state.tableName = t.__table; return builder; },
      where(c: Cond)               { state.where = c; return builder; },
      orderBy(..._o: unknown[])    { return builder; },
      limit(n: number)             { state.lim = n; return builder; },
      then(resolve: (v: Row[]) => void, reject: (e: unknown) => void) {
        try {
          let rows = store(state.tableName).filter((r) => evalCond(state.where, r));
          if (state.lim != null) rows = rows.slice(0, state.lim);
          if (projection) {
            rows = rows.map((r) => {
              const out: Row = {};
              for (const k of Object.keys(projection)) out[k] = r[projection[k]._name];
              return out;
            });
          } else {
            rows = rows.map((r) => ({ ...r }));
          }
          resolve(rows);
        } catch (e) { reject(e); }
      },
    };
    return builder;
  };

  const makeInsert = (t: { __table: string }) => {
    const state: {
      rows: Row[];
      conflict: { target: Col[]; set: Row } | null;
      doNothing: boolean;
    } = { rows: [], conflict: null, doNothing: false };

    const applyInsert = () => {
      const s = store(t.__table);
      for (const raw of state.rows) {
        const row: Row = { ...raw };
        if (state.conflict) {
          const tgt = state.conflict.target;
          const existing = s.find((er) => tgt.every((c) => er[c._name] === row[c._name]));
          if (existing) {
            Object.assign(existing, state.conflict.set);
            continue;
          }
        } else if (state.doNothing) {
          const existing = s.find((er) => er.userId === row.userId && er.consentType === row.consentType);
          if (existing) continue;
        }
        if (row.id == null) row.id = globalThis.crypto.randomUUID();
        if (row.createdAt == null) row.createdAt = new Date();
        s.push(row);
      }
    };

    const builder = {
      values(v: Row | Row[]) {
        state.rows = Array.isArray(v) ? v : [v];
        return builder;
      },
      onConflictDoNothing() {
        state.doNothing = true;
        return {
          then(resolve: () => void) { applyInsert(); resolve(); },
        };
      },
      onConflictDoUpdate(cfg: { target: Col[]; set: Row }) {
        state.conflict = cfg;
        return {
          then(resolve: () => void) { applyInsert(); resolve(); },
        };
      },
    };
    return builder;
  };

  // Cascade table names that reference userId
  const CASCADE_TABLES = [
    "consents",
    "health_connections",
    "daily_health_summary",
    "scores",
    "recommendations",
    "partner_events",
    "purchases",
    "audit_log",
  ];

  const makeDelete = (t: { __table: string }) => {
    const state: { where: Cond | null } = { where: null };
    const builder = {
      where(c: Cond) { state.where = c; return builder; },
      then(resolve: () => void) {
        const arr = store(t.__table);
        const kept = arr.filter((r) => !evalCond(state.where, r));
        const removed = arr.filter((r) => evalCond(state.where, r));
        stores.set(t.__table, kept);

        // Simulate FK cascade: when the users table has rows removed,
        // delete all dependent rows for those userIds.
        if (t.__table === "users") {
          const removedIds = new Set(removed.map((r) => r.id as string));
          for (const dep of CASCADE_TABLES) {
            const depStore = store(dep);
            stores.set(dep, depStore.filter((r) => !removedIds.has(r.userId as string)));
          }
        }
        resolve();
      },
    };
    return builder;
  };

  const db = {
    select: (projection?: Record<string, Col>) => makeSelect(projection),
    insert: (t: { __table: string }) => makeInsert(t),
    delete: (t: { __table: string }) => makeDelete(t),
  };

  const resetStores = () => stores.clear();

  const seedRow = (tableName: string, row: Row) => {
    const s = store(tableName);
    const full: Row = {
      id: globalThis.crypto.randomUUID(),
      createdAt: new Date(),
      ...row,
    };
    s.push(full);
    return full;
  };

  const getStore = (tableName: string) => store(tableName);

  return { db, tables, resetStores, seedRow, getStore };
});

// ---------------------------------------------------------------------------
// Module mocks — must be registered before any import of the modules under test
// ---------------------------------------------------------------------------

vi.mock("@workspace/db", () => ({
  db,
  usersTable:              tables.usersTable,
  consentsTable:           tables.consentsTable,
  healthConnectionsTable:  tables.healthConnectionsTable,
  dailyHealthSummaryTable: tables.dailyHealthSummaryTable,
  scoresTable:             tables.scoresTable,
  recommendationsTable:    tables.recommendationsTable,
  partnerEventsTable:      tables.partnerEventsTable,
  purchasesTable:          tables.purchasesTable,
  auditLogTable:           tables.auditLogTable,
}));

vi.mock("drizzle-orm", () => ({
  eq:   (col: unknown, val: unknown) => ({ op: "eq", col, val }),
  and:  (...conds: unknown[]) => ({ op: "and", conds: conds.filter(Boolean) }),
  or:   (...conds: unknown[]) => ({ op: "or",  conds: conds.filter(Boolean) }),
  desc: (col: unknown) => ({ op: "desc", col }),
  asc:  (col: unknown) => ({ op: "asc",  col }),
}));

vi.mock("../../lib/audit", () => ({
  writeAudit: vi.fn(async () => {}),
}));

// ---------------------------------------------------------------------------
// Import routes after mocks
// ---------------------------------------------------------------------------

import consentRouter from "../consent";
import privacyRouter from "../privacy";
import { CONSENT_CATALOG } from "../../lib/consent";

// ---------------------------------------------------------------------------
// Test app factory
// ---------------------------------------------------------------------------

function buildApp(userId: string, userRow?: Record<string, unknown>) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    (req as Request & { dbUser: unknown }).dbUser = {
      id: userId,
      clerkUserId: null,
      email: "test@example.com",
      role: "user",
      name: null,
      dateOfBirth: null,
      gender: null,
      height: null,
      timezone: null,
      country: null,
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      entitlement: "free",
      storeEntitlement: null,
      storeEntitlementExpiresAt: null,
      isDemoAccount: false,
      trialTier: null,
      trialEndsAt: null,
      demoExpiresAt: null,
      savedPaymentMethod: null,
      billingAddress: null,
      username: null,
      isVerified: false,
      publicPostingEnabled: false,
      isSuspended: false,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      ...userRow,
    };
    next();
  });
  app.use("/consents", consentRouter);
  app.use("/privacy",  privacyRouter);
  return supertest(app);
}

// Stable test user IDs
const USER_A = "aaaaaaaa-0000-0000-0000-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-0000-0000-0000-bbbbbbbbbbbb";

beforeEach(() => {
  resetStores();
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Consent — seed-on-first-read
// ---------------------------------------------------------------------------

describe("GET /consents — seed-on-first-read", () => {
  it("seeds all catalogue entries the first time a user calls GET /consents", async () => {
    const client = buildApp(USER_A);
    const res = await client.get("/consents");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(CONSENT_CATALOG.length);

    // Rows must exist in the store after the request
    const seeded = getStore("consents").filter((r) => r.userId === USER_A);
    expect(seeded).toHaveLength(CONSENT_CATALOG.length);
  });

  it("opt-in defaults (defaultGranted: true) land as 'granted'", async () => {
    const client = buildApp(USER_A);
    await client.get("/consents");

    const optInTypes = CONSENT_CATALOG
      .filter((e) => e.defaultGranted)
      .map((e) => e.consentType);

    const seeded = getStore("consents").filter((r) => r.userId === USER_A);
    for (const t of optInTypes) {
      const row = seeded.find((r) => r.consentType === t);
      expect(row?.status, `${t} should be granted`).toBe("granted");
    }
  });

  it("opt-out defaults (defaultGranted: false) land as 'pending', not 'granted'", async () => {
    const client = buildApp(USER_A);
    await client.get("/consents");

    const optOutTypes = CONSENT_CATALOG
      .filter((e) => !e.defaultGranted)
      .map((e) => e.consentType);

    const seeded = getStore("consents").filter((r) => r.userId === USER_A);
    for (const t of optOutTypes) {
      const row = seeded.find((r) => r.consentType === t);
      expect(row?.status, `${t} should be pending, not granted`).toBe("pending");
    }
  });

  it("does NOT re-seed on a second GET (idempotency)", async () => {
    const client = buildApp(USER_A);
    await client.get("/consents");
    const countAfterFirst = getStore("consents").filter((r) => r.userId === USER_A).length;

    await client.get("/consents");
    const countAfterSecond = getStore("consents").filter((r) => r.userId === USER_A).length;

    expect(countAfterSecond).toBe(countAfterFirst);
  });

  it("seeds are isolated per user — User B's seed does not see User A's rows", async () => {
    await buildApp(USER_A).get("/consents");
    await buildApp(USER_B).get("/consents");

    const rowsA = getStore("consents").filter((r) => r.userId === USER_A);
    const rowsB = getStore("consents").filter((r) => r.userId === USER_B);

    expect(rowsA).toHaveLength(CONSENT_CATALOG.length);
    expect(rowsB).toHaveLength(CONSENT_CATALOG.length);
    // No cross-contamination
    expect(rowsA.every((r) => r.userId === USER_A)).toBe(true);
    expect(rowsB.every((r) => r.userId === USER_B)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Consent — grant / revoke round-trip
// ---------------------------------------------------------------------------

describe("POST /consents/grant + /consents/revoke — round-trip", () => {
  it("grant sets status to 'granted' and the response block reflects it", async () => {
    const client = buildApp(USER_A);
    const res = await client.post("/consents/grant").send({ consentType: "anonymous_research" });

    expect(res.status).toBe(200);
    expect(res.body.consentType).toBe("anonymous_research");
    expect(res.body.status).toBe("granted");
    expect(res.body.grantedAt).toBeTruthy();
  });

  it("revoke after grant sets status to 'revoked' and the response block reflects it", async () => {
    const client = buildApp(USER_A);
    await client.post("/consents/grant").send({ consentType: "anonymous_research" });
    const res = await client.post("/consents/revoke").send({ consentType: "anonymous_research" });

    expect(res.status).toBe(200);
    expect(res.body.consentType).toBe("anonymous_research");
    expect(res.body.status).toBe("revoked");
    expect(res.body.revokedAt).toBeTruthy();
  });

  it("grant then revoke then grant again produces 'granted'", async () => {
    const client = buildApp(USER_A);
    await client.post("/consents/grant").send({ consentType: "partner_recommendations" });
    await client.post("/consents/revoke").send({ consentType: "partner_recommendations" });
    const res = await client.post("/consents/grant").send({ consentType: "partner_recommendations" });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("granted");
  });

  it("the persisted row in the store matches the returned status after grant", async () => {
    const client = buildApp(USER_A);
    await client.post("/consents/grant").send({ consentType: "digital_twin" });

    const row = getStore("consents").find(
      (r) => r.userId === USER_A && r.consentType === "digital_twin",
    );
    expect(row?.status).toBe("granted");
  });

  it("the persisted row in the store matches the returned status after revoke", async () => {
    const client = buildApp(USER_A);
    await client.post("/consents/grant").send({ consentType: "digital_twin" });
    await client.post("/consents/revoke").send({ consentType: "digital_twin" });

    const row = getStore("consents").find(
      (r) => r.userId === USER_A && r.consentType === "digital_twin",
    );
    expect(row?.status).toBe("revoked");
  });

  it("grants and revokes are isolated — User B's action does not touch User A's rows", async () => {
    await buildApp(USER_A).post("/consents/grant").send({ consentType: "anonymous_research" });
    await buildApp(USER_B).post("/consents/revoke").send({ consentType: "anonymous_research" });

    const rowA = getStore("consents").find(
      (r) => r.userId === USER_A && r.consentType === "anonymous_research",
    );
    const rowB = getStore("consents").find(
      (r) => r.userId === USER_B && r.consentType === "anonymous_research",
    );
    expect(rowA?.status).toBe("granted");
    expect(rowB?.status).toBe("revoked");
  });
});

// ---------------------------------------------------------------------------
// Consent — required-consent protection
// ---------------------------------------------------------------------------

describe("POST /consents/revoke — required consent protection", () => {
  it("revoking a required consent returns 400 consent_required", async () => {
    const requiredTypes = CONSENT_CATALOG
      .filter((e) => e.required)
      .map((e) => e.consentType);

    expect(requiredTypes.length).toBeGreaterThan(0);

    for (const t of requiredTypes) {
      const res = await buildApp(USER_A)
        .post("/consents/revoke")
        .send({ consentType: t });

      expect(res.status, `${t} revoke should return 400`).toBe(400);
      expect(res.body.error, `${t} revoke should error consent_required`).toBe("consent_required");
    }
  });

  it("the required consent row is NOT updated to 'revoked' after a rejected revoke", async () => {
    const requiredType = CONSENT_CATALOG.find((e) => e.required)!.consentType;

    const client = buildApp(USER_A);
    // Seed it as granted first via the grant endpoint
    await client.post("/consents/grant").send({ consentType: requiredType });
    // Attempt to revoke — must be rejected
    await client.post("/consents/revoke").send({ consentType: requiredType });

    const row = getStore("consents").find(
      (r) => r.userId === USER_A && r.consentType === requiredType,
    );
    // Row must still be granted (or absent), never revoked
    if (row) {
      expect(row.status).not.toBe("revoked");
    }
  });
});

// ---------------------------------------------------------------------------
// Consent — unknown consent type
// ---------------------------------------------------------------------------

describe("POST /consents/grant + /consents/revoke — unknown type", () => {
  it("grant with an unknown type returns 400 unknown_consent_type", async () => {
    const res = await buildApp(USER_A)
      .post("/consents/grant")
      .send({ consentType: "not_a_real_consent_type" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("unknown_consent_type");
  });

  it("revoke with an unknown type returns 400 unknown_consent_type", async () => {
    const res = await buildApp(USER_A)
      .post("/consents/revoke")
      .send({ consentType: "not_a_real_consent_type" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("unknown_consent_type");
  });

  it("grant with missing body field returns 400 invalid_body", async () => {
    const res = await buildApp(USER_A).post("/consents/grant").send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("invalid_body");
  });

  it("revoke with missing body field returns 400 invalid_body", async () => {
    const res = await buildApp(USER_A).post("/consents/revoke").send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("invalid_body");
  });
});

// ---------------------------------------------------------------------------
// Privacy — export
// ---------------------------------------------------------------------------

describe("GET /privacy/export — data portability", () => {
  it("returns all expected top-level sections", async () => {
    const client = buildApp(USER_A);
    const res = await client.get("/privacy/export");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      exportedAt: expect.any(String),
      user:             expect.any(Object),
      consents:         expect.any(Array),
      connections:      expect.any(Array),
      dailySummaries:   expect.any(Array),
      scores:           expect.any(Array),
      recommendations:  expect.any(Array),
      partnerEvents:    expect.any(Array),
      purchases:        expect.any(Array),
      auditLog:         expect.any(Array),
    });
  });

  it("export includes the user's own consent rows", async () => {
    // Grant a consent first so a row exists
    const client = buildApp(USER_A);
    await client.post("/consents/grant").send({ consentType: "digital_twin" });

    const res = await client.get("/privacy/export");
    expect(res.status).toBe(200);
    const consentTypes = (res.body.consents as { consentType: string }[]).map((c) => c.consentType);
    expect(consentTypes).toContain("digital_twin");
  });

  it("export includes seeded scores, summaries and audit entries", async () => {
    seedRow("scores", {
      userId: USER_A,
      date: new Date("2026-06-01"),
      biologicalScore: 74,
    });
    seedRow("daily_health_summary", { userId: USER_A, date: new Date("2026-06-01"), steps: 8000 });
    seedRow("audit_log", {
      userId: USER_A,
      action: "consent_seeded",
      detail: "{}",
    });

    const client = buildApp(USER_A);
    const res = await client.get("/privacy/export");

    expect(res.status).toBe(200);
    expect(res.body.scores).toHaveLength(1);
    expect(res.body.dailySummaries).toHaveLength(1);
    expect(res.body.auditLog.length).toBeGreaterThanOrEqual(1);
  });

  it("export does NOT leak rows belonging to another user", async () => {
    seedRow("scores",  { userId: USER_B, date: new Date("2026-06-01"), biologicalScore: 88 });
    seedRow("consents", { userId: USER_B, consentType: "digital_twin", status: "granted" });

    const res = await buildApp(USER_A).get("/privacy/export");
    expect(res.status).toBe(200);

    const scoresForA = (res.body.scores as { userId?: string }[]).filter(
      (s) => s.userId === USER_B,
    );
    expect(scoresForA).toHaveLength(0);

    const consentsForB = (res.body.consents as { consentType?: string }[]).filter(
      (c) => (c as Record<string, unknown>).userId === USER_B,
    );
    expect(consentsForB).toHaveLength(0);
  });

  it("export writes a data_exported audit entry", async () => {
    const { writeAudit } = await import("../../lib/audit");
    const client = buildApp(USER_A);
    await client.get("/privacy/export");

    expect(writeAudit).toHaveBeenCalledWith(
      USER_A,
      "data_exported",
      expect.any(String),
      expect.objectContaining({ counts: expect.any(Object) }),
    );
  });
});

// ---------------------------------------------------------------------------
// Privacy — export?format=fhir (route-level, real auth + DB fetch + audit)
// ---------------------------------------------------------------------------
//
// The FHIR mapping functions themselves are unit-tested in isolation
// (fhirMapping.test.ts). These tests exercise the actual route: the real
// Express handler, the real DB fetch (via the in-memory fake), buildFhirBundle
// wired to real rows, the fhirBundleSchema.parse response validation, and the
// data_exported audit write with format: "fhir" in the detail payload.

describe("GET /privacy/export?format=fhir — FHIR bundle export", () => {
  it("returns a valid Bundle with a Patient resource for the requesting user", async () => {
    seedRow("users", { id: USER_A, email: "a@example.com", name: "Alex Test" });

    const res = await buildApp(USER_A).get("/privacy/export?format=fhir");

    expect(res.status).toBe(200);
    expect(res.body.resourceType).toBe("Bundle");
    expect(res.body.type).toBe("collection");
    expect(typeof res.body.timestamp).toBe("string");
    expect(Array.isArray(res.body.entry)).toBe(true);

    const patient = (res.body.entry as { resource: Record<string, unknown> }[]).find(
      (e) => e.resource.resourceType === "Patient",
    );
    expect(patient).toBeTruthy();
    expect(patient!.resource.id).toBe(USER_A);
  });

  it("maps scores and daily summaries to Observation resources, and recommendations to ServiceRequest", async () => {
    // Drizzle's `date` column mode returns plain "YYYY-MM-DD" strings (not Date
    // objects), which is what fhirMapping's toIsoDate() expects — mirror that
    // real-world shape here rather than a JS Date.
    seedRow("users", { id: USER_A, email: "a@example.com" });
    seedRow("scores", { userId: USER_A, date: "2026-06-01", biologicalScore: 74 });
    seedRow("daily_health_summary", {
      userId: USER_A,
      date: "2026-06-01",
      steps: 8000,
      avgHrv: 55,
    });
    seedRow("recommendations", {
      userId: USER_A,
      date: "2026-06-01",
      recommendationText: "Mehr Schlaf",
      category: "recover",
      priority: 2,
      completed: false,
    });

    const res = await buildApp(USER_A).get("/privacy/export?format=fhir");
    expect(res.status).toBe(200);

    const resources = (res.body.entry as { resource: Record<string, unknown> }[]).map(
      (e) => e.resource.resourceType,
    );
    // Expected resource count: 1 Patient + 3 Observations (1 score observation,
    // 1 health-metric observation for avgHrv, 1 activity observation for steps)
    // + 1 ServiceRequest for the recommendation.
    expect(resources).toEqual(["Patient", "Observation", "Observation", "Observation", "ServiceRequest"]);
  });

  it("does not leak another user's rows into the bundle", async () => {
    seedRow("users", { id: USER_A, email: "a@example.com" });
    seedRow("users", { id: USER_B, email: "b@example.com" });
    seedRow("scores", { userId: USER_B, date: new Date("2026-06-01"), biologicalScore: 91 });
    seedRow("recommendations", {
      userId: USER_B,
      date: new Date("2026-06-01"),
      recommendationText: "Nur für B",
      category: "fuel",
      priority: 1,
      completed: false,
    });

    const res = await buildApp(USER_A).get("/privacy/export?format=fhir");
    expect(res.status).toBe(200);

    const resources = res.body.entry as { resource: Record<string, unknown> }[];
    // Only the requesting user's Patient resource, and no ServiceRequest/Observation
    // derived from User B's rows (User A has no scores/recommendations seeded).
    const patients = resources.filter((e) => e.resource.resourceType === "Patient");
    expect(patients).toHaveLength(1);
    expect(patients[0].resource.id).toBe(USER_A);
    expect(resources.some((e) => e.resource.resourceType === "ServiceRequest")).toBe(false);
  });

  it("writes a data_exported audit entry with format: fhir", async () => {
    const { writeAudit } = await import("../../lib/audit");
    seedRow("users", { id: USER_A, email: "a@example.com" });

    await buildApp(USER_A).get("/privacy/export?format=fhir");

    expect(writeAudit).toHaveBeenCalledWith(
      USER_A,
      "data_exported",
      expect.any(String),
      expect.objectContaining({ format: "fhir", counts: expect.any(Object) }),
    );
  });

  it("an invalid format query param is rejected before touching the DB", async () => {
    const res = await buildApp(USER_A).get("/privacy/export?format=xml");
    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// Privacy — account deletion cascade
// ---------------------------------------------------------------------------

describe("DELETE /privacy/account — cascade deletion", () => {
  it("returns 204 No Content", async () => {
    seedRow("users", { id: USER_A, email: "a@example.com" });
    const res = await buildApp(USER_A).delete("/privacy/account");
    expect(res.status).toBe(204);
  });

  it("cascades: consents are removed for the deleted user", async () => {
    seedRow("users",    { id: USER_A, email: "a@example.com" });
    seedRow("consents", { userId: USER_A, consentType: "health_metrics", status: "granted" });
    seedRow("consents", { userId: USER_A, consentType: "digital_twin",   status: "pending" });

    await buildApp(USER_A).delete("/privacy/account");

    const remaining = getStore("consents").filter((r) => r.userId === USER_A);
    expect(remaining).toHaveLength(0);
  });

  it("cascades: scores, connections, and purchases are removed for the deleted user", async () => {
    seedRow("users",            { id: USER_A, email: "a@example.com" });
    seedRow("scores",           { userId: USER_A, date: new Date("2026-06-01"), biologicalScore: 74 });
    seedRow("health_connections", { userId: USER_A, provider: "oura", status: "connected" });
    seedRow("purchases",        { userId: USER_A, productId: "premium_monthly" });

    await buildApp(USER_A).delete("/privacy/account");

    expect(getStore("scores").filter((r) => r.userId === USER_A)).toHaveLength(0);
    expect(getStore("health_connections").filter((r) => r.userId === USER_A)).toHaveLength(0);
    expect(getStore("purchases").filter((r) => r.userId === USER_A)).toHaveLength(0);
  });

  it("cascade does NOT remove rows belonging to another user", async () => {
    seedRow("users",    { id: USER_A, email: "a@example.com" });
    seedRow("users",    { id: USER_B, email: "b@example.com" });
    seedRow("consents", { userId: USER_A, consentType: "health_metrics", status: "granted" });
    seedRow("consents", { userId: USER_B, consentType: "health_metrics", status: "granted" });
    seedRow("scores",   { userId: USER_B, date: new Date("2026-06-01"), biologicalScore: 90 });

    await buildApp(USER_A).delete("/privacy/account");

    const bConsents = getStore("consents").filter((r) => r.userId === USER_B);
    expect(bConsents).toHaveLength(1);

    const bScores = getStore("scores").filter((r) => r.userId === USER_B);
    expect(bScores).toHaveLength(1);
  });

  it("export after deletion returns empty arrays (end-to-end cascade verification)", async () => {
    seedRow("users",    { id: USER_A, email: "a@example.com" });
    seedRow("consents", { userId: USER_A, consentType: "health_metrics", status: "granted" });
    seedRow("scores",   { userId: USER_A, date: new Date("2026-06-01"), biologicalScore: 74 });
    seedRow("purchases",{ userId: USER_A, productId: "premium_monthly" });

    const client = buildApp(USER_A);
    await client.delete("/privacy/account");

    // Re-fetch export — should be empty across all sections (user is gone)
    const exportRes = await client.get("/privacy/export");
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.consents).toHaveLength(0);
    expect(exportRes.body.scores).toHaveLength(0);
    expect(exportRes.body.purchases).toHaveLength(0);
  });

  it("fhir export after deletion returns only the bare Patient shell (no leaked Observations/ServiceRequests)", async () => {
    seedRow("users",    { id: USER_A, email: "a@example.com" });
    seedRow("consents", { userId: USER_A, consentType: "health_metrics", status: "granted" });
    seedRow("scores",   { userId: USER_A, date: "2026-06-01", biologicalScore: 74 });
    seedRow("daily_health_summary", { userId: USER_A, date: "2026-06-01", steps: 8000, avgHrv: 55 });
    seedRow("recommendations", {
      userId: USER_A,
      date: "2026-06-01",
      recommendationText: "Mehr Schlaf",
      category: "recover",
      priority: 2,
      completed: false,
    });

    const client = buildApp(USER_A);
    await client.delete("/privacy/account");

    // Re-fetch the FHIR export for the same (now-deleted) user id — the route
    // still receives a dbUser via test middleware, matching the real app
    // contract where req.dbUser is looked up before the handler runs, but the
    // underlying tables must be empty now that the cascade has fired.
    const res = await client.get("/privacy/export?format=fhir");
    expect(res.status).toBe(200);
    expect(res.body.resourceType).toBe("Bundle");

    const resources = (res.body.entry as { resource: Record<string, unknown> }[]).map(
      (e) => e.resource.resourceType,
    );
    // Only the bare Patient shell — no Observation/ServiceRequest resources
    // should be derived from the deleted user's (now-gone) scores, daily
    // summaries, or recommendations.
    expect(resources).toEqual(["Patient"]);
  });

  // ---------------------------------------------------------------------------
  // Audit log cascade (#126)
  // ---------------------------------------------------------------------------

  it("audit_log rows are cascade-deleted when the user account is deleted", async () => {
    seedRow("users",     { id: USER_A, email: "a@example.com" });
    seedRow("consents",  { userId: USER_A, consentType: "health_metrics", status: "granted" });
    // Seed several audit entries for user A
    seedRow("audit_log", { userId: USER_A, action: "consent_seeded",         detail: "{}" });
    seedRow("audit_log", { userId: USER_A, action: "wearable_connected",      detail: "{\"provider\":\"oura\"}" });
    seedRow("audit_log", { userId: USER_A, action: "health_data_imported",    detail: "{\"days\":7}" });
    // Seed one entry for user B — must survive the deletion
    seedRow("audit_log", { userId: USER_B, action: "consent_seeded",         detail: "{}" });

    expect(getStore("audit_log").filter((r) => r.userId === USER_A)).toHaveLength(3);

    await buildApp(USER_A).delete("/privacy/account");

    // All of user A's audit rows must be gone
    expect(getStore("audit_log").filter((r) => r.userId === USER_A)).toHaveLength(0);

    // User B's audit rows must be intact
    expect(getStore("audit_log").filter((r) => r.userId === USER_B)).toHaveLength(1);
  });

  it("audit_log rows accumulate during normal activity and are included in the export", async () => {
    seedRow("users",    { id: USER_A, email: "a@example.com" });
    seedRow("consents", { userId: USER_A, consentType: "health_metrics", status: "granted" });
    seedRow("audit_log", { userId: USER_A, action: "consent_updated",    detail: "{\"id\":\"G\",\"status\":\"granted\"}" });
    seedRow("audit_log", { userId: USER_A, action: "data_export_started",detail: "{}" });

    const res = await buildApp(USER_A).get("/privacy/export");
    expect(res.status).toBe(200);
    expect(res.body.auditLog.length).toBeGreaterThanOrEqual(2);
  });

  it("audit_log deletion does not affect other users' rows (isolation check)", async () => {
    seedRow("users",     { id: USER_A, email: "a@example.com" });
    seedRow("users",     { id: USER_B, email: "b@example.com" });
    seedRow("consents",  { userId: USER_A, consentType: "health_metrics", status: "granted" });
    seedRow("consents",  { userId: USER_B, consentType: "health_metrics", status: "granted" });
    seedRow("audit_log", { userId: USER_A, action: "consent_seeded", detail: "{}" });
    seedRow("audit_log", { userId: USER_B, action: "consent_seeded", detail: "{}" });
    seedRow("audit_log", { userId: USER_B, action: "wearable_connected", detail: "{\"provider\":\"whoop\"}" });

    await buildApp(USER_A).delete("/privacy/account");

    // User B must have exactly the 2 rows we seeded
    expect(getStore("audit_log").filter((r) => r.userId === USER_B)).toHaveLength(2);
  });
});
