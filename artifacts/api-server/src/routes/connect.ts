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

/** Demo (client-only) partner IDs are of the form "p1", "p2", … — never DB-backed. */
const DEMO_PARTNER_ID_RE = /^p\d+$/;

/**
 * Builds the set of (dayOfWeek, openTime, serviceName) tuples a live partner
 * actually publishes, so a booking request can be checked against a slot the
 * partner really offers instead of trusting arbitrary client input.
 */
function buildOfferedSlotKeys(
  windows: RawAvailabilityWindow[],
  services: RawService[],
): Set<string> {
  const validServices = services.filter((s) => s.name?.trim());
  const keys = new Set<string>();
  for (const win of windows) {
    const dow = win.dayOfWeek;
    if (dow == null || dow < 0 || dow > 6) continue;
    const time = win.openTime ?? "09:00";
    for (const svc of validServices) {
      keys.add(`${dow}|${time}|${svc.name!.trim().toLowerCase()}`);
    }
  }
  return keys;
}

router.post("/bookings", async (req, res) => {
  const user = req.dbUser!;

  const parsed = CreateBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const body = parsed.data;
  const confirmationCode = generateConfirmationCode();

  let partnerId = body.partnerId;
  let partnerName = body.partnerName;

  const dbId = extractDbPartnerId(body.partnerId);

  if (dbId) {
    // Live partner: verify the partner is a real, published, approved
    // tenant and that the requested slot matches something they actually
    // publish. Never trust the client's partnerName for a live partner.
    try {
      const rows = await db
        .select()
        .from(partnerApplicationsTable)
        .where(eq(partnerApplicationsTable.id, dbId))
        .limit(1);

      const app = rows[0];
      if (
        !app ||
        app.status !== "approved" ||
        !app.profileIsPublished ||
        !app.profileCompletedAt
      ) {
        res.status(404).json({ error: "Partner not found" });
        return;
      }

      const windows = parseJsonArray<RawAvailabilityWindow>(app.profileAvailability);
      const services = parseJsonArray<RawService>(app.profileServices);
      const offeredKeys = buildOfferedSlotKeys(windows, services);

      const requestedDow = (new Date(`${body.sessionDate}T00:00:00Z`).getUTCDay() + 6) % 7;
      const requestedKey = `${requestedDow}|${body.sessionTime}|${body.sessionType.trim().toLowerCase()}`;

      if (!offeredKeys.has(requestedKey)) {
        res.status(400).json({ error: "Requested slot is not offered by this partner" });
        return;
      }

      // Booking date must not be in the past.
      const todayIso = isoDate(0);
      if (body.sessionDate < todayIso) {
        res.status(400).json({ error: "Session date is in the past" });
        return;
      }

      partnerId = body.partnerId.startsWith("live-") ? body.partnerId : `live-${dbId}`;
      partnerName = app.companyName;
    } catch (err) {
      logger.error({ err, partnerId: body.partnerId }, "connect/bookings partner lookup failed");
      res.status(500).json({ error: "Internal server error" });
      return;
    }
  } else if (!DEMO_PARTNER_ID_RE.test(body.partnerId)) {
    // Not a valid live-partner reference and not a recognized demo partner ID.
    res.status(400).json({ error: "Unknown partner" });
    return;
  }

  try {
    const [booking] = await db
      .insert(bookingsTable)
      .values({
        userId: user.id,
        partnerId,
        partnerName,
        sessionDate: body.sessionDate,
        sessionTime: body.sessionTime,
        sessionType: body.sessionType,
        notes: body.notes ?? null,
        confirmationCode,
      })
      .returning();

    logger.info(
      { bookingId: booking.id, userId: user.id, partnerId },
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
