import { Router, type IRouter } from "express";

// Server-side Google Maps proxy. The API key never leaves the server: the
// client only ever talks to these endpoints, which inject the key and forward
// the request to Google. Two surfaces are exposed:
//   GET /maps/static  -> a styled (strictly monochrome) Static Maps PNG
//   GET /maps/geocode -> forward-geocode a free-text place to lat/lng
// Both are intentionally public (no requireAuth): the static map is consumed by
// an <Image> tag which cannot attach a bearer token, and neither endpoint
// touches user data — they only relay map tiles / place coordinates.

const router: IRouter = Router();

const STATIC_MAP_URL = "https://maps.googleapis.com/maps/api/staticmap";
const GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json";

// Calm, Apple-quality monochrome basemap: fully desaturated, decluttered POIs
// and transit, simplified road labels. Status/markers are drawn client-side as
// our own grayscale pins, so we deliberately render NO Google markers here.
const MONO_STYLES = [
  "saturation:-100",
  "lightness:8",
  "feature:poi|visibility:off",
  "feature:transit|visibility:off",
  "feature:road|element:labels|visibility:simplified",
  "feature:administrative|element:labels|lightness:20",
  "feature:water|element:geometry|lightness:30",
];

function mapsKey(): string | undefined {
  return process.env["GOOGLE_API_KEY"] ?? process.env["GOOGLE_MAPS_API_KEY"];
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

// GET /maps/static?center=lat,lng&zoom=13&w=640&h=360&scale=2
router.get("/static", async (req, res) => {
  const key = mapsKey();
  if (!key) {
    res.status(503).json({ error: "maps_unconfigured" });
    return;
  }

  const center = String(req.query["center"] ?? "").trim();
  if (!/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(center)) {
    res.status(400).json({ error: "invalid_center" });
    return;
  }

  const zoom = clampInt(req.query["zoom"], 1, 20, 13);
  const w = clampInt(req.query["w"], 80, 640, 600);
  const h = clampInt(req.query["h"], 80, 640, 320);
  const scale = clampInt(req.query["scale"], 1, 2, 2);

  const url = new URL(STATIC_MAP_URL);
  url.searchParams.set("center", center);
  url.searchParams.set("zoom", String(zoom));
  url.searchParams.set("size", `${w}x${h}`);
  url.searchParams.set("scale", String(scale));
  url.searchParams.set("maptype", "roadmap");
  url.searchParams.set("language", "de");
  for (const style of MONO_STYLES) url.searchParams.append("style", style);
  url.searchParams.set("key", key);

  try {
    const upstream = await fetch(url);
    if (!upstream.ok) {
      req.log.warn({ status: upstream.status }, "Static Maps upstream error");
      res.status(502).json({ error: "maps_upstream_error" });
      return;
    }
    const contentType = upstream.headers.get("content-type") ?? "image/png";
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(buffer);
  } catch (err) {
    req.log.error({ err }, "Static Maps proxy failed");
    res.status(502).json({ error: "maps_upstream_error" });
  }
});

// GET /maps/geocode?q=Marienplatz München -> { lat, lng, label }
router.get("/geocode", async (req, res) => {
  const key = mapsKey();
  if (!key) {
    res.status(503).json({ error: "maps_unconfigured" });
    return;
  }

  const q = String(req.query["q"] ?? "").trim();
  if (!q) {
    res.status(400).json({ error: "missing_query" });
    return;
  }

  const url = new URL(GEOCODE_URL);
  url.searchParams.set("address", q);
  url.searchParams.set("language", "de");
  url.searchParams.set("region", "de");
  url.searchParams.set("key", key);

  try {
    const upstream = await fetch(url);
    const data = (await upstream.json()) as {
      status?: string;
      results?: Array<{
        formatted_address?: string;
        geometry?: { location?: { lat?: number; lng?: number } };
      }>;
    };
    const top = data.results?.[0];
    const loc = top?.geometry?.location;
    if (data.status !== "OK" || !top || loc?.lat == null || loc?.lng == null) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.json({
      lat: loc.lat,
      lng: loc.lng,
      label: top.formatted_address ?? q,
    });
  } catch (err) {
    req.log.error({ err }, "Geocode proxy failed");
    res.status(502).json({ error: "geocode_upstream_error" });
  }
});

export default router;
