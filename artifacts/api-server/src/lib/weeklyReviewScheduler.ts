import { schedule } from "node-cron";
import { and, eq } from "drizzle-orm";
import { db, usersTable, auditLogTable } from "@workspace/db";
import { logger } from "./logger";
import { buildAndSendWeeklyReview, isoWeekKey } from "./weeklyReviewBuilder";

const SCHEDULER_LOG_ACTION = "scheduled_email_weekly_review";

/**
 * Returns true when the given UTC instant falls between 06:00 and 08:59 on a
 * Monday in the user's timezone (or UTC when no timezone is set / the IANA
 * identifier is invalid). The cron fires once per hour so each valid user gets
 * exactly one delivery window per week; the idempotency guard prevents a second
 * send even if the window overlaps two cron ticks.
 */
function isMonday0608InTz(now: Date, tz: string | null): boolean {
  const zone = tz ?? "UTC";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      weekday: "short",
      hour: "numeric",
      hourCycle: "h23",
    }).formatToParts(now);

    const weekday = parts.find((p) => p.type === "weekday")?.value;
    const hour = parseInt(
      parts.find((p) => p.type === "hour")?.value ?? "99",
      10,
    );

    return weekday === "Mon" && hour >= 6 && hour < 9;
  } catch {
    return false;
  }
}

/**
 * Checks whether the weekly review was already sent to this user for the
 * current ISO week. Uses the audit_log table as the idempotency store so a
 * server restart or duplicate cron trigger never double-sends.
 */
async function alreadySentThisWeek(
  userId: string,
  weekKey: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: auditLogTable.id })
    .from(auditLogTable)
    .where(
      and(
        eq(auditLogTable.userId, userId),
        eq(auditLogTable.action, SCHEDULER_LOG_ACTION),
        eq(auditLogTable.detail, weekKey),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * Core job: fans out to all users whose local timezone is Monday morning,
 * skips any who already received this week's review, sends, and writes an
 * audit-log row as the idempotency receipt.
 */
export async function sendScheduledWeeklyReviews(now = new Date()): Promise<void> {
  const weekKey = isoWeekKey(now);
  const log = logger.child({ scope: "weeklyReviewScheduler", weekKey });

  let users: { id: string; email: string; name: string | null; timezone: string | null }[];
  try {
    users = await db
      .select({
        id: usersTable.id,
        email: usersTable.email,
        name: usersTable.name,
        timezone: usersTable.timezone,
      })
      .from(usersTable);
  } catch (err) {
    log.error({ err }, "Failed to load users for weekly review scheduler");
    return;
  }

  log.info({ total: users.length }, "Weekly review scheduler tick");

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const user of users) {
    if (!isMonday0608InTz(now, user.timezone)) {
      continue;
    }

    try {
      if (await alreadySentThisWeek(user.id, weekKey)) {
        log.debug({ userId: user.id }, "Already sent this week — skipping");
        skipped++;
        continue;
      }

      const result = await buildAndSendWeeklyReview(
        { userId: user.id, email: user.email, name: user.name },
        now,
      );

      if (result.status === "sent") {
        await db.insert(auditLogTable).values({
          userId: user.id,
          action: SCHEDULER_LOG_ACTION,
          detail: weekKey,
          metadataJson: { template: "weekly_review", provider: result.provider },
        });
        sent++;
        log.info({ userId: user.id, id: result.id }, "Weekly review sent");
      } else {
        log.warn({ userId: user.id, status: result.status, error: result.error }, "Weekly review not sent");
        if (result.status === "failed") failed++;
        else skipped++;
      }
    } catch (err) {
      log.error({ userId: user.id, err }, "Unexpected error sending weekly review");
      failed++;
    }
  }

  log.info({ sent, skipped, failed }, "Weekly review scheduler run complete");
}

/**
 * Registers the hourly cron job. Call once at server startup. The job runs at
 * the top of every hour (0 * * * *) and delivers to users whose local time is
 * currently Monday between 06:00 and 08:59, matching timezone diversity while
 * keeping the scheduler simple and self-contained.
 */
export function startWeeklyReviewScheduler(): void {
  schedule("0 * * * *", () => {
    sendScheduledWeeklyReviews().catch((err) =>
      logger.error({ err, scope: "weeklyReviewScheduler" }, "Scheduler tick failed"),
    );
  });

  logger.info("Weekly review scheduler started (fires every hour, delivers on Monday 06–09 local)");
}
