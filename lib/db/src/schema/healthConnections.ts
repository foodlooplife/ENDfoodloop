import { pgTable, uuid, text, jsonb, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const healthConnectionsTable = pgTable("health_connections", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  status: text("status").notNull(),
  grantedPermissions: jsonb("granted_permissions").$type<string[]>(),
  accessTokenEncrypted: text("access_token_encrypted"),
  refreshTokenEncrypted: text("refresh_token_encrypted"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  pendingProviderSwitch: boolean("pending_provider_switch").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertHealthConnectionSchema = createInsertSchema(healthConnectionsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertHealthConnection = z.infer<typeof insertHealthConnectionSchema>;
export type HealthConnection = typeof healthConnectionsTable.$inferSelect;
