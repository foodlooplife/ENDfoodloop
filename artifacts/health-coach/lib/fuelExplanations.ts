// FoodLoop — deterministic Fuel-Verlauf explanations.
//
// Pure, side-effect-free helpers that turn a logged Fuel action (food log,
// adopted plan meal, or hydration/caffeine/supplement/fermented/prebiotic
// intake) into a short, competent, German explanation: what was logged, which
// nutrients/amounts it carries, and the concrete effect on score/energy/health.
//
// Everything is derived from the already-stored macro/amount values — there is
// no LLM and no score recomputation. The Verlauf only *explains*.

import type { FoodLog, FuelIntake, MealPlanLog } from "./types";

// German number with a single decimal and comma separator.
const de1 = (v: number) => v.toFixed(1).replace(".", ",");

function clockFromTimestamp(ms: number): string {
  const d = new Date(ms);
  const hh = d.getHours().toString().padStart(2, "0");
  const mm = d.getMinutes().toString().padStart(2, "0");
  return `${hh}:${mm}`;
}

/** Macro nutshell shared by food logs and plan meals. */
function macroLine(m: {
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  calories: number;
}): string {
  return `${Math.round(m.calories)} kcal · ${Math.round(m.protein)} g Protein · ${Math.round(
    m.carbs,
  )} g KH · ${Math.round(m.fat)} g Fett · ${Math.round(m.fiber)} g Ballaststoffe`;
}

/**
 * Contextual, macro-driven effect sentences (max 2) for a meal. Picks the most
 * meaningful nutritional highlights so the explanation stays at 2–4 sentences.
 */
function macroEffects(m: {
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  calories: number;
}): string[] {
  const effects: { weight: number; text: string }[] = [];

  if (m.protein >= 25) {
    effects.push({
      weight: m.protein,
      text: "Der hohe Proteinanteil unterstützt die Muskelregeneration und sorgt für anhaltende Sättigung.",
    });
  } else if (m.protein >= 12) {
    effects.push({
      weight: m.protein * 0.6,
      text: "Das enthaltene Protein liefert Bausteine für die Regeneration und stabilisiert den Appetit.",
    });
  }

  if (m.fiber >= 6) {
    effects.push({
      weight: m.fiber * 3,
      text: "Die Ballaststoffe fördern eine vielfältige Darmflora und einen stabilen Blutzuckerverlauf.",
    });
  }

  if (m.carbs >= 40) {
    effects.push({
      weight: m.carbs * 0.5,
      text: "Die Kohlenhydrate füllen die Glykogenspeicher und liefern schnell verfügbare Energie.",
    });
  }

  if (m.fat >= 20) {
    effects.push({
      weight: m.fat,
      text: "Das enthaltene Fett liefert ruhige, lang anhaltende Energie und unterstützt die Aufnahme fettlöslicher Vitamine.",
    });
  }

  if (m.calories > 0 && m.calories < 200) {
    effects.push({
      weight: 18,
      text: "Mit moderaten Kalorien trägt diese Mahlzeit zu einem schlanken Kaloriendefizit bei.",
    });
  }

  effects.sort((a, b) => b.weight - a.weight);
  const picked = effects.slice(0, 2).map((e) => e.text);
  if (picked.length === 0) {
    picked.push("Eine ausgewogene Mahlzeit, die deinen Tagesbedarf gleichmäßig auffüllt.");
  }
  return picked;
}

function explainFoodLog(log: FoodLog): string {
  const servingNote =
    log.servings && log.servings !== 1 ? ` · ${de1(log.servings)} Portionen` : "";
  const intro = `${log.name} geloggt (${log.mealType}${servingNote}): ${macroLine(log)}.`;
  return [intro, ...macroEffects(log)].join(" ");
}

function explainMealPlanLog(log: MealPlanLog): string {
  const planWord = log.planSource === "weekly" ? "Wochenplan" : "Tagesplan";
  const intro = `${log.name} aus deinem ${planWord} übernommen (${log.mealType}): ${macroLine(
    log,
  )}.`;
  const fit = `Diese Mahlzeit wurde gezielt auf deinen adaptiven Tagesrahmen abgestimmt.`;
  return [intro, fit, ...macroEffects(log).slice(0, 1)].join(" ");
}

export interface IntakeExplanationContext {
  /** Cumulative hydration (liters) on this entry's day, up to and incl. this log. */
  dayTotalLiters?: number;
}

