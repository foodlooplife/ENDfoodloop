import { Router, type IRouter } from "express";
import { desc, eq } from "drizzle-orm";
import {
  db,
  usersTable,
  consentsTable,
  healthConnectionsTable,
  dailyHealthSummaryTable,
  scoresTable,
  recommendationsTable,
  partnerEventsTable,
  purchasesTable,
  auditLogTable,
} from "@workspace/db";
import {
  ListPrivacyConnectionsResponse,
  ListPrivacyAuditResponse,
  ExportPrivacyDataResponse,
  ExportPrivacyDataQueryParams,
} from "@workspace/api-zod";
import { writeAudit } from "../lib/audit";
import { buildFhirBundle, fhirBundleSchema } from "../lib/fhirMapping";

const router: IRouter = Router();

// Supported data sources. Connection status is overlaid from the user's real
// rows in `health_connections`, so the list reflects what is actually linked.
const SOURCE_CATALOG: { provider: string; name: string; reliability: number }[] = [
  { provider: "apple_health", name: "Apple Health", reliability: 0.95 },
  { provider: "google_health_connect", name: "Google Health Connect", reliability: 0.9 },
  { provider: "whoop", name: "WHOOP", reliability: 0.92 },
  { provider: "oura", name: "Oura Ring", reliability: 0.92 },
  { provider: "garmin", name: "Garmin", reliability: 0.9 },
  { provider: "fitbit", name: "Fitbit", reliability: 0.88 },
  { provider: "strava", name: "Strava", reliability: 0.85 },
];

router.get("/connections", async (req, res) => {
  const userId = req.dbUser!.id;
  const rows = await db
    .select({
      provider: healthConnectionsTable.provider,
      status: healthConnectionsTable.status,
      lastSyncAt: healthConnectionsTable.lastSyncAt,
    })
    .from(healthConnectionsTable)
    .where(eq(healthConnectionsTable.userId, userId));
  const byProvider = new Map(rows.map((r) => [r.provider, r]));

  const connections = SOURCE_CATALOG.map((s) => {
    const row = byProvider.get(s.provider);
    const connected = row?.status === "connected";
    return {
      provider: s.provider,
      name: s.name,
      reliability: s.reliability,
      connected,
      status: row?.status ?? "disconnected",
      lastSyncAt: row?.lastSyncAt ?? null,
    };
  });
  res.json(ListPrivacyConnectionsResponse.parse(connections));
});

router.get("/audit", async (req, res) => {
  const userId = req.dbUser!.id;
  const rows = await db
    .select({
      id: auditLogTable.id,
      action: auditLogTable.action,
      detail: auditLogTable.detail,
      createdAt: auditLogTable.createdAt,
    })
    .from(auditLogTable)
    .where(eq(auditLogTable.userId, userId))
    .orderBy(desc(auditLogTable.createdAt))
    .limit(100);
  res.json(ListPrivacyAuditResponse.parse(rows));
});

router.get("/export", async (req, res) => {
  const user = req.dbUser!;
  const userId = user.id;
  const parsedQuery = ExportPrivacyDataQueryParams.safeParse(req.query);
  if (!parsedQuery.success) {
    res.status(400).json({ error: "invalid_query", message: parsedQuery.error.message });
    return;
  }
  const { format } = parsedQuery.data;

  const [
    consents,
    connections,
    dailySummaries,
    scores,
    recommendations,
    partnerEvents,
    purchases,
    auditLog,
  ] = await Promise.all([
    db.select().from(consentsTable).where(eq(consentsTable.userId, userId)),
    db
      .select()
      .from(healthConnectionsTable)
      .where(eq(healthConnectionsTable.userId, userId)),
    db
      .select()
      .from(dailyHealthSummaryTable)
      .where(eq(dailyHealthSummaryTable.userId, userId)),
    db.select().from(scoresTable).where(eq(scoresTable.userId, userId)),
    db
      .select()
      .from(recommendationsTable)
      .where(eq(recommendationsTable.userId, userId)),
    db
      .select()
      .from(partnerEventsTable)
      .where(eq(partnerEventsTable.userId, userId)),
    db.select().from(purchasesTable).where(eq(purchasesTable.userId, userId)),
    db
      .select({
        id: auditLogTable.id,
        action: auditLogTable.action,
        detail: auditLogTable.detail,
        createdAt: auditLogTable.createdAt,
      })
      .from(auditLogTable)
      .where(eq(auditLogTable.userId, userId))
      .orderBy(desc(auditLogTable.createdAt)),
  ]);

  await writeAudit(userId, "data_exported", "Datenexport erstellt", {
    counts: {
      consents: consents.length,
      connections: connections.length,
      dailySummaries: dailySummaries.length,
      scores: scores.length,
      recommendations: recommendations.length,
      partnerEvents: partnerEvents.length,
      purchases: purchases.length,
    },
    format,
  });

  if (format === "fhir") {
    const bundle = buildFhirBundle({ user, dailySummaries, scores, recommendations });
    res.json(fhirBundleSchema.parse(bundle));
    return;
  }

  const exportPayload = {
    exportedAt: new Date(),
    user,
    consents,
    connections,
    dailySummaries,
    scores,
    recommendations,
    partnerEvents,
    purchases,
    auditLog,
  };
  res.json(ExportPrivacyDataResponse.parse(exportPayload));
});

router.delete("/account", async (req, res) => {
  const userId = req.dbUser!.id;
  // Deleting the user row cascades to every table that references it
  // (consents, connections, metrics, scores, recommendations, partner events,
  // purchases, audit log) via the onDelete: "cascade" foreign keys.
  await db.delete(usersTable).where(eq(usersTable.id, userId));
  res.status(204).send();
});

export default router;
