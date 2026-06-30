/**
 * Transactional email templates for FoodLoop.
 *
 * Every template returns a fully-rendered { subject, html, text } so the mailer
 * stays provider-agnostic. The design mirrors the app: German copy, strictly
 * monochrome (black & white), calm typography. No external assets or remote
 * images so the mails render identically everywhere.
 *
 * Privacy: templates NEVER embed sensitive health values unless the caller has
 * already checked consent and passes them in explicitly (see WeeklyReviewData
 * `details`). Without details the weekly review degrades to a generic nudge.
 */

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const APP_NAME = "FoodLoop";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Shared monochrome shell. `bodyHtml` is trusted, pre-escaped markup built by
 * the individual templates.
 */
function layout(opts: {
  preheader: string;
  heading: string;
  bodyHtml: string;
}): string {
  return `<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light only" />
  </head>
  <body style="margin:0;padding:0;background:#ffffff;">
    <span style="display:none!important;opacity:0;color:transparent;height:0;width:0;overflow:hidden;">${escapeHtml(
      opts.preheader,
    )}</span>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;">
      <tr>
        <td align="center" style="padding:40px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#0a0a0a;">
            <tr>
              <td style="padding-bottom:28px;">
                <span style="font-size:15px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#0a0a0a;">${APP_NAME}</span>
              </td>
            </tr>
            <tr>
              <td style="font-size:24px;line-height:1.25;font-weight:700;color:#0a0a0a;padding-bottom:18px;">${escapeHtml(
                opts.heading,
              )}</td>
            </tr>
            <tr>
              <td style="font-size:16px;line-height:1.6;color:#1a1a1a;">${opts.bodyHtml}</td>
            </tr>
            <tr>
              <td style="padding-top:36px;border-top:1px solid #e5e5e5;margin-top:24px;font-size:12px;line-height:1.6;color:#8a8a8a;">
                Du erhältst diese E-Mail, weil du ein ${APP_NAME}-Konto hast.<br />
                ${APP_NAME} ersetzt keine medizinische Beratung.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function button(label: string, url: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0;">
    <tr><td style="border-radius:12px;background:#0a0a0a;">
      <a href="${escapeHtml(
        url,
      )}" style="display:inline-block;padding:14px 26px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:12px;">${escapeHtml(
        label,
      )}</a>
    </td></tr>
  </table>`;
}

function greeting(name?: string | null): string {
  return name && name.trim() ? `Hallo ${name.trim()}` : "Hallo";
}

// ---------------------------------------------------------------------------
// Welcome
// ---------------------------------------------------------------------------

export interface WelcomeData {
  name?: string | null;
}

export function renderWelcome(data: WelcomeData): RenderedEmail {
  const hi = greeting(data.name);
  const subject = `Willkommen bei ${APP_NAME}`;
  const preheader = "Dein Biological Score wartet auf dich.";
  const bodyHtml = `
    <p style="margin:0 0 16px;">${escapeHtml(hi)}, schön, dass du da bist.</p>
    <p style="margin:0 0 16px;">${APP_NAME} verwandelt deine täglichen Gesundheitswerte in einen verständlichen <strong>Biological Score</strong> &mdash; und sagt dir jeden Tag, was du konkret tun kannst.</p>
    <p style="margin:0 0 16px;">So startest du:</p>
    <ul style="margin:0 0 16px;padding-left:20px;">
      <li style="margin-bottom:8px;">Verbinde deine Datenquellen oder mach den täglichen Check-in.</li>
      <li style="margin-bottom:8px;">Sieh dir deine vier Säulen an: Recover, Move, Fuel, Mind.</li>
      <li style="margin-bottom:8px;">Lass dir vom AI-Coach deinen Score erklären.</li>
    </ul>
    <p style="margin:0;">Öffne die App, um loszulegen.</p>`;
  const text = [
    `${hi}, schön, dass du da bist.`,
    "",
    `${APP_NAME} verwandelt deine täglichen Gesundheitswerte in einen verständlichen Biological Score und sagt dir jeden Tag, was du konkret tun kannst.`,
    "",
    "So startest du:",
    "- Verbinde deine Datenquellen oder mach den täglichen Check-in.",
    "- Sieh dir deine vier Säulen an: Recover, Move, Fuel, Mind.",
    "- Lass dir vom AI-Coach deinen Score erklären.",
    "",
    "Öffne die App, um loszulegen.",
  ].join("\n");
  return { subject, html: layout({ preheader, heading: subject, bodyHtml }), text };
}

