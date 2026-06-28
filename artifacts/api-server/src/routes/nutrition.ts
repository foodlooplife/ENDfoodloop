import { Router, type IRouter } from "express";

// Server-side nutrition proxy. Two real external sources are mapped onto the
// shared FoodLoop nutrition model so the app can search and barcode-scan real
// products and generic foods without ever holding API keys client-side:
//   GET /nutrition/search?q=…  -> merged Open Food Facts (products) + USDA
//                                 FoodData Central (generic foods)
//   GET /nutrition/barcode?code=… -> Open Food Facts product lookup
// Both are intentionally public (no requireAuth): they relay only impersonal
// food data (no user records are touched), and the app consumes them via plain
// fetch (mirroring the /maps proxy). All upstream calls are time-boxed, cached
// in-memory with a TTL, and degrade gracefully so one source failing (or the
// USDA key being absent) never breaks the other.

const router: IRouter = Router();

// Search-a-licious is Open Food Facts' dedicated fast search service. The
// legacy cgi/search.pl is pathologically slow over Node/undici (tens of
// seconds), so we use this for text search and keep the fast v2 product API
// for barcode lookups.
const OFF_SEARCH_URL = "https://search.openfoodfacts.org/search";
const OFF_PRODUCT_URL = "https://world.openfoodfacts.org/api/v2/product";
const FDC_SEARCH_URL = "https://api.nal.usda.gov/fdc/v1/foods/search";
// Open Food Facts asks every client to identify itself with a descriptive UA.
const USER_AGENT = "FoodLoop/1.0 (https://foodloop.life)";
const UPSTREAM_TIMEOUT_MS = 6000;

function fdcKey(): string | undefined {
  return process.env["FDC_API_KEY"];
}

/** The unified nutrition item the app consumes (values per reference serving). */
interface NutritionItem {
  id: string;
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
  micros?: {
    magnesiumMg?: number;
    ironMg?: number;
    calciumMg?: number;
    potassiumMg?: number;
    vitaminCMg?: number;
  };
  nutriScore?: string; // OFF only (a–e)
  ingredients?: string;
  allergens?: string[];
}

// ---------- tiny in-memory TTL cache ----------------------------------------
// External nutrition data is effectively static, so a short-lived cache spares
// the upstream APIs (and respects their rate limits) across users/sessions.
const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6h
const CACHE_MAX = 500;
const cache = new Map<string, { at: number; data: unknown }>();

function cacheGet<T>(key: string): T | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(key);
    return undefined;
  }
  // refresh LRU position
  cache.delete(key);
  cache.set(key, hit);
  return hit.data as T;
}

function cacheSet(key: string, data: unknown): void {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), data });
}

// ---------- helpers ----------------------------------------------------------
async function fetchJson(
  url: string | URL,
  init?: RequestInit,
): Promise<{ ok: boolean; status: number; json?: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...init?.headers },
    });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, status: res.status, json: await res.json() };
  } catch {
    return { ok: false, status: 0 };
  } finally {
    clearTimeout(timer);
  }
}

function num(v: unknown): number {
  const n = typeof v === "string" ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : 0;
}

function round(v: number, digits = 1): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

// ---------- Open Food Facts mapping -----------------------------------------
interface OffNutriments {
  proteins_100g?: number;
  carbohydrates_100g?: number;
  fat_100g?: number;
  fiber_100g?: number;
  "energy-kcal_100g"?: number;
  iron_100g?: number;
  calcium_100g?: number;
  potassium_100g?: number;
  magnesium_100g?: number;
  "vitamin-c_100g"?: number;
}

interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_de?: string;
  brands?: string;
  nutriments?: OffNutriments;
  nutriscore_grade?: string;
  ingredients_text?: string;
  ingredients_text_de?: string;
  allergens_tags?: string[];
}

// Minerals/vitamins in OFF are stored in grams per 100 g; convert to mg.
function offMicros(n: OffNutriments): NutritionItem["micros"] {
  const micros: NonNullable<NutritionItem["micros"]> = {};
  if (n.iron_100g) micros.ironMg = round(n.iron_100g * 1000, 1);
  if (n.calcium_100g) micros.calciumMg = Math.round(n.calcium_100g * 1000);
  if (n.potassium_100g) micros.potassiumMg = Math.round(n.potassium_100g * 1000);
  if (n.magnesium_100g) micros.magnesiumMg = Math.round(n.magnesium_100g * 1000);
  if (n["vitamin-c_100g"]) micros.vitaminCMg = Math.round(n["vitamin-c_100g"] * 1000);
  return Object.keys(micros).length ? micros : undefined;
}

