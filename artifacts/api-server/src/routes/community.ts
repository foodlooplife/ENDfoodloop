/**
 * Community routes — server-side social feed, reactions, comments, follows,
 * reports. All write endpoints require auth (wired in routes/index.ts).
 *
 * GET  /api/community/feed                  — paginated feed (foryou|following)
 * POST /api/community/posts                 — create a post
 * DELETE /api/community/posts/:id           — delete own post
 * POST /api/community/posts/:id/reactions   — toggle like/reaction
 * POST /api/community/posts/:id/comments    — add comment
 * POST /api/community/follows/:userId       — follow a user
 * DELETE /api/community/follows/:userId     — unfollow a user
 * POST /api/community/posts/:id/report      — report a post
 */

import { Router, type IRouter, type Request, type Response } from "express";
import { and, desc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import {
  db,
  communityPostsTable,
  communityReactionsTable,
  communityCommentsTable,
  communityFollowsTable,
  communityReportsTable,
} from "@workspace/db";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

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
  };
}

// ── GET /feed ─────────────────────────────────────────────────────────────────

router.get("/feed", requireAuth, async (req: Request, res: Response) => {
  const userId = req.dbUser!.id;
  const tab = req.query["tab"] === "following" ? "following" : "foryou";
  const limit = parseLimit(req.query["limit"]);
  const cursor = req.query["cursor"] as string | undefined;

  try {
    // For "following" tab: posts from users the viewer follows.
    // For "foryou" tab: all non-hidden posts (global feed).
    let postRows: (typeof communityPostsTable.$inferSelect)[];

    if (tab === "following") {
      const follows = await db
        .select({ followeeId: communityFollowsTable.followeeId })
        .from(communityFollowsTable)
        .where(eq(communityFollowsTable.followerId, userId));

      const followeeIds = follows.map((f) => f.followeeId);
      // Include own posts in following feed
      const ids = [...new Set([userId, ...followeeIds])];

      if (ids.length === 0) {
        res.json({ posts: [], nextCursor: null });
        return;
      }

      const conditions = [
        inArray(communityPostsTable.userId, ids),
        isNull(communityPostsTable.hiddenAt),
      ];
      if (cursor) {
        conditions.push(lt(communityPostsTable.createdAt, new Date(cursor)));
      }

      postRows = await db
        .select()
        .from(communityPostsTable)
        .where(and(...conditions))
        .orderBy(desc(communityPostsTable.createdAt))
        .limit(limit);
    } else {
      // foryou: global feed
      const conditions = [isNull(communityPostsTable.hiddenAt)];
      if (cursor) {
        conditions.push(lt(communityPostsTable.createdAt, new Date(cursor)));
      }

      postRows = await db
        .select()
        .from(communityPostsTable)
        .where(and(...conditions))
        .orderBy(desc(communityPostsTable.createdAt))
        .limit(limit);
    }

    if (postRows.length === 0) {
      res.json({ posts: [], nextCursor: null });
      return;
    }

    const postIds = postRows.map((p) => p.id);

    // Count reactions per post
    const reactionCounts = await db
      .select({
        postId: communityReactionsTable.postId,
        count: sql<number>`cast(count(*) as int)`,
      })
      .from(communityReactionsTable)
      .where(
        and(
          inArray(communityReactionsTable.postId, postIds),
          eq(communityReactionsTable.type, "like"),
        ),
      )
      .groupBy(communityReactionsTable.postId);

    const likeCountMap = new Map(reactionCounts.map((r) => [r.postId, r.count]));

    // Count comments per post
    const commentCounts = await db
      .select({
        postId: communityCommentsTable.postId,
        count: sql<number>`cast(count(*) as int)`,
      })
      .from(communityCommentsTable)
      .where(inArray(communityCommentsTable.postId, postIds))
      .groupBy(communityCommentsTable.postId);

    const commentCountMap = new Map(commentCounts.map((r) => [r.postId, r.count]));

    // Check which posts the viewer has liked
    const viewerLikes = await db
      .select({ postId: communityReactionsTable.postId })
      .from(communityReactionsTable)
      .where(
        and(
          inArray(communityReactionsTable.postId, postIds),
          eq(communityReactionsTable.userId, userId),
          eq(communityReactionsTable.type, "like"),
        ),
      );

    const viewerLikedSet = new Set(viewerLikes.map((r) => r.postId));

    const posts = postRows.map((row) =>
      shapePost({
        ...row,
        likeCount: likeCountMap.get(row.id) ?? 0,
        commentCount: commentCountMap.get(row.id) ?? 0,
        viewerLiked: viewerLikedSet.has(row.id),
      }),
    );

    const nextCursor =
      postRows.length === limit
        ? postRows[postRows.length - 1]!.createdAt.toISOString()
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
  const { type, caption, stats, privacy, pillar, authorName, authorUsername } =
    req.body as Record<string, unknown>;

  if (!caption || typeof caption !== "string" || caption.trim().length === 0) {
    res.status(400).json({ error: "caption_required" });
    return;
  }

  try {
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
      })
      .returning();

    if (!post) {
      res.status(500).json({ error: "internal_error" });
      return;
    }

    res.status(201).json(
      shapePost({ ...post, likeCount: 0, commentCount: 0, viewerLiked: false }),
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

export default router;
