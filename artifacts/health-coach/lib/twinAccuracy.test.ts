// Deterministic regression tests for computeFeedbackScore and computeTwinAccuracy.
//
// Guards the feedback quality scoring that feeds into the Twin Accuracy shown
// to users. A regression here would silently distort the Loopy-Feedback factor
// and the overall TwinAccuracy score.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type { DataSource } from "./types";
import type { LoopyFeedback } from "./twinMemory";
import { computeFeedbackScore, computeTwinAccuracy } from "./twinAccuracy";
import { generateHistory } from "./demoData";

// ---------- helpers ----------

function makeFeedback(kind: LoopyFeedback["kind"], n: number): LoopyFeedback[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `fb-${kind}-${i}`,
    messageId: `msg-${i}`,
    kind,
    question: "Wie soll ich mich erholen?",
    at: Date.now() - i * 60_000,
    date: "2026-06-30",
  }));
}

function makeSource(connected: boolean): DataSource {
  return { id: "s1", name: "Oura", sf: "heart", connected, reliability: 0.9 };
}

const HISTORY = generateHistory();
const NO_SOURCES: DataSource[] = [];
const ONE_SOURCE: DataSource[] = [makeSource(true)];

// ---------- computeFeedbackScore ----------

test("empty list returns zero score and zero counts", () => {
  const r = computeFeedbackScore([]);
  assert.equal(r.score, 0);
  assert.equal(r.positiveCount, 0);
  assert.equal(r.negativeCount, 0);
  assert.equal(r.totalCount, 0);
});

test("all-positive feedback raises score above neutral baseline", () => {
  // 5 positive entries: coverageScore=50, sentimentMultiplier=1.2 → score=60
  const r = computeFeedbackScore(makeFeedback("helpful", 5));
  assert.equal(r.score, 60);
  assert.equal(r.positiveCount, 5);
  assert.equal(r.negativeCount, 0);
  assert.equal(r.totalCount, 5);
});

test("all-negative feedback depresses score below neutral baseline", () => {
  // 5 negative entries: coverageScore=50, sentimentMultiplier=0.4 → score=20
  const r = computeFeedbackScore(makeFeedback("not_helpful", 5));
  assert.equal(r.score, 20);
  assert.equal(r.positiveCount, 0);
  assert.equal(r.negativeCount, 5);
  assert.equal(r.totalCount, 5);
});

test("too_hard counts as negative, i_did_it and too_easy count as positive", () => {
  const list: LoopyFeedback[] = [
    ...makeFeedback("i_did_it", 2),
    ...makeFeedback("too_easy", 1),
    ...makeFeedback("too_hard", 2),
  ];
  const r = computeFeedbackScore(list);
  assert.equal(r.positiveCount, 3); // i_did_it×2 + too_easy×1
  assert.equal(r.negativeCount, 2); // too_hard×2
  assert.equal(r.totalCount, 5);
});

test("mixed feedback yields score between all-positive and all-negative", () => {
  // 4 positive + 2 negative, total=6
  // coverageScore=60, sentimentRatio=4/6≈0.667
  // sentimentMultiplier=0.4+0.667*0.8≈0.933 → score=round(55.99)=56
  const list: LoopyFeedback[] = [
    ...makeFeedback("helpful", 4),
    ...makeFeedback("too_hard", 2),
  ];
  const r = computeFeedbackScore(list);
  assert.equal(r.score, 56);
  assert.equal(r.positiveCount, 4);
  assert.equal(r.negativeCount, 2);
  assert.equal(r.totalCount, 6);
});

test("neutral-only feedback (explain_more) uses 0.5 sentiment default", () => {
  // 3 neutral: coverageScore=30, sentimentRatio=0.5 (no rated), multiplier=0.8 → score=24
  const r = computeFeedbackScore(makeFeedback("explain_more", 3));
  assert.equal(r.score, 24);
  assert.equal(r.positiveCount, 0);
  assert.equal(r.negativeCount, 0);
  assert.equal(r.totalCount, 3);
});

test("coverage is capped at 10 interactions — more entries do not raise coverage beyond 100", () => {
  // 15 positive: coverageScore=clamp(150,0,100)=100, sentimentMultiplier=1.2 → clamped to 100
  const r = computeFeedbackScore(makeFeedback("helpful", 15));
  assert.equal(r.score, 100);
  assert.equal(r.totalCount, 15);
});

test("10 all-positive entries yield max score 100 (coverage full + positive sentiment)", () => {
  // coverageScore=100, sentimentMultiplier=1.2 → clamp(120)=100
  const r = computeFeedbackScore(makeFeedback("helpful", 10));
  assert.equal(r.score, 100);
});

test("10 all-negative entries yield score 40 (full coverage, worst sentiment)", () => {
  // coverageScore=100, sentimentMultiplier=0.4 → score=40
  const r = computeFeedbackScore(makeFeedback("not_helpful", 10));
  assert.equal(r.score, 40);
});

