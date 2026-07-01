/**
 * Articles routes — daily AI-generated health-education articles.
 *
 * Public routes (no auth required):
 *   GET  /api/articles/today        — today's published article
 *   GET  /api/articles/:id          — single article by id
 *   GET  /api/articles              — archive (paginated, filterable)
 *
 * Authenticated user routes:
 *   POST   /api/articles/:id/read   — mark article started/completed + quiz
 *   POST   /api/articles/:id/save   — bookmark article
 *   DELETE /api/articles/:id/save   — remove bookmark
 *
 * Internal admin routes (API-key guarded):
 *   POST /api/articles/generate-today — trigger daily generation (cron)
 *
 * Admin dashboard routes (role="admin"):
 *   GET   /api/admin/articles          — list articles with stats
 *   PATCH /api/admin/articles/:id      — update title/content/status
 *   GET   /api/admin/article-settings  — get topic settings
 *   POST  /api/admin/article-settings  — update topic settings
 */

import { Router, type IRouter, type Request, type Response } from "express";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  db,
  articlesTable,
  articleReadsTable,
  articleSavesTable,
  articleSettingsTable,
  articleProductLinksTable,
  shopProductsTable,
} from "@workspace/db";
import { requireAuth, requireRole, tryAuth } from "../lib/auth";
import { generateArticle, type ArticleScoreContext } from "../lib/article/generator";
import {
  checkArticleSafety,
  articleToScanText,
  ARTICLE_DISCLAIMER,
} from "../lib/article/safety";
import { logger } from "../lib/logger";
import { SEED_ARTICLES_JSON } from "../lib/article/seedArticles";

const router: IRouter = Router();

// ── Helpers ──────────────────────────────────────────────────────────────────

function todayDateStr(): string {
  return new Date().toISOString().split("T")[0] as string;
}

/** Compute reading streak (consecutive days with completed=true). */
async function computeStreak(userId: string): Promise<number> {
  const reads = await db
    .select({
      date: articlesTable.date,
      completed: articleReadsTable.completed,
    })
    .from(articleReadsTable)
    .innerJoin(articlesTable, eq(articleReadsTable.articleId, articlesTable.id))
    .where(
      and(eq(articleReadsTable.userId, userId), eq(articleReadsTable.completed, true)),
    )
    .orderBy(desc(articlesTable.date));

  if (reads.length === 0) return 0;

  let streak = 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = 0; i < reads.length; i++) {
    const expectedDate = new Date(today);
    expectedDate.setDate(today.getDate() - i);
    const expectedStr = expectedDate.toISOString().split("T")[0];
    if (reads[i]?.date === expectedStr) {
      streak++;
    } else {
      break;
    }
  }

  return streak;
}

/** Compute total knowledge points for a user. */
async function computeKnowledgePoints(userId: string): Promise<number> {
  const result = await db
    .select({ total: sql<number>`sum(${articleReadsTable.knowledgePoints})` })
    .from(articleReadsTable)
    .where(eq(articleReadsTable.userId, userId));
  return Number(result[0]?.total ?? 0);
}

/** Get or create article settings (singleton row). */
async function getSettings(): Promise<{
  prioritizedTopics: string[];
  excludedTopics: string[];
}> {
  const rows = await db.select().from(articleSettingsTable).limit(1);
  if (rows.length > 0) {
    return {
      prioritizedTopics: (rows[0]!.prioritizedTopics as string[]) ?? [],
      excludedTopics: (rows[0]!.excludedTopics as string[]) ?? [],
    };
  }
  return { prioritizedTopics: [], excludedTopics: [] };
}

/** Seed article for the given date (deterministic rotation). */
function getSeedForDate(dateStr: string) {
  const dayOfYear = Math.floor(
    (new Date(dateStr).getTime() - new Date(new Date(dateStr).getFullYear(), 0, 0).getTime()) /
      86400000,
  );
  const seed = SEED_ARTICLES_JSON[dayOfYear % SEED_ARTICLES_JSON.length]!;
  return { ...seed, date: dateStr, id: `seed-${dayOfYear}` };
}

// ── Internal cron route: generate today's article ────────────────────────────

const GENERATE_API_KEY = process.env["ARTICLE_GENERATE_KEY"] ?? "";

