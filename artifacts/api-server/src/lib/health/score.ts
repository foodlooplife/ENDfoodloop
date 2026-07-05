import { and, desc, eq } from "drizzle-orm";
import {
  db,
  dailyHealthSummaryTable,
  scoresTable,
  type DailyHealthSummary,
  type InsertScore,
} from "@workspace/db";
import {
  deriveModelVersionChange,
  type ModelVersionChange,
  type VersionRow,
} from "./modelVersionChange";
import {
  computeScore,
  categoryOf,
  categoryLabelDE,
  categoryInterpretation,
  PILLAR_META,
  CURRENT_MODEL_VERSIONS,
  type DayMetrics,
  type PillarKey,
  type ScoreResult,
  type ScoreSafetyInfo,
} from "@workspace/score-engine";

/**
 * Map a normalized daily summary onto the full DayMetrics the score engine
 * needs. Wearable imports cover the Recover/Move signals; fields a wearable
 * cannot provide (nutrition, subjective check-ins, mobility) fall back to
 * neutral baselines so an absence of data neither invents nor distorts the
 * score. The deterministic engine is the single source of truth.
 */
export function summaryToDayMetrics(s: DailyHealthSummary): DayMetrics {
  const num = (v: number | null | undefined, fallback: number) =>
    v == null || Number.isNaN(v) ? fallback : v;

  // stressIndex (0-100, higher worse) -> subjective 1-5 scale.
  const stress = s.stressIndex != null ? 1 + (num(s.stressIndex, 50) / 100) * 4 : 2.5;
  // recoveryIndex (0-100) -> subjective recovery 1-5.
  const subjectiveRecovery =
    s.recoveryIndex != null ? 1 + (num(s.recoveryIndex, 60) / 100) * 4 : 3;

  const proteinTarget = 120;
  const calorieTarget = 2200;

  // Orval coerces ISO date strings to Date objects when it deserialises API
  // responses, so s.date may arrive as a Date at runtime even though the type
  // says string. Normalise unconditionally so the score engine always receives
  // a plain YYYY-MM-DD string regardless of which call path reached us.
  const dateStr =
    (s.date as unknown) instanceof Date
      ? (s.date as unknown as Date).toISOString().slice(0, 10)
      : s.date;

  return {
    date: dateStr,
    // Recover (from wearable)
    hrv: num(s.avgHrv, 55),
    restingHR: num(s.restingHr, 60),
    sleepDuration: num(s.sleepDuration, 420),
    sleepEfficiency: 90,
    sleepConsistency: 75,
    subjectiveRecovery,
    // Move (from wearable)
    steps: num(s.steps, 6000),
    activeMinutes: num(s.exerciseMinutes, 30),
    trainingLoad: num(s.trainingLoad, 60),
    mobilityMinutes: 10,
    soreness: 2,
    goalAdherence: 70,
    // Fuel (neutral baselines — not provided by wearables)
    protein: proteinTarget * 0.8,
    proteinTarget,
    fiber: 25,
    hydration: 2.5,
    calories: calorieTarget,
    calorieTarget,
    mealTimingScore: 70,
    supplementAdherence: 0.5,
    // Mind
    stress,
    mood: 3.5,
    focus: 3.5,
    breathworkDone: false,
  };
}

export interface ScoreExplanationPayload {
  /** Unified FoodLoop Score (0-100). Same value as `total`/`biologicalScore` in the DB row. */
  score: number;
  category: string;
  categoryLabel: string;
  interpretation: string;
  confidence: number;
  pillars: {
    key: PillarKey;
    label: string;
    score: number;
    weight: number;
    confidence: number;
    dataIncomplete: boolean;
  }[];
  drivers: ScoreResult["drivers"];
  topDriver: ScoreResult["topDriver"];
  topBlocker: ScoreResult["topBlocker"];
  bestNextAction: string;
  safety: ScoreSafetyInfo;
}

function explanationFor(result: ScoreResult): ScoreExplanationPayload {
  return {
    score: result.total,
    category: result.category,
    categoryLabel: categoryLabelDE(result.category),
    interpretation: categoryInterpretation(result.category),
    confidence: result.confidence,
    pillars: (Object.keys(result.pillars) as PillarKey[]).map((k) => ({
      key: k,
      label: PILLAR_META[k].label,
      score: result.pillars[k].score,
      weight: result.pillars[k].weight,
      confidence: result.pillars[k].confidence,
      dataIncomplete: result.pillars[k].dataIncomplete,
    })),
    drivers: result.drivers,
    topDriver: result.topDriver,
    topBlocker: result.topBlocker,
    bestNextAction: result.bestNextAction,
    safety: result.safety,
  };
}

function toInsertScore(userId: string, result: ScoreResult): InsertScore {
  return {
    userId,
    date: result.date,
    foodloopLifeScore: result.total,
    biologicalScore: result.total,
    recoverScore: result.pillars.recover.score,
    moveScore: result.pillars.move.score,
    fuelScore: result.pillars.fuel.score,
    mindScore: result.pillars.mind.score,
    consistencyScore: null,
    lifestyleScore: null,
    explanationJson: explanationFor(result),
    ...CURRENT_MODEL_VERSIONS,
  };
}

