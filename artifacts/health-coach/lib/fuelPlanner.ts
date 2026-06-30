// FoodLoop deterministic Fuel planner.
//
// Three deterministic engines power the Fuel pillar's nutrition platform:
//   1. macroTargets  — goal-dependent calorie + macro (P/C/F) Soll vs. Ist.
//   2. meal planner  — day/week meal plans selected from MEAL_TEMPLATES, biased
//                      by goal, dietary style and the weakest pillar; macros are
//                      summed from FOOD_LIBRARY (no external food API).
//   3. shopping list — aggregates the chosen meals' ingredients.
// Plus `foodToRecovery`, the Fuel→Recover narrative link.
//
// Determinism: meal selection is seeded by date (hashStr → mulberry32), so the
// plan is stable per day but varies day to day.

import { FOOD_LIBRARY } from "./data/foods";
import { DietTag, MEAL_TEMPLATES, MealSlotKey, MealTemplate } from "./data/meals";
import {
  hrvFingerprint,
  loadStatus,
  macroSplit,
  metabolismFingerprint,
} from "./pillarEngines";
import { DayMetrics, FoodItem, PillarKey } from "./types";

// ---------------------------------------------------------------- helpers
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FOOD_BY_ID: Record<string, FoodItem> = Object.fromEntries(
  FOOD_LIBRARY.map((f) => [f.id, f]),
);

const SLOTS: MealSlotKey[] = ["Frühstück", "Mittag", "Snack", "Abend"];

// ---------------------------------------------------------------- macro targets
export interface MacroTargets {
  goalLabel: string;
  calorieTarget: number;
  proteinTarget: number;
  carbsTarget: number;
  fatTarget: number;
  // current intake
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  // progress 0–100+ (% of target)
  caloriePct: number;
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
  remainingCalories: number;
  remainingProtein: number;
}

/**
 * Goal-dependent calorie + macro targets vs. what has been logged today.
 * Protein target comes from the profile (day.proteinTarget); fat is a goal-tuned
 * share of calories, carbs the remainder. Current macros reuse `macroSplit`.
 */
export function macroTargets(day: DayMetrics, goal: string): MacroTargets {
  const g = (goal || "").toLowerCase();
  let fatPctOfCal = 0.28;
  let goalLabel = "Ausgewogen";
  if (g.includes("gewicht") || g.includes("abnehm") || g.includes("weight")) {
    fatPctOfCal = 0.32;
    goalLabel = "Gewichtsmanagement";
  } else if (g.includes("leistung") || g.includes("performance") || g.includes("muskel")) {
    fatPctOfCal = 0.24;
    goalLabel = "Leistung & Recovery";
  } else if (g.includes("energie")) {
    fatPctOfCal = 0.27;
    goalLabel = "Energie";
  }

  const calorieTarget = day.calorieTarget;
  const proteinTarget = day.proteinTarget;
  const proteinKcal = proteinTarget * 4;
  const fatKcal = Math.round(calorieTarget * fatPctOfCal);
  const carbsKcal = Math.max(0, calorieTarget - proteinKcal - fatKcal);
  const carbsTarget = Math.round(carbsKcal / 4);
  const fatTarget = Math.round(fatKcal / 9);

  const cur = macroSplit(day);
  const pct = (v: number, t: number) => (t > 0 ? Math.round((v / t) * 100) : 0);

  return {
    goalLabel,
    calorieTarget,
    proteinTarget,
    carbsTarget,
    fatTarget,
    calories: Math.round(day.calories),
    protein: cur.proteinG,
    carbs: cur.carbsG,
    fat: cur.fatG,
    caloriePct: pct(day.calories, calorieTarget),
    proteinPct: pct(cur.proteinG, proteinTarget),
    carbsPct: pct(cur.carbsG, carbsTarget),
    fatPct: pct(cur.fatG, fatTarget),
    remainingCalories: Math.max(0, calorieTarget - Math.round(day.calories)),
    remainingProtein: Math.max(0, proteinTarget - cur.proteinG),
  };
}

