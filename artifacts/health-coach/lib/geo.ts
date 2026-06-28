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
 * Pixel position of `point` inside a w×h viewport rendered at `view`.
 * Returns null when the point falls outside the viewport (so we can hide it).
 */
export function projectToPixel(
  point: LatLng,
  view: MapView,
  width: number,
  height: number,
): { x: number; y: number } | null {
  const scale = 2 ** view.zoom;
  const c = project(view.center);
  const p = project(point);
  const x = width / 2 + (p.x - c.x) * scale;
  const y = height / 2 + (p.y - c.y) * scale;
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
