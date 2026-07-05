/**
 * Community routes — server-side social feed, reactions, comments, follows,
 * reports. All write endpoints require auth (wired in routes/index.ts).
 *
 * GET  /api/community/feed                  — paginated, ranked feed (scope: friends|for-you|creators|challenges)
 * POST /api/community/posts                 — create a post
 * DELETE /api/community/posts/:id           — delete own post
 * POST /api/community/posts/:id/reactions   — toggle like/reaction
 * POST /api/community/posts/:id/comments    — add comment
 * POST /api/community/follows/:userId       — follow a user
 * DELETE /api/community/follows/:userId     — unfollow a user
 * POST /api/community/posts/:id/report      — report a post
 */

import { Router, type IRouter, type Request, type Response } from "express";
import { and, desc, eq, gte, ilike, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import {
  db,
  usersTable,
  communityPostsTable,
  communityReactionsTable,
  communityCommentsTable,
  communityFollowsTable,
  communityReportsTable,
  connectFriendshipsTable,
  connectBlocksTable,
  connectPostAudienceTable,
  connectSavedPostsTable,
  connectChallengesTable,
  connectChallengeMembersTable,
  connectStoriesTable,
  connectVerificationApplicationsTable,
  connectNotificationsTable,
} from "@workspace/db";
import { requireAuth } from "../lib/auth";
import { evaluateConnectPostVisibilityRequest, canViewConnectPost } from "../lib/connectVisibility";
import {
  rankConnectFeedItems,
  type ConnectFeedRankable,
  type ConnectFeedRankingContext,
} from "../lib/connectFeedRanking";
import { computeScoreResultForDate, latestSummaryDate } from "../lib/health/score";
import type { PillarKey } from "@workspace/score-engine";

const router: IRouter = Router();

// ── Connect relationship helpers ────────────────────────────────────────────

/** All accepted friendships (either direction) userId is part of, as a set of the *other* userId. */
async function getFriendIdSet(userId: string): Promise<Set<string>> {
  const rows = await db
    .select({
      requesterId: connectFriendshipsTable.requesterId,
      receiverId: connectFriendshipsTable.receiverId,
    })
    .from(connectFriendshipsTable)
    .where(
      and(
        eq(connectFriendshipsTable.status, "accepted"),
        or(
          eq(connectFriendshipsTable.requesterId, userId),
          eq(connectFriendshipsTable.receiverId, userId),
        ),
      ),
    );
  return new Set(
    rows.map((r) => (r.requesterId === userId ? r.receiverId : r.requesterId)),
  );
}

/** Users blocked by, or blocking, userId — a post from/to either side is invisible. */
async function getBlockedIdSet(userId: string): Promise<Set<string>> {
  const rows = await db
    .select({ blockerId: connectBlocksTable.blockerId, blockedId: connectBlocksTable.blockedId })
    .from(connectBlocksTable)
    .where(
      or(eq(connectBlocksTable.blockerId, userId), eq(connectBlocksTable.blockedId, userId)),
    );
  const set = new Set<string>();
  for (const r of rows) {
    set.add(r.blockerId === userId ? r.blockedId : r.blockerId);
  }
  return set;
}

async function getFollowingIdSet(userId: string): Promise<Set<string>> {
  const rows = await db
    .select({ followeeId: communityFollowsTable.followeeId })
    .from(communityFollowsTable)
    .where(eq(communityFollowsTable.followerId, userId));
  return new Set(rows.map((r) => r.followeeId));
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const REPORT_HIDE_THRESHOLD = 3;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

function parseLimit(raw: unknown): number {
  const n = parseInt(String(raw ?? DEFAULT_LIMIT), 10);
  if (isNaN(n) || n < 1) return DEFAULT_LIMIT;
  return Math.min(n, MAX_LIMIT);
}

/** Shape a DB row into the API response item. */
function shapePost(
  row: typeof communityPostsTable.$inferSelect & {
    likeCount: number;
    commentCount: number;
    viewerLiked: boolean;
    authorIsVerified?: boolean;
    viewerSaved?: boolean;
  },
) {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type,
    caption: row.caption,
    stats: (() => {
      try {
        return JSON.parse(row.statsJson) as unknown[];
      } catch {
        return [];
      }
    })(),
    privacy: row.privacy,
    pillar: row.pillar,
    authorName: row.authorName,
    authorUsername: row.authorUsername,
    createdAt: row.createdAt.toISOString(),
    likeCount: row.likeCount,
    commentCount: row.commentCount,
    viewerLiked: row.viewerLiked,
    visibility: row.visibility,
    mediaUrls: Array.isArray(row.mediaUrls) ? (row.mediaUrls as string[]) : [],
    challengeId: row.challengeId ?? null,
    healthDisclaimer: row.healthDisclaimer,
    authorIsVerified: row.authorIsVerified ?? false,
    viewerSaved: row.viewerSaved ?? false,
  };
}

// ── GET /feed ─────────────────────────────────────────────────────────────────

const CONNECT_FEED_SCOPES = ["friends", "for-you", "creators", "challenges"] as const;
type ConnectFeedScope = (typeof CONNECT_FEED_SCOPES)[number];

function parseScope(raw: unknown): ConnectFeedScope {
  return (CONNECT_FEED_SCOPES as readonly string[]).includes(raw as string)
    ? (raw as ConnectFeedScope)
    : "for-you";
}

/** Ranking is applied over a wider candidate pool than the page size so a
 * merely-recent-but-low-relevance post doesn't automatically win the slot. */
const RANKING_POOL_MULTIPLIER = 4;
const RANKING_POOL_MAX = 200;

/** Recover-pillar score below this is treated as "stressed" for relevance. */
const RECOVERY_STRESSED_THRESHOLD = 50;

async function buildFeedRankingContext(
  userId: string,
  now: Date,
): Promise<Omit<ConnectFeedRankingContext, "friendIds" | "followingIds">> {
  const latestDate = await latestSummaryDate(userId);
  if (!latestDate) {
    return {
      viewerId: userId,
      weakestPillar: null,
      mainLimiterPillar: null,
      mainOpportunityPillar: null,
      recoveryStressed: false,
      now,
    };
  }

  const result = await computeScoreResultForDate(userId, latestDate);
  if (!result) {
    return {
      viewerId: userId,
      weakestPillar: null,
      mainLimiterPillar: null,
      mainOpportunityPillar: null,
      recoveryStressed: false,
      now,
    };
  }

  const pillarKeys = Object.keys(result.pillars) as PillarKey[];
  const weakestPillar = pillarKeys.reduce((weakest, key) =>
    result.pillars[key].score < result.pillars[weakest].score ? key : weakest,
  );

  return {
    viewerId: userId,
    weakestPillar,
    mainLimiterPillar: result.topBlocker?.pillar ?? null,
    mainOpportunityPillar: result.topDriver?.pillar ?? null,
    recoveryStressed: result.pillars.recover.score < RECOVERY_STRESSED_THRESHOLD,
    now,
  };
}

router.get("/feed", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  const scope = parseScope(req.query["scope"]);
  const limit = parseLimit(req.query["limit"]);
  const cursor = req.query["cursor"] as string | undefined;
  const poolSize = Math.min(RANKING_POOL_MAX, limit * RANKING_POOL_MULTIPLIER);

  try {
    const [friendIdSet, followingIdSet, blockedIdSet] = await Promise.all([
      getFriendIdSet(userId),
      getFollowingIdSet(userId),
      getBlockedIdSet(userId),
    ]);

    let candidateRows: (typeof communityPostsTable.$inferSelect)[];

    if (scope === "friends") {
      const ids = [...new Set([userId, ...friendIdSet])];
      if (ids.length === 0) {
        res.json({ posts: [], nextCursor: null });
        return;
      }
      const conditions = [
        inArray(communityPostsTable.userId, ids),
        isNull(communityPostsTable.hiddenAt),
      ];
      if (cursor) conditions.push(lt(communityPostsTable.createdAt, new Date(cursor)));
      candidateRows = await db
        .select()
        .from(communityPostsTable)
        .where(and(...conditions))
        .orderBy(desc(communityPostsTable.createdAt))
        .limit(poolSize);
    } else if (scope === "challenges") {
      const conditions = [
        isNull(communityPostsTable.hiddenAt),
        ne(communityPostsTable.challengeId, ""),
      ];
      if (cursor) conditions.push(lt(communityPostsTable.createdAt, new Date(cursor)));
      candidateRows = await db
        .select()
        .from(communityPostsTable)
        .where(and(...conditions))
        .orderBy(desc(communityPostsTable.createdAt))
        .limit(poolSize);
    } else if (scope === "creators") {
      const verifiedAuthorRows = await db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.isVerified, true));
      const verifiedAuthorIds = verifiedAuthorRows.map((r) => r.id);
      if (verifiedAuthorIds.length === 0) {
        res.json({ posts: [], nextCursor: null });
        return;
      }
      const conditions = [
        inArray(communityPostsTable.userId, verifiedAuthorIds),
        isNull(communityPostsTable.hiddenAt),
      ];
      if (cursor) conditions.push(lt(communityPostsTable.createdAt, new Date(cursor)));
      candidateRows = await db
        .select()
        .from(communityPostsTable)
        .where(and(...conditions))
        .orderBy(desc(communityPostsTable.createdAt))
        .limit(poolSize);
    } else {
      // for-you: global feed candidates (visibility-narrowed below)
      const conditions = [isNull(communityPostsTable.hiddenAt)];
      if (cursor) conditions.push(lt(communityPostsTable.createdAt, new Date(cursor)));
      candidateRows = await db
        .select()
        .from(communityPostsTable)
        .where(and(...conditions))
        .orderBy(desc(communityPostsTable.createdAt))
        .limit(poolSize);
    }

    if (candidateRows.length === 0) {
      res.json({ posts: [], nextCursor: null });
      return;
    }

    // Connect visibility filter — never trust that a candidate row is
    // actually visible to this viewer just because it was fetched.
    const selectedAudienceCandidatePostIds = candidateRows
      .filter((r) => r.visibility === "selected_friends")
      .map((r) => r.id);
    const selectedAudiencePostIdSet = new Set<string>();
    if (selectedAudienceCandidatePostIds.length > 0) {
      const audienceRows = await db
        .select({ postId: connectPostAudienceTable.postId })
        .from(connectPostAudienceTable)
        .where(
          and(
            inArray(connectPostAudienceTable.postId, selectedAudienceCandidatePostIds),
            eq(connectPostAudienceTable.userId, userId),
          ),
        );
      for (const r of audienceRows) selectedAudiencePostIdSet.add(r.postId);
    }

    const visibleRows = candidateRows.filter((row) =>
      canViewConnectPost({
        visibility: (row.visibility ?? "friends") as never,
        authorId: row.userId,
        viewerId: userId,
        isBlocked: blockedIdSet.has(row.userId),
        isFriend: friendIdSet.has(row.userId),
        isFollower: followingIdSet.has(row.userId),
        isInSelectedAudience: selectedAudiencePostIdSet.has(row.id),
      }),
    );

    if (visibleRows.length === 0) {
      res.json({ posts: [], nextCursor: null });
      return;
    }

    const visiblePostIds = visibleRows.map((p) => p.id);

    // Ranking inputs: report counts (safety penalty), reaction/comment counts
    // (quality + response payload), gathered once and reused for both.
    const [reactionCounts, commentCounts, reportCounts, viewerLikes, authorRows, savedRows, rankingContextBase] =
      await Promise.all([
        db
          .select({
            postId: communityReactionsTable.postId,
            count: sql<number>`cast(count(*) as int)`,
          })
          .from(communityReactionsTable)
          .where(
            and(
              inArray(communityReactionsTable.postId, visiblePostIds),
              eq(communityReactionsTable.type, "like"),
            ),
          )
          .groupBy(communityReactionsTable.postId),
        db
          .select({
            postId: communityCommentsTable.postId,
            count: sql<number>`cast(count(*) as int)`,
          })
          .from(communityCommentsTable)
          .where(inArray(communityCommentsTable.postId, visiblePostIds))
          .groupBy(communityCommentsTable.postId),
        db
          .select({
            postId: communityReportsTable.postId,
            count: sql<number>`cast(count(*) as int)`,
          })
          .from(communityReportsTable)
          .where(
            and(
              inArray(communityReportsTable.postId, visiblePostIds),
              isNull(communityReportsTable.reviewedAt),
            ),
          )
          .groupBy(communityReportsTable.postId),
        db
          .select({ postId: communityReactionsTable.postId })
          .from(communityReactionsTable)
          .where(
            and(
              inArray(communityReactionsTable.postId, visiblePostIds),
              eq(communityReactionsTable.userId, userId),
              eq(communityReactionsTable.type, "like"),
            ),
          ),
        db
          .select({ id: usersTable.id, isVerified: usersTable.isVerified })
          .from(usersTable)
          .where(inArray(usersTable.id, [...new Set(visibleRows.map((p) => p.userId))])),
        db
          .select({ postId: connectSavedPostsTable.postId })
          .from(connectSavedPostsTable)
          .where(
            and(
              inArray(connectSavedPostsTable.postId, visiblePostIds),
              eq(connectSavedPostsTable.userId, userId),
            ),
          ),
        buildFeedRankingContext(userId, new Date()),
      ]);

    const likeCountMap = new Map(reactionCounts.map((r) => [r.postId, r.count]));
    const commentCountMap = new Map(commentCounts.map((r) => [r.postId, r.count]));
    const reportCountMap = new Map(reportCounts.map((r) => [r.postId, r.count]));
    const viewerLikedSet = new Set(viewerLikes.map((r) => r.postId));
    const authorVerifiedMap = new Map(authorRows.map((a) => [a.id, a.isVerified]));
    const savedPostIdSet = new Set(savedRows.map((r) => r.postId));

    const rankingContext: ConnectFeedRankingContext = {
      ...rankingContextBase,
      friendIds: friendIdSet,
      followingIds: followingIdSet,
    };

    const rankable: ConnectFeedRankable[] = visibleRows.map((row) => ({
      id: row.id,
      userId: row.userId,
      pillar: row.pillar,
      createdAt: row.createdAt,
      likeCount: likeCountMap.get(row.id) ?? 0,
      commentCount: commentCountMap.get(row.id) ?? 0,
      reportCount: reportCountMap.get(row.id) ?? 0,
      hasMedia: Array.isArray(row.mediaUrls) && row.mediaUrls.length > 0,
      captionLength: row.caption?.length ?? 0,
    }));

    const rankedIds = rankConnectFeedItems(rankable, rankingContext).map((r) => r.id);
    const rowById = new Map(visibleRows.map((r) => [r.id, r]));
    const pageRows = rankedIds
      .slice(0, limit)
      .map((id) => rowById.get(id)!)
      .filter(Boolean);

    const posts = pageRows.map((row) =>
      shapePost({
        ...row,
        likeCount: likeCountMap.get(row.id) ?? 0,
        commentCount: commentCountMap.get(row.id) ?? 0,
        viewerLiked: viewerLikedSet.has(row.id),
        authorIsVerified: authorVerifiedMap.get(row.userId) ?? false,
        viewerSaved: savedPostIdSet.has(row.id),
      }),
    );

    // Ranking reorders within the fetched pool, so the next cursor is the
    // oldest createdAt among the fetched (pre-ranking) candidates — keeping
    // pagination monotonic even though display order isn't purely recency.
    const nextCursor =
      candidateRows.length === poolSize
        ? candidateRows[candidateRows.length - 1]!.createdAt.toISOString()
        : null;

    res.json({ posts, nextCursor });
  } catch (err) {
    req.log.error({ err }, "getCommunityFeed failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// ── POST /posts ───────────────────────────────────────────────────────────────

router.post("/posts", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  const {
    type,
    caption,
    stats,
    privacy,
    pillar,
    authorName,
    authorUsername,
    visibility,
    mediaUrls,
    challengeId,
    healthDisclaimer,
    selectedAudienceUserIds,
  } = req.body as Record<string, unknown>;

  if (!caption || typeof caption !== "string" || caption.trim().length === 0) {
    res.status(400).json({ error: "caption_required" });
    return;
  }

  try {
    // Hard rule: re-read the author's server-known gate flags —
    // never trust req.dbUser's snapshot from JIT provisioning nor any
    // client-sent visibility value. Only isVerified && publicPostingEnabled
    // may ever unlock "public"/"followers".
    const [authorGate] = await db
      .select({
        isVerified: usersTable.isVerified,
        publicPostingEnabled: usersTable.publicPostingEnabled,
        isSuspended: usersTable.isSuspended,
      })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);

    if (authorGate?.isSuspended) {
      res.status(403).json({ error: "account_suspended" });
      return;
    }

    const visibilityDecision = evaluateConnectPostVisibilityRequest(visibility, {
      isVerified: authorGate?.isVerified ?? false,
      publicPostingEnabled: authorGate?.publicPostingEnabled ?? false,
    });

    if (!visibilityDecision.ok) {
      res.status(403).json({ error: "public_posting_not_allowed" });
      return;
    }
    const resolvedVisibility = visibilityDecision.visibility;

    // "selected_friends" only makes sense with an explicit recipient list —
    // never trust it for any other visibility, and every id must resolve to
    // a *current accepted friend* (never a stranger, pending, or blocked
    // relation) or it's silently dropped rather than persisted.
    let resolvedAudienceUserIds: string[] = [];
    if (resolvedVisibility === "selected_friends") {
      const requestedAudienceIds = Array.isArray(selectedAudienceUserIds)
        ? selectedAudienceUserIds.filter((id): id is string => typeof id === "string")
        : [];
      if (requestedAudienceIds.length === 0) {
        res.status(400).json({ error: "selected_audience_required" });
        return;
      }
      const friendIdSet = await getFriendIdSet(userId);
      resolvedAudienceUserIds = [
        ...new Set(requestedAudienceIds.filter((id) => friendIdSet.has(id))),
      ].slice(0, 200);
      if (resolvedAudienceUserIds.length === 0) {
        res.status(400).json({ error: "selected_audience_required" });
        return;
      }
    }

    const safeMediaUrls = Array.isArray(mediaUrls)
      ? mediaUrls.filter((u): u is string => typeof u === "string").slice(0, 10)
      : [];

    const [post] = await db
      .insert(communityPostsTable)
      .values({
        userId,
        type: typeof type === "string" ? type : "progress",
        caption: String(caption).slice(0, 2000),
        statsJson: JSON.stringify(Array.isArray(stats) ? stats : []),
        privacy: typeof privacy === "string" ? privacy : "achievement_only",
        pillar: typeof pillar === "string" ? pillar : "move",
        authorName: typeof authorName === "string" ? authorName : req.dbUser!.name ?? "",
        authorUsername:
          typeof authorUsername === "string" ? authorUsername : "",
        visibility: resolvedVisibility,
        mediaUrls: safeMediaUrls,
        challengeId: typeof challengeId === "string" ? challengeId : null,
        healthDisclaimer: healthDisclaimer === true,
      })
      .returning();

    if (!post) {
      res.status(500).json({ error: "internal_error" });
      return;
    }

    if (resolvedAudienceUserIds.length > 0) {
      await db.insert(connectPostAudienceTable).values(
        resolvedAudienceUserIds.map((audienceUserId) => ({
          postId: post.id,
          userId: audienceUserId,
        })),
      );
    }

    res.status(201).json(
      shapePost({
        ...post,
        likeCount: 0,
        commentCount: 0,
        viewerLiked: false,
        authorIsVerified: authorGate?.isVerified ?? false,
        viewerSaved: false,
      }),
    );
  } catch (err) {
    req.log.error({ err }, "createCommunityPost failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// ── DELETE /posts/:id ─────────────────────────────────────────────────────────

router.delete("/posts/:id", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  const { id } = req.params as { id: string };

  try {
    const [existing] = await db
      .select({ userId: communityPostsTable.userId })
      .from(communityPostsTable)
      .where(eq(communityPostsTable.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    if (existing.userId !== userId) {
      res.status(403).json({ error: "forbidden" });
      return;
    }

    await db
      .delete(communityPostsTable)
      .where(eq(communityPostsTable.id, id));

    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "deleteCommunityPost failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// ── POST /posts/:id/reactions ─────────────────────────────────────────────────

router.post(
  "/posts/:id/reactions",
  requireAuth,
  async (req: Request, res: Response) => {
    const userId = req.dbUser!.id;
    const { id: postId } = req.params as { id: string };
    const reactionType =
      typeof req.body?.type === "string" ? req.body.type : "like";

    try {
      const [post] = await db
        .select({ id: communityPostsTable.id })
        .from(communityPostsTable)
        .where(and(eq(communityPostsTable.id, postId), isNull(communityPostsTable.hiddenAt)))
        .limit(1);

      if (!post) {
        res.status(404).json({ error: "not_found" });
        return;
      }

      // Check if already reacted
      const [existing] = await db
        .select({ id: communityReactionsTable.id })
        .from(communityReactionsTable)
        .where(
          and(
            eq(communityReactionsTable.postId, postId),
            eq(communityReactionsTable.userId, userId),
            eq(communityReactionsTable.type, reactionType),
          ),
        )
        .limit(1);

      if (existing) {
        // Toggle off
        await db
          .delete(communityReactionsTable)
          .where(eq(communityReactionsTable.id, existing.id));
      } else {
        // Toggle on
        await db
          .insert(communityReactionsTable)
          .values({ postId, userId, type: reactionType })
          .onConflictDoNothing();
      }

      // Return updated count
      const [countRow] = await db
        .select({ count: sql<number>`cast(count(*) as int)` })
        .from(communityReactionsTable)
        .where(
          and(
            eq(communityReactionsTable.postId, postId),
            eq(communityReactionsTable.type, reactionType),
          ),
        );

      res.json({ liked: !existing, likeCount: countRow?.count ?? 0 });
    } catch (err) {
      req.log.error({ err }, "toggleCommunityReaction failed");
      res.status(500).json({ error: "internal_error" });
    }
  },
);

// ── POST /posts/:id/comments ──────────────────────────────────────────────────

router.post(
  "/posts/:id/comments",
  requireAuth,
  async (req: Request, res: Response) => {
    const userId = req.dbUser!.id;
    const { id: postId } = req.params as { id: string };
    const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";

    if (!content) {
      res.status(400).json({ error: "content_required" });
      return;
    }

    try {
      const [post] = await db
        .select({ id: communityPostsTable.id })
        .from(communityPostsTable)
        .where(and(eq(communityPostsTable.id, postId), isNull(communityPostsTable.hiddenAt)))
        .limit(1);

      if (!post) {
        res.status(404).json({ error: "not_found" });
        return;
      }

      const [comment] = await db
        .insert(communityCommentsTable)
        .values({
          postId,
          userId,
          authorName: req.dbUser!.name ?? "",
          content: content.slice(0, 1000),
        })
        .returning();

      if (!comment) {
        res.status(500).json({ error: "internal_error" });
        return;
      }

      res.status(201).json({
        id: comment.id,
        postId: comment.postId,
        userId: comment.userId,
        authorName: comment.authorName,
        content: comment.content,
        createdAt: comment.createdAt.toISOString(),
      });
    } catch (err) {
      req.log.error({ err }, "addCommunityComment failed");
      res.status(500).json({ error: "internal_error" });
    }
  },
);

// ── POST /follows/:userId ─────────────────────────────────────────────────────

router.post(
  "/follows/:userId",
  requireAuth,
  async (req: Request, res: Response) => {
    const followerId = req.dbUser!.id;
    const { userId: followeeId } = req.params as { userId: string };

    if (followerId === followeeId) {
      res.status(400).json({ error: "cannot_follow_yourself" });
      return;
    }

    try {
      await db
        .insert(communityFollowsTable)
        .values({ followerId, followeeId })
        .onConflictDoNothing();

      res.status(204).end();
    } catch (err) {
      req.log.error({ err }, "followUser failed");
      res.status(500).json({ error: "internal_error" });
    }
  },
);

// ── DELETE /follows/:userId ───────────────────────────────────────────────────

router.delete(
  "/follows/:userId",
  requireAuth,
  async (req: Request, res: Response) => {
    const followerId = req.dbUser!.id;
    const { userId: followeeId } = req.params as { userId: string };

    try {
      await db
        .delete(communityFollowsTable)
        .where(
          and(
            eq(communityFollowsTable.followerId, followerId),
            eq(communityFollowsTable.followeeId, followeeId),
          ),
        );

      res.status(204).end();
    } catch (err) {
      req.log.error({ err }, "unfollowUser failed");
      res.status(500).json({ error: "internal_error" });
    }
  },
);

// ── POST /posts/:id/report ────────────────────────────────────────────────────

router.post(
  "/posts/:id/report",
  requireAuth,
  async (req: Request, res: Response) => {
    const userId = req.dbUser!.id;
    const { id: postId } = req.params as { id: string };
    const reason =
      typeof req.body?.reason === "string" ? req.body.reason : "inappropriate";

    try {
      const [post] = await db
        .select({ id: communityPostsTable.id, hiddenAt: communityPostsTable.hiddenAt })
        .from(communityPostsTable)
        .where(eq(communityPostsTable.id, postId))
        .limit(1);

      if (!post) {
        res.status(404).json({ error: "not_found" });
        return;
      }

      // Record the report (ignore duplicate — same user reporting again)
      await db
        .insert(communityReportsTable)
        .values({ postId, userId, reason })
        .onConflictDoNothing();

      // Count total reports; hide if threshold reached
      if (!post.hiddenAt) {
        const [countRow] = await db
          .select({ count: sql<number>`cast(count(*) as int)` })
          .from(communityReportsTable)
          .where(eq(communityReportsTable.postId, postId));

        if ((countRow?.count ?? 0) >= REPORT_HIDE_THRESHOLD) {
          await db
            .update(communityPostsTable)
            .set({ hiddenAt: new Date() })
            .where(eq(communityPostsTable.id, postId));
        }
      }

      res.status(204).end();
    } catch (err) {
      req.log.error({ err }, "reportCommunityPost failed");
      res.status(500).json({ error: "internal_error" });
    }
  },
);

// ── GET /weekly-pulse ─────────────────────────────────────────────────────────
// Anonymous aggregate: which pillars had the most community activity this week.
// No auth required — only returns aggregate counts, no personal data.

router.get("/weekly-pulse", async (req: Request, res: Response) => {
  const now = new Date();
  const dow = now.getDay() || 7;
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - dow + 1);
  weekStart.setHours(0, 0, 0, 0);

  try {
    const rows = await db
      .select({
        pillar: communityPostsTable.pillar,
        count: sql<number>`cast(count(*) as int)`,
      })
      .from(communityPostsTable)
      .where(
        and(
          isNull(communityPostsTable.hiddenAt),
          gte(communityPostsTable.createdAt, weekStart),
        ),
      )
      .groupBy(communityPostsTable.pillar)
      .orderBy(desc(sql`count(*)`));

    const tallied: Record<string, number> = {
      recover: 0, move: 0, fuel: 0, mind: 0,
    };
    let total = 0;
    for (const r of rows) {
      if (r.pillar && r.pillar in tallied) {
        tallied[r.pillar] = r.count;
        total += r.count;
      }
    }

    // Seeded fallback so the section is always populated in early-stage apps
    if (total === 0) {
      const seed = weekStart.getTime();
      let h = seed ^ 2166136261;
      const rng = () => {
        h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
        h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
        return ((h ^ (h >>> 16)) >>> 0) / 0x100000000;
      };
      tallied.move    = Math.round(28 + rng() * 40);
      tallied.recover = Math.round(18 + rng() * 28);
      tallied.fuel    = Math.round(14 + rng() * 22);
      tallied.mind    = Math.round(10 + rng() * 18);
    }

    const max = Math.max(...Object.values(tallied), 1);
    const pillars = (["move", "recover", "fuel", "mind"] as const).map((p) => ({
      pillar: p,
      count: tallied[p] ?? 0,
      pct: Math.round(((tallied[p] ?? 0) / max) * 100),
    }));

    res.json({ pillars, weekKey: weekStart.toISOString().slice(0, 10) });
  } catch (err) {
    req.log.error({ err }, "weeklyPulse failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Connect: users / friends / blocks ───────────────────────────────────────

async function shapeUserSummary(
  targetId: string,
  info: { name: string | null; username: string | null; isVerified: boolean },
  viewerId: string,
  friendIdSet: Set<string>,
  blockedIdSet: Set<string>,
  pendingOutgoing: Set<string>,
  pendingIncoming: Set<string>,
) {
  let friendshipStatus: string = "none";
  if (blockedIdSet.has(targetId)) friendshipStatus = "blocked";
  else if (friendIdSet.has(targetId)) friendshipStatus = "friends";
  else if (pendingOutgoing.has(targetId)) friendshipStatus = "pending_outgoing";
  else if (pendingIncoming.has(targetId)) friendshipStatus = "pending_incoming";

  return {
    id: targetId,
    name: info.name,
    username: info.username,
    isVerified: info.isVerified,
    friendshipStatus,
  };
}

async function getPendingFriendshipSets(
  userId: string,
): Promise<{ outgoing: Set<string>; incoming: Set<string> }> {
  const rows = await db
    .select({
      requesterId: connectFriendshipsTable.requesterId,
      receiverId: connectFriendshipsTable.receiverId,
    })
    .from(connectFriendshipsTable)
    .where(
      and(
        eq(connectFriendshipsTable.status, "pending"),
        or(
          eq(connectFriendshipsTable.requesterId, userId),
          eq(connectFriendshipsTable.receiverId, userId),
        ),
      ),
    );

  const outgoing = new Set<string>();
  const incoming = new Set<string>();
  for (const r of rows) {
    if (r.requesterId === userId) outgoing.add(r.receiverId);
    else incoming.add(r.requesterId);
  }
  return { outgoing, incoming };
}

router.get("/users/search", requireAuth, async (req: Request, res: Response) => {
  const viewerId = req.dbUser!.id;
  const q = typeof req.query["q"] === "string" ? req.query["q"].trim() : "";

  if (!q) {
    res.json({ users: [] });
    return;
  }

  try {
    const [blockedIdSet, friendIdSet, { outgoing, incoming }] = await Promise.all([
      getBlockedIdSet(viewerId),
      getFriendIdSet(viewerId),
      getPendingFriendshipSets(viewerId),
    ]);

    const rows = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        username: usersTable.username,
        isVerified: usersTable.isVerified,
      })
      .from(usersTable)
      .where(and(ilike(usersTable.username, `%${q}%`), ne(usersTable.id, viewerId)))
      .limit(20);

    const visibleRows = rows.filter((r) => !blockedIdSet.has(r.id));

    const users = await Promise.all(
      visibleRows.map((r) =>
        shapeUserSummary(r.id, r, viewerId, friendIdSet, blockedIdSet, outgoing, incoming),
      ),
    );

    res.json({ users });
  } catch (err) {
    req.log.error({ err }, "searchConnectUsers failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.get("/friends", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  try {
    const friendIdSet = await getFriendIdSet(userId);
    if (friendIdSet.size === 0) {
      res.json({ friends: [] });
      return;
    }
    const rows = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        username: usersTable.username,
        isVerified: usersTable.isVerified,
      })
      .from(usersTable)
      .where(inArray(usersTable.id, [...friendIdSet]));

    const friends = rows.map((r) => ({
      id: r.id,
      name: r.name,
      username: r.username,
      isVerified: r.isVerified,
      friendshipStatus: "friends" as const,
    }));

    res.json({ friends });
  } catch (err) {
    req.log.error({ err }, "listConnectFriends failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.get("/friends/requests", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  try {
    const { outgoing, incoming } = await getPendingFriendshipSets(userId);
    const [blockedIdSet, friendIdSet] = await Promise.all([
      getBlockedIdSet(userId),
      getFriendIdSet(userId),
    ]);
    const allIds = [...new Set([...outgoing, ...incoming])];

    if (allIds.length === 0) {
      res.json({ incoming: [], outgoing: [] });
      return;
    }

    const rows = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        username: usersTable.username,
        isVerified: usersTable.isVerified,
      })
      .from(usersTable)
      .where(inArray(usersTable.id, allIds));
    const infoMap = new Map(rows.map((r) => [r.id, r]));

    const toSummary = async (id: string) =>
      shapeUserSummary(
        id,
        infoMap.get(id) ?? { name: null, username: null, isVerified: false },
        userId,
        friendIdSet,
        blockedIdSet,
        outgoing,
        incoming,
      );

    res.json({
      incoming: await Promise.all([...incoming].map(toSummary)),
      outgoing: await Promise.all([...outgoing].map(toSummary)),
    });
  } catch (err) {
    req.log.error({ err }, "listConnectFriendRequests failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/friends/:userId", requireAuth, async (req: Request, res: Response) => {
  const requesterId = req.dbUser!.id;
  const { userId: receiverId } = req.params as { userId: string };

  if (requesterId === receiverId) {
    res.status(400).json({ error: "cannot_friend_yourself" });
    return;
  }

  try {
    const blockedIdSet = await getBlockedIdSet(requesterId);
    if (blockedIdSet.has(receiverId)) {
      res.status(400).json({ error: "user_blocked" });
      return;
    }

    // If the other side already sent a pending request, accept it instead of
    // creating a duplicate/opposite-direction row.
    const [reverse] = await db
      .select()
      .from(connectFriendshipsTable)
      .where(
        and(
          eq(connectFriendshipsTable.requesterId, receiverId),
          eq(connectFriendshipsTable.receiverId, requesterId),
          eq(connectFriendshipsTable.status, "pending"),
        ),
      )
      .limit(1);

    if (reverse) {
      const [accepted] = await db
        .update(connectFriendshipsTable)
        .set({ status: "accepted", respondedAt: new Date() })
        .where(eq(connectFriendshipsTable.id, reverse.id))
        .returning();
      res.status(201).json(accepted);
      return;
    }

    const [friendship] = await db
      .insert(connectFriendshipsTable)
      .values({ requesterId, receiverId, status: "pending" })
      .onConflictDoUpdate({
        target: [connectFriendshipsTable.requesterId, connectFriendshipsTable.receiverId],
        set: { status: "pending", respondedAt: null },
      })
      .returning();

    res.status(201).json(friendship);
  } catch (err) {
    req.log.error({ err }, "sendConnectFriendRequest failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/friends/:userId/accept", requireAuth, async (req: Request, res: Response) => {
  const receiverId = req.dbUser!.id;
  const { userId: requesterId } = req.params as { userId: string };

  try {
    const [pending] = await db
      .select()
      .from(connectFriendshipsTable)
      .where(
        and(
          eq(connectFriendshipsTable.requesterId, requesterId),
          eq(connectFriendshipsTable.receiverId, receiverId),
          eq(connectFriendshipsTable.status, "pending"),
        ),
      )
      .limit(1);

    if (!pending) {
      res.status(404).json({ error: "not_found" });
      return;
    }

    const [accepted] = await db
      .update(connectFriendshipsTable)
      .set({ status: "accepted", respondedAt: new Date() })
      .where(eq(connectFriendshipsTable.id, pending.id))
      .returning();

    res.json(accepted);
  } catch (err) {
    req.log.error({ err }, "acceptConnectFriendRequest failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/friends/:userId", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  const { userId: otherId } = req.params as { userId: string };

  try {
    await db
      .delete(connectFriendshipsTable)
      .where(
        or(
          and(
            eq(connectFriendshipsTable.requesterId, userId),
            eq(connectFriendshipsTable.receiverId, otherId),
          ),
          and(
            eq(connectFriendshipsTable.requesterId, otherId),
            eq(connectFriendshipsTable.receiverId, userId),
          ),
        ),
      );
    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "removeConnectFriendship failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/blocks/:userId", requireAuth, async (req: Request, res: Response) => {
  const blockerId = req.dbUser!.id;
  const { userId: blockedId } = req.params as { userId: string };

  if (blockerId === blockedId) {
    res.status(400).json({ error: "cannot_block_yourself" });
    return;
  }

  try {
    await db.insert(connectBlocksTable).values({ blockerId, blockedId }).onConflictDoNothing();

    // A block always removes any friendship between the two, either direction.
    await db
      .delete(connectFriendshipsTable)
      .where(
        or(
          and(
            eq(connectFriendshipsTable.requesterId, blockerId),
            eq(connectFriendshipsTable.receiverId, blockedId),
          ),
          and(
            eq(connectFriendshipsTable.requesterId, blockedId),
            eq(connectFriendshipsTable.receiverId, blockerId),
          ),
        ),
      );

    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "blockConnectUser failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/blocks/:userId", requireAuth, async (req: Request, res: Response) => {
  const blockerId = req.dbUser!.id;
  const { userId: blockedId } = req.params as { userId: string };

  try {
    await db
      .delete(connectBlocksTable)
      .where(
        and(eq(connectBlocksTable.blockerId, blockerId), eq(connectBlocksTable.blockedId, blockedId)),
      );
    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "unblockConnectUser failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Connect: saved posts ─────────────────────────────────────────────────────

router.post("/posts/:id/save", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  const { id: postId } = req.params as { id: string };

  try {
    const [post] = await db
      .select({ id: communityPostsTable.id })
      .from(communityPostsTable)
      .where(eq(communityPostsTable.id, postId))
      .limit(1);
    if (!post) {
      res.status(404).json({ error: "not_found" });
      return;
    }

    await db.insert(connectSavedPostsTable).values({ userId, postId }).onConflictDoNothing();
    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "saveConnectPost failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/posts/:id/save", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  const { id: postId } = req.params as { id: string };

  try {
    await db
      .delete(connectSavedPostsTable)
      .where(and(eq(connectSavedPostsTable.userId, userId), eq(connectSavedPostsTable.postId, postId)));
    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "unsaveConnectPost failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.get("/saved", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  try {
    const savedRows = await db
      .select({ postId: connectSavedPostsTable.postId })
      .from(connectSavedPostsTable)
      .where(eq(connectSavedPostsTable.userId, userId))
      .orderBy(desc(connectSavedPostsTable.createdAt));

    if (savedRows.length === 0) {
      res.json({ posts: [] });
      return;
    }

    const postIds = savedRows.map((r) => r.postId);
    const postRows = await db
      .select()
      .from(communityPostsTable)
      .where(and(inArray(communityPostsTable.id, postIds), isNull(communityPostsTable.hiddenAt)));

    // Only ever return posts still visible to the viewer (author may have
    // narrowed visibility, blocked the viewer, etc. after the save happened).
    const [blockedIdSet, friendIdSet, followingIdSet] = await Promise.all([
      getBlockedIdSet(userId),
      getFriendIdSet(userId),
      getFollowingIdSet(userId),
    ]);

    const visiblePostRows = postRows.filter((row) =>
      canViewConnectPost({
        visibility: (row.visibility ?? "friends") as never,
        authorId: row.userId,
        viewerId: userId,
        isBlocked: blockedIdSet.has(row.userId),
        isFriend: friendIdSet.has(row.userId),
        isFollower: followingIdSet.has(row.userId),
        isInSelectedAudience: true,
      }),
    );

    const posts = visiblePostRows.map((row) =>
      shapePost({ ...row, likeCount: 0, commentCount: 0, viewerLiked: false, viewerSaved: true }),
    );

    res.json({ posts });
  } catch (err) {
    req.log.error({ err }, "listSavedConnectPosts failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Connect: challenges ──────────────────────────────────────────────────────

router.get("/challenges", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  try {
    const challenges = await db.select().from(connectChallengesTable).orderBy(desc(connectChallengesTable.startDate));
    if (challenges.length === 0) {
      res.json({ challenges: [] });
      return;
    }
    const ids = challenges.map((c) => c.id);
    const memberCounts = await db
      .select({ challengeId: connectChallengeMembersTable.challengeId, count: sql<number>`cast(count(*) as int)` })
      .from(connectChallengeMembersTable)
      .where(inArray(connectChallengeMembersTable.challengeId, ids))
      .groupBy(connectChallengeMembersTable.challengeId);
    const countMap = new Map(memberCounts.map((r) => [r.challengeId, r.count]));

    const viewerMemberships = await db
      .select({ challengeId: connectChallengeMembersTable.challengeId })
      .from(connectChallengeMembersTable)
      .where(and(inArray(connectChallengeMembersTable.challengeId, ids), eq(connectChallengeMembersTable.userId, userId)));
    const joinedSet = new Set(viewerMemberships.map((r) => r.challengeId));

    res.json({
      challenges: challenges.map((c) => ({
        id: c.id,
        title: c.title,
        description: c.description,
        pillar: c.pillar,
        startDate: c.startDate,
        endDate: c.endDate,
        memberCount: countMap.get(c.id) ?? 0,
        viewerJoined: joinedSet.has(c.id),
      })),
    });
  } catch (err) {
    req.log.error({ err }, "listConnectChallenges failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/challenges/:id/join", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  const { id: challengeId } = req.params as { id: string };

  try {
    const [challenge] = await db
      .select({ id: connectChallengesTable.id })
      .from(connectChallengesTable)
      .where(eq(connectChallengesTable.id, challengeId))
      .limit(1);
    if (!challenge) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    await db
      .insert(connectChallengeMembersTable)
      .values({ challengeId, userId })
      .onConflictDoNothing();
    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "joinConnectChallenge failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Connect: stories ─────────────────────────────────────────────────────────

router.get("/stories", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  try {
    const [friendIdSet, blockedIdSet] = await Promise.all([
      getFriendIdSet(userId),
      getBlockedIdSet(userId),
    ]);
    const authorIds = [...new Set([userId, ...friendIdSet])].filter((id) => !blockedIdSet.has(id));

    const rows = await db
      .select()
      .from(connectStoriesTable)
      .where(and(inArray(connectStoriesTable.userId, authorIds), gte(connectStoriesTable.expiresAt, new Date())))
      .orderBy(desc(connectStoriesTable.createdAt));

    const authorRows = await db
      .select({ id: usersTable.id, name: usersTable.name })
      .from(usersTable)
      .where(inArray(usersTable.id, [...new Set(rows.map((r) => r.userId))]));
    const nameMap = new Map(authorRows.map((a) => [a.id, a.name]));

    res.json({
      stories: rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        authorName: nameMap.get(r.userId) ?? null,
        mediaUrl: r.mediaUrl,
        caption: r.pillar,
        createdAt: r.createdAt.toISOString(),
        expiresAt: r.expiresAt.toISOString(),
      })),
    });
  } catch (err) {
    req.log.error({ err }, "listConnectStories failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/stories", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  const { mediaUrl, caption } = req.body as Record<string, unknown>;

  if (typeof mediaUrl !== "string" || mediaUrl.trim().length === 0) {
    res.status(400).json({ error: "media_url_required" });
    return;
  }

  try {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const [story] = await db
      .insert(connectStoriesTable)
      .values({
        userId,
        mediaUrl,
        pillar: typeof caption === "string" ? caption : null,
        expiresAt,
      })
      .returning();

    if (!story) {
      res.status(500).json({ error: "internal_error" });
      return;
    }

    res.status(201).json({
      id: story.id,
      userId: story.userId,
      authorName: req.dbUser!.name ?? null,
      mediaUrl: story.mediaUrl,
      caption: story.pillar,
      createdAt: story.createdAt.toISOString(),
      expiresAt: story.expiresAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "createConnectStory failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Connect: notifications ───────────────────────────────────────────────────

router.get("/notifications", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  try {
    const rows = await db
      .select()
      .from(connectNotificationsTable)
      .where(eq(connectNotificationsTable.userId, userId))
      .orderBy(desc(connectNotificationsTable.createdAt))
      .limit(100);

    res.json({
      notifications: rows.map((r) => {
        const payload = (r.payloadJson ?? {}) as Record<string, unknown>;
        return {
          id: r.id,
          type: r.type,
          actorUserId: typeof payload["actorUserId"] === "string" ? payload["actorUserId"] : null,
          targetId: typeof payload["targetId"] === "string" ? payload["targetId"] : null,
          message: typeof payload["message"] === "string" ? payload["message"] : "",
          readAt: r.readAt ? r.readAt.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
        };
      }),
    });
  } catch (err) {
    req.log.error({ err }, "listConnectNotifications failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/notifications/:id/read", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  const { id } = req.params as { id: string };

  try {
    const [existing] = await db
      .select({ id: connectNotificationsTable.id, userId: connectNotificationsTable.userId })
      .from(connectNotificationsTable)
      .where(eq(connectNotificationsTable.id, id))
      .limit(1);

    if (!existing || existing.userId !== userId) {
      res.status(404).json({ error: "not_found" });
      return;
    }

    await db
      .update(connectNotificationsTable)
      .set({ readAt: new Date() })
      .where(eq(connectNotificationsTable.id, id));

    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "markConnectNotificationRead failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Connect: verification & public-posting settings ─────────────────────────

router.post("/verification/apply", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  const { displayName, reason, credentialUrl } = req.body as Record<string, unknown>;

  if (typeof displayName !== "string" || displayName.trim().length === 0) {
    res.status(400).json({ error: "display_name_required" });
    return;
  }
  if (typeof reason !== "string" || reason.trim().length === 0) {
    res.status(400).json({ error: "reason_required" });
    return;
  }

  try {
    const [application] = await db
      .insert(connectVerificationApplicationsTable)
      .values({
        userId,
        accountType: "creator",
        reason: reason.slice(0, 2000),
        links: typeof credentialUrl === "string" && credentialUrl ? [credentialUrl] : [],
        status: "submitted",
        submittedAt: new Date(),
      })
      .returning();

    if (!application) {
      res.status(500).json({ error: "internal_error" });
      return;
    }

    res.status(201).json(shapeVerificationApplication(application, displayName));
  } catch (err) {
    req.log.error({ err }, "submitConnectVerificationApplication failed");
    res.status(500).json({ error: "internal_error" });
  }
});

function shapeVerificationApplication(
  row: typeof connectVerificationApplicationsTable.$inferSelect,
  displayNameOverride?: string,
) {
  const links = Array.isArray(row.links) ? (row.links as string[]) : [];
  return {
    id: row.id,
    userId: row.userId,
    displayName: displayNameOverride ?? "",
    reason: row.reason,
    credentialUrl: links[0] ?? null,
    status: row.status,
    reviewNote: row.reviewNote ?? null,
    reviewedByUserId: row.reviewedByUserId ?? null,
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
  };
}

router.get("/verification/status", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  try {
    const [application] = await db
      .select()
      .from(connectVerificationApplicationsTable)
      .where(eq(connectVerificationApplicationsTable.userId, userId))
      .orderBy(desc(connectVerificationApplicationsTable.createdAt))
      .limit(1);

    const [user] = await db
      .select({ isVerified: usersTable.isVerified, publicPostingEnabled: usersTable.publicPostingEnabled })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);

    res.json({
      application: application ? shapeVerificationApplication(application) : null,
      isVerified: user?.isVerified ?? false,
      publicPostingEnabled: user?.publicPostingEnabled ?? false,
    });
  } catch (err) {
    req.log.error({ err }, "getConnectVerificationStatus failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.put("/settings/public-posting", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  const { enabled } = req.body as Record<string, unknown>;

  try {
    const [updated] = await db
      .update(usersTable)
      .set({ publicPostingEnabled: enabled === true })
      .where(eq(usersTable.id, userId))
      .returning({ isVerified: usersTable.isVerified, publicPostingEnabled: usersTable.publicPostingEnabled });

    if (!updated) {
      res.status(500).json({ error: "internal_error" });
      return;
    }

    res.json(updated);
  } catch (err) {
    req.log.error({ err }, "setConnectPublicPosting failed");
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