router.post("/generate-today", async (req: Request, res: Response) => {
  // API key guard — always enforced; endpoint is not public.
  // If ARTICLE_GENERATE_KEY is unset the service is misconfigured — deny all.
  const apiKey = req.headers["x-api-key"];
  if (!GENERATE_API_KEY || apiKey !== GENERATE_API_KEY) {
    res.status(403).json({ error: "forbidden" });
    return;
  }

  const dateStr = (req.body as { date?: string }).date ?? todayDateStr();

  // Check if article already exists for this date
  const existing = await db
    .select({ id: articlesTable.id, status: articlesTable.status })
    .from(articlesTable)
    .where(eq(articlesTable.date, dateStr))
    .limit(1);

  if (existing.length > 0 && existing[0]!.status === "published") {
    res.json({ message: "already_exists", articleId: existing[0]!.id });
    return;
  }

  const settings = await getSettings();

  const scoreCtx: ArticleScoreContext | null =
    (req.body as { scoreContext?: ArticleScoreContext }).scoreContext ?? null;

  try {
    const result = await generateArticle(
      dateStr,
      scoreCtx,
      settings.excludedTopics,
      settings.prioritizedTopics,
    );

    if (!result) {
      // AI unavailable — insert a seed article
      const seed = getSeedForDate(dateStr);
      const seedData = {
        date: dateStr,
        title: seed.title,
        subtitle: seed.subtitle,
        category: seed.category,
        tags: seed.tags,
        readingTimeMin: seed.readingTimeMin,
        teaser: seed.teaser,
        intro: seed.intro,
        body: seed.body,
        foodloopRelevance: seed.foodloopRelevance,
        dailyAction: seed.dailyAction,
        summaryTakeaways: seed.summaryTakeaways,
        quizQuestion: seed.quizQuestion,
        quizAnswers: seed.quizAnswers,
        correctAnswerIndex: seed.correctAnswerIndex,
        personalizationReason: seed.personalizationReason,
        createdByAi: false,
        safetyPassed: true,
        status: "published" as const,
        publishedAt: new Date(),
      };

      const [inserted] = await db
        .insert(articlesTable)
        .values(seedData)
        .onConflictDoUpdate({
          target: articlesTable.date,
          set: {
            title: seedData.title,
            subtitle: seedData.subtitle,
            category: seedData.category,
            teaser: seedData.teaser,
            intro: seedData.intro,
            body: seedData.body,
            foodloopRelevance: seedData.foodloopRelevance,
            dailyAction: seedData.dailyAction,
            summaryTakeaways: seedData.summaryTakeaways,
            quizQuestion: seedData.quizQuestion,
            quizAnswers: seedData.quizAnswers,
            correctAnswerIndex: seedData.correctAnswerIndex,
            personalizationReason: seedData.personalizationReason,
            status: "published" as const,
            updatedAt: new Date(),
          },
        })
        .returning({ id: articlesTable.id });

      res.json({ message: "seed_used", articleId: inserted?.id });
      return;
    }

    const { data, topicCategory, safetyPassed, safetyViolations } = result;

    const articleData = {
      date: dateStr,
      title: data.title,
      subtitle: data.subtitle,
      category: topicCategory,
      tags: [],
      readingTimeMin: data.readingTimeMin,
      teaser: data.teaser,
      intro: data.intro,
      body: data.body,
      foodloopRelevance: data.foodloopRelevance,
      dailyAction: data.dailyAction,
      summaryTakeaways: data.summaryTakeaways,
      quizQuestion: data.quizQuestion,
      quizAnswers: data.quizAnswers,
      correctAnswerIndex: data.correctAnswerIndex,
      personalizationReason: data.personalizationReason,
      createdByAi: true,
      safetyPassed,
      safetyViolations,
      status: safetyPassed ? ("published" as const) : ("draft" as const),
      publishedAt: safetyPassed ? new Date() : undefined,
    };

    const [inserted] = await db
      .insert(articlesTable)
      .values(articleData)
      .onConflictDoUpdate({
        target: articlesTable.date,
        set: {
          title: articleData.title,
          subtitle: articleData.subtitle,
          category: articleData.category,
          teaser: articleData.teaser,
          intro: articleData.intro,
          body: articleData.body,
          foodloopRelevance: articleData.foodloopRelevance,
          dailyAction: articleData.dailyAction,
          summaryTakeaways: articleData.summaryTakeaways,
          quizQuestion: articleData.quizQuestion,
          quizAnswers: articleData.quizAnswers,
          correctAnswerIndex: articleData.correctAnswerIndex,
          personalizationReason: articleData.personalizationReason,
          createdByAi: true,
          safetyPassed: articleData.safetyPassed,
          safetyViolations: articleData.safetyViolations,
          status: articleData.status,
          publishedAt: articleData.publishedAt ?? undefined,
          updatedAt: new Date(),
        },
      })
      .returning({ id: articlesTable.id });

    res.json({ message: "generated", articleId: inserted?.id, safetyPassed });
  } catch (err) {
    logger.error({ err }, "Article generation failed");
    res.status(500).json({ error: "generation_failed" });
  }
});

