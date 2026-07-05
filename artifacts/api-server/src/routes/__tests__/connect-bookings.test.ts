/**
 * Integration tests: Connect Bookings API
 *
 * Coverage:
 *   A. POST /connect/bookings     — 201 created, 400 missing fields, validation
 *   B. GET  /connect/bookings     — returns user bookings
 *   C. PATCH /connect/bookings/:id/cancel — own booking, not found
 *   D. GET  /connect/partners/:id/slots  — demo partner returns empty
 *
 * Pattern follows partner-profile.test.ts:
 *   vi.hoisted → vi.mock → import router → buildApp → describe blocks
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ── 1. In-memory store ────────────────────────────────────────────────────────

const { store, resetStores, seedBooking, seedPartnerApplication, idGen } = vi.hoisted(() => {
  const stores = new Map<string, Record<string, unknown>[]>();

  function store(name: string): Record<string, unknown>[] {
    if (!stores.has(name)) stores.set(name, []);
    return stores.get(name)!;
  }

  let counter = 0;
  const idGen = () => `uuid-${++counter}`;

  function seedPartnerApplication(data: Partial<Record<string, unknown>> = {}) {
    const row: Record<string, unknown> = {
      id: "11111111-1111-1111-1111-111111111111",
      userId: "partner-user-1",
      status: "approved",
      companyName: "Real Studio GmbH",
      profileIsPublished: true,
      profileCompletedAt: new Date(),
      profileServices: JSON.stringify([{ id: "s1", name: "Yin Restore", durationMin: 60 }]),
      profileAvailability: JSON.stringify([{ dayOfWeek: 0, openTime: "18:45" }]),
      ...data,
    };
    store("partner_applications").push(row);
    return row;
  }

  function seedBooking(data: Partial<Record<string, unknown>> = {}) {
    const row: Record<string, unknown> = {
      id: idGen(),
      userId: "user-123",
      partnerId: "p1",
      partnerName: "Demo Studio",
      sessionDate: "2026-07-15",
      sessionTime: "18:00",
      sessionType: "Yoga Flow",
      status: "pending",
      notes: null,
      confirmationCode: "AAAA1111",
      createdAt: new Date(),
      updatedAt: new Date(),
      ...data,
    };
    store("bookings").push(row);
    return row;
  }

  function resetStores() {
    stores.clear();
  }

  return { store, resetStores, seedBooking, seedPartnerApplication, idGen };
});

// ── 2. DB mock ────────────────────────────────────────────────────────────────

vi.mock("@workspace/db", () => {
  const makeTable = (name: string) => new Proxy({ __table: name } as Record<string | symbol, unknown>, {
    get(t: Record<string | symbol, unknown>, p: string | symbol) { return p in t ? t[p] : { _col: p, _table: name }; },
  });

  const bookingsTable = makeTable("bookings");
  const partnerApplicationsTable = makeTable("partner_applications");

  const db = {
    select: () => ({
      from: (t: { __table: string }) => ({
        where: (_: unknown) => ({
          orderBy: (_: unknown) => Promise.resolve(store(t.__table)),
          limit: (_: number) => Promise.resolve(store(t.__table).slice(0, 1)),
        }),
        limit: (_: number) => Promise.resolve(store(t.__table).slice(0, 1)),
      }),
    }),
    insert: (t: { __table: string }) => ({
      values: (vals: Record<string, unknown>) => ({
        returning: () => {
          const row = {
            id: idGen(),
            status: "pending",
            createdAt: new Date(),
            updatedAt: new Date(),
            notes: null,
            ...vals,
          };
          store(t.__table).push(row);
          return Promise.resolve([row]);
        },
      }),
    }),
    update: (t: { __table: string }) => ({
      set: (patch: Record<string, unknown>) => ({
        where: (_: unknown) => ({
          returning: () => {
            const rows = store(t.__table);
            if (rows.length > 0) Object.assign(rows[0], patch);
            return Promise.resolve(rows.slice(0, 1));
          },
        }),
      }),
    }),
  };

  return { db, bookingsTable, partnerApplicationsTable };
});

// ── 3. Drizzle-orm mock ───────────────────────────────────────────────────────

vi.mock("drizzle-orm", () => ({
  eq: (col: unknown, val: unknown) => ({ op: "eq", col, val }),
  and: (...conds: unknown[]) => ({ op: "and", conds: conds.filter(Boolean) }),
  desc: (col: unknown) => ({ op: "desc", col }),
}));

// ── 4. Auth + logger mocks ────────────────────────────────────────────────────

vi.mock("../../lib/auth", () => ({
  requireAuth: (req: Request, _res: Response, next: NextFunction) => {
    if (!(req as unknown as Record<string, unknown>).dbUser) {
      _res.status(401).json({ error: "unauthorized" });
      return;
    }
    next();
  },
}));

vi.mock("../../lib/logger", () => ({
  logger: {
    info: () => {},
    warn: () => {},
    error: () => {},
    debug: () => {},
  },
}));

// ── 5. Import router (AFTER all vi.mock calls) ────────────────────────────────

import connectRouter from "../connect";

// ── 6. App factory ────────────────────────────────────────────────────────────

const USER = { id: "user-123", email: "user@test.com", role: "user" as const };

function buildApp(user = USER) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    (req as unknown as Record<string, unknown>).dbUser = user;
    next();
  });
  app.use("/connect", connectRouter);
  return app;
}

// ── 7. Tests ──────────────────────────────────────────────────────────────────

describe("POST /connect/bookings", () => {
  beforeEach(resetStores);

  it("201 — creates booking with 8-char confirmation code", async () => {
    const res = await supertest(buildApp())
      .post("/connect/bookings")
      .send({
        partnerId: "p1",
        partnerName: "Prana Yoga",
        sessionDate: "2026-07-20",
        sessionTime: "18:45",
        sessionType: "Yin Restore",
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      partnerId: "p1",
      partnerName: "Prana Yoga",
      sessionDate: "2026-07-20",
      status: "pending",
    });
    expect(typeof res.body.confirmationCode).toBe("string");
    expect(res.body.confirmationCode).toHaveLength(8);
    // No ambiguous chars (O/I/0/1 excluded)
    expect(res.body.confirmationCode).toMatch(/^[A-Z2-9]{8}$/);
    expect(res.body.id).toBeTruthy();
  });

  it("400 — missing sessionDate", async () => {
    const res = await supertest(buildApp())
      .post("/connect/bookings")
      .send({
        partnerId: "p1",
        partnerName: "Studio",
        sessionTime: "09:00",
        sessionType: "Flow",
      });
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });

  it("400 — sessionDate wrong format (German notation)", async () => {
    const res = await supertest(buildApp())
      .post("/connect/bookings")
      .send({
        partnerId: "p1",
        partnerName: "Studio",
        sessionDate: "20.07.2026", // must be YYYY-MM-DD
        sessionTime: "09:00",
        sessionType: "Flow",
      });
    expect(res.status).toBe(400);
  });

  it("201 — optional notes field is accepted", async () => {
    const res = await supertest(buildApp())
      .post("/connect/bookings")
      .send({
        partnerId: "p2",
        partnerName: "Move Studio",
        sessionDate: "2026-08-01",
        sessionTime: "07:30",
        sessionType: "Mobility",
        notes: "Knie schonen bitte",
      });
    expect(res.status).toBe(201);
  });
});

describe("POST /connect/bookings — live partner authorization", () => {
  beforeEach(resetStores);

  it("400 — rejects an unknown/unrecognized partnerId (not live-, not demo)", async () => {
    const res = await supertest(buildApp())
      .post("/connect/bookings")
      .send({
        partnerId: "totally-made-up-id",
        partnerName: "Fake Studio",
        sessionDate: "2026-07-20",
        sessionTime: "18:45",
        sessionType: "Yin Restore",
      });
    expect(res.status).toBe(400);
  });

  it("404 — rejects a live- partnerId with no matching partner application", async () => {
    const res = await supertest(buildApp())
      .post("/connect/bookings")
      .send({
        partnerId: "live-11111111-1111-1111-1111-111111111111",
        partnerName: "Fake Studio",
        sessionDate: "2026-07-20",
        sessionTime: "18:45",
        sessionType: "Yin Restore",
      });
    expect(res.status).toBe(404);
  });

  it("404 — rejects a live partnerId that exists but is not approved/published", async () => {
    seedPartnerApplication({ status: "pending" });
    const res = await supertest(buildApp())
      .post("/connect/bookings")
      .send({
        partnerId: "live-11111111-1111-1111-1111-111111111111",
        partnerName: "Attacker Supplied Name",
        sessionDate: "2026-07-20",
        sessionTime: "18:45",
        sessionType: "Yin Restore",
      });
    expect(res.status).toBe(404);
  });

  it("400 — rejects a slot the partner never published (spoofed sessionType/time)", async () => {
    seedPartnerApplication();
    const res = await supertest(buildApp())
      .post("/connect/bookings")
      .send({
        partnerId: "live-11111111-1111-1111-1111-111111111111",
        partnerName: "Attacker Supplied Name",
        sessionDate: "2026-07-20", // a Monday, dayOfWeek 0
        sessionTime: "23:59", // not an offered openTime
        sessionType: "Made Up Session",
        notes: "spam",
      });
    expect(res.status).toBe(400);
  });

  it("201 — accepts a genuinely offered slot and overrides client-supplied partnerName", async () => {
    seedPartnerApplication();
    // 2026-07-20 is a Monday → isoDay 0, matching the seeded availability window.
    const res = await supertest(buildApp())
      .post("/connect/bookings")
      .send({
        partnerId: "live-11111111-1111-1111-1111-111111111111",
        partnerName: "Attacker Supplied Name",
        sessionDate: "2026-07-20",
        sessionTime: "18:45",
        sessionType: "Yin Restore",
      });
    expect(res.status).toBe(201);
    expect(res.body.partnerName).toBe("Real Studio GmbH");
    expect(res.body.partnerId).toBe("live-11111111-1111-1111-1111-111111111111");
  });
});

describe("GET /connect/bookings", () => {
  beforeEach(resetStores);

  it("200 — returns bookings array (may be empty)", async () => {
    const res = await supertest(buildApp()).get("/connect/bookings");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.bookings)).toBe(true);
  });

  it("200 — includes seeded bookings", async () => {
    seedBooking({ userId: "user-123" });
    seedBooking({ userId: "user-123", sessionDate: "2026-08-05" });

    const res = await supertest(buildApp()).get("/connect/bookings");
    expect(res.status).toBe(200);
    expect(res.body.bookings.length).toBeGreaterThanOrEqual(1);
  });
});

describe("PATCH /connect/bookings/:id/cancel", () => {
  beforeEach(resetStores);

  it("200 — cancels own booking", async () => {
    const booking = seedBooking({ userId: "user-123", status: "pending" });
    const res = await supertest(buildApp()).patch(
      `/connect/bookings/${String(booking.id)}/cancel`,
    );
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("cancelled");
  });

  it("404 — booking not found returns 404", async () => {
    const res = await supertest(buildApp()).patch(
      "/connect/bookings/non-existent-uuid/cancel",
    );
    expect(res.status).toBe(404);
  });

  it("403 — cannot cancel another user's booking", async () => {
    // Seed a booking owned by a DIFFERENT user
    const booking = seedBooking({ userId: "other-user-456", status: "pending" });
    // current user is USER (id: "user-123")
    const res = await supertest(buildApp()).patch(
      `/connect/bookings/${String(booking.id)}/cancel`,
    );
    expect(res.status).toBe(403);
  });

  it("403 — cannot cancel a completed booking", async () => {
    const booking = seedBooking({ userId: "user-123", status: "completed" });
    const res = await supertest(buildApp()).patch(
      `/connect/bookings/${String(booking.id)}/cancel`,
    );
    expect(res.status).toBe(403);
  });
});

describe("GET /connect/partners/:id/slots", () => {
  beforeEach(resetStores);

  it("200 — demo partner (non-UUID) returns empty slots", async () => {
    const res = await supertest(buildApp()).get("/connect/partners/p1/slots");
    expect(res.status).toBe(200);
    expect(res.body.partnerId).toBe("p1");
    expect(res.body.slots).toEqual([]);
  });

  it("200 — live- prefix with invalid UUID returns empty slots", async () => {
    const res = await supertest(buildApp()).get(
      "/connect/partners/live-notauuid/slots",
    );
    expect(res.status).toBe(200);
    expect(res.body.slots).toEqual([]);
  });
});