// ---------------------------------------------------------------- adaptive frame
/** One transparent stellschraube: which signal fired, what it changes, and why. */
export interface FuelFrameFactor {
  signal: string; // the triggering signal, e.g. "HRV 12 % unter Baseline"
  effect: string; // the concrete adjustment, e.g. "+Protein, früheres Abendessen"
  reason: string; // plain-German justification
}

export interface AdaptiveFuelFrame {
  date: string;
  intensityLabel: string; // planned training intensity
  plannedLoad: number;
  recoveryBand: "gut" | "mittel" | "niedrig";
  goalLabel: string;
  // adjusted Soll (the predictive day frame)
  calorieTarget: number;
  proteinTarget: number;
  carbsTarget: number;
  fatTarget: number;
  // base Soll (before adaptation) — for transparent deltas
  baseCalorieTarget: number;
  baseProteinTarget: number;
  baseCarbsTarget: number;
  baseFatTarget: number;
  calorieDelta: number;
  proteinDelta: number;
  carbsDelta: number;
  fatDelta: number;
  // meal-selection biases (consumed by buildDayMealPlan)
  proteinBias: number;
  carbBias: number;
  // timing
  earlierDinner: boolean;
  periWorkout: boolean;
  timingNote: string;
  // transparency
  factors: FuelFrameFactor[];
  headline: string;
  summary: string;
}

const clampNum = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round2 = (v: number) => Math.round(v * 100) / 100;
function meanOf(a: number[]): number {
  return a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
}
const de1 = (v: number) => v.toFixed(1).replace(".", ",");

export interface AdaptiveFrameOptions {
  /** Planned training load for today; defaults to today's logged trainingLoad. */
  plannedLoad?: number;
}

/**
 * Predictive ("vorausschauende") nutrition frame: a deterministic adaptive day
 * target derived from all relevant in-app signals — HRV vs. baseline, recovery
 * (sleep/subjective/RHR), planned training intensity & chronic load, soreness,
 * the metabolism fingerprint (measured TDEE), protein status and hydration.
 *
 * It only *reads* the same raw inputs the Biological Score consumes; it never
 * recomputes the score. `hist` ends WITH today (last element); baselines exclude
 * today so today is compared against its own history.
 */
