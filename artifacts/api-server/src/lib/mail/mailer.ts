import { logger } from "../logger";
import { resolveResendTransport, resendSend } from "./resend";
import { hasConsent } from "../consent";
import { writeAudit } from "../audit";
import {
  renderInvoice,
  renderMagicLink,
  renderPartnerApproved,
  renderPartnerProfileCompleted,
  renderPartnerProfileReminder,
  renderPaymentFailed,
  renderReport,
  renderWeeklyReview,
  renderWelcome,
  renderWrapped,
  type InvoiceData,
  type MagicLinkData,
  type PartnerApprovedData,
  type PartnerProfileCompletedData,
  type PartnerProfileReminderData,
  type PaymentFailedData,
  type RenderedEmail,
  type ReportData,
  type WeeklyReviewData,
  type WelcomeData,
  type WrappedEmailData,
} from "./templates";

// Defaults to the account's verified sending domain. Override via RESEND_FROM.
const DEFAULT_FROM = "FoodLoop <noreply@foodloop.life>";
const MAX_ATTEMPTS = 3;
const BASE_BACKOFF_MS = 300;
const RETRY_DELAY_MS = 60_000;

export type MailStatus = "sent" | "skipped" | "failed";

export interface MailSendResult {
  status: MailStatus;
  template: string;
  provider?: string | null;
  id?: string | null;
  error?: string | null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Core reusable send. Renders are done by the caller; this function only owns
 * provider resolution, retry-with-backoff and logging. It NEVER throws — a
 * failed mail must not break the request that triggered it.
 *
 * When `userId` is provided:
 *  - skips the send if the user has revoked the `account_notifications` consent
 *  - schedules a single background retry after 60 s on total failure
 *  - writes a `mail_failure` audit entry if the background retry also fails
 */
export async function sendEmail(args: {
  to: string;
  template: string;
  email: RenderedEmail;
  /** Optional: user id used for consent check and audit logging. */
  userId?: string;
}): Promise<MailSendResult> {
  const { to, template, email, userId } = args;
  const log = logger.child({ scope: "mail", template, to, userId });

  // ── Consent gate ────────────────────────────────────────────────────────────
  if (userId) {
    try {
      const allowed = await hasConsent(userId, "account_notifications");
      if (!allowed) {
        log.info("Email skipped: account_notifications consent not granted");
        return { status: "skipped", template, error: "consent_revoked" };
      }
    } catch (err) {
      log.warn({ err }, "Consent check failed; proceeding with send");
    }
  }

  const transport = resolveResendTransport();
  if (!transport) {
    log.warn("No email provider configured; skipping send");
    return { status: "skipped", template, error: "no_provider" };
  }

  const from = process.env.RESEND_FROM ?? DEFAULT_FROM;

  // ── Immediate send with quick retry-backoff (transient network errors) ──────
  let lastError = "";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const { id } = await resendSend(transport, {
        from,
        to,
        subject: email.subject,
        html: email.html,
        text: email.text,
      });
      log.info({ attempt, id }, "Email sent");
      return { status: "sent", template, provider: "resend", id: id || null };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      log.warn({ attempt, err: lastError }, "Email send attempt failed");
      if (attempt < MAX_ATTEMPTS) {
        await sleep(BASE_BACKOFF_MS * 2 ** (attempt - 1));
      }
    }
  }

  log.error({ error: lastError }, "Email send failed after quick retries; scheduling 60 s background retry");

  // ── Background retry after 60 s ─────────────────────────────────────────────
  // Fire-and-forget: the caller returns immediately. If the retry also fails,
  // a `mail_failure` row is written to the audit trail.
  setTimeout(() => {
    void (async () => {
      const retryLog = logger.child({ scope: "mail_retry", template, to, userId });
      try {
        const { id } = await resendSend(transport!, {
          from,
          to,
          subject: email.subject,
          html: email.html,
          text: email.text,
        });
        retryLog.info({ id }, "Email sent on background retry");
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        retryLog.error({ err: errMsg }, "Email background retry failed; writing mail_failure audit entry");
        if (userId) {
          try {
            await writeAudit(userId, "mail_failure", template, { to, error: errMsg });
          } catch (auditErr) {
            retryLog.error({ auditErr }, "Failed to write mail_failure audit entry");
          }
        }
      }
    })();
  }, RETRY_DELAY_MS);

  return { status: "failed", template, provider: "resend", error: lastError };
}

// ---------------------------------------------------------------------------
// High-level, named senders — all accept an optional userId that is threaded
// through to sendEmail for consent gating, background retry, and audit logging.
// ---------------------------------------------------------------------------

export function sendWelcomeEmail(
  to: string,
  data: WelcomeData = {},
  userId?: string,
): Promise<MailSendResult> {
  return sendEmail({ to, template: "welcome", email: renderWelcome(data), userId });
}

export function sendWeeklyReviewEmail(
  to: string,
  data: WeeklyReviewData,
  userId?: string,
): Promise<MailSendResult> {
  return sendEmail({
    to,
    template: "weekly_review",
    email: renderWeeklyReview(data),
    userId,
  });
}

export function sendWrappedEmail(
  to: string,
  data: WrappedEmailData,
  userId?: string,
): Promise<MailSendResult> {
  return sendEmail({
    to,
    template: `wrapped_${data.periodKind}`,
    email: renderWrapped(data),
    userId,
  });
}

export function sendMagicLinkEmail(
  to: string,
  data: MagicLinkData,
  userId?: string,
): Promise<MailSendResult> {
  return sendEmail({
    to,
    template: "magic_link",
    email: renderMagicLink(data),
    userId,
  });
}

export function sendReportEmail(
  to: string,
  data: ReportData,
  userId?: string,
): Promise<MailSendResult> {
  return sendEmail({ to, template: "report", email: renderReport(data), userId });
}

export function sendInvoiceEmail(
  to: string,
  data: InvoiceData,
  userId?: string,
): Promise<MailSendResult> {
  return sendEmail({ to, template: "invoice", email: renderInvoice(data), userId });
}

export function sendPaymentFailedEmail(
  to: string,
  data: PaymentFailedData,
  userId?: string,
): Promise<MailSendResult> {
  return sendEmail({
    to,
    template: "payment_failed",
    email: renderPaymentFailed(data),
    userId,
  });
}

export function sendPartnerApprovedEmail(
  to: string,
  data: PartnerApprovedData,
  userId?: string,
): Promise<MailSendResult> {
  return sendEmail({
    to,
    template: "partner_application_approved",
    email: renderPartnerApproved(data),
    userId,
  });
}

export function sendPartnerProfileReminderEmail(
  to: string,
  data: PartnerProfileReminderData,
  userId?: string,
): Promise<MailSendResult> {
  return sendEmail({
    to,
    template: "partner_profile_reminder",
    email: renderPartnerProfileReminder(data),
    userId,
  });
}

export function sendPartnerProfileCompletedEmail(
  to: string,
  data: PartnerProfileCompletedData,
  userId?: string,
): Promise<MailSendResult> {
  return sendEmail({
    to,
    template: "partner_profile_completed",
    email: renderPartnerProfileCompleted(data),
    userId,
  });
}
