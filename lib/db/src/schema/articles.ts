import {
  pgTable,
  pgEnum,
  uuid,
  text,
  date,
  integer,
  boolean,
  timestamp,
  jsonb,
  unique,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const ARTICLE_STATUSES = ["draft", "published", "rejected"] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];
export const articleStatusEnum = pgEnum("article_status", ARTICLE_STATUSES);

export const ARTICLE_CATEGORIES = [
  "Schlaf",
  "Stress",
  "Fokus",
  "Körper",
  "Training",
  "Ernährung",
  "Regeneration",
] as const;
export type ArticleCategory = (typeof ARTICLE_CATEGORIES)[number];

/**
 * Daily AI-generated health education articles.
 * One article per day, generated at 04:00 UTC and safety-filtered before publishing.
 * Content is German, science-adjacent but lay-friendly, and score-personalized.
 */
export const articlesTable = pgTable("articles", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** ISO date the article is published for (YYYY-MM-DD). One article per date. */
  date: date("date").notNull().unique(),
  title: text("title").notNull(),
  subtitle: text("subtitle"),
  category: text("category").notNull(),
  /** JSON array of string tags */
  tags: jsonb("tags").notNull().default([]),
  /** Estimated reading time in minutes */
  readingTimeMin: integer("reading_time_min").notNull().default(4),
  /** Short teaser (2 sentences, used on the card) */
  teaser: text("teaser").notNull(),
  /** Full article intro paragraph */
  intro: text("intro").notNull(),
  /** Main body of the article */
  body: text("body").notNull(),
  /** How the article relates to FoodLoop's pillars / tracking */
  foodloopRelevance: text("foodloop_relevance").notNull(),
  /** A concrete thing the reader can do today */
  dailyAction: text("daily_action").notNull(),
  /** JSON array of 3 takeaway strings */
  summaryTakeaways: jsonb("summary_takeaways").notNull().default([]),
  /** Quiz question text */
  quizQuestion: text("quiz_question"),
  /** JSON array of 3 answer strings */
  quizAnswers: jsonb("quiz_answers").default([]),
  /** Index into quizAnswers of the correct answer (0-based) */
  correctAnswerIndex: integer("correct_answer_index"),
  /** Why this topic was chosen (score context, category rotation, etc.) */
  personalizationReason: text("personalization_reason"),
  /** Whether this article was AI-generated (vs. a manual/seed article) */
  createdByAi: boolean("created_by_ai").notNull().default(true),
  /** Whether the article safety filter passed */
  safetyPassed: boolean("safety_passed").notNull().default(false),
  /** Safety violations detected (JSON array of strings) */
  safetyViolations: jsonb("safety_violations").default([]),
  status: articleStatusEnum("status").notNull().default("draft"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertArticleSchema = createInsertSchema(articlesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertArticle = z.infer<typeof insertArticleSchema>;
export type Article = typeof articlesTable.$inferSelect;

/**
 * Tracks which articles a user has read and how far they got.
 */
export const articleReadsTable = pgTable("article_reads", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  articleId: uuid("article_id")
    .notNull()
    .references(() => articlesTable.id, { onDelete: "cascade" }),
  readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
  /** Whether the user scrolled to the end of the article */
  completed: boolean("completed").notNull().default(false),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  /** Whether the user answered the quiz */
  quizAnswered: boolean("quiz_answered").notNull().default(false),
  /** Whether the user answered correctly */
  quizCorrect: boolean("quiz_correct"),
  quizAnsweredAt: timestamp("quiz_answered_at", { withTimezone: true }),
  /** Knowledge points earned from this article (+10 read, +5 quiz correct) */
  knowledgePoints: integer("knowledge_points").notNull().default(0),
});

export const insertArticleReadSchema = createInsertSchema(articleReadsTable).omit({
  id: true,
  readAt: true,
});
export type InsertArticleRead = z.infer<typeof insertArticleReadSchema>;
export type ArticleRead = typeof articleReadsTable.$inferSelect;

/**
 * Articles bookmarked/saved by a user.
 */
export const articleSavesTable = pgTable("article_saves", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  articleId: uuid("article_id")
    .notNull()
    .references(() => articlesTable.id, { onDelete: "cascade" }),
  savedAt: timestamp("saved_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertArticleSaveSchema = createInsertSchema(articleSavesTable).omit({
  id: true,
  savedAt: true,
});
export type InsertArticleSave = z.infer<typeof insertArticleSaveSchema>;
export type ArticleSave = typeof articleSavesTable.$inferSelect;

/**
 * Admin-configurable article generation settings.
 * Stores topic priority/exclusion overrides and generation preferences.
 */
export const articleSettingsTable = pgTable("article_settings", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** JSON array of topic cluster ids to prioritize */
  prioritizedTopics: jsonb("prioritized_topics").notNull().default([]),
  /** JSON array of topic cluster ids to exclude */
  excludedTopics: jsonb("excluded_topics").notNull().default([]),
  updatedBy: uuid("updated_by").references(() => usersTable.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ArticleSettings = typeof articleSettingsTable.$inferSelect;

// ─── Article ↔ Product cross-links ───────────────────────────────────────────

export const ARTICLE_PRODUCT_RELATION_TYPES = ["primary", "supporting"] as const;
export type ArticleProductRelationType = (typeof ARTICLE_PRODUCT_RELATION_TYPES)[number];

/**
 * Explicit article ↔ shop-product cross-links.
 * Used to surface "Passende Produkte" on article detail pages and
 * "Wissenschaft dahinter" on product detail sheets.
 * Falls back to pillar-match if no explicit links exist for a given article/product.
 */
export const articleProductLinksTable = pgTable(
  "article_product_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    articleId: uuid("article_id")
      .notNull()
      .references(() => articlesTable.id, { onDelete: "cascade" }),
    /** FK to shop_products.id — enforced in migration; intentionally not a TS reference to avoid circular imports. */
    productId: uuid("product_id").notNull(),
    relationType: text("relation_type").notNull().default("supporting"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("apl_article_product_uniq").on(t.articleId, t.productId)],
);

export type ArticleProductLink = typeof articleProductLinksTable.$inferSelect;
export type InsertArticleProductLink = typeof articleProductLinksTable.$inferInsert;