/**
 * Recompute and persist scores for a user. When `onlyDates` is given, only
 * those days are upserted (but the full history is still used as the baseline
 * window so each day's score is the genuine engine output). Returns the rows
 * written, newest first.
 */
export async function recomputeScoresForUser(
  userId: string,
  onlyDates?: string[],
): Promise<(typeof scoresTable.$inferSelect)[]> {
  const summaries = await db
    .select()
    .from(dailyHealthSummaryTable)
    .where(eq(dailyHealthSummaryTable.userId, userId))
    .orderBy(dailyHealthSummaryTable.date);

  if (!summaries.length) return [];

  const days = summaries.map(summaryToDayMetrics);
  const target = onlyDates ? new Set(onlyDates) : null;

  const written: (typeof scoresTable.$inferSelect)[] = [];
  for (let i = 0; i < days.length; i++) {
    const day = days[i];
    if (target && !target.has(day.date)) continue;
    // History excludes today (engine contract): prior days only.
    const prior = days.slice(0, i);
    const result = computeScore(day, prior);
    const row = toInsertScore(userId, result);
    const [saved] = await db
      .insert(scoresTable)
      .values(row)
      .onConflictDoUpdate({
        target: [scoresTable.userId, scoresTable.date],
        set: {
          foodloopLifeScore: row.foodloopLifeScore,
          biologicalScore: row.biologicalScore,
          recoverScore: row.recoverScore,
          moveScore: row.moveScore,
          fuelScore: row.fuelScore,
          mindScore: row.mindScore,
          explanationJson: row.explanationJson,
          connectorVersion: row.connectorVersion,
          qualityModelVersion: row.qualityModelVersion,
          featureVersion: row.featureVersion,
          scoreModelVersion: row.scoreModelVersion,
          recommendationPolicyVersion: row.recommendationPolicyVersion,
          coachPromptVersion: row.coachPromptVersion,
        },
      })
      .returning();
    if (saved) written.push(saved);
  }

  written.sort((a, b) => (a.date < b.date ? 1 : -1));
  return written;
}

/**
 * Compute (without persisting) the deterministic ScoreResult for a given date
 * using the user's stored summaries, so explanations always match the engine.
 * Returns null when there is no summary for that date.
 */
export async function computeScoreResultForDate(
  userId: string,
  date: string,
): Promise<ScoreResult | null> {
  const summaries = await db
    .select()
    .from(dailyHealthSummaryTable)
    .where(eq(dailyHealthSummaryTable.userId, userId))
    .orderBy(dailyHealthSummaryTable.date);
  const idx = summaries.findIndex((s) => s.date === date);
  if (idx < 0) return null;
  const days = summaries.map(summaryToDayMetrics);
  return computeScore(days[idx], days.slice(0, idx));
}

/** The latest summary date for a user, or null. */
export async function latestSummaryDate(userId: string): Promise<string | null> {
  const rows = await db
    .select({ date: dailyHealthSummaryTable.date })
    .from(dailyHealthSummaryTable)
    .where(eq(dailyHealthSummaryTable.userId, userId))
    .orderBy(dailyHealthSummaryTable.date);
  return rows.length ? rows[rows.length - 1].date : null;
}

export { explanationFor };

/**
 * A subtle, read-only "what changed" note: does the user's most recent score
 * carry a different model/policy version set than the previous distinct one?
 *
 * This is pure bookkeeping — it never recomputes the score. It reads the
 * version fields already persisted on the score rows and delegates the diff to
 * the pure `deriveModelVersionChange` helper.
 */
export async function computeModelVersionChange(
  userId: string,
): Promise<ModelVersionChange> {
  const rows = (await db
    .select({
      date: scoresTable.date,
      connectorVersion: scoresTable.connectorVersion,
      qualityModelVersion: scoresTable.qualityModelVersion,
      featureVersion: scoresTable.featureVersion,
      scoreModelVersion: scoresTable.scoreModelVersion,
      recommendationPolicyVersion: scoresTable.recommendationPolicyVersion,
      coachPromptVersion: scoresTable.coachPromptVersion,
    })
    .from(scoresTable)
    .where(eq(scoresTable.userId, userId))
    .orderBy(desc(scoresTable.date))) as VersionRow[];

  return deriveModelVersionChange(rows);
}

/** Helper: does a summary exist for (user, date)? */
export async function summaryExists(userId: string, date: string): Promise<boolean> {
  const rows = await db
    .select({ id: dailyHealthSummaryTable.id })
    .from(dailyHealthSummaryTable)
    .where(
      and(
        eq(dailyHealthSummaryTable.userId, userId),
        eq(dailyHealthSummaryTable.date, date),
      ),
    )
    .limit(1);
  return rows.length > 0;
}
