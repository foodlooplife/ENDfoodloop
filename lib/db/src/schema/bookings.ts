import {
  pgTable,
  pgEnum,
  uuid,
  text,
  date,
  timestamp,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "cancelled",
  "completed",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export const bookingStatusEnum = pgEnum("booking_status", BOOKING_STATUSES);

/**
 * Connect bookings table. partnerId is a plain text field so it can hold
 * both real partner UUIDs (from partner_applications, prefixed "live-") and
 * demo partner IDs (e.g. "p1", "p2"). The FK constraint is intentionally
 * omitted for this reason.
 *
 * IMPORTANT: this table has no DB-level tenant isolation, so the API layer
 * (POST /api/connect/bookings in routes/connect.ts) is the sole enforcement
 * point. It must verify that a "live-" partnerId refers to a real,
 * approved + published partner and that the requested date/time/sessionType
 * matches a slot that partner actually publishes before writing a row here.
 */
export const bookingsTable = pgTable("bookings", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  partnerId: text("partner_id").notNull(),
  partnerName: text("partner_name").notNull(),
  sessionDate: date("session_date").notNull(),
  sessionTime: text("session_time").notNull(),
  sessionType: text("session_type").notNull(),
  status: bookingStatusEnum("status").notNull().default("pending"),
  notes: text("notes"),
  confirmationCode: text("confirmation_code").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type BookingRow = typeof bookingsTable.$inferSelect;
export type InsertBookingRow = typeof bookingsTable.$inferInsert;
