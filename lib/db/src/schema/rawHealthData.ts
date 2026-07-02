import { pgTable, uuid, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const rawHealthDataTable = pgTable("raw_health_data", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  date: text("date"),
  externalId: text("external_id"),
  rawPayloadJson: jsonb("raw_payload_json").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertRawHealthDataSchema = createInsertSchema(rawHealthDataTable).omit({
  id: true,
  receivedAt: true,
});
export type InsertRawHealthData = z.infer<typeof insertRawHealthDataSchema>;
export type RawHealthData = typeof rawHealthDataTable.$inferSelect;
