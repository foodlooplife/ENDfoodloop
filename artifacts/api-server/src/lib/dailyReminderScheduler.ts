import { schedule } from "node-cron";
import { and, eq, inArray } from "drizzle-orm";
import { db, pushTokensTable, consentsTable, auditLogTable } from "@workspace/db";
import { logger } from "./logger";
import { sendPushToUser } from "./notifications";

const SCHEDULER_LOG_ACTION = "daily_push_reminder";

function todayKey(): string {
  return new Date().toISOString().split("T")[0] as string;
}

function isDeliveryHourUtc(now: Date): boolean {
  const hour = now.getUTCHours();
  return hour >= 7 && hour < 9;
}

async function alreadySentToday(userId: string, dateKey: string): Promise<boolean> {
  const rows = await db
    .select({ id: auditLogTable.id })
    .from(auditLogTable)
    .where(
      and(
        eq(auditLogTable.userId, userId),
        eq(auditLogTable.action, SCHEDULER_LOG_ACTION),
        eq(auditLogTable.detail, dateKey),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function sendScheduledDailyReminders(now = new Date()): Promise<void> {
  if (!isDeliveryHourUtc(now)) return;

  const dateKey = todayKey();
  const log = logger.child({ scope: "dailyReminderScheduler", dateKey });

  let enabledTokenRows: { userId: string }[];
  try {
    enabledTokenRows = await db
      .select({ userId: pushTokensTable.userId })
      .from(pushTokensTable)
      .where(eq(pushTokensTable.enabled, true));
  } catch (err) {
    log.error({ err }, "Failed to query push tokens");
    return;
  }

  const uniqueUserIds = [...new Set(enabledTokenRows.map((r) => r.userId))];
  if (uniqueUserIds.length === 0) {
    log.info("No users with enabled push tokens — skipping");
    return;
  }

  let consentedUsers: { userId: string }[];
  try {
    consentedUsers = await db
      .select({ userId: consentsTable.userId })
      .from(consentsTable)
      .where(
        and(
          inArray(consentsTable.userId, uniqueUserIds),
          eq(consentsTable.consentType, "I"),
          eq(consentsTable.status, "granted"),
        ),
      );
  } catch (err) {
    log.error({ err }, "Failed to query consent table");
    return;
  }

  const consentedIds = consentedUsers.map((r) => r.userId);
  log.info({ total: consentedIds.length }, "Daily reminder scheduler tick");

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const userId of consentedIds) {
    try {
      if (await alreadySentToday(userId, dateKey)) {
        skipped++;
        continue;
      }

      const result = await sendPushToUser(userId, {
        title: "Guten Morgen 👋",
        body: "Starte jetzt deinen Tag. Dein Biological Score wartet auf dich.",
        data: { route: "/", kind: "daily_reminder" },
      });

      if (result.sent > 0) {
        await db.insert(auditLogTable).values({
          userId,
          action: SCHEDULER_LOG_ACTION,
          detail: dateKey,
        });
        sent++;
      } else {
        skipped++;
      }
    } catch (err) {
      log.error({ err, userId }, "Failed to send daily reminder");
      failed++;
    }
  }

  log.info({ sent, skipped, failed }, "Daily reminder scheduler run complete");
}

export function startDailyReminderScheduler(): void {
  schedule("0 * * * *", () => {
    sendScheduledDailyReminders().catch((err) =>
      logger.error({ err }, "Daily reminder scheduler tick error"),
    );
  });
  logger.info("Daily reminder scheduler started (fires hourly, delivers 07–08 UTC)");
}
