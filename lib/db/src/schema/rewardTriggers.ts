import { pgTable, uuid, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

// Admin-triggered reward campaigns. An operator fires a reward (a named rule
// from the app's existing rewards engine, e.g. "challenge", "booking") at an
// audience; the app then surfaces / credits it through the existing rewards
// path. This table is the immutable record of what was triggered, by whom.
export const rewardTriggersTable = pgTable("reward_triggers", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Mirrors RewardRuleId in the app rewards engine (checkin/meal/workout/...).
  ruleId: text("rule_id").notNull(),
  label: text("label").notNull(),
  points: integer("points").notNull(),
  // all | new_users | at_risk | partner_bookers — a coarse demo segment.
  audience: text("audience").notNull().default("all"),
  note: text("note"),
  triggeredBy: uuid("triggered_by").references(() => usersTable.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertRewardTriggerSchema = createInsertSchema(
  rewardTriggersTable,
).omit({ id: true });
export type InsertRewardTrigger = z.infer<typeof insertRewardTriggerSchema>;
export type RewardTrigger = typeof rewardTriggersTable.$inferSelect;
