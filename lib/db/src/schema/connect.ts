import { pgTable, uuid, text, boolean, timestamp, jsonb, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";
import { communityPostsTable } from "./community";

// ─── Friendships (mutual, request/accept) ──────────────────────────────────
// Distinct from `communityFollowsTable` (one-way "follow a creator"). A
// friendship is a symmetric, consent-based relationship: the requester sends
// a request, the receiver accepts/rejects. "friends" post visibility is
// scoped to accepted friendships in either direction.
export const FRIENDSHIP_STATUSES = ["pending", "accepted", "rejected"] as const;
export type FriendshipStatus = (typeof FRIENDSHIP_STATUSES)[number];

export const connectFriendshipsTable = pgTable(
  "connect_friendships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requesterId: uuid("requester_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    receiverId: uuid("receiver_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
  },
  (t) => [unique("connect_friendships_pair_unique").on(t.requesterId, t.receiverId)],
);

export type ConnectFriendship = typeof connectFriendshipsTable.$inferSelect;
export type InsertConnectFriendship = typeof connectFriendshipsTable.$inferInsert;

// ─── Blocks ─────────────────────────────────────────────────────────────────
// A block is one-directional and unconditionally removes the blocked user
// from the blocker's feed/search/friend-request surfaces (and vice versa —
// enforced in the service layer, not just here).
export const connectBlocksTable = pgTable(
  "connect_blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    blockedId: uuid("blocked_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("connect_blocks_pair_unique").on(t.blockerId, t.blockedId)],
);

export type ConnectBlock = typeof connectBlocksTable.$inferSelect;

// ─── Selected-friends post audience ────────────────────────────────────────
// Only populated when a post's visibility is "selected_friends"; each row is
// one friend the author explicitly picked. Absence of rows for any other
// visibility value is expected and irrelevant to the visibility check.
export const connectPostAudienceTable = pgTable(
  "connect_post_audience",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    postId: uuid("post_id")
      .notNull()
      .references(() => communityPostsTable.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("connect_post_audience_post_user_unique").on(t.postId, t.userId)],
);

export type ConnectPostAudience = typeof connectPostAudienceTable.$inferSelect;

// ─── Saved posts (bookmarks) ────────────────────────────────────────────────
export const connectSavedPostsTable = pgTable(
  "connect_saved_posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    postId: uuid("post_id")
      .notNull()
      .references(() => communityPostsTable.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("connect_saved_posts_user_post_unique").on(t.userId, t.postId)],
);

export type ConnectSavedPost = typeof connectSavedPostsTable.$inferSelect;

// ─── Challenges ─────────────────────────────────────────────────────────────
export const connectChallengesTable = pgTable("connect_challenges", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  pillar: text("pillar").notNull().default("move"),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  createdByUserId: uuid("created_by_user_id").references(() => usersTable.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ConnectChallenge = typeof connectChallengesTable.$inferSelect;

export const connectChallengeMembersTable = pgTable(
  "connect_challenge_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    challengeId: uuid("challenge_id")
      .notNull()
      .references(() => connectChallengesTable.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    progressJson: jsonb("progress_json").notNull().default({}),
  },
  (t) => [unique("connect_challenge_members_unique").on(t.challengeId, t.userId)],
);

export type ConnectChallengeMember = typeof connectChallengeMembersTable.$inferSelect;

// ─── Stories (ephemeral) ────────────────────────────────────────────────────
export const connectStoriesTable = pgTable("connect_stories", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  mediaUrl: text("media_url").notNull(),
  pillar: text("pillar"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export type ConnectStory = typeof connectStoriesTable.$inferSelect;

// ─── Verification applications ──────────────────────────────────────────────
// Analogous in shape/lifecycle to `partnerApplicationsTable`: a user-submitted
// application reviewed by an admin. Approval is the ONLY path that may flip
// `usersTable.isVerified` — never done directly by a user-facing route.
export const CONNECT_ACCOUNT_TYPES = ["creator", "coach", "clinician", "brand", "other"] as const;
export type ConnectAccountType = (typeof CONNECT_ACCOUNT_TYPES)[number];

// "draft" — not yet submitted (default, never surfaced to admins).
// "submitted" — user submitted, awaiting an admin to pick it up.
// "under_review" — an admin has started reviewing it.
// "approved" / "rejected" — terminal outcomes.
// "needs_more_info" — admin asked for more info; user may resubmit (creates
// a fresh row via /verification/apply, superseding this one for status reads).
export const CONNECT_VERIFICATION_STATUSES = [
  "draft",
  "submitted",
  "under_review",
  "approved",
  "rejected",
  "needs_more_info",
] as const;
export type ConnectVerificationStatus = (typeof CONNECT_VERIFICATION_STATUSES)[number];

export const connectVerificationApplicationsTable = pgTable(
  "connect_verification_applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    accountType: text("account_type").notNull().default("creator"),
    links: jsonb("links").notNull().default([]),
    reason: text("reason").notNull().default(""),
    topics: jsonb("topics").notNull().default([]),
    healthDisclosureConsent: boolean("health_disclosure_consent").notNull().default(false),
    status: text("status").notNull().default("draft"),
    reviewNote: text("review_note"),
    reviewedByUserId: uuid("reviewed_by_user_id").references(() => usersTable.id, {
      onDelete: "set null",
    }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
);

export const insertConnectVerificationApplicationSchema = createInsertSchema(
  connectVerificationApplicationsTable,
).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertConnectVerificationApplication = z.infer<
  typeof insertConnectVerificationApplicationSchema
>;
export type ConnectVerificationApplication =
  typeof connectVerificationApplicationsTable.$inferSelect;

// ─── Notifications ──────────────────────────────────────────────────────────
export const CONNECT_NOTIFICATION_TYPES = [
  "friend_request",
  "friend_accept",
  "reaction",
  "comment",
  "challenge_invite",
  "verification_result",
] as const;
export type ConnectNotificationType = (typeof CONNECT_NOTIFICATION_TYPES)[number];

export const connectNotificationsTable = pgTable("connect_notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  payloadJson: jsonb("payload_json").notNull().default({}),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ConnectNotification = typeof connectNotificationsTable.$inferSelect;
