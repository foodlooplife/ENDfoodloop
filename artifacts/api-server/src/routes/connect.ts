import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod/v4";
import { db, bookingsTable, partnerApplicationsTable } from "@workspace/db";
import { requireAuth } from "../lib/auth";
import { logger } from "../lib/logger";

const router: IRouter = Router();

router.use(requireAuth);

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Generates an 8-char alphanumeric confirmation code. */
function generateConfirmationCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/**
 * Strips the "live-" prefix from a partner ID so it can be used as a DB UUID.
 * Returns null if the stripped value is not a valid UUID.
 */
function extractDbPartnerId(id: string): string | null {
  const raw = id.startsWith("live-") ? id.slice(5) : id;
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return UUID_RE.test(raw) ? raw : null;
}

interface RawAvailabilityWindow {
  dayOfWeek?: number;
  openTime?: string;
  closeTime?: string;
}

interface RawService {
  id?: string;
  name?: string;
  durationMin?: number | null;
}

function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function isoDate(offsetFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetFromToday);
  return d.toISOString().split("T")[0];
}

// ─── GET /api/connect/partners/:id/slots ─────────────────────────────────────

router.get("/partners/:id/slots", async (req, res) => {
  const rawId = req.params.id;
  const dbId = extractDbPartnerId(rawId);

  if (!dbId) {
    // Demo partner — no DB record, return empty slots
    res.json({ partnerId: rawId, slots: [] });
    return;
  }

  try {
    const rows = await db
      .select()
      .from(partnerApplicationsTable)
      .where(eq(partnerApplicationsTable.id, dbId))
      .limit(1);

    if (!rows.length || rows[0].status !== "approved") {
      res.json({ partnerId: rawId, slots: [] });
      return;
    }

    const app = rows[0];
    const windows = parseJsonArray<RawAvailabilityWindow>(app.profileAvailability);
    const services = parseJsonArray<RawService>(app.profileServices);

    const todayIso = (new Date().getDay() + 6) % 7;
    const slots: Array<{
      slotId: string;
      dayOffset: number;
      date: string;
      time: string;
      durationMin: number;
      sessionType: string;
    }> = [];

    for (const win of windows) {
      const dow = win.dayOfWeek;
      if (dow == null || dow < 0 || dow > 6) continue;
      const dayOffset = (dow - todayIso + 7) % 7;
      const time = win.openTime ?? "09:00";

      for (const svc of services) {
        if (!svc.name?.trim()) continue;
        if (slots.length >= 9) break;
        slots.push({
          slotId: `${dbId}-${svc.id ?? svc.name}-${dow}`,
          dayOffset,
          date: isoDate(dayOffset),
          time,
          durationMin: svc.durationMin ?? 60,
          sessionType: svc.name.trim(),
        });
      }
    }

    res.json({ partnerId: rawId, slots });
  } catch (err) {
    logger.warn({ err, rawId }, "connect/slots query failed");
    res.json({ partnerId: rawId, slots: [] });
  }
});

// ─── GET /api/connect/bookings ────────────────────────────────────────────────

router.get("/bookings", async (req, res) => {
  const user = req.dbUser!;
  try {
    const rows = await db
      .select()
      .from(bookingsTable)
      .where(eq(bookingsTable.userId, user.id))
      .orderBy(desc(bookingsTable.sessionDate));

    const bookings = rows.map(toBookingDto);
    res.json({ bookings });
  } catch (err) {
    logger.error({ err }, "connect/bookings GET failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /api/connect/bookings ───────────────────────────────────────────────

const CreateBookingSchema = z.object({
  partnerId: z.string().min(1),
  partnerName: z.string().min(1),
  sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD"),
  sessionTime: z.string().min(1),
  sessionType: z.string().min(1),
  notes: z.string().nullish(),
});

router.post("/bookings", async (req, res) => {
  const user = req.dbUser!;

  const parsed = CreateBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const body = parsed.data;
  const confirmationCode = generateConfirmationCode();

  try {
    const [booking] = await db
      .insert(bookingsTable)
      .values({
        userId: user.id,
        partnerId: body.partnerId,
        partnerName: body.partnerName,
        sessionDate: body.sessionDate,
        sessionTime: body.sessionTime,
        sessionType: body.sessionType,
        notes: body.notes ?? null,
        confirmationCode,
      })
      .returning();

    logger.info(
      { bookingId: booking.id, userId: user.id, partnerId: body.partnerId },
      "Booking created",
    );

    res.status(201).json(toBookingDto(booking));
  } catch (err) {
    logger.error({ err }, "connect/bookings POST failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── PATCH /api/connect/bookings/:id/cancel ───────────────────────────────────

router.patch("/bookings/:id/cancel", async (req, res) => {
  const user = req.dbUser!;
  const { id } = req.params;

  try {
    const rows = await db
      .select()
      .from(bookingsTable)
      .where(eq(bookingsTable.id, id))
      .limit(1);

    if (!rows.length) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }

    const booking = rows[0];

    if (booking.userId !== user.id) {
      res.status(403).json({ error: "Not your booking" });
      return;
    }

    if (booking.status === "completed") {
      res.status(403).json({ error: "Cannot cancel a completed booking" });
      return;
    }

    if (booking.status === "cancelled") {
      res.json(toBookingDto(booking));
      return;
    }

    const [updated] = await db
      .update(bookingsTable)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(eq(bookingsTable.id, id))
      .returning();

    res.json(toBookingDto(updated));
  } catch (err) {
    logger.error({ err }, "connect/bookings cancel failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── DTO mapper ───────────────────────────────────────────────────────────────

function toBookingDto(row: typeof bookingsTable.$inferSelect) {
  return {
    id: row.id,
    partnerId: row.partnerId,
    partnerName: row.partnerName,
    sessionDate: row.sessionDate,
    sessionTime: row.sessionTime,
    sessionType: row.sessionType,
    status: row.status,
    notes: row.notes ?? null,
    confirmationCode: row.confirmationCode,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export default router;
