import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildQuickQuestions,
  IMPROVE_NOW_QUESTION,
  QUICK_QUESTION_CAP,
} from "@/lib/askYourTwinQuestions";
import type { PillarKey } from "@/lib/types";

const ALL_PILLARS: PillarKey[] = ["recover", "move", "fuel", "mind"];

test("every limiting pillar includes the 'jetzt verbessern' chip", () => {
  for (const pillar of ALL_PILLARS) {
    const questions = buildQuickQuestions(pillar);
    assert.ok(
      questions.includes(IMPROVE_NOW_QUESTION),
      `pillar "${pillar}" is missing the improve-now chip: ${JSON.stringify(questions)}`,
    );
  }
});

test("chip list is capped at 7 and has no duplicates for every pillar", () => {
  for (const pillar of ALL_PILLARS) {
    const questions = buildQuickQuestions(pillar);
    assert.ok(
      questions.length <= QUICK_QUESTION_CAP,
      `pillar "${pillar}" exceeds cap: ${questions.length} > ${QUICK_QUESTION_CAP}`,
    );
    assert.equal(
      new Set(questions).size,
      questions.length,
      `pillar "${pillar}" has duplicate chips: ${JSON.stringify(questions)}`,
    );
  }
});

test("chip list is non-empty and pillar-specific questions survive the cap", () => {
  for (const pillar of ALL_PILLARS) {
    const questions = buildQuickQuestions(pillar);
    assert.ok(questions.length > 0, `pillar "${pillar}" produced no chips`);
    // At least one non-shared pillar question must remain visible so the
    // card stays contextual to the limiting pillar.
    const others = ALL_PILLARS.filter((p) => p !== pillar);
    const otherLists = new Set(others.flatMap((p) => buildQuickQuestions(p)));
    const unique = questions.filter(
      (q) => q !== IMPROVE_NOW_QUESTION && !otherLists.has(q),
    );
    assert.ok(
      unique.length > 0,
      `pillar "${pillar}" shows no pillar-specific chip: ${JSON.stringify(questions)}`,
    );
  }
});
