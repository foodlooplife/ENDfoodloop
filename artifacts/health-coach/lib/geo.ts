// Geo helpers for Connect "Near You": haversine distance + Web-Mercator pixel
// projection so we can overlay our own monochrome markers on the server-proxied
// Google Static Map. No Google SDK on the client — only plain math here.

export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;
const TILE_SIZE = 256; // Google world-tile size at zoom 0

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Great-circle distance in km between two coordinates. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Project a lat/lng to absolute world coordinates (zoom 0, 256px tile). */
function project(point: LatLng): { x: number; y: number } {
  const sinLat = Math.sin(toRad(point.lat));
  const clamped = Math.max(-0.9999, Math.min(0.9999, sinLat));
  return {
    x: TILE_SIZE * (0.5 + point.lng / 360),
    y:
      TILE_SIZE *
      (0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI)),
  };
}

export interface MapView {
  center: LatLng;
  zoom: number;
}

/**
 * Choose a center + integer zoom that fits all points inside a w×h viewport
 * (CSS pixels) with padding. Falls back to a single sensible zoom for one point.
 */
export function fitBounds(
  points: LatLng[],
  width: number,
  height: number,
  padding = 56,
): MapView {
  if (points.length === 0) {
    return { center: { lat: 48.137, lng: 11.575 }, zoom: 12 };
  }
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of points) {
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    minLng = Math.min(minLng, p.lng);
    maxLng = Math.max(maxLng, p.lng);
  }
  const center: LatLng = {
    lat: (minLat + maxLat) / 2,
    lng: (minLng + maxLng) / 2,
  };

  if (points.length === 1) return { center, zoom: 14 };

  const ne = project({ lat: maxLat, lng: maxLng });
  const sw = project({ lat: minLat, lng: minLng });
  const worldW = Math.abs(ne.x - sw.x) || 1e-6;
  const worldH = Math.abs(sw.y - ne.y) || 1e-6;

  const usableW = Math.max(1, width - padding * 2);
  const usableH = Math.max(1, height - padding * 2);

  const zoomX = Math.log2(usableW / worldW);
  const zoomY = Math.log2(usableH / worldH);
  const zoom = Math.max(2, Math.min(18, Math.floor(Math.min(zoomX, zoomY))));
  return { center, zoom };
}

/**
 * Pixel position of `point` inside a w×h viewport rendered at `view`, WITHOUT
 * clipping. Always returns a coordinate (possibly outside the viewport), so it
 * is safe for drawing continuous polylines whose vertices may run off-screen.
 */
export function latLngToPixel(
  point: LatLng,
  view: MapView,
  width: number,
  height: number,
): { x: number; y: number } {
  const scale = 2 ** view.zoom;
  const c = project(view.center);
  const p = project(point);
  return {
    x: width / 2 + (p.x - c.x) * scale,
    y: height / 2 + (p.y - c.y) * scale,
  };
}

/**
 * Pixel position of `point` inside a w×h viewport rendered at `view`.
 * Returns null when the point falls outside the viewport (so we can hide it).
 */
export function projectToPixel(
  point: LatLng,
  view: MapView,
  width: number,
  height: number,
): { x: number; y: number } | null {
  const { x, y } = latLngToPixel(point, view, width, height);
  if (x < -40 || x > width + 40 || y < -40 || y > height + 40) return null;
  return { x, y };
}

/** Build the URL for the server-side static-map proxy. */
export function staticMapUrl(
  view: MapView,
  width: number,
  height: number,
  scale = 2,
): string | null {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  if (!domain) return null;
  const params = new URLSearchParams({
    center: `${view.center.lat.toFixed(5)},${view.center.lng.toFixed(5)}`,
    zoom: String(view.zoom),
    w: String(Math.round(width)),
    h: String(Math.round(height)),
    scale: String(scale),
  });
  return `https://${domain}/api/maps/static?${params.toString()}`;
}

// Offline DACH city → coordinate lookup so the Today screen can show contextual
// weather from the onboarding profile city WITHOUT ever requesting location
// permission. Falls back to München. Keys are lower-cased, diacritics-folded.
const DACH_CITY_COORDS: Record<string, LatLng> = {
  munchen: { lat: 48.137, lng: 11.575 },
  munich: { lat: 48.137, lng: 11.575 },
  berlin: { lat: 52.52, lng: 13.405 },
  hamburg: { lat: 53.551, lng: 9.993 },
  koln: { lat: 50.938, lng: 6.96 },
  cologne: { lat: 50.938, lng: 6.96 },
  frankfurt: { lat: 50.11, lng: 8.682 },
  stuttgart: { lat: 48.776, lng: 9.182 },
  dusseldorf: { lat: 51.228, lng: 6.773 },
  leipzig: { lat: 51.34, lng: 12.375 },
  dresden: { lat: 51.05, lng: 13.738 },
  hannover: { lat: 52.376, lng: 9.732 },
  nurnberg: { lat: 49.452, lng: 11.077 },
  bremen: { lat: 53.079, lng: 8.802 },
  freiburg: { lat: 47.999, lng: 7.842 },
  wien: { lat: 48.208, lng: 16.373 },
  vienna: { lat: 48.208, lng: 16.373 },
  graz: { lat: 47.071, lng: 15.439 },
  linz: { lat: 48.306, lng: 14.286 },
  salzburg: { lat: 47.811, lng: 13.055 },
  innsbruck: { lat: 47.269, lng: 11.404 },
  zurich: { lat: 47.377, lng: 8.541 },
  bern: { lat: 46.948, lng: 7.447 },
  basel: { lat: 47.559, lng: 7.588 },
  genf: { lat: 46.204, lng: 6.143 },
  geneva: { lat: 46.204, lng: 6.143 },
};

const MUNICH: LatLng = { lat: 48.137, lng: 11.575 };

/**
 * Resolve a profile city name to coordinates from an offline DACH lookup. Never
 * touches the network and never requests location permission. Defaults to
 * München for empty/unknown cities so the weather layer always has a coord.
 */
export function cityToCoords(city: string | null | undefined): LatLng {
  if (!city) return MUNICH;
  const key = city
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ä/g, "a")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ß/g, "ss");
  return DACH_CITY_COORDS[key] ?? MUNICH;
}

export interface GeocodeResult {
  lat: number;
  lng: number;
  label: string;
}

/** Forward-geocode a place name through the server proxy. */
export async function geocode(query: string): Promise<GeocodeResult | null> {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  if (!domain || !query.trim()) return null;
  try {
    const res = await fetch(
      `https://${domain}/api/maps/geocode?q=${encodeURIComponent(query.trim())}`,
    );
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<GeocodeResult>;
    if (typeof data.lat !== "number" || typeof data.lng !== "number") return null;
    return { lat: data.lat, lng: data.lng, label: data.label ?? query.trim() };
  } catch {
    return null;
  }
}
