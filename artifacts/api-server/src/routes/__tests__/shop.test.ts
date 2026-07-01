import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import express, { type Request, type Response, type NextFunction } from "express";

// ---------------------------------------------------------------------------
// Mock @workspace/db so no real DB is needed
// ---------------------------------------------------------------------------

const mockReturning = vi.fn();
const mockValues = vi.fn();
const mockWhere = vi.fn();
const mockFrom = vi.fn();
const mockSet = vi.fn();

vi.mock("@workspace/db", () => ({
  db: {
    select: () => ({ from: mockFrom }),
    insert: () => ({ values: mockValues }),
    update: () => ({ set: mockSet }),
  },
  shopProductsTable: { active: "active", pillar: "pillar", category: "category" },
  shopOrdersTable: {},
  shopOrderItemsTable: {},
}));

vi.mock("drizzle-orm", () => ({
  eq: (col: string, val: unknown) => ({ col, val }),
  and: (...args: unknown[]) => args,
  gte: (col: string, val: unknown) => ({ col, val, op: "gte" }),
  lte: (col: string, val: unknown) => ({ col, val, op: "lte" }),
  desc: (col: string) => ({ col, dir: "desc" }),
  count: (col?: string) => ({ col, fn: "count" }),
  inArray: (col: string, vals: unknown[]) => ({ col, vals }),
}));

// Mock auth middleware — inject a fake dbUser
vi.mock("../../lib/auth", () => ({
  requireAuth: (req: Request, _res: Response, next: NextFunction) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (req as any).dbUser = { id: "user-001" };
    next();
  },
  requireRole:
    (..._roles: string[]) =>
    (_req: Request, _res: Response, next: NextFunction) =>
      next(),
}));

const fakeProducts = [
  {
    id: "aaaaaaaa-0000-0000-0000-000000000001",
    name: "Test Produkt",
    brand: "Test Brand",
    category: "fuel",
    pillar: "fuel",
    pillarTags: [],
    triggerTags: [],
    evidenceTier: 1,
    priceCents: 1999,
    currency: "eur",
    isService: false,
    active: true,
    placeholder: false,
    requiresConsent: false,
    tierAccess: "free",
    refillAfterDays: null,
    partnerId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

// ---------------------------------------------------------------------------
// Build test app
// ---------------------------------------------------------------------------

async function buildApp() {
  const mod = await import("../shop");
  const shopRouter = mod.default;
  const { adminShopRouter } = mod;
  const app = express();
  app.use(express.json());
  app.use("/shop", shopRouter);
  app.use("/admin/shop", adminShopRouter);
  return app;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("GET /shop/products", () => {
  beforeEach(() => {
    mockFrom.mockReturnValue({ where: mockWhere });
    mockWhere.mockResolvedValue(fakeProducts);
  });

  it("returns product list", async () => {
    const app = await buildApp();
    const res = await request(app).get("/shop/products");
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("products");
    expect(Array.isArray(res.body.products)).toBe(true);
  });
});

describe("POST /shop/orders", () => {
  beforeEach(() => {
    const fakeOrder = {
      id: "order-001",
      confirmationCode: "FL1234",
      status: "confirmed",
      totalCents: 1999,
      createdAt: new Date().toISOString(),
    };
    mockReturning.mockResolvedValue([fakeOrder]);
    mockValues.mockReturnValue({ returning: mockReturning });
  });

  it("rejects empty items array", async () => {
    const app = await buildApp();
    const res = await request(app)
      .post("/shop/orders")
      .send({ items: [], totalCents: 0 });
    expect(res.status).toBe(400);
  });

  it("rejects missing totalCents", async () => {
    const app = await buildApp();
    const res = await request(app)
      .post("/shop/orders")
      .send({
        items: [
          {
            productId: "aaaaaaaa-0000-0000-0000-000000000001",
            productName: "Test",
            qty: 1,
            unitPriceCents: 1999,
          },
        ],
      });
    expect(res.status).toBe(400);
  });
});

describe("GET /admin/shop/products", () => {
  beforeEach(() => {
    mockFrom.mockReturnValue({ where: mockWhere });
    mockWhere.mockResolvedValue(fakeProducts);
  });

  it("returns all products for admin", async () => {
    const app = await buildApp();
    const res = await request(app).get("/admin/shop/products");
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("products");
  });
});

describe("POST /admin/shop/products", () => {
  it("rejects missing required fields", async () => {
    const app = await buildApp();
    const res = await request(app)
      .post("/admin/shop/products")
      .send({ brand: "Test" });
    expect(res.status).toBe(400);
  });
});

describe("PATCH /admin/shop/products/:id", () => {
  beforeEach(() => {
    mockSet.mockReturnValue({ where: mockWhere });
    mockWhere.mockResolvedValue([fakeProducts[0]]);
  });

  it("rejects missing required fields", async () => {
    const app = await buildApp();
    const res = await request(app)
      .patch("/admin/shop/products/aaaaaaaa-0000-0000-0000-000000000001")
      .send({ brand: "Only Brand" });
    expect(res.status).toBe(400);
  });
});
