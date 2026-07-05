import { Router, type IRouter } from "express";
import { and, asc, desc, eq, lte } from "drizzle-orm";
import { db, scoresTable } from "@workspace/db";
import {
  GetScoreTodayResponse,
  ListScoreHistoryResponse,
  GetScoreExplanationResponse,
  GetScoreModelChangesResponse,
  RecomputeScoresBody,
  RecomputeScoresResponse,
} from "@workspace/api-zod";
import { requireConsent } from "../lib/consent";
import { writeAudit } from "../lib/audit";
import {
  recomputeScoresForUser,
  explanationFor,
  computeModelVersionChange,
  type ScoreExplanationPayload,
} from "../lib/health/score";
import { computeScoreResultForDate } from "../lib/health/score";

const router: IRouter = Router();

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

// All score reads are personal health data → consent-gated.
router.use(requireConsent("health_metrics"));

/** Today's score (most recent score up to and including today). */
router.get("/today", async (req, res) => {
  const userId = req.dbUser!.id;
  const [row] = await db
    .select()
    .from(scoresTable)
    .where(and(eq(scoresTable.userId, userId), lte(scoresTable.date, todayISO())))
    .orderBy(desc(scoresTable.date))
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "not_found", message: "No score for today" });
    return;
  }
  res.json(GetScoreTodayResponse.parse(row));
});

/** Trend series (date + total), most recent `window` days. */
router.get("/history", async (req, res) => {
  const userId = req.dbUser!.id;
  const window =
    typeof req.query.window === "string" ? Math.max(1, Number(req.query.window) || 30) : 30;
  const rows = await db
    .select({ date: scoresTable.date, total: scoresTable.biologicalScore })
    .from(scoresTable)
    .where(eq(scoresTable.userId, userId))
    .orderBy(asc(scoresTable.date));
  const series = rows
    .filter((r) => r.total != null)
    .map((r) => ({ date: r.date, total: r.total as number }))
    .slice(-window);
  res.json(ListScoreHistoryResponse.parse(series));
});

/** Deterministic explanation for a date (defaults to the latest score). */
router.get("/explanation", async (req, res) => {
  const userId = req.dbUser!.id;
  const date = typeof req.query.date === "string" ? req.query.date : undefined;

  const [row] = await db
    .select()
    .from(scoresTable)
    .where(
      date
        ? and(eq(scoresTable.userId, userId), eq(scoresTable.date, date))
        : eq(scoresTable.userId, userId),
    )
    .orderBy(desc(scoresTable.date))
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "not_found", message: "No score to explain" });
    return;
  }

  // Prefer the explanation persisted alongside the score; recompute as a
  // fallback so the response always matches the deterministic engine.
  let payload = row.explanationJson as ScoreExplanationPayload | null;
  if (!payload) {
    const result = await computeScoreResultForDate(userId, row.date);
    if (result) payload = explanationFor(result);
  }
  if (!payload) {
    res.status(404).json({ error: "not_found", message: "No score to explain" });
    return;
  }

  res.json(
    GetScoreExplanationResponse.parse({
      date: row.date,
      total: row.biologicalScore ?? 0,
      ...payload,
    }),
  );
});

/**
 * Read-only "what changed" note: did a model/policy update recently change how
 * the score is computed? Pure read of the version fields already stamped on
 * stored score rows — never recomputes the score.
 */
router.get("/model-changes", async (req, res) => {
  const userId = req.dbUser!.id;
  const change = await computeModelVersionChange(userId);
  res.json(GetScoreModelChangesResponse.parse(change));
});

/** Recompute and persist scores from the stored daily summaries. */
router.post("/recompute", async (req, res) => {
  const userId = req.dbUser!.id;
  const body = RecomputeScoresBody.parse(req.body ?? {});
  const dates =
    body.dates && body.dates.length
      ? body.dates.map((d) => new Date(d).toISOString().slice(0, 10))
      : undefined;
  const scores = await recomputeScoresForUser(userId, dates);
  await writeAudit(userId, "scores_recomputed", undefined, { count: scores.length });
  res.json(RecomputeScoresResponse.parse(scores));
});

export default router;
