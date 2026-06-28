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
import { macroSplit } from "./pillarEngines";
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
}

/**
 * Deterministic single-day meal plan. For each slot the templates compatible
 * with the diet are scored (weakest-pillar match + protein density + a seeded
 * jitter) and the top one is chosen — stable per date, varied across dates.
 */
export function buildDayMealPlan(date: string, opts: MealPlanOptions): DayMealPlan {
  const rng = mulberry32(hashStr(date + opts.diet + opts.weakPillar));
  const proteinBias = opts.goal.toLowerCase().includes("leistung") ? 1.4 : 1;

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
      const score = pillarMatch * 1.2 + proteinScore + rng() * 0.6;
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
