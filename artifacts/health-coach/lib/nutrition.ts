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

/** Search real foods (generic + branded) through the server proxy. */
export async function searchExternalFoods(
  query: string,
  signal?: AbortSignal,
): Promise<ExternalFood[]> {
  const base = apiBase();
  const q = query.trim();
  if (!base || q.length < 2) return [];
  try {
    const res = await fetch(
      `${base}/search?q=${encodeURIComponent(q)}&limit=12`,
      { signal },
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: ExternalFood[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export type BarcodeLookup =
  | { status: "found"; food: ExternalFood }
  | { status: "not_found" }
  | { status: "error" };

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
