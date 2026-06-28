// FoodLoop Rewards Engine — deterministic earn & redeem.
//
// EARNING is a pure function of the central state. Earn entries are DERIVED
// (never persisted): each entry carries a stable idempotency key (per action or
// per day), so recomputing on reload yields exactly the same ledger and points
// can never be double-awarded. REDEMPTIONS are the only persisted half — they
// subtract points and, when they grant a wallet credit, flow through the
// existing wallet-credit path so a redeemed discount is usable in the shop
// checkout demo.
//
// All metric/score-derived rules are bounded to a recent window so the starting
// balance stays sensible; user actions are gated to the same window for a clean,
// recent ledger. Everything is derived from the deterministic demo Health Graph
// — no real integrations, no real payment.

import {
  Booking,
  Challenge,
  DailyCheckin,
  FoodLog,
  LoggedMeal,
  PillarKey,
  PillarProtocolCompletion,
  RewardCatalogItem,
  RewardEarnEntry,
  RewardRedemption,
  RewardRuleId,
  RunSession,
  WalletEntry,
  WorkoutSession,
} from "./types";
import { challengeTargetDays } from "./community";

/** How far back metric/score/action rules look (days, inclusive of today). */
export const EARN_WINDOW_DAYS = 14;

/** Day must reach this sleep duration (min) to earn the sleep-goal points. */
export const SLEEP_GOAL_MIN = 450; // 7.5 h
/** Subjective recovery (1-5) at/above this counts as a held recovery window. */
export const RECOVERY_WINDOW_MIN = 4;
/** Consistent-week band: max-min of the trailing 7 daily scores must be ≤ this. */
export const CONSISTENCY_BAND = 12;

/** Points per rule. Round, legible values — premium, not "cheap gamification". */
export const EARN_POINTS: Record<RewardRuleId, number> = {
  checkin: 10,
  meal: 15,
  breathwork: 15,
  workout: 25,
  sleep: 20,
  recovery: 15,
  booking: 40,
  // Must match CHALLENGE_REWARD_POINTS in community.ts — single source of truth
  // for the "75 Punkte bei Abschluss" promise shown on the challenge detail screen.
  challenge: 75,
  consistency: 50,
  improvement: 10,
};

const RULE_LABEL: Record<RewardRuleId, string> = {
  checkin: "Check-in gemacht",
  meal: "Gesunde Mahlzeit geloggt",
  breathwork: "Atemübung abgeschlossen",
  workout: "Training abgeschlossen",
  sleep: "Schlafziel erreicht",
  recovery: "Recovery-Window eingehalten",
  booking: "Connect-Session abgeschlossen",
  challenge: "Challenge beendet",
  consistency: "Konstante Woche",
  improvement: "Score verbessert",
};

/** The redeemable catalog (demo). Items with creditCents > 0 grant wallet credit. */
export const REWARD_CATALOG: RewardCatalogItem[] = [
  {
    id: "rc_shop5",
    title: "5 € Shop-Guthaben",
    detail: "Im FoodLoop-Shop einlösbar — direkt beim Checkout abgezogen.",
    category: "shop",
    pointsCost: 500,
    creditCents: 500,
    icon: "shopping-bag",
  },
  {
    id: "rc_recover8",
    title: "Recovery-Produkt −8 €",
    detail: "Rabatt auf Schlaf- & Erholungsprodukte.",
    category: "recover",
    pointsCost: 800,
    creditCents: 800,
    icon: "moon",
  },
  {
    id: "rc_supp10",
    title: "Supplement-Gutschein 10 €",
    detail: "Guthaben für evidenzbasierte Supplemente.",
    category: "supplement",
    pointsCost: 1000,
    creditCents: 1000,
    icon: "package",
  },
  {
    id: "rc_partner15",
    title: "Partner-Session −15 €",
    detail: "Rabatt auf eine Buchung bei einem Connect-Partner.",
    category: "partner",
    pointsCost: 1500,
    creditCents: 1500,
    icon: "users",
  },
  {
    id: "rc_coaching",
    title: "1:1 Coaching-Call",
    detail: "25 € Guthaben für ein persönliches Coaching.",
    category: "coaching",
    pointsCost: 2500,
    creditCents: 2500,
    icon: "message-circle",
  },
  {
    id: "rc_corporate",
    title: "Corporate Wellness-Tag",
    detail: "Arbeitgeber-Benefit — als Wellness-Tag eingelöst (kein Guthaben).",
    category: "corporate",
    pointsCost: 3000,
    creditCents: 0,
    icon: "briefcase",
  },
];

