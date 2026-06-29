/**
 * Integration tests: GET /api/partner/profile and PUT /api/partner/profile.
 *
 * Goal
 * ----
 * Confirm that:
 *   1. Only approved partners can access the profile endpoints (403 otherwise).
 *   2. A partial PUT (e.g. only publicBio) does NOT overwrite services or
 *      availability — the route must be field-present-only, never null-wipe.
 *   3. profileCompletedAt is stamped when all 5 completeness sections are
 *      filled for the first time.
 *   4. GET returns the full profile + completeness object.
 *
 * What is real vs. stubbed
 * ------------------------
 * Real: the Express router, Zod body validation (UpdatePartnerProfileBody),
 * the toProfileResponse / computeCompleteness helpers, and every branch in
 * the route handlers.
 *
 * Stubbed: @workspace/db (in-memory store), drizzle-orm operators, requireAuth
 * (sets req.dbUser from a fixture), writeAudit (no-op), logger (silent).
 *
 * The in-memory db stub faithfully models SELECT/UPDATE/RETURNING so the route
 * executes real query logic without a live Postgres connection.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// In-memory store + fake drizzle db — vi.hoisted so factories can use them
// ---------------------------------------------------------------------------

const { db, tables, resetStores, seedApp } = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  type Col = { _table: string; _name: string };
  type Cond =
    | { op: "and" | "or"; conds: Cond[] }
    | { op: "eq" | "ne"; col: Col; val: unknown };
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
    partnerApplicationsTable: "partner_applications",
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
      default:
        return true;
    }
  };

  const applyOrder = (rows: Row[], orders?: Order[] | null): Row[] => {
    if (!orders || !orders.length) return rows;
    return [...rows].sort((a, b) => {
      for (const o of orders) {
        const isWrapped =
          (o as { op?: string }).op === "asc" ||
          (o as { op?: string }).op === "desc";
        const col = isWrapped ? (o as { col: Col }).col : (o as Col);
        const dir = (o as { op?: string }).op === "desc" ? -1 : 1;
        const c = cmp(a[col._name], b[col._name]);
        if (c !== 0) return c * dir;
      }
      return 0;
    });
  };

  const makeSelect = () => {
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
          resolve(rows.map((r) => ({ ...r })));
        } catch (e) {
          reject(e);
        }
      },
    };
    return builder;
  };

  const makeUpdate = (t: { __table: string }) => {
    const state: {
      where: Cond | null;
      set: Row | null;
      ret: boolean;
    } = { where: null, set: null, ret: false };
    const builder = {
      set(v: Row) {
        state.set = v;
        return builder;
      },
      where(c: Cond) {
        state.where = c;
        return builder;
      },
      returning() {
        state.ret = true;
        return builder;
      },
      then(resolve: (v: Row[]) => void) {
        const matched = store(t.__table).filter((r) =>
          evalCond(state.where, r),
        );
        for (const r of matched) if (state.set) Object.assign(r, state.set);
        resolve(state.ret ? matched.map((r) => ({ ...r })) : []);
      },
    };
    return builder;
  };

  const db = {
    select: () => makeSelect(),
    update: (t: { __table: string }) => makeUpdate(t),
  };

  const resetStores = () => stores.clear();

  /** Seed a partner_applications row with sensible defaults. */
  const seedApp = (overrides: Row = {}): Row => {
    const row: Row = {
      id: globalThis.crypto.randomUUID(),
      userId: "user-123",
      partnerType: "gym",
      status: "approved",
      companyName: "FitStudio",
      contactPerson: "Anna Müller",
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

  return { db, tables, resetStores, seedApp };
});

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

vi.mock("@workspace/db", () => ({
  db,
  partnerApplicationsTable: tables.partnerApplicationsTable,
}));

