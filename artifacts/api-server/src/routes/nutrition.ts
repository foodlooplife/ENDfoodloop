import { Router, type IRouter } from "express";
import multer from "multer";
import type OpenAI from "openai";
import { requireAuth } from "../lib/auth";
import { getCoachClient } from "../lib/openaiClient";
import { logLlmUsage } from "../lib/llmLogger";
import { nutritionRateLimit } from "../lib/nutritionRateLimit";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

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
  imageUrl?: string; // OFF product photo (front) — barcode lookups only
  servingUnits?: { label: string; grams: number }[]; // parsed "Stück" chips
}

// ---------- tiny in-memory TTL cache ----------------------------------------
// External nutrition data is effectively static, so a short-lived cache spares
// the upstream APIs (and respects their rate limits) across users/sessions.
// Each entry stores its own TTL so successful lookups (6 h) and negative
// not-found results (10 min) can coexist in the same map.
const CACHE_TTL_MS = 1000 * 60 * 60 * 6;  // 6 h — successful lookups
const NOT_FOUND_TTL_MS = 1000 * 60 * 10;  // 10 min — negative (404) results
const CACHE_MAX = 500;
const cache = new Map<string, { at: number; ttl: number; data: unknown }>();

function cacheGet<T>(key: string): T | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > hit.ttl) {
    cache.delete(key);
    return undefined;
  }
  // refresh LRU position
  cache.delete(key);
  cache.set(key, hit);
  return hit.data as T;
}

function cacheSet(key: string, data: unknown, ttl = CACHE_TTL_MS): void {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), ttl, data });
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
  serving_size?: string;
  serving_quantity?: number | string;
  quantity?: string;
  product_quantity?: number | string;
  image_front_url?: string;
  image_url?: string;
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

// Parse OFF serving/quantity fields into tappable "Stück" chips. Recognizes the
// common "N x Mg" multi-pack pattern (e.g. "5 x 30g" → 5 pieces of 30 g) and
// falls back to serving_quantity (grams per single serving). Returns an empty
// array when nothing parseable is present, so the app hides the "Stück" mode.
function parseServingUnits(p: OffProduct): { label: string; grams: number }[] {
  const MAX_CHIPS = 6;
  // "5 x 30g" / "5x30 g" / "4 × 25 g" — count × grams-per-piece.
  const src = `${p.quantity ?? ""} ${p.serving_size ?? ""}`;
  const multi = src.match(/(\d+)\s*[x×]\s*([\d.,]+)\s*g/i);
  if (multi) {
    const count = parseInt(multi[1] ?? "", 10);
    const perPiece = parseFloat((multi[2] ?? "").replace(",", "."));
    if (Number.isFinite(count) && count >= 2 && count <= 50 && perPiece > 0) {
      const n = Math.min(count, MAX_CHIPS);
      return Array.from({ length: n }, (_, i) => {
        const pieces = i + 1;
        const grams = Math.round(perPiece * pieces);
        return { label: `${pieces} Stück (${grams}g)`, grams };
      });
    }
  }
  // serving_quantity — grams for one serving. Offer 1–3 servings as chips.
  const servingGrams = num(p.serving_quantity);
  if (servingGrams > 0 && servingGrams < 2000) {
    return Array.from({ length: 3 }, (_, i) => {
      const pieces = i + 1;
      const grams = Math.round(servingGrams * pieces);
      return { label: `${pieces} Stück (${grams}g)`, grams };
    });
  }
  return [];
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
    imageUrl: (p.image_front_url || p.image_url || "").trim() || undefined,
    servingUnits: (() => {
      const units = parseServingUnits(p);
      return units.length ? units : undefined;
    })(),
  };
}

