// FoodLoop Wrapped — shared deterministic types.
//
// The Wrapped feature is the ONE explicitly sanctioned exception to FoodLoop's
// strict monochrome rule: each card carries a local `accent` hex token. These
// tokens live ONLY here (and the app viewer), NEVER in constants/colors.ts.

export type WrappedPeriodKind = "month" | "year";

/**
 * A single day's score snapshot, already filtered to the target period. Both the
 * server (from `scores` rows) and the app (from its local score series) map their
 * data into this neutral shape so `buildWrapped` stays a pure function.
 */
export interface WrappedScorePoint {
  /** ISO calendar day, yyyy-mm-dd. */
  date: string;
  /** Headline 0–100 score for the day (biological or life score). */
  total: number;
  recover: number;
  move: number;
  fuel: number;
  mind: number;
}

/**
 * Optional engagement counts the APP can supply from its local state (rewards
 * ledger, community participation). The server omits these — the relevant cards
 * then degrade to score-derived framing so everything stays deterministic and
 * honest (no invented currency).
 */
export interface WrappedEngagement {
  challenges: number;
  bookings: number;
  buddies: number;
  checkins: number;
  rewardPoints: number;
  badges: number;
}

export interface WrappedInput {
  periodKind: WrappedPeriodKind;
  /** "2026-06" for a month, "2026" for a year. */
  periodKey: string;
  name?: string;
  /** Score points within the period, any order. */
  points: WrappedScorePoint[];
  engagement?: Partial<WrappedEngagement>;
}

export type WrappedCardKind =
  | "intro"
  | "pillar"
  | "streak"
  | "community"
  | "rewards"
  | "summary";

export interface WrappedCard {
  /** Stable id within the deck (e.g. "pillar:move"). */
  id: string;
  kind: WrappedCardKind;
  eyebrow: string;
  title: string;
  value: string;
  caption: string;
  /** Local accent hex — Wrapped-only colour, never in colors.ts. */
  accent: string;
  /** Feather icon name. */
  icon: string;
  /** In-app route the card deep-links to. */
  deepLink: string;
}

export interface WrappedData {
  periodKind: WrappedPeriodKind;
  periodKey: string;
  /** Human label, e.g. "Juni 2026" or "Dein FoodLoop 2026". */
  periodLabel: string;
  name: string;
  /** Best headline score in the period — the shareable hero number. */
  headlineScore: number;
  /** Average headline score in the period. */
  avgScore: number;
  daysTracked: number;
  cards: WrappedCard[];
  shareText: string;
  /** ISO timestamp set when persisted as a snapshot (optional on fresh builds). */
  generatedAt?: string;
}
