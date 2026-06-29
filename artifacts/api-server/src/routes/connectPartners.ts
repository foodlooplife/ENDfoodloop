import { Router, type IRouter } from "express";
import { and, eq, isNotNull } from "drizzle-orm";
import { db, partnerApplicationsTable } from "@workspace/db";
import { logger } from "../lib/logger";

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
// Public — no auth required (same pattern as /maps and /nutrition).
// Returns approved partners whose profiles are complete (profileCompletedAt set).
// The app merges these with its local demo partners and falls back gracefully if
// the server is unavailable.
router.get("/partners", async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(partnerApplicationsTable)
      .where(
        and(
          eq(partnerApplicationsTable.status, "approved"),
          isNotNull(partnerApplicationsTable.profileCompletedAt),
        ),
      );

    const partners = rows
      .filter((r) => r.profilePublicBio?.trim())
      .map((r) => {
        const pillars = parseJsonArray<string>(r.supportedPillars);
        const coords = cityCoords(r.city);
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
          priceEuro: 0,
          icon: partnerTypeToIcon(r.partnerType),
          matchToday: true,
          sessions: [],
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

export default router;