function mapOffProduct(p: OffProduct): NutritionItem | null {
  const name = (p.product_name_de || p.product_name || "").trim();
  if (!name || !p.code) return null;
  const n = p.nutriments ?? {};
  const allergens = (p.allergens_tags ?? [])
    .map((t) => t.replace(/^[a-z]{2}:/, "").replace(/-/g, " "))
    .filter(Boolean);
  return {
    id: `off:${p.code}`,
    source: "openfoodfacts",
    name,
    brand: p.brands?.split(",")[0]?.trim() || undefined,
    barcode: p.code,
    servingLabel: "100 g",
    protein: round(num(n.proteins_100g)),
    carbs: round(num(n.carbohydrates_100g)),
    fat: round(num(n.fat_100g)),
    fiber: round(num(n.fiber_100g)),
    calories: Math.round(num(n["energy-kcal_100g"])),
    micros: offMicros(n),
    nutriScore: p.nutriscore_grade && /^[a-e]$/i.test(p.nutriscore_grade)
      ? p.nutriscore_grade.toLowerCase()
      : undefined,
    ingredients: (p.ingredients_text_de || p.ingredients_text || "").trim() || undefined,
    allergens: allergens.length ? allergens : undefined,
  };
}

const OFF_SEARCH_FIELDS =
  "code,product_name,product_name_de,brands,nutriments,nutriscore_grade";
const OFF_PRODUCT_FIELDS = `${OFF_SEARCH_FIELDS},ingredients_text,ingredients_text_de,allergens_tags`;

// Search-a-licious returns `brands` as an array (the v2 product API returns it
// as a comma string), so search hits get their own mapper that normalizes it.
interface OffSearchHit extends Omit<OffProduct, "brands"> {
  brands?: string[];
}

function mapOffHit(h: OffSearchHit): NutritionItem | null {
  return mapOffProduct({
    ...h,
    brands: Array.isArray(h.brands) ? h.brands.join(",") : undefined,
  });
}

async function searchOff(q: string, limit: number): Promise<NutritionItem[]> {
  const url = new URL(OFF_SEARCH_URL);
  url.searchParams.set("q", q);
  url.searchParams.set("page_size", String(limit));
  url.searchParams.set("fields", OFF_SEARCH_FIELDS);
  const r = await fetchJson(url);
  if (!r.ok || !r.json) return [];
  const hits = (r.json as { hits?: OffSearchHit[] }).hits ?? [];
  return hits
    .map(mapOffHit)
    .filter((x): x is NutritionItem => x !== null && x.calories > 0);
}

// ---------- USDA FoodData Central mapping ------------------------------------
interface FdcNutrient {
  nutrientNumber?: string;
  value?: number;
}
interface FdcFood {
  fdcId?: number;
  description?: string;
  brandName?: string;
  brandOwner?: string;
  foodNutrients?: FdcNutrient[];
}

function fdcVal(nutrients: FdcNutrient[], numberCode: string): number {
  const hit = nutrients.find((n) => n.nutrientNumber === numberCode);
  return hit ? num(hit.value) : 0;
}

