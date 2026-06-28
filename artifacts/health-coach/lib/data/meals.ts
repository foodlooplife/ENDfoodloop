// FoodLoop internal meal-template library — deterministic, hand-authored.
//
// A MealTemplate is a recipe composed of FoodItem ids (from FOOD_LIBRARY). The
// meal planner (lib/fuelPlanner.ts) selects templates per slot, sums their
// macros from the food library, biases by goal / weakest pillar / dietary style,
// and derives a shopping list. Everything stays internal demo data — no external
// food APIs.

import { PillarKey } from "../types";

export type MealSlotKey = "Frühstück" | "Mittag" | "Snack" | "Abend";

/** Dietary compatibility tags. A template lists every diet it is suitable for. */
export type DietTag = "omnivor" | "vegetarisch" | "vegan" | "pescetarisch";

export interface MealTemplate {
  id: string;
  name: string;
  slot: MealSlotKey;
  itemIds: string[]; // references FOOD_LIBRARY ids
  dietTags: DietTag[]; // every diet this meal fits
  pillarTags: PillarKey[]; // pillars this meal especially supports
  prep: string; // meal-prep hint
  steps: string[]; // short recipe steps
}

export const MEAL_TEMPLATES: MealTemplate[] = [
  // ---------- Frühstück ----------
  {
    id: "mt-skyr-beeren",
    name: "Skyr-Bowl mit Beeren & Walnüssen",
    slot: "Frühstück",
    itemIds: ["fd-skyr", "fd-blueberries", "fd-walnuts", "fd-flaxseed"],
    dietTags: ["omnivor", "vegetarisch", "pescetarisch"],
    pillarTags: ["fuel", "recover"],
    prep: "Skyr & Toppings am Vorabend schichten — morgens nur aus dem Kühlschrank.",
    steps: [
      "250 g Skyr in eine Schale geben.",
      "Heidelbeeren, gehackte Walnüsse und Leinsamen darüber.",
      "Optional mit Zimt abschmecken.",
    ],
  },
  {
    id: "mt-oats-banane",
    name: "Protein-Overnight-Oats mit Banane",
    slot: "Frühstück",
    itemIds: ["fd-oats", "fd-soy-milk", "fd-vegan-protein", "fd-banana", "fd-chia"],
    dietTags: ["omnivor", "vegetarisch", "vegan", "pescetarisch"],
    pillarTags: ["fuel", "move"],
    prep: "Im Glas über Nacht quellen lassen — bis zu 3 Tage haltbar.",
    steps: [
      "Haferflocken, Sojadrink und Pflanzenprotein verrühren.",
      "Chiasamen unterrühren, über Nacht kühlen.",
      "Morgens mit Bananenscheiben servieren.",
    ],
  },
  {
    id: "mt-ruehrei-toast",
    name: "Rührei mit Vollkorn-Avocado-Toast",
    slot: "Frühstück",
    itemIds: ["fd-eggs", "fd-wholegrain-bread", "fd-avocado", "fd-spinach"],
    dietTags: ["omnivor", "vegetarisch", "pescetarisch"],
    pillarTags: ["fuel", "recover"],
    prep: "Frisch zubereitet am besten — Spinat vorgewaschen bereithalten.",
    steps: [
      "3 Eier mit Spinat in der Pfanne stocken lassen.",
      "Vollkornbrot toasten, mit Avocado bestreichen.",
      "Rührei auflegen, mit Pfeffer würzen.",
    ],
  },
  // ---------- Mittag ----------
  {
    id: "mt-haehnchen-quinoa",
    name: "Hähnchen-Quinoa-Bowl mit Brokkoli",
    slot: "Mittag",
    itemIds: ["fd-chicken-breast", "fd-quinoa", "fd-broccoli", "fd-olive-oil"],
    dietTags: ["omnivor", "pescetarisch"],
    pillarTags: ["fuel", "move"],
    prep: "Doppelte Menge kochen — hält gekühlt 3 Tage als Meal-Prep.",
    steps: [
      "Quinoa nach Packung garen.",
      "Hähnchen anbraten, Brokkoli dämpfen.",
      "Mit Olivenöl und Gewürzen zur Bowl anrichten.",
    ],
  },
  {
    id: "mt-lachs-suesskartoffel",
    name: "Lachs mit Süßkartoffel & Spinat",
    slot: "Mittag",
    itemIds: ["fd-salmon", "fd-sweet-potato", "fd-spinach", "fd-olive-oil"],
    dietTags: ["pescetarisch"],
    pillarTags: ["fuel", "recover", "mind"],
    prep: "Süßkartoffel-Würfel vorrösten; Lachs frisch in 12 Min im Ofen.",
    steps: [
      "Süßkartoffel würfeln, mit Olivenöl rösten.",
      "Lachs 12 Min bei 190 °C backen.",
      "Spinat kurz andünsten, alles anrichten.",
    ],
  },
  {
    id: "mt-linsen-dal",
    name: "Rote-Linsen-Dal mit Vollkornreis",
    slot: "Mittag",
    itemIds: ["fd-lentils", "fd-brown-rice", "fd-carrots", "fd-spinach"],
    dietTags: ["omnivor", "vegetarisch", "vegan", "pescetarisch"],
    pillarTags: ["fuel", "mind"],
    prep: "Großer Topf — friert portionsweise hervorragend ein.",
    steps: [
      "Linsen mit Karotten weich köcheln.",
      "Mit Currygewürz und Spinat verfeinern.",
      "Auf Vollkornreis servieren.",
    ],
  },
  {
    id: "mt-tofu-stirfry",
    name: "Tofu-Stir-Fry mit Edamame & Buchweizen",
    slot: "Mittag",
    itemIds: ["fd-tofu", "fd-edamame", "fd-bell-pepper", "fd-buckwheat"],
    dietTags: ["omnivor", "vegetarisch", "vegan", "pescetarisch"],
    pillarTags: ["fuel", "move"],
    prep: "Tofu vorpressen & marinieren; Gemüse vorschneiden.",
    steps: [
      "Buchweizen garen.",
      "Tofu knusprig braten, Edamame & Paprika dazu.",
      "Mit Sojasauce abschmecken, über Buchweizen.",
    ],
  },
  // ---------- Snack ----------
  {
    id: "mt-quark-nuesse",
    name: "Magerquark mit Mandeln & Apfel",
    slot: "Snack",
    itemIds: ["fd-quark", "fd-almonds", "fd-apple"],
    dietTags: ["omnivor", "vegetarisch", "pescetarisch"],
    pillarTags: ["fuel"],
    prep: "In Schraubglas vorportionieren — to-go bereit.",
    steps: [
      "Magerquark in ein Glas geben.",
      "Apfel würfeln, Mandeln grob hacken.",
      "Untermischen.",
    ],
  },
  {
    id: "mt-hummus-gemuese",
    name: "Hummus mit Gemüsesticks",
    slot: "Snack",
    itemIds: ["fd-hummus", "fd-carrots", "fd-cucumber", "fd-bell-pepper"],
    dietTags: ["omnivor", "vegetarisch", "vegan", "pescetarisch"],
    pillarTags: ["fuel", "mind"],
    prep: "Gemüsesticks vorschneiden, in Dose mit Hummus mitnehmen.",
    steps: [
      "Karotten, Gurke und Paprika in Sticks schneiden.",
      "Mit Hummus servieren.",
    ],
  },
  {
    id: "mt-shake-banane",
    name: "Protein-Shake mit Banane",
    slot: "Snack",
    itemIds: ["fd-protein-shake", "fd-banana", "fd-peanut-butter"],
    dietTags: ["omnivor", "vegetarisch", "pescetarisch"],
    pillarTags: ["fuel", "move"],
    prep: "Trockene Zutaten vorab im Shaker — nur Flüssigkeit zugeben.",
    steps: [
      "Proteinpulver mit Wasser oder Milch shaken.",
      "Banane und einen Löffel Erdnussbutter zugeben.",
      "Glatt mixen.",
    ],
  },
  {
    id: "mt-skyr-beeren-snack",
    name: "Skyr mit Himbeeren",
    slot: "Snack",
    itemIds: ["fd-skyr", "fd-raspberries", "fd-pumpkin-seeds"],
    dietTags: ["omnivor", "vegetarisch", "pescetarisch"],
    pillarTags: ["fuel", "recover"],
    prep: "Im Becher vorbereiten — kühl bis zu 2 Tage.",
    steps: [
      "Skyr mit Himbeeren toppen.",
      "Kürbiskerne darüber streuen.",
    ],
  },
  // ---------- Abend ----------
  {
    id: "mt-kabeljau-gemuese",
    name: "Kabeljau mit Ofengemüse",
    slot: "Abend",
    itemIds: ["fd-cod", "fd-zucchini", "fd-bell-pepper", "fd-olive-oil"],
    dietTags: ["pescetarisch"],
    pillarTags: ["fuel", "recover"],
    prep: "Gemüse vorschneiden; Fisch frisch in 15 Min gegart.",
    steps: [
      "Zucchini & Paprika mit Olivenöl rösten.",
      "Kabeljau auflegen, 15 Min bei 190 °C garen.",
      "Mit Kräutern abschmecken.",
    ],
  },
  {
    id: "mt-kichererbsen-curry",
    name: "Kichererbsen-Gemüse-Curry",
    slot: "Abend",
    itemIds: ["fd-chickpeas", "fd-cauliflower", "fd-spinach", "fd-brown-rice"],
    dietTags: ["omnivor", "vegetarisch", "vegan", "pescetarisch"],
    pillarTags: ["fuel", "mind"],
    prep: "Curry-Basis vorkochen; friert sehr gut ein.",
    steps: [
      "Blumenkohl und Kichererbsen in Currysauce köcheln.",
      "Spinat unterheben.",
      "Auf Vollkornreis servieren.",
    ],
  },
  {
    id: "mt-tempeh-bowl",
    name: "Tempeh-Bowl mit Süßkartoffel",
    slot: "Abend",
    itemIds: ["fd-tempeh", "fd-sweet-potato", "fd-kale", "fd-avocado"],
    dietTags: ["omnivor", "vegetarisch", "vegan", "pescetarisch"],
    pillarTags: ["fuel", "recover"],
    prep: "Süßkartoffel & Tempeh gemeinsam rösten — ein Blech.",
    steps: [
      "Süßkartoffel & Tempeh würfeln, im Ofen rösten.",
      "Grünkohl kurz massieren/dämpfen.",
      "Mit Avocado zur Bowl anrichten.",
    ],
  },
  {
    id: "mt-rind-gemuese",
    name: "Mageres Rind mit grünen Bohnen",
    slot: "Abend",
    itemIds: ["fd-beef-lean", "fd-green-beans", "fd-potato", "fd-olive-oil"],
    dietTags: ["omnivor"],
    pillarTags: ["fuel", "move"],
    prep: "Kartoffeln vorkochen; Rind kurz scharf anbraten.",
    steps: [
      "Kartoffeln garen.",
      "Rind scharf anbraten, grüne Bohnen dämpfen.",
      "Mit Olivenöl und Salz anrichten.",
    ],
  },
];
