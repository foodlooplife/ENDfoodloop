import { and, eq } from "drizzle-orm";
import {
  db,
  dailyHealthSummaryTable,
  outcomeFeedbackTable,
  recommendationsTable,
  type OutcomeFeedback,
} from "@workspace/db";
import {
  isOutcomeTrackedKind,
  computeOutcomeDelta,
} from "@workspace/score-engine";
import { summaryToDayMetrics } from "./score";

/** The recommendation's `inputMetricsJson` shape, as written by routes/recommendations.ts. */
interface RecommendationDetailsJson {
  kind?: string;
  metricKey?: string | null;
}

/**
 * Kap. 12 step 3 — outcome_delta = state(t+1) - expected_state_without_action(t+1),
 * computed only for Recovery Protocol / Move-Anpassung recommendations, reusing
 * the same deterministic baseline window the score engine already used for
 * day t (the "expected without action" state).
 *
 * Safe to call repeatedly: it upserts, and returns null (no-op) once there is
 * no day-t+1 summary yet or the recommendation's kind/metric isn't tracked.
 */
export async function computeAndStoreOutcomeDelta(
  userId: string,
  recommendationId: string,
): Promise<OutcomeFeedback | null> {
  const [rec] = await db
    .select()
    .from(recommendationsTable)
    .where(
      and(
        eq(recommendationsTable.id, recommendationId),
        eq(recommendationsTable.userId, userId),
      ),
    )
    .limit(1);
  if (!rec) return null;

  const details = (rec.inputMetricsJson ?? null) as RecommendationDetailsJson | null;
  const kind = details?.kind;
  const metricKey = details?.metricKey;
  if (!metricKey || !kind || !isOutcomeTrackedKind(kind)) return null;

  const summaries = await db
    .select()
    .from(dailyHealthSummaryTable)
    .where(eq(dailyHealthSummaryTable.userId, userId))
    .orderBy(dailyHealthSummaryTable.date);
  if (!summaries.length) return null;

  const days = summaries.map(summaryToDayMetrics);
  const tIdx = days.findIndex((d) => d.date === rec.date);
  if (tIdx < 0) return null;
  const nextDay = days[tIdx + 1];
  if (!nextDay) return null; // day t+1 hasn't landed yet

  // Same baseline window the engine used to score day t: prior days only.
  const baselineHistory = days.slice(0, tIdx);
  const result = computeOutcomeDelta(metricKey, baselineHistory, nextDay);
  if (!result) return null;

  const [saved] = await db
    .insert(outcomeFeedbackTable)
    .values({
      userId,
      recommendationId,
      date: rec.date,
      biometricMetricKey: result.metricKey,
      biometricDelta: result.actualValue - result.expectedBaseline,
      outcomeDelta: result.delta,
    })
    .onConflictDoUpdate({
      target: outcomeFeedbackTable.recommendationId,
      set: {
        biometricMetricKey: result.metricKey,
        biometricDelta: result.actualValue - result.expectedBaseline,
        outcomeDelta: result.delta,
        updatedAt: new Date(),
      },
    })
    .returning();
  return saved ?? null;
}

/**
 * Fetch (or lazily create) the feedback row for a recommendation, attempting
 * the outcome_delta backfill first so a GET right after day t+1 lands still
 * surfaces a fresh delta without a separate trigger.
 */
export async function getOrCreateOutcomeFeedback(
  userId: string,
  recommendationId: string,
): Promise<OutcomeFeedback | null> {
  await computeAndStoreOutcomeDelta(userId, recommendationId).catch(() => null);

  const [existing] = await db
    .select()
    .from(outcomeFeedbackTable)
    .where(eq(outcomeFeedbackTable.recommendationId, recommendationId))
    .limit(1);
  if (existing && existing.userId === userId) return existing;
  if (existing) return null; // belongs to a different user

  const [rec] = await db
    .select({ id: recommendationsTable.id, date: recommendationsTable.date })
    .from(recommendationsTable)
    .where(
      and(
        eq(recommendationsTable.id, recommendationId),
        eq(recommendationsTable.userId, userId),
      ),
    )
    .limit(1);
  if (!rec) return null;

  const [created] = await db
    .insert(outcomeFeedbackTable)
    .values({ userId, recommendationId, date: rec.date })
    .onConflictDoNothing({ target: outcomeFeedbackTable.recommendationId })
    .returning();
  if (created) return created;

  const [row] = await db
    .select()
    .from(outcomeFeedbackTable)
    .where(eq(outcomeFeedbackTable.recommendationId, recommendationId))
    .limit(1);
  return row ?? null;
}

export interface SubmitOutcomeFeedbackInput {
  adherenceStatus?: "done" | "not_done" | "skipped";
  subjectiveEffect?: "better" | "same" | "worse";
  safetyStatus?: "aborted" | "red_flag";
  safetyNote?: string;
}

/**
 * Upserts the user-submitted portion of a recommendation's feedback
 * (adherence / subjective effect / safety channel). Never touches
 * outcome_delta — that stays computeAndStoreOutcomeDelta's job.
 */
export async function submitOutcomeFeedback(
  userId: string,
  recommendationId: string,
  input: SubmitOutcomeFeedbackInput,
): Promise<OutcomeFeedback | null> {
  const [rec] = await db
    .select({ id: recommendationsTable.id, date: recommendationsTable.date })
    .from(recommendationsTable)
    .where(
      and(
        eq(recommendationsTable.id, recommendationId),
        eq(recommendationsTable.userId, userId),
      ),
    )
    .limit(1);
  if (!rec) return null;

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (input.adherenceStatus !== undefined) patch.adherenceStatus = input.adherenceStatus;
  if (input.subjectiveEffect !== undefined) patch.subjectiveEffect = input.subjectiveEffect;
  if (input.safetyStatus !== undefined) patch.safetyStatus = input.safetyStatus;
  if (input.safetyNote !== undefined) patch.safetyNote = input.safetyNote;

  const [saved] = await db
    .insert(outcomeFeedbackTable)
    .values({
      userId,
      recommendationId,
      date: rec.date,
      adherenceStatus: input.adherenceStatus ?? null,
      subjectiveEffect: input.subjectiveEffect ?? null,
      safetyStatus: input.safetyStatus ?? null,
      safetyNote: input.safetyNote ?? null,
    })
    .onConflictDoUpdate({
      target: outcomeFeedbackTable.recommendationId,
      set: patch,
    })
    .returning();
  return saved ?? null;
}
