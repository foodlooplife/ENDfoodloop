// FoodLoop deterministic meal planner.
//
// Builds a full day's meal plan (Frühstück / Mittag / Abend / Snack) purely
// from the internal `foodProvider` library — no external food APIs. The plan is
// biased toward the user's weakest pillar so eating actually supports the
// limiting score. Selection is seeded by the day's date (mulberry32 +
// hashStr(date)) so the same day always proposes the same plan, but the plan
// varies across days. Each planned meal is directly loggable via `addFoodLog`
// (same FoodLog shape the Track tab produces).

import { foodProvider } from "./providers";
import { DayMetrics, FoodCategory, FoodItem, PillarKey } from "./types";

export type MealType = "Frühstück" | "Mittag" | "Abend" | "Snack";

export interface PlannedFood {
  food: FoodItem;
  servings: number;
}

export interface PlannedMeal {
  mealType: MealType;
  title: string;
  foods: PlannedFood[];
  protein: number;
  fiber: number;
  carbs: number;
  fat: number;
  calories: number;
  rationale: string;
}

export interface DailyMealPlan {
  meals: PlannedMeal[];
  weakestPillar: PillarKey;
  totalProtein: number;
  totalFiber: number;
  totalCarbs: number;
  totalFat: number;
  totalCalories: number;
  proteinTarget: number;
  fiberTarget: number;
  calorieTarget: number;
  note: string;
}

// Daily targets (deterministic constants — the Health Graph has no bodyweight).
export const PROTEIN_TARGET = 140; // g
export const FIBER_TARGET = 30; // g
export const CALORIE_TARGET = 2100; // kcal

const PILLAR_LABEL: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

// goalTags that make a food especially supportive of a given pillar.
const PILLAR_FOOD_AFFINITY: Record<PillarKey, string[]> = {
  recover: ["omega3", "recover", "antioxidantien", "magnesium", "kollagen", "probiotika"],
  move: ["protein", "muskelaufbau", "peri-workout", "energie", "eisen", "ausdauer", "nitrate", "kalium"],
  fuel: ["ballaststoffe", "vollwert", "mikronährstoffe", "pflanzlich", "vitamin-c"],
  mind: ["omega3", "gehirn", "fokus", "antioxidantien", "magnesium"],
};

const PILLAR_RATIONALE: Record<PillarKey, string> = {
  recover: "Omega-3, Antioxidantien & Magnesium unterstützen deine Regeneration.",
  move: "Hochwertiges Protein & Energie für Belastung und Muskelaufbau.",
  fuel: "Ballaststoffreich & nährstoffdicht für eine stabile Versorgung.",
  mind: "Omega-3 & Antioxidantien für Fokus und mentale Klarheit.",
};

interface MealSlot {
  categories: FoodCategory[];
  tag?: string; // preferred goalTag for this slot, if available
}

interface MealBlueprint {
  mealType: MealType;
  title: string;
  slots: MealSlot[];
}

const BLUEPRINTS: MealBlueprint[] = [
  {
    mealType: "Frühstück",
    title: "Frühstück",
    slots: [
      { categories: ["Milchprodukt", "Protein"], tag: "frühstück" },
      { categories: ["Kohlenhydrate"], tag: "frühstück" },
      { categories: ["Obst"] },
    ],
  },
  {
    mealType: "Mittag",
    title: "Mittagessen",
    slots: [
      { categories: ["Protein", "Hülsenfrucht"] },
      { categories: ["Kohlenhydrate"] },
      { categories: ["Gemüse"] },
    ],
  },
  {
    mealType: "Abend",
    title: "Abendessen",
    slots: [
      { categories: ["Protein", "Hülsenfrucht", "Milchprodukt"] },
      { categories: ["Gemüse"] },
      { categories: ["Fett"] },
    ],
  },
  {
    mealType: "Snack",
    title: "Snack",
    slots: [
      { categories: ["Snack", "Fett"] },
      { categories: ["Obst", "Milchprodukt"] },
    ],
  },
];

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function affinityScore(food: FoodItem, affinity: string[]): number {
  return food.goalTags.filter((t) => affinity.includes(t)).length;
}