function mapFdcFood(f: FdcFood): NutritionItem | null {
  const name = (f.description ?? "").trim();
  if (!name || !f.fdcId) return null;
  const ns = f.foodNutrients ?? [];
  const calories = fdcVal(ns, "208");
  const micros: NonNullable<NutritionItem["micros"]> = {};
  const iron = fdcVal(ns, "303");
  const calcium = fdcVal(ns, "301");
  const potassium = fdcVal(ns, "306");
  const magnesium = fdcVal(ns, "304");
  const vitC = fdcVal(ns, "401");
  if (iron) micros.ironMg = round(iron, 1);
  if (calcium) micros.calciumMg = Math.round(calcium);
  if (potassium) micros.potassiumMg = Math.round(potassium);
  if (magnesium) micros.magnesiumMg = Math.round(magnesium);
  if (vitC) micros.vitaminCMg = Math.round(vitC);
  // Title-case the SHOUTY USDA descriptions for a calmer UI.
  const pretty = name
    .toLowerCase()
    .replace(/(^|[\s,(/])([a-zäöü])/g, (_, p, ch) => p + ch.toUpperCase());
  return {
    id: `fdc:${f.fdcId}`,
    source: "usda",
    name: pretty,
    brand: (f.brandName || f.brandOwner)?.trim() || undefined,
    servingLabel: "100 g",
    protein: round(fdcVal(ns, "203")),
    carbs: round(fdcVal(ns, "205")),
    fat: round(fdcVal(ns, "204")),
    fiber: round(fdcVal(ns, "291")),
    calories: Math.round(calories),
    micros: Object.keys(micros).length ? micros : undefined,
  };
}

async function searchFdc(q: string, limit: number): Promise<NutritionItem[]> {
  const key = fdcKey();
  if (!key) return [];
  const url = new URL(FDC_SEARCH_URL);
  url.searchParams.set("api_key", key);
  url.searchParams.set("query", q);
  url.searchParams.set("pageSize", String(limit));
  url.searchParams.set("dataType", "Foundation,SR Legacy");
  const r = await fetchJson(url);
  if (!r.ok || !r.json) return [];
  const foods = (r.json as { foods?: FdcFood[] }).foods ?? [];
  return foods
    .map(mapFdcFood)
    .filter((x): x is NutritionItem => x !== null && x.calories > 0);
}

// ---------- routes -----------------------------------------------------------
// GET /nutrition/search?q=Skyr&limit=12 -> merged generic + product results.
router.get("/search", async (req, res) => {
  const q = String(req.query["q"] ?? "").trim();
  if (q.length < 2) {
    res.json({ items: [], sources: { usda: false, openfoodfacts: false } });
    return;
  }
  const limit = clampInt(req.query["limit"], 4, 20, 12);
  const cacheKey = `search:${limit}:${q.toLowerCase()}`;
  const cached = cacheGet<{ items: NutritionItem[] }>(cacheKey);
  if (cached) {
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.json(cached);
    return;
  }

  const per = Math.ceil(limit / 2);
  let usda: NutritionItem[] = [];
  let off: NutritionItem[] = [];
  try {
    [usda, off] = await Promise.all([searchFdc(q, per), searchOff(q, per)]);
  } catch (err) {
    req.log.warn({ err }, "nutrition search upstream error");
  }

  // Interleave generic (USDA) and branded (OFF) so both surface near the top.
  const merged: NutritionItem[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < Math.max(usda.length, off.length); i++) {
    for (const item of [usda[i], off[i]]) {
      if (!item) continue;
      const dedupe = item.name.toLowerCase();
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      merged.push(item);
    }
  }
  const payload = {
    items: merged.slice(0, limit),
    sources: { usda: !!fdcKey(), openfoodfacts: true },
  };
  cacheSet(cacheKey, payload);
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.json(payload);
});

// GET /nutrition/barcode?code=737628064502 -> a single Open Food Facts product.
router.get("/barcode", async (req, res) => {
  const code = String(req.query["code"] ?? "").trim();
  if (!/^\d{6,14}$/.test(code)) {
    res.status(400).json({ error: "invalid_barcode" });
    return;
  }
  const cacheKey = `barcode:${code}`;
  const cached = cacheGet<{ item: NutritionItem }>(cacheKey);
  if (cached) {
    res.setHeader("Cache-Control", "public, max-age=21600");
    res.json(cached);
    return;
  }

  const url = new URL(`${OFF_PRODUCT_URL}/${code}.json`);
  url.searchParams.set("fields", OFF_PRODUCT_FIELDS);
  const r = await fetchJson(url);
  if (!r.ok) {
    req.log.warn({ status: r.status, code }, "barcode lookup upstream error");
    res.status(502).json({ error: "nutrition_upstream_error" });
    return;
  }
  const body = r.json as { status?: number; product?: OffProduct };
  const item = body.status === 1 && body.product ? mapOffProduct(body.product) : null;
  if (!item) {
    res.status(404).json({ error: "product_not_found" });
    return;
  }
  const payload = { item };
  cacheSet(cacheKey, payload);
  res.setHeader("Cache-Control", "public, max-age=21600");
  res.json(payload);
});

export default router;