// ── Public: today's article ──────────────────────────────────────────────────

// Maps a pillar key to the primary article category used in daily_articles.
const PILLAR_TO_CATEGORY: Record<string, string> = {
  recover: "Regeneration",
  mind: "Stress",
  move: "Training",
  fuel: "Ernährung",
};

router.get("/today", tryAuth, async (req: Request, res: Response) => {
  const dateStr = todayDateStr();
  const { pillar } = req.query as Record<string, string | undefined>;
  const targetCategory = pillar ? PILLAR_TO_CATEGORY[pillar] : undefined;

  // When a pillar is requested: try today's article in that category, fall back
  // to the most-recent published article in that category, then seed.
  if (targetCategory) {
    const pillarRows = await db
      .select()
      .from(articlesTable)
      .where(and(eq(articlesTable.category, targetCategory), eq(articlesTable.status, "published")))
      .orderBy(desc(articlesTable.date))
      .limit(1);

    if (pillarRows.length > 0) {
      res.json({ ...pillarRows[0]!, disclaimer: ARTICLE_DISCLAIMER });
      return;
    }

    // No DB article for this pillar — return pillar-matched seed
    const dayOfYear = Math.floor(
      (Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000,
    );
    const pillarSeeds = SEED_ARTICLES_JSON.filter(
      (s: { category?: string }) => s.category === targetCategory,
    );
    const seed = pillarSeeds.length > 0
      ? pillarSeeds[dayOfYear % pillarSeeds.length]
      : getSeedForDate(dateStr);
    res.json({ ...seed, date: dateStr, disclaimer: ARTICLE_DISCLAIMER });
    return;
  }

  const rows = await db
    .select()
    .from(articlesTable)
    .where(and(eq(articlesTable.date, dateStr), eq(articlesTable.status, "published")))
    .limit(1);

  if (rows.length > 0) {
    const article = rows[0]!;

    // Annotate read/saved state when authenticated
    const userId = req.dbUser?.id;
    let isRead = false;
    let isSaved = false;
    if (userId) {
      const [readRow, saveRow] = await Promise.all([
        db
          .select({ completed: articleReadsTable.completed })
          .from(articleReadsTable)
          .where(
            and(
              eq(articleReadsTable.userId, userId),
              eq(articleReadsTable.articleId, article.id),
            ),
          )
          .limit(1),
        db
          .select({ articleId: articleSavesTable.articleId })
          .from(articleSavesTable)
          .where(
            and(
              eq(articleSavesTable.userId, userId),
              eq(articleSavesTable.articleId, article.id),
            ),
          )
          .limit(1),
      ]);
      isRead = (readRow[0]?.completed ?? false);
      isSaved = saveRow.length > 0;
    }

    res.json({
      ...article,
      read: isRead,
      saved: isSaved,
      disclaimer: ARTICLE_DISCLAIMER,
    });
    return;
  }

  // No article for today — return seed
  const seed = getSeedForDate(dateStr);
  res.json({ ...seed, disclaimer: ARTICLE_DISCLAIMER });
});

// ── Public: archive list ─────────────────────────────────────────────────────

router.get("/", tryAuth, async (req: Request, res: Response) => {
  const { category, page = "1", limit = "20", saved } = req.query as Record<string, string>;
  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10)));
  const offset = (pageNum - 1) * limitNum;

  const userId = (req as any).dbUser?.id as string | undefined;

  // "saved" filter requires auth — resolve bookmarked article ids first
  let savedArticleIds: string[] | null = null;
  if (saved === "1") {
    if (!userId) {
      res.json({ articles: [], page: pageNum, limit: limitNum });
      return;
    }
    const saves = await db
      .select({ articleId: articleSavesTable.articleId })
      .from(articleSavesTable)
      .where(eq(articleSavesTable.userId, userId));
    savedArticleIds = saves.map((s) => s.articleId);
    if (savedArticleIds.length === 0) {
      res.json({ articles: [], page: pageNum, limit: limitNum });
      return;
    }
  }

  // Build WHERE conditions
  const conditions = [eq(articlesTable.status, "published")];
  if (category) conditions.push(eq(articlesTable.category, category));
  if (savedArticleIds !== null) conditions.push(inArray(articlesTable.id, savedArticleIds));

  const articles = await db
    .select({
      id: articlesTable.id,
      date: articlesTable.date,
      title: articlesTable.title,
      subtitle: articlesTable.subtitle,
      category: articlesTable.category,
      tags: articlesTable.tags,
      readingTimeMin: articlesTable.readingTimeMin,
      teaser: articlesTable.teaser,
      status: articlesTable.status,
      publishedAt: articlesTable.publishedAt,
    })
    .from(articlesTable)
    .where(and(...conditions))
    .orderBy(desc(articlesTable.date))
    .limit(limitNum)
    .offset(offset);

  // Annotate with read/save status when authenticated
  let readMap: Map<string, boolean> = new Map();
  let saveSet: Set<string> = new Set();

  if (userId) {
    const articleIds = articles.map((a) => a.id);
    if (articleIds.length > 0) {
      const reads = await db
        .select({ articleId: articleReadsTable.articleId, completed: articleReadsTable.completed })
        .from(articleReadsTable)
        .where(
          and(
            eq(articleReadsTable.userId, userId),
            inArray(articleReadsTable.articleId, articleIds),
          ),
        );
      reads.forEach((r) => readMap.set(r.articleId, r.completed));

      const saves = await db
        .select({ articleId: articleSavesTable.articleId })
        .from(articleSavesTable)
        .where(
          and(
            eq(articleSavesTable.userId, userId),
            inArray(articleSavesTable.articleId, articleIds),
          ),
        );
      saves.forEach((s) => saveSet.add(s.articleId));
    }
  }

  const withMeta = articles.map((a) => ({
    ...a,
    read: readMap.get(a.id) ?? false,
    saved: saveSet.has(a.id),
  }));

  res.json({ articles: withMeta, page: pageNum, limit: limitNum });
});

