import {
  pgTable,
  uuid,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";

/**
 * Per-user app-state snapshot for cloud sync & backup.
 *
 * Stores the complete `Persisted` blob from the mobile app. One row per user —
 * upserted on every upload so the table never grows unbounded. The `updatedAt`
 * timestamp is set by the CLIENT (not the DB default) so two devices can race
 * and the server keeps the most recently modified snapshot ("last writer wins").
 *
 * The score is never stored here — it is always recomputed deterministically
 * from the metrics after a restore. Only the user-entered state (check-ins,
 * meals, workouts, protocols, etc.) is persisted.
 */
export const appStateSnapshotsTable = pgTable("app_state_snapshots", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  /** The full serialized Persisted blob from the client. */
  payload: jsonb("payload").notNull(),
  /**
   * Client-supplied ISO timestamp of the last local write.
   * Used for conflict resolution: the server keeps the snapshot with the
   * highest updatedAt. Clients compare this against their local timestamp
   * before deciding whether to apply the server version.
   */
  clientUpdatedAt: timestamp("client_updated_at", {
    withTimezone: true,
  }).notNull(),
  /** When the server last wrote this row. */
  serverUpdatedAt: timestamp("server_updated_at", {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
});

export type AppStateSnapshot = typeof appStateSnapshotsTable.$inferSelect;
