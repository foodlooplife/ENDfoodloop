import {
  pgTable,
  uuid,
  date,
  doublePrecision,
  jsonb,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const scoresTable = pgTable(
  "scores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    foodloopLifeScore: doublePrecision("foodloop_life_score"),
    biologicalScore: doublePrecision("biological_score"),
    fuelScore: doublePrecision("fuel_score"),
    moveScore: doublePrecision("move_score"),
    recoverScore: doublePrecision("recover_score"),
    mindScore: doublePrecision("mind_score"),
    consistencyScore: doublePrecision("consistency_score"),
    lifestyleScore: doublePrecision("lifestyle_score"),
    explanationJson: jsonb("explanation_json"),
    // Kap. 12.1 — Modell-/Policy-Versionierung. Nullable: rows written before
    // this migration have no version info and stay interpretable as "unknown".
    connectorVersion: text("connector_version"),
    qualityModelVersion: text("quality_model_version"),
    featureVersion: text("feature_version"),
    scoreModelVersion: text("score_model_version"),
    recommendationPolicyVersion: text("recommendation_policy_version"),
    coachPromptVersion: text("coach_prompt_version"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("scores_user_date_unique").on(table.userId, table.date)],
);

export const insertScoreSchema = createInsertSchema(scoresTable).omit({
  id: true,
  createdAt: true,
});
export type InsertScore = z.infer<typeof insertScoreSchema>;
export type Score = typeof scoresTable.$inferSelect;