// ── Public: single article ───────────────────────────────────────────────────

router.get("/:id", tryAuth, async (req: Request, res: Response) => {
  const { id } = req.params as { id: string };

  const rows = await db
    .select()
    .from(articlesTable)
    .where(and(eq(articlesTable.id, id), eq(articlesTable.status, "published")))
    .limit(1);

  if (rows.length === 0) {
    res.status(404).json({ error: "not_found" });
    return;
  }

  res.json({ ...rows[0]!, disclaimer: ARTICLE_DISCLAIMER });
});

// ── Authenticated: mark read ─────────────────────────────────────────────────

router.post("/:id/read", requireAuth, async (req: Request, res: Response) => {
  const { id } = req.params as { id: string };
  const userId = req.dbUser!.id;
  const { completed = false, quizAnswered = false, quizCorrect = false } = req.body as {
    completed?: boolean;
    quizAnswered?: boolean;
    quizCorrect?: boolean;
  };

  const article = await db
    .select({ id: articlesTable.id })
    .from(articlesTable)
    .where(eq(articlesTable.id, id))
    .limit(1);

  if (article.length === 0) {
    res.status(404).json({ error: "not_found" });
    return;
  }

  // Upsert read record
  const existing = await db
    .select()
    .from(articleReadsTable)
    .where(
      and(eq(articleReadsTable.userId, userId), eq(articleReadsTable.articleId, id)),
    )
    .limit(1);

  const basePoints = completed && !existing[0]?.completed ? 10 : 0;
  const quizPoints = quizAnswered && quizCorrect && !existing[0]?.quizAnswered ? 5 : 0;
  const newPoints = (existing[0]?.knowledgePoints ?? 0) + basePoints + quizPoints;

  if (existing.length === 0) {
    await db.insert(articleReadsTable).values({
      userId,
      articleId: id,
      completed,
      completedAt: completed ? new Date() : undefined,
      quizAnswered,
      quizCorrect,
      quizAnsweredAt: quizAnswered ? new Date() : undefined,
      knowledgePoints: newPoints,
    });
  } else {
    await db
      .update(articleReadsTable)
      .set({
        completed: completed || existing[0]!.completed,
        completedAt: completed && !existing[0]!.completed ? new Date() : existing[0]!.completedAt,
        quizAnswered: quizAnswered || existing[0]!.quizAnswered,
        quizCorrect: quizAnswered ? quizCorrect : existing[0]!.quizCorrect,
        quizAnsweredAt:
          quizAnswered && !existing[0]!.quizAnswered
            ? new Date()
            : existing[0]!.quizAnsweredAt,
        knowledgePoints: newPoints,
      })
      .where(
        and(eq(articleReadsTable.userId, userId), eq(articleReadsTable.articleId, id)),
      );
  }

  const [streak, knowledgePoints] = await Promise.all([
    computeStreak(userId),
    computeKnowledgePoints(userId),
  ]);

  res.json({ ok: true, streak, knowledgePoints, pointsEarned: basePoints + quizPoints });
});

