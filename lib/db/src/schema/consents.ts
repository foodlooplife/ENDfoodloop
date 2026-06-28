import { pgTable, uuid, text, jsonb, timestamp, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const consentsTable = pgTable(
  "consents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    consentType: text("consent_type").notNull(),
    status: text("status").notNull(),
    scopeJson: jsonb("scope_json"),
    legalTextVersion: text("legal_text_version"),
    grantedAt: timestamp("granted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  // Exactly one row per (user, consent type); grant/revoke mutate that row's
  // status and timestamps in place so the current decision is always unambiguous.
  (t) => [unique("consents_user_type_unique").on(t.userId, t.consentType)],
);

export const insertConsentSchema = createInsertSchema(consentsTable).omit({
  id: true,
});
export type InsertConsent = z.infer<typeof insertConsentSchema>;
export type Consent = typeof consentsTable.$inferSelect;
