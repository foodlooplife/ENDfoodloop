import {
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const shopOrdersTable = pgTable("shop_orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  addressLine: text("address_line"),
  paymentMethod: text("payment_method").notNull().default("card"),
  status: text("status").notNull().default("confirmed"),
  totalCents: integer("total_cents").notNull().default(0),
  walletCreditCents: integer("wallet_credit_cents").notNull().default(0),
  discountCents: integer("discount_cents").notNull().default(0),
  codeApplied: text("code_applied"),
  confirmationCode: text("confirmation_code").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const shopOrderItemsTable = pgTable("shop_order_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => shopOrdersTable.id, { onDelete: "cascade" }),
  productId: uuid("product_id").notNull(),
  productName: text("product_name").notNull(),
  qty: integer("qty").notNull().default(1),
  unitPriceCents: integer("unit_price_cents").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertShopOrderSchema = createInsertSchema(shopOrdersTable).omit({
  id: true,
  createdAt: true,
});
export type InsertShopOrder = z.infer<typeof insertShopOrderSchema>;
export type ShopOrder = typeof shopOrdersTable.$inferSelect;
export type ShopOrderItem = typeof shopOrderItemsTable.$inferSelect;
