// Deterministic regression tests for the rewards engine.
//
// Guards the contracts that are easy to break silently:
//   1. Determinism — same context → byte-identical earn ledger.
//   2. Idempotency — entries are unique by id; recompute never double-awards.
//   3. Point totals match the per-rule constants and the earn rules.
//   4. Balance = earned − redeemed; redemption wallet credit = item cents.
//   5. canRedeem guards spending beyond the balance.
//
// Run with: pnpm --filter @workspace/health-coach run test

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildRedemption,
  canRedeem,
  computeEarnEntries,
  EARN_POINTS,
  REWARD_CATALOG,
  RewardContext,
  rewardCatalogItem,
  rewardsBalance,
  totalEarnedPoints,
} from "./rewardsEngine";

function isoMinusDays(iso: string, days: number): string {
  const t = Date.parse(`${iso}T00:00:00Z`);
  return new Date(t - days * 86_400_000).toISOString().slice(0, 10);
}

const TODAY = "2026-06-28";

function baseCtx(overrides: Partial<RewardContext> = {}): RewardContext {
  const days = Array.from({ length: 10 }, (_, i) => isoMinusDays(TODAY, 9 - i));
  return {
    todayDate: TODAY,
    history: days.map((date) => ({ date, sleepDuration: 400, subjectiveRecovery: 3 })),
    scoreSeries: days.map((date) => ({ date, total: 70 })),
    checkin: null,
    loggedMeals: [],
    foodLogs: [],
    workoutSessions: [],
    runSessions: [],
    protocolCompletions: [],
    bookings: [],
    joinedChallenges: [],
    challenges: [],
    challengeCheckins: [],
    ...overrides,
  };
}

test("determinism: same context yields byte-identical ledger", () => {
  const ctx = baseCtx({
    loggedMeals: [{ id: "m1", date: TODAY } as never],
  });
  const a = computeEarnEntries(ctx);
  const b = computeEarnEntries(ctx);
  assert.deepEqual(a, b);
});

test("idempotency: entries are unique by id", () => {
  const ctx = baseCtx({
    history: Array.from({ length: 10 }, (_, i) => ({
      date: isoMinusDays(TODAY, 9 - i),
      sleepDuration: 480,
      subjectiveRecovery: 5,
    })),
  });
  const entries = computeEarnEntries(ctx);
  const ids = new Set(entries.map((e) => e.id));
  assert.equal(ids.size, entries.length);
});

test("sleep goal awards per qualifying day, recovery window too", () => {
  const days = Array.from({ length: 5 }, (_, i) => isoMinusDays(TODAY, 4 - i));
  const ctx = baseCtx({
    history: days.map((date) => ({ date, sleepDuration: 480, subjectiveRecovery: 4 })),
    scoreSeries: days.map((date) => ({ date, total: 70 })),
  });
  const entries = computeEarnEntries(ctx);
  assert.equal(entries.filter((e) => e.ruleId === "sleep").length, 5);
  assert.equal(entries.filter((e) => e.ruleId === "recovery").length, 5);
  const sleepPts = entries
    .filter((e) => e.ruleId === "sleep")
    .reduce((s, e) => s + e.points, 0);
  assert.equal(sleepPts, 5 * EARN_POINTS.sleep);
});

test("workout, booking and challenge rules award per item", () => {
  // "7-Tage Challenge" → challengeTargetDays = 7; supply 7 unique check-in dates.
  const checkinDates = Array.from({ length: 7 }, (_, i) => isoMinusDays(TODAY, 6 - i));
  const ctx = baseCtx({
    workoutSessions: [
      { id: "w1", date: TODAY, completed: true } as never,
      { id: "w2", date: isoMinusDays(TODAY, 1), completed: false } as never,
    ],
    bookings: [{ id: "b1", dateISO: isoMinusDays(TODAY, 2) } as never],
    joinedChallenges: ["c1"],
    challenges: [{ id: "c1", title: "7-Tage Challenge", pillar: "move", progress: 40 } as never],
    challengeCheckins: checkinDates.map((date) => ({ challengeId: "c1", date })),
  });
  const entries = computeEarnEntries(ctx);
  assert.equal(entries.filter((e) => e.ruleId === "workout").length, 1);
  assert.equal(entries.filter((e) => e.ruleId === "booking").length, 1);
  assert.equal(entries.filter((e) => e.ruleId === "challenge").length, 1);
});

