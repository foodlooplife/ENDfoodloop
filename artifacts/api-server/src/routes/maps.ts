import { Router, type IRouter } from "express";
import { createIpRateLimit } from "../lib/ipRateLimit";
import { BoundedTtlCache } from "../lib/boundedCache";

// Server-side Google Maps proxy. The API key never leaves the server: the
// client only ever talks to these endpoints, which inject the key and forward
// the request to Google. Two surfaces are exposed:
//   GET /maps/static  -> a styled (strictly monochrome) Static Maps PNG
//   GET /maps/geocode -> forward-geocode a free-text place to lat/lng
// Both are intentionally public (no requireAuth): the static map is consumed by
// an <Image> tag which cannot attach a bearer token, and neither endpoint
// touches user data — they only relay map tiles / place coordinates.
//
// Because every request here is billed against the server's Google Maps
// quota, both routes are protected by a shared per-IP rate limit and geocode
// results are cached (bounded, TTL'd) so repeated lookups of the same place
// don't burn quota on Google's side.

const router: IRouter = Router();

// Shared across /static and /geocode so an attacker can't double their
// effective budget by splitting requests across the two endpoints.
const mapsRateLimit = createIpRateLimit({
  windowMs: 60_000,
  max: 30,
  errorCode: "rate_limit_exceeded",
});
router.use(mapsRateLimit);

const STATIC_MAP_URL = "https://maps.googleapis.com/maps/api/staticmap";
const GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json";

interface GeocodeResult {
  lat: number;
  lng: number;
  label: string;
}
// Addresses don't move — cache resolved geocodes for a day, bounded so an
// attacker iterating through many distinct queries can't grow this forever.
const geocodeCache = new BoundedTtlCache<GeocodeResult>(1_000, 24 * 60 * 60 * 1_000);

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
  // Cap query length — Google rejects absurdly long addresses anyway, but this
  // avoids building oversized upstream URLs and cache keys from abuse input.
  if (q.length > 200) {
    res.status(400).json({ error: "query_too_long" });
    return;
  }

  const cacheKey = q.toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached) {
    res.json(cached);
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
    const result: GeocodeResult = {
      lat: loc.lat,
      lng: loc.lng,
      label: top.formatted_address ?? q,
    };
    geocodeCache.set(cacheKey, result);
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Geocode proxy failed");
    res.status(502).json({ error: "geocode_upstream_error" });
  }
});

export default router;
