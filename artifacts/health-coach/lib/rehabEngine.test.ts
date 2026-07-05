// Deterministic regression tests for the Rehab engine.
//
// These guard the invariants the feature depends on:
//   1. Determinism — same input → byte-identical result.
//   2. Phase gating — criteria (reported readiness) can hold the user back
//      below the time window; it never advances past it.
//   3. Daily recommendation deterministically reduces intensity on elevated
//      pain / swelling / low recovery.
//   4. Overload detection needs a prior baseline and fires on a real jump.
//   5. No NaN / Infinity anywhere.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type { RehabCase, RehabEntry, Recommendation, PillarKey } from "./types";
import {
  weeksSince,
  currentPhase,
  rehabDailyRecommendation,
  rehabOverload,
  loadClearance,
  rehabReport,
  applyRehabToRecommendations,
  rehabPhases,
  shouldShowRehabCard,
} from "./rehabEngine";

// ---------- fixtures ----------

function mkRec(over: {
  id: string;
  type: "move" | "fuel" | "recover" | "mind" | "rehab";
  pillar: PillarKey;
}): Recommendation {
  return {
    id: over.id,
    type: over.type,
    kind: "daily_action",
    title: "",
    reason: "",
    action: "",
    pillar: over.pillar,
    confidence: 1,
    priority: 1,
    whyNow: "",
    whatExactly: "",
    effort: "gering",
    expectedEffect: "",
    feedbackOptions: [],
    dataConfidence: 1,
    utility: {
      impact: 0.5,
      urgency: 0.5,
      feasibility: 0.5,
      safety: 1,
      confidence: 1,
      preferenceFit: 0.5,
      friction: 0,
      score: 1,
    },
  };
}

function mkCase(over: Partial<RehabCase> = {}): RehabCase {
  return {
    id: "case1",
    type: "acl",
    label: "Kreuzband (ACL)",
    bodyArea: "Knie",
    injuryDate: "2026-01-01",
    createdAt: 0,
    active: true,
    ...over,
  };
}

function mkEntry(over: Partial<RehabEntry> = {}): RehabEntry {
  return {
    id: "e1",
    date: "2026-06-28",
    pain: 2,
    swelling: 0,
    mobility: 70,
    symmetry: 70,
    at: 1,
    ...over,
  };
}

function assertAllFinite(value: unknown, path = "root"): void {
  if (typeof value === "number") {
    assert.ok(Number.isFinite(value), `${path} is not finite: ${value}`);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => assertAllFinite(v, `${path}[${i}]`));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) assertAllFinite(v, `${path}.${k}`);
  }
}

// ============================================================
// 1. Determinism
// ============================================================

test("rehab engine is deterministic for the same inputs", () => {
  const c = mkCase();
  const e = mkEntry();
  assert.deepStrictEqual(
    rehabDailyRecommendation({ caseType: c.type, entry: e, recoverScore: 70 }),
    rehabDailyRecommendation({ caseType: c.type, entry: e, recoverScore: 70 }),
  );
  assert.deepStrictEqual(
    currentPhase(c, e, "2026-06-28"),
    currentPhase(c, e, "2026-06-28"),
  );
  assert.deepStrictEqual(
    rehabOverload([e], "2026-06-28"),
    rehabOverload([e], "2026-06-28"),
  );
});

test("weeksSince counts whole weeks and never goes negative", () => {
  assert.equal(weeksSince("2026-06-01", "2026-06-28"), 3); // 27 days → 3 weeks
  assert.equal(weeksSince("2026-06-28", "2026-06-28"), 0);
  assert.equal(weeksSince("2026-07-01", "2026-06-28"), 0); // future injury clamps
});

// ============================================================
// 2. Phase gating
// ============================================================

