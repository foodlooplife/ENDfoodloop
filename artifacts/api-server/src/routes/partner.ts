import { Router, type IRouter } from "express";
import { desc, eq, gte, lte, and } from "drizzle-orm";
import { db, partnerApplicationsTable, partnerEventsTable, bookingsTable } from "@workspace/db";
import { z } from "zod/v4";
import {
  UpdatePartnerProfileBody,
  GetPartnerProfileResponse,
  UpdatePartnerProfileResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../lib/auth";
import { writeAudit } from "../lib/audit";
import { logger } from "../lib/logger";
import { sendPartnerProfileCompletedEmail } from "../lib/mail/mailer";
import {
  ObjectStorageService,
  UploadPolicyViolationError,
  extractObjectPathFromStorageUrl,
} from "../lib/objectStorage";

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();

/**
 * Finalize check (mirrors partnerApplications.ts): verifies every
 * FoodLoop-hosted storage URL a partner attaches to their profile against
 * the actual uploaded object's real GCS metadata before it's persisted.
 */
async function assertReferencedUploadsAreValid(urls: (string | null | undefined)[]): Promise<string | null> {
  for (const url of urls) {
    if (!url) continue;
    const objectPath = extractObjectPathFromStorageUrl(url);
    if (!objectPath) continue;
    try {
      await objectStorageService.assertUploadedObjectMeetsPolicy(objectPath);
    } catch (error) {
      if (error instanceof UploadPolicyViolationError) {
        return "One or more uploaded files are invalid or exceed the allowed size/type.";
      }
      return "One or more uploaded files could not be found.";
    }
  }
  return null;
}

// All partner routes require auth
router.use(requireAuth);

// ─── Helpers ────────────────────────────────────────────────────────────────

type PartnerApp = typeof partnerApplicationsTable.$inferSelect;

function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function toProfileResponse(app: PartnerApp) {
  const pillars = parseJsonArray<string>(app.supportedPillars);
  const photoUrls = parseJsonArray<string>(app.profilePhotoUrls);
  const services = parseJsonArray<object>(app.profileServices);
  const availability = parseJsonArray<object>(app.profileAvailability);

  return {
    id: app.id,
    partnerType: app.partnerType,
    companyName: app.companyName,
    city: app.city,
    country: app.country,
    website: app.website ?? null,
    instagram: app.instagram ?? null,
    supportedPillars: pillars,
    logoUrl: app.profileLogoUrl ?? null,
    photoUrls,
    publicBio: app.profilePublicBio ?? null,
    services,
    availability,
    published: app.profileIsPublished ?? false,
    profileCompletedAt: app.profileCompletedAt?.toISOString() ?? null,
    approvedAt: app.approvedAt?.toISOString() ?? null,
  };
}

/** Derive completeness: how many of the 5 key profile sections are filled. */
function computeCompleteness(app: PartnerApp): {
  score: number;
  total: number;
  missing: string[];
  items: Array<{ label: string; key: string; ok: boolean }>;
} {
  const services = parseJsonArray<object>(app.profileServices);
  const availability = parseJsonArray<object>(app.profileAvailability);
  const photos = parseJsonArray<string>(app.profilePhotoUrls);

  const items: Array<{ label: string; key: string; ok: boolean }> = [
    { label: "Logo", key: "logo", ok: !!app.profileLogoUrl },
    {
      label: "Beschreibung",
      key: "bio",
      ok: !!app.profilePublicBio?.trim(),
    },
    { label: "Fotos", key: "photos", ok: photos.length > 0 },
    { label: "Angebote", key: "services", ok: services.length > 0 },
    { label: "Verfügbarkeit", key: "availability", ok: availability.length > 0 },
  ];

  return {
    score: items.filter((i) => i.ok).length,
    total: items.length,
    missing: items.filter((i) => !i.ok).map((i) => i.label),
    items,
  };
}

// ─── GET /api/partner/profile ────────────────────────────────────────────────

router.get("/profile", async (req, res) => {
  const user = req.dbUser!;

  const apps = await db
    .select()
    .from(partnerApplicationsTable)
    .where(eq(partnerApplicationsTable.userId, user.id))
    .orderBy(desc(partnerApplicationsTable.createdAt))
    .limit(1);

  if (!apps.length) {
    res.status(404).json({ error: "No partner application found" });
    return;
  }

  const app = apps[0];

  if (app.status !== "approved") {
    res.status(403).json({ error: "Partner application not approved" });
    return;
  }

  const profile = toProfileResponse(app);
  const completeness = computeCompleteness(app);

  res.json({ ...profile, completeness });
});

// ─── PUT /api/partner/profile ─────────────────────────────────────────────────

router.put("/profile", async (req, res) => {
  const user = req.dbUser!;

  const apps = await db
    .select()
    .from(partnerApplicationsTable)
    .where(eq(partnerApplicationsTable.userId, user.id))
    .orderBy(desc(partnerApplicationsTable.createdAt))
    .limit(1);

  if (!apps.length) {
    res.status(404).json({ error: "No partner application found" });
    return;
  }

  const app = apps[0];

  if (app.status !== "approved") {
    res.status(403).json({ error: "Partner application not approved" });
    return;
  }

  const parsed = UpdatePartnerProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const body = parsed.data;

  // Finalize check: verify every referenced upload's actual GCS metadata
  // against the upload policy before it's persisted to the partner profile.
  const uploadError = await assertReferencedUploadsAreValid([
    body.logoUrl,
    ...(body.photoUrls ?? []),
  ]);
  if (uploadError) {
    res.status(422).json({ error: uploadError });
    return;
  }

  const now = new Date();

  // Determine if this update completes the profile for the first time
  const wasComplete = !!app.profileCompletedAt;
  const willBeComplete = !!(
    (body.logoUrl ?? app.profileLogoUrl) &&
    (body.publicBio ?? app.profilePublicBio)?.trim() &&
    ((body.services ?? parseJsonArray(app.profileServices)).length > 0) &&
    ((body.availability ?? parseJsonArray(app.profileAvailability)).length > 0)
  );

  const updateValues: Partial<PartnerApp> & { updatedAt: Date } = {
    updatedAt: now,
  };

  if (body.logoUrl !== undefined) {
    updateValues.profileLogoUrl = body.logoUrl ?? null;
  }
  if (body.photoUrls !== undefined) {
    updateValues.profilePhotoUrls = JSON.stringify(body.photoUrls.slice(0, 8));
  }
  if (body.publicBio !== undefined) {
    updateValues.profilePublicBio = body.publicBio ?? null;
  }
  if (body.services !== undefined) {
    updateValues.profileServices = JSON.stringify(body.services);
  }
  if (body.availability !== undefined) {
    updateValues.profileAvailability = JSON.stringify(body.availability);
  }
  if (body.published !== undefined) {
    updateValues.profileIsPublished = body.published;
  }
  if (!wasComplete && willBeComplete) {
    updateValues.profileCompletedAt = now;
  }

  const [updated] = await db
    .update(partnerApplicationsTable)
    .set(updateValues)
    .where(eq(partnerApplicationsTable.id, app.id))
    .returning();

  void writeAudit(user.id, "partner_profile_updated", app.id, {
    companyName: app.companyName,
    profileCompleted: !wasComplete && willBeComplete,
  });

  if (!wasComplete && willBeComplete) {
    logger.info(
      { applicationId: app.id, companyName: app.companyName },
      "Partner profile completed",
    );

    const baseUrl =
      process.env.REPLIT_DOMAINS?.split(",")[0]?.trim() ?? "foodloop.life";
    const dashboardUrl = `https://${baseUrl}/partners/`;

    void sendPartnerProfileCompletedEmail(user.email, {
      name: user.name ?? user.email,
      companyName: app.companyName,
      dashboardUrl,
    }, user.id).catch((err) => {
      logger.warn({ err, applicationId: app.id }, "partner_profile_completed email failed");
    });
  }

  const profile = toProfileResponse(updated);
  const completeness = computeCompleteness(updated);

  res.json({ ...profile, completeness });
});

// ─── GET /api/partner/analytics ──────────────────────────────────────────────
//
// Returns aggregate metrics for this partner's cohort in the requested date
// range. Any group with fewer than MIN_COHORT_N participants has all numeric
// metric fields replaced with null — the value is never sent to the client.

const MIN_COHORT_N = 10;

/** Validates YYYY-MM-DD format AND rejects impossible calendar dates (e.g. Feb 31). */
function isValidCalendarDate(s: string): boolean {
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

const calendarDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD")
  .refine(isValidCalendarDate, { message: "must be a valid calendar date" });

const AnalyticsQuerySchema = z.object({
  from: calendarDateString,
  to: calendarDateString,
});

router.get("/analytics", async (req, res) => {
  const user = req.dbUser!;

  // 1. Validate query params
  const parsed = AnalyticsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const fromDate = new Date(parsed.data.from + "T00:00:00Z");
  const toDate = new Date(parsed.data.to + "T23:59:59Z");

  if (fromDate > toDate) {
    res.status(400).json({ error: "from must not be after to" });
    return;
  }

  // 2. Verify partner is approved
  const apps = await db
    .select()
    .from(partnerApplicationsTable)
    .where(eq(partnerApplicationsTable.userId, user.id))
    .orderBy(desc(partnerApplicationsTable.createdAt))
    .limit(1);

  if (!apps.length) {
    res.status(404).json({ error: "No partner application found" });
    return;
  }

  const app = apps[0];

  if (app.status !== "approved") {
    res.status(403).json({ error: "Partner application not approved" });
    return;
  }

  // 3. Fetch events in the requested date range for this partner
  const events = await db
    .select()
    .from(partnerEventsTable)
    .where(
      and(
        eq(partnerEventsTable.partnerId, app.id),
        gte(partnerEventsTable.createdAt, fromDate),
        lte(partnerEventsTable.createdAt, toDate),
      ),
    );

  // 4. Count distinct participants (each userId = one participant)
  const uniqueUserIds = new Set(events.map((e) => e.userId));
  const participantCount = uniqueUserIds.size;
  const suppressed = participantCount < MIN_COHORT_N;

  // 5. Compute aggregate metrics — suppressed to null when cohort is too small
  const checkIns = suppressed ? null : events.length;
  const avgScore: null = null; // score data not yet in partner_events; always null
  const adherence: number | null = suppressed
    ? null
    : events.length > 0
      ? Math.round((events.filter((e) => e.status === "completed").length / events.length) * 100)
      : null;
  const engagement: number | null = suppressed ? null : participantCount;

  res.json({
    period: { from: parsed.data.from, to: parsed.data.to },
    participantCount,
    suppressed,
    metrics: {
      checkIns,
      avgScore,
      adherence,
      engagement,
    },
  });
});

// ─── GET /api/partner/bookings ────────────────────────────────────────────────
//
// Returns bookings for the authenticated partner's approved application.
// Bookings are matched by `partner_id` (text field) which contains either the
// raw partner UUID or a prefixed ID like "live-{uuid}".

router.get("/bookings", async (req, res) => {
  const user = req.dbUser!;

  const apps = await db
    .select()
    .from(partnerApplicationsTable)
    .where(eq(partnerApplicationsTable.userId, user.id))
    .orderBy(desc(partnerApplicationsTable.createdAt))
    .limit(1);

  if (!apps.length) {
    res.status(404).json({ error: "No partner application found" });
    return;
  }

  const app = apps[0];

  if (app.status !== "approved") {
    res.status(403).json({ error: "Partner application not approved" });
    return;
  }

  // Bookings stored with both "uuid" and "live-uuid" forms
  const rawId = app.id;
  const liveId = `live-${rawId}`;

  const rows = await db
    .select()
    .from(bookingsTable)
    .where(
      and(
        // match either format
        eq(bookingsTable.partnerId, rawId),
      ),
    )
    .orderBy(desc(bookingsTable.sessionDate));

  // Also fetch "live-" prefixed bookings
  const liveRows = await db
    .select()
    .from(bookingsTable)
    .where(eq(bookingsTable.partnerId, liveId))
    .orderBy(desc(bookingsTable.sessionDate));

  const all = [...rows, ...liveRows].sort(
    (a, b) => b.sessionDate.localeCompare(a.sessionDate),
  );

  res.json({ bookings: all.map(toPartnerBookingDto) });
});

// ─── PATCH /api/partner/bookings/:id/status ───────────────────────────────────

const BookingStatusSchema = z.object({
  status: z.enum(["confirmed", "cancelled"]),
});

router.patch("/bookings/:id/status", async (req, res) => {
  const user = req.dbUser!;

  // Verify partner
  const apps = await db
    .select()
    .from(partnerApplicationsTable)
    .where(eq(partnerApplicationsTable.userId, user.id))
    .orderBy(desc(partnerApplicationsTable.createdAt))
    .limit(1);

  if (!apps.length) {
    res.status(404).json({ error: "No partner application found" });
    return;
  }

  const app = apps[0];

  if (app.status !== "approved") {
    res.status(403).json({ error: "Partner application not approved" });
    return;
  }

  const parsed = BookingStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { id } = req.params;
  const bookingRows = await db
    .select()
    .from(bookingsTable)
    .where(eq(bookingsTable.id, id))
    .limit(1);

  if (!bookingRows.length) {
    res.status(404).json({ error: "Booking not found" });
    return;
  }

  const booking = bookingRows[0];

  // Verify the booking belongs to this partner
  if (booking.partnerId !== app.id && booking.partnerId !== `live-${app.id}`) {
    res.status(403).json({ error: "Not your booking" });
    return;
  }

  // Only pending bookings can be confirmed or cancelled — match OpenAPI contract
  if (booking.status !== "pending") {
    res
      .status(400)
      .json({ error: `Cannot change status from '${booking.status}' — only pending bookings can be updated` });
    return;
  }

  const [updated] = await db
    .update(bookingsTable)
    .set({ status: parsed.data.status, updatedAt: new Date() })
    .where(eq(bookingsTable.id, id))
    .returning();

  res.json(toPartnerBookingDto(updated));
});

function toPartnerBookingDto(row: typeof bookingsTable.$inferSelect) {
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