// ---------------------------------------------------------------------------
// Weekly review
// ---------------------------------------------------------------------------

export interface WeeklyReviewDetailRow {
  label: string;
  value: string;
}

export interface WeeklyReviewData {
  name?: string | null;
  periodLabel: string;
  /**
   * Concrete health values for the week. ONLY pass these when the user has
   * granted the email health-details consent. When omitted the mail renders a
   * privacy-safe version with no health values.
   */
  details?: WeeklyReviewDetailRow[];
}

export function renderWeeklyReview(data: WeeklyReviewData): RenderedEmail {
  const hi = greeting(data.name);
  const subject = `Dein Wochenrückblick (${data.periodLabel})`;
  const hasDetails = !!data.details && data.details.length > 0;
  const preheader = hasDetails
    ? "Deine Woche in Zahlen."
    : "Deine Woche wartet in der App.";

  let bodyHtml = `<p style="margin:0 0 16px;">${escapeHtml(
    hi,
  )}, hier ist dein Rückblick für ${escapeHtml(data.periodLabel)}.</p>`;
  const textLines = [
    `${hi}, hier ist dein Rückblick für ${data.periodLabel}.`,
    "",
  ];

  if (hasDetails) {
    const rows = data
      .details!.map(
        (row) =>
          `<tr>
            <td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:14px;color:#6a6a6a;">${escapeHtml(
              row.label,
            )}</td>
            <td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:15px;font-weight:600;color:#0a0a0a;text-align:right;">${escapeHtml(
              row.value,
            )}</td>
          </tr>`,
      )
      .join("");
    bodyHtml += `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 16px;">${rows}</table>`;
    bodyHtml += `<p style="margin:0;">Öffne die App für die vollständige Auswertung und deinen Plan für die neue Woche.</p>`;
    for (const row of data.details!) {
      textLines.push(`${row.label}: ${row.value}`);
    }
    textLines.push("");
    textLines.push(
      "Öffne die App für die vollständige Auswertung und deinen Plan für die neue Woche.",
    );
  } else {
    bodyHtml += `<p style="margin:0 0 16px;">Deine detaillierten Gesundheitswerte zeigen wir aus Datenschutzgründen nur in der App &mdash; nicht per E-Mail.</p>
    <p style="margin:0;">Öffne ${escapeHtml(
      APP_NAME,
    )}, um deinen vollständigen Wochenrückblick und deinen Plan für die neue Woche zu sehen.</p>`;
    textLines.push(
      "Deine detaillierten Gesundheitswerte zeigen wir aus Datenschutzgründen nur in der App, nicht per E-Mail.",
    );
    textLines.push("");
    textLines.push(
      `Öffne ${APP_NAME}, um deinen vollständigen Wochenrückblick und deinen Plan für die neue Woche zu sehen.`,
    );
  }

  return {
    subject,
    html: layout({ preheader, heading: "Dein Wochenrückblick", bodyHtml }),
    text: textLines.join("\n"),
  };
}

// ---------------------------------------------------------------------------
// Wrapped (monthly / yearly recap)
//
// The ONE sanctioned exception to FoodLoop's strict monochrome rule: the
// Wrapped hero block is colored. These accent tokens are LOCAL to the Wrapped
// feature — they live here and in the app viewer, NEVER in constants/colors.ts.
// ---------------------------------------------------------------------------

