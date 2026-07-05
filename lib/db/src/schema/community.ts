import { pgTable, uuid, text, timestamp, unique, boolean, jsonb } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const communityPostsTable = pgTable("community_posts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  type: text("type").notNull().default("progress"),
  caption: text("caption").notNull().default(""),
  statsJson: text("stats_json").notNull().default("[]"),
  privacy: text("privacy").notNull().default("achievement_only"),
  pillar: text("pillar").notNull().default("move"),
  authorName: text("author_name").notNull().default(""),
  authorUsername: text("author_username").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  hiddenAt: timestamp("hidden_at", { withTimezone: true }),
  /**
   * Connect audience level: "public" | "followers" | "friends" |
   * "selected_friends" | "private". Independent from the legacy `privacy`
   * field above, which the original achievement-share feature still writes.
   * The hard rule enforced server-side (never trust the client): "public" and
   * "followers" are only accepted from an author whose `users.isVerified`
   * AND `users.publicPostingEnabled` are both true — every other author is
   * silently clamped to "friends" at write time.
   */
  visibility: text("visibility").notNull().default("friends"),
  mediaUrls: jsonb("media_urls").notNull().default([]),
  challengeId: uuid("challenge_id"),
  /**
   * True when the post contains a personal health metric/value the author
   * chose to disclose (e.g. a score number, a sleep stat). Purely a display
   * flag for a "health data shared" badge — never used for access control.
   */
  healthDisclaimer: boolean("health_disclaimer").notNull().default(false),
});

export type CommunityPost = typeof communityPostsTable.$inferSelect;
export type InsertCommunityPost = typeof communityPostsTable.$inferInsert;

export const communityReactionsTable = pgTable(
  "community_reactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    postId: uuid("post_id")
      .notNull()
      .references(() => communityPostsTable.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    type: text("type").notNull().default("like"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [unique("community_reactions_post_user_type_unique").on(t.postId, t.userId, t.type)],
);

export type CommunityReaction = typeof communityReactionsTable.$inferSelect;

export const communityCommentsTable = pgTable("community_comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id")
    .notNull()
    .references(() => communityPostsTable.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  authorName: text("author_name").notNull().default(""),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type CommunityComment = typeof communityCommentsTable.$inferSelect;
export type InsertCommunityComment = typeof communityCommentsTable.$inferInsert;

export const communityFollowsTable = pgTable(
  "community_follows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    followerId: uuid("follower_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    followeeId: uuid("followee_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [unique("community_follows_follower_followee_unique").on(t.followerId, t.followeeId)],
);

export type CommunityFollow = typeof communityFollowsTable.$inferSelect;

export const communityReportsTable = pgTable(
  "community_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    postId: uuid("post_id")
      .notNull()
      .references(() => communityPostsTable.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    reason: text("reason").notNull().default("inappropriate"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    /**
     * Moderation review bookkeeping (Connect admin hardening). A report is
     * "pending" while `reviewedAt` is null. `resolutionAction` records which
     * of the admin moderation actions (remove_content / suspend_account /
     * restrict_public_posting / remove_verification / dismiss) closed it out.
     */
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    resolutionAction: text("resolution_action"),
    reviewedByUserId: uuid("reviewed_by_user_id").references(() => usersTable.id, {
      onDelete: "set null",
    }),
  },
  (t) => [unique("community_reports_post_user_unique").on(t.postId, t.userId)],
);

export type CommunityReport = typeof communityReportsTable.$inferSelect;
