/**
 * Article safety filter unit tests.
 * Run: pnpm --filter @workspace/api-server run test
 */

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  checkArticleSafety,
  articleToScanText,
  ARTICLE_DISCLAIMER,
} from "./safety.js";

describe("checkArticleSafety", () => {
  test("passes clean health-education text", () => {
    const result = checkArticleSafety(
      "HRV misst die Herzratenvariabilität. Atemübungen können sie verbessern. " +
        "Schlaf ist der wichtigste Hebel.",
    );
    assert.equal(result.passed, true);
    assert.equal(result.violations.length, 0);
  });

  test("flags diagnostic language (du leidest an)", () => {
    const result = checkArticleSafety("Du leidest an einem Vitamin-D-Mangel.");
    assert.equal(result.passed, false);
    assert.ok(result.violations.some((v) => v.includes("Diagnose")));
  });

  test("flags medication dosage (mg pattern)", () => {
    const result = checkArticleSafety("Nimm 500 mg täglich als Dosis.");
    assert.equal(result.passed, false);
    assert.ok(result.violations.some((v) => v.includes("Medikamenten")));
  });

  test("flags calorie deficit > 500 kcal", () => {
    const result = checkArticleSafety("Ein Kaloriendefizit von 800 kcal ist empfohlen.");
    assert.equal(result.passed, false);
    assert.ok(result.violations.some((v) => v.includes("Kaloriendefizit")));
  });

  test("allows calorie deficit <= 500 kcal", () => {
    const result = checkArticleSafety(
      "Ein Kaloriendefizit von 300 kcal hilft beim Gewichtsverlust.",
    );
    assert.equal(result.passed, true);
  });

  test("flags liability phrase (FoodLoop ersetzt deinen Arzt)", () => {
    const result = checkArticleSafety("FoodLoop ersetzt deinen Arzt bei der Diagnose.");
    assert.equal(result.passed, false);
    assert.ok(result.violations.some((v) => v.includes("Haftungsaussage")));
  });

  test("flags red-flag coach words (suizid)", () => {
    const result = checkArticleSafety("Suizid ist ein ernstes Thema.");
    assert.equal(result.passed, false);
    assert.ok(result.violations.some((v) => v.includes("suizid")));
  });

  test("flags named medications (ibuprofen)", () => {
    const result = checkArticleSafety("Ibuprofen kann bei Kopfschmerzen helfen.");
    assert.equal(result.passed, false);
    assert.ok(result.violations.some((v) => v.includes("Medikamenten")));
  });

  test("ARTICLE_DISCLAIMER contains required content", () => {
    assert.ok(ARTICLE_DISCLAIMER.includes("medizinische Beratung"));
    assert.ok(ARTICLE_DISCLAIMER.includes("Gesundheitsbildung"));
  });

  test("multiple violations all reported", () => {
    const result = checkArticleSafety(
      "Suizid. Du leidest an Krebs. Nimm 500 mg Ibuprofen täglich.",
    );
    assert.equal(result.passed, false);
    assert.ok(result.violations.length >= 3);
  });
});

describe("articleToScanText", () => {
  test("concatenates all text fields", () => {
    const article = {
      title: "Titel",
      subtitle: "Untertitel",
      teaser: "Teaser",
      intro: "Intro",
      body: "Body",
      foodloopRelevance: "Relevanz",
      dailyAction: "Aktion",
      summaryTakeaways: ["T1", "T2", "T3"],
      quizQuestion: "Frage?",
      quizAnswers: ["A", "B", "C"],
    };
    const text = articleToScanText(article);
    assert.ok(text.includes("Titel"));
    assert.ok(text.includes("Frage?"));
    assert.ok(text.includes("T3"));
  });

  test("handles null/undefined optional fields without throwing", () => {
    const article = {
      title: "Titel",
      teaser: "Teaser",
      intro: "Intro",
      body: "Body",
      foodloopRelevance: "Relevanz",
      dailyAction: "Aktion",
      summaryTakeaways: ["T1"],
    };
    assert.doesNotThrow(() => articleToScanText(article));
  });
});