function explainHydration(intake: FuelIntake, ctx: IntakeExplanationContext): string {
  const total =
    typeof ctx.dayTotalLiters === "number" ? ctx.dayTotalLiters : intake.amount;
  const fillPct = Math.min(100, Math.round((total / 2.5) * 100));
  return [
    `${intake.label}: ${de1(intake.amount)} L getrunken.`,
    `Dein Tagesfüllstand liegt damit bei ${de1(total)} von 2,5 L (${fillPct} %).`,
    "Ausreichend Flüssigkeit unterstützt Konzentration, Zellfunktion und die Thermoregulation.",
  ].join(" ");
}

function explainCaffeine(intake: FuelIntake): string {
  const mg = Math.round(intake.amount);
  // Rough half-life model (~5 h): time until the dose decays below ~25 mg.
  const halfLifeH = 5;
  const threshold = 25;
  const hoursToClear =
    mg > threshold ? Math.max(0, (Math.log(mg / threshold) / Math.log(2)) * halfLifeH) : 0;
  const clearedAt = clockFromTimestamp(intake.at + hoursToClear * 3600 * 1000);
  return [
    `${intake.label}: ${mg} mg Koffein aufgenommen.`,
    `Bei einer Halbwertszeit von ~${halfLifeH} h ist es etwa gegen ${clearedAt} Uhr weitgehend abgebaut.`,
    "Es öffnet jetzt ein Fokus-Fenster von rund 1–4 Stunden — plane die letzte Tasse so, dass dein Tiefschlaf ungestört bleibt.",
  ].join(" ");
}

function explainSupplement(intake: FuelIntake): string {
  return [
    `${intake.label} eingenommen.`,
    "Das schließt gezielt eine Nährstofflücke und erhöht deine Supplement-Adhärenz — ein direkter Beitrag zum Fuel-Score.",
  ].join(" ");
}

function explainFermented(intake: FuelIntake): string {
  return [
    `${intake.label} geloggt (fermentiert).`,
    "Fermentierte Lebensmittel liefern lebende Kulturen, die deine Darmflora und die Gut-Brain-Achse stärken (≈ 2 g Ballaststoffe).",
  ].join(" ");
}

function explainPrebiotic(intake: FuelIntake): string {
  return [
    `${intake.label} geloggt (präbiotisch).`,
    "Präbiotika nähren die guten Darmbakterien und fördern eine stabile Verdauung (≈ 5 g Ballaststoffe).",
  ].join(" ");
}

function explainFuelIntake(
  intake: FuelIntake,
  ctx: IntakeExplanationContext,
): string {
  switch (intake.kind) {
    case "hydration":
      return explainHydration(intake, ctx);
    case "caffeine":
      return explainCaffeine(intake);
    case "supplement":
      return explainSupplement(intake);
    case "fermented":
      return explainFermented(intake);
    case "prebiotic":
      return explainPrebiotic(intake);
    default:
      return `${intake.label} geloggt.`;
  }
}

/** Discriminated input for the unified explanation entry point. */
export type FuelExplanationInput =
  | { type: "food"; log: FoodLog }
  | { type: "mealPlan"; log: MealPlanLog }
  | {
      type: "intake";
      intake: FuelIntake;
      context?: IntakeExplanationContext;
    };

/**
 * Build the German Verlauf explanation for any Fuel entry. Deterministic: the
 * same input always yields the same 2–4 sentence text.
 */
export function buildFuelExplanation(input: FuelExplanationInput): string {
  switch (input.type) {
    case "food":
      return explainFoodLog(input.log);
    case "mealPlan":
      return explainMealPlanLog(input.log);
    case "intake":
      return explainFuelIntake(input.intake, input.context ?? {});
  }
}

/** Feather icon + short label for a FuelIntake kind (Verlauf badge). */
export function fuelIntakeBadge(kind: FuelIntake["kind"]): {
  label: string;
  icon: "droplet" | "coffee" | "check-circle" | "activity";
} {
  switch (kind) {
    case "hydration":
      return { label: "Hydration", icon: "droplet" };
    case "caffeine":
      return { label: "Koffein", icon: "coffee" };
    case "supplement":
      return { label: "Supplement", icon: "check-circle" };
    case "fermented":
      return { label: "Fermentiert", icon: "activity" };
    case "prebiotic":
      return { label: "Präbiotikum", icon: "activity" };
    default:
      return { label: "Intake", icon: "activity" };
  }
}
