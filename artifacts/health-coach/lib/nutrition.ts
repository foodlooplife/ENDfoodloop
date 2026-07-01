// FoodLoop nutrition client.
//
// Thin client over the server-side nutrition proxy (api-server /nutrition/*),
// which relays Open Food Facts (real products + barcode) and USDA FoodData
// Central (generic foods) onto the shared FoodLoop nutrition model. No API keys
// ever live in the app — exactly like lib/geo.ts talks to /maps. Values are per
// reference serving (the proxy normalizes everything to "100 g").

import { FoodMicros } from "./types";

/** A real food/product resolved from an external nutrition database. */
export interface ExternalFood {
  id: string; // "off:<barcode>" | "fdc:<id>"
  source: "openfoodfacts" | "usda";
  name: string;
  brand?: string;
  barcode?: string;
  servingLabel: string;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  calories: number;
  micros?: FoodMicros;
  nutriScore?: string; // a–e (Open Food Facts only)
  ingredients?: string;
  allergens?: string[];
  /** OFF product photo (front). Only present on barcode lookups. */
  imageUrl?: string;
  /** Parsed piece/serving options ("Stück" chips). Barcode lookups only. */
  servingUnits?: { label: string; grams: number }[];
}

function apiBase(): string | null {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  return domain ? `https://${domain}/api/nutrition` : null;
}

const SOURCE_LABEL: Record<ExternalFood["source"], string> = {
  openfoodfacts: "Open Food Facts",
  usda: "USDA",
};

/** Human-readable source label for a result row. */
export function sourceLabel(s: ExternalFood["source"]): string {
  return SOURCE_LABEL[s];
}

/** Search real foods (generic + branded) through the server proxy.
 *
 * Throws on real network/server failures so callers can show a retry.
 * Abort-signal cancellations re-throw the AbortError (callers should ignore it).
 */
export async function searchExternalFoods(
  query: string,
  signal?: AbortSignal,
): Promise<ExternalFood[]> {
  const base = apiBase();
  const q = query.trim();
  if (!base || q.length < 2) return [];
  const res = await fetch(
    `${base}/search?q=${encodeURIComponent(q)}&limit=12`,
    { signal },
  );
  if (!res.ok) throw new Error(`search_failed: ${res.status}`);
  const data = (await res.json()) as { items?: ExternalFood[] };
  return Array.isArray(data.items) ? data.items : [];
}

export type BarcodeLookup =
  | { status: "found"; food: ExternalFood }
  | { status: "not_found" }
  | { status: "error" };

// ─── Photo-AI food recognition ───────────────────────────────────────────────

/** Qualitative confidence the AI reports for a single photo-identified item. */
export type PhotoConfidence = "high" | "medium" | "low";

/** A single food item identified from a photo, with macros for the shown portion. */
export interface PhotoFood {
  name: string;
  portion: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  /**
   * Optional AI self-assessed accuracy of this estimate. Omitted on older
   * responses or when the model returns an unrecognized value — consumers must
   * treat it as optional and degrade gracefully.
   */
  confidence?: PhotoConfidence;
}

export type PhotoAnalyzeResult =
  | { status: "ok"; foods: PhotoFood[] }
  | { status: "unavailable" }
  | { status: "error" };

/**
 * Send up to 5 base64 JPEGs (different angles of the SAME meal) plus an optional
 * free-text description to the server's photo-analyze endpoint and get back a
 * list of AI-identified food items with estimated macros. More photos + a
 * description of hidden ingredients yields a more accurate estimate.
 * Requires an auth token — returns "unavailable" without one.
 */
export async function analyzePhoto(
  images: string[],
  authToken: string,
  description?: string,
): Promise<PhotoAnalyzeResult> {
  const base = apiBase();
  if (!base || !authToken) return { status: "unavailable" };
  if (images.length === 0) return { status: "error" };
  const desc = description?.trim();
  try {
    const res = await fetch(`${base}/photo-analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ images, ...(desc ? { description: desc } : {}) }),
    });
    if (res.status === 503) return { status: "unavailable" };
    if (!res.ok) return { status: "error" };
    const data = (await res.json()) as { foods?: PhotoFood[] };
    const foods = Array.isArray(data.foods) ? data.foods.map(normalizePhotoFood) : [];
    return { status: "ok", foods };
  } catch {
    return { status: "error" };
  }
}

/**
 * Defensively normalize a server-returned food item. Only a recognized
 * "high"/"medium"/"low" confidence is kept; anything else (missing field, older
 * response, unexpected value) leaves `confidence` undefined so the UI omits the
 * accuracy indicator instead of guessing.
 */
function normalizePhotoFood(f: PhotoFood): PhotoFood {
  const raw = (f as { confidence?: unknown }).confidence;
  const confidence =
    raw === "high" || raw === "medium" || raw === "low" ? raw : undefined;
  return confidence ? { ...f, confidence } : { ...f, confidence: undefined };
}

/** Look up a single product by its barcode (Open Food Facts). */
export async function lookupBarcode(code: string): Promise<BarcodeLookup> {
  const base = apiBase();
  const c = code.trim();
  if (!base || !/^\d{6,14}$/.test(c)) return { status: "error" };
  try {
    const res = await fetch(`${base}/barcode?code=${encodeURIComponent(c)}`);
    if (res.status === 404) return { status: "not_found" };
    if (!res.ok) return { status: "error" };
    const data = (await res.json()) as { item?: ExternalFood };
    return data.item ? { status: "found", food: data.item } : { status: "not_found" };
  } catch {
    return { status: "error" };
  }
}