test("score is always an integer in 0–100", () => {
  const cases: LoopyFeedback[][] = [
    [],
    makeFeedback("helpful", 1),
    makeFeedback("not_helpful", 7),
    makeFeedback("explain_more", 3),
    [...makeFeedback("helpful", 6), ...makeFeedback("too_hard", 4)],
    makeFeedback("helpful", 25),
  ];
  for (const list of cases) {
    const { score } = computeFeedbackScore(list);
    assert.ok(score >= 0 && score <= 100, `score out of range: ${score}`);
    assert.equal(score, Math.round(score), `score is not integer: ${score}`);
  }
});

test("sentiment is computed only from the first 20 entries when list is longer", () => {
  // 25 entries: first 20 are negative, last 5 are positive
  // The function slices(0, 20) so only the negative ones are counted for sentiment
  const list: LoopyFeedback[] = [
    ...makeFeedback("not_helpful", 20),
    ...makeFeedback("helpful", 5),
  ].map((f, i) => ({ ...f, id: `fb-combined-${i}` }));

  const r = computeFeedbackScore(list);
  // coverageScore=100, 20 negatives in recent, sentimentRatio=0 → multiplier=0.4 → score=40
  assert.equal(r.score, 40);
  // negativeCount counts from the recent slice (first 20)
  assert.equal(r.negativeCount, 20);
  assert.equal(r.positiveCount, 0);
});

// ---------- computeTwinAccuracy — feedback factor ----------

test("feedback factor value in accuracy output is zero with no feedback", () => {
  const result = computeTwinAccuracy(HISTORY, NO_SOURCES, []);
  const feedbackFactor = result.factors.find((f) => f.label === "Loopy-Feedback");
  assert.ok(feedbackFactor, "Loopy-Feedback factor must exist");
  assert.equal(feedbackFactor.value, 0);
});

test("all-positive feedback raises the feedback factor value vs no feedback", () => {
  const noFeedback = computeTwinAccuracy(HISTORY, NO_SOURCES, []);
  const withPositive = computeTwinAccuracy(HISTORY, NO_SOURCES, makeFeedback("helpful", 10));

  const baseVal = noFeedback.factors.find((f) => f.label === "Loopy-Feedback")!.value;
  const posVal = withPositive.factors.find((f) => f.label === "Loopy-Feedback")!.value;
  assert.ok(posVal > baseVal, `positive feedback (${posVal}) should exceed no-feedback (${baseVal})`);
  assert.equal(posVal, 100);
});

test("all-negative feedback raises the factor value (coverage) but less than all-positive", () => {
  const withNeg = computeTwinAccuracy(HISTORY, NO_SOURCES, makeFeedback("not_helpful", 10));
  const withPos = computeTwinAccuracy(HISTORY, NO_SOURCES, makeFeedback("helpful", 10));

  const negVal = withNeg.factors.find((f) => f.label === "Loopy-Feedback")!.value;
  const posVal = withPos.factors.find((f) => f.label === "Loopy-Feedback")!.value;
  assert.ok(negVal < posVal, `negative feedback factor (${negVal}) should be below positive (${posVal})`);
  assert.equal(negVal, 40); // 100% coverage × 0.4 sentiment multiplier
});

test("feedback factor change is reflected in the total accuracy score", () => {
  const noFeedback = computeTwinAccuracy(HISTORY, NO_SOURCES, []);
  const withPositive = computeTwinAccuracy(HISTORY, NO_SOURCES, makeFeedback("helpful", 10));
  // positive feedback contributes 10 pts (100 × 0.10); without feedback it contributes 0
  assert.ok(
    withPositive.score > noFeedback.score,
    `accuracy with positive feedback (${withPositive.score}) should exceed no-feedback (${noFeedback.score})`,
  );
  assert.ok(
    withPositive.score - noFeedback.score <= 10,
    "feedback factor weight is 10 pts max",
  );
});

test("computeTwinAccuracy total score stays within 0–100", () => {
  const cases = [
    computeTwinAccuracy([], NO_SOURCES, []),
    computeTwinAccuracy(HISTORY, NO_SOURCES, makeFeedback("helpful", 10)),
    computeTwinAccuracy(HISTORY, ONE_SOURCE, makeFeedback("not_helpful", 10)),
    computeTwinAccuracy(HISTORY, [makeSource(true), makeSource(true), makeSource(true)], makeFeedback("helpful", 25)),
  ];
  for (const r of cases) {
    assert.ok(r.score >= 0 && r.score <= 100, `accuracy out of range: ${r.score}`);
  }
});

test("computeTwinAccuracy is deterministic — same inputs yield identical output", () => {
  const fb = [...makeFeedback("helpful", 4), ...makeFeedback("too_hard", 2)];
  const a = computeTwinAccuracy(HISTORY, ONE_SOURCE, fb);
  const b = computeTwinAccuracy(HISTORY, ONE_SOURCE, fb);
  assert.deepEqual(a, b);
});

test("Loopy-Feedback factor label and weight are stable (0.10)", () => {
  const result = computeTwinAccuracy(HISTORY, NO_SOURCES, makeFeedback("helpful", 5));
  const factor = result.factors.find((f) => f.label === "Loopy-Feedback");
  assert.ok(factor, "Loopy-Feedback factor must exist");
  assert.equal(factor.weight, 0.10);
});