export function rewardCatalogItem(id: string): RewardCatalogItem | undefined {
  return REWARD_CATALOG.find((r) => r.id === id);
}

// ---- earning ---------------------------------------------------------------

export interface RewardContext {
  todayDate: string;
  /** Recent daily metrics, ascending, ending WITH today (FoodLoopContext.history). */
  history: { date: string; sleepDuration: number; subjectiveRecovery: number }[];
  /** Recent daily scores, ascending (buildScoreSeries output). */
  scoreSeries: { date: string; total: number }[];
  checkin: DailyCheckin | null;
  loggedMeals: LoggedMeal[];
  foodLogs: FoodLog[];
  workoutSessions: WorkoutSession[];
  runSessions: RunSession[];
  protocolCompletions: PillarProtocolCompletion[];
  bookings: Booking[];
  joinedChallenges: string[];
  challenges: Challenge[];
  /** Per-challenge day-stamped personal check-ins (drives personal completion). */
  challengeCheckins: { challengeId: string; date: string }[];
}

function isoMinusDays(iso: string, days: number): string {
  const t = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(t)) return iso;
  return new Date(t - days * 86_400_000).toISOString().slice(0, 10);
}

function entry(
  ruleId: RewardRuleId,
  key: string,
  date: string,
  pillar?: PillarKey,
  labelSuffix?: string,
): RewardEarnEntry {
  return {
    id: `earn:${ruleId}:${key}`,
    ruleId,
    points: EARN_POINTS[ruleId],
    label: labelSuffix ? `${RULE_LABEL[ruleId]} · ${labelSuffix}` : RULE_LABEL[ruleId],
    date,
    pillar,
  };
}

/**
 * Compute the full, deduplicated earn ledger from state. Pure & deterministic:
 * same context → byte-for-byte identical entries. Entries are unique by `id`.
 */
