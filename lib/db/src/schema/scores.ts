import {
  pgTable,
  uuid,
  date,
  doublePrecision,
  jsonb,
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
