import { Router, type IRouter } from "express";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import {
  db,
  partnerApplicationsTable,
  adminPartnerNotesTable,
  usersTable,
} from "@workspace/db";
import {
  SubmitPartnerApplicationBody,
  ListPartnerApplicationsQueryParams,
  ApprovePartnerApplicationBody,
  RejectPartnerApplicationBody,
  RequestPartnerApplicationInfoBody,
  AddPartnerApplicationNoteBody,
} from "@workspace/api-zod";
import { requireAuth, requireRole } from "../lib/auth";
import { writeAudit } from "../lib/audit";
import { sendEmail, sendPartnerApprovedEmail } from "../lib/mail/mailer";
import { logger } from "../lib/logger";
import {
  ObjectStorageService,
  UploadPolicyViolationError,
  extractObjectPathFromStorageUrl,
} from "../lib/objectStorage";

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();

/**
 * Verifies every FoodLoop-hosted storage URL referenced by a submission
 * (documents, photos, logo) against the actual uploaded object's real GCS
 * metadata — not just what the client declared when it requested the signed
 * upload URL. This is the finalize checkpoint: it runs at the moment an
 * upload is first attached to an app record, before it's ever persisted or
 * served. Violating objects are deleted; the whole submission is rejected so
 * a partial/malicious upload can never sneak into a record via one field.
 * Non-FoodLoop URLs (external images, legacy data) are left untouched.
 */
async function assertReferencedUploadsAreValid(urls: (string | null | undefined)[]): Promise<string | null> {
  for (const url of urls) {
    if (!url) continue;
    const objectPath = extractObjectPathFromStorageUrl(url);
    if (!objectPath) continue;
    try {
      await objectStorageService.assertUploadedObjectMeetsPolicy(objectPath);
    } catch (error) {
      if (error instanceof UploadPolicyViolationError) {
        return "One or more uploaded files are invalid or exceed the allowed size/type.";
      }
      return "One or more uploaded files could not be found.";
    }
  }
  return null;
}