vi.mock("drizzle-orm", () => ({
  and: (...conds: unknown[]) => ({ op: "and", conds: conds.filter(Boolean) }),
  or: (...conds: unknown[]) => ({ op: "or", conds: conds.filter(Boolean) }),
  eq: (col: unknown, val: unknown) => ({ op: "eq", col, val }),
  ne: (col: unknown, val: unknown) => ({ op: "ne", col, val }),
  asc: (col: unknown) => ({ op: "asc", col }),
  desc: (col: unknown) => ({ op: "desc", col }),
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

// ---------------------------------------------------------------------------
// Import router after all mocks are registered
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
// Tests: GET /api/partner/profile
// ---------------------------------------------------------------------------

describe("GET /api/partner/profile", () => {
  it("returns the profile + completeness for an approved partner", async () => {
    seedApp({
      profileLogoUrl: "https://cdn.example.com/logo.png",
      profilePhotoUrls: '["https://cdn.example.com/photo1.jpg"]',
      profilePublicBio: "Best gym in Berlin.",
      profileServices: '[{"id":"s1","name":"Personal Training","price":80,"currency":"EUR","durationMin":60}]',
      profileAvailability: '[{"dayOfWeek":1,"startTime":"09:00","endTime":"18:00"}]',
    });

    const res = await buildApp().get("/api/partner/profile");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      companyName: "FitStudio",
      city: "Berlin",
      country: "DE",
      logoUrl: "https://cdn.example.com/logo.png",
      publicBio: "Best gym in Berlin.",
    });
    expect(res.body.photoUrls).toHaveLength(1);
    expect(res.body.services).toHaveLength(1);
    expect(res.body.availability).toHaveLength(1);
    expect(res.body.completeness).toMatchObject({
      score: 5,
      total: 5,
      missing: [],
    });
  });

  it("includes profileCompletedAt when it was previously stamped", async () => {
    const completedAt = new Date("2026-02-01T12:00:00Z");
    seedApp({ profileCompletedAt: completedAt });

    const res = await buildApp().get("/api/partner/profile");

    expect(res.status).toBe(200);
    expect(res.body.profileCompletedAt).toBe(completedAt.toISOString());
  });

  it("returns completeness.missing listing unfilled sections", async () => {
    // No logo, no photos, no services, no availability → only bio filled.
    seedApp({ profilePublicBio: "We are great." });

    const res = await buildApp().get("/api/partner/profile");

    expect(res.status).toBe(200);
    expect(res.body.completeness.score).toBe(1);
    expect(res.body.completeness.missing).toContain("Logo");
    expect(res.body.completeness.missing).toContain("Fotos");
    expect(res.body.completeness.missing).toContain("Angebote");
    expect(res.body.completeness.missing).toContain("Verfügbarkeit");
  });

  it("returns 403 for a partner with pending_review status", async () => {
    seedApp({ status: "pending_review" });

    const res = await buildApp().get("/api/partner/profile");

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: "Partner application not approved" });
  });

  it("returns 403 for a partner with rejected status", async () => {
    seedApp({ status: "rejected" });

    const res = await buildApp().get("/api/partner/profile");

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: "Partner application not approved" });
  });

  it("returns 403 for a partner with draft status", async () => {
    seedApp({ status: "draft" });

    const res = await buildApp().get("/api/partner/profile");

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: "Partner application not approved" });
  });

  it("returns 404 when the user has no partner application", async () => {
    // No application seeded.
    const res = await buildApp().get("/api/partner/profile");

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: "No partner application found" });
  });
});

// ---------------------------------------------------------------------------
// Tests: PUT /api/partner/profile — partial update safety
// ---------------------------------------------------------------------------