export function adaptiveFuelFrame(
  hist: DayMetrics[],
  goal: string,
  options: AdaptiveFrameOptions = {},
): AdaptiveFuelFrame {
  const day = hist[hist.length - 1];
  const base = macroTargets(day, goal);
  const baseFatPct =
    base.calorieTarget > 0 ? (base.fatTarget * 9) / base.calorieTarget : 0.28;

  const hrvFp = hrvFingerprint(day, hist);
  const load = loadStatus(day, hist);
  const metab = metabolismFingerprint(hist, goal);

  // recovery raw signals (baselines exclude today)
  const prior = hist.length >= 2 ? hist.slice(0, -1) : hist;
  const rhrBaseline = Math.round(
    meanOf(prior.slice(-30).map((d) => d.restingHR)) || day.restingHR,
  );
  const rhrDelta = Math.round(day.restingHR - rhrBaseline);
  const sleepNeed = 480;
  const sleepDebtMin = Math.round(
    hist.slice(-7).reduce((s, d) => s + Math.max(0, sleepNeed - d.sleepDuration), 0),
  );

  const plannedLoad = Math.round(options.plannedLoad ?? day.trainingLoad);
  const hard = plannedLoad >= 120;
  const moderate = !hard && plannedLoad >= 70;
  const light = !hard && !moderate && plannedLoad >= 30;
  const rest = plannedLoad < 30;
  const intensityLabel = hard
    ? "Hartes Training"
    : moderate
      ? "Moderates Training"
      : light
        ? "Leichter Tag"
        : "Rest-Tag";

  // recovery band from the count of negative signals
  let neg = 0;
  if (day.subjectiveRecovery <= 2) neg++;
  if (rhrDelta >= 4) neg++;
  if (day.sleepDuration < 420) neg++;
  if (hrvFp.band === "unter") neg++;
  if (sleepDebtMin >= 180) neg++;
  const recoveryBand: AdaptiveFuelFrame["recoveryBand"] =
    neg >= 2 ? "niedrig" : neg === 1 ? "mittel" : "gut";

  const factors: FuelFrameFactor[] = [];
  let calorieAdj = 0;
  let proteinAdj = 0; // grams
  let fatPctAdj = 0; // additive to fat share of calories
  let carbBias = 0;
  let proteinBias =
    /leistung|muskel|performance|aufbau/.test(goal.toLowerCase()) ? 1.4 : 1;
  let earlierDinner = false;
  let periWorkout = false;

  // --- planned training intensity ---
  if (hard) {
    calorieAdj += 320;
    carbBias += 1.3;
    fatPctAdj -= 0.03;
    periWorkout = true;
    factors.push({
      signal: `Hartes Training geplant · Last ${plannedLoad}`,
      effect: "+Kohlenhydrate, Peri-Workout-Fenster",
      reason: "Volle Glykogenspeicher für die Einheit und schnelle Auffüllung danach.",
    });
  } else if (moderate) {
    calorieAdj += 160;
    carbBias += 0.7;
    periWorkout = true;
    factors.push({
      signal: `Moderates Training geplant · Last ${plannedLoad}`,
      effect: "+leichte Kohlenhydrate",
      reason: "Genug Energie für die Einheit, ohne den Tagesrahmen zu überladen.",
    });
  } else if (rest) {
    calorieAdj -= 160;
    proteinAdj += 10;
    fatPctAdj += 0.02;
    carbBias -= 0.5;
    factors.push({
      signal: "Rest-Tag",
      effect: "−Kalorien, höherer Eiweißanteil",
      reason: "Geringer Energiebedarf → Kalorien leicht senken, Protein schützt die Muskulatur.",
    });
  }

  // --- HRV vs. baseline ---
  if (hrvFp.band === "unter") {
    proteinAdj += 14;
    proteinBias += 0.4;
    carbBias -= 0.2;
    earlierDinner = true;
    factors.push({
      signal: `HRV ${Math.abs(Math.round(hrvFp.deltaPct))} % unter Baseline`,
      effect: "+Protein, früheres Abendessen",
      reason:
        "Belastetes Nervensystem braucht Reparatur-Protein; frühes Essen entlastet die nächtliche Erholung.",
    });
  } else if (hrvFp.band === "über") {
    factors.push({
      signal: `HRV ${Math.round(hrvFp.deltaPct)} % über Baseline`,
      effect: "Rahmen bestätigt",
      reason: "Autonom stark erholt — der Standardrahmen passt, kein zusätzlicher Eingriff.",
    });
  }

  // --- chronic training load ---
  if (load.zone === "hoch" || load.acwr > 1.25) {
    proteinAdj += 10;
    proteinBias += 0.3;
    factors.push({
      signal: `Trainingslast hoch · ACWR ${de1(load.acwr)}`,
      effect: "+Protein",
      reason: "Hohe Akutlast erhöht den Reparaturbedarf der Muskulatur.",
    });
  }

  // --- soreness ---
  if (day.soreness >= 3) {
    proteinAdj += 8;
    proteinBias += 0.2;
    factors.push({
      signal: `Muskelkater ${de1(day.soreness)}/5`,
      effect: "+Protein, entzündungshemmende Auswahl",
      reason: "Mehr Eiweiß und Omega-3-reiche Lebensmittel unterstützen die Regeneration.",
    });
  }

  // --- recovery (sleep / subjective / RHR) ---
  if (recoveryBand !== "gut") {
    earlierDinner = true;
    const driver =
      day.subjectiveRecovery <= 2
        ? `Erholung ${day.subjectiveRecovery}/5`
        : rhrDelta >= 4
          ? `Ruhepuls +${rhrDelta} bpm über Baseline`
          : sleepDebtMin >= 180
            ? `Schlafschuld ${Math.round(sleepDebtMin / 60)} h`
            : `Schlaf ${de1(day.sleepDuration / 60)} h letzte Nacht`;
    factors.push({
      signal: driver,
      effect: "früheres, leichteres Abendessen",
      reason: "Unvollständige Erholung → den Schlaf nicht mit später, schwerer Kost belasten.",
    });
  }

  // --- metabolism fingerprint (measured TDEE) ---
  if (metab.status === "ok") {
    const diff = Math.round(
      clampNum(metab.recommendedIntake - base.calorieTarget, -200, 200),
    );
    calorieAdj += diff;
    factors.push({
      signal: `Stoffwechsel · TDEE ${metab.tdee} kcal`,
      effect:
        diff > 0
          ? `+${diff} kcal Richtung Zielzufuhr`
          : diff < 0
            ? `${diff} kcal Richtung Zielzufuhr`
            : "Kalorienrahmen bestätigt",
      reason: `Gemessener Verbrauch und Ziel „${metab.goalLabel}" verankern den Rahmen.`,
    });
    if (metab.adapted) {
      carbBias += 0.5;
      calorieAdj += 100;
      factors.push({
        signal: "Metabolische Anpassung erkannt",
        effect: "Refeed-/KH-Tag",
        reason: "Verbrauch im Defizit gesunken — ein höherer KH-Tag kann ihn wieder anheben.",
      });
    }
  }

  // --- protein status (today vs. target) ---
  const proteinRatio = day.proteinTarget > 0 ? day.protein / day.proteinTarget : 1;
  if (proteinRatio < 0.7) {
    proteinBias += 0.3;
    factors.push({
      signal: `Protein erst ${Math.round(proteinRatio * 100)} % des Ziels`,
      effect: "proteinbetonte Auswahl",
      reason: "Heutige Mahlzeiten priorisieren eiweißreiche Templates, um die Lücke zu schließen.",
    });
  }

  // --- hydration ---
  if (day.hydration / 2.5 < 0.7) {
    factors.push({
      signal: `Hydration ${de1(day.hydration)} L`,
      effect: "wasserreiche Lebensmittel",
      reason: "Mehr Gemüse und Suppen helfen, das Flüssigkeitsziel zu erreichen.",
    });
  }

  // --- compose the adjusted frame ---
  const calorieTarget = Math.max(1200, Math.round(base.calorieTarget + calorieAdj));
  const proteinTarget = Math.round(base.proteinTarget + proteinAdj);
  const finalFatPct = clampNum(baseFatPct + fatPctAdj, 0.18, 0.38);
  const proteinKcal = proteinTarget * 4;
  const fatKcal = Math.round(calorieTarget * finalFatPct);
  const carbsKcal = Math.max(0, calorieTarget - proteinKcal - fatKcal);
  const carbsTarget = Math.round(carbsKcal / 4);
  const fatTarget = Math.round(fatKcal / 9);

  const timingParts: string[] = [];
  if (periWorkout)
    timingParts.push("Kohlenhydrate um das Training herum legen (Peri-Workout-Fenster)");
  if (earlierDinner) timingParts.push("letzte Mahlzeit früher und leichter halten");
  const timingNote =
    timingParts.length > 0
      ? `Timing: ${timingParts.join("; ")}.`
      : "Timing: gleichmäßig über den Tag verteilt — kein besonderer Eingriff nötig.";

  const calDir =
    calorieTarget > base.calorieTarget
      ? "höher"
      : calorieTarget < base.calorieTarget
        ? "niedriger"
        : "stabil";
  const headline =
    factors.length === 0
      ? "Ausgeglichener Tag — der Standardrahmen passt heute."
      : `${intensityLabel} bei Erholung „${recoveryBand}" → Tagesrahmen ${calDir} ausgesteuert.`;
  const summary = `${calorieTarget} kcal · ${proteinTarget} g P / ${carbsTarget} g KH / ${fatTarget} g F — abgeleitet aus HRV, Erholung & geplantem Training.`;

  return {
    date: day.date,
    intensityLabel,
    plannedLoad,
    recoveryBand,
    goalLabel: base.goalLabel,
    calorieTarget,
    proteinTarget,
    carbsTarget,
    fatTarget,
    baseCalorieTarget: base.calorieTarget,
    baseProteinTarget: base.proteinTarget,
    baseCarbsTarget: base.carbsTarget,
    baseFatTarget: base.fatTarget,
    calorieDelta: calorieTarget - base.calorieTarget,
    proteinDelta: proteinTarget - base.proteinTarget,
    carbsDelta: carbsTarget - base.carbsTarget,
    fatDelta: fatTarget - base.fatTarget,
    proteinBias: round2(proteinBias),
    carbBias: round2(carbBias),
    earlierDinner,
    periWorkout,
    timingNote,
    factors,
    headline,
    summary,
  };
}

