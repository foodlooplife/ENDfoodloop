/**
 * articleGenerationScheduler
 *
 * Fires daily at 04:00 UTC and generates (or seeds) today's health article.
 * Uses the same generation + safety pipeline as the admin-facing route.
 * Idempotent: skips if a published article for today already exists.
 */
import { schedule } from "node-cron";
import { eq } from "drizzle-orm";
import { db, articlesTable, articleSettingsTable } from "@workspace/db";
import { generateArticle } from "./article/generator";
import { SEED_ARTICLES_JSON } from "./article/seedArticles";
import { logger } from "./logger";

function todayDateStr(): string {
  return new Date().toISOString().split("T")[0] as string;
}

function getSeedForDate(dateStr: string) {
  const dayOfYear = Math.floor(
    (new Date(dateStr).getTime() -
      new Date(new Date(dateStr).getFullYear(), 0, 0).getTime()) /
      86400000,
  );
  const seed = SEED_ARTICLES_JSON[dayOfYear % SEED_ARTICLES_JSON.length]!;
  return { ...seed, date: dateStr, id: `seed-${dayOfYear}` };
}

export async function runDailyArticleGeneration(dateStr?: string): Promise<void> {
  const date = dateStr ?? todayDateStr();
  const log = logger.child({ scope: "articleGenerationScheduler", date });

  // Idempotency: skip if already published
  const existing = await db
    .select({ id: articlesTable.id, status: articlesTable.status })
    .from(articlesTable)
    .where(eq(articlesTable.date, date))
    .limit(1);

  if (existing.length > 0 && existing[0]!.status === "published") {
    log.info({ articleId: existing[0]!.id }, "Article already published for today — skipping");
    return;
  }
  // 'rejected' or 'draft' articles: regenerate content in-place via upsert (preserves FK refs).

  // Load topic settings
  const settingsRows = await db.select().from(articleSettingsTable).limit(1);
  const excludedTopics = (settingsRows[0]?.excludedTopics as string[]) ?? [];
  const prioritizedTopics = (settingsRows[0]?.prioritizedTopics as string[]) ?? [];

  try {
    const result = await generateArticle(date, null, excludedTopics, prioritizedTopics);

    if (!result) {
      // AI unavailable — store seed article
      const seed = getSeedForDate(date);
      const seedData = {
        date,
        title: seed.title,
        subtitle: seed.subtitle,
        category: seed.category,
        tags: [] as string[],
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
      await db
        .insert(articlesTable)
        .values(seedData)
        .onConflictDoUpdate({
          target: articlesTable.date,
          set: { ...seedData, updatedAt: new Date() },
        });
      log.info("AI unavailable — seed article stored for today");
      return;
    }

    const { data, topicCategory, safetyPassed, safetyViolations } = result;
    const articleData = {
      date,
      title: data.title,
      subtitle: data.subtitle,
      category: topicCategory,
      tags: [] as string[],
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

    await db
      .insert(articlesTable)
      .values(articleData)
      .onConflictDoUpdate({
        target: articlesTable.date,
        set: { ...articleData, updatedAt: new Date() },
      });

    log.info({ safetyPassed, topicCategory }, "Daily article generation complete");
  } catch (err) {
    log.error({ err }, "Daily article generation failed — will serve seed fallback via /today");
  }
}

/**
 * Registers the daily 04:00 UTC cron job. Call once at server startup.
 */
export function startArticleGenerationScheduler(): void {
  // "0 4 * * *" = every day at 04:00 UTC
  schedule("0 4 * * *", () => {
    logger.info("Article generation scheduler: daily tick at 04:00 UTC");
    runDailyArticleGeneration().catch((err) =>
      logger.error({ err }, "Article generation scheduler: unhandled error"),
    );
  });
  logger.info("Article generation scheduler started (fires daily at 04:00 UTC)");
}
