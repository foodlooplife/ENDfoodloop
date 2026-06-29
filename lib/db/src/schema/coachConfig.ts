import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

/**
 * Admin-editable Coach configuration.
 *
 * There is at most one row (key = "default"). Admins can update the
 * system prompt and comma-separated safety keywords from the admin dashboard.
 * The api-server's LLM Coach loads this on each request and merges it over
 * the hardcoded defaults — so if the row is missing, defaults apply.
 */
export const coachConfigTable = pgTable("coach_config", {
  key: text("key").primaryKey().default("default"),
  systemPrompt: text("system_prompt"),
  safetyKeywords: text("safety_keywords"),
  updatedBy: uuid("updated_by").references(() => usersTable.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type CoachConfig = typeof coachConfigTable.$inferSelect;
