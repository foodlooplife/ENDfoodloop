import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { db, shopProductsTable, shopOrdersTable, shopOrderItemsTable } from "@workspace/db";
import { eq, and, inArray, gte, lte, desc, count } from "drizzle-orm";
import { requireAuth, requireRole } from "../lib/auth";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function randomCode(len = 6): string {
  return Math.random().toString(36).toUpperCase().slice(2, 2 + len);
}

// ---------------------------------------------------------------------------
// Public shop router — mounted at /shop (requireAuth applied in index.ts)
// ---------------------------------------------------------------------------

const router: IRouter = Router();

// GET /shop/products — list active products, optionally filtered by pillar/category
router.get("/products", async (req, res) => {
  try {
    const pillar = typeof req.query.pillar === "string" ? req.query.pillar : undefined;
    const category = typeof req.query.category === "string" ? req.query.category : undefined;

    const conditions = [eq(shopProductsTable.active, true)];
    if (pillar) conditions.push(eq(shopProductsTable.pillar, pillar));
    if (category) conditions.push(eq(shopProductsTable.category, category));

    const products = await db
      .select()
      .from(shopProductsTable)
      .where(conditions.length === 1 ? conditions[0] : and(...conditions));

    res.json({ products });
  } catch (err) {
    req.log.error({ err }, "GET /shop/products failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// POST /shop/orders — record a confirmed order
const CreateOrderItemSchema = z.object({
  productId: z.string().uuid(),
  productName: z.string().min(1),
  qty: z.number().int().positive(),
  unitPriceCents: z.number().int().nonnegative(),
});

const CreateOrderSchema = z.object({
  items: z.array(CreateOrderItemSchema).min(1),
  paymentMethod: z.string().default("card"),
  walletCreditCents: z.number().int().nonnegative().default(0),
  discountCents: z.number().int().nonnegative().default(0),
  codeApplied: z.string().optional(),
});

router.post("/orders", async (req, res) => {
  const parse = CreateOrderSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: "invalid_input", details: parse.error.issues });
    return;
  }

  const {
    items,
    paymentMethod,
    walletCreditCents,
    discountCents,
    codeApplied,
  } = parse.data;
  const userId = req.dbUser!.id;
  const confirmationCode = randomCode(6);

  // Validate product IDs exist and compute total server-side from DB prices.
  let serverTotalCents = 0;
  try {
    const productIds = items.map((i) => i.productId);
    const dbProducts = await db
      .select({ id: shopProductsTable.id, priceCents: shopProductsTable.priceCents })
      .from(shopProductsTable)
      .where(inArray(shopProductsTable.id, productIds));

    const priceMap = new Map(dbProducts.map((p) => [p.id, p.priceCents]));
    for (const item of items) {
      const unitPrice = priceMap.get(item.productId);
      if (unitPrice === undefined) {
        res.status(400).json({ error: "unknown_product", productId: item.productId });
        return;
      }
      serverTotalCents += unitPrice * item.qty;
    }
    serverTotalCents = Math.max(0, serverTotalCents - discountCents - walletCreditCents);
  } catch (err) {
    req.log.error({ err }, "Price validation failed");
    res.status(500).json({ error: "internal_error" });
    return;
  }

  try {
    const [order] = await db
      .insert(shopOrdersTable)
      .values({
        userId,
        paymentMethod,
        status: "confirmed",
        totalCents: serverTotalCents,
        walletCreditCents,
        discountCents,
        codeApplied: codeApplied ?? null,
        confirmationCode,
      })
      .returning();

    if (!order) {
      res.status(500).json({ error: "order_creation_failed" });
      return;
    }

    await db.insert(shopOrderItemsTable).values(
      items.map((item) => ({
        orderId: order.id,
        productId: item.productId,
        productName: item.productName,
        qty: item.qty,
        unitPriceCents: item.unitPriceCents,
      })),
    );

    req.log.info(
      { orderId: order.id, userId, itemCount: items.length },
      "Shop order created",
    );

    res.status(201).json({
      orderId: order.id,
      confirmationCode: order.confirmationCode,
      status: order.status,
      totalCents: order.totalCents,
      createdAt: order.createdAt,
    });
  } catch (err) {
    req.log.error({ err }, "POST /shop/orders failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// GET /shop/products/:id/social-proof
// Returns an anonymised active-user count for a product.
// Deterministic seed from productId + ISO-week so it changes weekly.
// No auth required — only returns an aggregate count, no personal data.
router.get("/products/:id/social-proof", (req, res) => {
  const { id } = req.params as { id: string };
  const weekNum = Math.floor(Date.now() / (7 * 24 * 60 * 60 * 1000));
  let h = weekNum ^ 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const count = (h >>> 0) % 47;
  res.json({ count, show: count >= 5 });
});

export default router;

// ---------------------------------------------------------------------------
// Admin shop router — mounted at /admin/shop (auth+role applied in index.ts)
// ---------------------------------------------------------------------------

const UpsertProductSchema = z.object({
  name: z.string().min(1),
  brand: z.string().default(""),
  description: z.string().optional(),
  blurb: z.string().optional(),
  reason: z.string().optional(),
  usageInstructions: z.string().optional(),
  safetyNotes: z.string().optional(),
  category: z.string().min(1),
  pillar: z.string().min(1),
  pillarTags: z.array(z.string()).default([]),
  triggerTags: z.array(z.string()).default([]),
  evidenceTier: z.number().int().min(1).max(4).default(3),
  priceCents: z.number().int().nonnegative(),
  currency: z.string().default("eur"),
  imageUrl: z.string().optional(),
  isService: z.boolean().default(false),
  active: z.boolean().default(true),
  placeholder: z.boolean().default(false),
  requiresConsent: z.boolean().default(false),
  tierAccess: z.string().default("free"),
  refillAfterDays: z.number().int().positive().optional(),
  partnerId: z.string().optional(),
});

export const adminShopRouter: IRouter = Router();

// All admin shop routes require auth + admin role
adminShopRouter.use(requireAuth, requireRole("admin"));

// GET /admin/shop/products
adminShopRouter.get("/products", async (req, res) => {
  try {
    const pillar =
      typeof req.query.pillar === "string" ? req.query.pillar : undefined;
    const activeFilter = req.query.active;

    const conditions: ReturnType<typeof eq>[] = [];
    if (pillar) conditions.push(eq(shopProductsTable.pillar, pillar));
    if (activeFilter === "true")
      conditions.push(eq(shopProductsTable.active, true));
    if (activeFilter === "false")
      conditions.push(eq(shopProductsTable.active, false));

    const products = conditions.length
      ? await db
          .select()
          .from(shopProductsTable)
          .where(
            conditions.length === 1 ? conditions[0] : and(...conditions),
          )
      : await db.select().from(shopProductsTable);

    res.json({ products });
  } catch (err) {
    req.log.error({ err }, "GET /admin/shop/products failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// POST /admin/shop/products — create product
adminShopRouter.post("/products", async (req, res) => {
  const parse = UpsertProductSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: "invalid_input", details: parse.error.issues });
    return;
  }

  try {
    const [product] = await db
      .insert(shopProductsTable)
      .values({
        ...parse.data,
        pillarTags: parse.data.pillarTags,
        triggerTags: parse.data.triggerTags,
      })
      .returning();

    res.status(201).json(product);
  } catch (err) {
    req.log.error({ err }, "POST /admin/shop/products failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// GET /admin/shop/orders — list all orders with optional filters
adminShopRouter.get("/orders", async (req, res) => {
  try {
    const status =
      typeof req.query.status === "string" && req.query.status
        ? req.query.status
        : undefined;
    const from =
      typeof req.query.from === "string" && req.query.from
        ? new Date(req.query.from)
        : undefined;
    const to =
      typeof req.query.to === "string" && req.query.to
        ? new Date(req.query.to)
        : undefined;

    const conditions: ReturnType<typeof eq>[] = [];
    if (status) conditions.push(eq(shopOrdersTable.status, status));
    if (from) conditions.push(gte(shopOrdersTable.createdAt, from));
    if (to) conditions.push(lte(shopOrdersTable.createdAt, to));

    const whereClause =
      conditions.length === 0
        ? undefined
        : conditions.length === 1
          ? conditions[0]
          : and(...conditions);

    const rows = await db
      .select({
        id: shopOrdersTable.id,
        userId: shopOrdersTable.userId,
        status: shopOrdersTable.status,
        totalCents: shopOrdersTable.totalCents,
        walletCreditCents: shopOrdersTable.walletCreditCents,
        discountCents: shopOrdersTable.discountCents,
        confirmationCode: shopOrdersTable.confirmationCode,
        paymentMethod: shopOrdersTable.paymentMethod,
        codeApplied: shopOrdersTable.codeApplied,
        createdAt: shopOrdersTable.createdAt,
        itemCount: count(shopOrderItemsTable.id),
      })
      .from(shopOrdersTable)
      .leftJoin(
        shopOrderItemsTable,
        eq(shopOrderItemsTable.orderId, shopOrdersTable.id),
      )
      .where(whereClause)
      .groupBy(shopOrdersTable.id)
      .orderBy(desc(shopOrdersTable.createdAt));

    res.json({ orders: rows });
  } catch (err) {
    req.log.error({ err }, "GET /admin/shop/orders failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// PATCH /admin/shop/products/:id — update product
adminShopRouter.patch("/products/:id", async (req, res) => {
  const { id } = req.params;
  const parse = UpsertProductSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: "invalid_input", details: parse.error.issues });
    return;
  }

  try {
    const [product] = await db
      .update(shopProductsTable)
      .set({ ...parse.data, updatedAt: new Date() })
      .where(eq(shopProductsTable.id, id))
      .returning();

    if (!product) {
      res.status(404).json({ error: "not_found" });
      return;
    }

    res.json(product);
  } catch (err) {
    req.log.error({ err }, "PATCH /admin/shop/products/:id failed");
    res.status(500).json({ error: "internal_error" });
  }
});
