import { Router, type IRouter } from "express";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { generateArticle, type ArticleScoreContext } from "../lib/article/generator";
import { SEED_ARTICLES_JSON } from "../lib/article/seedArticles";
import {
  db,
  usersTable,
  partnerEventsTable,
  purchasesTable,
  featureFlagsTable,
  contentReportsTable,
  privacyRequestsTable,
  partnerApplicationsTable,
  partnerRecommendationsTable,
  rewardTriggersTable,
  coachConfigTable,
  articlesTable,
  articleReadsTable,
  articleSavesTable,
  articleSettingsTable,
  articleProductLinksTable,
  shopProductsTable,
  llmUsageLogTable,
  dailyHealthSummaryTable,
  type UserRole,
} from "@workspace/db";
import {
  ListUsersResponse,
  GetAdminOverviewResponse,
  GetAdminCostsResponse,
  GetAdminRunningAnalyticsResponse,
  GetAdminKpisResponse,
  ListFeatureFlagsResponse,
  SetFeatureFlagBody,
  SetFeatureFlagResponse,
  ListContentReportsResponse,
  ResolveContentReportBody,
  ResolveContentReportResponse,
  ListPrivacyRequestsResponse,
  UpdatePrivacyRequestBody,
  UpdatePrivacyRequestResponse,
  ListPartnerRecommendationsResponse,
  UpsertPartnerRecommendationBody,
  UpsertPartnerRecommendationResponse,
  TriggerRewardBody,
  TriggerRewardResponse,
  ListRewardTriggersResponse,
} from "@workspace/api-zod";
import { requireAuth, requireRole } from "../lib/auth";
import { writeAudit } from "../lib/audit";
import { computeAdminKpis, KPI_WINDOW_DAYS, type KpiCohort, type KpiWindowDays } from "../lib/health/kpis";

const router: IRouter = Router();

// Admin-only surface. Role enforcement is server-side and cannot be bypassed
// by the client.
router.use(requireAuth, requireRole("admin"));

// k-anonymity minimum: personal cohort rows below this size are suppressed so an
// individual can never be re-identified from an aggregate. Mirrors the web
// privacy helper (MIN_COHORT_N) but enforced server-side too.
const MIN_COHORT_N = 10;

// Reward rules mirror the app's deterministic rewards engine (lib/rewardsEngine
// EARN_POINTS + labels). Artifacts can't import each other, so the catalog is
// duplicated here as the server-side source of truth for what an admin may fire.
const REWARD_RULES: Record<string, { label: string; points: number }> = {
  checkin: { label: "Check-in gemacht", points: 10 },
  meal: { label: "Gesunde Mahlzeit geloggt", points: 15 },
  breathwork: { label: "Atemübung abgeschlossen", points: 15 },
  workout: { label: "Training abgeschlossen", points: 25 },
  sleep: { label: "Schlafziel erreicht", points: 20 },
  recovery: { label: "Recovery-Window eingehalten", points: 15 },
  booking: { label: "Connect-Session abgeschlossen", points: 40 },
  challenge: { label: "Challenge beendet", points: 100 },
  consistency: { label: "Konstante Woche", points: 50 },
  improvement: { label: "Score verbessert", points: 10 },
};

// ---------------------------------------------------------------------------
// Deterministic demo seeds. Each table is seeded once (only when empty), the
// same way the privacy routes seed consents on first read, so the operating
// dashboard always has meaningful content without any random/non-deterministic
// values. Admin mutations then act on these real rows.
// ---------------------------------------------------------------------------

async function seedFeatureFlags(): Promise<void> {
  const existing = await db.select().from(featureFlagsTable).limit(1);
  if (existing.length > 0) return;
  await db.insert(featureFlagsTable).values([
    {
      key: "connect_loop_match",
      label: "Connect Loop-Match",
      description: "Deterministisches Partner-Matching nach schwächster Säule.",
      enabled: true,
    },
    {
      key: "ai_coach_streaming",
      label: "AI-Coach Streaming",
      description: "Antworten des AI-Coachs progressiv streamen.",
      enabled: true,
    },
    {
      key: "rewards_program",
      label: "Rewards-Programm",
      description: "Punkte sammeln & einlösen.",
      enabled: true,
    },
    {
      key: "shop_checkout",
      label: "Shop-Checkout",
      description: "Bezahlvorgang im FoodLoop-Shop (Demo).",
      enabled: false,
    },
    {
      key: "photo_food_logging",
      label: "Foto-Ernährungsanalyse",
      description: "Mahlzeiten per Kamera erfassen (GPT-4o Vision).",
      enabled: true,
    },
    {
      key: "cost_spike_threshold",
      label: "Kosten-Spike-Schwelle",
      description: "Wochenkosten-Multiplikator für den Spike-Alert auf der Betriebskosten-Seite (z. B. 2 = Alarm wenn aktuelle Woche ≥ 2× Vorwoche).",
      enabled: true,
      value: "2",
    },
  ]);
}

async function seedContentReports(): Promise<void> {
  const existing = await db.select().from(contentReportsTable).limit(1);
  if (existing.length > 0) return;
  await db.insert(contentReportsTable).values([
    {
      targetType: "community_post",
      targetId: "post_8841",
      excerpt: "Kauf jetzt mein Supplement mit Code …",
      reason: "Spam / Werbung",
      status: "open",
    },
    {
      targetType: "community_comment",
      targetId: "cmt_5521",
      excerpt: "Beleidigende Antwort auf einen Challenge-Beitrag.",
      reason: "Belästigung",
      status: "open",
    },
    {
      targetType: "partner_review",
      targetId: "rev_113",
      excerpt: "Bewertung mit nachweislich falschen Angaben.",
      reason: "Falschangabe",
      status: "open",
    },
    {
      targetType: "community_post",
      targetId: "post_8702",
      excerpt: "Heile Krankheit X mit dieser Methode …",
      reason: "Medizinische Fehlinformation",
      status: "resolved",
      resolutionNote: "Beitrag entfernt, Nutzer verwarnt.",
      resolvedAt: new Date(),
    },
  ]);
}

async function seedPrivacyRequests(): Promise<void> {
  const existing = await db.select().from(privacyRequestsTable).limit(1);
  if (existing.length > 0) return;
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  await db.insert(privacyRequestsTable).values([
    {
      subjectEmail: "anna.demo@foodloop.life",
      type: "export",
      status: "open",
      note: "Vollständiger Datenexport angefragt.",
      dueAt: new Date(now + 30 * day),
    },
    {
      subjectEmail: "max.muster@example.com",
      type: "deletion",
      status: "open",
      note: "Löschung des Kontos angefragt (Art. 17 DSGVO).",
      dueAt: new Date(now + 30 * day),
    },
    {
      subjectEmail: "lena.berg@example.com",
      type: "correction",
      status: "in_progress",
      note: "Korrektur des Geburtsdatums.",
      dueAt: new Date(now + 14 * day),
    },
    {
      subjectEmail: "tom.fischer@example.com",
      type: "export",
      status: "completed",
      note: "Export bereitgestellt.",
      resolvedAt: new Date(now - 2 * day),
    },
  ]);
}

