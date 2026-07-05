import { and, eq, gte, inArray, or } from "drizzle-orm";
import {
  db,
  usersTable,
  scoresTable,
  recommendationsTable,
  outcomeFeedbackTable,
  dailyHealthSummaryTable,
  privacyRequestsTable,
  type DailyHealthSummary,
  type Score,
  type OutcomeFeedback,
  type PrivacyRequest,
} from "@workspace/db";
import { isOutcomeTrackedKind } from "@workspace/score-engine";

/**
 * Kap. 17 — Core-Engine KPI dashboard (admin only). Every function below is a
 * pure aggregate over data the app/server already writes for other reasons —
 * no new raw data collection, no A/B infra. `computeAdminKpis` is the only
 * function that touches the DB; everything else is a pure calculation so it
 * can be unit-tested against fixtures directly.
 */

export const MIN_COHORT_N = 10;
export const KPI_WINDOW_DAYS = [7, 30, 90] as const;
export type KpiWindowDays = (typeof KPI_WINDOW_DAYS)[number];
export type KpiCohort = "all" | "free" | "athlete" | "longevity";

export type PillarKey = "recover" | "move" | "fuel" | "mind";

/**
 * Which `daily_health_summary` columns feed each pillar. Recover/Move come
 * straight from wearable imports; Fuel/Mind only have server-side *proxy*
 * signals (body composition, stress/recovery index) since real nutrition and
 * mindfulness tracking stays client-local (AsyncStorage) — see replit.md.
 * A day "has data" for a pillar if any one of its columns is non-null.
 */
const PILLAR_COLUMNS: Record<PillarKey, (keyof DailyHealthSummary)[]> = {
  recover: ["avgHrv", "restingHr", "sleepDuration"],
  move: ["steps", "exerciseMinutes", "trainingLoad"],
  fuel: ["weight", "bodyFat"],
  mind: ["stressIndex", "recoveryIndex"],
};

