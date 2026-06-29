import { schedule } from "node-cron";
import { and, eq, isNull, lt, isNotNull } from "drizzle-orm";
import { db, partnerApplicationsTable } from "@workspace/db";
import { logger } from "./logger";
import { sendPartnerProfileReminderEmail } from "./mail/mailer";

const REMINDER_DELAY_MS = 48 * 60 * 60 * 1000;

function partnerDashboardBase(): string {
  if (process.env.PARTNER_DASHBOARD_URL) {
    return process.env.PARTNER_DASHBOARD_URL.replace(/\/$/, "");
  }
  const domain =
    (process.env.REPLIT_DOMAINS ?? "").split(",")[0]?.trim() || "foodloop.life";
  return `https://${domain}/partners`;
}

export async function sendPendingProfileReminders(now = new Date()): Promise<void> {
  const log = logger.child({ scope: "partnerProfileReminderScheduler" });
  const cutoff = new Date(now.getTime() - REMINDER_DELAY_MS);

  let candidates: {
    id: string;
    email: string;
    contactPerson: string;
  }[];

  try {
    candidates = await db
      .select({
        id: partnerApplicationsTable.id,
        email: partnerApplicationsTable.email,
        contactPerson: partnerApplicationsTable.contactPerson,
      })
      .from(partnerApplicationsTable)
      .where(
        and(
          eq(partnerApplicationsTable.status, "approved"),
          isNull(partnerApplicationsTable.profileCompletedAt),
          isNull(partnerApplicationsTable.profileReminderSentAt),
          isNotNull(partnerApplicationsTable.approvedAt),
          lt(partnerApplicationsTable.approvedAt, cutoff),
        ),
      );
  } catch (err) {
    log.error({ err }, "Failed to load candidates for profile reminder");
    return;
  }

  log.info({ count: candidates.length }, "Partner profile reminder scheduler tick");

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  const profileUrl = `${partnerDashboardBase()}/partner/profile`;

  for (const partner of candidates) {
    try {
      const result = await sendPartnerProfileReminderEmail(partner.email, {
        name: partner.contactPerson,
        profileUrl,
      });

      if (result.status === "sent") {
        await db
          .update(partnerApplicationsTable)
          .set({ profileReminderSentAt: now })
          .where(eq(partnerApplicationsTable.id, partner.id));
        sent++;
        log.info({ applicationId: partner.id, id: result.id }, "Profile reminder sent");
      } else {
        log.warn(
          { applicationId: partner.id, status: result.status, error: result.error },
          "Profile reminder not sent",
        );
        if (result.status === "failed") failed++;
        else skipped++;
      }
    } catch (err) {
      log.error({ applicationId: partner.id, err }, "Unexpected error sending profile reminder");
      failed++;
    }
  }

  log.info({ sent, skipped, failed }, "Partner profile reminder run complete");
}

export function startPartnerProfileReminderScheduler(): void {
  schedule("0 * * * *", () => {
    sendPendingProfileReminders().catch((err) =>
      logger.error(
        { err, scope: "partnerProfileReminderScheduler" },
        "Scheduler tick failed",
      ),
    );
  });

  logger.info(
    "Partner profile reminder scheduler started (fires every hour, sends once per partner after 48 h)",
  );
}
