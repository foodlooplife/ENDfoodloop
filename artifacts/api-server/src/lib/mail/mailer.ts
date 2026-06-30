import { logger } from "../logger";
import { resolveResendTransport, resendSend } from "./resend";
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
 */
export async function sendEmail(args: {
  to: string;
  template: string;
  email: RenderedEmail;
}): Promise<MailSendResult> {
  const { to, template, email } = args;
  const log = logger.child({ scope: "mail", template, to });

  const transport = resolveResendTransport();
  if (!transport) {
    log.warn("No email provider configured; skipping send");
    return { status: "skipped", template, error: "no_provider" };
  }

  const from = process.env.RESEND_FROM ?? DEFAULT_FROM;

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

  log.error({ error: lastError }, "Email send failed after retries");
  return { status: "failed", template, provider: "resend", error: lastError };
}

// ---------------------------------------------------------------------------
// High-level, named senders
// ---------------------------------------------------------------------------

export function sendWelcomeEmail(
  to: string,
  data: WelcomeData = {},
): Promise<MailSendResult> {
  return sendEmail({ to, template: "welcome", email: renderWelcome(data) });
}

export function sendWeeklyReviewEmail(
  to: string,
  data: WeeklyReviewData,
): Promise<MailSendResult> {
  return sendEmail({
    to,
    template: "weekly_review",
    email: renderWeeklyReview(data),
  });
}

export function sendWrappedEmail(
  to: string,
  data: WrappedEmailData,
): Promise<MailSendResult> {
  return sendEmail({
    to,
    template: `wrapped_${data.periodKind}`,
    email: renderWrapped(data),
  });
}

export function sendMagicLinkEmail(
  to: string,
  data: MagicLinkData,
): Promise<MailSendResult> {
  return sendEmail({
    to,
    template: "magic_link",
    email: renderMagicLink(data),
  });
}

export function sendReportEmail(
  to: string,
  data: ReportData,
): Promise<MailSendResult> {
  return sendEmail({ to, template: "report", email: renderReport(data) });
}

export function sendInvoiceEmail(
  to: string,
  data: InvoiceData,
): Promise<MailSendResult> {
  return sendEmail({ to, template: "invoice", email: renderInvoice(data) });
}

export function sendPaymentFailedEmail(
  to: string,
  data: PaymentFailedData,
): Promise<MailSendResult> {
  return sendEmail({
    to,
    template: "payment_failed",
    email: renderPaymentFailed(data),
  });
}

export function sendPartnerApprovedEmail(
  to: string,
  data: PartnerApprovedData,
): Promise<MailSendResult> {
  return sendEmail({
    to,
    template: "partner_application_approved",
    email: renderPartnerApproved(data),
  });
}

export function sendPartnerProfileReminderEmail(
  to: string,
  data: PartnerProfileReminderData,
): Promise<MailSendResult> {
  return sendEmail({
    to,
    template: "partner_profile_reminder",
    email: renderPartnerProfileReminder(data),
  });
}

export function sendPartnerProfileCompletedEmail(
  to: string,
  data: PartnerProfileCompletedData,
): Promise<MailSendResult> {
  return sendEmail({
    to,
    template: "partner_profile_completed",
    email: renderPartnerProfileCompleted(data),
  });
}