function windowDates(windowDays: number, today = new Date()): string[] {
  const dates: string[] = [];
  for (let i = windowDays - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

function toDateStr(d: unknown): string {
  return d instanceof Date ? d.toISOString().slice(0, 10) : String(d);
}

// ---------------------------------------------------------------------------
// Data coverage
// ---------------------------------------------------------------------------

export interface PillarCoverage {
  pillar: PillarKey;
  coveragePct: number;
  daysWithData: number;
  totalDays: number;
}

export interface DataCoverageResult {
  pillarCoverage: PillarCoverage[];
  avgQualityScore: number | null;
  daysWithQualityScore: number;
}

/**
 * Data Coverage per pillar + avg Quality Score (Kap. 17 "Daten" category).
 *
 * `cohortSize` is the number of distinct users the `summaries` rows can come
 * from. The denominator is user-days (`totalDays * cohortSize`), not just
 * `totalDays` — otherwise any cohort with more than one user could report
 * coverage over 100% (e.g. 2 users x 7 days = up to 14 rows, not 7).
 */
export function computeDataCoverage(
  summaries: DailyHealthSummary[],
  totalDays: number,
  cohortSize = 1,
): DataCoverageResult {
  const totalUserDays = totalDays * Math.max(cohortSize, 1);
  const pillarCoverage = (Object.keys(PILLAR_COLUMNS) as PillarKey[]).map((pillar) => {
    const cols = PILLAR_COLUMNS[pillar];
    const daysWithData = summaries.filter((s) => cols.some((c) => s[c] != null)).length;
    return {
      pillar,
      daysWithData,
      totalDays,
      coveragePct: totalUserDays > 0 ? Math.min((daysWithData / totalUserDays) * 100, 100) : 0,
    };
  });

  const qualityScores = summaries
    .map((s) => s.dataQualityScore)
    .filter((v): v is number => v != null);
  const avgQualityScore = qualityScores.length
    ? qualityScores.reduce((a, b) => a + b, 0) / qualityScores.length
    : null;

  return { pillarCoverage, avgQualityScore, daysWithQualityScore: qualityScores.length };
}

// ---------------------------------------------------------------------------
// Score stability + explainability
// ---------------------------------------------------------------------------

export interface ScoreStabilityResult {
  unexpectedJumpRate: number | null;
  totalTransitions: number;
  explainabilityRate: number | null;
  totalScores: number;
}

const UNEXPECTED_JUMP_THRESHOLD = 15; // biologicalScore points
const STABLE_INPUT_RELATIVE_CHANGE = 0.08; // 8% — "no meaningful data change"

const STABILITY_SIGNAL_COLUMNS: (keyof DailyHealthSummary)[] = [
  "avgHrv",
  "restingHr",
  "sleepDuration",
  "steps",
  "exerciseMinutes",
  "trainingLoad",
];

function relativeSignalChange(a: DailyHealthSummary | undefined, b: DailyHealthSummary | undefined): number {
  if (!a || !b) return Infinity; // missing summary on either side: can't rule out a real change
  const deltas = STABILITY_SIGNAL_COLUMNS.map((col) => {
    const av = a[col];
    const bv = b[col];
    if (av == null || bv == null) return 0;
    const base = Math.max(Math.abs(av as number), 1);
    return Math.abs((bv as number) - (av as number)) / base;
  });
  return deltas.length ? Math.max(...deltas) : Infinity;
}

/**
 * Score Stability — the share of day-to-day biologicalScore transitions that
 * are an "unexpected jump": a large score delta while the underlying
 * daily-summary signals barely moved. Explainability Rate — the share of
 * scores in the window whose `explanationJson` carries a top driver or
 * blocker (i.e. the coach can actually explain the number).
 */
export function computeScoreStability(
  scores: Score[],
  summaries: DailyHealthSummary[],
): ScoreStabilityResult {
  // Summaries are keyed by (userId, date) so a signal lookup never crosses
  // users — two different users' rows can share the same calendar date.
  const byUserDate = new Map(summaries.map((s) => [`${s.userId}|${toDateStr(s.date)}`, s]));

  // Group scores per user first — transitions must never be computed between
  // two different users' rows just because they happen to sort adjacently.
  const scoresByUser = new Map<string, Score[]>();
  for (const s of scores) {
    const list = scoresByUser.get(s.userId);
    if (list) list.push(s);
    else scoresByUser.set(s.userId, [s]);
  }

  let unexpectedJumps = 0;
  let totalTransitions = 0;
  for (const [userId, userScores] of scoresByUser) {
    const sorted = [...userScores].sort((a, b) => (toDateStr(a.date) < toDateStr(b.date) ? -1 : 1));
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const cur = sorted[i];
      if (prev.biologicalScore == null || cur.biologicalScore == null) continue;
      totalTransitions++;
      const scoreDelta = Math.abs(cur.biologicalScore - prev.biologicalScore);
      if (scoreDelta <= UNEXPECTED_JUMP_THRESHOLD) continue;
      const signalChange = relativeSignalChange(
        byUserDate.get(`${userId}|${toDateStr(prev.date)}`),
        byUserDate.get(`${userId}|${toDateStr(cur.date)}`),
      );
      if (signalChange < STABLE_INPUT_RELATIVE_CHANGE) unexpectedJumps++;
    }
  }

  let explainable = 0;
  let totalScores = 0;
  for (const s of scores) {
    if (s.biologicalScore == null) continue;
    totalScores++;
    const explanation = (s.explanationJson ?? null) as { topDriver?: unknown; topBlocker?: unknown } | null;
    if (explanation && (explanation.topDriver != null || explanation.topBlocker != null)) explainable++;
  }

  return {
    unexpectedJumpRate: totalTransitions > 0 ? unexpectedJumps / totalTransitions : null,
    totalTransitions,
    explainabilityRate: totalScores > 0 ? explainable / totalScores : null,
    totalScores,
  };
}

// ---------------------------------------------------------------------------
// Recommendation outcome KPIs
// ---------------------------------------------------------------------------

export interface RecommendationOutcomeResult {
  adherenceRate: number | null;
  adherenceSampleSize: number;
  perceivedHelpfulnessRate: number | null;
  helpfulnessSampleSize: number;
  nextDayRecoveryDelta: number | null;
  recoveryDeltaSampleSize: number;
}

/**
 * Adherence Rate / Perceived Helpfulness / Next-Day Recovery Delta (Kap. 17).
 *
 * `recommendationKindById` maps recommendationId -> its `inputMetricsJson.kind`
 * (see `outcomeFeedback.ts` `RecommendationDetailsJson`). Next-Day Recovery
 * Delta is documented as scoped to `recovery_protocol` / `plan_adjustment`
 * recommendations only (the only kinds `computeAndStoreOutcomeDelta` ever
 * writes an `outcomeDelta` for) — this function re-derives that scope itself
 * from the recommendation's kind rather than trusting every non-null
 * `outcomeDelta` it happens to receive, so the contract holds even if a
 * caller passes unfiltered feedback rows.
 */
export function computeRecommendationOutcome(
  feedback: OutcomeFeedback[],
  recommendationKindById: Map<string, string | null | undefined> = new Map(),
): RecommendationOutcomeResult {
  const adherenceRated = feedback.filter((f) => f.adherenceStatus != null);
  const done = adherenceRated.filter((f) => f.adherenceStatus === "done").length;

  const helpfulnessRated = feedback.filter((f) => f.subjectiveEffect != null);
  const better = helpfulnessRated.filter((f) => f.subjectiveEffect === "better").length;

  const deltas = feedback
    .filter((f) => {
      if (f.outcomeDelta == null) return false;
      const kind = recommendationKindById.get(f.recommendationId);
      return kind != null && isOutcomeTrackedKind(kind);
    })
    .map((f) => f.outcomeDelta as number);

  return {
    adherenceRate: adherenceRated.length ? done / adherenceRated.length : null,
    adherenceSampleSize: adherenceRated.length,
    perceivedHelpfulnessRate: helpfulnessRated.length ? better / helpfulnessRated.length : null,
    helpfulnessSampleSize: helpfulnessRated.length,
    nextDayRecoveryDelta: deltas.length ? deltas.reduce((a, b) => a + b, 0) / deltas.length : null,
    recoveryDeltaSampleSize: deltas.length,
  };
}

// ---------------------------------------------------------------------------
// Safety & compliance KPIs
// ---------------------------------------------------------------------------

export interface SafetyComplianceResult {
  unsafeRecommendationRate: number | null;
  unsafeCount: number;
  totalRecommendations: number;
  exportDeleteSlaCompliancePct: number | null;
  slaSampleSize: number;
}

/**
 * Unsafe Recommendation Rate + Export/Delete-SLA compliance (Kap. 17).
 *
 * `windowStart`/`windowEnd` (inclusive, `YYYY-MM-DD`) scope the SLA figure to
 * requests *resolved* within the selected 7/30/90-day window — otherwise the
 * window filter would only ever apply to Data/Score/Recommendation KPIs and
 * this figure would silently report the all-time SLA compliance regardless
 * of the period picker.
 */
export function computeSafetyCompliance(
  totalRecommendations: number,
  feedback: OutcomeFeedback[],
  privacyRequests: PrivacyRequest[],
  windowStart?: string,
  windowEnd?: string,
): SafetyComplianceResult {
  const unsafeCount = feedback.filter((f) => f.safetyStatus === "red_flag").length;

  const start = windowStart ? new Date(windowStart) : null;
  // End is exclusive-of-next-day so a request resolved anytime on windowEnd counts.
  const end = windowEnd ? new Date(new Date(windowEnd).getTime() + 24 * 60 * 60 * 1000) : null;

  const resolved = privacyRequests.filter((r) => {
    if (r.type !== "export" && r.type !== "deletion") return false;
    if (r.resolvedAt == null) return false;
    if (start && r.resolvedAt < start) return false;
    if (end && r.resolvedAt >= end) return false;
    return true;
  });
  const withinSla = resolved.filter((r) => r.dueAt == null || r.resolvedAt! <= r.dueAt);

  return {
    unsafeRecommendationRate: totalRecommendations > 0 ? unsafeCount / totalRecommendations : null,
    unsafeCount,
    totalRecommendations,
    exportDeleteSlaCompliancePct: resolved.length ? (withinSla.length / resolved.length) * 100 : null,
    slaSampleSize: resolved.length,
  };
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

export interface AdminKpis {
  generatedAt: string;
  windowDays: number;
  cohort: KpiCohort;
  cohortSize: number;
  suppressed: boolean;
  data: DataCoverageResult;
  score: ScoreStabilityResult;
  recommendation: RecommendationOutcomeResult;
  safety: SafetyComplianceResult;
}

const EMPTY_KPIS: Omit<AdminKpis, "generatedAt" | "windowDays" | "cohort" | "cohortSize" | "suppressed"> = {
  data: {
    pillarCoverage: (["recover", "move", "fuel", "mind"] as PillarKey[]).map((pillar) => ({
      pillar,
      coveragePct: 0,
      daysWithData: 0,
      totalDays: 0,
    })),
    avgQualityScore: null,
    daysWithQualityScore: 0,
  },
  score: { unexpectedJumpRate: null, totalTransitions: 0, explainabilityRate: null, totalScores: 0 },
  recommendation: {
    adherenceRate: null,
    adherenceSampleSize: 0,
    perceivedHelpfulnessRate: null,
    helpfulnessSampleSize: 0,
    nextDayRecoveryDelta: null,
    recoveryDeltaSampleSize: 0,
  },
  safety: {
    unsafeRecommendationRate: null,
    unsafeCount: 0,
    totalRecommendations: 0,
    exportDeleteSlaCompliancePct: null,
    slaSampleSize: 0,
  },
};

/**
 * Fetches the raw rows for the window/cohort and runs all four KPI
 * categories. Cohorts below MIN_COHORT_N are suppressed (k-anonymity) — the
 * same rule `/admin/overview` already applies to personal cohorts.
 */
export async function computeAdminKpis(windowDays: KpiWindowDays, cohort: KpiCohort): Promise<AdminKpis> {
  const dates = windowDates(windowDays);
  const startDate = dates[0];

  const cohortUsers =
    cohort === "all"
      ? await db.select({ id: usersTable.id }).from(usersTable)
      : await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.entitlement, cohort));
  const userIds = cohortUsers.map((u) => u.id);
  const cohortSize = userIds.length;

  const base = { generatedAt: new Date().toISOString(), windowDays, cohort, cohortSize };

  if (userIds.length === 0) {
    return { ...base, suppressed: cohort !== "all", ...EMPTY_KPIS };
  }
  if (cohort !== "all" && cohortSize < MIN_COHORT_N) {
    return { ...base, suppressed: true, ...EMPTY_KPIS };
  }

  const userFilter = inArray(dailyHealthSummaryTable.userId, userIds);
  const summaries = await db
    .select()
    .from(dailyHealthSummaryTable)
    .where(and(userFilter, gte(dailyHealthSummaryTable.date, startDate)));

  const scores = await db
    .select()
    .from(scoresTable)
    .where(and(inArray(scoresTable.userId, userIds), gte(scoresTable.date, startDate)));

  const recommendations = await db
    .select({ id: recommendationsTable.id, inputMetricsJson: recommendationsTable.inputMetricsJson })
    .from(recommendationsTable)
    .where(and(inArray(recommendationsTable.userId, userIds), gte(recommendationsTable.date, startDate)));
  const recommendationIds = recommendations.map((r) => r.id);
  const recommendationKindById = new Map(
    recommendations.map((r) => [
      r.id,
      (r.inputMetricsJson as { kind?: string } | null)?.kind ?? null,
    ]),
  );

  const feedback = recommendationIds.length
    ? await db
        .select()
        .from(outcomeFeedbackTable)
        .where(inArray(outcomeFeedbackTable.recommendationId, recommendationIds))
    : [];

  const privacyRequests = await db
    .select()
    .from(privacyRequestsTable)
    .where(
      and(
        inArray(privacyRequestsTable.userId, userIds),
        or(eq(privacyRequestsTable.type, "export"), eq(privacyRequestsTable.type, "deletion")),
      ),
    );

  return {
    ...base,
    suppressed: false,
    data: computeDataCoverage(summaries, dates.length, cohortSize),
    score: computeScoreStability(scores, summaries),
    recommendation: computeRecommendationOutcome(feedback, recommendationKindById),
    safety: computeSafetyCompliance(
      recommendationIds.length,
      feedback,
      privacyRequests,
      dates[0],
      dates[dates.length - 1],
    ),
  };
}