// ---------------------------------------------------------------- meal plan
export interface PlannedMeal {
  template: MealTemplate;
  items: FoodItem[];
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  calories: number;
}
export interface DayMealPlan {
  date: string;
  meals: PlannedMeal[];
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  calories: number;
}

function templateMacros(t: MealTemplate) {
  let protein = 0,
    carbs = 0,
    fat = 0,
    fiber = 0,
    calories = 0;
  const items: FoodItem[] = [];
  for (const id of t.itemIds) {
    const f = FOOD_BY_ID[id];
    if (!f) continue;
    items.push(f);
    protein += f.protein;
    carbs += f.carbs;
    fat += f.fat;
    fiber += f.fiber;
    calories += f.calories;
  }
  return {
    items,
    protein: Math.round(protein),
    carbs: Math.round(carbs),
    fat: Math.round(fat),
    fiber: Math.round(fiber),
    calories: Math.round(calories),
  };
}

/** Map a free-text dietary style onto the diet tag used by templates. */
export function dietTagFromStyle(style: string): DietTag {
  const s = (style || "").toLowerCase();
  if (s.includes("vegan")) return "vegan";
  if (s.includes("vegetar") || s.includes("pflanz")) return "vegetarisch";
  if (s.includes("pesc") || s.includes("fisch")) return "pescetarisch";
  return "omnivor";
}