export interface WrappedHighlightRow {
  label: string;
  value: string;
}

export interface WrappedEmailData {
  name?: string | null;
  periodKind: "month" | "year";
  periodLabel: string;
  /** Hero headline score (0–100). */
  headlineScore: number;
  /** Colored hero accent (Wrapped-local; never in colors.ts). */
  accent?: string;
  /** Deep link into the in-app Wrapped viewer for this period. */
  appUrl: string;
  /**
   * Concrete recap values. ONLY pass these when the user granted the email
   * health-details consent; without them the mail degrades to a privacy-safe
   * nudge that still links into the app.
   */
  highlights?: WrappedHighlightRow[];
}

export function renderWrapped(data: WrappedEmailData): RenderedEmail {
  const hi = greeting(data.name);
  const accent = data.accent ?? "#5B5BFF";
  const kindWord = data.periodKind === "year" ? "Jahr" : "Monat";
  const subject =
    data.periodKind === "year"
      ? `Dein FoodLoop Wrapped ${data.periodLabel.replace(/^Dein FoodLoop /, "")}`
      : `Dein FoodLoop Wrapped – ${data.periodLabel}`;
  const hasHighlights = !!data.highlights && data.highlights.length > 0;
  const preheader = `Dein ${kindWord} in einer Story.`;

  // Colored hero card (sanctioned Wrapped exception).
  const hero = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-radius:20px;background:${escapeHtml(
    accent,
  )};">
      <tr><td style="padding:28px 24px;text-align:center;">
        <div style="font-size:13px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:rgba(255,255,255,0.85);">${escapeHtml(
          data.periodLabel,
        )}</div>
        <div style="font-size:72px;line-height:1.05;font-weight:800;color:#ffffff;padding:8px 0 2px;">${escapeHtml(
          String(data.headlineScore),
        )}</div>
        <div style="font-size:14px;font-weight:600;color:rgba(255,255,255,0.9);">Dein Spitzen-Score</div>
      </td></tr>
    </table>`;

  let bodyHtml = `<p style="margin:0 0 16px;">${escapeHtml(
    hi,
  )}, dein ${escapeHtml(kindWord)} ist fertig.</p>${hero}`;
  const textLines = [
    `${hi}, dein ${kindWord} ist fertig.`,
    "",
    `${data.periodLabel} — Spitzen-Score ${data.headlineScore}`,
    "",
  ];

  if (hasHighlights) {
    const rows = data
      .highlights!.map(
        (row) =>
          `<tr>
            <td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:14px;color:#6a6a6a;">${escapeHtml(
              row.label,
            )}</td>
            <td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:15px;font-weight:600;color:#0a0a0a;text-align:right;">${escapeHtml(
              row.value,
            )}</td>
          </tr>`,
      )
      .join("");
    bodyHtml += `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 8px;">${rows}</table>`;
    for (const row of data.highlights!) {
      textLines.push(`${row.label}: ${row.value}`);
    }
    textLines.push("");
  } else {
    bodyHtml += `<p style="margin:0 0 8px;">Deine vollständige Story mit allen Karten zeigen wir aus Datenschutzgründen nur in der App.</p>`;
    textLines.push(
      "Deine vollständige Story zeigen wir aus Datenschutzgründen nur in der App.",
    );
    textLines.push("");
  }

  bodyHtml += `<p style="margin:0 0 8px;">Öffne deine Story, swipe durch die Karten und teile dein Highlight.</p>${button(
    "Wrapped öffnen \u2192",
    data.appUrl,
  )}`;
  textLines.push("Öffne deine Story in der App:");
  textLines.push(data.appUrl);

  return {
    subject,
    html: layout({ preheader, heading: "FoodLoop Wrapped", bodyHtml }),
    text: textLines.join("\n"),
  };
}

// ---------------------------------------------------------------------------
// Prepared templates (wired in follow-up tasks)
// ---------------------------------------------------------------------------

