import { pgTable, uuid, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

// Moderation queue. Each row is a piece of user-reported content awaiting review.
// `targetType` describes what was reported (community post/comment, a partner, a
// review); `targetId` is the opaque reference into that surface. Reporter and
// resolver are set null if those users are deleted so the queue history survives.
export const contentReportsTable = pgTable("content_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  reporterUserId: uuid("reporter_user_id").references(() => usersTable.id, {
    onDelete: "set null",
  }),
  targetType: text("target_type").notNull(),
  targetId: text("target_id").notNull(),
  // A short, denormalized excerpt of the reported content so a moderator can
  // judge it without joining into every possible source table.
  excerpt: text("excerpt"),
  reason: text("reason").notNull(),
  // open | resolved | dismissed
  status: text("status").notNull().default("open"),
  resolutionNote: text("resolution_note"),
  resolvedByUserId: uuid("resolved_by_user_id").references(() => usersTable.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

export const insertContentReportSchema = createInsertSchema(
  contentReportsTable,
).omit({ id: true });
export type InsertContentReport = z.infer<typeof insertContentReportSchema>;
export type ContentReport = typeof contentReportsTable.$inferSelect;