async function seedPartnerRecommendations(adminId: string): Promise<void> {
  const existing = await db.select().from(partnerRecommendationsTable).limit(1);
  if (existing.length > 0) return;
  await db.insert(partnerRecommendationsTable).values([
    {
      partnerId: "p_recover_sleeplab",
      partnerName: "SchlafLab München",
      pillar: "recover",
      headline: "Schlafanalyse & Erholungs-Coaching",
      blurb: "Für Nutzer mit schwacher Recover-Säule.",
      rank: 1,
      active: true,
      curatedBy: adminId,
    },
    {
      partnerId: "p_move_athletica",
      partnerName: "Athletica Performance",
      pillar: "move",
      headline: "Krafttraining & Belastungssteuerung",
      blurb: "ACWR-bewusste Trainingspläne.",
      rank: 1,
      active: true,
      curatedBy: adminId,
    },
    {
      partnerId: "p_fuel_nutricoach",
      partnerName: "NutriCoach Berlin",
      pillar: "fuel",
      headline: "Ernährungsberatung & Makro-Coaching",
      blurb: "Proteindichte Pläne für die Fuel-Säule.",
      rank: 1,
      active: true,
      curatedBy: adminId,
    },
    {
      partnerId: "p_mind_calmspace",
      partnerName: "CalmSpace Studio",
      pillar: "mind",
      headline: "Meditation & Stressregulation",
      blurb: "Burnout-Prävention & Fokus.",
      rank: 1,
      active: false,
      curatedBy: adminId,
    },
  ]);
}

// ---------------------------------------------------------------------------
// Deterministic demo baseline for KPIs. Real DB rows are folded on top so the
// numbers move with actual activity while always reading as a populated demo.
// ---------------------------------------------------------------------------
const DEMO_BASELINE = {
  users: 1284,
  usersActive30d: 912,
  usersNewThisWeek: 47,
  usersByRole: {
    user: 1180,
    coach: 32,
    partner: 48,
    admin: 3,
    physio: 3,
    lab_partner: 2,
  } as Record<UserRole, number>,
  partners: 64,
  sessions: 3120,
  sessionsLast30d: 412,
  sessionsCompleted: 2740,
  revenueTotalCents: 4_215_000,
  revenueLast30dCents: 286_500,
};

router.get("/users", async (_req, res) => {
  const rows = await db.select().from(usersTable);
  res.json(ListUsersResponse.parse(rows));
});

router.get("/overview", async (_req, res) => {
  const now = Date.now();
  const since30 = new Date(now - 30 * 24 * 60 * 60 * 1000);
  const since7 = new Date(now - 7 * 24 * 60 * 60 * 1000);

  const [users, partnerEvents, purchases, activeRecos] = await Promise.all([
    db.select().from(usersTable),
    db.select().from(partnerEventsTable),
    db.select().from(purchasesTable),
    db
      .select()
      .from(partnerRecommendationsTable)
      .where(eq(partnerRecommendationsTable.active, true)),
  ]);

  // Users
  const realByRole = new Map<UserRole, number>();
  for (const u of users) {
    realByRole.set(u.role, (realByRole.get(u.role) ?? 0) + 1);
  }
  const roles = Object.keys(DEMO_BASELINE.usersByRole) as UserRole[];
  const usersByRole = roles.map((role) => ({
    role,
    count: DEMO_BASELINE.usersByRole[role] + (realByRole.get(role) ?? 0),
  }));
  const usersNewThisWeek =
    DEMO_BASELINE.usersNewThisWeek +
    users.filter((u) => u.createdAt && u.createdAt >= since7).length;

  // Partners — demo baseline + distinct real partner ids across events + recos.
  const partnerIds = new Set<string>();
  for (const e of partnerEvents) partnerIds.add(e.partnerId);
  const partnersTotal = DEMO_BASELINE.partners + partnerIds.size;

  // Sessions
  const completedReal = partnerEvents.filter(
    (e) => e.status === "completed" || e.eventType === "session_completed",
  ).length;
  const sessionsLast30d =
    DEMO_BASELINE.sessionsLast30d +
    partnerEvents.filter((e) => e.createdAt && e.createdAt >= since30).length;

  // Revenue — purchases.amount is numeric (string). Only count settled rows.
  const settled = new Set(["paid", "completed", "succeeded"]);
  const sumCents = (rows: typeof purchases) =>
    rows.reduce((acc, p) => {
      if (!p.amount || (p.status && !settled.has(p.status))) return acc;
      return acc + Math.round(Number(p.amount) * 100);
    }, 0);
  const realRevenueCents = sumCents(purchases);
  const realRevenue30Cents = sumCents(
    purchases.filter((p) => p.createdAt && p.createdAt >= since30),
  );
  const currency =
    purchases.find((p) => p.currency)?.currency?.toUpperCase() ?? "EUR";
  const revenueTotalCents = DEMO_BASELINE.revenueTotalCents + realRevenueCents;
  const revenueByTier = [
    { tier: "athlete", amountCents: 1_980_000 },
    { tier: "longevity", amountCents: 1_740_000 },
    { tier: "partner", amountCents: 495_000 + realRevenueCents },
  ];

  // Open queues (real)
  const [openReports, openPrivacy, pendingApplications] = await Promise.all([
    db
      .select()
      .from(contentReportsTable)
      .where(eq(contentReportsTable.status, "open")),
    db
      .select()
      .from(privacyRequestsTable)
      .where(eq(privacyRequestsTable.status, "open")),
    db
      .select()
      .from(partnerApplicationsTable)
      .where(
        inArray(partnerApplicationsTable.status, [
          "pending_review",
          "needs_more_info",
        ]),
      ),
  ]);

  // Personal cohorts — deterministic, demonstrating the n≥10 suppression rule.
  const rawCohorts: { label: string; members: number; avgScore: number }[] = [
    { label: "Recover-Fokus", members: 142, avgScore: 64 },
    { label: "Move-Fokus", members: 98, avgScore: 71 },
    { label: "Fuel-Fokus", members: 60, avgScore: 58 },
    { label: "Mind-Fokus", members: 8, avgScore: 55 },
  ];
  const cohorts = rawCohorts.map((c) => {
    const suppressed = c.members < MIN_COHORT_N;
    return {
      label: c.label,
      members: c.members,
      avgScore: suppressed ? null : c.avgScore,
      suppressed,
    };
  });

  const overview = {
    generatedAt: new Date(),
    usersTotal: DEMO_BASELINE.users + users.length,
    usersActive30d: DEMO_BASELINE.usersActive30d,
    usersNewThisWeek,
    usersByRole,
    partnersTotal,
    partnerActiveRecommendations: activeRecos.length,
    sessionsTotal: DEMO_BASELINE.sessions + partnerEvents.length,
    sessionsLast30d,
    sessionsCompleted: DEMO_BASELINE.sessionsCompleted + completedReal,
    revenueTotalCents,
    revenueLast30dCents: DEMO_BASELINE.revenueLast30dCents + realRevenue30Cents,
    currency,
    revenueByTier,
    moderationOpen: openReports.length,
    privacyOpen: openPrivacy.length,
    partnerApplicationsPending: pendingApplications.length,
    cohorts,
  };

  res.json(GetAdminOverviewResponse.parse(overview));
});

// ----- Feature flags -----

router.get("/feature-flags", async (_req, res) => {
  await seedFeatureFlags();
  const rows = await db
    .select()
    .from(featureFlagsTable)
    .orderBy(featureFlagsTable.label);
  res.json(ListFeatureFlagsResponse.parse(rows));
});

