import { pgTable, uuid, text, integer, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const LLM_CALL_TYPES = [
  "coach_message",
  "daily_plan",
  "photo_analyze",
  "check_in",
  "weekly_review",
] as const;
export type LlmCallType = (typeof LLM_CALL_TYPES)[number];

// Fixed cost model (EUR per call). Photo analysis is most expensive (GPT-4o
// vision with image). Coach messages and daily plans use the standard model.
export const LLM_COST_EUR: Record<LlmCallType, number> = {
  coach_message: 0.004,
  daily_plan: 0.002,
  photo_analyze: 0.020,
  check_in: 0.002,
  weekly_review: 0.002,
};

export const llmUsageLogTable = pgTable("llm_usage_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  /**
   * Nullable — anonymous requests (consent-gated routes without a dbUser)
   * still produce a row for cost accounting, just without a user linkage.
   */
  userId: uuid("user_id").references(() => usersTable.id, {
    onDelete: "set null",
  }),
  callType: text("call_type").notNull().$type<LlmCallType>(),
  tokensIn: integer("tokens_in").notNull().default(0),
  tokensOut: integer("tokens_out").notNull().default(0),
  /**
   * Computed from the fixed price model at insert time so historical rows
   * remain accurate even if the price model changes later.
   */
  costEur: real("cost_eur").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertLlmUsageLogSchema = createInsertSchema(llmUsageLogTable).omit({
  id: true,
  createdAt: true,
});
export type InsertLlmUsageLog = z.infer<typeof insertLlmUsageLogSchema>;
export type LlmUsageLog = typeof llmUsageLogTable.$inferSelect;
