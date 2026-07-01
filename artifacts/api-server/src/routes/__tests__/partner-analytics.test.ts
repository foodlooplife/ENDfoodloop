/**
 * Regression test: GET /api/partner/analytics
 *
 * Goal
 * ----
 * Confirm that the small-group privacy guard is enforced server-side:
 *   1. When a partner cohort has fewer than 10 active participants in the
 *      requested date range, the response must contain NO numeric metric
 *      values — every field must be null.
 *   2. When the cohort is >= 10, numeric values are returned.
 *   3. The endpoint rejects partners that are not approved (403).
 *   4. The endpoint validates from/to date params (400 on bad input).
 *
 * What is real vs. stubbed
 * ------------------------
 * Real: the Express router, Zod query validation, MIN_COHORT_N guard logic.
 * Stubbed: @workspace/db (in-memory store), drizzle-orm operators,
 *          requireAuth (sets req.dbUser), writeAudit, logger.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// In-memory store + fake drizzle db — vi.hoisted
// ---------------------------------------------------------------------------

const { db, tables, resetStores, seedApp, seedEvents } = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  type Col = { _table: string; _name: string };
  type Cond =
    | { op: "and" | "or"; conds: Cond[] }
    | { op: "eq" | "ne"; col: Col; val: unknown }
    | { op: "gte" | "lte"; col: Col; val: unknown };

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
    partnerApplicationsTable: "partner_applications",
    partnerEventsTable: "partner_events",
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
      case "gte": {
        const rv = row[cond.col._name];
        const cv = cond.val;
        if (rv instanceof Date && cv instanceof Date) return rv >= cv;
        return (rv as number) >= (cv as number);
      }
      case "lte": {
        const rv = row[cond.col._name];
        const cv = cond.val;
        if (rv instanceof Date && cv instanceof Date) return rv <= cv;
        return (rv as number) <= (cv as number);
      }
      default:
        return true;
    }
  };

  const makeSelect = () => {
    const state: {
      tableName: string;
      where: Cond | null;
      limit: number | null;
    } = { tableName: "", where: null, limit: null };
    const builder = {
      from(t: { __table: string }) {
        state.tableName = t.__table;
        return builder;
      },
      where(c: Cond) {
        state.where = c;
        return builder;
      },
      orderBy(..._o: unknown[]) {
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
          if (state.limit != null) rows = rows.slice(0, state.limit);
          resolve(rows.map((r) => ({ ...r })));
        } catch (e) {
          reject(e);
        }
      },
    };
    return builder;
  };

  const db = {
    select: () => makeSelect(),
    update: (_t: { __table: string }) => ({
      set: (_v: Row) => ({
        where: (_c: Cond) => ({
          returning: () => ({
            then: (resolve: (v: Row[]) => void) => resolve([]),
          }),
        }),
      }),
    }),
  };

  const resetStores = () => stores.clear();

  const seedApp = (overrides: Row = {}): Row => {
    const row: Row = {
      id: globalThis.crypto.randomUUID(),
      userId: "user-123",
      partnerType: "gym",
      status: "approved",
      companyName: "FitStudio",
      contactPerson: "Anna",
      email: "anna@fitstudio.de",
      phone: null,
      website: null,
      instagram: null,
      country: "DE",
      city: "Berlin",
      offerDescription: "Premium Gym",
      supportedPillars: '["move","recover"]',
      documents: "[]",
      complianceAccepted: true,
      termsAccepted: true,
      profileLogoUrl: null,
      profilePhotoUrls: "[]",
      profilePublicBio: null,
      profileServices: "[]",
      profileAvailability: "[]",
      profileCompletedAt: null,
      approvedAt: new Date("2026-01-15T10:00:00Z"),
      createdAt: new Date("2026-01-01T10:00:00Z"),
      updatedAt: new Date("2026-01-01T10:00:00Z"),
      ...overrides,
    };
    store("partner_applications").push(row);
    return row;
  };

  /**
   * Seed N partner events for a given partnerId in the requested date range.
   * Each event is one unique user (distinct userId), so N events = N participants.
   */
  const seedEvents = (partnerId: string, count: number, date = "2026-06-15"): Row[] => {
    const rows: Row[] = [];
    for (let i = 0; i < count; i++) {
      const row: Row = {
        id: globalThis.crypto.randomUUID(),
        userId: globalThis.crypto.randomUUID(),
        partnerId,
        eventType: "check_in",
        bookingId: null,
        status: "completed",
        scoreImpactJson: null,
        createdAt: new Date(`${date}T10:00:00Z`),
      };
      store("partner_events").push(row);
      rows.push(row);
    }
    return rows;
  };

  return { db, tables, resetStores, seedApp, seedEvents };
});

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

vi.mock("@workspace/db", () => ({
  db,
  partnerApplicationsTable: tables.partnerApplicationsTable,
  partnerEventsTable: tables.partnerEventsTable,
}));

vi.mock("drizzle-orm", () => ({
  and: (...conds: unknown[]) => ({ op: "and", conds: conds.filter(Boolean) }),
  or: (...conds: unknown[]) => ({ op: "or", conds: conds.filter(Boolean) }),
  eq: (col: unknown, val: unknown) => ({ op: "eq", col, val }),
  ne: (col: unknown, val: unknown) => ({ op: "ne", col, val }),
  gte: (col: unknown, val: unknown) => ({ op: "gte", col, val }),
  lte: (col: unknown, val: unknown) => ({ op: "lte", col, val }),
  asc: (col: unknown) => ({ op: "asc", col }),
  desc: (col: unknown) => ({ op: "desc", col }),
  sql: (s: TemplateStringsArray) => s.join(""),
  count: () => ({ _tag: "count" }),
}));

