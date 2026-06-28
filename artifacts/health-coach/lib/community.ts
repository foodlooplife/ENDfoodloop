// FoodLoop Community engine — the deterministic, privacy-first social layer.
//
// Everything here is a pure function of data the app already has (the user's
// `history`, the current Biological `ScoreResult`, and the existing community
// demo records). It NEVER touches the Biological Score and never exposes
// absolute health values to other people — the leaderboard compares a
// *Relative Performance Index* (improvement vs. your own baseline), not raw
// HRV / sleep / scores.
//
// History contract (see .agents/memory/pillar-engine-history-contract.md):
// `history` ALWAYS includes today as its last element. We never re-append
// today; trailing windows simply include it, and baselines that are compared
// against the recent window are taken from the days BEFORE that window.

import { computeConsistency } from "./lifeScore";
import { buildScoreSeries, clamp } from "./scoreEngine";
import { buddyCheckinStreak } from "./buddyInvite";
import type { Buddy, Challenge, DayMetrics, PillarKey, RealBuddy, ScoreResult } from "./types";

// ---------- deterministic RNG (seeded, stable across reloads) ----------

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}

const PILLAR_LABEL: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

// ============================================================
// 1) Relative Performance Index (RPI)
// ------------------------------------------------------------
// Fair by design: it scores *relative improvement* against your OWN recent
// baseline, so a beginner improving fast can outrank a plateaued expert.
//   • base (improvementIndex) — recent 7-day mean vs. the prior 14-day baseline
//   • consistency multiplier  — regular engagement amplifies real gains
//   • recovery-aware adjust   — honouring recovery nudges up; chronic poor
//                               recovery nudges down (rest itself never hurts)
// ============================================================

export type RpiBand = "elite" | "strong" | "rising" | "steady";

export interface RpiBreakdown {
  rpi: number; // 0-100 final index
  improvementIndex: number; // 0-100 base, centred at 50 (no change)
  improvementPct: number; // raw % change, recent vs. baseline
  consistencyMult: number; // 1.00 – 1.30
  recoveryAdj: number; // -5 … +5
  recentMean: number;
  baselineMean: number;
  streak: number; // consecutive engaged days ending today
  band: RpiBand;
  summary: string;
}

/** Consecutive days (ending today) that count as "engaged". */
function engagedStreak(history: DayMetrics[]): number {
  let streak = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const d = history[i];
    if (d.goalAdherence >= 60 || d.steps >= 7000 || d.breathworkDone) streak++;
    else break;
  }
  return streak;
}

function rpiBand(rpi: number): RpiBand {
  if (rpi >= 80) return "elite";
  if (rpi >= 65) return "strong";
  if (rpi >= 50) return "rising";
  return "steady";
}

function rpiSummary(b: RpiBand, pct: number): string {
  const dir = pct > 1 ? `+${pct.toFixed(0)} %` : pct < -1 ? `${pct.toFixed(0)} %` : "stabil";
  switch (b) {
    case "elite":
      return `Spitzenform — ${dir} vs. deine Baseline.`;
    case "strong":
      return `Starke Entwicklung — ${dir} gegenüber deiner Baseline.`;
    case "rising":
      return `Im Aufwind — ${dir} vs. deine Baseline.`;
    default:
      return "Konstant — halte deine Routine, der Index folgt.";
  }
}

export function computeRpi(history: DayMetrics[], _score?: ScoreResult): RpiBreakdown {
  const series = buildScoreSeries(history, 28); // ascending {date,total}
  const totals = series.map((s) => s.total);

  // recent = last 7 days; baseline = the 14 days BEFORE that (your own past).
  const recent = totals.slice(-7);
  const baseline = totals.slice(-21, -7);
  const recentMean = mean(recent.length ? recent : totals);
  const baselineMean = mean(baseline.length ? baseline : recent);

  const improvementPct = baselineMean > 0 ? ((recentMean - baselineMean) / baselineMean) * 100 : 0;
  // Fair baseline: centre at 50; roughly ±20 % maps across the full range.
  const improvementIndex = clamp(50 + improvementPct * 2.5);

  const consistency = computeConsistency(history);
  const consistencyMult = Math.round((1 + (consistency.score / 100) * 0.3) * 100) / 100; // 1.00–1.30

  // Recovery-aware: good subjective recovery nudges up; chronically poor nudges
  // down. Resting on a low day is never punished — only the *trend* matters.
  const recWin = history.slice(-7);
  const meanRecovery = mean(recWin.map((d) => d.subjectiveRecovery)); // 1-5
  const recoveryAdj = Math.round(clamp((meanRecovery - 3) * 2.5, -5, 5));

  // Consistency amplifies only the part above neutral (real improvement).
  const above = improvementIndex - 50;
  const rpi = Math.round(clamp(50 + above * consistencyMult + recoveryAdj));

  const band = rpiBand(rpi);
  return {
    rpi,
    improvementIndex: Math.round(improvementIndex),
    improvementPct: Math.round(improvementPct * 10) / 10,
    consistencyMult,
    recoveryAdj,
    recentMean: Math.round(recentMean),
    baselineMean: Math.round(baselineMean),
    streak: engagedStreak(history),
    band,
    summary: rpiSummary(band, improvementPct),
  };
}