test("criteria can hold the user back below the time window", () => {
  // 30 weeks after ACL → time window is rts (index 3). But poor readiness
  // (swollen, painful) must keep the user in an earlier phase.
  const c = mkCase({ injuryDate: "2026-01-01" });
  const today = "2026-08-01"; // ~30 weeks later
  const weak = mkEntry({ pain: 6, swelling: 3, mobility: 50, symmetry: 40 });
  const cp = currentPhase(c, weak, today);
  assert.ok(cp.timeIndex >= 3, "time window should be advanced");
  assert.ok(cp.index < cp.timeIndex, "criteria must hold the user back");
  assert.equal(cp.gated, true);
  assert.ok(cp.gateReason && cp.gateReason.length > 0);
});

test("phase never advances past the time window even with perfect readiness", () => {
  const c = mkCase({ injuryDate: "2026-06-01" });
  const today = "2026-06-15"; // ~2 weeks → still protect/restore window
  const perfect = mkEntry({ pain: 0, swelling: 0, mobility: 100, symmetry: 100 });
  const cp = currentPhase(c, perfect, today);
  assert.equal(cp.index, cp.timeIndex, "time window caps the phase");
  assert.ok(cp.index <= 1, "only ~2 weeks in, cannot be in strengthen+");
});

test("rehabPhases returns all five ordered phases", () => {
  const phases = rehabPhases("acl");
  assert.equal(phases.length, 5);
  assert.deepEqual(
    phases.map((p) => p.key),
    ["protect", "restore", "strengthen", "rts", "return"],
  );
});

// ============================================================
// 3. Daily recommendation reduces intensity
// ============================================================

test("elevated pain forces rest", () => {
  const rec = rehabDailyRecommendation({
    caseType: "acl",
    entry: mkEntry({ pain: 7 }),
    recoverScore: 80,
  });
  assert.equal(rec.intensity, "rest");
  assert.ok(rec.loadCap <= 15);
});

test("moderate pain or low recovery downgrades to mobility", () => {
  const painy = rehabDailyRecommendation({
    caseType: "acl",
    entry: mkEntry({ pain: 4 }),
    recoverScore: 80,
  });
  assert.equal(painy.intensity, "mobility");

  const tired = rehabDailyRecommendation({
    caseType: "acl",
    entry: mkEntry({ pain: 2 }),
    recoverScore: 40, // low recovery
  });
  assert.equal(tired.intensity, "mobility");
  assert.match(tired.rationale, /Erholung niedrig/);
});

test("good signals allow progressive loading", () => {
  const rec = rehabDailyRecommendation({
    caseType: "acl",
    entry: mkEntry({ pain: 0, swelling: 0, mobility: 95, symmetry: 95 }),
    recoverScore: 80,
  });
  assert.equal(rec.intensity, "progress");
  assert.ok(rec.loadCap >= 80);
});

test("clearance level tracks the load cap monotonically", () => {
  const rest = loadClearance(
    rehabDailyRecommendation({ caseType: "acl", entry: mkEntry({ pain: 8 }), recoverScore: 80 }),
  );
  const prog = loadClearance(
    rehabDailyRecommendation({
      caseType: "acl",
      entry: mkEntry({ pain: 0, mobility: 95, symmetry: 95 }),
      recoverScore: 80,
    }),
  );
  assert.ok(prog.level > rest.level);
});

// ============================================================
// 4. Overload detection
// ============================================================

test("overload needs a prior baseline", () => {
  const w = rehabOverload([mkEntry()], "2026-06-28");
  assert.equal(w.warn, false);
});

test("a pain jump versus prior days triggers an overload warning", () => {
  const entries: RehabEntry[] = [
    mkEntry({ id: "a", date: "2026-06-24", pain: 2, at: 1 }),
    mkEntry({ id: "b", date: "2026-06-25", pain: 2, at: 2 }),
    mkEntry({ id: "c", date: "2026-06-26", pain: 2, at: 3 }),
    mkEntry({ id: "d", date: "2026-06-27", pain: 6, at: 4 }),
  ];
  const w = rehabOverload(entries, "2026-06-27");
  assert.equal(w.warn, true);
  assert.ok(w.factors.some((f) => f.id === "pain"));
  assert.ok(w.severity > 0);
  assert.match(w.detail, /ärztlich abklären/);
});