const OFF_SEARCH_FIELDS =
  "code,product_name,product_name_de,brands,nutriments,nutriscore_grade,image_front_url,image_url,serving_size,serving_quantity,quantity,product_quantity";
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
router.get("/search", nutritionRateLimit, async (req, res) => {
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

// POST /nutrition/photo-analyze
// Accepts a base64 JPEG (no data-URL prefix), calls GPT-4o vision, returns up
// to 6 identified food items with estimated macros for the visible portion.
// Requires auth so the photo can be tied to a user session and the endpoint is
// not open to anonymous abuse. The image is never stored — it lives only in
// memory for the duration of the LLM call.
const PHOTO_VISION_MODEL = "gpt-4o";
const PHOTO_MAX_IMAGES = 5;
const PHOTO_SYSTEM_PROMPT = `You are a nutrition expert. The user may provide MULTIPLE photos of the SAME single meal taken from different angles (top overview, side for depth/volume, close-up of hard-to-see ingredients), plus an OPTIONAL free-text description of things not visible (sauces, dressings, oil in the pan, hidden layers).
Treat ALL photos together as ONE meal — never double-count an item just because it appears in several photos. Cross-reference the angles to estimate portion size and volume more accurately, and use the text description to account for hidden calories (oil, dressing, sauce, multiple layers).
For each food item estimate the portion actually shown (not per 100g).
For each item also include a "confidence" field — a qualitative self-assessment of how reliable your estimate is, exactly one of "high", "medium", or "low". Use "high" when the food is clearly identifiable and the portion is easy to judge, "medium" when partly obscured or ambiguous, and "low" when you are mostly guessing (hidden layers, unclear ingredients, hard-to-judge volume).
Return ONLY a valid JSON array — no prose, no code fences — like:
[{"name":"Haferflocken","portion":"80g","calories":300,"protein":10,"carbs":54,"fat":5,"fiber":7,"confidence":"high"}]
Rules:
- Use German food names.
- Estimates must reflect the actual portion of the meal, not a standard serving.
- If nothing edible is visible, return [].
- Maximum 6 items.`;

router.post("/photo-analyze", requireAuth, async (req, res) => {
  // Accept the multi-shot payload (images: string[], max 5) with optional
  // free-text description. Backward-compatible with the legacy single-image
  // payload (image: string). Images are never stored — they live only in
  // memory for the duration of the LLM call.
  const body = req.body ?? {};
  const rawImages: unknown[] = Array.isArray(body.images)
    ? body.images
    : typeof body.image === "string"
      ? [body.image]
      : [];
  const images = rawImages
    .filter((x): x is string => typeof x === "string" && x.length >= 100)
    .slice(0, PHOTO_MAX_IMAGES);
  if (images.length === 0) {
    res.status(400).json({ error: "image_required" });
    return;
  }
  // Reject oversized payloads (~4 MB base64 per image × 5) to prevent abuse.
  const totalLength = images.reduce((sum, img) => sum + img.length, 0);
  if (totalLength > 5_000_000 * PHOTO_MAX_IMAGES) {
    res.status(413).json({ error: "image_too_large" });
    return;
  }
  const description =
    typeof body.description === "string" ? body.description.trim().slice(0, 600) : "";

  const openai = getCoachClient();
  if (!openai) {
    res.status(503).json({ error: "ai_unavailable", foods: [] });
    return;
  }
  try {
    const userContent: OpenAI.Chat.Completions.ChatCompletionContentPart[] = images.map(
      (img) => ({
        type: "image_url",
        image_url: { url: `data:image/jpeg;base64,${img}`, detail: "low" },
      }),
    );
    if (description) {
      userContent.push({
        type: "text",
        text: `Zusätzliche Beschreibung des Nutzers (versteckte Zutaten, Soßen, Öl, Dressing, Schichten etc.): ${description}`,
      });
    }
    const completion = await openai.chat.completions.create({
      model: PHOTO_VISION_MODEL,
      messages: [
        { role: "system", content: PHOTO_SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
      max_tokens: 600,
    });
    // Fire-and-forget usage log for the vision call.
    logLlmUsage({
      userId: req.dbUser?.id,
      callType: "photo_analyze",
      tokensIn: completion.usage?.prompt_tokens ?? 0,
      tokensOut: completion.usage?.completion_tokens ?? 0,
    });
    const raw = completion.choices[0]?.message?.content?.trim() ?? "[]";
    // Extract the first JSON array from the model output.
    const arrayMatch = raw.match(/\[[\s\S]*\]/);
    if (!arrayMatch) {
      res.json({ foods: [] });
      return;
    }
    interface RawFood {
      name?: unknown;
      portion?: unknown;
      calories?: unknown;
      protein?: unknown;
      carbs?: unknown;
      fat?: unknown;
      fiber?: unknown;
      confidence?: unknown;
    }
    // Normalize the model's qualitative confidence to an allowed level. Anything
    // missing or unrecognized is dropped (field omitted) so the client can
    // degrade gracefully — never guessed.
    const normalizeConfidence = (
      v: unknown,
    ): "high" | "medium" | "low" | undefined => {
      if (typeof v !== "string") return undefined;
      const s = v.trim().toLowerCase();
      return s === "high" || s === "medium" || s === "low" ? s : undefined;
    };
    const parsed: RawFood[] = JSON.parse(arrayMatch[0]);
    const foods = Array.isArray(parsed)
      ? parsed.slice(0, 6).map((f) => {
          const confidence = normalizeConfidence(f.confidence);
          return {
            name:     String(f.name     ?? "Unbekannt"),
            portion:  String(f.portion  ?? "1 Portion"),
            calories: Math.round(Number(f.calories) || 0),
            protein:  Math.round(Number(f.protein)  || 0),
            carbs:    Math.round(Number(f.carbs)     || 0),
            fat:      Math.round(Number(f.fat)       || 0),
            fiber:    Math.round(Number(f.fiber)     || 0),
            ...(confidence ? { confidence } : {}),
          };
        })
      : [];
    res.json({ foods });
  } catch (err) {
    req.log.error(err, "photo-analyze failed");
    res.status(500).json({ error: "analysis_failed", foods: [] });
  }
});

// POST /nutrition/transcribe
// Accepts a short audio recording (multipart/form-data, field "audio"), sends
// it to OpenAI Whisper with German language hint, and returns the transcript.
// Requires auth to prevent open-API abuse. The audio buffer lives only in
// memory for the duration of the call and is never stored.
const WHISPER_MODEL = "whisper-1";
const TRANSCRIBE_MAX_DURATION_HINT_MS = 60_000; // soft guidance only

router.post(
  "/transcribe",
  requireAuth,
  upload.single("audio"),
  async (req, res) => {
    if (!req.file || req.file.size === 0) {
      res.status(400).json({ error: "audio_required" });
      return;
    }

    const openai = getCoachClient();
    if (!openai) {
      res.status(503).json({ error: "ai_unavailable" });
      return;
    }

    try {
      // Determine MIME / filename from the uploaded file's detected mime type.
      const mime = req.file.mimetype || "audio/m4a";
      const ext = mime.includes("webm")
        ? "webm"
        : mime.includes("wav")
          ? "wav"
          : mime.includes("ogg")
            ? "ogg"
            : "m4a";
      const file = new File([new Uint8Array(req.file.buffer)], `recording.${ext}`, {
        type: mime,
      });

      const transcription = await openai.audio.transcriptions.create({
        file,
        model: WHISPER_MODEL,
        language: "de",
        prompt:
          "Mahlzeitbeschreibung: Zutaten, Soßen, Dressings, Öl, Dressing, Gewürze.",
      });

      void TRANSCRIBE_MAX_DURATION_HINT_MS;
      res.json({ text: transcription.text ?? "" });
    } catch (err) {
      req.log.error(err, "transcribe failed");
      res.status(500).json({ error: "transcription_failed" });
    }
  },
);

// GET /nutrition/barcode?code=737628064502 -> a single Open Food Facts product.
router.get("/barcode", nutritionRateLimit, async (req, res) => {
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

  // Negative cache: absorb repeated scans of a barcode that OFF doesn't know.
  // 404s are cached for NOT_FOUND_TTL_MS (10 min) so a user repeatedly scanning
  // an unknown product doesn't generate a burst of identical upstream calls.
  // 502s (upstream errors) are deliberately never cached so transient failures
  // are always retried on the next scan.
  const notFoundKey = `barcode-notfound:${code}`;
  if (cacheGet<null>(notFoundKey) !== undefined) {
    res.status(404).json({ error: "product_not_found" });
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
    cacheSet(notFoundKey, null, NOT_FOUND_TTL_MS);
    res.status(404).json({ error: "product_not_found" });
    return;
  }
  const payload = { item };
  cacheSet(cacheKey, payload);
  res.setHeader("Cache-Control", "public, max-age=21600");
  res.json(payload);
});

export default router;