// ============================================================
// 2) RPI Leaderboard (opt-in, privacy-first)
// ------------------------------------------------------------
// Deterministic peer cohort. Each peer's index is seeded from their name, so
// it is stable across reloads. Only the RELATIVE index + streak are shown —
// never absolute scores or any health value.
// ============================================================

export interface LeaderboardEntry {
  id: string;
  name: string;
  initial: string;
  rpi: number;
  streak: number;
  trend: "up" | "flat" | "down";
  isYou: boolean;
  rank: number;
}

const PEER_ROSTER = [
  "Lena W.",
  "Tobias R.",
  "Mira S.",
  "Jonas K.",
  "Lea M.",
  "Sven R.",
  "Mara T.",
  "Nora B.",
  "Felix D.",
  "Hanna P.",
  "Paul S.",
  "Ida K.",
] as const;

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function buildLeaderboard(you: RpiBreakdown, youName?: string): LeaderboardEntry[] {
  const peers: LeaderboardEntry[] = PEER_ROSTER.map((name) => {
    const rng = mulberry32(hashStr(`rpi::${name}`));
    const rpi = Math.round(38 + rng() * 56); // 38–94
    const streak = 1 + Math.floor(rng() * 24);
    const t = rng();
    const trend: LeaderboardEntry["trend"] = t > 0.66 ? "up" : t > 0.33 ? "flat" : "down";
    return {
      id: `lb-${slugify(name)}`,
      name,
      initial: name.charAt(0),
      rpi,
      streak,
      trend,
      isYou: false,
      rank: 0,
    };
  });

  const trimmed = (youName ?? "Du").trim();
  const meName = trimmed.length ? trimmed : "Du";
  const youTrend: LeaderboardEntry["trend"] =
    you.improvementPct > 1 ? "up" : you.improvementPct < -1 ? "down" : "flat";

  const all = [
    ...peers,
    {
      id: "lb-you",
      name: meName,
      initial: meName.charAt(0).toUpperCase(),
      rpi: you.rpi,
      streak: you.streak,
      trend: youTrend,
      isYou: true,
      rank: 0,
    },
  ];

  all.sort((a, b) => b.rpi - a.rpi || a.name.localeCompare(b.name, "de"));
  all.forEach((e, i) => (e.rank = i + 1));
  return all;
}

// ============================================================
// 3) Tandem / Buddy — "Shared Flame" (shared streak)
// ------------------------------------------------------------
// A connected buddy gets a deterministic shared streak: the lower of the two
// individual streaks (a flame both partners keep alive). Seeded per buddy so
// it never jumps around between reloads.
// ============================================================

export interface SharedFlame {
  buddyStreak: number; // the buddy's own streak (seeded, stable)
  sharedStreak: number; // min(your streak, buddy streak) — the shared flame
  level: "spark" | "steady" | "blazing";
  label: string;
}

export function sharedFlame(buddy: Buddy, yourStreak: number): SharedFlame {
  const rng = mulberry32(hashStr(`flame::${buddy.id}`));
  const buddyStreak = 2 + Math.floor(rng() * 18); // 2–19
  const sharedStreak = Math.max(0, Math.min(yourStreak, buddyStreak));
  const level: SharedFlame["level"] =
    sharedStreak >= 10 ? "blazing" : sharedStreak >= 4 ? "steady" : "spark";
  const label =
    level === "blazing"
      ? "Lodernde Flamme"
      : level === "steady"
        ? "Stabile Flamme"
        : "Frischer Funke";
  return { buddyStreak, sharedStreak, level, label };
}

/**
 * Compute the shared flame for a *real* tandem buddy connected via invite code.
 * The buddy's streak is derived from the dates you confirmed they checked in.
 * The shared streak is the lower of your two engaged streaks.
 */
export function realBuddyFlame(
  buddy: RealBuddy,
  yourStreak: number,
  todayDate: string,
): SharedFlame {
  const buddyStreak = buddyCheckinStreak(buddy.checkinDates, todayDate);
  const sharedStreak = Math.max(0, Math.min(yourStreak, buddyStreak));
  const level: SharedFlame["level"] =
    sharedStreak >= 10 ? "blazing" : sharedStreak >= 4 ? "steady" : "spark";
  const label =
    level === "blazing"
      ? "Lodernde Flamme"
      : level === "steady"
        ? "Stabile Flamme"
        : "Frischer Funke";
  return { buddyStreak, sharedStreak, level, label };
}

