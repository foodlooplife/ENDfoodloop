import { Router, type IRouter } from "express";
import { BoundedTtlCache } from "../lib/boundedCache";
import { createIpRateLimit } from "../lib/ipRateLimit";

// Server-side Open-Meteo proxy. No API key required — Open-Meteo is free and
// keyless. This endpoint is intentionally public (no requireAuth): it relays
// only anonymous weather data for a given coordinate and never touches user
// records. Mirrors the pattern established by /maps and /nutrition.
//
//   GET /weather?lat=<latitude>&lng=<longitude>
//
// Returns current conditions + a 12-hour hourly Kurzvorhersage (temperature,
// precipitation probability). Results are cached 30 min per coordinate cell
// (rounded to ±0.025°) so repeated calls within a forecast window hit the
// local cache rather than Open-Meteo.

const router: IRouter = Router();

const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";
const UPSTREAM_TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 30 * 60 * 1_000; // 30 min

// ---------------------------------------------------------------------------
// DTO — the shape returned to app clients
// ---------------------------------------------------------------------------

export interface WeatherForecastHour {
  hour: string;           // "HH:00" local time
  temperature: number;    // °C
  precipProb: number;     // 0–100 %
  weatherCode: number;    // WMO code for that hour
  condition: string;      // German label
}

export interface WeatherDTO {
  lat: number;
  lng: number;
  // Current conditions
  temperature: number;         // °C rounded
  apparentTemperature: number; // °C rounded
  precipitation: number;       // mm in current period
  weatherCode: number;         // WMO weather interpretation code
  windspeed: number;           // km/h rounded
  uvIndex: number;
  condition: string;           // German human-readable label
  // Short forecast: next 12 hours from now (inclusive)
  hourlyForecast: WeatherForecastHour[];
  fetchedAt: string;           // ISO timestamp of this response
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Bounded so an unauthenticated caller iterating through many distinct
// rounded coordinate pairs cannot grow this map without limit — entries are
// evicted LRU-style once the cap is hit, on top of the existing TTL expiry.
const MAX_CACHE_ENTRIES = 5_000;
const cache = new BoundedTtlCache<WeatherDTO>(MAX_CACHE_ENTRIES, CACHE_TTL_MS);

// This endpoint is public and unauthenticated, so also rate-limit per IP to
// bound both upstream Open-Meteo calls and cache-growth attempts.
const weatherRateLimit = createIpRateLimit({ windowMs: 60_000, max: 60 });
router.use(weatherRateLimit);

/** Round to nearest 0.05° → cells ~5 km wide, fine for weather. */
function roundCoord(v: number): number {
  return Math.round(v * 20) / 20;
}

function cacheKey(lat: number, lng: number): string {
  const slot = Math.floor(Date.now() / CACHE_TTL_MS); // bucket changes every 30 min
  return `${roundCoord(lat)},${roundCoord(lng)}:${slot}`;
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

// ---------------------------------------------------------------------------
// Strict upstream response validation
// ---------------------------------------------------------------------------

interface RawCurrent {
  temperature_2m?: unknown;
  apparent_temperature?: unknown;
  precipitation?: unknown;
  weather_code?: unknown;
  windspeed_10m?: unknown;
  uv_index?: unknown;
}

interface RawHourly {
  time?: unknown[];
  temperature_2m?: unknown[];
  precipitation_probability?: unknown[];
  weather_code?: unknown[];
}

interface RawOpenMeteo {
  current?: RawCurrent;
  hourly?: RawHourly;
}

function validateUpstream(raw: unknown): RawOpenMeteo | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r["current"] !== "object" || r["current"] === null) return null;
  return r as RawOpenMeteo;
}

function safeNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function safeArr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

// ---------------------------------------------------------------------------
// Route
// ---------------------------------------------------------------------------

// GET /weather?lat=...&lng=...
router.get("/", async (req, res) => {
  const lat = parseCoord(req.query["lat"], "lat");
  const lng = parseCoord(req.query["lng"], "lng");

  if (lat === null || lng === null) {
    res.status(400).json({
      error: "invalid_coords",
      detail: "lat and lng must be valid decimal coordinates (lat: -90..90, lng: -180..180)",
    });
    return;
  }

  const key = cacheKey(lat, lng);
  const hit = cache.get(key);
  if (hit) {
    res.json(hit);
    return;
  }

  // Request current conditions + next 12 hours of hourly data
  const url = new URL(OPEN_METEO_URL);
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lng));
  url.searchParams.set(
    "current",
    "temperature_2m,apparent_temperature,precipitation,weather_code,windspeed_10m,uv_index",
  );
  url.searchParams.set(
    "hourly",
    "temperature_2m,precipitation_probability,weather_code",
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
    res
      .status(502)
      .json({ error: "upstream_timeout", detail: "Open-Meteo nicht erreichbar" });
    return;
  }

  if (!upstream.ok) {
    res.status(502).json({ error: "upstream_error", upstream_status: upstream.status });
    return;
  }

  let parsed: unknown;
  try {
    parsed = await upstream.json();
  } catch {
    res.status(502).json({ error: "invalid_upstream_response", detail: "JSON parse failure" });
    return;
  }

  const raw = validateUpstream(parsed);
  if (!raw) {
    res.status(502).json({ error: "unexpected_upstream_shape", detail: "current field missing" });
    return;
  }

  const cur = raw.current ?? {};
  const hourlyRaw = raw.hourly ?? {};
  const times = safeArr(hourlyRaw.time);
  const temps = safeArr(hourlyRaw.temperature_2m);
  const probs = safeArr(hourlyRaw.precipitation_probability);
  const codes = safeArr(hourlyRaw.weather_code);

  // Build 12-hour forecast starting from the current full hour
  const nowHour = new Date().getHours();
  const hourlyForecast: WeatherForecastHour[] = [];
  for (let i = 0; i < times.length && hourlyForecast.length < 12; i++) {
    const timeStr = String(times[i] ?? "");
    // ISO time format from Open-Meteo: "2024-06-28T14:00"
    const match = /T(\d{2}):00/.exec(timeStr);
    if (!match) continue;
    const h = parseInt(match[1]!, 10);
    if (h < nowHour) continue; // skip past hours
    hourlyForecast.push({
      hour: `${String(h).padStart(2, "0")}:00`,
      temperature: Math.round(safeNum(temps[i])),
      precipProb: Math.round(safeNum(probs[i])),
      weatherCode: Math.round(safeNum(codes[i])),
      condition: wmoLabel(Math.round(safeNum(codes[i]))),
    });
  }

  const dto: WeatherDTO = {
    lat,
    lng,
    temperature: Math.round(safeNum(cur.temperature_2m)),
    apparentTemperature: Math.round(safeNum(cur.apparent_temperature)),
    precipitation: Math.round(safeNum(cur.precipitation) * 10) / 10,
    weatherCode: Math.round(safeNum(cur.weather_code)),
    windspeed: Math.round(safeNum(cur.windspeed_10m)),
    uvIndex: Math.round(safeNum(cur.uv_index) * 10) / 10,
    condition: wmoLabel(Math.round(safeNum(cur.weather_code))),
    hourlyForecast,
    fetchedAt: new Date().toISOString(),
  };

  cache.set(key, dto);
  res.json(dto);
});

export default router;
