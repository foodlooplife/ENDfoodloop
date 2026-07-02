import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  unique,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const SHOP_PILLARS = ["fuel", "move", "recover", "mind"] as const;
export const SHOP_CATEGORIES = [
  "fuel",
  "move",
  "recover",
  "mind",
  "programs",
  "hardware",
] as const;
export const SHOP_TIER_ACCESS = ["free", "athlete", "longevity"] as const;

export const shopProductsTable = pgTable(
  "shop_products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    brand: text("brand").notNull().default(""),
    description: text("description"),
    blurb: text("blurb"),
    reason: text("reason"),
    usageInstructions: text("usage_instructions"),
    safetyNotes: text("safety_notes"),
    dosageLabel: text("dosage_label"),
    category: text("category").notNull(),
    pillar: text("pillar").notNull(),
    pillarTags: jsonb("pillar_tags").$type<string[]>().notNull().default([]),
    triggerTags: jsonb("trigger_tags").$type<string[]>().notNull().default([]),
    evidenceTier: integer("evidence_tier").notNull().default(3),
    priceCents: integer("price_cents").notNull().default(0),
    currency: text("currency").notNull().default("eur"),
    imageUrl: text("image_url"),
    isService: boolean("is_service").notNull().default(false),
    active: boolean("active").notNull().default(true),
    placeholder: boolean("placeholder").notNull().default(false),
    requiresConsent: boolean("requires_consent").notNull().default(false),
    tierAccess: text("tier_access").notNull().default("free"),
    refillAfterDays: integer("refill_after_days"),
    partnerId: text("partner_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("shop_products_name_brand_uniq").on(t.name, t.brand),
  ],
);

export const insertShopProductSchema = createInsertSchema(shopProductsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export const selectShopProductSchema = createSelectSchema(shopProductsTable);
export type InsertShopProduct = z.infer<typeof insertShopProductSchema>;
export type ShopProduct = typeof shopProductsTable.$inferSelect;