describe("PUT /api/partner/profile — partial update does not wipe missing fields", () => {
  it("updating only publicBio preserves existing services and availability", async () => {
    seedApp({
      profileLogoUrl: "https://cdn.example.com/logo.png",
      profilePhotoUrls: '["https://cdn.example.com/photo1.jpg"]',
      profilePublicBio: "Old bio.",
      profileServices: '[{"id":"svc-1","name":"Yoga","price":50,"currency":"EUR","durationMin":60}]',
      profileAvailability: '[{"dayOfWeek":3,"startTime":"10:00","endTime":"16:00"}]',
    });

    const res = await buildApp().put("/api/partner/profile").send({
      publicBio: "New updated bio.",
    });

    expect(res.status).toBe(200);
    expect(res.body.publicBio).toBe("New updated bio.");
    // Services and availability must be untouched.
    expect(res.body.services).toHaveLength(1);
    expect(res.body.services[0]).toMatchObject({ id: "svc-1", name: "Yoga" });
    expect(res.body.availability).toHaveLength(1);
    expect(res.body.availability[0]).toMatchObject({ dayOfWeek: 3 });
    // Logo and photos also untouched.
    expect(res.body.logoUrl).toBe("https://cdn.example.com/logo.png");
    expect(res.body.photoUrls).toHaveLength(1);
  });

  it("updating only logoUrl preserves existing bio, services and availability", async () => {
    seedApp({
      profilePublicBio: "Existing bio.",
      profileServices: '[{"id":"svc-2","name":"PT","price":90,"currency":"EUR","durationMin":45}]',
      profileAvailability: '[{"dayOfWeek":1,"startTime":"08:00","endTime":"20:00"}]',
    });

    const res = await buildApp().put("/api/partner/profile").send({
      logoUrl: "https://cdn.example.com/new-logo.png",
    });

    expect(res.status).toBe(200);
    expect(res.body.logoUrl).toBe("https://cdn.example.com/new-logo.png");
    expect(res.body.publicBio).toBe("Existing bio.");
    expect(res.body.services).toHaveLength(1);
    expect(res.body.availability).toHaveLength(1);
  });

  it("updating only services does not touch availability or bio", async () => {
    seedApp({
      profilePublicBio: "Keep this bio.",
      profileAvailability: '[{"dayOfWeek":5,"startTime":"09:00","endTime":"13:00"}]',
      profileServices: "[]",
    });

    const res = await buildApp().put("/api/partner/profile").send({
      services: [
        { id: "svc-new", name: "Boxing", price: 70, currency: "EUR", durationMin: 60 },
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body.services).toHaveLength(1);
    expect(res.body.services[0].name).toBe("Boxing");
    // Availability and bio untouched.
    expect(res.body.availability).toHaveLength(1);
    expect(res.body.publicBio).toBe("Keep this bio.");
  });

  it("sending an empty request body (no fields) does not wipe any data", async () => {
    seedApp({
      profileLogoUrl: "https://cdn.example.com/logo.png",
      profilePhotoUrls: '["https://cdn.example.com/photo.jpg"]',
      profilePublicBio: "Important bio.",
      profileServices: '[{"id":"s3","name":"Swim","price":40,"currency":"EUR","durationMin":45}]',
      profileAvailability: '[{"dayOfWeek":2,"startTime":"07:00","endTime":"11:00"}]',
    });

    // An empty body passes Zod (all fields are optional).
    const res = await buildApp().put("/api/partner/profile").send({});

    expect(res.status).toBe(200);
    expect(res.body.logoUrl).toBe("https://cdn.example.com/logo.png");
    expect(res.body.publicBio).toBe("Important bio.");
    expect(res.body.services).toHaveLength(1);
    expect(res.body.availability).toHaveLength(1);
    expect(res.body.photoUrls).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Tests: PUT /api/partner/profile — 403 for non-approved partners
// ---------------------------------------------------------------------------

describe("PUT /api/partner/profile — 403 for non-approved status", () => {
  it.each([
    "pending_review",
    "rejected",
    "draft",
    "needs_more_info",
    "suspended",
  ] as const)(
    "returns 403 for status '%s'",
    async (status) => {
      seedApp({ status });

      const res = await buildApp()
        .put("/api/partner/profile")
        .send({ publicBio: "Should not be saved." });

      expect(res.status).toBe(403);
      expect(res.body).toMatchObject({
        error: "Partner application not approved",
      });
    },
  );

  it("returns 404 when no application exists (never reaches status check)", async () => {
    const res = await buildApp()
      .put("/api/partner/profile")
      .send({ publicBio: "Ghost update." });

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: "No partner application found" });
  });
});

// ---------------------------------------------------------------------------
// Tests: PUT /api/partner/profile — profileCompletedAt stamping
// ---------------------------------------------------------------------------

describe("PUT /api/partner/profile — profileCompletedAt stamping", () => {
  it("stamps profileCompletedAt when all 5 sections are filled for the first time", async () => {
    // Seed with 4 of 5 sections already filled; the PUT will add the logo.
    seedApp({
      profilePhotoUrls: '["https://cdn.example.com/p1.jpg"]',
      profilePublicBio: "Great gym.",
      profileServices: '[{"id":"s1","name":"Yoga","price":50,"currency":"EUR","durationMin":60}]',
      profileAvailability: '[{"dayOfWeek":1,"startTime":"09:00","endTime":"17:00"}]',
      profileCompletedAt: null,
    });

    const res = await buildApp().put("/api/partner/profile").send({
      logoUrl: "https://cdn.example.com/logo-final.png",
    });

    expect(res.status).toBe(200);
    expect(res.body.profileCompletedAt).not.toBeNull();
    // Should be a valid ISO timestamp close to now.
    const ts = new Date(res.body.profileCompletedAt as string).getTime();
    expect(ts).toBeGreaterThan(Date.now() - 5_000);
    // Completeness score must now be 5/5.
    expect(res.body.completeness.score).toBe(5);
    expect(res.body.completeness.missing).toHaveLength(0);
  });

  it("does not overwrite an already-set profileCompletedAt on a subsequent update", async () => {
    const existingDate = new Date("2026-03-10T08:00:00Z");
    seedApp({
      profileLogoUrl: "https://cdn.example.com/logo.png",
      profilePhotoUrls: '["https://cdn.example.com/p1.jpg"]',
      profilePublicBio: "Already complete.",
      profileServices: '[{"id":"s1","name":"Pilates","price":60,"currency":"EUR","durationMin":50}]',
      profileAvailability: '[{"dayOfWeek":4,"startTime":"10:00","endTime":"14:00"}]',
      profileCompletedAt: existingDate,
    });

    const res = await buildApp().put("/api/partner/profile").send({
      publicBio: "Updated bio after completion.",
    });

    expect(res.status).toBe(200);
    // profileCompletedAt must remain the original date, not be re-stamped.
    expect(res.body.profileCompletedAt).toBe(existingDate.toISOString());
  });

  it("does not stamp profileCompletedAt when only some sections are filled after the update", async () => {
    // Only bio is being set; other sections are still empty → not complete.
    seedApp({ profileCompletedAt: null });

    const res = await buildApp().put("/api/partner/profile").send({
      publicBio: "Partial update.",
    });

    expect(res.status).toBe(200);
    expect(res.body.profileCompletedAt).toBeNull();
    expect(res.body.completeness.score).toBeLessThan(5);
  });
});