export interface MagicLinkData {
  name?: string | null;
  url: string;
  expiresInMinutes?: number;
}

export function renderMagicLink(data: MagicLinkData): RenderedEmail {
  const hi = greeting(data.name);
  const subject = `Dein Anmelde-Link für ${APP_NAME}`;
  const minutes = data.expiresInMinutes ?? 15;
  const preheader = "Tippe auf den Button, um dich anzumelden.";
  const bodyHtml = `
    <p style="margin:0 0 16px;">${escapeHtml(
      hi,
    )}, tippe auf den Button, um dich bei ${escapeHtml(APP_NAME)} anzumelden.</p>
    ${button("Jetzt anmelden", data.url)}
    <p style="margin:0 0 16px;color:#6a6a6a;font-size:14px;">Dieser Link ist ${minutes} Minuten gültig und nur einmal verwendbar.</p>
    <p style="margin:0;color:#6a6a6a;font-size:14px;">Wenn du das nicht warst, kannst du diese E-Mail ignorieren.</p>`;
  const text = [
    `${hi}, melde dich bei ${APP_NAME} an:`,
    data.url,
    "",
    `Dieser Link ist ${minutes} Minuten gültig und nur einmal verwendbar.`,
    "Wenn du das nicht warst, kannst du diese E-Mail ignorieren.",
  ].join("\n");
  return { subject, html: layout({ preheader, heading: "Anmelden", bodyHtml }), text };
}

export interface ReportData {
  name?: string | null;
  title: string;
  periodLabel: string;
  url: string;
}

export function renderReport(data: ReportData): RenderedEmail {
  const hi = greeting(data.name);
  const subject = `${data.title} (${data.periodLabel})`;
  const preheader = "Dein Report ist fertig.";
  const bodyHtml = `
    <p style="margin:0 0 16px;">${escapeHtml(hi)}, dein Report &bdquo;${escapeHtml(
      data.title,
    )}&ldquo; für ${escapeHtml(data.periodLabel)} ist fertig.</p>
    ${button("Report öffnen", data.url)}
    <p style="margin:0;color:#6a6a6a;font-size:14px;">Der Report ist nur über deinen persönlichen Link in der App abrufbar.</p>`;
  const text = [
    `${hi}, dein Report "${data.title}" für ${data.periodLabel} ist fertig.`,
    data.url,
    "",
    "Der Report ist nur über deinen persönlichen Link in der App abrufbar.",
  ].join("\n");
  return { subject, html: layout({ preheader, heading: data.title, bodyHtml }), text };
}

// ---------------------------------------------------------------------------
// Payment failed
// ---------------------------------------------------------------------------

export interface PaymentFailedData {
  name?: string | null;
  /** Stripe customer billing-portal URL to update payment details. */
  portalUrl: string;
}

export function renderPaymentFailed(data: PaymentFailedData): RenderedEmail {
  const hi = greeting(data.name);
  const subject = `Zahlung fehlgeschlagen – bitte Zahlungsmethode aktualisieren`;
  const preheader = "Eine Zahlung konnte nicht verarbeitet werden. Bitte jetzt aktualisieren.";
  const bodyHtml = `
    <p style="margin:0 0 16px;">${escapeHtml(hi)}, leider konnte deine letzte Zahlung für ${escapeHtml(APP_NAME)} nicht verarbeitet werden.</p>
    <p style="margin:0 0 16px;">Um dein Premium-Abo nicht zu verlieren, aktualisiere bitte jetzt deine Zahlungsmethode:</p>
    ${button("Zahlungsmethode aktualisieren", data.portalUrl)}
    <p style="margin:0 0 16px;color:#6a6a6a;font-size:14px;">Stripe versucht die Zahlung in den nächsten Tagen erneut. Solange die Zahlung aussteht, ist dein Zugang zu den Premium-Funktionen eingeschränkt.</p>
    <p style="margin:0;color:#6a6a6a;font-size:14px;">Falls du Fragen hast, antworte einfach auf diese E-Mail.</p>`;
  const text = [
    `${hi}, leider konnte deine letzte Zahlung für ${APP_NAME} nicht verarbeitet werden.`,
    "",
    "Um dein Premium-Abo nicht zu verlieren, aktualisiere bitte jetzt deine Zahlungsmethode:",
    data.portalUrl,
    "",
    "Stripe versucht die Zahlung in den nächsten Tagen erneut. Solange die Zahlung aussteht, ist dein Zugang zu den Premium-Funktionen eingeschränkt.",
    "",
    "Falls du Fragen hast, antworte einfach auf diese E-Mail.",
  ].join("\n");
  return {
    subject,
    html: layout({ preheader, heading: "Zahlung fehlgeschlagen", bodyHtml }),
    text,
  };
}