// ── Authenticated: save / unsave ─────────────────────────────────────────────

router.post("/:id/save", requireAuth, async (req: Request, res: Response) => {
  const { id } = req.params as { id: string };
  const userId = req.dbUser!.id;

  const article = await db
    .select({ id: articlesTable.id })
    .from(articlesTable)
    .where(eq(articlesTable.id, id))
    .limit(1);

  if (article.length === 0) {
    res.status(404).json({ error: "not_found" });
    return;
  }

  const existing = await db
    .select()
    .from(articleSavesTable)
    .where(
      and(eq(articleSavesTable.userId, userId), eq(articleSavesTable.articleId, id)),
    )
    .limit(1);

  if (existing.length === 0) {
    await db.insert(articleSavesTable).values({ userId, articleId: id });
  }

  res.json({ ok: true, saved: true });
});

router.delete("/:id/save", requireAuth, async (req: Request, res: Response) => {
  const { id } = req.params as { id: string };
  const userId = req.dbUser!.id;

  await db
    .delete(articleSavesTable)
    .where(
      and(eq(articleSavesTable.userId, userId), eq(articleSavesTable.articleId, id)),
    );

  res.json({ ok: true, saved: false });
});

// ── GET /api/articles/:id/products ────────────────────────────────────────────
// Returns up to 3 shop products linked to this article.
// Tries explicit article_product_links first; falls back to pillar-matched products.
function articleCategoryToPillar(category: string): string {
  const MAP: Record<string, string> = {
    Schlaf: "recover",
    Regeneration: "recover",
    Stress: "mind",
    Fokus: "mind",
    Training: "move",
    Körper: "move",
    Ernährung: "fuel",
  };
  return MAP[category] ?? "recover";
}

router.get("/:id/products", tryAuth, async (req: Request, res: Response) => {
  const { id } = req.params as { id: string };
  try {
    const links = await db
      .select({ product: shopProductsTable })
      .from(articleProductLinksTable)
      .innerJoin(shopProductsTable, eq(articleProductLinksTable.productId, shopProductsTable.id))
      .where(
        and(
          eq(articleProductLinksTable.articleId, id),
          eq(shopProductsTable.active, true),
        ),
      )
      .orderBy(asc(articleProductLinksTable.relationType))
      .limit(3);

    if (links.length > 0) {
      res.json(links.map((l) => l.product));
      return;
    }

    const articleRows = await db
      .select({ category: articlesTable.category })
      .from(articlesTable)
      .where(eq(articlesTable.id, id))
      .limit(1);

    if (articleRows.length === 0) {
      res.json([]);
      return;
    }

    const pillar = articleCategoryToPillar(articleRows[0]!.category);
    const products = await db
      .select()
      .from(shopProductsTable)
      .where(and(eq(shopProductsTable.pillar, pillar), eq(shopProductsTable.active, true)))
      .orderBy(asc(shopProductsTable.evidenceTier))
      .limit(3);

    res.json(products);
  } catch (err) {
    req.log?.error({ err }, "GET /articles/:id/products failed");
    res.json([]);
  }
});

export default router;