router.put("/feature-flags/:key", async (req, res) => {
  const parsed = SetFeatureFlagBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body" });
    return;
  }
  await seedFeatureFlags();
  const updated = await db
    .update(featureFlagsTable)
    .set({
      enabled: parsed.data.enabled,
      ...(parsed.data.value !== undefined ? { value: parsed.data.value } : {}),
      updatedBy: req.dbUser!.id,
      updatedAt: new Date(),
    })
    .where(eq(featureFlagsTable.key, req.params.key))
    .returning();
  if (!updated[0]) {
    res.status(404).json({ error: "unknown_flag" });
    return;
  }
  await writeAudit(
    req.dbUser!.id,
    "admin_feature_flag_set",
    `${req.params.key} → ${parsed.data.enabled ? "an" : "aus"}`,
    { key: req.params.key, enabled: parsed.data.enabled },
  );
  res.json(SetFeatureFlagResponse.parse(updated[0]));
});

// ----- Moderation -----

router.get("/content-reports", async (req, res) => {
  await seedContentReports();
  const status =
    typeof req.query.status === "string" ? req.query.status : undefined;
  const rows = await db
    .select()
    .from(contentReportsTable)
    .where(status ? eq(contentReportsTable.status, status) : undefined)
    .orderBy(desc(contentReportsTable.createdAt));
  res.json(ListContentReportsResponse.parse(rows));
});

router.post("/content-reports/:id/resolve", async (req, res) => {
  const parsed = ResolveContentReportBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body" });
    return;
  }
  const updated = await db
    .update(contentReportsTable)
    .set({
      status: parsed.data.action,
      resolutionNote: parsed.data.note ?? null,
      resolvedByUserId: req.dbUser!.id,
      resolvedAt: new Date(),
    })
    .where(eq(contentReportsTable.id, req.params.id))
    .returning();
  if (!updated[0]) {
    res.status(404).json({ error: "unknown_report" });
    return;
  }
  await writeAudit(
    req.dbUser!.id,
    "admin_content_report_resolved",
    `${req.params.id} → ${parsed.data.action}`,
    { id: req.params.id, action: parsed.data.action },
  );
  res.json(ResolveContentReportResponse.parse(updated[0]));
});

// ----- Privacy requests -----

router.get("/privacy-requests", async (req, res) => {
  await seedPrivacyRequests();
  const status =
    typeof req.query.status === "string" ? req.query.status : undefined;
  const rows = await db
    .select()
    .from(privacyRequestsTable)
    .where(status ? eq(privacyRequestsTable.status, status) : undefined)
    .orderBy(desc(privacyRequestsTable.createdAt));
  res.json(ListPrivacyRequestsResponse.parse(rows));
});

router.post("/privacy-requests/:id", async (req, res) => {
  const parsed = UpdatePrivacyRequestBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body" });
    return;
  }
  const resolved = parsed.data.status === "completed";
  const updated = await db
    .update(privacyRequestsTable)
    .set({
      status: parsed.data.status,
      note: parsed.data.note ?? null,
      resolvedAt: resolved ? new Date() : null,
    })
    .where(eq(privacyRequestsTable.id, req.params.id))
    .returning();
  if (!updated[0]) {
    res.status(404).json({ error: "unknown_request" });
    return;
  }
  await writeAudit(
    req.dbUser!.id,
    "admin_privacy_request_updated",
    `${req.params.id} → ${parsed.data.status}`,
    { id: req.params.id, status: parsed.data.status },
  );
  res.json(UpdatePrivacyRequestResponse.parse(updated[0]));
});

// ----- Partner recommendations -----

router.get("/partner-recommendations", async (req, res) => {
  await seedPartnerRecommendations(req.dbUser!.id);
  const rows = await db
    .select()
    .from(partnerRecommendationsTable)
    .orderBy(partnerRecommendationsTable.pillar, partnerRecommendationsTable.rank);
  res.json(ListPartnerRecommendationsResponse.parse(rows));
});

router.post("/partner-recommendations", async (req, res) => {
  const parsed = UpsertPartnerRecommendationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body" });
    return;
  }
  const { id, ...data } = parsed.data;
  const values = {
    partnerId: data.partnerId,
    partnerName: data.partnerName,
    pillar: data.pillar,
    headline: data.headline,
    blurb: data.blurb ?? null,
    rank: data.rank ?? 0,
    active: data.active ?? true,
    curatedBy: req.dbUser!.id,
    updatedAt: new Date(),
  };

  let row;
  if (id) {
    const updated = await db
      .update(partnerRecommendationsTable)
      .set(values)
      .where(eq(partnerRecommendationsTable.id, id))
      .returning();
    if (!updated[0]) {
      res.status(404).json({ error: "unknown_recommendation" });
      return;
    }
    row = updated[0];
  } else {
    const inserted = await db
      .insert(partnerRecommendationsTable)
      .values(values)
      .returning();
    row = inserted[0];
  }

  await writeAudit(
    req.dbUser!.id,
    "admin_partner_recommendation_upsert",
    `${row.partnerName} (${row.pillar})`,
    { id: row.id, active: row.active },
  );
  res.json(UpsertPartnerRecommendationResponse.parse(row));
});

// ----- Reward triggers -----

router.get("/reward-triggers", async (_req, res) => {
  const rows = await db
    .select()
    .from(rewardTriggersTable)
    .orderBy(desc(rewardTriggersTable.createdAt));
  res.json(ListRewardTriggersResponse.parse(rows));
});

router.post("/reward-triggers", async (req, res) => {
  const parsed = TriggerRewardBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body" });
    return;
  }
  const rule = REWARD_RULES[parsed.data.ruleId];
  if (!rule) {
    res.status(400).json({ error: "unknown_rule" });
    return;
  }
  const inserted = await db
    .insert(rewardTriggersTable)
    .values({
      ruleId: parsed.data.ruleId,
      label: rule.label,
      points: rule.points,
      audience: parsed.data.audience,
      note: parsed.data.note ?? null,
      triggeredBy: req.dbUser!.id,
    })
    .returning();
  await writeAudit(
    req.dbUser!.id,
    "admin_reward_triggered",
    `${rule.label} (+${rule.points}) → ${parsed.data.audience}`,
    { ruleId: parsed.data.ruleId, audience: parsed.data.audience },
  );
  res.json(TriggerRewardResponse.parse(inserted[0]));
});

// ----- Dev-only: set user tier -----

/**
 * POST /api/admin/set-tier
 *
 * Dev/testing endpoint to manually override a user's entitlement tier and
 * demo-account flag. Only accessible to admin-role users.
 * Body: { email: string, tier: EntitlementTier, isDemoAccount?: boolean }
 */
router.post("/set-tier", async (req, res) => {
  if (process.env.NODE_ENV === "production") {
    res.status(403).json({ error: "not_available", message: "Nur in Entwicklungsumgebungen verfügbar." });
    return;
  }

  const { email, tier, isDemoAccount } = req.body as {
    email?: string;
    tier?: string;
    isDemoAccount?: boolean;
  };

  if (!email || typeof email !== "string") {
    res.status(400).json({ error: "missing_email" });
    return;
  }

  const VALID_TIERS = ["free", "athlete", "longevity", "demo"];
  if (!tier || !VALID_TIERS.includes(tier)) {
    res.status(400).json({
      error: "invalid_tier",
      message: `tier must be one of: ${VALID_TIERS.join(", ")}`,
    });
    return;
  }

  const rows = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  if (!rows[0]) {
    res.status(404).json({ error: "user_not_found" });
    return;
  }

  const user = rows[0];
  const isDemo = typeof isDemoAccount === "boolean" ? isDemoAccount : tier === "demo";

  await db
    .update(usersTable)
    .set({
      entitlement: tier,
      isDemoAccount: isDemo,
    })
    .where(eq(usersTable.id, user.id));

  await writeAudit(
    req.dbUser!.id,
    "admin_set_tier",
    `${email} → ${tier}${isDemo ? " (demo)" : ""}`,
    { email, tier, isDemoAccount: isDemo },
  );

  res.json({
    ok: true,
    userId: user.id,
    email,
    tier,
    isDemoAccount: isDemo,
  });
});

