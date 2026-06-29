import {
  pgTable,
  uuid,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";
import { partnerApplicationsTable } from "./partnerApplications";

export const adminPartnerNotesTable = pgTable("admin_partner_notes", {
  id: uuid("id").primaryKey().defaultRandom(),
  applicationId: uuid("application_id")
    .notNull()
    .references(() => partnerApplicationsTable.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").references(() => usersTable.id, {
    onDelete: "set null",
  }),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertAdminPartnerNoteSchema = createInsertSchema(
  adminPartnerNotesTable,
).omit({ id: true, createdAt: true });

export type InsertAdminPartnerNote = z.infer<
  typeof insertAdminPartnerNoteSchema
>;
export type AdminPartnerNote =
  typeof adminPartnerNotesTable.$inferSelect;