export interface MealPlanOptions {
  diet: DietTag;
  weakPillar: PillarKey;
  goal: string;
  /**
   * Optional adaptive-frame biases (from `adaptiveFuelFrame`). When set they
   * steer the seeded template selection: higher `proteinBias` favours protein-
   * dense templates, higher `carbBias` favours carb-rich templates (e.g. on hard
   * training days). Omitted → goal-derived protein bias, no carb bias
   * (backward-compatible with existing callers).
   */
  proteinBias?: number;
  carbBias?: number;
}

/**
 * Deterministic single-day meal plan. For each slot the templates compatible
 * with the diet are scored (weakest-pillar match + protein density + a seeded
 * jitter) and the top one is chosen — stable per date, varied across dates.
 */
export function buildDayMealPlan(date: string, opts: MealPlanOptions): DayMealPlan {
  const rng = mulberry32(hashStr(date + opts.diet + opts.weakPillar));
  const proteinBias =
    opts.proteinBias ?? (opts.goal.toLowerCase().includes("leistung") ? 1.4 : 1);
  const carbBias = opts.carbBias ?? 0;

  const meals: PlannedMeal[] = [];
  for (const slot of SLOTS) {
    const candidates = MEAL_TEMPLATES.filter(
      (t) => t.slot === slot && t.dietTags.includes(opts.diet),
    );
    if (candidates.length === 0) continue;
    const scored = candidates.map((t) => {
      const m = templateMacros(t);
      const pillarMatch = t.pillarTags.includes(opts.weakPillar) ? 1 : 0;
      const proteinScore = (m.protein / 50) * proteinBias;
      const carbScore = (m.carbs / 60) * carbBias;
      const score = pillarMatch * 1.2 + proteinScore + carbScore + rng() * 0.6;
      return { t, m, score };
    });
    scored.sort((a, b) => b.score - a.score);
    const best = scored[0];
    meals.push({
      template: best.t,
      items: best.m.items,
      protein: best.m.protein,
      carbs: best.m.carbs,
      fat: best.m.fat,
      fiber: best.m.fiber,
      calories: best.m.calories,
    });
  }

  const totals = meals.reduce(
    (acc, m) => ({
      protein: acc.protein + m.protein,
      carbs: acc.carbs + m.carbs,
      fat: acc.fat + m.fat,
      fiber: acc.fiber + m.fiber,
      calories: acc.calories + m.calories,
    }),
    { protein: 0, carbs: 0, fat: 0, fiber: 0, calories: 0 },
  );

  return { date, meals, ...totals };
}

