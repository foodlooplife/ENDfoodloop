// FoodLoop internal food library — deterministic, hand-authored demo data.
// Values are approximate per reference serving. Every entry is `source: "internal"`.

import { FoodItem, FoodMicros } from "../types";

const F = (
  id: string,
  name: string,
  category: FoodItem["category"],
  servingLabel: string,
  protein: number,
  carbs: number,
  fat: number,
  fiber: number,
  calories: number,
  goalTags: string[],
  micros?: FoodMicros,
): FoodItem => ({
  id,
  name,
  category,
  pillar: "fuel",
  servingLabel,
  protein,
  carbs,
  fat,
  fiber,
  calories,
  micros,
  goalTags,
  source: "internal",
});

export const FOOD_LIBRARY: FoodItem[] = [
  // ---------- Protein ----------
  F("fd-chicken-breast", "Hähnchenbrust", "Protein", "150 g", 47, 0, 5, 0, 248, ["protein", "mager", "muskelaufbau"], { ironMg: 1.5, potassiumMg: 380 }),
  F("fd-turkey", "Putenbrust", "Protein", "150 g", 44, 0, 3, 0, 210, ["protein", "mager"], { potassiumMg: 360 }),
  F("fd-salmon", "Wildlachs", "Protein", "150 g", 34, 0, 18, 0, 310, ["protein", "omega3", "recover"], { omega3G: 3.2, vitaminDIu: 600 }),
  F("fd-mackerel", "Makrele", "Protein", "120 g", 24, 0, 18, 0, 250, ["omega3", "recover"], { omega3G: 4.6, vitaminDIu: 380 }),
  F("fd-tuna", "Thunfisch (Dose, Wasser)", "Protein", "120 g", 30, 0, 1, 0, 132, ["protein", "mager"], { vitaminDIu: 80 }),
  F("fd-cod", "Kabeljau", "Protein", "150 g", 32, 0, 1, 0, 140, ["protein", "mager"], { potassiumMg: 460 }),
  F("fd-shrimp", "Garnelen", "Protein", "120 g", 24, 0, 1, 0, 110, ["protein", "mager"], {}),
  F("fd-beef-lean", "Rindersteak (mager)", "Protein", "150 g", 39, 0, 12, 0, 270, ["protein", "eisen"], { ironMg: 3.6, potassiumMg: 420 }),
  F("fd-pork-loin", "Schweinefilet", "Protein", "150 g", 40, 0, 9, 0, 250, ["protein", "mager"], {}),
  F("fd-eggs", "Eier", "Protein", "2 Stück", 13, 1, 11, 0, 156, ["protein", "frühstück"], { vitaminDIu: 80, ironMg: 1.2 }),
  F("fd-egg-whites", "Eiklar", "Protein", "200 g", 22, 1, 0, 0, 104, ["protein", "mager"], {}),
  F("fd-tofu", "Tofu", "Protein", "150 g", 17, 4, 9, 2, 165, ["protein", "pflanzlich"], { calciumMg: 350, ironMg: 2.7 }),
  F("fd-tempeh", "Tempeh", "Protein", "120 g", 23, 9, 11, 6, 230, ["protein", "pflanzlich", "fermentiert"], { ironMg: 3.0 }),
  F("fd-seitan", "Seitan", "Protein", "120 g", 30, 12, 2, 1, 180, ["protein", "pflanzlich"], { ironMg: 4.0 }),
  F("fd-edamame", "Edamame", "Protein", "150 g", 17, 14, 8, 8, 188, ["protein", "pflanzlich", "ballaststoffe"], { ironMg: 3.3, magnesiumMg: 95 }),

  // ---------- Milchprodukte ----------
  F("fd-skyr", "Skyr (natur)", "Milchprodukt", "200 g", 22, 8, 0, 0, 120, ["protein", "frühstück"], { calciumMg: 300 }),
  F("fd-greek-yogurt", "Griechischer Joghurt", "Milchprodukt", "200 g", 18, 8, 10, 0, 200, ["protein", "frühstück"], { calciumMg: 220 }),
  F("fd-quark", "Magerquark", "Milchprodukt", "200 g", 26, 8, 0, 0, 134, ["protein", "mager"], { calciumMg: 240 }),
  F("fd-cottage-cheese", "Hüttenkäse", "Milchprodukt", "150 g", 18, 5, 6, 0, 145, ["protein", "snack"], { calciumMg: 130 }),
  F("fd-milk", "Milch (1,5 %)", "Milchprodukt", "250 ml", 9, 12, 4, 0, 120, ["protein", "calcium"], { calciumMg: 300, vitaminDIu: 100 }),
  F("fd-cheese-gouda", "Gouda", "Milchprodukt", "30 g", 8, 0, 9, 0, 110, ["fett", "calcium"], { calciumMg: 240 }),
  F("fd-mozzarella", "Mozzarella light", "Milchprodukt", "60 g", 12, 1, 9, 0, 140, ["protein", "calcium"], { calciumMg: 200 }),

  // ---------- Hülsenfrüchte ----------
  F("fd-lentils", "Linsen (gekocht)", "Hülsenfrucht", "200 g", 18, 34, 1, 16, 230, ["pflanzlich", "ballaststoffe", "eisen"], { ironMg: 6.6, magnesiumMg: 71, potassiumMg: 730 }),
  F("fd-chickpeas", "Kichererbsen (gekocht)", "Hülsenfrucht", "200 g", 16, 44, 5, 15, 270, ["pflanzlich", "ballaststoffe"], { ironMg: 4.7, magnesiumMg: 96 }),
  F("fd-black-beans", "Schwarze Bohnen", "Hülsenfrucht", "200 g", 16, 41, 1, 17, 260, ["pflanzlich", "ballaststoffe"], { ironMg: 4.0, magnesiumMg: 120 }),
  F("fd-kidney-beans", "Kidneybohnen", "Hülsenfrucht", "200 g", 16, 40, 1, 16, 250, ["pflanzlich", "ballaststoffe"], { ironMg: 4.2, potassiumMg: 700 }),
  F("fd-peas", "Erbsen", "Hülsenfrucht", "150 g", 8, 21, 1, 8, 125, ["pflanzlich", "ballaststoffe"], { vitaminCMg: 60 }),

  // ---------- Kohlenhydrate ----------
  F("fd-quinoa", "Quinoa (gekocht)", "Kohlenhydrate", "200 g", 8, 39, 4, 5, 240, ["vollwert", "ballaststoffe"], { magnesiumMg: 118, ironMg: 2.8 }),
  F("fd-brown-rice", "Vollkornreis (gekocht)", "Kohlenhydrate", "200 g", 5, 46, 2, 4, 230, ["vollwert", "energie"], { magnesiumMg: 86 }),
  F("fd-white-rice", "Reis (gekocht)", "Kohlenhydrate", "200 g", 4, 56, 0, 1, 260, ["energie", "peri-workout"], {}),
  F("fd-oats", "Haferflocken", "Kohlenhydrate", "60 g", 8, 38, 4, 6, 230, ["ballaststoffe", "frühstück"], { magnesiumMg: 100, ironMg: 2.4 }),
  F("fd-sweet-potato", "Süßkartoffel", "Kohlenhydrate", "200 g", 3, 41, 0, 6, 180, ["vollwert", "vitamin-a"], { potassiumMg: 670, vitaminCMg: 24 }),
  F("fd-potato", "Kartoffeln", "Kohlenhydrate", "250 g", 5, 43, 0, 5, 200, ["vollwert", "energie"], { potassiumMg: 1050, vitaminCMg: 30 }),
  F("fd-wholegrain-bread", "Vollkornbrot", "Kohlenhydrate", "2 Scheiben", 8, 36, 3, 7, 210, ["ballaststoffe", "frühstück"], { magnesiumMg: 70 }),
  F("fd-wholegrain-pasta", "Vollkornpasta (gekocht)", "Kohlenhydrate", "200 g", 9, 49, 2, 7, 270, ["ballaststoffe", "energie"], { magnesiumMg: 75 }),
  F("fd-buckwheat", "Buchweizen (gekocht)", "Kohlenhydrate", "200 g", 7, 40, 2, 5, 220, ["glutenfrei", "vollwert"], { magnesiumMg: 110 }),
  F("fd-couscous", "Vollkorn-Couscous", "Kohlenhydrate", "200 g", 8, 45, 1, 6, 230, ["vollwert"], {}),
  F("fd-banana", "Banane", "Obst", "1 Stück", 1, 27, 0, 3, 110, ["energie", "kalium", "peri-workout"], { potassiumMg: 420, magnesiumMg: 32 }),

  // ---------- Gemüse ----------
  F("fd-broccoli", "Brokkoli", "Gemüse", "150 g", 4, 7, 0, 4, 50, ["mikronährstoffe", "ballaststoffe"], { vitaminCMg: 130, calciumMg: 70, potassiumMg: 470 }),
  F("fd-spinach", "Spinat", "Gemüse", "150 g", 4, 2, 0, 3, 35, ["eisen", "mikronährstoffe"], { ironMg: 4.0, magnesiumMg: 120, vitaminCMg: 42 }),
  F("fd-kale", "Grünkohl", "Gemüse", "100 g", 4, 9, 1, 4, 50, ["mikronährstoffe", "vitamin-k"], { vitaminCMg: 120, calciumMg: 150 }),
  F("fd-bell-pepper", "Paprika", "Gemüse", "150 g", 1, 9, 0, 3, 45, ["vitamin-c"], { vitaminCMg: 190 }),
  F("fd-carrots", "Karotten", "Gemüse", "150 g", 1, 12, 0, 4, 60, ["vitamin-a", "ballaststoffe"], { potassiumMg: 480, vitaminCMg: 9 }),
  F("fd-zucchini", "Zucchini", "Gemüse", "150 g", 2, 5, 0, 2, 30, ["leicht", "mikronährstoffe"], { potassiumMg: 390 }),
  F("fd-tomato", "Tomaten", "Gemüse", "150 g", 1, 6, 0, 2, 30, ["leicht", "lycopin"], { potassiumMg: 360, vitaminCMg: 20 }),
  F("fd-cucumber", "Gurke", "Gemüse", "150 g", 1, 3, 0, 1, 18, ["leicht", "hydration"], { potassiumMg: 220 }),
  F("fd-cauliflower", "Blumenkohl", "Gemüse", "150 g", 3, 7, 0, 3, 38, ["ballaststoffe", "vitamin-c"], { vitaminCMg: 72 }),
  F("fd-asparagus", "Spargel", "Gemüse", "150 g", 3, 5, 0, 3, 30, ["mikronährstoffe", "folat"], { potassiumMg: 300 }),
  F("fd-beets", "Rote Bete", "Gemüse", "150 g", 2, 14, 0, 4, 65, ["nitrate", "ausdauer"], { potassiumMg: 480, ironMg: 1.2 }),
  F("fd-mushrooms", "Champignons", "Gemüse", "150 g", 4, 5, 0, 2, 33, ["leicht", "vitamin-d"], { vitaminDIu: 30 }),
  F("fd-green-beans", "Grüne Bohnen", "Gemüse", "150 g", 3, 10, 0, 5, 47, ["ballaststoffe"], { vitaminCMg: 18 }),
  F("fd-avocado", "Avocado", "Fett", "1/2 Stück", 2, 9, 15, 7, 160, ["gesunde-fette", "ballaststoffe"], { potassiumMg: 490, magnesiumMg: 29 }),

  // ---------- Obst ----------
  F("fd-blueberries", "Heidelbeeren", "Obst", "100 g", 1, 14, 0, 2, 57, ["antioxidantien", "recover"], { vitaminCMg: 10 }),
  F("fd-strawberries", "Erdbeeren", "Obst", "150 g", 1, 11, 0, 3, 50, ["vitamin-c", "antioxidantien"], { vitaminCMg: 88 }),
  F("fd-apple", "Apfel", "Obst", "1 Stück", 0, 25, 0, 4, 95, ["ballaststoffe", "snack"], { vitaminCMg: 8 }),
  F("fd-orange", "Orange", "Obst", "1 Stück", 1, 18, 0, 4, 80, ["vitamin-c"], { vitaminCMg: 90 }),
  F("fd-kiwi", "Kiwi", "Obst", "2 Stück", 2, 22, 1, 4, 90, ["vitamin-c", "verdauung"], { vitaminCMg: 140 }),
  F("fd-raspberries", "Himbeeren", "Obst", "125 g", 2, 12, 1, 8, 65, ["ballaststoffe", "antioxidantien"], { vitaminCMg: 33 }),
  F("fd-pineapple", "Ananas", "Obst", "150 g", 1, 20, 0, 2, 80, ["enzyme", "vitamin-c"], { vitaminCMg: 72 }),
  F("fd-grapes", "Weintrauben", "Obst", "150 g", 1, 27, 0, 1, 105, ["energie", "snack"], { potassiumMg: 290 }),
  F("fd-mango", "Mango", "Obst", "150 g", 1, 25, 0, 3, 100, ["vitamin-a", "vitamin-c"], { vitaminCMg: 55 }),
  F("fd-pear", "Birne", "Obst", "1 Stück", 1, 27, 0, 6, 100, ["ballaststoffe", "snack"], {}),

  // ---------- Fette & Nüsse ----------
  F("fd-almonds", "Mandeln", "Fett", "30 g", 6, 6, 14, 4, 170, ["gesunde-fette", "magnesium"], { magnesiumMg: 80, calciumMg: 76 }),
  F("fd-walnuts", "Walnüsse", "Fett", "30 g", 4, 4, 18, 2, 185, ["omega3", "gehirn"], { omega3G: 2.5, magnesiumMg: 45 }),
  F("fd-cashews", "Cashews", "Fett", "30 g", 5, 9, 12, 1, 160, ["magnesium", "snack"], { magnesiumMg: 82, ironMg: 1.9 }),
  F("fd-peanut-butter", "Erdnussbutter", "Fett", "30 g", 7, 6, 16, 2, 190, ["gesunde-fette", "energie"], { magnesiumMg: 50 }),
  F("fd-chia", "Chiasamen", "Fett", "20 g", 3, 8, 6, 7, 100, ["omega3", "ballaststoffe"], { omega3G: 3.5, calciumMg: 125, magnesiumMg: 67 }),
  F("fd-flaxseed", "Leinsamen (geschrotet)", "Fett", "20 g", 4, 6, 8, 5, 110, ["omega3", "ballaststoffe"], { omega3G: 4.5, magnesiumMg: 78 }),
  F("fd-pumpkin-seeds", "Kürbiskerne", "Fett", "30 g", 9, 4, 14, 2, 170, ["magnesium", "eisen"], { magnesiumMg: 160, ironMg: 2.5 }),
  F("fd-olive-oil", "Olivenöl", "Fett", "1 EL", 0, 0, 14, 0, 120, ["gesunde-fette"], {}),
  F("fd-dark-chocolate", "Zartbitterschokolade (85 %)", "Snack", "20 g", 2, 7, 9, 2, 120, ["antioxidantien", "magnesium", "snack"], { magnesiumMg: 46, ironMg: 2.4 }),

  // ---------- Snacks & Sonstiges ----------
  F("fd-protein-shake", "Whey-Proteinshake", "Snack", "1 Scoop", 24, 3, 2, 0, 130, ["protein", "peri-workout"], { calciumMg: 120 }),
  F("fd-vegan-protein", "Veganes Proteinpulver", "Snack", "1 Scoop", 22, 4, 2, 2, 125, ["protein", "pflanzlich", "peri-workout"], { ironMg: 4.0 }),
  F("fd-protein-bar", "Proteinriegel", "Snack", "1 Riegel", 20, 20, 8, 6, 230, ["protein", "snack"], {}),
  F("fd-rice-cakes", "Reiswaffeln", "Snack", "3 Stück", 2, 22, 1, 1, 105, ["energie", "snack"], {}),
  F("fd-hummus", "Hummus", "Snack", "60 g", 5, 9, 9, 4, 140, ["pflanzlich", "ballaststoffe"], { ironMg: 1.5 }),
  F("fd-trail-mix", "Studentenfutter", "Snack", "40 g", 6, 14, 12, 3, 200, ["energie", "snack"], { magnesiumMg: 60 }),
  F("fd-granola", "Müsli (zuckerarm)", "Kohlenhydrate", "60 g", 7, 36, 8, 6, 250, ["frühstück", "ballaststoffe"], { magnesiumMg: 70 }),

  // ---------- Getränke ----------
  F("fd-water", "Wasser", "Getränk", "500 ml", 0, 0, 0, 0, 0, ["hydration"], {}),
  F("fd-electrolytes", "Elektrolyt-Getränk", "Getränk", "500 ml", 0, 5, 0, 0, 20, ["hydration", "peri-workout"], { potassiumMg: 200, magnesiumMg: 60 }),
  F("fd-green-tea", "Grüner Tee", "Getränk", "250 ml", 0, 0, 0, 0, 2, ["antioxidantien", "fokus"], {}),
  F("fd-black-coffee", "Schwarzer Kaffee", "Getränk", "250 ml", 0, 0, 0, 0, 5, ["fokus", "koffein"], {}),
  F("fd-kefir", "Kefir", "Getränk", "250 ml", 9, 12, 5, 0, 130, ["protein", "probiotika"], { calciumMg: 300 }),
  F("fd-bone-broth", "Knochenbrühe", "Getränk", "300 ml", 9, 1, 1, 0, 50, ["protein", "recover", "kollagen"], {}),
  F("fd-beetroot-juice", "Rote-Bete-Saft", "Getränk", "200 ml", 2, 16, 0, 0, 75, ["nitrate", "ausdauer"], { potassiumMg: 530 }),
  F("fd-soy-milk", "Sojadrink", "Getränk", "250 ml", 8, 6, 4, 1, 90, ["pflanzlich", "protein"], { calciumMg: 300 }),

  // ---------- Brot & Getreide (erweitert) ----------
  F("fd-rye-bread", "Roggenbrot", "Kohlenhydrate", "2 Scheiben", 8, 34, 2, 8, 200, ["ballaststoffe", "frühstück"], { magnesiumMg: 60 }),
  F("fd-spelt-bread", "Dinkelbrot", "Kohlenhydrate", "2 Scheiben", 10, 35, 3, 7, 215, ["ballaststoffe", "frühstück"], { magnesiumMg: 75 }),
  F("fd-tortilla", "Vollkorn-Tortilla", "Kohlenhydrate", "2 Stück", 8, 44, 6, 8, 280, ["ballaststoffe", "energie"], {}),
  F("fd-oat-bran", "Haferkleie", "Kohlenhydrate", "40 g", 6, 22, 3, 7, 140, ["ballaststoffe", "cholesterin"], { magnesiumMg: 80 }),
  F("fd-millet", "Hirse (gekocht)", "Kohlenhydrate", "200 g", 6, 42, 2, 4, 220, ["glutenfrei", "vollwert"], { magnesiumMg: 86, ironMg: 1.5 }),
  F("fd-amaranth", "Amaranth (gekocht)", "Kohlenhydrate", "200 g", 8, 38, 3, 4, 220, ["vollwert", "glutenfrei", "protein"], { magnesiumMg: 130, ironMg: 3.0 }),

  // ---------- Milchprodukte (erweitert) ----------
  F("fd-ricotta", "Ricotta", "Milchprodukt", "100 g", 7, 4, 10, 0, 130, ["protein", "calcium"], { calciumMg: 200 }),
  F("fd-feta", "Feta", "Milchprodukt", "60 g", 8, 1, 12, 0, 145, ["protein", "calcium"], { calciumMg: 320 }),

  // ---------- Protein (erweitert) ----------
  F("fd-smoked-salmon", "Räucherlachs", "Protein", "100 g", 21, 0, 5, 0, 140, ["omega3", "protein"], { omega3G: 1.4 }),
  F("fd-sardines", "Sardinen (Dose, Öl)", "Protein", "100 g", 21, 0, 10, 0, 200, ["omega3", "protein", "vitamin-d"], { omega3G: 2.0, vitaminDIu: 270, calciumMg: 350 }),

  // ---------- Gemüse (erweitert) ----------
  F("fd-eggplant", "Aubergine", "Gemüse", "200 g", 2, 10, 0, 5, 50, ["ballaststoffe", "leicht"], { potassiumMg: 440 }),
  F("fd-pumpkin", "Hokkaido-Kürbis", "Gemüse", "200 g", 2, 18, 0, 4, 80, ["vitamin-a", "ballaststoffe"], { potassiumMg: 600, vitaminCMg: 24 }),
  F("fd-leek", "Lauch", "Gemüse", "150 g", 2, 10, 0, 4, 50, ["ballaststoffe", "mikronährstoffe"], { vitaminCMg: 15 }),
  F("fd-corn", "Mais (Dose)", "Gemüse", "100 g", 3, 19, 1, 3, 100, ["energie", "ballaststoffe"], { magnesiumMg: 26 }),
  F("fd-cherry-tomatoes", "Kirschtomaten", "Gemüse", "150 g", 1, 7, 0, 2, 35, ["lycopin", "vitamin-c"], { vitaminCMg: 22 }),
  F("fd-canned-tomatoes", "Dosentomaten", "Gemüse", "200 g", 2, 8, 0, 3, 40, ["lycopin", "leicht"], { vitaminCMg: 22, potassiumMg: 380 }),

  // ---------- Fette & Samen (erweitert) ----------
  F("fd-sunflower-seeds", "Sonnenblumenkerne", "Fett", "30 g", 6, 5, 14, 3, 165, ["vitamin-e", "magnesium"], { magnesiumMg: 100, ironMg: 2.3 }),
  F("fd-hemp-seeds", "Hanfsamen", "Fett", "30 g", 10, 3, 15, 2, 180, ["omega3", "protein", "pflanzlich"], { omega3G: 2.4, magnesiumMg: 121 }),
  F("fd-sesame", "Sesam", "Fett", "20 g", 4, 4, 10, 2, 120, ["calcium", "eisen"], { calciumMg: 180, ironMg: 2.7 }),
  F("fd-tahini", "Tahini", "Fett", "30 g", 8, 8, 16, 3, 200, ["gesunde-fette", "calcium"], { calciumMg: 85, ironMg: 2.6 }),
  F("fd-coconut-milk", "Kokosmilch light", "Fett", "100 ml", 1, 4, 8, 0, 90, ["gesunde-fette", "sattigung"], {}),

  // ---------- Gewürze & Basics ----------
  F("fd-miso", "Misopaste", "Snack", "20 g", 3, 7, 1, 1, 45, ["fermentiert", "probiotika"], {}),
  F("fd-soy-sauce", "Tamari (glutenfrei)", "Snack", "1 EL", 1, 1, 0, 0, 10, ["umami", "geschmack"], {}),
  F("fd-lemon-juice", "Zitronensaft", "Getränk", "2 EL", 0, 2, 0, 0, 8, ["vitamin-c", "geschmack"], { vitaminCMg: 20 }),
  F("fd-cinnamon", "Zimt", "Snack", "5 g", 0, 4, 0, 2, 15, ["antioxidantien", "blutzucker"], {}),
  F("fd-honey", "Honig", "Snack", "1 TL", 0, 8, 0, 0, 30, ["energie", "antioxidantien"], {}),

  // ---------- Obst (erweitert) ----------
  F("fd-frozen-berries", "Tiefkühl-Beerenmix", "Obst", "150 g", 1, 16, 0, 6, 65, ["antioxidantien", "ballaststoffe"], { vitaminCMg: 40 }),
];
