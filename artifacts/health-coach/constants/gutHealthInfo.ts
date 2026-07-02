/**
 * Static German info texts + curated default quick sources for the
 * gut-health feedback loop (Fuel pillar).
 *
 * All texts are deterministic, medical-claim-free and ≤ 3 short sentences.
 * The score fold-in is NOT defined here — fermented (+2 g) / prebiotic (+5 g)
 * fiber equivalents stay in the existing feedback loop.
 */

import type { GutHealthQuickSource, GutSourceCategory } from "@/lib/types";

/** Why gut health matters — shown in the insight-card info modal. */
export const GUT_HEALTH_WHY =
  "Dein Darm beherbergt Billionen von Bakterien, die Ballaststoffe zu kurzkettigen Fettsäuren verarbeiten. Diese stehen mit Verdauung, Immunsystem und über die Gut-Brain-Achse auch mit Stimmung und Fokus in Verbindung. Vielfalt aus Ballaststoffen, fermentierten Lebensmitteln und Präbiotika ist dabei wichtiger als einzelne Superfoods.";

export const GUT_CATEGORY_LABEL: Record<GutSourceCategory, string> = {
  fermented: "Fermentiert",
  prebiotic: "Präbiotisch",
  fiber: "Ballaststoffreich",
};

/**
 * Map a quick-source category onto the existing FuelIntake kind.
 * fermented → "fermented" (+2 g fiber fold-in),
 * prebiotic & fiber → "prebiotic" (+5 g fiber fold-in).
 * Fiber-rich whole foods use the prebiotic path deliberately — no new intake
 * kind, no score-formula change.
 */
export function gutCategoryToIntakeKind(
  category: GutSourceCategory,
): "fermented" | "prebiotic" {
  return category === "fermented" ? "fermented" : "prebiotic";
}

/** Build the log label in the established "Name (Menge Einheit)" format. */
export function gutSourceLabel(s: Pick<GutHealthQuickSource, "name" | "amount" | "unit">): string {
  return `${s.name} (${s.amount} ${s.unit})`;
}

/**
 * Curated defaults — ids are stable ("gut-…") so the hydrate merge in
 * FoodLoopContext can refresh info texts without duplicating entries.
 */