test("challenge: incomplete personal progress does not award (even if community progress=100)", () => {
  // Only 3 out of 7 required days checked in — no award.
  const checkinDates = Array.from({ length: 3 }, (_, i) => isoMinusDays(TODAY, 2 - i));
  const ctx = baseCtx({
    joinedChallenges: ["c2"],
    challenges: [{ id: "c2", title: "7-Tage Challenge", pillar: "recover", progress: 100 } as never],
    challengeCheckins: checkinDates.map((date) => ({ challengeId: "c2", date })),
  });
  const entries = computeEarnEntries(ctx);
  assert.equal(entries.filter((e) => e.ruleId === "challenge").length, 0);
});

test("challenge: reaching personal target awards exactly once per challenge (idempotent)", () => {
  // 7 check-ins for a 7-day challenge — award fires; duplicate dates don't double-count.
  const dates = Array.from({ length: 7 }, (_, i) => isoMinusDays(TODAY, 6 - i));
  const withDuplicates = [...dates, dates[0], dates[1]]; // intentional duplicates
  const ctx = baseCtx({
    joinedChallenges: ["c3"],
    challenges: [{ id: "c3", title: "7-Tage Challenge", pillar: "fuel", progress: 30 } as never],
    challengeCheckins: withDuplicates.map((date) => ({ challengeId: "c3", date })),
  });
  const entries = computeEarnEntries(ctx);
  assert.equal(entries.filter((e) => e.ruleId === "challenge").length, 1);
  assert.equal(entries.find((e) => e.ruleId === "challenge")?.points, EARN_POINTS.challenge);
});

test("challenge award is exactly 75 points — matches the '75 Punkte' promise shown in the UI", () => {
  // Regression guard: the user-facing challenge detail screen advertises 75 points
  // (CHALLENGE_REWARD_POINTS in community.ts). EARN_POINTS.challenge must equal that
  // value or the promise is broken. Asserting the literal 75 here so a silent
  // constant drift is caught at test time, not in production.
  assert.equal(EARN_POINTS.challenge, 75);

  const dates = Array.from({ length: 7 }, (_, i) => isoMinusDays(TODAY, 6 - i));
  const ctx = baseCtx({
    joinedChallenges: ["c4"],
    challenges: [{ id: "c4", title: "7-Tage Challenge", pillar: "move", progress: 10 } as never],
    challengeCheckins: dates.map((date) => ({ challengeId: "c4", date })),
  });
  const entries = computeEarnEntries(ctx);
  const challengeEntry = entries.find((e) => e.ruleId === "challenge");
  assert.ok(challengeEntry, "challenge entry must exist after personal completion");
  assert.equal(challengeEntry!.points, 75);
});

test("window: entries outside the earn window are excluded", () => {
  const old = isoMinusDays(TODAY, 40);
  const ctx = baseCtx({
    history: [{ date: old, sleepDuration: 480, subjectiveRecovery: 5 }],
    scoreSeries: [{ date: old, total: 70 }],
    workoutSessions: [{ id: "w-old", date: old, completed: true } as never],
  });
  const entries = computeEarnEntries(ctx);
  assert.equal(entries.length, 0);
});

test("balance = earned − redeemed", () => {
  const ctx = baseCtx({
    history: Array.from({ length: 5 }, (_, i) => ({
      date: isoMinusDays(TODAY, 4 - i),
      sleepDuration: 480,
      subjectiveRecovery: 3,
    })),
  });
  const entries = computeEarnEntries(ctx);
  const earned = totalEarnedPoints(entries);
  const item = rewardCatalogItem("rc_shop5")!;
  const { redemption } = buildRedemption(item, TODAY, 1);
  const balance = rewardsBalance(entries, [redemption]);
  assert.equal(balance, earned - item.pointsCost);
});

test("redemption with credit produces a wallet credit of the right cents", () => {
  const item = rewardCatalogItem("rc_shop5")!;
  const { redemption, walletEntry } = buildRedemption(item, TODAY, 42);
  assert.ok(walletEntry);
  assert.equal(walletEntry!.type, "credit");
  assert.equal(walletEntry!.amountCents, item.creditCents);
  assert.equal(redemption.walletEntryId, walletEntry!.id);
});

test("perk-only redemption produces no wallet credit", () => {
  const item = rewardCatalogItem("rc_corporate")!;
  assert.equal(item.creditCents, 0);
  const { walletEntry } = buildRedemption(item, TODAY, 7);
  assert.equal(walletEntry, null);
});

test("canRedeem guards spending beyond the balance", () => {
  const item = REWARD_CATALOG.find((r) => r.pointsCost === 3000)!;
  assert.equal(canRedeem(item, 2999), false);
  assert.equal(canRedeem(item, 3000), true);
});