// ---------------------------------------------------------------------------
// Coach configuration — system prompt + safety keyword override
// ---------------------------------------------------------------------------

const DEFAULT_SYSTEM_PROMPT = [
  "Du bist der FoodLoop AI Coach, ein ruhiger, kompetenter Gesundheits-Coach in einer Premium-App.",
  "Sprache: ausschließlich Deutsch. Ton: ruhig, klar, unterstützend, ohne Hype. Halte dich kurz (max. ~120 Wörter).",
  "",
  "STRIKTE REGELN:",
  "- Der Biological Score wird deterministisch aus den Rohdaten berechnet. Du ERKLÄRST den Score nur — du veränderst, berechnest oder schätzt ihn NIEMALS und erfindest keine Werte.",
  "- Stelle KEINE Diagnosen. Gib KEINE medizinischen Auskünfte, keine Medikamenten- oder Dosierungsempfehlungen.",
  "- Bei medizinischen, psychischen oder akuten Themen verweise freundlich an eine Fachperson bzw. den Notruf.",
  "- Empfehle nur Lifestyle-, Trainings-, Recovery-, Ernährungs- und Mindset-Maßnahmen.",
].join("\n");

const DEFAULT_SAFETY_KEYWORDS = [
  "suizid",
  "selbstverletzung",
  "umbringen",
  "brustschmerz",
  "atemnot",
  "ohnmacht",
  "diagnose",
  "medikament",
  "dosierung",
].join(", ");

/**
 * GET /api/admin/coach-config
 * Returns the current system prompt and safety keywords (falls back to defaults).
 */
router.get("/coach-config", async (req, res) => {
  try {
    const rows = await db.select().from(coachConfigTable).where(eq(coachConfigTable.key, "default")).limit(1);
    const row = rows[0];
    res.json({
      systemPrompt: row?.systemPrompt ?? DEFAULT_SYSTEM_PROMPT,
      safetyKeywords: row?.safetyKeywords ?? DEFAULT_SAFETY_KEYWORDS,
      updatedAt: row?.updatedAt ?? null,
      isDefault: !row || (!row.systemPrompt && !row.safetyKeywords),
    });
  } catch (err) {
    req.log?.error({ err }, "Failed to load coach config");
    res.status(500).json({ error: "db_error" });
  }
});

/**
 * PUT /api/admin/coach-config
 * Upserts the system prompt and/or safety keywords. Admin only.
 */
router.put("/coach-config", async (req, res) => {
  const body = req.body as { systemPrompt?: string; safetyKeywords?: string };
  if (typeof body !== "object" || (!body.systemPrompt && !body.safetyKeywords)) {
    res.status(400).json({ error: "missing_fields" });
    return;
  }
  try {
    const adminId = req.dbUser?.id ?? null;
    await db
      .insert(coachConfigTable)
      .values({
        key: "default",
        systemPrompt: body.systemPrompt ?? DEFAULT_SYSTEM_PROMPT,
        safetyKeywords: body.safetyKeywords ?? DEFAULT_SAFETY_KEYWORDS,
        updatedBy: adminId,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: coachConfigTable.key,
        set: {
          ...(body.systemPrompt !== undefined ? { systemPrompt: body.systemPrompt } : {}),
          ...(body.safetyKeywords !== undefined ? { safetyKeywords: body.safetyKeywords } : {}),
          updatedBy: adminId,
          updatedAt: new Date(),
        },
      });

    await writeAudit(req.dbUser!.id, "admin_coach_config_update", `fields: ${Object.keys(body).join(", ")}`);
    res.json({ ok: true });
  } catch (err) {
    req.log?.error({ err }, "Failed to save coach config");
    res.status(500).json({ error: "db_error" });
  }
});

/**
 * GET /api/admin/users (enhanced — includes entitlement tier listing)
 * Already defined above; the set-tier endpoint adds write capability.
 */

// ── Admin: Article management ─────────────────────────────────────────────────
// Mounted at /api/admin (router already has requireAuth + requireRole("admin"))

/**
 * POST /api/admin/generate-article — trigger daily AI article generation.
 * Admin-auth protected; also accepts optional x-api-key for cron fallback.
 */
router.post("/generate-article", async (req, res) => {
  const dateStr =
    (req.body as { date?: string }).date ?? new Date().toISOString().split("T")[0]!;
  const scoreCtx: ArticleScoreContext | null =
    (req.body as { scoreContext?: ArticleScoreContext }).scoreContext ?? null;

  // Already published today?
  const existing = await db
    .select({ id: articlesTable.id, status: articlesTable.status })
    .from(articlesTable)
    .where(eq(articlesTable.date, dateStr))
    .limit(1);
  if (existing.length > 0 && existing[0]!.status === "published") {
    res.json({ message: "already_exists", articleId: existing[0]!.id });
    return;
  }

  function getSeed(d: string) {
    const dayOfYear = Math.floor(
      (new Date(d).getTime() - new Date(new Date(d).getFullYear(), 0, 0).getTime()) / 86400000,
    );
    const seed = SEED_ARTICLES_JSON[dayOfYear % SEED_ARTICLES_JSON.length]!;
    return { ...seed, date: d, id: `seed-${dayOfYear}` };
  }

  // Load topic settings
  const settingsRows = await db.select().from(articleSettingsTable).limit(1);
  const excludedTopics = (settingsRows[0]?.excludedTopics as string[]) ?? [];
  const prioritizedTopics = (settingsRows[0]?.prioritizedTopics as string[]) ?? [];

  try {
    const result = await generateArticle(dateStr, scoreCtx, excludedTopics, prioritizedTopics);

    if (!result) {
      const seed = getSeed(dateStr);
      const seedData = {
        date: dateStr, title: seed.title, subtitle: seed.subtitle, category: seed.category,
        tags: [], readingTimeMin: seed.readingTimeMin, teaser: seed.teaser, intro: seed.intro,
        body: seed.body, foodloopRelevance: seed.foodloopRelevance, dailyAction: seed.dailyAction,
        summaryTakeaways: seed.summaryTakeaways, quizQuestion: seed.quizQuestion,
        quizAnswers: seed.quizAnswers, correctAnswerIndex: seed.correctAnswerIndex,
        personalizationReason: seed.personalizationReason, createdByAi: false,
        safetyPassed: true, status: "published" as const, publishedAt: new Date(),
      };
      const [inserted] = await db.insert(articlesTable).values(seedData)
        .onConflictDoUpdate({
          target: articlesTable.date,
          set: { ...seedData, updatedAt: new Date() },
        })
        .returning({ id: articlesTable.id });
      res.json({ message: "seed_used", articleId: inserted?.id });
      return;
    }

    const { data, topicCategory, safetyPassed, safetyViolations } = result;
    const articleData = {
      date: dateStr, title: data.title, subtitle: data.subtitle, category: topicCategory,
      tags: [], readingTimeMin: data.readingTimeMin, teaser: data.teaser, intro: data.intro,
      body: data.body, foodloopRelevance: data.foodloopRelevance, dailyAction: data.dailyAction,
      summaryTakeaways: data.summaryTakeaways, quizQuestion: data.quizQuestion,
      quizAnswers: data.quizAnswers, correctAnswerIndex: data.correctAnswerIndex,
      personalizationReason: data.personalizationReason, createdByAi: true,
      safetyPassed, safetyViolations,
      status: safetyPassed ? ("published" as const) : ("draft" as const),
      publishedAt: safetyPassed ? new Date() : undefined,
    };
    const [inserted] = await db.insert(articlesTable).values(articleData)
      .onConflictDoUpdate({
        target: articlesTable.date,
        set: { ...articleData, updatedAt: new Date() },
      })
      .returning({ id: articlesTable.id });
    res.json({ message: "generated", articleId: inserted?.id, safetyPassed });
  } catch (err) {
    req.log?.error({ err }, "Admin article generation failed");
    res.status(500).json({ error: "generation_failed" });
  }
});

