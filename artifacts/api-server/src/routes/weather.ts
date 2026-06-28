import { Router, type IRouter } from "express";

// Server-side Open-Meteo proxy. No API key required — Open-Meteo is free and
// keyless. This endpoint is intentionally public (no requireAuth): it relays
// only anonymous weather data for a given coordinate and never touches user
// records. Mirrors the pattern established by /maps and /nutrition.
//
//   GET /weather?lat=<latitude>&lng=<longitude>
//
// Returns a slim WeatherDTO. Results are cached in-memory for 30 min per
// rounded coordinate cell (±0.025°) so repeated calls within the same
// forecast window hit the cache rather than Open-Meteo.

const router: IRouter = Router();

const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";
const UPSTREAM_TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 30 * 60 * 1_000; // 30 min

export interface WeatherDTO {
  lat: number;
  lng: number;
  temperature: number;        // °C rounded to integer
  apparentTemperature: number; // °C rounded to integer
  precipitation: number;       // mm (current hour)
  weatherCode: number;         // WMO weather interpretation code
  windspeed: number;           // km/h rounded
  uvIndex: number;             // 0–11+
  condition: string;           // German human-readable label
  fetchedAt: string;           // ISO timestamp of the Open-Meteo response
}

interface CacheEntry { data: WeatherDTO; exp: number }
const cache = new Map<string, CacheEntry>();

/** Round to nearest 0.05° so cells are ~5 km wide — fine for weather. */
function roundCoord(v: number): number {
  return Math.round(v * 20) / 20;
}

function cacheKey(lat: number, lng: number): string {
  const day = new Date().toISOString().slice(0, 10);
  return `${roundCoord(lat)},${roundCoord(lng)}:${day}`;
}

function parseCoord(v: unknown, axis: "lat" | "lng"): number | null {
  const n = parseFloat(String(v ?? ""));
  if (!Number.isFinite(n)) return null;
  if (axis === "lat" && (n < -90 || n > 90)) return null;
  if (axis === "lng" && (n < -180 || n > 180)) return null;
  return n;
}

/** German human-readable label for a WMO weather code. */
function wmoLabel(code: number): string {
  if (code === 0) return "klar";
  if (code <= 3) return "leicht bewölkt";
  if (code <= 48) return "neblig";
  if (code <= 57) return "Nieselregen";
  if (code <= 67) return "regnerisch";
  if (code <= 77) return "Schneefall";
  if (code <= 82) return "Regenschauer";
  if (code <= 86) return "Schneeschauer";
  if (code <= 99) return "Gewitter";
  return "unbekannt";
}

// GET /weather?lat=...&lng=...
router.get("/", async (req, res) => {
  const lat = parseCoord(req.query["lat"], "lat");
  const lng = parseCoord(req.query["lng"], "lng");

  if (lat === null || lng === null) {
    res
      .status(400)
      .json({ error: "invalid_coords", detail: "lat and lng must be valid decimal coordinates" });
    return;
  }

  const key = cacheKey(lat, lng);
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) {
    res.json(hit.data);
    return;
  }

  const url = new URL(OPEN_METEO_URL);
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lng));
  url.searchParams.set(
    "current",
    "temperature_2m,apparent_temperature,precipitation,weather_code,windspeed_10m,uv_index",
  );
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("forecast_days", "1");

  let upstream: Response;
  try {
    upstream = await fetch(url.toString(), {
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      headers: { "User-Agent": "FoodLoop/1.0 (https://foodloop.life)" },
    });
  } catch {
    res.status(502).json({ error: "upstream_timeout", detail: "Open-Meteo nicht erreichbar" });
    return;
  }

  if (!upstream.ok) {
    res.status(502).json({ error: "upstream_error", upstream_status: upstream.status });
    return;
  }

  let raw: unknown;
  try {
    raw = await upstream.json();
  } catch {
    res.status(502).json({ error: "invalid_upstream_response" });
    return;
  }

  const cur = (raw as any)?.current ?? {};

  const dto: WeatherDTO = {
    lat,
    lng,
    temperature: Math.round(Number(cur.temperature_2m ?? 0)),
    apparentTemperature: Math.round(Number(cur.apparent_temperature ?? 0)),
    precipitation: Math.round(Number(cur.precipitation ?? 0) * 10) / 10,
    weatherCode: Math.round(Number(cur.weather_code ?? 0)),
    windspeed: Math.round(Number(cur.windspeed_10m ?? 0)),
    uvIndex: Math.round(Number(cur.uv_index ?? 0) * 10) / 10,
    condition: wmoLabel(Math.round(Number(cur.weather_code ?? 0))),
    fetchedAt: new Date().toISOString(),
  };

  cache.set(key, { data: dto, exp: Date.now() + CACHE_TTL_MS });
  res.json(dto);
});

export default router;