// ─── Demo seed data ────────────────────────────────────────────────────────
// Shown in the admin panel when the DB has no real partner applications yet.
const DEMO_APPLICATIONS = [
  {
    id: "demo-001",
    partnerType: "gym",
    status: "pending_review",
    companyName: "Prime Fitness Munich",
    contactPerson: "Maximilian Berger",
    email: "m.berger@primefitness.de",
    city: "München",
    country: "Deutschland",
    submittedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    reviewedAt: null,
    createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "demo-002",
    partnerType: "run_club",
    status: "approved",
    companyName: "FoodLoop Run Club Berlin",
    contactPerson: "Laura Schneider",
    email: "laura@flrunclub.de",
    city: "Berlin",
    country: "Deutschland",
    submittedAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
    reviewedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "demo-003",
    partnerType: "supplement_brand",
    status: "needs_more_info",
    companyName: "More Nutrition GmbH",
    contactPerson: "Felix Wagner",
    email: "felix@morenutrition.de",
    city: "Hamburg",
    country: "Deutschland",
    submittedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    reviewedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "demo-004",
    partnerType: "lab",
    status: "pending_review",
    companyName: "Longevity Lab Hamburg",
    contactPerson: "Dr. Anna Kaufmann",
    email: "a.kaufmann@longevitylab.de",
    city: "Hamburg",
    country: "Deutschland",
    submittedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    reviewedAt: null,
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "demo-005",
    partnerType: "recovery_studio",
    status: "approved",
    companyName: "Recovery Studio Munich",
    contactPerson: "Nina Hoffmann",
    email: "nina@recoverymuc.de",
    city: "München",
    country: "Deutschland",
    submittedAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString(),
    reviewedAt: new Date(Date.now() - 18 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 21 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "demo-006",
    partnerType: "physiotherapist",
    status: "pending_review",
    companyName: "ACL Rehab Center Passau",
    contactPerson: "Thomas Müller",
    email: "t.mueller@aclrehab.de",
    city: "Passau",
    country: "Deutschland",
    submittedAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
    reviewedAt: null,
    createdAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "demo-007",
    partnerType: "coach",
    status: "rejected",
    companyName: "QuickFit Online Coaching",
    contactPerson: "Mike Braun",
    email: "mike@quickfit.de",
    city: "Frankfurt",
    country: "Deutschland",
    submittedAt: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString(),
    reviewedAt: new Date(Date.now() - 22 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 26 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

// ─── Email helpers ─────────────────────────────────────────────────────────

async function sendApplicationReceivedEmail(
  to: string,
  name: string,
): Promise<void> {
  void sendEmail({
    to,
    template: "partner_application_received",
    email: {
      subject: "Deine FoodLoop Partner-Bewerbung ist eingegangen",
      html: `<p>Hallo ${name},</p>
<p>Vielen Dank für deine Bewerbung als FoodLoop-Partner.</p>
<p>Unser Team prüft deine Unterlagen und meldet sich, falls noch etwas fehlt. Du wirst benachrichtigt, sobald deine Bewerbung freigegeben wurde.</p>
<p>Mit freundlichen Grüßen<br/>Das FoodLoop-Team</p>`,
      text: `Hallo ${name},\n\nVielen Dank für deine Bewerbung als FoodLoop-Partner.\n\nUnser Team prüft deine Unterlagen und meldet sich, falls noch etwas fehlt. Du wirst benachrichtigt, sobald deine Bewerbung freigegeben wurde.\n\nMit freundlichen Grüßen\nDas FoodLoop-Team`,
    },
  }).catch((err) =>
    logger.warn({ err }, "partner_application_received email failed"),
  );
}

function partnerDashboardBase(): string {
  if (process.env.PARTNER_DASHBOARD_URL) {
    return process.env.PARTNER_DASHBOARD_URL.replace(/\/$/, "");
  }
  const domain =
    (process.env.REPLIT_DOMAINS ?? "").split(",")[0]?.trim() || "foodloop.life";
  return `https://${domain}/partners`;
}

async function sendApplicationApprovedEmail(
  to: string,
  name: string,
): Promise<void> {
  const profileUrl = `${partnerDashboardBase()}/partner/profile`;
  void sendPartnerApprovedEmail(to, { name, profileUrl }).catch((err) =>
    logger.warn({ err }, "partner_application_approved email failed"),
  );
}

async function sendApplicationRejectedEmail(
  to: string,
  name: string,
  reason: string,
  externalMessage?: string | null,
): Promise<void> {
  const reasonLabels: Record<string, string> = {
    incomplete_information: "Unvollständige Angaben",
    documents_missing: "Fehlende Unterlagen",
    does_not_fit_positioning: "Passt nicht zur FoodLoop-Positionierung",
    compliance_risk: "Compliance-Risiko",
    misleading_claims: "Irreführende Aussagen",
    not_enough_verification: "Unzureichende Verifizierung",
    other: "Sonstiges",
  };
  const reasonLabel = reasonLabels[reason] ?? reason;

  void sendEmail({
    to,
    template: "partner_application_rejected",
    email: {
      subject: "Deine FoodLoop Partner-Bewerbung wurde abgelehnt",
      html: `<p>Hallo ${name},</p>
<p>Wir haben deine FoodLoop Partner-Bewerbung geprüft und können diese zum aktuellen Zeitpunkt leider nicht freigeben.</p>
<p><strong>Ablehnungsgrund:</strong> ${reasonLabel}</p>
${externalMessage ? `<p>${externalMessage}</p>` : ""}
<p>Du kannst deine Unterlagen überarbeiten und dich erneut bewerben.</p>
<p>Bei Fragen erreichst du uns unter partner@foodloop.life.</p>
<p>Mit freundlichen Grüßen<br/>Das FoodLoop-Team</p>`,
      text: `Hallo ${name},\n\nWir haben deine FoodLoop Partner-Bewerbung geprüft und können diese zum aktuellen Zeitpunkt leider nicht freigeben.\n\nAblehnungsgrund: ${reasonLabel}\n\nDu kannst deine Unterlagen überarbeiten und dich erneut bewerben.\n\nMit freundlichen Grüßen\nDas FoodLoop-Team`,
    },
  }).catch((err) =>
    logger.warn({ err }, "partner_application_rejected email failed"),
  );
}

async function sendNeedsMoreInfoEmail(
  to: string,
  name: string,
  reasons: string[],
  externalMessage?: string | null,
): Promise<void> {
  const reasonLabels: Record<string, string> = {
    missing_business_registration: "Gewerbeanmeldung fehlt",
    missing_certification: "Zertifizierung fehlt",
    missing_product_documents: "Produktdokumente fehlen",
    missing_profile_information: "Profilangaben unvollständig",
    unclear_offer_description: "Angebotsbeschreibung unklar",
    compliance_confirmation_missing: "Compliance-Bestätigung fehlt",
    other: "Sonstiges",
  };
  const reasonList = reasons
    .map((r) => `<li>${reasonLabels[r] ?? r}</li>`)
    .join("");

  void sendEmail({
    to,
    template: "partner_needs_more_info",
    email: {
      subject: "Ergänzungen zu deiner FoodLoop Partner-Bewerbung erforderlich",
      html: `<p>Hallo ${name},</p>
<p>Wir haben deine Bewerbung geprüft und benötigen noch folgende Unterlagen oder Informationen:</p>
<ul>${reasonList}</ul>
${externalMessage ? `<p>${externalMessage}</p>` : ""}
<p>Bitte ergänze die fehlenden Informationen und reiche deine Bewerbung erneut ein.</p>
<p>Mit freundlichen Grüßen<br/>Das FoodLoop-Team</p>`,
      text: `Hallo ${name},\n\nWir benötigen noch folgende Unterlagen:\n${reasons.map((r) => `- ${reasonLabels[r] ?? r}`).join("\n")}\n\nMit freundlichen Grüßen\nDas FoodLoop-Team`,
    },
  }).catch((err) =>
    logger.warn({ err }, "partner_needs_more_info email failed"),
  );
}

// ─── Document requirements per partner type ────────────────────────────────

const REQUIRED_DOCS_BY_TYPE: Record<string, { key: string; label: string }[]> = {
  lab: [
    { key: "certification", label: "Laborzertifizierung oder Akkreditierungsnachweis" },
    { key: "business_registration", label: "Gewerbeanmeldung" },
  ],
  physiotherapist: [
    { key: "certification", label: "Berufserlaubnis / Approbationsurkunde" },
    { key: "business_registration", label: "Gewerbeanmeldung" },
  ],
  sports_medicine: [
    { key: "certification", label: "Arztlizenz / Facharzttitel" },
    { key: "business_registration", label: "Gewerbeanmeldung" },
  ],
  dietitian: [
    { key: "certification", label: "Berufsqualifikation (staatlich anerkannte Diätassistenz o. ä.)" },
    { key: "business_registration", label: "Gewerbeanmeldung" },
  ],
  supplement_brand: [
    { key: "product_document", label: "Produktdokument (Sicherheitsdatenblatt oder Analysezertifikat)" },
    { key: "business_registration", label: "Gewerbeanmeldung" },
  ],
  food_brand: [
    { key: "product_document", label: "Produktdokument (Lebensmittelkennzeichnung oder Nährwertdeklaration)" },
    { key: "business_registration", label: "Gewerbeanmeldung" },
  ],
  gym: [{ key: "business_registration", label: "Gewerbeanmeldung" }],
  run_club: [{ key: "business_registration", label: "Vereinsregisterauszug oder Gewerbeanmeldung" }],
  yoga_studio: [{ key: "business_registration", label: "Gewerbeanmeldung" }],
  recovery_studio: [{ key: "business_registration", label: "Gewerbeanmeldung" }],
  coach: [{ key: "certification", label: "Coachinglizenz oder Qualifikationsnachweis" }],
  meditation_app: [{ key: "business_registration", label: "Gewerbeanmeldung" }],
};

function checkRequiredDocuments(
  partnerType: string,
  documents: { name: string; url: string }[],
): string | null {
  const required = REQUIRED_DOCS_BY_TYPE[partnerType];
  if (!required || required.length === 0) return null;

  const hasAnyDoc = documents.length > 0 && documents.every((d) => d.url?.trim());
  if (!hasAnyDoc) {
    const labels = required.map((r) => r.label).join(", ");
    return `Für diesen Partnertyp ist mindestens ein Dokument erforderlich: ${labels}`;
  }

  return null;
}

// ─── Public: Submit partner application ───────────────────────────────────

router.post("/apply", async (req, res) => {
  const parsed = SubmitPartnerApplicationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const body = parsed.data;

  // Server-side document validation: enforce required docs per partner type
  const docError = checkRequiredDocuments(
    body.partnerType,
    (body.documents ?? []) as { name: string; url: string }[],
  );
  if (docError) {
    res.status(422).json({ error: docError });
    return;
  }

  // Finalize check: verify every referenced upload's actual GCS metadata
  // against the upload policy before this application is ever persisted.
  const uploadError = await assertReferencedUploadsAreValid([
    ...(body.documents ?? []).map((d) => d.url),
    ...(body.photoUrls ?? []),
    body.logoUrl,
  ]);
  if (uploadError) {
    res.status(422).json({ error: uploadError });
    return;
  }

  // Optional: associate with authenticated user
  let userId: string | undefined;
  try {
    const auth = (req as { auth?: { userId?: string } }).auth;
    if (auth?.userId) {
      const user = await db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.clerkUserId, auth.userId))
        .limit(1);
      userId = user[0]?.id;
    }
  } catch {
    // Optional — ignore
  }

  const [app] = await db
    .insert(partnerApplicationsTable)
    .values({
      userId: userId ?? null,
      partnerType: body.partnerType,
      status: "pending_review",
      companyName: body.companyName,
      legalEntityName: body.legalEntityName ?? null,
      contactPerson: body.contactPerson,
      email: body.email,
      phone: body.phone ?? null,
      website: body.website ?? null,
      instagram: body.instagram ?? null,
      country: body.country,
      city: body.city,
      address: body.address ?? null,
      offerDescription: body.offerDescription,
      targetAudience: body.targetAudience ?? null,
      supportedPillars: JSON.stringify(body.supportedPillars ?? []),
      documents: JSON.stringify(body.documents ?? []),
      complianceAccepted: body.complianceAccepted,
      termsAccepted: body.termsAccepted,
      submittedAt: new Date(),
      profilePublicBio: body.publicBio ?? null,
      profileLogoUrl: body.logoUrl ?? null,
      profilePhotoUrls: JSON.stringify(body.photoUrls ?? []),
      profileServices: JSON.stringify(body.services ?? []),
      profileAvailability: JSON.stringify(body.availability ?? []),
    })
    .returning();

  // Fire-and-forget confirmation email
  void sendApplicationReceivedEmail(body.email, body.contactPerson);

  res.status(201).json({
    id: app.id,
    partnerType: app.partnerType,
    status: app.status,
    companyName: app.companyName,
    contactPerson: app.contactPerson,
    email: app.email,
    city: app.city,
    country: app.country,
    submittedAt: app.submittedAt?.toISOString() ?? null,
    reviewedAt: null,
    createdAt: app.createdAt.toISOString(),
  });
});

// ─── Auth required: Get own application status ─────────────────────────────

router.get("/my-application", requireAuth, async (req, res) => {
  const user = req.dbUser!;

  const apps = await db
    .select()
    .from(partnerApplicationsTable)
    .where(eq(partnerApplicationsTable.userId, user.id))
    .orderBy(desc(partnerApplicationsTable.createdAt))
    .limit(1);

  if (!apps.length) {
    res.status(404).json({ error: "No application found" });
    return;
  }

  const app = apps[0];
  const notes = await db
    .select()
    .from(adminPartnerNotesTable)
    .where(eq(adminPartnerNotesTable.applicationId, app.id))
    .orderBy(desc(adminPartnerNotesTable.createdAt));

  res.json(mapToDetail(app, notes));
});

// ─── Admin routes ──────────────────────────────────────────────────────────

const adminRouter: IRouter = Router();
adminRouter.use(requireAuth, requireRole("admin"));

// GET /admin/partner-applications
adminRouter.get("/", async (req, res) => {
  const q = ListPartnerApplicationsQueryParams.safeParse(req.query);
  const params = q.success ? q.data : {};

  // Build demo fallback early if no real data
  let rows = await db
    .select()
    .from(partnerApplicationsTable)
    .orderBy(desc(partnerApplicationsTable.createdAt));

  const realCount = rows.length;

  // Merge demo data for investory demo mode
  if (realCount === 0) {
    let demo = [...DEMO_APPLICATIONS];
    if (params.status) {
      demo = demo.filter((d) => d.status === params.status);
    }
    if (params.q) {
      const q2 = params.q.toLowerCase();
      demo = demo.filter(
        (d) =>
          d.companyName.toLowerCase().includes(q2) ||
          d.contactPerson.toLowerCase().includes(q2) ||
          d.email.toLowerCase().includes(q2) ||
          d.city.toLowerCase().includes(q2),
      );
    }
    res.json(demo);
    return;
  }

  // Apply filters on real data
  if (params.status) {
    rows = rows.filter((r) => r.status === params.status);
  }
  if (params.q) {
    const ql = params.q.toLowerCase();
    rows = rows.filter(
      (r) =>
        r.companyName.toLowerCase().includes(ql) ||
        r.contactPerson.toLowerCase().includes(ql) ||
        r.email.toLowerCase().includes(ql) ||
        r.city.toLowerCase().includes(ql),
    );
  }

  res.json(
    rows.map((r) => ({
      id: r.id,
      partnerType: r.partnerType,
      status: r.status,
      companyName: r.companyName,
      contactPerson: r.contactPerson,
      email: r.email,
      city: r.city,
      country: r.country,
      submittedAt: r.submittedAt?.toISOString() ?? null,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
  );
});

// GET /admin/partner-applications/:id
adminRouter.get("/:id", async (req, res) => {
  const { id } = req.params;

  // Serve demo record for demo partner IDs
  if (id.startsWith("demo-")) {
    const demo = DEMO_APPLICATIONS.find((d) => d.id === id);
    if (!demo) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.json({
      ...demo,
      legalEntityName: null,
      phone: null,
      website: null,
      instagram: null,
      address: null,
      offerDescription: "Demo partner application — für Investor-Präsentation.",
      targetAudience: null,
      supportedPillars: ["move", "recover"],
      documents: [],
      complianceAccepted: true,
      termsAccepted: true,
      approvedAt: demo.status === "approved" ? demo.reviewedAt : null,
      rejectionReason: demo.status === "rejected" ? "does_not_fit_positioning" : null,
      rejectionNote: null,
      needsInfoReasons: demo.status === "needs_more_info" ? ["missing_certification"] : [],
      needsInfoNote: null,
      notes: [],
    });
    return;
  }

  const apps = await db
    .select()
    .from(partnerApplicationsTable)
    .where(eq(partnerApplicationsTable.id, id))
    .limit(1);

  if (!apps.length) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  const app = apps[0];
  const notes = await db
    .select()
    .from(adminPartnerNotesTable)
    .where(eq(adminPartnerNotesTable.applicationId, app.id))
    .orderBy(desc(adminPartnerNotesTable.createdAt));

  res.json(mapToDetail(app, notes));
});

// POST /admin/partner-applications/:id/approve
adminRouter.post("/:id/approve", async (req, res) => {
  const { id } = req.params;
  const admin = req.dbUser!;
  const body = ApprovePartnerApplicationBody.safeParse(req.body ?? {});

  if (id.startsWith("demo-")) {
    res.json({ id, status: "approved", updatedAt: new Date().toISOString() });
    return;
  }

  const apps = await db
    .select()
    .from(partnerApplicationsTable)
    .where(eq(partnerApplicationsTable.id, id))
    .limit(1);

  if (!apps.length) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  const app = apps[0];
  const now = new Date();

  await db
    .update(partnerApplicationsTable)
    .set({
      status: "approved",
      reviewedAt: now,
      reviewedBy: admin.id,
      approvedAt: now,
      updatedAt: now,
    })
    .where(eq(partnerApplicationsTable.id, id));

  if (body.success && body.data.note) {
    await db.insert(adminPartnerNotesTable).values({
      applicationId: id,
      authorId: admin.id,
      body: body.data.note,
    });
  }

  void writeAudit(admin.id, "partner_application_approved", id, {
    companyName: app.companyName,
  });
  void sendApplicationApprovedEmail(app.email, app.contactPerson);

  res.json({ id, status: "approved", updatedAt: now.toISOString() });
});

// POST /admin/partner-applications/:id/reject
adminRouter.post("/:id/reject", async (req, res) => {
  const { id } = req.params;
  const admin = req.dbUser!;
  const parsed = RejectPartnerApplicationBody.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Reason required" });
    return;
  }

  if (id.startsWith("demo-")) {
    res.json({ id, status: "rejected", updatedAt: new Date().toISOString() });
    return;
  }

  const apps = await db
    .select()
    .from(partnerApplicationsTable)
    .where(eq(partnerApplicationsTable.id, id))
    .limit(1);

  if (!apps.length) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  const app = apps[0];
  const { reason, note, externalMessage } = parsed.data;
  const now = new Date();

  await db
    .update(partnerApplicationsTable)
    .set({
      status: "rejected",
      reviewedAt: now,
      reviewedBy: admin.id,
      rejectionReason: reason,
      rejectionNote: note ?? null,
      updatedAt: now,
    })
    .where(eq(partnerApplicationsTable.id, id));

  if (note) {
    await db.insert(adminPartnerNotesTable).values({
      applicationId: id,
      authorId: admin.id,
      body: `[Interne Notiz] ${note}`,
    });
  }

  void writeAudit(admin.id, "partner_application_rejected", id, {
    reason,
    companyName: app.companyName,
  });
  void sendApplicationRejectedEmail(
    app.email,
    app.contactPerson,
    reason,
    externalMessage ?? null,
  );

  res.json({ id, status: "rejected", updatedAt: now.toISOString() });
});

// POST /admin/partner-applications/:id/request-info
adminRouter.post("/:id/request-info", async (req, res) => {
  const { id } = req.params;
  const admin = req.dbUser!;
  const parsed = RequestPartnerApplicationInfoBody.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  if (id.startsWith("demo-")) {
    res.json({
      id,
      status: "needs_more_info",
      updatedAt: new Date().toISOString(),
    });
    return;
  }

  const apps = await db
    .select()
    .from(partnerApplicationsTable)
    .where(eq(partnerApplicationsTable.id, id))
    .limit(1);

  if (!apps.length) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  const app = apps[0];
  const { reasons, note, externalMessage } = parsed.data;
  const now = new Date();

  await db
    .update(partnerApplicationsTable)
    .set({
      status: "needs_more_info",
      reviewedAt: now,
      reviewedBy: admin.id,
      needsInfoReasons: JSON.stringify(reasons),
      needsInfoNote: note ?? null,
      updatedAt: now,
    })
    .where(eq(partnerApplicationsTable.id, id));

  if (note) {
    await db.insert(adminPartnerNotesTable).values({
      applicationId: id,
      authorId: admin.id,
      body: `[Fehlende Infos] ${note}`,
    });
  }

  void writeAudit(admin.id, "partner_application_needs_info", id, {
    reasons,
    companyName: app.companyName,
  });
  void sendNeedsMoreInfoEmail(
    app.email,
    app.contactPerson,
    reasons,
    externalMessage ?? null,
  );

  res.json({
    id,
    status: "needs_more_info",
    updatedAt: now.toISOString(),
  });
});

// POST /admin/partner-applications/:id/notes
adminRouter.post("/:id/notes", async (req, res) => {
  const { id } = req.params;
  const admin = req.dbUser!;
  const parsed = AddPartnerApplicationNoteBody.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  if (id.startsWith("demo-")) {
    res.status(201).json({
      id: crypto.randomUUID(),
      applicationId: id,
      authorId: admin.id,
      body: parsed.data.body,
      createdAt: new Date().toISOString(),
    });
    return;
  }

  // Verify application exists
  const apps = await db
    .select({ id: partnerApplicationsTable.id })
    .from(partnerApplicationsTable)
    .where(eq(partnerApplicationsTable.id, id))
    .limit(1);

  if (!apps.length) {
    res.status(404).json({ error: "Application not found" });
    return;
  }

  const [note] = await db
    .insert(adminPartnerNotesTable)
    .values({
      applicationId: id,
      authorId: admin.id,
      body: parsed.data.body,
    })
    .returning();

  res.status(201).json({
    id: note.id,
    applicationId: note.applicationId,
    authorId: note.authorId ?? null,
    body: note.body,
    createdAt: note.createdAt.toISOString(),
  });
});

// ─── Helpers ───────────────────────────────────────────────────────────────

function mapToDetail(
  app: typeof partnerApplicationsTable.$inferSelect,
  notes: (typeof adminPartnerNotesTable.$inferSelect)[],
) {
  let pillars: string[] = [];
  let documents: { name: string; url: string }[] = [];
  let needsInfoReasons: string[] = [];
  try {
    pillars = JSON.parse(app.supportedPillars) as string[];
  } catch {}
  try {
    documents = JSON.parse(app.documents) as { name: string; url: string }[];
  } catch {}
  try {
    needsInfoReasons = JSON.parse(app.needsInfoReasons) as string[];
  } catch {}

  return {
    id: app.id,
    partnerType: app.partnerType,
    status: app.status,
    companyName: app.companyName,
    legalEntityName: app.legalEntityName ?? null,
    contactPerson: app.contactPerson,
    email: app.email,
    phone: app.phone ?? null,
    website: app.website ?? null,
    instagram: app.instagram ?? null,
    country: app.country,
    city: app.city,
    address: app.address ?? null,
    offerDescription: app.offerDescription,
    targetAudience: app.targetAudience ?? null,
    supportedPillars: pillars,
    documents,
    complianceAccepted: app.complianceAccepted,
    termsAccepted: app.termsAccepted,
    submittedAt: app.submittedAt?.toISOString() ?? null,
    reviewedAt: app.reviewedAt?.toISOString() ?? null,
    approvedAt: app.approvedAt?.toISOString() ?? null,
    rejectionReason: app.rejectionReason ?? null,
    rejectionNote: app.rejectionNote ?? null,
    needsInfoReasons,
    needsInfoNote: app.needsInfoNote ?? null,
    notes: notes.map((n) => ({
      id: n.id,
      applicationId: n.applicationId,
      authorId: n.authorId ?? null,
      body: n.body,
      createdAt: n.createdAt.toISOString(),
    })),
    createdAt: app.createdAt.toISOString(),
  };
}

export { adminRouter as partnerApplicationsAdminRouter };
export default router;
