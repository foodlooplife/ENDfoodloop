import { schedule } from "node-cron";
import { and, eq } from "drizzle-orm";
import { db, usersTable, auditLogTable, consentsTable } from "@workspace/db";
import {
  previousPeriodKey,
  wrappedPeriodLabel,
  WRAPPED_ACCENTS,
  type WrappedPeriodKind,
} from "@workspace/wrapped";
import { logger } from "./logger";
import { buildAndPersistWrapped } from "./wrappedBuilder";
import { sendWrappedEmail } from "./mail";
import type { WrappedHighlightRow } from "./mail";

const EMAIL_HEALTH_DETAILS_CONSENT = "email_health_details";
const ACCOUNT_NOTIFICATIONS_CONSENT = "account_notifications";

function actionFor(kind: WrappedPeriodKind): string {
  return `scheduled_email_wrapped_${kind}`;
}

/** App deep-link into the Wrapped viewer for a given period. */
function wrappedAppUrl(periodKey: string): string {
  return `https://foodloop.life/wrapped?period=${encodeURIComponent(periodKey)}`;
}

/**
 * True when `now` is on the FIRST day of a period in the given timezone — the
 * moment the previous period has just closed and its Wrapped should be sent.
 * The cron fires hourly; the per-user audit guard keeps it to one send.
 *
 * - month: day-of-month === 1
 * - year:  day-of-month === 1 AND month === January
 */
function isPeriodRolloverInTz(
  now: Date,
  tz: string | null,
  kind: WrappedPeriodKind,
): boolean {
  const zone = tz ?? "UTC";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      day: "numeric",
      month: "numeric",
      hour: "numeric",
      hourCycle: "h23",
    }).formatToParts(now);
    const day = parseInt(parts.find((p) => p.type === "day")?.value ?? "0", 10);
    const month = parseInt(parts.find((p) => p.type === "month")?.value ?? "0", 10);
    const hour = parseInt(parts.find((p) => p.type === "hour")?.value ?? "99", 10);
    if (hour < 6 || hour >= 9) return false;
    if (day !== 1) return false;
    if (kind === "year") return month === 1;
    return true;
  } catch {
    return false;
  }
}

async function alreadySent(
  userId: string,
  kind: WrappedPeriodKind,
  periodKey: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: auditLogTable.id })
    .from(auditLogTable)
    .where(
      and(
        eq(auditLogTable.userId, userId),
        eq(auditLogTable.action, actionFor(kind)),
        eq(auditLogTable.detail, periodKey),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

async function hasGrantedConsent(
  userId: string,
  consentType: string,
): Promise<boolean> {
  const rows = await db
    .select({ status: consentsTable.status })
    .from(consentsTable)
    .where(
      and(
        eq(consentsTable.userId, userId),
        eq(consentsTable.consentType, consentType),
      ),
    )
    .limit(1);
  return rows[0]?.status === "granted";
}

/**
 * Builds the Wrapped snapshot for the just-ended period and sends the recap
 * email. Health values are only embedded when the user granted the email
 * health-details consent; otherwise the mail degrades to a privacy-safe nudge.
 * Never throws — returns the mailer's status.
 */
async function buildAndSendWrappedFor(
  user: { id: string; email: string; name: string | null },
  kind: WrappedPeriodKind,
  periodKey: string,
) {
  const data = await buildAndPersistWrapped(user.id, kind, periodKey);

  let highlights: WrappedHighlightRow[] | undefined;
  if (await hasGrantedConsent(user.id, EMAIL_HEALTH_DETAILS_CONSENT)) {
    const rows: WrappedHighlightRow[] = [
      { label: "Spitzen-Score", value: String(data.headlineScore) },
      { label: "Ø Score", value: String(data.avgScore) },
      { label: "Tage getrackt", value: String(data.daysTracked) },
    ];
    highlights = rows;
  }

  const accent = kind === "year" ? WRAPPED_ACCENTS.summary : WRAPPED_ACCENTS.intro;

  return sendWrappedEmail(
    user.email,
    {
      name: user.name,
      periodKind: kind,
      periodLabel: wrappedPeriodLabel(kind, periodKey),
      headlineScore: data.headlineScore,
      accent,
      appUrl: wrappedAppUrl(periodKey),
      highlights,
    },
    user.id,
  );
}

/**
 * Core job: for both month and year kinds, fans out to users whose local time
 * is the first day of a new period (06–09), skips those already sent, builds +
 * persists their Wrapped, emails it, and records an audit receipt.
 */
export async function sendScheduledWrapped(now = new Date()): Promise<void> {
  const log = logger.child({ scope: "wrappedScheduler" });

  let users: {
    id: string;
    email: string;
    name: string | null;
    timezone: string | null;
  }[];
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
    log.error({ err }, "Failed to load users for wrapped scheduler");
    return;
  }

  const kinds: WrappedPeriodKind[] = ["month", "year"];
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const user of users) {
    // Account notifications must be on (opt-out) for any scheduled mail.
    let notify = true;
    try {
      const rows = await db
        .select({ status: consentsTable.status })
        .from(consentsTable)
        .where(
          and(
            eq(consentsTable.userId, user.id),
            eq(consentsTable.consentType, ACCOUNT_NOTIFICATIONS_CONSENT),
          ),
        )
        .limit(1);
      // defaultGranted: true → missing row means still on.
      notify = rows.length === 0 ? true : rows[0]!.status === "granted";
    } catch {
      notify = true;
    }
    if (!notify) continue;

    for (const kind of kinds) {
      if (!isPeriodRolloverInTz(now, user.timezone, kind)) continue;
      const periodKey = previousPeriodKey(kind, now);
      try {
        if (await alreadySent(user.id, kind, periodKey)) {
          skipped++;
          continue;
        }
        const result = await buildAndSendWrappedFor(user, kind, periodKey);
        if (result.status === "sent") {
          await db.insert(auditLogTable).values({
            userId: user.id,
            action: actionFor(kind),
            detail: periodKey,
            metadataJson: { template: result.template, provider: result.provider },
          });
          sent++;
          log.info({ userId: user.id, kind, periodKey, id: result.id }, "Wrapped sent");
        } else {
          if (result.status === "failed") failed++;
          else skipped++;
          log.warn(
            { userId: user.id, kind, periodKey, status: result.status, error: result.error },
            "Wrapped not sent",
          );
        }
      } catch (err) {
        log.error({ userId: user.id, kind, periodKey, err }, "Unexpected wrapped send error");
        failed++;
      }
    }
  }

  log.info({ sent, skipped, failed }, "Wrapped scheduler run complete");
}

/**
 * Registers the hourly cron. Delivers monthly Wrapped on the 1st of each month
 * and yearly Wrapped on Jan 1 (06–09 local), once per user per period via the
 * audit-log idempotency guard.
 */
export function startWrappedScheduler(): void {
  schedule("0 * * * *", () => {
    sendScheduledWrapped().catch((err) =>
      logger.error({ err, scope: "wrappedScheduler" }, "Scheduler tick failed"),
    );
  });
  logger.info(
    "Wrapped scheduler started (hourly; monthly on day 1, yearly on Jan 1, 06–09 local)",
  );
}
