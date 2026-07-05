/**
 * Integration smoke tests — Community Feed Backend
 *
 * Mock strategy: queue-based thenable chains.
 *   - db.select() creates a new chain per call.
 *   - Each chain method (limit, groupBy) returns a Promise; the chain itself is
 *     thenable so `await db.select().from().where()` works without .limit().
 *   - Results are enqueued per-test in call order via enqueueResult().
 *   - db.insert, db.update, db.delete follow the same pattern.
 *
 * Coverage (16 tests):
 *   A. POST /community/posts               — 201 + 400 (missing caption)
 *   B. GET  /community/feed?scope=for-you  — empty, with posts, with counts
 *   C. GET  /community/feed?scope=friends  — with friends, empty
 *   D. POST /community/posts/:id/reactions — like, unlike, 404
 *   E. POST /community/posts/:id/report   — 204, 404, hide at threshold
 *   F. POST /community/follows/:userId    — 204, 400 self-follow
 *   G. DELETE /community/follows/:userId  — 204
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ── Queue-based thenable chain factory ───────────────────────────────────────
// Each db.select() / db.insert() etc. call creates a new chain.
// Callers pre-load `resultQueue` with expected results in the order the route
// will consume them.  limit(), groupBy(), and the chain's own `then` method
// all dequeue one item.

type ResultQueue = unknown[][];
const resultQueue: ResultQueue = [];

function dequeue(): unknown[] {
  return resultQueue.shift() ?? [];
}

/** Create a new thenable chain that forwards through all standard methods. */
function makeChain() {
  const chain: Record<string, unknown> = {};

  // Terminal methods that return a resolved Promise from the queue
  chain.limit    = vi.fn(() => Promise.resolve(dequeue()));
  chain.groupBy  = vi.fn(() => Promise.resolve(dequeue()));
  chain.returning        = vi.fn(() => Promise.resolve(dequeue()));
  chain.onConflictDoNothing = vi.fn(() => Promise.resolve(undefined));

  // Intermediate chain methods return the same chain
  chain.from    = vi.fn(() => chain);
  chain.where   = vi.fn(() => chain);
  chain.orderBy = vi.fn(() => chain);
  chain.set     = vi.fn(() => chain);
  chain.values  = vi.fn(() => chain);

  // Make the chain itself thenable so `await chain` dequeues a result.
  // This covers queries that end without .limit() or .groupBy().
  chain.then = (resolve: (v: unknown) => void, reject: (e: unknown) => void) =>
    Promise.resolve(dequeue()).then(resolve, reject);

  return chain;
}

// ── DB mock — each operation factory returns a fresh thenable chain ──────────

const dbMock = {
  select: vi.fn(() => makeChain()),
  insert: vi.fn(() => makeChain()),
  update: vi.fn(() => makeChain()),
  delete: vi.fn(() => makeChain()),
};

vi.mock("@workspace/db", () => ({
  db: dbMock,
  usersTable:              { tableName: "users" },
  communityPostsTable:     { tableName: "community_posts" },
  communityReactionsTable: { tableName: "community_reactions" },
  communityCommentsTable:  { tableName: "community_comments" },
  communityFollowsTable:   { tableName: "community_follows" },
  communityReportsTable:   { tableName: "community_reports" },
  connectFriendshipsTable: { tableName: "connect_friendships" },
  connectBlocksTable:      { tableName: "connect_blocks" },
  connectPostAudienceTable: { tableName: "connect_post_audience" },
  connectSavedPostsTable:  { tableName: "connect_saved_posts" },
  connectChallengesTable:  { tableName: "connect_challenges" },
  connectChallengeMembersTable: { tableName: "connect_challenge_members" },
  connectStoriesTable:     { tableName: "connect_stories" },
  connectVerificationApplicationsTable: { tableName: "connect_verification_applications" },
  connectNotificationsTable: { tableName: "connect_notifications" },
  dailyHealthSummaryTable: { tableName: "daily_health_summary" },
}));

// ── Auth mock ─────────────────────────────────────────────────────────────────

const USER_A = { id: "aaaa-0000-0000-0000-000000000000", name: "Alice", email: "a@test.com" };
const USER_B = { id: "bbbb-0000-0000-0000-000000000000", name: "Bob",   email: "b@test.com" };

let currentUser = USER_A;

