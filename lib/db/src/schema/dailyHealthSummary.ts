import {
  pgTable,
  uuid,
  date,
  integer,
  doublePrecision,
  unique,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const dailyHealthSummaryTable = pgTable(
  "daily_health_summary",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    steps: integer("steps"),
    activeEnergy: doublePrecision("active_energy"),
    workoutsCount: integer("workouts_count"),
    exerciseMinutes: integer("exercise_minutes"),
    sleepDuration: doublePrecision("sleep_duration"),
    deepSleep: doublePrecision("deep_sleep"),
    remSleep: doublePrecision("rem_sleep"),
    restingHr: doublePrecision("resting_hr"),
    avgHrv: doublePrecision("avg_hrv"),
    respiratoryRate: doublePrecision("respiratory_rate"),
    spo2: doublePrecision("spo2"),
    vo2max: doublePrecision("vo2max"),
    weight: doublePrecision("weight"),
    bodyFat: doublePrecision("body_fat"),
    trainingLoad: doublePrecision("training_load"),
    recoveryIndex: doublePrecision("recovery_index"),
    stressIndex: doublePrecision("stress_index"),
    dataQualityScore: doublePrecision("data_quality_score"),
    // Clinical / CGM metrics (nullable — only populated when the user has
    // the relevant data source connected or has entered values manually).
    bloodGlucose: doublePrecision("blood_glucose"),
    labVitaminD: doublePrecision("lab_vitamin_d"),
    labLdl: doublePrecision("lab_ldl"),
    labHba1c: doublePrecision("lab_hba1c"),
    labCrp: doublePrecision("lab_crp"),
    labFerritin: doublePrecision("lab_ferritin"),
    labVitaminB12: doublePrecision("lab_vitamin_b12"),
    labTsh: doublePrecision("lab_tsh"),
    ekgRestingHr: doublePrecision("ekg_resting_hr"),
  },
  (table) => [unique("daily_health_summary_user_date_unique").on(table.userId, table.date)],
);

export const insertDailyHealthSummarySchema = createInsertSchema(dailyHealthSummaryTable).omit({
  id: true,
});
export type InsertDailyHealthSummary = z.infer<typeof insertDailyHealthSummarySchema>;
export type DailyHealthSummary = typeof dailyHealthSummaryTable.$inferSelect;