export function computeEarnEntries(ctx: RewardContext): RewardEarnEntry[] {
  const cutoff = isoMinusDays(ctx.todayDate, EARN_WINDOW_DAYS - 1);
  const inWindow = (d: string) => d >= cutoff && d <= ctx.todayDate;

  const byId = new Map<string, RewardEarnEntry>();
  const add = (e: RewardEarnEntry) => {
    if (!byId.has(e.id)) byId.set(e.id, e);
  };

  // --- metric-derived daily rules (recover pillar) ---
  for (const day of ctx.history) {
    if (!inWindow(day.date)) continue;
    if (day.sleepDuration >= SLEEP_GOAL_MIN) {
      add(entry("sleep", day.date, day.date, "recover"));
    }
    if (day.subjectiveRecovery >= RECOVERY_WINDOW_MIN) {
      add(entry("recovery", day.date, day.date, "recover"));
    }
  }

  // --- score-series rules ---
  for (let i = 1; i < ctx.scoreSeries.length; i++) {
    const cur = ctx.scoreSeries[i];
    if (!inWindow(cur.date)) continue;
    if (cur.total > ctx.scoreSeries[i - 1].total) {
      add(entry("improvement", cur.date, cur.date));
    }
  }
  // Consistent week: evaluate the most recent complete trailing 7-day block.
  if (ctx.scoreSeries.length >= 7) {
    const last7 = ctx.scoreSeries.slice(-7);
    const totals = last7.map((s) => s.total);
    const band = Math.max(...totals) - Math.min(...totals);
    const end = last7[last7.length - 1].date;
    if (band <= CONSISTENCY_BAND && inWindow(end)) {
      add(entry("consistency", end, end));
    }
  }

  // --- user-action rules ---
  if (ctx.checkin && inWindow(ctx.checkin.date)) {
    add(entry("checkin", ctx.checkin.date, ctx.checkin.date));
  }

  const mealDates = new Set<string>();
  for (const m of ctx.loggedMeals) if (inWindow(m.date)) mealDates.add(m.date);
  for (const f of ctx.foodLogs) if (inWindow(f.date)) mealDates.add(f.date);
  for (const d of mealDates) add(entry("meal", d, d, "fuel"));

  const breathDates = new Set<string>();
  if (ctx.checkin && ctx.checkin.breathwork && inWindow(ctx.checkin.date)) {
    breathDates.add(ctx.checkin.date);
  }
  for (const p of ctx.protocolCompletions) {
    if (p.effect.breathworkDone && inWindow(p.date)) breathDates.add(p.date);
  }
  for (const d of breathDates) add(entry("breathwork", d, d, "mind"));

  for (const s of ctx.workoutSessions) {
    if (s.completed && inWindow(s.date)) add(entry("workout", s.id, s.date, "move"));
  }
  for (const r of ctx.runSessions) {
    if (r.completed && inWindow(r.date)) add(entry("workout", r.id, r.date, "move"));
  }

  for (const b of ctx.bookings) {
    // A "completed" session is a past booking date within the window.
    if (b.dateISO < ctx.todayDate && inWindow(b.dateISO)) {
      add(entry("booking", b.id, b.dateISO));
    }
  }

  const challengeById = new Map(ctx.challenges.map((c) => [c.id, c]));
  // Build a map of unique check-in dates per challenge for O(1) lookup.
  const checkinsByChallenge = new Map<string, Set<string>>();
  for (const ci of ctx.challengeCheckins) {
    if (!checkinsByChallenge.has(ci.challengeId)) {
      checkinsByChallenge.set(ci.challengeId, new Set());
    }
    checkinsByChallenge.get(ci.challengeId)!.add(ci.date);
  }
  for (const id of ctx.joinedChallenges) {
    const ch = challengeById.get(id);
    if (!ch) continue;
    // Personal completion: unique days the user checked in vs. the challenge
    // target duration. This is the same logic as `challengeStatus()` in
    // community.ts — derived here to avoid an extra import cycle and keep the
    // rewards engine dependency-light.
    const personalDays = checkinsByChallenge.get(id)?.size ?? 0;
    const targetDays = challengeTargetDays(ch);
    if (personalDays >= targetDays) {
      add(entry("challenge", id, ctx.todayDate, ch.pillar, ch.title));
    }
  }

  // Stable order: by date ascending, then id — fully deterministic.
  return [...byId.values()].sort((a, b) =>
    a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date),
  );
}

// ---- totals & redemption ---------------------------------------------------

export function totalEarnedPoints(entries: RewardEarnEntry[]): number {
  return entries.reduce((s, e) => s + e.points, 0);
}

export function totalRedeemedPoints(redemptions: RewardRedemption[]): number {
  return redemptions.reduce((s, r) => s + r.pointsCost, 0);
}

export function rewardsBalance(
  entries: RewardEarnEntry[],
  redemptions: RewardRedemption[],
): number {
  return totalEarnedPoints(entries) - totalRedeemedPoints(redemptions);
}

export function canRedeem(item: RewardCatalogItem, balance: number): boolean {
  return balance >= item.pointsCost;
}

export interface RedemptionResult {
  redemption: RewardRedemption;
  walletEntry: WalletEntry | null;
}

/**
 * Build a redemption + its optional wallet credit. Pure — the caller owns
 * persistence and the balance guard (use `canRedeem` first).
 */
export function buildRedemption(
  item: RewardCatalogItem,
  date: string,
  at: number = Date.now(),
): RedemptionResult {
  const walletEntry: WalletEntry | null =
    item.creditCents > 0
      ? {
          id: `rwd_${at}`,
          type: "credit",
          amountCents: item.creditCents,
          source: "Rewards-Einlösung",
          description: `${item.title} · ${item.pointsCost} Punkte eingelöst`,
          date,
        }
      : null;
  const redemption: RewardRedemption = {
    id: `red_${at}`,
    itemId: item.id,
    title: item.title,
    pointsCost: item.pointsCost,
    creditCents: item.creditCents,
    date,
    at,
    walletEntryId: walletEntry?.id,
  };
  return { redemption, walletEntry };
}
