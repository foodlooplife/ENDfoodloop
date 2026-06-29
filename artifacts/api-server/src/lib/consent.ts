import type { Request, Response, NextFunction, RequestHandler } from "express";
import { and, eq } from "drizzle-orm";
import { db, consentsTable } from "@workspace/db";

/**
 * Version of the legal/consent texts the user is agreeing to. Bump this whenever
 * the wording or scope of any consent changes so re-consent can be required.
 */
export const LEGAL_TEXT_VERSION = "2026-06-01";

export interface ConsentCatalogEntry {
  // Stable machine key persisted in `consents.consent_type`.
  consentType: string;
  // The original A–H block id from the app's Privacy Center.
  block: string;
  title: string;
  purpose: string;
  // Required consents cannot be revoked (basic account operation).
  required: boolean;
  // Whether the consent is granted by default after onboarding (mirrors the
  // app's established A–E on / F–H off defaults).
  defaultGranted: boolean;
}

/**
 * The canonical consent catalogue. Carries the same meanings as the Privacy
 * Center blocks A–H in the app's demoData, but keyed by stable machine names
 * the rest of the backend can gate on.
 */
export const CONSENT_CATALOG: ConsentCatalogEntry[] = [
  { consentType: "basic_profile", block: "A", title: "Basisprofil", purpose: "Konto, Ziele & App-Funktion", required: true, defaultGranted: true },
  { consentType: "health_metrics", block: "B", title: "Health-Metriken", purpose: "Score & Coach berechnen", required: false, defaultGranted: true },
  { consentType: "wearable_sync", block: "C", title: "Wearable-Sync", purpose: "Passive Daten importieren", required: false, defaultGranted: true },
  { consentType: "nutrition_data", block: "D", title: "Ernährungsdaten", purpose: "Fuel-Score & Empfehlungen", required: false, defaultGranted: true },
  { consentType: "mental_checkins", block: "E", title: "Mentale Check-ins", purpose: "Mind-Score & Trends", required: false, defaultGranted: true },
  { consentType: "partner_recommendations", block: "F", title: "Partner-Empfehlungen", purpose: "Connect & Shop (ohne Datenweitergabe)", required: false, defaultGranted: false },
  { consentType: "anonymous_research", block: "G", title: "Anonyme Forschung", purpose: "Pseudonymisierte Produktverbesserung", required: false, defaultGranted: false },
  { consentType: "prevention_sharing", block: "H", title: "Prävention & Erstattung", purpose: "Teilen mit Kasse/Versicherung — nur nach Opt-in", required: false, defaultGranted: false },
  { consentType: "ai_processing", block: "J", title: "KI-Verarbeitung", purpose: "Coach-Antworten von einer KI generieren (pseudonymisiert)", required: false, defaultGranted: true },
  /**
   * K — Konto-Benachrichtigungen (account_notifications)
   *
   * Governs transactional account/billing emails: payment receipts, payment
   * failure alerts, subscription changes, security notices. These are NOT
   * marketing emails — they are sent on the basis of the user's active
   * contract with FoodLoop (GDPR Art. 6(1)(b)). defaultGranted: true because
   * users expect and need billing notifications. Users may opt out via the
   * Privacy Center, in which case payment-failure emails are suppressed.
   */
  { consentType: "account_notifications", block: "K", title: "Konto-Benachrichtigungen", purpose: "Transaktionale E-Mails: Zahlungen, Abonnement-Änderungen, Sicherheitshinweise", required: false, defaultGranted: true },
  { consentType: "digital_twin", block: "L", title: "Digitaler Zwilling", purpose: "Körper­modell, pillar­übergreifende Muster & Szenarien — nur auf deinem Gerät verarbeitet", required: false, defaultGranted: false },
  /**
   * M — Klinische Daten (clinical_data)
   *
   * Governs ingestion and storage of clinical-grade health data: CGM glucose
   * time-series (Dexcom / Abbott LibreLink), manually entered laboratory
   * results (vitamin D, LDL, HbA1c, CRP, ferritin, B12, TSH), and EKG
   * point measurements. Stored in `clinical_lab_entries` and indexed into
   * `daily_health_summary` via the standard ingestion pipeline. defaultGranted
   * false — users must explicitly opt in before any clinical data is stored.
   */
  { consentType: "clinical_data", block: "M", title: "Klinische Daten", purpose: "CGM-Glukose, Laborwerte & EKG — nur für dich sichtbar, nie geteilt", required: false, defaultGranted: false },
];

export const CONSENT_TYPES = CONSENT_CATALOG.map((c) => c.consentType);

export function consentEntry(consentType: string): ConsentCatalogEntry | undefined {
  return CONSENT_CATALOG.find((c) => c.consentType === consentType);
}

/**
 * Returns true when the user currently has a granted consent of the given type.
 *
 * Returns false when no consent row exists (i.e. the user has never explicitly
 * granted or revoked this consent). Use `hasConsentOrDefault` when you want
 * missing rows to fall back to the catalogue's `defaultGranted` value.
 */
export async function hasConsent(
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
 * Like `hasConsent`, but falls back to the catalogue's `defaultGranted` value
 * when no consent row exists for the user. Use this when a missing row should
 * be treated the same as "not yet opted out" rather than "explicitly denied".
 *
 * Correct for consent types that are opt-OUT (defaultGranted: true) — e.g.
 * `account_notifications` — where a new user who has never visited the Privacy
 * Center should still receive transactional emails until they explicitly revoke.
 */
export async function hasConsentOrDefault(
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

  if (rows.length === 0) {
    // No row yet — use the catalogue default.
    const entry = consentEntry(consentType);
    return entry?.defaultGranted ?? false;
  }

  return rows[0]!.status === "granted";
}

/**
 * Reusable consent gate. Mount AFTER requireAuth on any route performing a
 * sensitive operation (health import, AI coach, partner/shop sharing). Blocks
 * with 403 `consent_required` when the user has not granted the consent.
 *
 * Used later by the Health-Import, Coach and Shop tasks — this task only
 * provides the gate.
 */
export function requireConsent(consentType: string): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    const user = req.dbUser;
    if (!user) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    try {
      const ok = await hasConsent(user.id, consentType);
      if (!ok) {
        res.status(403).json({
          error: "consent_required",
          message: `Missing consent: ${consentType}`,
        });
        return;
      }
      next();
    } catch (err) {
      req.log?.error({ err, consentType }, "requireConsent failed");
      res.status(500).json({ error: "consent_check_failed" });
    }
  };
}
