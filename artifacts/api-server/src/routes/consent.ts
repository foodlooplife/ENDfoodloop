import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, consentsTable, type Consent } from "@workspace/db";
import {
  ListConsentsResponse,
  GrantConsentBody,
  GrantConsentResponse,
  RevokeConsentBody,
  RevokeConsentResponse,
} from "@workspace/api-zod";
import {
  CONSENT_CATALOG,
  consentEntry,
  LEGAL_TEXT_VERSION,
  type ConsentCatalogEntry,
} from "../lib/consent";
import { writeAudit } from "../lib/audit";

const router: IRouter = Router();

type ConsentRow = Pick<
  Consent,
  "consentType" | "status" | "legalTextVersion" | "grantedAt" | "revokedAt"
>;

// Merge the static catalogue with the user's stored decisions into the
// API ConsentBlock shape.
function toBlock(
  entry: ConsentCatalogEntry,
  row: ConsentRow | undefined,
) {
  const status = row?.status ?? (entry.defaultGranted ? "granted" : "pending");
  return {
    consentType: entry.consentType,
    title: entry.title,
    purpose: entry.purpose,
    status,
    required: entry.required,
    legalTextVersion: row?.legalTextVersion ?? null,
    grantedAt: row?.grantedAt ?? null,
    revokedAt: row?.revokedAt ?? null,
  };
}

async function loadRows(userId: string): Promise<ConsentRow[]> {
  return db
    .select({
      consentType: consentsTable.consentType,
      status: consentsTable.status,
      legalTextVersion: consentsTable.legalTextVersion,
      grantedAt: consentsTable.grantedAt,
      revokedAt: consentsTable.revokedAt,
    })
    .from(consentsTable)
    .where(eq(consentsTable.userId, userId));
}

// Seed the catalogue defaults the first time a user touches their consents so
// their established onboarding state (A–E on, F–H off) is persisted.
async function seedIfEmpty(userId: string): Promise<void> {
  const existing = await db
    .select({ id: consentsTable.id })
    .from(consentsTable)
    .where(eq(consentsTable.userId, userId))
    .limit(1);
  if (existing.length > 0) return;

  const now = new Date();
  await db
    .insert(consentsTable)
    .values(
      CONSENT_CATALOG.map((entry) => ({
        userId,
        consentType: entry.consentType,
        status: entry.defaultGranted ? "granted" : "pending",
        legalTextVersion: entry.defaultGranted ? LEGAL_TEXT_VERSION : null,
        grantedAt: entry.defaultGranted ? now : null,
        revokedAt: null,
      })),
    )
    .onConflictDoNothing();
  await writeAudit(userId, "consent_seeded", "Consent-Defaults initialisiert", {
    legalTextVersion: LEGAL_TEXT_VERSION,
  });
}

router.get("/", async (req, res) => {
  const userId = req.dbUser!.id;
  await seedIfEmpty(userId);
  const rows = await loadRows(userId);
  const byType = new Map(rows.map((r) => [r.consentType, r]));
  const blocks = CONSENT_CATALOG.map((entry) =>
    toBlock(entry, byType.get(entry.consentType)),
  );
  res.json(ListConsentsResponse.parse(blocks));
});

router.post("/grant", async (req, res) => {
  const parsed = GrantConsentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body", message: parsed.error.message });
    return;
  }
  const entry = consentEntry(parsed.data.consentType);
  if (!entry) {
    res.status(400).json({ error: "unknown_consent_type" });
    return;
  }

  const userId = req.dbUser!.id;
  const now = new Date();
  await db
    .insert(consentsTable)
    .values({
      userId,
      consentType: entry.consentType,
      status: "granted",
      legalTextVersion: LEGAL_TEXT_VERSION,
      grantedAt: now,
      revokedAt: null,
    })
    .onConflictDoUpdate({
      target: [consentsTable.userId, consentsTable.consentType],
      set: {
        status: "granted",
        legalTextVersion: LEGAL_TEXT_VERSION,
        grantedAt: now,
        revokedAt: null,
      },
    });

  await writeAudit(userId, "consent_granted", `Consent „${entry.title}" erteilt`, {
    consentType: entry.consentType,
    legalTextVersion: LEGAL_TEXT_VERSION,
  });

  const rows = await loadRows(userId);
  const row = rows.find((r) => r.consentType === entry.consentType);
  res.json(GrantConsentResponse.parse(toBlock(entry, row)));
});

router.post("/revoke", async (req, res) => {
  const parsed = RevokeConsentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body", message: parsed.error.message });
    return;
  }
  const entry = consentEntry(parsed.data.consentType);
  if (!entry) {
    res.status(400).json({ error: "unknown_consent_type" });
    return;
  }
  if (entry.required) {
    res
      .status(400)
      .json({ error: "consent_required", message: "Diese Einwilligung ist erforderlich." });
    return;
  }

  const userId = req.dbUser!.id;
  const now = new Date();
  await db
    .insert(consentsTable)
    .values({
      userId,
      consentType: entry.consentType,
      status: "revoked",
      legalTextVersion: LEGAL_TEXT_VERSION,
      grantedAt: null,
      revokedAt: now,
    })
    .onConflictDoUpdate({
      target: [consentsTable.userId, consentsTable.consentType],
      set: { status: "revoked", revokedAt: now },
    });

  await writeAudit(userId, "consent_revoked", `Consent „${entry.title}" widerrufen`, {
    consentType: entry.consentType,
  });

  const rows = await loadRows(userId);
  const row = rows.find((r) => r.consentType === entry.consentType);
  res.json(RevokeConsentResponse.parse(toBlock(entry, row)));
});

export default router;
