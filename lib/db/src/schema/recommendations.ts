import {
  pgTable,
  uuid,
  date,
  text,
  integer,
  jsonb,
  boolean,
  timestamp,
  doublePrecision,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const recommendationsTable = pgTable("recommendations", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  date: date("date").notNull(),
  category: text("category"),
  priority: integer("priority"),
  recommendationText: text("recommendation_text").notNull(),
  reason: text("reason"),
  inputMetricsJson: jsonb("input_metrics_json"),
  completed: boolean("completed").notNull().default(false),
  // Kap. 12.1 — Modell-/Policy-Versionierung (same six fields as scores).
  connectorVersion: text("connector_version"),
  qualityModelVersion: text("quality_model_version"),
  featureVersion: text("feature_version"),
  scoreModelVersion: text("score_model_version"),
  recommendationPolicyVersion: text("recommendation_policy_version"),
  coachPromptVersion: text("coach_prompt_version"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertRecommendationSchema = createInsertSchema(recommendationsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertRecommendation = z.infer<typeof insertRecommendationSchema>;
export type Recommendation = typeof recommendationsTable.$inferSelect;