// ============================================================
// 5. Recommendation folding + finiteness
// ============================================================

test("cautious rehab state removes high-intensity move recs and pins rehab on top", () => {
  const recs = [
    mkRec({ id: "m", type: "move", pillar: "move" }),
    mkRec({ id: "f", type: "fuel", pillar: "fuel" }),
  ];
  const rec = rehabDailyRecommendation({ caseType: "acl", entry: mkEntry({ pain: 5 }), recoverScore: 80 });
  const out = applyRehabToRecommendations(recs, mkCase(), rec);
  assert.equal(out[0].type, "rehab");
  assert.ok(!out.some((r) => r.type === "move"), "move rec removed while cautious");
  assert.ok(out.some((r) => r.type === "fuel"), "non-move recs kept");
});

test("inactive case leaves recommendations untouched", () => {
  const recs = [
    mkRec({ id: "m", type: "move", pillar: "move" }),
  ];
  const rec = rehabDailyRecommendation({ caseType: "acl", entry: mkEntry(), recoverScore: 80 });
  const out = applyRehabToRecommendations(recs, mkCase({ active: false }), rec);
  assert.deepStrictEqual(out, recs);
});

test("report and phase outputs are always finite", () => {
  const c = mkCase();
  const entries = [mkEntry({ date: "2026-06-26", at: 1 }), mkEntry({ date: "2026-06-27", at: 2 })];
  assertAllFinite(rehabReport(c, entries, 70, "2026-06-28"));
  assertAllFinite(currentPhase(c, entries[1], "2026-06-28"));
  assertAllFinite(rehabDailyRecommendation({ caseType: c.type, entry: null, recoverScore: 55 }));
});

// ============================================================
// 6. Ghost card guard — regression against cold-start null rehabCase
// ============================================================

test("shouldShowRehabCard returns false when rehabCase is null (no case persisted)", () => {
  const snap = rehabDailyRecommendation({ caseType: "acl", entry: mkEntry(), recoverScore: 70 });
  assert.equal(
    shouldShowRehabCard(null, snap),
    false,
    "null rehabCase must never render the Rehab card",
  );
});

test("shouldShowRehabCard returns false when snap is null (not yet computed)", () => {
  assert.equal(
    shouldShowRehabCard(mkCase(), null),
    false,
    "null snap must never render the Rehab card",
  );
});

test("shouldShowRehabCard returns false when case is inactive", () => {
  assert.equal(
    shouldShowRehabCard(mkCase({ active: false }), rehabDailyRecommendation({ caseType: "acl", entry: null, recoverScore: 70 })),
    false,
    "inactive case must not render the Rehab card",
  );
});

test("shouldShowRehabCard returns true only when case is active and snap is non-null", () => {
  const snap = rehabDailyRecommendation({ caseType: "acl", entry: mkEntry(), recoverScore: 70 });
  assert.equal(
    shouldShowRehabCard(mkCase({ active: true }), snap),
    true,
    "active case with snap should render the Rehab card",
  );
});

test("cold-start simulation: null rehabCase from AsyncStorage never shows card", () => {
  // Simulates cold restart where AsyncStorage had no persisted rehab data.
  // State initialises to null; guard must prevent ghost render.
  const coldStartCase: RehabCase | null = null;
  const coldStartSnap = null;
  assert.equal(shouldShowRehabCard(coldStartCase, coldStartSnap), false);
  // Even if a snap were computed speculatively, the null case still blocks it.
  const speculativeSnap = rehabDailyRecommendation({ caseType: "acl", entry: null, recoverScore: 70 });
  assert.equal(shouldShowRehabCard(coldStartCase, speculativeSnap), false);
});