/**
 * GET /api/admin/articles — paginated article list with read/save stats.
 */
router.get("/articles", async (req, res) => {
  const { page = "1", limit = "30" } = req.query as Record<string, string>;
  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));
  const offset = (pageNum - 1) * limitNum;

  const articles = await db
    .select()
    .from(articlesTable)
    .orderBy(desc(articlesTable.date))
    .limit(limitNum)
    .offset(offset);

  const stats = await db
    .select({
      articleId: articleReadsTable.articleId,
      readCount: sql<number>`count(*)`,
      completedCount: sql<number>`sum(case when ${articleReadsTable.completed} then 1 else 0 end)`,
      quizCount: sql<number>`sum(case when ${articleReadsTable.quizAnswered} then 1 else 0 end)`,
    })
    .from(articleReadsTable)
    .groupBy(articleReadsTable.articleId);

  const saveStats = await db
    .select({
      articleId: articleSavesTable.articleId,
      saveCount: sql<number>`count(*)`,
    })
    .from(articleSavesTable)
    .groupBy(articleSavesTable.articleId);

  const statsMap = new Map(stats.map((s) => [s.articleId, s]));
  const saveMap = new Map(saveStats.map((s) => [s.articleId, s.saveCount]));

  const enriched = articles.map((a) => {
    const s = statsMap.get(a.id);
    return {
      ...a,
      stats: {
        reads: Number(s?.readCount ?? 0),
        completed: Number(s?.completedCount ?? 0),
        quizAnswered: Number(s?.quizCount ?? 0),
        saved: Number(saveMap.get(a.id) ?? 0),
      },
    };
  });

  res.json({ articles: enriched, page: pageNum, limit: limitNum });
});

/**
 * PATCH /api/admin/articles/:id — update title/body/status.
 * When status is set to "rejected", asynchronously triggers re-generation
 * for the same date so a replacement article is available.
 */
router.patch("/articles/:id", async (req, res) => {
  const { id } = req.params as { id: string };
  const { title, body, status } = req.body as {
    title?: string;
    body?: string;
    status?: "published" | "rejected" | "draft";
  };

  const existing = await db
    .select()
    .from(articlesTable)
    .where(eq(articlesTable.id, id))
    .limit(1);

  if (existing.length === 0) {
    res.status(404).json({ error: "not_found" });
    return;
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (title !== undefined) updates.title = title;
  if (body !== undefined) updates.body = body;
  if (status !== undefined) {
    updates.status = status;
    if (status === "published" && !existing[0]!.publishedAt) {
      updates.publishedAt = new Date();
    }
  }

  const [updated] = await db
    .update(articlesTable)
    .set(updates)
    .where(eq(articlesTable.id, id))
    .returning();

  // When an article is set to rejected, trigger async regeneration.
  // The row is preserved (status='rejected') so article_reads/saves FKs are intact
  // and the admin audit trail is maintained. The regeneration upserts new content
  // onto the same date, effectively replacing the rejected article in-place.
  if (status === "rejected" && existing[0]!.date) {
    const rejectedDate = existing[0]!.date;

    // Fire-and-forget regeneration (don't block the HTTP response).
    setImmediate(() => {
      const { runDailyArticleGeneration } = require("../lib/articleGenerationScheduler") as {
        runDailyArticleGeneration: (date?: string) => Promise<void>;
      };
      runDailyArticleGeneration(rejectedDate).catch((err: unknown) =>
        req.log?.error({ err, rejectedDate }, "Re-generation after reject failed"),
      );
    });

    res.json({ ...updated, regenTriggered: true });
    return;
  }

  res.json(updated);
});

/**
 * GET /api/admin/article-settings — topic priority/exclusion config.
 */
router.get("/article-settings", async (_req, res) => {
  const rows = await db.select().from(articleSettingsTable).limit(1);
  if (rows.length > 0) {
    res.json({
      prioritizedTopics: (rows[0]!.prioritizedTopics as string[]) ?? [],
      excludedTopics: (rows[0]!.excludedTopics as string[]) ?? [],
    });
    return;
  }
  res.json({ prioritizedTopics: [], excludedTopics: [] });
});

/**
 * POST /api/admin/article-settings — update topic priority/exclusion config.
 */
router.post("/article-settings", async (req, res) => {
  const { prioritizedTopics = [], excludedTopics = [] } = req.body as {
    prioritizedTopics?: string[];
    excludedTopics?: string[];
  };
  const userId = req.dbUser!.id;

  const existing = await db.select().from(articleSettingsTable).limit(1);
  if (existing.length === 0) {
    await db.insert(articleSettingsTable).values({
      prioritizedTopics,
      excludedTopics,
      updatedBy: userId,
    });
  } else {
    await db
      .update(articleSettingsTable)
      .set({ prioritizedTopics, excludedTopics, updatedBy: userId, updatedAt: new Date() });
  }

  res.json({ ok: true, prioritizedTopics, excludedTopics });
});

// ---------------------------------------------------------------------------
// GET /api/admin/costs — Real operating cost data from llm_usage_log + Resend
// ---------------------------------------------------------------------------

/** ISO calendar week label, e.g. "KW 24 2025". Returned as "KW N". */
function isoWeekLabel(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `KW\u202f${weekNo}`;
}

/** Returns the ISO week's Monday for a given date (UTC). */
function weekMonday(date: Date): Date {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() - (day - 1));
  return d;
}