// ============================================================
// 4) Challenges — live personal progress from check-ins
// ------------------------------------------------------------
// `Challenge.progress` is the community-wide baseline (static demo). The user's
// PERSONAL progress is driven by their own day-stamped check-ins, so joining
// and checking in visibly moves the bar.
// ============================================================

export interface ChallengeStatus {
  joined: boolean;
  targetDays: number;
  daysLogged: number;
  progress: number; // 0-100 personal
  completed: boolean;
  checkedInToday: boolean;
  rewardPoints: number;
  remainingDays: number;
}

/** Deterministic challenge length — parses a leading number from the title. */
export function challengeTargetDays(ch: Challenge): number {
  const m = ch.title.match(/(\d+)/);
  if (m) {
    const n = parseInt(m[1], 10);
    if (n >= 3 && n <= 90) return n;
  }
  return 7;
}

/** Advertised reward for completing a challenge. Must stay in sync with
 *  EARN_POINTS.challenge in rewardsEngine.ts — both express the same promise. */
export const CHALLENGE_REWARD_POINTS = 75;

export function challengeStatus(
  ch: Challenge,
  checkinDates: string[],
  joined: boolean,
  todayDate: string,
): ChallengeStatus {
  const targetDays = challengeTargetDays(ch);
  const unique = Array.from(new Set(checkinDates));
  const daysLogged = Math.min(unique.length, targetDays);
  const progress = Math.round(clamp((daysLogged / targetDays) * 100));
  return {
    joined,
    targetDays,
    daysLogged,
    progress,
    completed: daysLogged >= targetDays,
    checkedInToday: unique.includes(todayDate),
    rewardPoints: CHALLENGE_REWARD_POINTS,
    remainingDays: Math.max(0, targetDays - daysLogged),
  };
}

export interface ChallengeFeedItem {
  id: string;
  name: string;
  initial: string;
  text: string;
  timeAgo: string;
}

const FEED_VERBS = [
  "hat heute eingecheckt",
  "bleibt dran",
  "hat die Tagesaufgabe geschafft",
  "ist seit Tag 1 dabei",
  "hält die Serie am Leben",
];

const TIME_AGO = ["vor 8 Min", "vor 35 Min", "vor 1 Std", "vor 2 Std", "vor 4 Std", "vor 6 Std"];

/** Deterministic, privacy-safe participant feed for a challenge. */
export function challengeFeed(ch: Challenge, limit = 5): ChallengeFeedItem[] {
  const rng = mulberry32(hashStr(`feed::${ch.id}`));
  const roster = [...PEER_ROSTER];
  const items: ChallengeFeedItem[] = [];
  for (let i = 0; i < limit; i++) {
    const name = roster[Math.floor(rng() * roster.length)];
    const verb = FEED_VERBS[Math.floor(rng() * FEED_VERBS.length)];
    const when = TIME_AGO[Math.min(TIME_AGO.length - 1, i)];
    items.push({
      id: `${ch.id}-feed-${i}`,
      name,
      initial: name.charAt(0),
      text: `${name} ${verb}.`,
      timeAgo: when,
    });
  }
  return items;
}

// ============================================================
// 5) FoodLoop Wrapped — deterministic, shareable period review
// ============================================================

export type WrappedPeriod = "year" | "quarter";

export interface WrappedStat {
  key: string;
  icon: string; // Feather icon name
  label: string;
  value: string;
  caption: string;
}

export interface WrappedReview {
  name: string;
  period: WrappedPeriod;
  periodLabel: string;
  daysTracked: number;
  topPillar: PillarKey;
  topPillarLabel: string;
  bestScore: number;
  avgScore: number;
  bestStreak: number;
  stats: WrappedStat[];
  highlights: string[];
  shareText: string;
}

export interface WrappedCounts {
  challenges: number;
  bookings: number;
  buddies: number;
  checkins: number;
}

function longestEngagedStreak(history: DayMetrics[]): number {
  let best = 0;
  let cur = 0;
  for (const d of history) {
    if (d.goalAdherence >= 60 || d.steps >= 7000 || d.breathworkDone) {
      cur++;
      if (cur > best) best = cur;
    } else {
      cur = 0;
    }
  }
  return best;
}

