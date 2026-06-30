import {
  pgTable,
  uuid,
  text,
  jsonb,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

// Persisted FoodLoop Wrapped snapshots. Only the generated, period-keyed snapshot
// is stored (period meta + the deterministic WrappedData JSON) so a Wrapped can be
// re-opened with stable numbers. Derived values are not duplicated elsewhere; the
// snapshot IS the cache. One row per user per period (month/year key).
export const wrappedSnapshotsTable = pgTable(
  "wrapped_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    // "month" | "year"
    periodKind: text("period_kind").notNull(),
    // "2026-06" for a month, "2026" for a year
    periodKey: text("period_key").notNull(),
    // Frozen WrappedData object (deterministic deck for stable re-display).
    dataJson: jsonb("data_json").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("wrapped_snapshots_user_period_unique").on(
      table.userId,
      table.periodKey,
    ),
  ],
);

export const insertWrappedSnapshotSchema = createInsertSchema(
  wrappedSnapshotsTable,
).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertWrappedSnapshot = z.infer<typeof insertWrappedSnapshotSchema>;
export type WrappedSnapshot = typeof wrappedSnapshotsTable.$inferSelect;
