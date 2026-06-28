import {
  pgTable,
  uuid,
  text,
  doublePrecision,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const healthMetricsTable = pgTable("health_metrics", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  provider: text("provider"),
  metricType: text("metric_type").notNull(),
  value: doublePrecision("value"),
  unit: text("unit"),
  startTime: timestamp("start_time", { withTimezone: true }),
  endTime: timestamp("end_time", { withTimezone: true }),
  timezone: text("timezone"),
  sourceDevice: text("source_device"),
  sourceApp: text("source_app"),
  qualityScore: doublePrecision("quality_score"),
  metadataJson: jsonb("metadata_json"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertHealthMetricSchema = createInsertSchema(healthMetricsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertHealthMetric = z.infer<typeof insertHealthMetricSchema>;
export type HealthMetric = typeof healthMetricsTable.$inferSelect;