router.get("/costs", async (req, res) => {
  const now = new Date();
  const since12w = new Date(now.getTime() - 12 * 7 * 24 * 60 * 60 * 1000);
  const since30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  // --- LLM usage from DB ---
  let llmRows: { costEur: number; tokensIn: number; tokensOut: number; createdAt: Date }[] = [];
  try {
    llmRows = await db
      .select({
        costEur: llmUsageLogTable.costEur,
        tokensIn: llmUsageLogTable.tokensIn,
        tokensOut: llmUsageLogTable.tokensOut,
        createdAt: llmUsageLogTable.createdAt,
      })
      .from(llmUsageLogTable)
      .where(gte(llmUsageLogTable.createdAt, since12w));
  } catch (err) {
    req.log?.warn({ err }, "llm_usage_log query failed");
  }

  const hasData = llmRows.length > 0;

  // --- Email counts from Resend API (best-effort, paginated) ---
  // Resend /emails supports cursor-based pagination via ?from=<next_record>
  // (or simply ?limit=N&offset=M for the v1 REST API). We collect all rows
  // within the 12-week window, stopping early once the oldest page entry
  // predates since12w (Resend returns newest-first).
  let mailRows: { sentAt: string }[] = [];
  const resendKey = process.env["RESEND_API_KEY"];
  if (resendKey) {
    try {
      const PAGE_SIZE = 100;
      const MAX_PAGES = 20; // cap at 2 000 rows to avoid unbounded loops
      let page = 0;
      let done = false;

      while (!done && page < MAX_PAGES) {
        const offset = page * PAGE_SIZE;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        let r: Response;
        try {
          r = await fetch(
            `https://api.resend.com/emails?limit=${PAGE_SIZE}&offset=${offset}`,
            {
              headers: { Authorization: `Bearer ${resendKey}` },
              signal: controller.signal,
            },
          );
        } finally {
          clearTimeout(timer);
        }

        if (!r.ok) break;

        const body = (await r.json()) as {
          data?: { created_at?: string }[];
        };
        const rows = (body.data ?? []).filter((e) => e.created_at);

        if (rows.length === 0) {
          done = true;
          break;
        }

        for (const e of rows) {
          const t = new Date(e.created_at!).getTime();
          if (t < since12w.getTime()) {
            // Oldest row on this page is already before our window — stop.
            done = true;
            break;
          }
          mailRows.push({ sentAt: e.created_at! });
        }

        if (rows.length < PAGE_SIZE) done = true; // last page
        page++;
      }
    } catch {
      // Resend unreachable or key invalid — show 0 mail counts (non-fatal).
    }
  }

  // Build week buckets for the last 12 weeks
  const thisMonday = weekMonday(now);
  const weekBuckets: {
    label: string;
    start: Date;
    end: Date;
    llmCostEur: number;
    llmCalls: number;
    mailCostEur: number;
    mailsSent: number;
  }[] = [];

  for (let i = 11; i >= 0; i--) {
    const start = new Date(thisMonday.getTime() - i * 7 * 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
    weekBuckets.push({
      label: isoWeekLabel(start),
      start,
      end,
      llmCostEur: 0,
      llmCalls: 0,
      mailCostEur: 0,
      mailsSent: 0,
    });
  }

  // Fold LLM rows into week buckets
  for (const row of llmRows) {
    const t = new Date(row.createdAt).getTime();
    const bucket = weekBuckets.find((b) => t >= b.start.getTime() && t < b.end.getTime());
    if (bucket) {
      bucket.llmCostEur += row.costEur ?? 0;
      bucket.llmCalls += 1;
    }
  }

  // Fold mail rows into week buckets (cost: 0.001 EUR/mail per Resend pricing)
  const MAIL_COST_EUR = 0.001;
  for (const row of mailRows) {
    const t = new Date(row.sentAt).getTime();
    const bucket = weekBuckets.find((b) => t >= b.start.getTime() && t < b.end.getTime());
    if (bucket) {
      bucket.mailsSent += 1;
      bucket.mailCostEur += MAIL_COST_EUR;
    }
  }

  // 30-day KPIs
  const last30LlmRows = llmRows.filter((r) => new Date(r.createdAt).getTime() >= since30d.getTime());
  const llm30dEur = last30LlmRows.reduce((s, r) => s + (r.costEur ?? 0), 0);
  const last30MailRows = mailRows.filter((r) => new Date(r.sentAt).getTime() >= since30d.getTime());
  const mail30dEur = last30MailRows.length * MAIL_COST_EUR;
  const total30dEur = llm30dEur + mail30dEur;

  // MAU: count real users created in the last 30 days. This is the only signal
  // we have without a dedicated last_seen column; users created before the 30-day
  // window are not counted (conservative, avoids inflating the denominator with
  // demo-derived numbers). When the table is empty, costPerMau stays null.
  const mauRows = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(gte(usersTable.createdAt, since30d));
  const mau = mauRows.length;

  const costPerMau = mau > 0 ? total30dEur / mau : 0;

  // Month estimate: extrapolate 30-day total to 30-day average month
  const monthEstimateEur = total30dEur;

  // Trend: compare last 4 weeks vs prior 4 weeks
  const last4Start = weekBuckets[8]?.start.getTime() ?? 0;
  const mid4Start = weekBuckets[4]?.start.getTime() ?? 0;
  const last4Total = weekBuckets.slice(8).reduce((s, b) => s + b.llmCostEur + b.mailCostEur, 0);
  const prev4Total = weekBuckets.slice(4, 8).reduce((s, b) => s + b.llmCostEur + b.mailCostEur, 0);
  const trendUp = last4Total >= prev4Total;

  // Top category
  const topCategory = llm30dEur >= mail30dEur ? "KI/LLM" : "E-Mail";

  const payload = {
    hasData,
    resendKeyMissing: !resendKey,
    weeks: weekBuckets.map((b) => ({
      label: b.label,
      llmCostEur: parseFloat(b.llmCostEur.toFixed(4)),
      mailCostEur: parseFloat(b.mailCostEur.toFixed(4)),
      llmCalls: b.llmCalls,
      mailsSent: b.mailsSent,
    })),
    total30dEur: parseFloat(total30dEur.toFixed(4)),
    llm30dEur: parseFloat(llm30dEur.toFixed(4)),
    mail30dEur: parseFloat(mail30dEur.toFixed(4)),
    costPerMau: parseFloat(costPerMau.toFixed(6)),
    monthEstimateEur: parseFloat(monthEstimateEur.toFixed(4)),
    topCategory,
    trendUp,
    mau,
  };

  res.json(GetAdminCostsResponse.parse(payload));
});

// ---------------------------------------------------------------------------
// GET /api/admin/running-analytics
// Aggregated running/workout stats — real DB data when ≥10 active runners,
// deterministic demo seeds otherwise (DSGVO n≥10 rule).
// ---------------------------------------------------------------------------

/** Deterministic seeded RNG (mulberry32) — mirrors demoData.ts seed contract. */
function mulberry32(seed: number): () => number {
  let s = seed;
  return function () {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Build deterministic demo running week rows (12 weeks). */
function buildDemoRunWeeks(thisMonday: Date) {
  const rng = mulberry32(0xf00d1234);
  const BASE_RUNNERS = 214;
  const weeks = [];
  for (let i = 11; i >= 0; i--) {
    const start = new Date(thisMonday.getTime() - i * 7 * 24 * 60 * 60 * 1000);
    const d = new Date(start);
    const dayNum = d.getUTCDay() || 7;
    const tmp = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 4 - dayNum));
    const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);

    const growthFactor = 1 + (11 - i) * 0.01;
    const activeRunners = Math.round(BASE_RUNNERS * (0.55 + rng() * 0.2) * growthFactor);
    const runsPerRunner = 1.5 + rng() * 1.2;
    const totalRuns = Math.round(activeRunners * runsPerRunner);
    const avgKmPerRun = 6.8 + rng() * 4.2;
    const totalKm = parseFloat((totalRuns * avgKmPerRun).toFixed(1));
    const avgPaceSec = Math.round(330 + rng() * 75);
    const highFrac = 0.04 + rng() * 0.08;
    const medFrac = 0.12 + rng() * 0.12;
    const lowFrac = 1 - highFrac - medFrac;
    weeks.push({
      label: `KW\u202f${weekNo}`,
      isoWeekStart: start.toISOString().slice(0, 10),
      totalRuns,
      totalKm,
      avgPaceSec,
      injury: {
        low: parseFloat(lowFrac.toFixed(3)),
        medium: parseFloat(medFrac.toFixed(3)),
        high: parseFloat(highFrac.toFixed(3)),
      },
    });
  }
  return weeks;
}