/** Compute the weakest pillar from a pillar-score map (lowest score wins). */
export function weakestPillarFrom(scores: Record<PillarKey, number>): PillarKey {
  return (Object.keys(scores) as PillarKey[]).sort(
    (a, b) => scores[a] - scores[b],
  )[0];
}

/**
 * Build a deterministic full-day meal plan biased toward `weakestPillar`.
 * Same `today.date` + pillar → same plan. Pure and side-effect free.
 */
export function buildMealPlan(
  today: DayMetrics,
  weakestPillar: PillarKey,
): DailyMealPlan {
  const all = foodProvider.list();
  const rng = mulberry32(hashStr(today.date + "mealplan:" + weakestPillar));
  const affinity = PILLAR_FOOD_AFFINITY[weakestPillar];
  const used = new Set<string>();

  const pick = (slot: MealSlot): PlannedFood | null => {
    const inCat = (f: FoodItem) => slot.categories.includes(f.category);
    let pool = all.filter((f) => inCat(f) && !used.has(f.id));
    if (slot.tag) {
      const tagged = pool.filter((f) => f.goalTags.includes(slot.tag!));
      if (tagged.length) pool = tagged;
    }
    if (!pool.length) pool = all.filter(inCat); // fallback: allow repeats
    if (!pool.length) return null;
    const scored = pool
      .map((f) => ({ f, s: affinityScore(f, affinity), r: rng() }))
      .sort((a, b) => b.s - a.s || a.r - b.r);
    const chosen = scored[0].f;
    used.add(chosen.id);
    return { food: chosen, servings: 1 };
  };

  const meals: PlannedMeal[] = BLUEPRINTS.map((bp) => {
    const foods = bp.slots
      .map(pick)
      .filter((x): x is PlannedFood => x !== null);
    const totals = foods.reduce(
      (acc, pf) => ({
        protein: acc.protein + pf.food.protein * pf.servings,
        fiber: acc.fiber + pf.food.fiber * pf.servings,
        carbs: acc.carbs + pf.food.carbs * pf.servings,
        fat: acc.fat + pf.food.fat * pf.servings,
        calories: acc.calories + pf.food.calories * pf.servings,
      }),
      { protein: 0, fiber: 0, carbs: 0, fat: 0, calories: 0 },
    );
    // Highlight the meal's most pillar-supportive item in the rationale.
    const hero = [...foods].sort(
      (a, b) =>
        affinityScore(b.food, affinity) - affinityScore(a.food, affinity),
    )[0];
    const heroHasAffinity = hero && affinityScore(hero.food, affinity) > 0;
    const rationale = heroHasAffinity
      ? `${hero.food.name}: ${PILLAR_RATIONALE[weakestPillar]}`
      : "Ausgewogene Makros für eine stabile Energieversorgung.";
    return {
      mealType: bp.mealType,
      title: bp.title,
      foods,
      protein: Math.round(totals.protein),
      fiber: Math.round(totals.fiber),
      carbs: Math.round(totals.carbs),
      fat: Math.round(totals.fat),
      calories: Math.round(totals.calories),
      rationale,
    };
  });

  const sum = (sel: (m: PlannedMeal) => number) =>
    meals.reduce((s, m) => s + sel(m), 0);

  return {
    meals,
    weakestPillar,
    totalProtein: sum((m) => m.protein),
    totalFiber: sum((m) => m.fiber),
    totalCarbs: sum((m) => m.carbs),
    totalFat: sum((m) => m.fat),
    totalCalories: sum((m) => m.calories),
    proteinTarget: PROTEIN_TARGET,
    fiberTarget: FIBER_TARGET,
    calorieTarget: CALORIE_TARGET,
    note: `Ausgerichtet auf deinen schwächsten Pillar: ${PILLAR_LABEL[weakestPillar]}.`,
  };
}