// ---------------------------------------------------------------------------
// Partner application approved (with profile setup CTA)
// ---------------------------------------------------------------------------

export interface PartnerApprovedData {
  name: string;
  profileUrl: string;
}

export function renderPartnerApproved(data: PartnerApprovedData): RenderedEmail {
  const hi = greeting(data.name);
  const subject = "Deine FoodLoop Partner-Bewerbung wurde genehmigt";
  const preheader = "Richte jetzt dein Profil ein, um in der FoodLoop Community sichtbar zu werden.";
  const bodyHtml = `
    <p style="margin:0 0 16px;">${escapeHtml(hi)}, herzlich willkommen im FoodLoop Partner-Netzwerk!</p>
    <p style="margin:0 0 16px;"><strong>Deine Bewerbung wurde genehmigt.</strong> Richte jetzt dein Profil ein, damit Nutzerinnen und Nutzer dich in der App finden können.</p>
    <p style="margin:0 0 8px;">So bereitest du dich vor:</p>
    <ul style="margin:0 0 16px;padding-left:20px;">
      <li style="margin-bottom:8px;"><strong>Logo</strong> &mdash; Lade dein Logo hoch (quadratisch, mind. 400&thinsp;&times;&thinsp;400&thinsp;px).</li>
      <li style="margin-bottom:8px;"><strong>Bio</strong> &mdash; Schreib eine kurze Beschreibung deines Angebots (2&ndash;4 S&auml;tze).</li>
      <li style="margin-bottom:8px;"><strong>Leistungen</strong> &mdash; Trage deine konkreten Services oder Produkte ein.</li>
      <li style="margin-bottom:8px;"><strong>Verf&uuml;gbarkeit</strong> &mdash; Gib an, wann und wo du buchbar bist.</li>
    </ul>
    ${button("Profil jetzt einrichten \u2192", data.profileUrl)}
    <p style="margin:0;color:#6a6a6a;font-size:14px;">Bei Fragen erreichst du uns unter <a href="mailto:partner@foodloop.life" style="color:#0a0a0a;">partner@foodloop.life</a>.</p>`;
  const text = [
    `${hi}, herzlich willkommen im FoodLoop Partner-Netzwerk!`,
    "",
    "Deine Bewerbung wurde genehmigt. Richte jetzt dein Profil ein:",
    data.profileUrl,
    "",
    "Was du vorbereiten solltest:",
    "- Logo (quadratisch, mind. 400x400 px)",
    "- Bio (2-4 Sätze zu deinem Angebot)",
    "- Leistungen (deine konkreten Services oder Produkte)",
    "- Verfügbarkeit (wann und wo du buchbar bist)",
    "",
    "Bei Fragen: partner@foodloop.life",
  ].join("\n");
  return {
    subject,
    html: layout({ preheader, heading: "Willkommen im Partner-Netzwerk", bodyHtml }),
    text,
  };
}

// ---------------------------------------------------------------------------
// Partner profile setup reminder (sent 48 h after approval when still incomplete)
// ---------------------------------------------------------------------------

