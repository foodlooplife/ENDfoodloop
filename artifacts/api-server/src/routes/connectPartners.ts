import { Router, type IRouter } from "express";
import { and, eq, isNotNull } from "drizzle-orm";
import { db, partnerApplicationsTable } from "@workspace/db";
import { logger } from "../lib/logger";
import { requireAuth } from "../lib/auth";
import { requireConsent } from "../lib/consent";

const router: IRouter = Router();

function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

interface RawService {
  id?: string;
  name?: string;
  description?: string | null;
  durationMin?: number | null;
  priceEur?: number | null;
}

interface RawAvailabilityWindow {
  dayOfWeek?: number;
  openTime?: string;
  closeTime?: string;
}

interface MappedSession {
  id: string;
  dayOffset: number;
  time: string;
  durationMin: number;
  spotsLeft: number;
  title: string;
  description: string;
  intensity: "Sanft" | "Moderat" | "Intensiv";
}

function intensityFromDuration(min: number | null | undefined): "Sanft" | "Moderat" | "Intensiv" {
  if (!min || min <= 30) return "Sanft";
  if (min <= 60) return "Moderat";
  return "Intensiv";
}

/**
 * Maps partner services × availability windows into PartnerSession objects.
 * Availability dayOfWeek is 0=Monday … 6=Sunday (ISO convention used in the
 * partner dashboard). dayOffset is computed relative to today so the app can
 * display "heute", "morgen", etc.
 * Partners with no services or no availability return an empty array — no crash.
 */
function buildSessions(
  partnerId: string,
  services: RawService[],
  windows: RawAvailabilityWindow[],
): MappedSession[] {
  const validServices = services.filter((s) => s.name?.trim());
  if (!validServices.length || !windows.length) return [];

  // Today's ISO day: JS Date.getDay() is 0=Sun … 6=Sat → isoDay 0=Mon … 6=Sun
  const todayIso = (new Date().getDay() + 6) % 7;

  const sessions: MappedSession[] = [];

  outer: for (const win of windows) {
    const dow = win.dayOfWeek;
    if (dow == null || dow < 0 || dow > 6) continue;
    const dayOffset = (dow - todayIso + 7) % 7;
    const openTime = win.openTime ?? "09:00";

    for (const svc of validServices) {
      if (sessions.length >= 9) break outer;
      const dur = svc.durationMin ?? 60;
      sessions.push({
        id: `${partnerId}-${svc.id ?? svc.name ?? "svc"}-${dow}`,
        dayOffset,
        time: openTime,
        durationMin: dur,
        spotsLeft: 5,
        title: svc.name!.trim(),
        description: svc.description?.trim() || "",
        intensity: intensityFromDuration(dur),
      });
    }
  }

  return sessions;
}

/**
 * Returns the lowest price (in EUR) across all named services, or 0 if all
 * prices are on-request (null) or there are no services.
 */
function derivePriceEuro(services: RawService[]): number {
  const prices = services
    .filter((s) => s.name?.trim())
    .map((s) => s.priceEur)
    .filter((p): p is number => p != null && p > 0);
  return prices.length ? Math.min(...prices) : 0;
}

function partnerTypeToCategory(type: string): string {
  switch (type) {
    case "yoga_studio":
    case "meditation_app":
      return "Yoga";
    case "run_club":
      return "Laufen";
    case "recovery_studio":
    case "physiotherapist":
    case "lab":
    case "sports_medicine":
      return "Recovery";
    default:
      return "Fitness";
  }
}

function partnerTypeToIcon(type: string): string {
  switch (type) {
    case "yoga_studio":
    case "meditation_app":
    case "run_club":
      return "wind";
    case "recovery_studio":
      return "thermometer";
    default:
      return "activity";
  }
}

function derivePillar(pillars: string[], type: string): string {
  const valid = new Set(["recover", "move", "fuel", "mind"]);
  const first = pillars.find((p) => valid.has(p));
  if (first) return first;
  switch (type) {
    case "yoga_studio":
    case "recovery_studio":
    case "physiotherapist":
    case "lab":
    case "sports_medicine":
    case "meditation_app":
      return "recover";
    case "run_club":
    case "gym":
    case "coach":
      return "move";
    case "supplement_brand":
    case "food_brand":
    case "dietitian":
      return "fuel";
    default:
      return "move";
  }
}

