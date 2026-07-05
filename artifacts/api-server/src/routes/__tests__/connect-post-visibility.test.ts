/**
 * Integration test: Connect post-visibility hard rule enforced at the route
 * level.
 *
 * "public" / "followers" visibility may ONLY ever be persisted when the
 * author's server-known users row has isVerified===true AND
 * publicPostingEnabled===true. The route must re-read this from the DB and
 * never trust req.dbUser's snapshot or any client-sent visibility value. An
 * unauthorized author explicitly requesting "public"/"followers" gets a 403
 * — the server never silently downgrades that request to a different value.
 *
 * Pattern follows connect-bookings.test.ts: vi.hoisted store → vi.mock
 * @workspace/db + drizzle-orm → import router after mocks → supertest.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import supertest from "supertest";

// ── 1. In-memory store ────────────────────────────────────────────────────────

const { store, resetStores, seedUser, idGen } = vi.hoisted(() => {
  const stores = new Map<string, Record<string, unknown>[]>();

  function store(name: string): Record<string, unknown>[] {
    if (!stores.has(name)) stores.set(name, []);
    return stores.get(name)!;
  }

  let counter = 0;
  const idGen = () => `uuid-${++counter}`;

  function seedUser(data: Partial<Record<string, unknown>> = {}) {
    const row: Record<string, unknown> = {
      id: "user-1",
      isVerified: false,
      publicPostingEnabled: false,
      ...data,
    };
    store("users").push(row);
    return row;
  }

  function resetStores() {
    stores.clear();
  }

  return { store, resetStores, seedUser, idGen };
});

// ── 2. DB mock ────────────────────────────────────────────────────────────────

vi.mock("@workspace/db", () => {
  const makeTable = (name: string) =>
    new Proxy({ __table: name } as Record<string | symbol, unknown>, {
      get(t: Record<string | symbol, unknown>, p: string | symbol) {
        return p in t ? t[p] : { _col: p, _table: name };
      },
    });

  const usersTable = makeTable("users");
  const communityPostsTable = makeTable("community_posts");
  const communityReactionsTable = makeTable("community_reactions");
  const communityCommentsTable = makeTable("community_comments");
  const communityFollowsTable = makeTable("community_follows");
  const communityReportsTable = makeTable("community_reports");
  const connectFriendshipsTable = makeTable("connect_friendships");
  const connectBlocksTable = makeTable("connect_blocks");
  const connectPostAudienceTable = makeTable("connect_post_audience");
  const connectSavedPostsTable = makeTable("connect_saved_posts");
  const connectChallengesTable = makeTable("connect_challenges");
  const connectChallengeMembersTable = makeTable("connect_challenge_members");
  const connectStoriesTable = makeTable("connect_stories");
  const connectVerificationApplicationsTable = makeTable(
    "connect_verification_applications",
  );
  const connectNotificationsTable = makeTable("connect_notifications");

  const db = {
    select: (_cols?: unknown) => ({
      from: (t: { __table: string }) => ({
        where: (_: unknown) => ({
          limit: (n: number) => Promise.resolve(store(t.__table).slice(0, n)),
          orderBy: (_o: unknown) => Promise.resolve(store(t.__table)),
        }),
        limit: (n: number) => Promise.resolve(store(t.__table).slice(0, n)),
        orderBy: (_o: unknown) => Promise.resolve(store(t.__table)),
      }),
    }),
    insert: (t: { __table: string }) => ({
      values: (vals: Record<string, unknown>) => ({
        returning: () => {
          const row = {
            id: idGen(),
            createdAt: new Date(),
            updatedAt: new Date(),
            ...vals,
          };
          store(t.__table).push(row);
          return Promise.resolve([row]);
        },
        onConflictDoNothing: () => Promise.resolve([]),
        onConflictDoUpdate: (_opts: unknown) => ({
          returning: () => Promise.resolve([]),
        }),
      }),
    }),
    update: (t: { __table: string }) => ({
      set: (patch: Record<string, unknown>) => ({
        where: (_: unknown) => ({
          returning: () => {
            const rows = store(t.__table);
            if (rows.length > 0) Object.assign(rows[0], patch);
            return Promise.resolve(rows.slice(0, 1));
          },
        }),
      }),
    }),
  };

  return {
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
  };
});

// ── 3. Drizzle-orm mock ───────────────────────────────────────────────────────

vi.mock("drizzle-orm", () => ({
  eq: (col: unknown, val: unknown) => ({ op: "eq", col, val }),
  ne: (col: unknown, val: unknown) => ({ op: "ne", col, val }),
  and: (...conds: unknown[]) => ({ op: "and", conds: conds.filter(Boolean) }),
  or: (...conds: unknown[]) => ({ op: "or", conds: conds.filter(Boolean) }),
  desc: (col: unknown) => ({ op: "desc", col }),
  isNull: (col: unknown) => ({ op: "isNull", col }),
  inArray: (col: unknown, vals: unknown[]) => ({ op: "inArray", col, vals }),
  gte: (col: unknown, val: unknown) => ({ op: "gte", col, val }),
  lt: (col: unknown, val: unknown) => ({ op: "lt", col, val }),
  ilike: (col: unknown, val: unknown) => ({ op: "ilike", col, val }),
  sql: Object.assign((..._args: unknown[]) => ({ op: "sql" }), {}),
}));

// ── 4. Auth + logger mocks ────────────────────────────────────────────────────

vi.mock("../../lib/auth", () => ({
  requireAuth: (req: Request, _res: Response, next: NextFunction) => {
    if (!(req as unknown as Record<string, unknown>).dbUser) {
      _res.status(401).json({ error: "unauthorized" });
      return;
    }
    next();
  },
}));

vi.mock("../../lib/logger", () => ({
  logger: { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
}));

// ── 5. Import router (AFTER all vi.mock calls) ────────────────────────────────

import communityRouter from "../community";

// ── 6. App factory ────────────────────────────────────────────────────────────

function buildApp(dbUser: Record<string, unknown>) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    (req as unknown as Record<string, unknown>).dbUser = dbUser;
    (req as unknown as { log: unknown }).log = {
      error: () => {},
      warn: () => {},
      info: () => {},
      debug: () => {},
    };
    next();
  });
  app.use("/community", communityRouter);
  return app;
}

// ── 7. Tests ──────────────────────────────────────────────────────────────────

describe("POST /community/posts — Connect visibility hard rule", () => {
  beforeEach(resetStores);

  it("unverified author requesting 'public' is rejected with 403", async () => {
    const user = seedUser({ id: "user-1", isVerified: false, publicPostingEnabled: false });
    const res = await supertest(buildApp(user))
      .post("/community/posts")
      .send({ caption: "hello world", visibility: "public" });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("public_posting_not_allowed");
  });

  it("unverified author requesting 'followers' is rejected with 403", async () => {
    const user = seedUser({ id: "user-1", isVerified: false, publicPostingEnabled: true });
    const res = await supertest(buildApp(user))
      .post("/community/posts")
      .send({ caption: "hello world", visibility: "followers" });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("public_posting_not_allowed");
  });

  it("verified author who has NOT opted into public posting requesting 'public' is rejected with 403", async () => {
    const user = seedUser({ id: "user-1", isVerified: true, publicPostingEnabled: false });
    const res = await supertest(buildApp(user))
      .post("/community/posts")
      .send({ caption: "hello world", visibility: "public" });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("public_posting_not_allowed");
  });

  it("verified + opted-in author CAN post 'public'", async () => {
    const user = seedUser({ id: "user-1", isVerified: true, publicPostingEnabled: true });
    const res = await supertest(buildApp(user))
      .post("/community/posts")
      .send({ caption: "hello world", visibility: "public" });

    expect(res.status).toBe(201);
    expect(res.body.visibility).toBe("public");
    expect(res.body.authorIsVerified).toBe(true);
  });

  it("verified + opted-in author CAN post 'followers'", async () => {
    const user = seedUser({ id: "user-1", isVerified: true, publicPostingEnabled: true });
    const res = await supertest(buildApp(user))
      .post("/community/posts")
      .send({ caption: "hello world", visibility: "followers" });

    expect(res.status).toBe(201);
    expect(res.body.visibility).toBe("followers");
  });

  it("ignores a stale/forged req.dbUser flag — always re-reads gate flags from DB", async () => {
    // req.dbUser claims verified+opted-in, but the DB row (source of truth)
    // says otherwise. The route must trust the DB, not the request object.
    seedUser({ id: "user-1", isVerified: false, publicPostingEnabled: false });
    const forgedDbUser = { id: "user-1", isVerified: true, publicPostingEnabled: true };

    const res = await supertest(buildApp(forgedDbUser))
      .post("/community/posts")
      .send({ caption: "hello world", visibility: "public" });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("public_posting_not_allowed");
  });

  it("default visibility (no client value sent) is 'friends', never public", async () => {
    const user = seedUser({ id: "user-1", isVerified: true, publicPostingEnabled: true });
    const res = await supertest(buildApp(user)).post("/community/posts").send({
      caption: "hello world",
    });

    expect(res.status).toBe(201);
    expect(res.body.visibility).toBe("friends");
  });
});
