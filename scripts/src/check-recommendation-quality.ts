/**
 * Recommendation-quality check against REAL logged user data (Task #1065).
 *
 * The synthetic harness (`lib/score-engine/src/recommendationQuality.ts` +
 * `recommendationQuality.test.ts`) validates `buildRecommendations()` against a
 * hand-authored matrix of canonical days. That catches structural regressions
 * but can never surface anomalies that only appear in real usage patterns the
 * matrix didn't anticipate.
 *
 * This script pulls a sample of real daily summaries out of the database,
 * reconstructs each user's day-by-day `DayMetrics` history exactly the way the
 * api-server does (`summaryToDayMetrics` + prior-day history), runs every day
 * through `computeScore` → `buildRecommendations` → `auditRecommendationQuality`,
 * and reports any anomalies found — grouped by anomaly code with example days.
 *
 * It is read-only: it never writes scores or recommendations. Run it ad hoc
 * against dev or production data without authoring a new synthetic fixture for
 * every edge case.
 *
 * Usage:
 *   pnpm --filter @workspace/scripts run check:recommendation-quality
 *   pnpm --filter @workspace/scripts run check:recommendation-quality -- --users=50 --days=30
 *   DATABASE_URL=<prod-url> pnpm --filter @workspace/scripts run check:recommendation-quality
 *
 * Flags (all optional):
 *   --users=N   Max number of distinct users to sample (default: all).
 *   --days=N    Only audit each user's most recent N days (default: all).
 *               The full history is still used as the score baseline; only the
 *               audited window is trimmed.
 *   --user=<id> Restrict to a single user id.
 *   --examples=N  Max example anomaly details to print per code (default: 5).
 *   --json      Emit a machine-readable JSON report instead of text.
 */
import { asc, eq } from "drizzle-orm";
import {
  db,
  pool,
  dailyHealthSummaryTable,
  type DailyHealthSummary,
} from "@workspace/db";
import {
  computeScore,
  buildRecommendations,
  auditRecommendationQuality,
  type DayMetrics,
  type QualityAnomaly,
} from "@workspace/score-engine";

interface Options {
  users?: number;
  days?: number;
  user?: string;
  examples: number;
  json: boolean;
}

function parseArgs(argv: string[]): Options {
  const opts: Options = { examples: 5, json: false };
  for (const arg of argv) {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(arg);
    if (!m) continue;
    const [, key, value] = m;
    switch (key) {
      case "users":
        opts.users = Number(value);
        break;
      case "days":
        opts.days = Number(value);
        break;
      case "user":
        opts.user = value;
        break;
      case "examples":
        opts.examples = Number(value) || 5;
        break;
      case "json":
        opts.json = true;
        break;
      default:
        console.warn(`Unknown flag ignored: --${key}`);
    }
  }
  return opts;
}

/**
 * Map a normalized daily summary onto the full DayMetrics the score engine
 * needs. This mirrors `summaryToDayMetrics` in
 * `artifacts/api-server/src/lib/health/score.ts` — scripts is a leaf workspace
 * package and cannot import from an artifact, so the mapping is duplicated here.
 * Keep the two in sync: if the server mapping changes, update this copy so the
 * audit reflects what real users actually get.
 */
function summaryToDayMetrics(s: DailyHealthSummary): DayMetrics {
  const num = (v: number | null | undefined, fallback: number) =>
    v == null || Number.isNaN(v) ? fallback : v;

  const stress = s.stressIndex != null ? 1 + (num(s.stressIndex, 50) / 100) * 4 : 2.5;
  const subjectiveRecovery =
    s.recoveryIndex != null ? 1 + (num(s.recoveryIndex, 60) / 100) * 4 : 3;

  const proteinTarget = 120;
  const calorieTarget = 2200;

  const dateStr =
    (s.date as unknown) instanceof Date
      ? (s.date as unknown as Date).toISOString().slice(0, 10)
      : s.date;

  return {
    date: dateStr,
    hrv: num(s.avgHrv, 55),
    restingHR: num(s.restingHr, 60),
    sleepDuration: num(s.sleepDuration, 420),
    sleepEfficiency: 90,
    sleepConsistency: 75,
    subjectiveRecovery,
    steps: num(s.steps, 6000),
    activeMinutes: num(s.exerciseMinutes, 30),
    trainingLoad: num(s.trainingLoad, 60),
    mobilityMinutes: 10,
    soreness: 2,
    goalAdherence: 70,
    protein: proteinTarget * 0.8,
    proteinTarget,
    fiber: 25,
    hydration: 2.5,
    calories: calorieTarget,
    calorieTarget,
    mealTimingScore: 70,
    supplementAdherence: 0.5,
    stress,
    mood: 3.5,
    focus: 3.5,
    breathworkDone: false,
  };
}

