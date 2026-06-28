// Connect-Feed — the privacy-first social layer on top of Loop-Match.
// Reactions are qualitative (never a single like, never a public count) and the
// "AI Activity Matching" reuses the deterministic loopMatch engine: it ranks
// existing groups + buddies by today's intensity band and limiting pillar. It
// never invents metrics. Strictly monochrome by design.

import {
  bandLabel,
  groupReason,
  intensityBand,
  rankBuddies,
  rankGroups,
} from "./loopMatch";
import type {
  Buddy,
  CommunityGroup,
  FeedPost,
  FeedReactionDef,
  FeedReactionId,
  ScoreResult,
  UserProfile,
} from "./types";

/** The four qualitative reactions. Monochrome — icon + word carry meaning. */
export const FEED_REACTIONS: FeedReactionDef[] = [
  { id: "stark", label: "Stark", icon: "zap" },
  { id: "inspiriert", label: "Inspiriert", icon: "star" },
  { id: "dabei", label: "Dabei", icon: "users" },
  { id: "respekt", label: "Respekt", icon: "award" },
];

export function reactionDef(id: FeedReactionId): FeedReactionDef {
  return FEED_REACTIONS.find((r) => r.id === id) ?? FEED_REACTIONS[0];
}

/**
 * Feed order: the user's own posts (newest first) on top, then the seeded demo
 * feed in its authored order. Deterministic — no toxic engagement ranking.
 */
export function orderedFeed(
  userPosts: FeedPost[],
  demoPosts: FeedPost[],
): FeedPost[] {
  const mine = [...userPosts].sort(
    (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0),
  );
  return [...mine, ...demoPosts];
}

/** Is this post bookable (routes into the existing booking flow)? */
export function isBookable(post: FeedPost): boolean {
  return post.kind === "partner" && !!post.partnerId;
}

// ---------- AI Activity Matching (reuses loopMatch, no new metrics) ----------

export interface ActivityMatch {
  id: string;
  kind: "group" | "buddy";
  title: string;
  subtitle: string; // activity / shared goal
  reason: string; // why it fits *today* (band + limiting pillar) or your goal
  meta: string; // schedule / distance + relative community participation
  partnerId?: string; // groups deep-link to their partner profile
}

/**
 * Suggest people & groups by today's intensity band + limiting pillar. Combines
 * the top-ranked groups (loopMatch.rankGroups) with the best buddy match
 * (loopMatch.rankBuddies), interleaved so the user always sees both a group and
 * a person. Privacy-first: only activity, schedule and relative participation
 * are exposed — never anyone's raw health values.
 */
export function buildActivityMatches(
  score: ScoreResult,
  groups: CommunityGroup[],
  buddies: Buddy[],
  profile?: UserProfile,
  limit = 3,
): ActivityMatch[] {
  const rankedGroups = rankGroups(groups, score);
  const rankedBuddies = rankBuddies(buddies, profile);

  const groupMatches: ActivityMatch[] = rankedGroups.map((g) => ({
    id: g.id,
    kind: "group",
    title: g.name,
    subtitle: `${g.kind} · ${g.category}`,
    reason: groupReason(g, score),
    meta: `${g.schedule} · ${g.communityMembers} aus deiner Community dabei`,
    partnerId: g.partnerId,
  }));

  const buddyMatches: ActivityMatch[] = rankedBuddies.map((b) => ({
    id: b.id,
    kind: "buddy",
    title: b.name,
    subtitle: b.sharedActivity,
    reason: b.matchReason,
    meta: `${b.distanceKm.toFixed(1)} km · ${b.level}`,
  }));

  // Interleave group, buddy, group, buddy … so both kinds always appear.
  const out: ActivityMatch[] = [];
  let gi = 0;
  let bi = 0;
  while (out.length < limit && (gi < groupMatches.length || bi < buddyMatches.length)) {
    if (out.length % 2 === 0 && gi < groupMatches.length) out.push(groupMatches[gi++]);
    else if (bi < buddyMatches.length) out.push(buddyMatches[bi++]);
    else if (gi < groupMatches.length) out.push(groupMatches[gi++]);
  }
  return out;
}

/** One-line summary of who the matches are tuned for ("…für deinen Recovery-Tag"). */
export function activityMatchSummary(score: ScoreResult): string {
  const band = intensityBand(score);
  const label = bandLabel(band);
  if (band === "recovery")
    return `Heute im ${label}-Modus — sanfte Gruppen & ruhige Partner:innen passen am besten.`;
  if (band === "easy")
    return `Heute im ${label}-Modus — lockere Einheiten und Aufbau-Partner:innen passen am besten.`;
  return `Heute im ${label}-Modus — fordernde Gruppen & ambitionierte Partner:innen passen am besten.`;
}