export const DEFAULT_GUT_HEALTH_SOURCES: GutHealthQuickSource[] = [
  // ── Fermentiert ──
  {
    id: "gut-kefir",
    name: "Kefir",
    unit: "Glas",
    amount: 1,
    category: "fermented",
    isCustom: false,
    infoText:
      "Kefir ist fermentierte Milch mit lebenden Milchsäurebakterien und Hefen. Er gehört zu den am besten untersuchten fermentierten Lebensmitteln. Auch milde Varianten liefern die typischen Kulturen.",
    optimalDose: "1 Glas (250 ml) täglich",
  },
  {
    id: "gut-joghurt",
    name: "Naturjoghurt",
    unit: "Portion",
    amount: 1,
    category: "fermented",
    isCustom: false,
    infoText:
      "Naturjoghurt enthält lebende Joghurtkulturen wie Lactobacillus und Streptococcus. Ungesüßte Varianten sind die verlässlichste Wahl. Wärmebehandelter Joghurt enthält dagegen kaum aktive Kulturen.",
    optimalDose: "1 Portion (150–200 g) täglich",
  },
  {
    id: "gut-sauerkraut",
    name: "Sauerkraut",
    unit: "EL",
    amount: 2,
    category: "fermented",
    isCustom: false,
    infoText:
      "Rohes, nicht pasteurisiertes Sauerkraut liefert Milchsäurebakterien und zusätzlich Ballaststoffe. Erhitztes Sauerkraut aus der Dose enthält keine lebenden Kulturen mehr. Auf den Hinweis nicht pasteurisiert auf dem Etikett achten.",
    optimalDose: "2 EL (ca. 30 g) roh, mehrmals pro Woche",
  },
  {
    id: "gut-tempeh",
    name: "Tempeh",
    unit: "Portion",
    amount: 1,
    category: "fermented",
    isCustom: false,
    infoText:
      "Tempeh entsteht durch Fermentation von Sojabohnen mit einem Edelschimmelpilz. Er kombiniert pflanzliches Protein mit fermentierten Bestandteilen. Kurz angebraten bleibt der Nährwert weitgehend erhalten.",
    optimalDose: "1 Portion (100 g), 2–3× pro Woche",
  },
  {
    id: "gut-kombucha",
    name: "Kombucha",
    unit: "Flasche",
    amount: 1,
    category: "fermented",
    isCustom: false,
    infoText:
      "Kombucha ist fermentierter Tee mit Bakterien- und Hefekulturen. Der Gehalt an lebenden Kulturen schwankt je nach Produkt stark. Auf zuckerarme, ungefilterte Varianten achten.",
    optimalDose: "1 Flasche (330 ml) täglich",
  },
  // ── Präbiotisch ──
  {
    id: "gut-flohsamen",
    name: "Flohsamenschalen",
    unit: "g",
    amount: 5,
    category: "prebiotic",
    isCustom: false,
    infoText:
      "Flohsamenschalen bestehen fast vollständig aus löslichen Ballaststoffen. Sie quellen im Darm auf und dienen den Bakterien als Nahrung. Immer mit reichlich Wasser einnehmen und langsam steigern.",
    optimalDose: "5 g (1 TL) täglich mit viel Wasser",
  },
  {
    id: "gut-inulin",
    name: "Inulin-Pulver",
    unit: "g",
    amount: 5,
    category: "prebiotic",
    isCustom: false,
    infoText:
      "Inulin ist ein präbiotischer Ballaststoff aus der Zichorienwurzel. Es füttert gezielt Bifidobakterien im Dickdarm. Zu schnelle Steigerung kann Blähungen verursachen — einschleichen lohnt sich.",
    optimalDose: "5 g täglich, langsam einschleichen",
  },
  {
    id: "gut-chicoree",
    name: "Chicorée / Artischocke",
    unit: "Portion",
    amount: 1,
    category: "prebiotic",
    isCustom: false,
    infoText:
      "Chicorée und Artischocke gehören zu den inulinreichsten Gemüsesorten. Sie liefern Präbiotika direkt aus der Vollkost. Auch Lauch, Zwiebeln und Knoblauch wirken ähnlich.",
    optimalDose: "1 Portion täglich als Gemüsebeilage",
  },
  // ── Ballaststoffreich ──
  {
    id: "gut-haferflocken",
    name: "Haferflocken",
    unit: "g",
    amount: 60,
    category: "fiber",
    isCustom: false,
    infoText:
      "Haferflocken liefern Beta-Glucan, einen löslichen Ballaststoff. Er wird von Darmbakterien fermentiert und trägt zur täglichen Ballaststoffmenge bei. 60 g decken rund ein Fünftel des Tagesziels.",
    optimalDose: "60 g täglich, z. B. als Porridge",
  },
  {
    id: "gut-linsen",
    name: "Linsen",
    unit: "Portion",
    amount: 1,
    category: "fiber",
    isCustom: false,
    infoText:
      "Hülsenfrüchte wie Linsen gehören zu den ballaststoffreichsten Lebensmitteln überhaupt. Eine Portion liefert etwa 8 g Ballaststoffe plus pflanzliches Protein. Vorgekochte Varianten sind genauso wertvoll.",
    optimalDose: "1 Portion (150 g gekocht), 3–4× pro Woche",
  },
  {
    id: "gut-beeren",
    name: "Beeren",
    unit: "Handvoll",
    amount: 1,
    category: "fiber",
    isCustom: false,
    infoText:
      "Beeren kombinieren Ballaststoffe mit Polyphenolen, die ebenfalls von Darmbakterien verstoffwechselt werden. Himbeeren liegen mit ca. 7 g Ballaststoffen pro 100 g vorn. Tiefkühlware ist gleichwertig.",
    optimalDose: "1 Handvoll (ca. 125 g) täglich",
  },
];