vi.mock("../lib/auth", () => ({
  requireAuth: (req: Request, _res: Response, next: NextFunction) => {
    req.dbUser = currentUser as never;
    next();
  },
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Pre-load the result queue with expected DB return values (in call order). */
function enqueueResults(...items: unknown[][]) {
  resultQueue.push(...items);
}

function makePost(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "post-1111-0000-0000-000000000000",
    userId: USER_A.id,
    type: "workout",
    caption: "Great run!",
    statsJson: "[]",
    privacy: "achievement_only",
    pillar: "move",
    authorName: "Alice",
    authorUsername: "alice",
    createdAt: new Date("2026-06-30T10:00:00Z"),
    hiddenAt: null,
    ...overrides,
  };
}

async function buildApp() {
  const { default: communityRouter } = await import("./community");
  const app = express();
  // Logger middleware MUST come before routes that call req.log
  app.use((req: Request, _res, next) => {
    req.log = {
      info:  () => {},
      warn:  () => {},
      error: () => {},
      debug: () => {},
      fatal: () => {},
      trace: () => {},
      child: () => req.log,
    } as never;
    next();
  });
  app.use(express.json());
  app.use("/community", communityRouter);
  return app;
}

beforeEach(() => {
  // Clear queue and reset call counts
  resultQueue.length = 0;
  vi.clearAllMocks();
  dbMock.select.mockImplementation(() => makeChain());
  dbMock.insert.mockImplementation(() => makeChain());
  dbMock.update.mockImplementation(() => makeChain());
  dbMock.delete.mockImplementation(() => makeChain());
  currentUser = USER_A;
  vi.resetModules();
});

// ═════════════════════════════════════════════════════════════════════════════
// A. Create post
// ═════════════════════════════════════════════════════════════════════════════

describe("POST /community/posts", () => {
  it("returns 201 with shaped post on valid input", async () => {
    const post = makePost();
    // Call order:
    //   1. select author gate (isVerified/publicPostingEnabled) → limit → []
    //   2. insert post → returning() → [post]
    enqueueResults([], [post]);

    const app = await buildApp();
    const res = await supertest(app).post("/community/posts").send({
      type: "workout",
      caption: "Great run!",
      stats: [],
      privacy: "achievement_only",
      pillar: "move",
      authorName: "Alice",
      authorUsername: "alice",
    });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe(post.id);
    expect(res.body.caption).toBe("Great run!");
    expect(res.body.likeCount).toBe(0);
    expect(res.body.viewerLiked).toBe(false);
  });

  it("returns 400 when caption is missing", async () => {
    const app = await buildApp();
    const res = await supertest(app).post("/community/posts").send({ type: "workout" });
    expect(res.status).toBe(400);
  });

  it("writes connect_post_audience rows for visibility=selected_friends with accepted friends", async () => {
    const post = makePost({ visibility: "selected_friends" });
    // Call order:
    //   1. select author gate → limit → []
    //   2. getFriendIdSet select → (bare .where, no .limit) → [{requesterId, receiverId}]
    //   3. insert post → returning() → [post]
    //   4. insert connect_post_audience → (bare, no .returning) → []
    enqueueResults(
      [],
      [{ requesterId: USER_B.id, receiverId: USER_A.id }],
      [post],
      [],
    );

    const app = await buildApp();
    const res = await supertest(app).post("/community/posts").send({
      caption: "Only for you two",
      visibility: "selected_friends",
      selectedAudienceUserIds: [USER_B.id, "not-a-friend-id"],
    });

    expect(res.status).toBe(201);
    expect(dbMock.insert).toHaveBeenCalledWith({ tableName: "connect_post_audience" });
  });

  it("returns 400 for visibility=selected_friends when no id resolves to an accepted friend", async () => {
    // Call order: 1. select author gate → limit → []; 2. getFriendIdSet → [] (no friends)
    enqueueResults([], []);

    const app = await buildApp();
    const res = await supertest(app).post("/community/posts").send({
      caption: "Nobody can see this",
      visibility: "selected_friends",
      selectedAudienceUserIds: [USER_B.id],
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("selected_audience_required");
  });

  it("returns 400 for visibility=selected_friends when selectedAudienceUserIds is omitted", async () => {
    const app = await buildApp();
    const res = await supertest(app).post("/community/posts").send({
      caption: "Missing audience",
      visibility: "selected_friends",
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("selected_audience_required");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// B. Feed — for-you scope
// ═════════════════════════════════════════════════════════════════════════════

describe("GET /community/feed?scope=for-you", () => {
  beforeEach(() => { currentUser = USER_B; });

  it("returns 200 with empty posts list when DB has no rows", async () => {
    // Call order:
    //   1. getFriendIdSet awaited    → []
    //   2. getFollowingIdSet awaited → []
    //   3. getBlockedIdSet awaited   → []
    //   4. db.select(candidateRows/posts).limit() → []  (route returns early)
    enqueueResults([], [], [], []);

    const app = await buildApp();
    const res = await supertest(app).get("/community/feed?scope=for-you");

    expect(res.status).toBe(200);
    expect(res.body.posts).toEqual([]);
    expect(res.body.nextCursor).toBeNull();
  });

  it("returns 200 with shaped posts from the DB", async () => {
    // Call order:
    //   1. getFriendIdSet awaited                  → []
    //   2. getFollowingIdSet awaited                → []
    //   3. getBlockedIdSet awaited                  → []
    //   4. db.select(candidateRows/posts).limit()   → [visiblePost]
    //   (post.visibility defaults to "friends", but author === viewer here
    //    is not the case; makePost() has no `visibility` field so
    //    canViewConnectPost treats it as "friends" — not visible unless
    //    friend. Use a public-visibility post to keep this test about shape.)
    //   5. db.select(reactionCounts).groupBy()      → []
    //   6. db.select(commentCounts).groupBy()       → []
    //   7. db.select(reportCounts).groupBy()        → []
    //   8. db.select(viewerLikes) awaited           → []
    //   9. db.select(authorRows) awaited            → []
    //  10. db.select(savedRows) awaited             → []
    //  11. latestSummaryDate select (ranking ctx)   → []  (no score history)
    const visiblePost = makePost({ visibility: "public" });
    enqueueResults([], [], [], [visiblePost], [], [], [], [], [], [], []);

    const app = await buildApp();
    const res = await supertest(app).get("/community/feed?scope=for-you");

    expect(res.status).toBe(200);
    expect(res.body.posts).toHaveLength(1);
    expect(res.body.posts[0].id).toBe(visiblePost.id);
    expect(res.body.posts[0].likeCount).toBe(0);
    expect(res.body.posts[0].viewerLiked).toBe(false);
  });

  it("propagates likeCount and viewerLiked from DB counts", async () => {
    const post = makePost({ visibility: "public" });
    const postId = post.id;
    // NOTE on dequeue order within the ranking Promise.all: chains whose
    // terminal call is .groupBy()/.limit() dequeue synchronously as soon as
    // that method is invoked (during array construction), while chains that
    // end in a bare .where() (thenable-only) dequeue later, when Promise.all
    // calls their .then() as a microtask. buildFeedRankingContext's internal
    // latestSummaryDate query ends in .limit(1), so it dequeues synchronously
    // too — placing it right after the groupBy() queries and before the
    // bare-.where() ones (viewerLikes, authorRows, savedRows).
    enqueueResults(
      [],                               // friends
      [],                               // following
      [],                               // blocked
      [post],                           // candidate posts
      [{ postId, count: 3 }],          // reaction counts
      [{ postId, count: 2 }],          // comment counts
      [],                               // report counts
      [],                               // latestSummaryDate rows (sync dequeue)
      [{ postId }],                    // viewer likes (user has liked)
      [],                               // author rows
      [],                               // saved rows
    );

    const app = await buildApp();
    const res = await supertest(app).get("/community/feed?scope=for-you");

    expect(res.status).toBe(200);
    expect(res.body.posts[0].likeCount).toBe(3);
    expect(res.body.posts[0].commentCount).toBe(2);
    expect(res.body.posts[0].viewerLiked).toBe(true);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// C. Feed — friends scope
// ═════════════════════════════════════════════════════════════════════════════

describe("GET /community/feed?scope=friends", () => {
  beforeEach(() => { currentUser = USER_B; });

  it("returns posts from friends", async () => {
    const post = makePost({ visibility: "public" });
    // Call order:
    //   1. getFriendIdSet awaited     → [{ requesterId: USER_B.id, receiverId: USER_A.id }]
    //   2. getFollowingIdSet awaited  → []
    //   3. getBlockedIdSet awaited    → []
    //   4. db.select(candidateRows/posts).limit() → [post]
    //   5. db.select(reactionCounts).groupBy()    → []
    //   6. db.select(commentCounts).groupBy()     → []
    //   7. db.select(reportCounts).groupBy()      → []
    //   8. db.select(viewerLikes) awaited         → []
    //   9. db.select(authorRows) awaited          → []
    //  10. db.select(savedRows) awaited           → []
    //  11. latestSummaryDate select (ranking ctx) → []
    enqueueResults(
      [{ requesterId: USER_B.id, receiverId: USER_A.id }],
      [],
      [],
      [post],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
    );

    const app = await buildApp();
    const res = await supertest(app).get("/community/feed?scope=friends");

    expect(res.status).toBe(200);
    expect(res.body.posts).toHaveLength(1);
    expect(res.body.posts[0].userId).toBe(USER_A.id);
  });

  it("returns empty list when user has no friends and no own posts", async () => {
    // friends → [] → ids = [USER_B.id]
    // following → []
    // blocked → []
    // posts for [USER_B.id] → limit → []   (route returns early)
    enqueueResults([], [], [], []);

    const app = await buildApp();
    const res = await supertest(app).get("/community/feed?scope=friends");

    expect(res.status).toBe(200);
    expect(res.body.posts).toEqual([]);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// D. Reaction toggle
// ═════════════════════════════════════════════════════════════════════════════

describe("POST /community/posts/:id/reactions", () => {
  beforeEach(() => { currentUser = USER_B; });

  it("returns liked:true and likeCount:1 on first like", async () => {
    const post = makePost();
    // Call order:
    //   1. select post → limit → [post]         (verify exists)
    //   2. select existing reaction → limit → [] (not yet liked)
    //   3. insert reaction → onConflictDoNothing (no dequeue)
    //   4. select count → awaited → [{ count: 1 }]
    enqueueResults([post], [], [{ count: 1 }]);

    const app = await buildApp();
    const res = await supertest(app)
      .post(`/community/posts/${post.id}/reactions`)
      .send({ type: "like" });

    expect(res.status).toBe(200);
    expect(res.body.liked).toBe(true);
    expect(res.body.likeCount).toBe(1);
  });

  it("returns liked:false and likeCount:0 on unlike", async () => {
    const post = makePost();
    const reaction = { id: "rxn-0000-0000-0000-000000000000" };
    // Call order:
    //   1. select post → limit → [post]
    //   2. select existing → limit → [reaction]   (already liked)
    //   3. delete reaction → awaited → []         (where returns chain, dequeue)
    //   4. select count → awaited → [{ count: 0 }]
    enqueueResults([post], [reaction], [], [{ count: 0 }]);

    const app = await buildApp();
    const res = await supertest(app)
      .post(`/community/posts/${post.id}/reactions`)
      .send({ type: "like" });

    expect(res.status).toBe(200);
    expect(res.body.liked).toBe(false);
    expect(res.body.likeCount).toBe(0);
  });

  it("returns 404 when post does not exist", async () => {
    enqueueResults([]); // select post → []

    const app = await buildApp();
    const res = await supertest(app)
      .post("/community/posts/00000000-0000-0000-0000-000000000000/reactions")
      .send({ type: "like" });

    expect(res.status).toBe(404);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// E. Report
// ═════════════════════════════════════════════════════════════════════════════

describe("POST /community/posts/:id/report", () => {
  it("returns 204 for a valid report below threshold", async () => {
    const post = makePost();
    // Call order:
    //   1. select post → limit → [post]
    //   2. insert report → onConflictDoNothing
    //   3. select count → awaited → [{ count: 1 }]  (below 3)
    enqueueResults([post], [{ count: 1 }]);

    const app = await buildApp();
    const res = await supertest(app)
      .post(`/community/posts/${post.id}/report`)
      .send({ reason: "spam" });

    expect(res.status).toBe(204);
    expect(dbMock.update).not.toHaveBeenCalled();
  });

  it("returns 404 for a non-existent post", async () => {
    enqueueResults([]); // select post → []

    const app = await buildApp();
    const res = await supertest(app)
      .post("/community/posts/00000000-0000-0000-0000-000000000000/report")
      .send({ reason: "spam" });

    expect(res.status).toBe(404);
  });

  it("hides the post and calls db.update when report count ≥ threshold", async () => {
    const post = makePost();
    // Call order:
    //   1. select post → limit → [post]
    //   2. insert report → onConflictDoNothing
    //   3. select count → awaited → [{ count: 3 }]  (= threshold)
    //   4. update post.hiddenAt → awaited → []
    enqueueResults([post], [{ count: 3 }], []);

    const app = await buildApp();
    const res = await supertest(app)
      .post(`/community/posts/${post.id}/report`)
      .send({ reason: "inappropriate" });

    expect(res.status).toBe(204);
    expect(dbMock.update).toHaveBeenCalledOnce();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// F & G. Follow / Unfollow
// ═════════════════════════════════════════════════════════════════════════════

describe("POST /community/follows/:userId", () => {
  beforeEach(() => { currentUser = USER_B; });

  it("returns 204 on success", async () => {
    // insert.onConflictDoNothing is self-handled; no queue needed
    const app = await buildApp();
    const res = await supertest(app).post(`/community/follows/${USER_A.id}`);
    expect(res.status).toBe(204);
  });

  it("returns 400 when following yourself", async () => {
    currentUser = USER_A;
    const app = await buildApp();
    const res = await supertest(app).post(`/community/follows/${USER_A.id}`);
    expect(res.status).toBe(400);
  });
});

describe("DELETE /community/follows/:userId", () => {
  beforeEach(() => { currentUser = USER_B; });

  it("returns 204 on success", async () => {
    enqueueResults([]); // delete.where() → awaited
    const app = await buildApp();
    const res = await supertest(app).delete(`/community/follows/${USER_A.id}`);
    expect(res.status).toBe(204);
  });
});
