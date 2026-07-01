// Deterministic regression tests for the Autopilot engine.
//
// Guards:
//   1. Determinism — same inputs → byte-identical proposals + week.
//   2. Structure — stable ids (ap:<date>:<kind>), valid routes, a training
//      proposal and the daily reminders are always present.
//   3. Exec safety — every executable proposal carries a payload shape that
//      matches the corresponding context logger; reminders never execute.
//   4. Responsiveness — a depleted day proposes a recovery protocol + reduced
//      training; a fully-recovered day proposes a key session.
//   5. Week rhythm — day 0 mirrors today's load directive; no two "build" days
//      run back-to-back.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type { DayMetrics } from "./types";
import { computeScore } from "./scoreEngine";
import {
  buildAutopilotProposals,
  buildAutopilotWeek,
  computeAutopilotImpact,
  expireStaleProposals,
  proposalStatus,
} from "./autopilot";

function mkDay(over: Partial<DayMetrics> = {}): DayMetrics {
  return {
    date: "2026-06-28",
    hrv: 60,
    restingHR: 54,
    sleepDuration: 460,
    sleepEfficiency: 89,
    sleepConsistency: 82,
    subjectiveRecovery: 3.6,
    steps: 8500,
    activeMinutes: 50,
    trainingLoad: 80,
    mobilityMinutes: 15,
    soreness: 2,
    goalAdherence: 78,
    protein: 80,
    proteinTarget: 130,
    fiber: 26,
    hydration: 1.4,
    calories: 1800,
    calorieTarget: 2250,
    mealTimingScore: 72,
    supplementAdherence: 0.4,
    stress: 2.4,
    mood: 3.6,
    focus: 3.5,
    breathworkDone: false,
    ...over,
  };
}

function histOf(today: DayMetrics, n = 40): DayMetrics[] {
  const days: DayMetrics[] = [];
  for (let i = n - 1; i > 0; i--) {
    days.push(mkDay({ date: `2026-05-${String(((n - i) % 28) + 1).padStart(2, "0")}` }));
  }
  days.push(today);
  return days;
}

const GOAL = "Leistung & Recovery";
const DIET = "omnivor";

test("proposals are deterministic — identical output for identical input", () => {
  const day = mkDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  const a = buildAutopilotProposals(day, hist, score, GOAL, DIET);
  const b = buildAutopilotProposals(day, hist, score, GOAL, DIET);
  assert.deepEqual(a, b);
});

test("week is deterministic and day 0 mirrors today's load directive", () => {
  const day = mkDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  const a = buildAutopilotWeek(day, hist, score, GOAL);
  const b = buildAutopilotWeek(day, hist, score, GOAL);
  assert.deepEqual(a, b);
  assert.equal(a.length, 7);
  assert.equal(a[0].offset, 0);
  assert.equal(a[0].dateLabel, "Heute");
  // No two "build" days back-to-back.
  for (let i = 1; i < a.length; i++) {
    assert.ok(!(a[i].load === "build" && a[i - 1].load === "build"), "no back-to-back build days");
  }
});

test("structure — stable ids, valid routes, training + reminders always present", () => {
  const day = mkDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  const props = buildAutopilotProposals(day, hist, score, GOAL, DIET);

  const kinds = new Set(props.map((p) => p.kind));
  assert.ok(kinds.has("training"), "training proposal present");
  assert.ok(kinds.has("checkin"), "checkin reminder present");
  assert.ok(kinds.has("sleep"), "sleep reminder present");

  for (const p of props) {
    assert.equal(p.id, `ap:${day.date}:${p.kind}`);
    assert.ok(p.route.startsWith("/"), `route must be a deep link: ${p.route}`);
    assert.ok(p.title.length > 0 && p.reason.length > 0, "title + reason non-empty");
    // Sorted by priority descending.
  }
  for (let i = 1; i < props.length; i++) {
    assert.ok(props[i - 1].priority >= props[i].priority, "sorted by priority desc");
  }
});

test("exec safety — executable payloads valid; reminders never execute", () => {
  const day = mkDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  const props = buildAutopilotProposals(day, hist, score, GOAL, DIET);

  for (const p of props) {
    if (p.exec.mode === "navigate") {
      assert.equal(p.autoExecutes, false, "navigate proposals must not auto-execute");
      continue;
    }
    assert.equal(p.autoExecutes, true, "log proposals execute");
    if (p.exec.mode === "workout") {
      assert.ok(p.exec.payload.completed === true);
      assert.ok(p.exec.payload.durationMin > 0 && p.exec.payload.load > 0);
      assert.ok(Array.isArray(p.exec.payload.sets));
    } else if (p.exec.mode === "meal") {
      assert.ok(p.exec.payload.protein > 0 && p.exec.payload.calories > 0);
    } else if (p.exec.mode === "protocol") {
      assert.equal(p.exec.payload.effect.breathworkDone, true);
      assert.equal(p.exec.payload.pillar, "mind");
    } else if (p.exec.mode === "fuel") {
      assert.ok(p.exec.payload.amount > 0);
      assert.ok(["hydration", "supplement"].includes(p.exec.payload.kind));
    }
  }
});

