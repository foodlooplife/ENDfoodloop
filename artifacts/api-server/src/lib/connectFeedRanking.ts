/**
 * Connect feed ranking.
 *
 * Pure, deterministic, DB-free scoring so the ranking rule itself is
 * unit-testable without spinning up the database. Callers resolve the raw
 * candidate facts (relationship sets, engagement counts, report counts,
 * Core-Engine pillar context) and pass them in here.
 *
 * Health-first ranking factors (each normalized to [0, 1] before weighting):
 *  - relationship — closeness to the viewer (self > friend > following > stranger)
 *  - relevance    — does the post's pillar match the viewer's weakest pillar /
 *                   main limiter (topBlocker) / main opportunity (topDriver)
 *                   from the real Core-Engine `ScoreResult`, or a recovery/
 *                   stress state? This is the "health-first" part: a post
 *                   about the pillar the viewer most needs right now outranks
 *                   an equally engaging post about an already-strong pillar.
 *  - quality      — has media / caption substance / organic engagement
 *  - freshness    — exponential recency decay (48h half-life)
 *  - safety       — penalty proportional to open report count on the post
 *
 * Diversity is applied as a post-processing pass over the sorted list so no
 * single author can occupy more than 2 consecutive slots.
 */

import type { PillarKey } from "@workspace/score-engine";

export interface ConnectFeedRankingContext {
  viewerId: string;
  friendIds: ReadonlySet<string>;
  followingIds: ReadonlySet<string>;
  /** From the viewer's latest real ScoreResult (computeScoreResultForDate). Null when no score data exists yet. */
  weakestPillar: PillarKey | null;
  mainLimiterPillar: PillarKey | null;
  mainOpportunityPillar: PillarKey | null;
  /** True when the viewer's recover pillar indicates a stressed/under-recovered state. */
  recoveryStressed: boolean;
  now: Date;
}

export interface ConnectFeedRankable {
  id: string;
  userId: string;
  pillar: string;
  createdAt: Date;
  likeCount: number;
  commentCount: number;
  reportCount: number;
  hasMedia: boolean;
  captionLength: number;
}

const WEIGHTS = {
  relationship: 0.3,
  relevance: 0.3,
  quality: 0.15,
  freshness: 0.25,
} as const;

const FRESHNESS_HALF_LIFE_HOURS = 48;

function relationshipScore(item: ConnectFeedRankable, ctx: ConnectFeedRankingContext): number {
  if (item.userId === ctx.viewerId) return 1;
  if (ctx.friendIds.has(item.userId)) return 0.8;
  if (ctx.followingIds.has(item.userId)) return 0.5;
  return 0.2;
}

function relevanceScore(item: ConnectFeedRankable, ctx: ConnectFeedRankingContext): number {
  const pillar = item.pillar as PillarKey;
  let relevance = 0.3;
  if (ctx.mainOpportunityPillar && pillar === ctx.mainOpportunityPillar) relevance = Math.max(relevance, 0.7);
  if (ctx.mainLimiterPillar && pillar === ctx.mainLimiterPillar) relevance = Math.max(relevance, 0.9);
  if (ctx.weakestPillar && pillar === ctx.weakestPillar) relevance = Math.max(relevance, 1);
  if (ctx.recoveryStressed && pillar === "recover") relevance = Math.max(relevance, 0.85);
  return relevance;
}

function qualityScore(item: ConnectFeedRankable): number {
  const mediaPart = item.hasMedia ? 0.4 : 0;
  const captionPart = item.captionLength > 0 ? 0.3 : 0;
  const engagementPart = Math.min(0.3, (item.likeCount + item.commentCount) / 20);
  return Math.min(1, mediaPart + captionPart + engagementPart);
}

function freshnessScore(item: ConnectFeedRankable, ctx: ConnectFeedRankingContext): number {
  const ageHours = Math.max(0, (ctx.now.getTime() - item.createdAt.getTime()) / 3_600_000);
  return Math.exp((-ageHours * Math.LN2) / FRESHNESS_HALF_LIFE_HOURS);
}

function safetyPenalty(item: ConnectFeedRankable): number {
  return Math.min(1, item.reportCount * 0.3);
}

/** The per-item deterministic ranking score, in [~-1, 1] (penalty can push below 0). */
export function scoreConnectFeedItem(
  item: ConnectFeedRankable,
  ctx: ConnectFeedRankingContext,
): number {
  const base =
    relationshipScore(item, ctx) * WEIGHTS.relationship +
    relevanceScore(item, ctx) * WEIGHTS.relevance +
    qualityScore(item) * WEIGHTS.quality +
    freshnessScore(item, ctx) * WEIGHTS.freshness;
  return base - safetyPenalty(item);
}

const MAX_CONSECUTIVE_SAME_AUTHOR = 2;

/**
 * Rank items by score (desc, tie-broken by recency), then apply a diversity
 * pass so no author appears more than MAX_CONSECUTIVE_SAME_AUTHOR times in a
 * row — pulling forward the next-best post from a different author when a
 * run would otherwise happen. Deterministic: stable for a given input.
 */
export function rankConnectFeedItems<T extends ConnectFeedRankable>(
  items: readonly T[],
  ctx: ConnectFeedRankingContext,
): T[] {
  const scored = items
    .map((item, index) => ({ item, index, score: scoreConnectFeedItem(item, ctx) }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const t = b.item.createdAt.getTime() - a.item.createdAt.getTime();
      if (t !== 0) return t;
      return a.index - b.index;
    });

  const result: T[] = [];
  const pool = scored.map((s) => s.item);
  let runAuthor: string | null = null;
  let runLength = 0;

  while (pool.length > 0) {
    let pickIdx = 0;
    if (runAuthor !== null && runLength >= MAX_CONSECUTIVE_SAME_AUTHOR) {
      const altIdx = pool.findIndex((p) => p.userId !== runAuthor);
      if (altIdx > 0) pickIdx = altIdx;
    }
    const [picked] = pool.splice(pickIdx, 1);
    result.push(picked);
    if (picked.userId === runAuthor) {
      runLength += 1;
    } else {
      runAuthor = picked.userId;
      runLength = 1;
    }
  }

  return result;
}
