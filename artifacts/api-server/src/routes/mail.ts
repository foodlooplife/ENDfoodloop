import { Router, type IRouter } from "express";
import { and, desc, eq, gte } from "drizzle-orm";
import {
  db,
  consentsTable,
  dailyHealthSummaryTable,
  scoresTable,
} from "@workspace/db";
import { sendWeeklyReviewEmail, sendWelcomeEmail } from "../lib/mail";
import type { WeeklyReviewDetailRow } from "../lib/mail";
import { captureServerEvent } from "../lib/analytics";

const router: IRouter = Router();

/**
 * Consent type that gates whether concrete health values may leave the app via
 * email. Privacy by default: without a granted row of this type the weekly
 * review is sent WITHOUT any health values.
 */
const EMAIL_HEALTH_DETAILS_CONSENT = "email_health_details";

function isoDaysAgo(days: number): string {
  const d = new Date();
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

router.post("/welcome", async (req, res) => {
  const user = req.dbUser!;
  const result = await sendWelcomeEmail(user.email, { name: user.name });
  if (result.status === "sent") {
    void captureServerEvent(user.id, "email_sent", { kind: "welcome" });
  }
  res.json(result);
});

router.post("/weekly-review", async (req, res) => {
  const user = req.dbUser!;
  const fromIso = isoDaysAgo(7);
  const periodLabel = `${formatDayLabel(fromIso)} – ${formatDayLabel(
    isoDaysAgo(0),
  )}`;

  // Privacy gate: only include concrete health values with explicit consent.
  const consent = await db
    .select()
    .from(consentsTable)
    .where(
      and(
        eq(consentsTable.userId, user.id),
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
            eq(dailyHealthSummaryTable.userId, user.id),
            gte(dailyHealthSummaryTable.date, fromIso),
          ),
        ),
      db
        .select()
        .from(scoresTable)
        .where(eq(scoresTable.userId, user.id))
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

  const result = await sendWeeklyReviewEmail(user.email, {
    name: user.name,
    periodLabel,
    details,
  });
  if (result.status === "sent") {
    void captureServerEvent(user.id, "email_sent", { kind: "weekly_review" });
  }
  res.json(result);
});

export default router;
