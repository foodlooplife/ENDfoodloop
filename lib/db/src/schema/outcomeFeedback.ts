import {
  pgTable,
  uuid,
  date,
  text,
  doublePrecision,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";
import { recommendationsTable } from "./recommendations";

/**
 * Kap. 12 — structured outcome-feedback for one recommendation/action card.
 *
 * One row per recommendation (unique on recommendationId), filled in over
 * time as more information becomes available:
 *  1. `adherenceStatus` + `subjectiveEffect` are submitted right after the
 *     card is acted on (or dismissed).
 *  2. `outcomeDelta`/`biometricDelta`/`biometricMetricKey` are added a day
 *     later, once the follow-up day's data exists (recovery_protocol /
 *     plan_adjustment kinds only — see @workspace/score-engine outcomeDelta).
 *  3. `safetyStatus`/`safetyNote` can be submitted at any time as a
 *     dedicated abort/red-flag signal for later guardrail evaluation.
 *
 * This is purely observational — it never feeds back into the deterministic
 * score or recommendation ranking. The existing "action moves today's score"
 * feedback loop (feedbackLoop.ts) is unchanged.
 */
export const outcomeFeedbackTable = pgTable(
  "outcome_feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    recommendationId: uuid("recommendation_id")
      .notNull()
      .references(() => recommendationsTable.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    // Adherenz: erledigt / nicht geschafft / übersprungen.
    adherenceStatus: text("adherence_status"), // "done" | "not_done" | "skipped"
    // Subjektive Wirkung: Post-Action-Check-in.
    subjectiveEffect: text("subjective_effect"), // "better" | "same" | "worse"
    // Biometrische Reaktion — Kap. 12 step 3, recovery_protocol / plan_adjustment only.
    biometricMetricKey: text("biometric_metric_key"),
    biometricDelta: doublePrecision("biometric_delta"),
    outcomeDelta: doublePrecision("outcome_delta"),
    // Sicherheitsfeedback: Abbruch / Red-Flag-Meldung (Kap. 12, Guardrail-Auswertung).
    safetyStatus: text("safety_status"), // "aborted" | "red_flag"
    safetyNote: text("safety_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("outcome_feedback_recommendation_unique").on(table.recommendationId)],
);

export const insertOutcomeFeedbackSchema = createInsertSchema(outcomeFeedbackTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertOutcomeFeedback = z.infer<typeof insertOutcomeFeedbackSchema>;
export type OutcomeFeedback = typeof outcomeFeedbackTable.$inferSelect;