const DAY_LABELS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

export interface WeekDayPlan {
  dayLabel: string;
  offset: number;
  plan: DayMealPlan;
}

/** Deterministic 7-day plan, seeded by an anchor date + day offset. */
export function buildWeekMealPlan(
  anchorDate: string,
  opts: MealPlanOptions,
): WeekDayPlan[] {
  return DAY_LABELS.map((dayLabel, offset) => ({
    dayLabel,
    offset,
    plan: buildDayMealPlan(`${anchorDate}-w${offset}`, opts),
  }));
}

// ---------------------------------------------------------------- shopping list
export interface ShoppingItem {
  food: FoodItem;
  count: number; // number of meals using it across the plan
  category: string;
}

/** Aggregate every ingredient across the given day-plans into a shopping list. */
export function buildShoppingList(plans: DayMealPlan[]): ShoppingItem[] {
  const counts = new Map<string, number>();
  for (const plan of plans) {
    for (const meal of plan.meals) {
      for (const item of meal.items) {
        counts.set(item.id, (counts.get(item.id) ?? 0) + 1);
      }
    }
  }
  const list: ShoppingItem[] = [];
  for (const [id, count] of counts) {
    const food = FOOD_BY_ID[id];
    if (food) list.push({ food, count, category: food.category });
  }
  list.sort((a, b) => a.category.localeCompare(b.category) || b.count - a.count);
  return list;
}

// ---------------------------------------------------------------- food→recovery
export interface FoodToRecovery {
  headline: string;
  detail: string;
  signals: { label: string; status: "gut" | "ok" | "achten" }[];
}

/**
 * The Fuel→Recover link: how today's nutrition is shaping tomorrow's recovery.
 * Reads protein coverage, hydration and last-meal timing — all real inputs that
 * the score engine already uses — and explains them in plain German.
 */
export function foodToRecovery(day: DayMetrics): FoodToRecovery {
  const proteinRatio = day.proteinTarget > 0 ? day.protein / day.proteinTarget : 0;
  const hydrationRatio = day.hydration / 2.5;
  const lateMeal = day.mealTimingScore < 55;

  const signals: FoodToRecovery["signals"] = [
    {
      label: `Protein ${Math.round(day.protein)} g`,
      status: proteinRatio >= 0.9 ? "gut" : proteinRatio >= 0.7 ? "ok" : "achten",
    },
    {
      label: `Hydration ${day.hydration.toFixed(1)} L`,
      status: hydrationRatio >= 0.9 ? "gut" : hydrationRatio >= 0.7 ? "ok" : "achten",
    },
    {
      label: lateMeal ? "Spätes Abendessen" : "Essfenster ok",
      status: lateMeal ? "achten" : "gut",
    },
  ];

  const weak = signals.filter((s) => s.status === "achten");
  const headline =
    weak.length === 0
      ? "Deine Ernährung stützt die Regeneration."
      : "Zwei Stellschrauben für besseren Schlaf heute Nacht.";
  let detail: string;
  if (weak.length === 0) {
    detail =
      "Protein, Flüssigkeit und Essfenster liegen im grünen Bereich — gute Voraussetzungen für Tiefschlaf und HRV.";
  } else {
    const parts: string[] = [];
    if (proteinRatio < 0.7)
      parts.push(`noch ${Math.round(day.proteinTarget - day.protein)} g Protein für die Muskelreparatur`);
    if (hydrationRatio < 0.7)
      parts.push(`${(2.5 - day.hydration).toFixed(1)} L Wasser bis zum Ziel`);
    if (lateMeal) parts.push("ein früheres Abendessen entlastet den Tiefschlaf");
    detail = `Heute zählt: ${parts.join(", ")}.`;
  }
  return { headline, detail, signals };
}