export interface PartnerProfileReminderData {
  name: string;
  profileUrl: string;
}

export function renderPartnerProfileReminder(data: PartnerProfileReminderData): RenderedEmail {
  const hi = greeting(data.name);
  const subject = "Erinnerung: Dein FoodLoop-Partnerprofil ist noch nicht vollständig";
  const preheader = "Richte dein Profil ein, um in der FoodLoop Community sichtbar zu werden.";
  const bodyHtml = `
    <p style="margin:0 0 16px;">${escapeHtml(hi)}, wir wollten kurz nachfragen.</p>
    <p style="margin:0 0 16px;">Dein FoodLoop-Partnerprofil ist noch nicht eingerichtet. Nutzerinnen und Nutzer k&ouml;nnen dich noch nicht in der App finden.</p>
    <p style="margin:0 0 8px;">Das brauchst du f&uuml;r ein vollst&auml;ndiges Profil:</p>
    <ul style="margin:0 0 16px;padding-left:20px;">
      <li style="margin-bottom:8px;"><strong>Logo</strong> &mdash; Quadratisch, mind. 400&thinsp;&times;&thinsp;400&thinsp;px.</li>
      <li style="margin-bottom:8px;"><strong>Bio</strong> &mdash; 2&ndash;4 S&auml;tze zu deinem Angebot.</li>
      <li style="margin-bottom:8px;"><strong>Leistungen</strong> &mdash; Deine konkreten Services oder Produkte.</li>
      <li style="margin-bottom:8px;"><strong>Verf&uuml;gbarkeit</strong> &mdash; Wann und wo du buchbar bist.</li>
    </ul>
    ${button("Profil jetzt einrichten \u2192", data.profileUrl)}
    <p style="margin:0;color:#6a6a6a;font-size:14px;">Du bekommst diese Erinnerung nur einmal. Bei Fragen melde dich unter <a href="mailto:partner@foodloop.life" style="color:#0a0a0a;">partner@foodloop.life</a>.</p>`;
  const text = [
    `${hi}, dein FoodLoop-Partnerprofil ist noch nicht eingerichtet.`,
    "",
    "Nutzerinnen und Nutzer können dich noch nicht in der App finden.",
    "Richte dein Profil jetzt ein:",
    data.profileUrl,
    "",
    "Was du brauchst:",
    "- Logo (quadratisch, mind. 400x400 px)",
    "- Bio (2-4 Sätze zu deinem Angebot)",
    "- Leistungen (deine konkreten Services oder Produkte)",
    "- Verfügbarkeit (wann und wo du buchbar bist)",
    "",
    "Du bekommst diese Erinnerung nur einmal. Bei Fragen: partner@foodloop.life",
  ].join("\n");
  return {
    subject,
    html: layout({ preheader, heading: "Dein Profil wartet auf dich", bodyHtml }),
    text,
  };
}

// ---------------------------------------------------------------------------
// Partner profile completed (first time all 4 sections are filled)
// ---------------------------------------------------------------------------

export interface PartnerProfileCompletedData {
  name: string;
  companyName: string;
  dashboardUrl: string;
}