export function buildWrapped(input: {
  history: DayMetrics[];
  score: ScoreResult;
  name?: string;
  period: WrappedPeriod;
  counts: WrappedCounts;
}): WrappedReview {
  const { history, score, period, counts } = input;
  const win = period === "year" ? history : history.slice(-90);
  const series = buildScoreSeries(win, win.length);
  const totals = series.map((s) => s.total);

  const daysTracked = win.length;
  const bestScore = totals.length ? Math.max(...totals) : 0;
  const avgScore = Math.round(mean(totals));
  const bestStreak = longestEngagedStreak(win);

  // Top pillar from the current Biological Score.
  const pillarEntries = (Object.keys(score.pillars) as PillarKey[]).map((k) => ({
    key: k,
    value: score.pillars[k].score,
  }));
  pillarEntries.sort((a, b) => b.value - a.value);
  const topPillar = pillarEntries[0]?.key ?? "recover";
  const topPillarLabel = PILLAR_LABEL[topPillar];

  const avgSleepH = mean(win.map((d) => d.sleepDuration)) / 60;
  const breathDays = win.filter((d) => d.breathworkDone).length;
  const totalSteps = win.reduce((s, d) => s + d.steps, 0);

  const trimmed = (input.name ?? "").trim();
  const name = trimmed.length ? trimmed : "Du";

  const periodLabel = period === "year" ? "Dein FoodLoop Jahr" : "Deine letzten 90 Tage";

  const stats: WrappedStat[] = [
    {
      key: "days",
      icon: "calendar",
      label: "Tage getrackt",
      value: `${daysTracked}`,
      caption: "konsequent dran geblieben",
    },
    {
      key: "best",
      icon: "award",
      label: "Bester Score",
      value: `${bestScore}`,
      caption: "dein Spitzenwert",
    },
    {
      key: "avg",
      icon: "activity",
      label: "Ø Score",
      value: `${avgScore}`,
      caption: "über den ganzen Zeitraum",
    },
    {
      key: "streak",
      icon: "zap",
      label: "Längster Streak",
      value: `${bestStreak} Tage`,
      caption: "am Stück aktiv",
    },
    {
      key: "sleep",
      icon: "moon",
      label: "Ø Schlaf",
      value: `${avgSleepH.toFixed(1)} h`,
      caption: "pro Nacht",
    },
    {
      key: "breath",
      icon: "wind",
      label: "Atem-Sessions",
      value: `${breathDays}`,
      caption: "für deinen Kopf",
    },
    {
      key: "steps",
      icon: "trending-up",
      label: "Schritte gesamt",
      value: totalSteps.toLocaleString("de-DE"),
      caption: "in Bewegung",
    },
    {
      key: "community",
      icon: "users",
      label: "Community",
      value: `${counts.challenges + counts.buddies + counts.bookings}`,
      caption: `${counts.challenges} Challenges · ${counts.buddies} Buddies · ${counts.bookings} Buchungen`,
    },
  ];

  const highlights: string[] = [
    `Deine stärkste Säule war ${topPillarLabel}.`,
    `Bester Score: ${bestScore} — Ø ${avgScore}.`,
    bestStreak >= 7
      ? `Längster Streak: ${bestStreak} Tage am Stück.`
      : `Jeder Tag zählt — dein längster Streak: ${bestStreak} Tage.`,
    counts.checkins > 0
      ? `${counts.checkins} Check-ins haben deinen Score lebendig gehalten.`
      : `Mit täglichen Check-ins wird dein nächstes Jahr noch stärker.`,
  ];

  const shareText = [
    `Mein ${periodLabel}:`,
    `• ${daysTracked} Tage getrackt`,
    `• Bester Score ${bestScore} (Ø ${avgScore})`,
    `• ${bestStreak} Tage längster Streak`,
    `• Stärkste Säule: ${topPillarLabel}`,
    `#FoodLoop`,
  ].join("\n");

  return {
    name,
    period,
    periodLabel,
    daysTracked,
    topPillar,
    topPillarLabel,
    bestScore,
    avgScore,
    bestStreak,
    stats,
    highlights,
    shareText,
  };
}

// ============================================================
// 6) Light moderation — content policy + report reasons
// ============================================================

export const COMMUNITY_GUIDELINES: string[] = [
  "Nur relative Fortschritte teilen — keine absoluten Gesundheitswerte anderer.",
  "Respektvoll bleiben: kein Spam, keine Belästigung, keine Werbung.",
  "Keine medizinischen Heils- oder Diagnoseversprechen.",
  "Gemeldete Beiträge werden ausgeblendet und geprüft.",
];

export interface ReportReason {
  id: string;
  label: string;
}

export const REPORT_REASONS: ReportReason[] = [
  { id: "spam", label: "Spam oder Werbung" },
  { id: "harassment", label: "Belästigung" },
  { id: "misinfo", label: "Falsche Gesundheitsangaben" },
  { id: "inappropriate", label: "Unangemessener Inhalt" },
];