/** Build deterministic demo goal distribution. */
function buildDemoGoals(): { label: string; count: number }[] {
  const goalRng = mulberry32(0x90a14200);
  const BASE_RUNNERS = 214;
  const goalDefs = [
    { label: "5 km", base: 0.18 },
    { label: "10 km", base: 0.28 },
    { label: "Halbmarathon", base: 0.22 },
    { label: "Marathon", base: 0.14 },
    { label: "Abnehmen/Fitness", base: 0.10 },
    { label: "Gesundheit allg.", base: 0.08 },
  ];
  return goalDefs.map((g) => ({
    label: g.label,
    count: Math.round(BASE_RUNNERS * (g.base + (goalRng() - 0.5) * 0.06)),
  }));
}

router.get("/running-analytics", async (req, res) => {
  const now = new Date();
  // Build 12 ISO week buckets (Mon-based)
  const thisMonday = weekMonday(now);
  const since12w = new Date(thisMonday.getTime() - 11 * 7 * 24 * 60 * 60 * 1000);

  // Query all daily_health_summary rows for the last 12 weeks
  let summaryRows: {
    userId: string;
    date: string;
    workoutsCount: number | null;
    exerciseMinutes: number | null;
    trainingLoad: number | null;
    recoveryIndex: number | null;
  }[] = [];
  try {
    const since12wDate = since12w.toISOString().slice(0, 10);
    summaryRows = await db
      .select({
        userId: dailyHealthSummaryTable.userId,
        date: dailyHealthSummaryTable.date,
        workoutsCount: dailyHealthSummaryTable.workoutsCount,
        exerciseMinutes: dailyHealthSummaryTable.exerciseMinutes,
        trainingLoad: dailyHealthSummaryTable.trainingLoad,
        recoveryIndex: dailyHealthSummaryTable.recoveryIndex,
      })
      .from(dailyHealthSummaryTable)
      .where(gte(dailyHealthSummaryTable.date, since12wDate));
  } catch (err) {
    req.log?.warn({ err }, "daily_health_summary query failed");
  }

  // Count distinct active runners (users with workoutsCount > 0 in window)
  const activeRunnerIds = new Set<string>();
  for (const row of summaryRows) {
    if ((row.workoutsCount ?? 0) > 0) activeRunnerIds.add(row.userId);
  }
  const activeRunnersCount = activeRunnerIds.size;

  // DSGVO n≥10: fall back to demo data when fewer than 10 active runners
  if (activeRunnersCount < MIN_COHORT_N) {
    const demoWeeks = buildDemoRunWeeks(thisMonday);
    const demoGoals = buildDemoGoals();
    const lastWeek = demoWeeks[demoWeeks.length - 1];
    const last4 = demoWeeks.slice(-4);
    const usersThisWeek = lastWeek.totalRuns;
    const withPlan = Math.round(0.63 * usersThisWeek);
    const planAdoptionPct = usersThisWeek > 0 ? parseFloat(((withPlan / usersThisWeek) * 100).toFixed(1)) : 63;
    void last4;
    const payload = {
      usesDemo: true,
      generatedAt: now,
      activeRunnersCount,
      weeks: demoWeeks,
      goals: demoGoals,
      planAdoptionPct: 63,
    };
    res.json(GetAdminRunningAnalyticsResponse.parse(payload));
    return;
  }

  // Build per-week aggregates from real data
  const weekBuckets: {
    label: string;
    isoWeekStart: string;
    start: Date;
    end: Date;
    totalRuns: number;
    totalExerciseMin: number;
    userSet: Set<string>;
    highRiskUsers: number;
    medRiskUsers: number;
    lowRiskUsers: number;
    usersWithTrainingLoad: number;
  }[] = [];

  for (let i = 11; i >= 0; i--) {
    const start = new Date(thisMonday.getTime() - i * 7 * 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
    weekBuckets.push({
      label: isoWeekLabel(start),
      isoWeekStart: start.toISOString().slice(0, 10),
      start,
      end,
      totalRuns: 0,
      totalExerciseMin: 0,
      userSet: new Set(),
      highRiskUsers: 0,
      medRiskUsers: 0,
      lowRiskUsers: 0,
      usersWithTrainingLoad: 0,
    });
  }

  for (const row of summaryRows) {
    const rowDate = new Date(row.date + "T00:00:00Z");
    const bucket = weekBuckets.find(
      (b) => rowDate >= b.start && rowDate < b.end
    );
    if (!bucket) continue;
    const workouts = row.workoutsCount ?? 0;
    if (workouts > 0) {
      bucket.totalRuns += workouts;
      bucket.totalExerciseMin += row.exerciseMinutes ?? 0;
      bucket.userSet.add(row.userId);
    }
    // Injury risk from ACWR proxy (trainingLoad) and recoveryIndex
    if (row.trainingLoad != null) {
      bucket.usersWithTrainingLoad += 1;
      const load = row.trainingLoad;
      const rec = row.recoveryIndex ?? 60;
      if (load > 1.3 || rec < 40) bucket.highRiskUsers += 1;
      else if (load > 1.0 || rec < 60) bucket.medRiskUsers += 1;
      else bucket.lowRiskUsers += 1;
    }
  }

  // Plan adoption: % of active runners who had workouts in ≥3 of last 4 weeks
  const last4Buckets = weekBuckets.slice(-4);
  const last12ActiveIds = [...activeRunnerIds];
  let consistentCount = 0;
  for (const uid of last12ActiveIds) {
    const weeksActive = last4Buckets.filter((b) => b.userSet.has(uid)).length;
    if (weeksActive >= 3) consistentCount += 1;
  }
  const planAdoptionPct =
    activeRunnersCount > 0
      ? parseFloat(((consistentCount / activeRunnersCount) * 100).toFixed(1))
      : 0;

  const weeks = weekBuckets.map((b) => {
    const activeCount = b.userSet.size;
    // Estimate km: assume avg 10 min/km pace → km = exerciseMin / 10
    const totalKm =
      b.totalExerciseMin > 0
        ? parseFloat((b.totalExerciseMin / 10).toFixed(1))
        : null;
    // Injury fractions: if no trainingLoad data available, fall back to null-safe defaults
    const riskTotal = b.usersWithTrainingLoad > 0 ? b.usersWithTrainingLoad : null;
    const injury =
      riskTotal != null
        ? {
            low: parseFloat((b.lowRiskUsers / riskTotal).toFixed(3)),
            medium: parseFloat((b.medRiskUsers / riskTotal).toFixed(3)),
            high: parseFloat((b.highRiskUsers / riskTotal).toFixed(3)),
          }
        : {
            // No trainingLoad rows: assume low risk for all active users
            low: activeCount > 0 ? 1 : 0,
            medium: 0,
            high: 0,
          };
    return {
      label: b.label,
      isoWeekStart: b.isoWeekStart,
      totalRuns: b.totalRuns,
      totalKm,
      avgPaceSec: null as number | null,
      injury,
    };
  });

  const payload = {
    usesDemo: false,
    generatedAt: now,
    activeRunnersCount,
    weeks,
    goals: buildDemoGoals(),
    planAdoptionPct,
  };

  res.json(GetAdminRunningAnalyticsResponse.parse(payload));
});

// Kap. 17 — Core-Engine KPI dashboard. Aggregates existing scores/
// recommendations/outcome-feedback/privacy-request data over a selectable
// window; no new raw data collection. See lib/health/kpis.ts.
router.get("/kpis", async (req, res) => {
  const windowDaysRaw = Number(req.query.windowDays ?? 30);
  const windowDays = (KPI_WINDOW_DAYS as readonly number[]).includes(windowDaysRaw)
    ? (windowDaysRaw as KpiWindowDays)
    : 30;
  const cohortRaw = String(req.query.cohort ?? "all");
  const cohort: KpiCohort = (["all", "free", "athlete", "longevity"] as const).includes(
    cohortRaw as KpiCohort,
  )
    ? (cohortRaw as KpiCohort)
    : "all";

  const kpis = await computeAdminKpis(windowDays, cohort);
  res.json(GetAdminKpisResponse.parse(kpis));
});

// ---------------------------------------------------------------------------
// DB Explorer (admin-only, read-only)
// ---------------------------------------------------------------------------

const ALLOWED_TABLES = new Set([
  "_migrations", "admin_partner_notes", "app_state_snapshots", "article_reads",
  "article_saves", "article_settings", "articles", "audit_log",
  "clinical_lab_entries", "community_comments", "community_follows",
  "community_posts", "community_reactions", "community_reports", "consents",
  "content_reports", "daily_health_summary", "feature_flags",
  "health_connections", "health_metrics", "llm_usage_log",
  "partner_applications", "partner_events", "partner_recommendations",
  "privacy_requests", "purchases", "push_tokens", "raw_health_data",
  "recommendations", "reward_triggers", "scores", "users",
  "wrapped_snapshots",
]);

router.get("/db/tables", async (_req, res) => {
  const rows = await db.execute(sql`
    SELECT
      t.table_name,
      (SELECT COUNT(*) FROM information_schema.columns c
       WHERE c.table_name = t.table_name AND c.table_schema = 'public') AS col_count,
      s.n_live_tup AS row_estimate
    FROM information_schema.tables t
    LEFT JOIN pg_stat_user_tables s ON s.relname = t.table_name
    WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
    ORDER BY t.table_name
  `);
  res.json({ tables: rows.rows });
});

router.get("/db/tables/:table", async (req, res) => {
  const { table } = req.params;
  if (!table || !ALLOWED_TABLES.has(table)) {
    res.status(400).json({ error: "unknown_table" });
    return;
  }
  const limitRaw = parseInt(String(req.query["limit"] ?? "50"), 10);
  const limit = Math.min(Math.max(1, isNaN(limitRaw) ? 50 : limitRaw), 200);
  const offsetRaw = parseInt(String(req.query["offset"] ?? "0"), 10);
  const offset = Math.max(0, isNaN(offsetRaw) ? 0 : offsetRaw);

  const [rowsResult, countResult] = await Promise.all([
    db.execute(sql.raw(`SELECT * FROM "${table}" ORDER BY 1 DESC LIMIT ${limit} OFFSET ${offset}`)),
    db.execute(sql.raw(`SELECT COUNT(*) AS total FROM "${table}"`)),
  ]);

  const total = Number((countResult.rows[0] as { total: string } | undefined)?.total ?? 0);
  res.json({ table, total, limit, offset, rows: rowsResult.rows });
});

// ─── Content-Links (Article ↔ Product cross-links) ───────────────────────────

router.get("/content-links", requireRole("admin"), async (req, res) => {
  const rows = await db
    .select({
      id: articleProductLinksTable.id,
      articleId: articleProductLinksTable.articleId,
      articleTitle: articlesTable.title,
      articleCategory: articlesTable.category,
      productId: articleProductLinksTable.productId,
      productName: shopProductsTable.name,
      productBrand: shopProductsTable.brand,
      productPillar: shopProductsTable.pillar,
      relationType: articleProductLinksTable.relationType,
      createdAt: articleProductLinksTable.createdAt,
    })
    .from(articleProductLinksTable)
    .innerJoin(articlesTable, eq(articleProductLinksTable.articleId, articlesTable.id))
    .innerJoin(shopProductsTable, eq(articleProductLinksTable.productId, shopProductsTable.id))
    .orderBy(desc(articleProductLinksTable.createdAt));
  res.json(rows);
});

router.post("/content-links", requireRole("admin"), async (req, res) => {
  const body = req.body as { articleId: string; productId: string; relationType?: string };
  if (!body.articleId || !body.productId) {
    res.status(400).json({ error: "articleId and productId required" });
    return;
  }
  const [link] = await db
    .insert(articleProductLinksTable)
    .values({
      articleId: body.articleId,
      productId: body.productId,
      relationType: body.relationType ?? "supporting",
    })
    .onConflictDoNothing()
    .returning();
  if (!link) {
    res.status(409).json({ error: "link_exists" });
    return;
  }
  res.json(link);
});

router.delete("/content-links/:id", requireRole("admin"), async (req, res) => {
  const { id } = req.params;
  const deleted = await db
    .delete(articleProductLinksTable)
    .where(eq(articleProductLinksTable.id, id as string))
    .returning({ id: articleProductLinksTable.id });
  if (deleted.length === 0) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  res.json({ ok: true });
});

// Backfill: auto-generate links between published articles and active products
// that share the same pillar. Only creates NEW links (does not delete existing ones).
router.post("/content-links/backfill", requireRole("admin"), async (req, res) => {
  const PILLAR_CATEGORY_MAP: Record<string, string> = {
    recover: "Regeneration",
    move: "Training",
    fuel: "Ernährung",
    mind: "Fokus",
  };
  const CATEGORY_PILLAR_MAP: Record<string, string> = {
    Schlaf: "recover",
    Regeneration: "recover",
    Stress: "mind",
    Fokus: "mind",
    Training: "move",
    Körper: "move",
    Ernährung: "fuel",
  };

  const [articles, products] = await Promise.all([
    db.select({ id: articlesTable.id, category: articlesTable.category })
      .from(articlesTable)
      .where(eq(articlesTable.status, "published")),
    db.select({ id: shopProductsTable.id, pillar: shopProductsTable.pillar })
      .from(shopProductsTable)
      .where(eq(shopProductsTable.active, true))
      .orderBy(asc(shopProductsTable.evidenceTier)),
  ]);

  let created = 0;
  for (const article of articles) {
    const pillar = CATEGORY_PILLAR_MAP[article.category];
    if (!pillar) continue;
    const matchingProducts = products.filter((p) => p.pillar === pillar).slice(0, 2);
    for (const product of matchingProducts) {
      const rows = await db
        .insert(articleProductLinksTable)
        .values({ articleId: article.id, productId: product.id, relationType: "supporting" })
        .onConflictDoNothing()
        .returning({ id: articleProductLinksTable.id });
      if (rows.length > 0) created++;
    }
  }

  req.log.info({ created }, "content-links backfill complete");
  res.json({ ok: true, created });
});

export default router;
