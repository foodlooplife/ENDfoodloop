import { pgTable, uuid, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

// Tracking table for GDPR data-subject requests (export / deletion / correction)
// surfaced to admins as an "open requests" queue. The actual export/delete actions
// live in the privacy routes + audit_log; this table records the lifecycle so the
// operations team can see what is still outstanding and within its due window.
export const privacyRequestsTable = pgTable("privacy_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => usersTable.id, {
    onDelete: "set null",
  }),
  // Denormalized so a completed request still shows who it belonged to after the
  // user row is deleted (deletion requests erase the user).
  subjectEmail: text("subject_email"),
  // export | deletion | correction
  type: text("type").notNull(),
  // open | in_progress | completed
  status: text("status").notNull().default("open"),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  dueAt: timestamp("due_at", { withTimezone: true }),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

export const insertPrivacyRequestSchema = createInsertSchema(
  privacyRequestsTable,
).omit({ id: true });
export type InsertPrivacyRequest = z.infer<typeof insertPrivacyRequestSchema>;
export type PrivacyRequest = typeof privacyRequestsTable.$inferSelect;