test("responsiveness — depleted day proposes recovery + reduced training", () => {
  const depleted = mkDay({
    hrv: 34,
    restingHR: 64,
    sleepDuration: 350,
    sleepEfficiency: 74,
    sleepConsistency: 58,
    subjectiveRecovery: 1.8,
    soreness: 4.2,
    stress: 4.0,
    trainingLoad: 150,
  });
  const hist = histOf(depleted);
  const score = computeScore(depleted, hist.slice(0, -1));
  const props = buildAutopilotProposals(depleted, hist, score, GOAL, DIET);

  const training = props.find((p) => p.kind === "training");
  assert.ok(training, "training proposal exists");
  assert.match(training!.title, /Zone 2|Mobility/);
  assert.ok(props.some((p) => p.kind === "recovery"), "recovery protocol proposed");

  const strong = mkDay({
    hrv: 82,
    restingHR: 46,
    sleepDuration: 495,
    sleepEfficiency: 94,
    sleepConsistency: 90,
    subjectiveRecovery: 4.8,
    soreness: 1,
    stress: 1.6,
    trainingLoad: 55,
    protein: 130,
    hydration: 2.6,
  });
  const sHist = histOf(strong);
  const sScore = computeScore(strong, sHist.slice(0, -1));
  const sProps = buildAutopilotProposals(strong, sHist, sScore, GOAL, DIET);
  const sTraining = sProps.find((p) => p.kind === "training");
  assert.ok(sTraining, "training proposal exists");
  assert.match(sTraining!.title, /Schlüsseleinheit/);
});

test("expireStaleProposals — pending proposals from yesterday become expired", () => {
  const yesterday = "2026-06-27";
  const today = "2026-06-28";
  const day = mkDay({ date: yesterday });
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  const props = buildAutopilotProposals(day, hist, score, GOAL, DIET);

  // No decisions recorded → all proposals from yesterday should be expired.
  const result = expireStaleProposals([], props, today);
  assert.ok(result.length > 0, "at least one expiry record created");
  for (const d of result) {
    assert.equal(d.status, "expired", "all records have expired status");
    assert.equal(d.date, yesterday, "expiry date matches yesterday");
  }

  // Proposals that were already decided should NOT be expired again.
  const decided = props.slice(0, 1);
  const existingDecision = {
    id: "d1",
    proposalId: decided[0].id,
    date: yesterday,
    kind: decided[0].kind,
    title: decided[0].title,
    reason: decided[0].reason,
    pillar: decided[0].pillar,
    status: "confirmed" as const,
    at: Date.now() - 3600_000,
  };
  const result2 = expireStaleProposals([existingDecision], props, today);
  const expiredIds = result2.filter((d) => d.status === "expired").map((d) => d.proposalId);
  assert.ok(!expiredIds.includes(decided[0].id), "already-decided proposal is not expired");

  // Proposals from today should NOT be expired (date is not past).
  const todayProps = buildAutopilotProposals(mkDay({ date: today }), hist, score, GOAL, DIET);
  const result3 = expireStaleProposals([], todayProps, today);
  assert.equal(result3.length, 0, "today's proposals are never expired");
});

test("computeAutopilotImpact — returns hasData:false with no confirmed decisions", () => {
  const day = mkDay();
  const hist = histOf(day);
  const impact = computeAutopilotImpact([], hist);
  assert.equal(impact.hasData, false);
  assert.equal(impact.deltaPts, 0);
});

test("computeAutopilotImpact — returns a deterministic delta when some days have confirmations", () => {
  const day = mkDay();
  const hist = histOf(day);
  // Mark the last 3 days as having confirmed decisions.
  const confirmedDays = hist.slice(-3).map((d) => d.date);
  const decisions = confirmedDays.map((date, i) => ({
    id: `d${i}`,
    proposalId: `ap:${date}:training`,
    date,
    kind: "training" as const,
    title: "Test",
    reason: "Test",
    pillar: "move" as const,
    status: "confirmed" as const,
    at: Date.now(),
  }));
  const impact = computeAutopilotImpact(decisions, hist);
  // Result must be deterministic.
  const impact2 = computeAutopilotImpact(decisions, hist);
  assert.equal(impact.deltaPts, impact2.deltaPts);
  assert.equal(impact.followedDays, 3);
  assert.ok(impact.ignoredDays >= 0);
  // deltaPts must be a finite number.
  assert.ok(Number.isFinite(impact.deltaPts));
});

test("proposalStatus resolves against the decision ledger", () => {
  const day = mkDay();
  const hist = histOf(day);
  const score = computeScore(day, hist.slice(0, -1));
  const props = buildAutopilotProposals(day, hist, score, GOAL, DIET);
  const target = props[0];
  assert.equal(proposalStatus(target, []), "pending");
  assert.equal(
    proposalStatus(target, [
      {
        id: "d1",
        proposalId: target.id,
        date: day.date,
        kind: target.kind,
        title: target.title,
        reason: target.reason,
        pillar: target.pillar,
        status: "confirmed",
        at: 1,
      },
    ]),
    "confirmed",
  );
});