const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  münchen: { lat: 48.135, lng: 11.582 },
  munich: { lat: 48.135, lng: 11.582 },
  berlin: { lat: 52.52, lng: 13.405 },
  hamburg: { lat: 53.551, lng: 9.994 },
  köln: { lat: 50.938, lng: 6.96 },
  koeln: { lat: 50.938, lng: 6.96 },
  frankfurt: { lat: 50.11, lng: 8.682 },
};

function cityCoords(city: string): { lat: number; lng: number } {
  return CITY_COORDS[city.toLowerCase()] ?? { lat: 48.135, lng: 11.582 };
}

// GET /api/connect/partners
// Consent-gated on partner_recommendations (block F). Users who have not
// granted this consent receive 403 and the app falls back to its local demo
// partners. Auth is required so the consent check has a userId.
router.get("/partners", requireAuth, requireConsent("partner_recommendations"), async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(partnerApplicationsTable)
      .where(
        and(
          eq(partnerApplicationsTable.status, "approved"),
          eq(partnerApplicationsTable.profileIsPublished, true),
          isNotNull(partnerApplicationsTable.profileCompletedAt),
        ),
      );

    const partners = rows
      .filter((r) => r.profilePublicBio?.trim())
      .map((r) => {
        const pillars = parseJsonArray<string>(r.supportedPillars);
        const coords = cityCoords(r.city);
        const services = parseJsonArray<RawService>(r.profileServices);
        const windows = parseJsonArray<RawAvailabilityWindow>(r.profileAvailability);
        return {
          id: `live-${r.id}`,
          name: r.companyName,
          category: partnerTypeToCategory(r.partnerType),
          pillar: derivePillar(pillars, r.partnerType),
          quality: 4.5,
          distanceKm: 1.0,
          lat: coords.lat,
          lng: coords.lng,
          city: r.city,
          address: r.address ?? r.city,
          bio: r.profilePublicBio!,
          priceEuro: derivePriceEuro(services),
          icon: partnerTypeToIcon(r.partnerType),
          matchToday: true,
          sessions: buildSessions(r.id, services, windows),
          logoUrl: r.profileLogoUrl ?? null,
          website: r.website ?? null,
          profileCompletedAt: r.profileCompletedAt?.toISOString() ?? null,
        };
      });

    res.json({ partners });
  } catch (err) {
    logger.warn({ err }, "connect/partners query failed — returning empty list");
    res.json({ partners: [] });
  }
});

// GET /api/connect/partners/:id — fetch a single published partner profile by ID.
// Accepts both "live-<uuid>" (from app navigation) and raw "<uuid>".
// No consent check — the user explicitly navigated to this profile.
router.get("/partners/:id", requireAuth, async (req, res) => {
  const rawId = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) ?? "";
  const uuid = rawId.startsWith("live-") ? rawId.slice(5) : rawId;
  try {
    const rows = await db
      .select()
      .from(partnerApplicationsTable)
      .where(
        and(
          eq(partnerApplicationsTable.id, uuid),
          eq(partnerApplicationsTable.status, "approved"),
          eq(partnerApplicationsTable.profileIsPublished, true),
          isNotNull(partnerApplicationsTable.profileCompletedAt),
        ),
      );
    if (!rows[0]) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    const r = rows[0];
    const pillars = parseJsonArray<string>(r.supportedPillars);
    const coords = cityCoords(r.city);
    const services = parseJsonArray<RawService>(r.profileServices);
    const windows = parseJsonArray<RawAvailabilityWindow>(r.profileAvailability);
    res.json({
      partner: {
        id: `live-${r.id}`,
        name: r.companyName,
        category: partnerTypeToCategory(r.partnerType),
        pillar: derivePillar(pillars, r.partnerType),
        quality: 4.5,
        distanceKm: 1.0,
        lat: coords.lat,
        lng: coords.lng,
        city: r.city,
        address: r.address ?? r.city,
        bio: r.profilePublicBio!,
        priceEuro: derivePriceEuro(services),
        icon: partnerTypeToIcon(r.partnerType),
        matchToday: true,
        sessions: buildSessions(r.id, services, windows),
        logoUrl: r.profileLogoUrl ?? null,
        website: r.website ?? null,
        profileCompletedAt: r.profileCompletedAt?.toISOString() ?? null,
      },
    });
  } catch (err) {
    logger.warn({ err }, "connect/partners/:id failed");
    res.status(500).json({ error: "server_error" });
  }
});

export default router;
