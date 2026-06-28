import { pgTable, uuid, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const partnerEventsTable = pgTable("partner_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  partnerId: text("partner_id").notNull(),
  eventType: text("event_type").notNull(),
  bookingId: text("booking_id"),
  status: text("status"),
  scoreImpactJson: jsonb("score_impact_json"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertPartnerEventSchema = createInsertSchema(partnerEventsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertPartnerEvent = z.infer<typeof insertPartnerEventSchema>;
export type PartnerEvent = typeof partnerEventsTable.$inferSelect;