export function renderPartnerProfileCompleted(
  data: PartnerProfileCompletedData,
): RenderedEmail {
  const hi = greeting(data.name);
  const subject = "Dein FoodLoop-Partnerprofil ist jetzt live";
  const preheader = "Dein Profil ist vollständig – Nutzerinnen und Nutzer können dich jetzt in FoodLoop Connect finden.";
  const bodyHtml = `
    <p style="margin:0 0 16px;">${escapeHtml(hi)}, herzlichen Glückwunsch!</p>
    <p style="margin:0 0 16px;"><strong>${escapeHtml(data.companyName)}</strong> ist ab sofort vollständig eingerichtet und für Nutzerinnen und Nutzer in <strong>FoodLoop Connect</strong> sichtbar.</p>
    <p style="margin:0 0 16px;">Das bedeutet:</p>
    <ul style="margin:0 0 16px;padding-left:20px;">
      <li style="margin-bottom:8px;">Dein Profil erscheint in den personalisierten Empfehlungen der App.</li>
      <li style="margin-bottom:8px;">Nutzerinnen und Nutzer können dich direkt buchen und bewerten.</li>
      <li style="margin-bottom:8px;">Das FoodLoop Loop-Match-System empfiehlt dich passend zum Gesundheitsziel jedes Nutzers.</li>
    </ul>
    ${button("Zum Partner-Dashboard \u2192", data.dashboardUrl)}
    <p style="margin:0;color:#6a6a6a;font-size:14px;">Fragen oder Änderungswünsche? Wir sind unter <a href="mailto:partner@foodloop.life" style="color:#0a0a0a;">partner@foodloop.life</a> erreichbar.</p>`;
  const text = [
    `${hi}, herzlichen Glückwunsch!`,
    "",
    `${data.companyName} ist ab sofort vollständig eingerichtet und in FoodLoop Connect sichtbar.`,
    "",
    "Das bedeutet:",
    "- Dein Profil erscheint in den personalisierten Empfehlungen der App.",
    "- Nutzerinnen und Nutzer können dich direkt buchen und bewerten.",
    "- Das FoodLoop Loop-Match-System empfiehlt dich passend zum Gesundheitsziel jedes Nutzers.",
    "",
    "Zum Partner-Dashboard:",
    data.dashboardUrl,
    "",
    "Fragen oder Änderungswünsche? partner@foodloop.life",
  ].join("\n");
  return {
    subject,
    html: layout({ preheader, heading: "Dein Profil ist jetzt live", bodyHtml }),
    text,
  };
}

// ---------------------------------------------------------------------------
// Invoice
// ---------------------------------------------------------------------------

export interface InvoiceData {
  name?: string | null;
  invoiceNumber: string;
  amountLabel: string;
  periodLabel: string;
  url?: string;
}

export function renderInvoice(data: InvoiceData): RenderedEmail {
  const hi = greeting(data.name);
  const subject = `Rechnung ${data.invoiceNumber}`;
  const preheader = `Rechnung ${data.invoiceNumber} über ${data.amountLabel}`;
  const bodyHtml = `
    <p style="margin:0 0 16px;">${escapeHtml(
      hi,
    )}, vielen Dank für deine Nutzung von ${escapeHtml(APP_NAME)}.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 16px;">
      <tr><td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:14px;color:#6a6a6a;">Rechnungsnummer</td><td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:15px;font-weight:600;color:#0a0a0a;text-align:right;">${escapeHtml(
        data.invoiceNumber,
      )}</td></tr>
      <tr><td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:14px;color:#6a6a6a;">Zeitraum</td><td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:15px;font-weight:600;color:#0a0a0a;text-align:right;">${escapeHtml(
        data.periodLabel,
      )}</td></tr>
      <tr><td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:14px;color:#6a6a6a;">Betrag</td><td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:15px;font-weight:600;color:#0a0a0a;text-align:right;">${escapeHtml(
        data.amountLabel,
      )}</td></tr>
    </table>
    ${data.url ? button("Rechnung ansehen", data.url) : ""}
    <p style="margin:0;color:#6a6a6a;font-size:14px;">Diese Rechnung dient nur zu deiner Information.</p>`;
  const textLines = [
    `${hi}, vielen Dank für deine Nutzung von ${APP_NAME}.`,
    "",
    `Rechnungsnummer: ${data.invoiceNumber}`,
    `Zeitraum: ${data.periodLabel}`,
    `Betrag: ${data.amountLabel}`,
  ];
  if (data.url) {
    textLines.push("", data.url);
  }
  return {
    subject,
    html: layout({ preheader, heading: `Rechnung ${data.invoiceNumber}`, bodyHtml }),
    text: textLines.join("\n"),
  };
}