interface AnomalyHit {
  userId: string;
  date: string;
  anomaly: QualityAnomaly;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  // Pull summaries, ordered so each user's rows are contiguous and chronological.
  const rows = await db
    .select()
    .from(dailyHealthSummaryTable)
    .where(opts.user ? eq(dailyHealthSummaryTable.userId, opts.user) : undefined)
    .orderBy(asc(dailyHealthSummaryTable.userId), asc(dailyHealthSummaryTable.date));

  if (!rows.length) {
    console.log("No daily summaries found in the database. Nothing to audit.");
    await pool.end();
    return;
  }

  // Group by user (rows are already contiguous per user thanks to ORDER BY).
  const byUser = new Map<string, DailyHealthSummary[]>();
  for (const r of rows) {
    const list = byUser.get(r.userId) ?? [];
    list.push(r);
    byUser.set(r.userId, list);
  }

  let userIds = [...byUser.keys()];
  if (opts.users != null && Number.isFinite(opts.users)) {
    userIds = userIds.slice(0, opts.users);
  }

  const hits: AnomalyHit[] = [];
  let daysAudited = 0;

  for (const userId of userIds) {
    const summaries = byUser.get(userId)!;
    const days = summaries.map(summaryToDayMetrics);

    // Which indices to audit: the whole history, or only the most recent N.
    const startIdx =
      opts.days != null && Number.isFinite(opts.days)
        ? Math.max(0, days.length - opts.days)
        : 0;

    for (let i = startIdx; i < days.length; i++) {
      // History excludes the day itself (engine contract): prior days only.
      const prior = days.slice(0, i);
      const score = computeScore(days[i], prior);
      const recs = buildRecommendations(score);
      const anomalies = auditRecommendationQuality(score, recs);
      daysAudited++;
      for (const anomaly of anomalies) {
        hits.push({ userId, date: days[i].date, anomaly });
      }
    }
  }

  const summary = {
    usersAudited: userIds.length,
    daysAudited,
    anomaliesFound: hits.length,
    byCode: {} as Record<string, number>,
  };
  for (const h of hits) {
    summary.byCode[h.anomaly.code] = (summary.byCode[h.anomaly.code] ?? 0) + 1;
  }

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          summary,
          hits: hits.map((h) => ({
            userId: h.userId,
            date: h.date,
            code: h.anomaly.code,
            detail: h.anomaly.detail,
          })),
        },
        null,
        2,
      ),
    );
    await pool.end();
    process.exitCode = hits.length ? 1 : 0;
    return;
  }

  console.log("FoodLoop — Recommendation quality vs. real logged data");
  console.log("======================================================");
  console.log(`Users audited: ${summary.usersAudited}`);
  console.log(`Days audited:  ${summary.daysAudited}`);
  console.log(`Anomalies:     ${summary.anomaliesFound}`);
  console.log("");

  if (!hits.length) {
    console.log("✓ No anomalies found. Real logged data passes every quality invariant.");
    await pool.end();
    return;
  }

  // Group example details by anomaly code.
  const grouped = new Map<string, AnomalyHit[]>();
  for (const h of hits) {
    const list = grouped.get(h.anomaly.code) ?? [];
    list.push(h);
    grouped.set(h.anomaly.code, list);
  }

  for (const [code, list] of grouped) {
    console.log(`✗ ${code} — ${list.length} occurrence(s)`);
    for (const h of list.slice(0, opts.examples)) {
      console.log(`    [user ${h.userId} · ${h.date}] ${h.anomaly.detail}`);
    }
    if (list.length > opts.examples) {
      console.log(`    … and ${list.length - opts.examples} more`);
    }
    console.log("");
  }

  await pool.end();
  process.exitCode = 1;
}

main().catch((err: unknown) => {
  console.error(
    "check-recommendation-quality failed:",
    err instanceof Error ? err.stack ?? err.message : err,
  );
  process.exit(1);
});