vi.mock("../../lib/auth", () => ({
  requireAuth: (req: Request, res: Response, next: NextFunction) => {
    if (!req.dbUser) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    next();
  },
}));

vi.mock("../../lib/audit", () => ({
  writeAudit: vi.fn(async () => {}),
}));

vi.mock("../../lib/logger", () => ({
  logger: {
    info: () => {},
    warn: () => {},
    error: () => {},
    debug: () => {},
    child: () => ({
      info: () => {},
      warn: () => {},
      error: () => {},
      debug: () => {},
    }),
  },
}));

vi.mock("../../lib/mail/mailer", () => ({
  sendPartnerProfileCompletedEmail: vi.fn(async () => {}),
}));

// ---------------------------------------------------------------------------
// Import router after mocks
// ---------------------------------------------------------------------------

import partnerRouter from "../partner";

// ---------------------------------------------------------------------------
// Test app factory
// ---------------------------------------------------------------------------

function buildApp(userId = "user-123") {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    req.dbUser = { id: userId } as Request["dbUser"];
    next();
  });
  app.use("/api/partner", partnerRouter);
  return supertest(app);
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  resetStores();
});

// ---------------------------------------------------------------------------
// Tests: GET /api/partner/analytics — small-group privacy guard
// ---------------------------------------------------------------------------

describe("GET /api/partner/analytics — small-group privacy guard (n < 10)", () => {
  it("suppresses all numeric metrics when the cohort has exactly 9 participants", async () => {
    const app = seedApp();
    seedEvents(String(app.id), 9, "2026-06-15");

    const res = await buildApp().get(
      "/api/partner/analytics?from=2026-06-01&to=2026-06-30",
    );

    expect(res.status).toBe(200);
    expect(res.body.suppressed).toBe(true);
    expect(res.body.participantCount).toBe(9);

    // No numeric metric values must be present
    const numericFields = ["avgScore", "adherence", "engagement", "checkIns"];
    for (const field of numericFields) {
      expect(res.body.metrics[field]).toBeNull();
    }
  });

  it("returns numeric metrics when the cohort has exactly 10 participants", async () => {
    const app = seedApp();
    seedEvents(String(app.id), 10, "2026-06-15");

    const res = await buildApp().get(
      "/api/partner/analytics?from=2026-06-01&to=2026-06-30",
    );

    expect(res.status).toBe(200);
    expect(res.body.suppressed).toBe(false);
    expect(res.body.participantCount).toBe(10);
    expect(typeof res.body.metrics.checkIns).toBe("number");
  });

  it("returns numeric metrics when the cohort has more than 10 participants", async () => {
    const app = seedApp();
    seedEvents(String(app.id), 24, "2026-06-15");

    const res = await buildApp().get(
      "/api/partner/analytics?from=2026-06-01&to=2026-06-30",
    );

    expect(res.status).toBe(200);
    expect(res.body.suppressed).toBe(false);
    expect(res.body.participantCount).toBe(24);
  });

  it("returns 0 participants and suppressed=true when no events exist in the range", async () => {
    seedApp();

    const res = await buildApp().get(
      "/api/partner/analytics?from=2026-06-01&to=2026-06-30",
    );

    expect(res.status).toBe(200);
    expect(res.body.suppressed).toBe(true);
    expect(res.body.participantCount).toBe(0);
    const numericFields = ["avgScore", "adherence", "engagement", "checkIns"];
    for (const field of numericFields) {
      expect(res.body.metrics[field]).toBeNull();
    }
  });

  it("only counts events within the requested date range", async () => {
    const app = seedApp();
    // 9 events in range
    seedEvents(String(app.id), 9, "2026-06-15");
    // 5 events outside range (July)
    seedEvents(String(app.id), 5, "2026-07-15");

    const res = await buildApp().get(
      "/api/partner/analytics?from=2026-06-01&to=2026-06-30",
    );

    expect(res.status).toBe(200);
    expect(res.body.suppressed).toBe(true);
    expect(res.body.participantCount).toBe(9);
  });
});

// ---------------------------------------------------------------------------
// Tests: GET /api/partner/analytics — access control
// ---------------------------------------------------------------------------

describe("GET /api/partner/analytics — access control", () => {
  it("returns 403 for a non-approved (pending) partner", async () => {
    seedApp({ status: "pending_review" });

    const res = await buildApp().get(
      "/api/partner/analytics?from=2026-06-01&to=2026-06-30",
    );

    expect(res.status).toBe(403);
    expect(res.body.error).toBeDefined();
  });

  it("returns 404 when partner has no application", async () => {
    const res = await buildApp().get(
      "/api/partner/analytics?from=2026-06-01&to=2026-06-30",
    );

    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// Tests: GET /api/partner/analytics — input validation
// ---------------------------------------------------------------------------

describe("GET /api/partner/analytics — input validation", () => {
  it("returns 400 when from param is missing", async () => {
    seedApp();
    const res = await buildApp().get("/api/partner/analytics?to=2026-06-30");
    expect(res.status).toBe(400);
  });

  it("returns 400 when to param is missing", async () => {
    seedApp();
    const res = await buildApp().get("/api/partner/analytics?from=2026-06-01");
    expect(res.status).toBe(400);
  });

  it("returns 400 when dates are not valid ISO date strings", async () => {
    seedApp();
    const res = await buildApp().get(
      "/api/partner/analytics?from=not-a-date&to=also-not",
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 when from is after to", async () => {
    seedApp();
    const res = await buildApp().get(
      "/api/partner/analytics?from=2026-07-01&to=2026-06-01",
    );
    expect(res.status).toBe(400);
  });
});
