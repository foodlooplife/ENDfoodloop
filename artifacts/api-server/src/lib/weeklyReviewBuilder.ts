import { and, desc, eq, gte } from "drizzle-orm";
import {
  db,
  consentsTable,
  dailyHealthSummaryTable,
  scoresTable,
} from "@workspace/db";
import { sendWeeklyReviewEmail } from "./mail";
import type { WeeklyReviewDetailRow } from "./mail";
import type { MailSendResult } from "./mail";

const EMAIL_HEALTH_DETAILS_CONSENT = "email_health_details";

function isoDaysAgo(days: number, from = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function formatDayLabel(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

function avg(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export interface WeeklyReviewTarget {
  userId: string;
  email: string;
  name: string | null;
}

/**
 * Builds and sends the weekly review email for a single user. Respects the
 * email_health_details privacy gate: concrete health values are only included
 * when the user has explicitly granted that consent. Never throws — failed
 * sends are returned as { status: "failed" | "skipped" }.
 */
export async function buildAndSendWeeklyReview(
  target: WeeklyReviewTarget,
  referenceDate = new Date(),
): Promise<MailSendResult> {
  const fromIso = isoDaysAgo(7, referenceDate);
  const todayIso = referenceDate.toISOString().slice(0, 10);
  const periodLabel = `${formatDayLabel(fromIso)} – ${formatDayLabel(todayIso)}`;

  const consent = await db
    .select()
    .from(consentsTable)
    .where(
      and(
        eq(consentsTable.userId, target.userId),
        eq(consentsTable.consentType, EMAIL_HEALTH_DETAILS_CONSENT),
        eq(consentsTable.status, "granted"),
      ),
    )
    .limit(1);

  let details: WeeklyReviewDetailRow[] | undefined;

  if (consent.length > 0) {
    const [summaries, latestScore] = await Promise.all([
      db
        .select()
        .from(dailyHealthSummaryTable)
        .where(
          and(
            eq(dailyHealthSummaryTable.userId, target.userId),
            gte(dailyHealthSummaryTable.date, fromIso),
          ),
        ),
      db
        .select()
        .from(scoresTable)
        .where(eq(scoresTable.userId, target.userId))
        .orderBy(desc(scoresTable.date))
        .limit(1),
    ]);

    const rows: WeeklyReviewDetailRow[] = [];

    const bio = latestScore[0]?.biologicalScore;
    if (bio != null) {
      rows.push({ label: "Biological Score", value: String(Math.round(bio)) });
    }

    const steps = avg(
      summaries.map((s) => s.steps).filter((v): v is number => v != null),
    );
    if (steps != null) {
      rows.push({
        label: "Ø Schritte / Tag",
        value: Math.round(steps).toLocaleString("de-DE"),
      });
    }

    const sleep = avg(
      summaries
        .map((s) => s.sleepDuration)
        .filter((v): v is number => v != null),
    );
    if (sleep != null) {
      const h = Math.floor(sleep);
      const min = Math.round((sleep - h) * 60);
      rows.push({ label: "Ø Schlaf / Nacht", value: `${h} h ${min} min` });
    }

    const hrv = avg(
      summaries.map((s) => s.avgHrv).filter((v): v is number => v != null),
    );
    if (hrv != null) {
      rows.push({ label: "Ø HRV", value: `${Math.round(hrv)} ms` });
    }

    if (rows.length > 0) details = rows;
  }

  return sendWeeklyReviewEmail(
    target.email,
    { name: target.name ?? undefined, periodLabel, details },
    target.userId,
  );
}

/**
 * Returns an ISO week key like "2026-W26" for idempotency checks.
 */
export function isoWeekKey(date = new Date()): string {
  const d = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
  );
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}
