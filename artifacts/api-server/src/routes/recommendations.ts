import { Router, type IRouter } from "express";
import { and, asc, desc, eq } from "drizzle-orm";
import {
  db,
  scoresTable,
  recommendationsTable,
  type InsertRecommendation,
} from "@workspace/db";
import {
  buildRecommendations,
  type Recommendation as EngineRecommendation,
} from "@workspace/score-engine";
import {
  ListRecommendationsTodayResponse,
  GenerateRecommendationsBody,
  GenerateRecommendationsResponse,
  CompleteRecommendationResponse,
} from "@workspace/api-zod";
import { requireConsent } from "../lib/consent";
import { writeAudit } from "../lib/audit";
import { computeScoreResultForDate } from "../lib/health/score";

const router: IRouter = Router();

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

// Personalized recommendations are derived from health data → consent-gated.
router.use(requireConsent("health_metrics"));

function toInsert(
  userId: string,
  date: string,
  r: EngineRecommendation,
): InsertRecommendation {
  return {
    userId,
    date,
    category: r.type,
    priority: r.priority,
    recommendationText: r.title,
    reason: r.reason,
    inputMetricsJson: {
      type: r.type,
      pillar: r.pillar,
      action: r.action,
      confidence: r.confidence,
      engineId: r.id,
    },
    completed: false,
  };
}

/** Today's persisted recommendations (defaults to today). */
router.get("/today", async (req, res) => {
  const userId = req.dbUser!.id;
  const date = typeof req.query.date === "string" ? req.query.date : todayISO();
  const rows = await db
    .select()
    .from(recommendationsTable)
    .where(
      and(eq(recommendationsTable.userId, userId), eq(recommendationsTable.date, date)),
    )
    .orderBy(asc(recommendationsTable.priority));
  res.json(ListRecommendationsTodayResponse.parse(rows));
});

/** Generate (regenerate) recommendations from the deterministic score. */
router.post("/generate", async (req, res) => {
  const userId = req.dbUser!.id;
  const body = GenerateRecommendationsBody.parse(req.body ?? {});

  // Resolve the date to score against: explicit date, else the latest score.
  let date: string | undefined = body.date
    ? new Date(body.date).toISOString().slice(0, 10)
    : undefined;
  if (!date) {
    const [latest] = await db
      .select({ date: scoresTable.date })
      .from(scoresTable)
      .where(eq(scoresTable.userId, userId))
      .orderBy(desc(scoresTable.date))
      .limit(1);
    date = latest?.date ?? todayISO();
  }

  const result = await computeScoreResultForDate(userId, date);
  if (!result) {
    res.json(GenerateRecommendationsResponse.parse([]));
    return;
  }

  const recs = buildRecommendations(result).map((r) => toInsert(userId, date!, r));

  // Replace any existing recommendations for the day so re-generation is idempotent.
  await db
    .delete(recommendationsTable)
    .where(
      and(eq(recommendationsTable.userId, userId), eq(recommendationsTable.date, date!)),
    );

  const inserted = recs.length
    ? await db.insert(recommendationsTable).values(recs).returning()
    : [];

  await writeAudit(userId, "recommendations_generated", date, { count: inserted.length });
  res.json(GenerateRecommendationsResponse.parse(inserted));
});

/** Mark a recommendation completed. */
router.post("/:id/complete", async (req, res) => {
  const userId = req.dbUser!.id;
  const [row] = await db
    .update(recommendationsTable)
    .set({ completed: true })
    .where(
      and(
        eq(recommendationsTable.id, req.params.id),
        eq(recommendationsTable.userId, userId),
      ),
    )
    .returning();
  if (!row) {
    res.status(404).json({ error: "not_found", message: "No such recommendation" });
    return;
  }
  res.json(CompleteRecommendationResponse.parse(row));
});

export default router;
