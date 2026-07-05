import { Router, type IRouter } from "express";
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  rawHealthDataTable,
  healthMetricsTable,
  healthConnectionsTable,
  dailyHealthSummaryTable,
  type InsertDailyHealthSummary,
} from "@workspace/db";
import {
  ListHealthConnectionsResponse,
  ConnectHealthSourceBody,
  ConnectHealthSourceResponse,
  DisconnectHealthSourceBody,
  DisconnectHealthSourceResponse,
  ImportHealthDataBody,
  ImportHealthDataResponse,
  SyncHealthDataBody,
  SyncHealthDataResponse,
  DeleteHealthDataBody,
  DeleteHealthDataResponse,
  ListHealthMetricsResponse,
  GetHealthImportSummaryResponse,
  GetHealthSummaryTodayResponse,
  GetHealthSummaryByDateResponse,
} from "@workspace/api-zod";
import { requireConsent } from "../lib/consent";
import { writeAudit } from "../lib/audit";
import {
  normalizeSamples,
  aggregateDay,
  sampleDate,
  canonicalMetricFor,
  containsClinicalData,
  type RawSample,
} from "../lib/health/normalize";
import { recomputeScoresForUser } from "../lib/health/score";
import { sweepPendingOutcomeDeltas } from "../lib/health/outcomeFeedback";
import { hasConsent } from "../lib/consent";

/**
 * Providers that are clinical-grade by nature (CGM). Any import claiming one
 * of these — or any import whose samples normalize to a clinical metric
 * (blood glucose, lab values, EKG) regardless of the declared provider —
 * requires the separate `clinical_data` consent (Privacy Center block M) on
 * top of the base `health_metrics` consent already enforced on this route.
 */
const CGM_PROVIDERS = new Set(["dexcom", "abbott"]);

const router: IRouter = Router();

/**
 * How long a `pendingProviderSwitch` flag survives after a disconnect.
 *
 * The flag bridges the migration gap of a provider switch: it suppresses the
 * transiently low score until the new provider's first real import arrives.
 * But when the user simply disconnects their only provider and never connects
 * a new one, nothing ever clears the flag — the app would show "SYNC LÄUFT"
 * forever. After this TTL the switch is considered abandoned: the flag is
 * lazily cleared on the next GET /connections and the app returns to its
 * regular score state (which now honestly reflects "no wearable data").
 */
export const PENDING_PROVIDER_SWITCH_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Upsert a daily summary keyed on (user, date). */
async function upsertSummary(summary: InsertDailyHealthSummary): Promise<void> {
  const { userId: _u, date: _d, ...metrics } = summary;
  await db
    .insert(dailyHealthSummaryTable)
    .values(summary)
    .onConflictDoUpdate({
      target: [dailyHealthSummaryTable.userId, dailyHealthSummaryTable.date],
      set: metrics,
    });
}

/** Re-aggregate a single day's metrics into its daily summary. */
async function aggregateDate(userId: string, date: string): Promise<void> {
  const dayStart = new Date(`${date}T00:00:00.000Z`);
  const dayEnd = new Date(dayStart.getTime() + 86_400_000);
  const rows = await db
    .select({
      metricType: healthMetricsTable.metricType,
      value: healthMetricsTable.value,
    })
    .from(healthMetricsTable)
    .where(
      and(
        eq(healthMetricsTable.userId, userId),
        gte(healthMetricsTable.startTime, dayStart),
        lt(healthMetricsTable.startTime, dayEnd),
      ),
    );
  await upsertSummary(aggregateDay(userId, date, rows));
}

// ----- Connections -----
router.get("/connections", async (req, res) => {
  const userId = req.dbUser!.id;

  // Expire abandoned provider switches: if a disconnect set the flag more
  // than PENDING_PROVIDER_SWITCH_TTL_MS ago and nothing (connect, import,
  // sync, OAuth callback) has cleared it since, the switch never happened.
  // Clear it here so the app stops showing "SYNC LÄUFT" forever.
  const cutoff = new Date(Date.now() - PENDING_PROVIDER_SWITCH_TTL_MS);
  await db
    .update(healthConnectionsTable)
    .set({ pendingProviderSwitch: false, updatedAt: new Date() })
    .where(
      and(
        eq(healthConnectionsTable.userId, userId),
        eq(healthConnectionsTable.pendingProviderSwitch, true),
        lt(healthConnectionsTable.updatedAt, cutoff),
      ),
    );

  const rows = await db
    .select()
    .from(healthConnectionsTable)
    .where(eq(healthConnectionsTable.userId, userId))
    .orderBy(desc(healthConnectionsTable.updatedAt));
  res.json(ListHealthConnectionsResponse.parse(rows));
});

router.post("/connect", requireConsent("wearable_sync"), async (req, res) => {
  const userId = req.dbUser!.id;
  const body = ConnectHealthSourceBody.parse(req.body);

  const existing = await db
    .select()
    .from(healthConnectionsTable)
    .where(
      and(
        eq(healthConnectionsTable.userId, userId),
        eq(healthConnectionsTable.provider, body.provider),
      ),
    )
    .limit(1);

  let row;
  if (existing[0]) {
    [row] = await db
      .update(healthConnectionsTable)
      .set({
        status: "connected",
        grantedPermissions: body.grantedPermissions ?? existing[0].grantedPermissions,
        pendingProviderSwitch: false,
        updatedAt: new Date(),
      })
      .where(eq(healthConnectionsTable.id, existing[0].id))
      .returning();
  } else {
    [row] = await db
      .insert(healthConnectionsTable)
      .values({
        userId,
        provider: body.provider,
        status: "connected",
        grantedPermissions: body.grantedPermissions ?? null,
        pendingProviderSwitch: false,
      })
      .returning();
  }

  await writeAudit(userId, "health_source_connected", body.provider);
  res.json(ConnectHealthSourceResponse.parse(row));
});

router.post("/disconnect", requireConsent("wearable_sync"), async (req, res) => {
  const userId = req.dbUser!.id;
  const body = DisconnectHealthSourceBody.parse(req.body);

  const [row] = await db
    .update(healthConnectionsTable)
    .set({ status: "disconnected", lastSyncAt: null, pendingProviderSwitch: true, updatedAt: new Date() })
    .where(
      and(
        eq(healthConnectionsTable.userId, userId),
        eq(healthConnectionsTable.provider, body.provider),
      ),
    )
    .returning();

  if (!row) {
    res.status(404).json({ error: "not_connected", message: "No such connection" });
    return;
  }

  // Determine which days are affected before deleting metrics, so we can
  // re-aggregate and recompute scores for exactly those days.
  const metricRows = await db
    .select({ startTime: healthMetricsTable.startTime })
    .from(healthMetricsTable)
    .where(
      and(
        eq(healthMetricsTable.userId, userId),
        eq(healthMetricsTable.provider, body.provider),
      ),
    );
  const affectedSet = new Set<string>();
  for (const r of metricRows) {
    if (r.startTime) affectedSet.add(r.startTime.toISOString().slice(0, 10));
  }
  const affected = [...affectedSet];

  // Purge normalized metrics and raw payloads for this provider so they no
  // longer contribute to daily aggregates or score recomputation.
  await db
    .delete(healthMetricsTable)
    .where(
      and(
        eq(healthMetricsTable.userId, userId),
        eq(healthMetricsTable.provider, body.provider),
      ),
    );
  await db
    .delete(rawHealthDataTable)
    .where(
      and(
        eq(rawHealthDataTable.userId, userId),
        eq(rawHealthDataTable.provider, body.provider),
      ),
    );

  // Re-aggregate each affected day from whatever metrics remain (e.g. a second
  // provider still connected), then recompute scores so they reflect only
  // active providers.
  for (const date of affected) {
    await aggregateDate(userId, date);
  }
  const scores = affected.length ? await recomputeScoresForUser(userId, affected) : [];

  await writeAudit(userId, "health_source_disconnected", body.provider, {
    metricsDeleted: metricRows.length,
    daysAffected: affected,
    scoresRecomputed: scores.length,
  });
  res.json(DisconnectHealthSourceResponse.parse(row));
});

// ----- Delete imported data (GDPR / user control) -----
// Always available to the user, even if a consent was revoked, so they can
// always erase what was imported. Resets the connection but keeps the row.
router.post("/delete", async (req, res) => {
  const userId = req.dbUser!.id;
  const body = DeleteHealthDataBody.parse(req.body);

  // Determine which days are affected before we delete the metrics.
  const metricRows = await db
    .select({ startTime: healthMetricsTable.startTime })
    .from(healthMetricsTable)
    .where(
      and(
        eq(healthMetricsTable.userId, userId),
        eq(healthMetricsTable.provider, body.provider),
      ),
    );
  const affectedSet = new Set<string>();
  for (const r of metricRows) {
    if (r.startTime) affectedSet.add(r.startTime.toISOString().slice(0, 10));
  }
  const affected = [...affectedSet];

  // Delete normalized metrics + raw payloads for this provider.
  const deletedMetrics = await db
    .delete(healthMetricsTable)
    .where(
      and(
        eq(healthMetricsTable.userId, userId),
        eq(healthMetricsTable.provider, body.provider),
      ),
    )
    .returning({ id: healthMetricsTable.id });
  const deletedRaw = await db
    .delete(rawHealthDataTable)
    .where(
      and(
        eq(rawHealthDataTable.userId, userId),
        eq(rawHealthDataTable.provider, body.provider),
      ),
    )
    .returning({ id: rawHealthDataTable.id });

  // Re-aggregate the affected days from whatever metrics remain (other
  // providers), then recompute scores.
  for (const date of affected) {
    await aggregateDate(userId, date);
  }
  const scores = affected.length
    ? await recomputeScoresForUser(userId, affected)
    : [];

  // Reset the connection row (kept so the user can re-import) and clear sync.
  await db
    .update(healthConnectionsTable)
    .set({ status: "disconnected", lastSyncAt: null, updatedAt: new Date() })
    .where(
      and(
        eq(healthConnectionsTable.userId, userId),
        eq(healthConnectionsTable.provider, body.provider),
      ),
    );

  await writeAudit(userId, "health_data_deleted", body.provider, {
    rawDeleted: deletedRaw.length,
    metricsDeleted: deletedMetrics.length,
    daysAffected: affected,
  });

  res.json(
    DeleteHealthDataResponse.parse({
      provider: body.provider,
      rawDeleted: deletedRaw.length,
      metricsDeleted: deletedMetrics.length,
      daysAffected: affected,
      summariesUpserted: affected.length,
      scoresRecomputed: scores.length,
    }),
  );
});

// ----- Import (raw -> normalized -> aggregated -> scored) -----
router.post("/import", requireConsent("health_metrics"), async (req, res) => {
  const userId = req.dbUser!.id;
  const body = ImportHealthDataBody.parse(req.body);

  // Clinical data (CGM glucose, lab values, EKG) needs the separate
  // `clinical_data` consent regardless of which provider is declared — a
  // request claiming provider "dexcom"/"abbott", or one whose samples simply
  // normalize to a clinical metric, must not bypass block M by only holding
  // `health_metrics`.
  if (CGM_PROVIDERS.has(body.provider) || containsClinicalData(body.samples)) {
    const clinicalOk = await hasConsent(userId, "clinical_data");
    if (!clinicalOk) {
      res.status(403).json({
        error: "consent_required",
        consentType: "clinical_data",
        message: "Klinische Daten-Einwilligung (Block M) erforderlich, um klinische Werte zu importieren.",
      });
      return;
    }
  }

  // 1. Persist the raw payload per calendar day (audit/replay).
  //
  // Grouped by date so that each (userId, provider, date) triple has exactly
  // one row. A delete → reconnect cycle therefore upserts the existing row
  // rather than appending a duplicate, keeping raw_health_data clean even
  // after multiple reconnect cycles.
  const rawByDate = new Map<string, unknown[]>();
  for (const s of body.samples) {
    // Use sampleDate so the local calendar date (respecting the timezone field)
    // is used for grouping — a sample recorded at 23:30 Pacific but stored as
    // 06:30 UTC next day must land on the correct local day, not the UTC day.
    const date = sampleDate(s as RawSample);
    if (!rawByDate.has(date)) rawByDate.set(date, []);
    rawByDate.get(date)!.push(s);
  }
  for (const [date, samples] of rawByDate) {
    await db
      .insert(rawHealthDataTable)
      .values({ userId, provider: body.provider, date, rawPayloadJson: samples })
      .onConflictDoUpdate({
        target: [rawHealthDataTable.userId, rawHealthDataTable.provider, rawHealthDataTable.date],
        set: { rawPayloadJson: sql`excluded.raw_payload_json`, receivedAt: sql`now()` },
      });
  }

  // 2. Normalize into canonical health_metrics. Upsert on the sample's natural
  // identity (user, provider, metricType, startTime) so re-importing the same
  // window — e.g. after a delete -> reconnect resets the sync anchor to 90 days
  // ago — overwrites the existing row instead of inserting a duplicate that
  // would double-count in the daily summary and score.
  const { metrics, dates } = normalizeSamples(userId, body.provider, body.samples);
  if (metrics.length) {
    await db
      .insert(healthMetricsTable)
      .values(metrics)
      .onConflictDoUpdate({
        target: [
          healthMetricsTable.userId,
          healthMetricsTable.provider,
          healthMetricsTable.metricType,
          healthMetricsTable.startTime,
        ],
        set: {
          value: sql`excluded.value`,
          unit: sql`excluded.unit`,
          endTime: sql`excluded.end_time`,
          timezone: sql`excluded.timezone`,
          sourceDevice: sql`excluded.source_device`,
          sourceApp: sql`excluded.source_app`,
          qualityScore: sql`excluded.quality_score`,
          metadataJson: sql`excluded.metadata_json`,
        },
      });
  }

  // 3. Re-aggregate every affected day into daily_health_summary.
  const affected = [...dates];
  for (const date of affected) {
    await aggregateDate(userId, date);
  }

  // 4. Recompute scores for the affected days.
  const scores = affected.length
    ? await recomputeScoresForUser(userId, affected)
    : [];

  // 4b. Backfill outcome_delta for any tracked recommendation whose day t+1
  //     just landed — never blocks the import response if it fails.
  if (affected.length) {
    await sweepPendingOutcomeDeltas(userId).catch((err) => {
      req.log.warn({ err }, "outcome-delta sweep failed after health import");
      return 0;
    });
  }

  // 5. Clear the pending-provider-switch flag for ALL of the user's connections
  //    now that real data has arrived. This handles the common switch pattern
  //    where Provider A was disconnected (flag set on A) and Provider B is now
  //    importing (flag must clear on A, not just B). Once any provider has
  //    delivered metrics the migration gap is over for the user.
  if (metrics.length > 0) {
    await db
      .update(healthConnectionsTable)
      .set({ pendingProviderSwitch: false, updatedAt: new Date() })
      .where(eq(healthConnectionsTable.userId, userId));
  }

  await writeAudit(userId, "health_data_imported", body.provider, {
    rawStored: body.samples.length,
    metricsNormalized: metrics.length,
    daysAffected: affected,
  });

  res.json(
    ImportHealthDataResponse.parse({
      provider: body.provider,
      rawStored: body.samples.length,
      metricsNormalized: metrics.length,
      daysAffected: affected,
      summariesUpserted: affected.length,
      scoresRecomputed: scores.length,
    }),
  );
});

// ----- Sync (re-aggregate + recompute) -----
router.post("/sync", requireConsent("wearable_sync"), async (req, res) => {
  const userId = req.dbUser!.id;
  const body = SyncHealthDataBody.parse(req.body ?? {});

  const summaries = await db
    .select({ date: dailyHealthSummaryTable.date })
    .from(dailyHealthSummaryTable)
    .where(eq(dailyHealthSummaryTable.userId, userId));

  // Re-aggregate every known day from stored metrics, then recompute scores.
  for (const s of summaries) {
    await aggregateDate(userId, s.date);
  }
  const scores = await recomputeScoresForUser(userId);

  // Backfill outcome_delta for tracked recommendations whose day t+1 is now
  // present after re-aggregation — never blocks the sync response if it fails.
  await sweepPendingOutcomeDeltas(userId).catch((err) => {
    req.log.warn({ err }, "outcome-delta sweep failed after health sync");
    return 0;
  });

  // Stamp lastSyncAt on the affected connections and clear the
  // pending-provider-switch flag — a successful sync means data is present.
  const now = new Date();
  if (body.provider) {
    await db
      .update(healthConnectionsTable)
      .set({ lastSyncAt: now, pendingProviderSwitch: false, updatedAt: now })
      .where(
        and(
          eq(healthConnectionsTable.userId, userId),
          eq(healthConnectionsTable.provider, body.provider),
        ),
      );
  } else {
    await db
      .update(healthConnectionsTable)
      .set({ lastSyncAt: now, pendingProviderSwitch: false, updatedAt: now })
      .where(eq(healthConnectionsTable.userId, userId));
  }

  await writeAudit(userId, "health_data_synced", body.provider ?? "all");
  res.json(
    SyncHealthDataResponse.parse({
      provider: body.provider ?? null,
      syncedAt: now,
      daysAggregated: summaries.length,
      scoresRecomputed: scores.length,
    }),
  );
});

// ----- Import summary (what was imported, per provider, and when) -----
// Folds the stored normalized metrics into one entry per provider: total sample
// count, the time span they cover, and a per-metric-type breakdown (count +
// latest value/unit/timestamp). This lets the user verify exactly which metrics
// each connection captured. We aggregate in JS over a lean projection (no raw
// payloads, no row ids) so the result stays small and the query stays portable.
router.get("/import-summary", requireConsent("health_metrics"), async (req, res) => {
  const userId = req.dbUser!.id;

  // Newest first, so the first row we see per (provider, metricType) is the
  // latest sample — used for lastValue / lastSampleAt without an extra query.
  const rows = await db
    .select({
      provider: healthMetricsTable.provider,
      metricType: healthMetricsTable.metricType,
      value: healthMetricsTable.value,
      unit: healthMetricsTable.unit,
      startTime: healthMetricsTable.startTime,
    })
    .from(healthMetricsTable)
    .where(eq(healthMetricsTable.userId, userId))
    .orderBy(desc(healthMetricsTable.startTime));

  interface TypeAgg {
    metricType: string;
    count: number;
    lastValue: number | null;
    unit: string | null;
    lastSampleAt: Date | null;
  }
  interface ProviderAgg {
    provider: string;
    sampleCount: number;
    firstSampleAt: Date | null;
    lastSampleAt: Date | null;
    types: Map<string, TypeAgg>;
  }

  const byProvider = new Map<string, ProviderAgg>();
  for (const r of rows) {
    // Skip rows with an unknown provider — every imported metric carries one,
    // but the column is nullable so we guard rather than invent a bucket.
    if (!r.provider) continue;
    let p = byProvider.get(r.provider);
    if (!p) {
      p = {
        provider: r.provider,
        sampleCount: 0,
        firstSampleAt: null,
        lastSampleAt: null,
        types: new Map(),
      };
      byProvider.set(r.provider, p);
    }
    p.sampleCount += 1;
    if (r.startTime) {
      if (!p.lastSampleAt || r.startTime > p.lastSampleAt) p.lastSampleAt = r.startTime;
      if (!p.firstSampleAt || r.startTime < p.firstSampleAt) p.firstSampleAt = r.startTime;
    }
    let t = p.types.get(r.metricType);
    if (!t) {
      // First (newest, due to ordering) row for this type — capture last*.
      t = {
        metricType: r.metricType,
        count: 0,
        lastValue: r.value ?? null,
        unit: r.unit ?? null,
        lastSampleAt: r.startTime ?? null,
      };
      p.types.set(r.metricType, t);
    }
    t.count += 1;
  }

  const summaries = [...byProvider.values()]
    .sort((a, b) => {
      const at = a.lastSampleAt?.getTime() ?? 0;
      const bt = b.lastSampleAt?.getTime() ?? 0;
      return bt - at;
    })
    .map((p) => ({
      provider: p.provider,
      sampleCount: p.sampleCount,
      firstSampleAt: p.firstSampleAt,
      lastSampleAt: p.lastSampleAt,
      metricTypes: [...p.types.values()].sort((a, b) => b.count - a.count),
    }));

  res.json(GetHealthImportSummaryResponse.parse(summaries));
});

// ----- Metrics -----
router.get("/metrics", requireConsent("health_metrics"), async (req, res) => {
  const userId = req.dbUser!.id;
  const date = typeof req.query.date === "string" ? req.query.date : undefined;
  const metricType =
    typeof req.query.metricType === "string" ? req.query.metricType : undefined;
  const provider =
    typeof req.query.provider === "string" ? req.query.provider : undefined;
  const limit =
    typeof req.query.limit === "string" ? Math.min(Number(req.query.limit) || 200, 1000) : 200;

  const conds = [eq(healthMetricsTable.userId, userId)];
  if (metricType) conds.push(eq(healthMetricsTable.metricType, metricType));
  if (provider) conds.push(eq(healthMetricsTable.provider, provider));
  if (date) {
    const dayStart = new Date(`${date}T00:00:00.000Z`);
    const dayEnd = new Date(dayStart.getTime() + 86_400_000);
    conds.push(gte(healthMetricsTable.startTime, dayStart));
    conds.push(lt(healthMetricsTable.startTime, dayEnd));
  }

  const rows = await db
    .select()
    .from(healthMetricsTable)
    .where(and(...conds))
    .orderBy(desc(healthMetricsTable.startTime))
    .limit(limit);
  res.json(ListHealthMetricsResponse.parse(rows));
});

// ----- Daily summaries -----
router.get("/summary/today", requireConsent("health_metrics"), async (req, res) => {
  const userId = req.dbUser!.id;
  const [row] = await db
    .select()
    .from(dailyHealthSummaryTable)
    .where(
      and(
        eq(dailyHealthSummaryTable.userId, userId),
        eq(dailyHealthSummaryTable.date, todayISO()),
      ),
    )
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "not_found", message: "No summary for today" });
    return;
  }
  res.json(GetHealthSummaryTodayResponse.parse(row));
});

router.get("/summary/:date", requireConsent("health_metrics"), async (req, res) => {
  const userId = req.dbUser!.id;
  const [row] = await db
    .select()
    .from(dailyHealthSummaryTable)
    .where(
      and(
        eq(dailyHealthSummaryTable.userId, userId),
        eq(dailyHealthSummaryTable.date, String(req.params.date)),
      ),
    )
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "not_found", message: "No summary for date" });
    return;
  }
  res.json(GetHealthSummaryByDateResponse.parse(row));
});

// ---------------------------------------------------------------------------
// Clinical Lab Entries — manual lab values, EKG point measurements, CGM import
// ---------------------------------------------------------------------------

// Inline Zod schemas (not generated through OpenAPI codegen — lab entry is a
// simple CRUD layer that lives outside the wearable import pipeline).
const AddLabEntryBody = z.object({
  metricKey: z.string().min(1).max(80),
  label: z.string().min(1).max(120),
  unit: z.string().min(1).max(40),
  value: z.number().finite(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  source: z.enum(["manual", "pdf_upload", "ekg_device", "cgm_dexcom", "cgm_abbott"]).default("manual"),
  filePath: z.string().optional(),
  notes: z.string().max(500).optional(),
});

const LabEntryRow = z.object({
  id: z.string().uuid(),
  metricKey: z.string(),
  label: z.string(),
  unit: z.string(),
  value: z.number(),
  date: z.string(),
  source: z.string(),
  filePath: z.string().nullable(),
  notes: z.string().nullable(),
  createdAt: z.date(),
});

/**
 * POST /health/lab/entries
 * Store a manually entered (or assistant-confirmed) lab value.
 * Consent-gated on `health_metrics` (block B) — same gate as all health data.
 */
router.post("/lab/entries", requireConsent("clinical_data"), async (req, res) => {
  const userId = req.dbUser!.id;
  const body = AddLabEntryBody.parse(req.body);

  const insertResult = await db.execute(
    sql`
      INSERT INTO "clinical_lab_entries"
        ("user_id", "metric_key", "label", "unit", "value", "date", "source", "file_path", "notes")
      VALUES
        (${userId}::uuid, ${body.metricKey}, ${body.label}, ${body.unit},
         ${body.value}, ${body.date}::date, ${body.source},
         ${body.filePath ?? null}, ${body.notes ?? null})
      RETURNING
        "id", "metric_key" as "metricKey", "label", "unit", "value",
        "date"::text, "source", "file_path" as "filePath", "notes",
        "created_at" as "createdAt"
    `,
  );
  const row =
    (insertResult as unknown as { rows: Record<string, unknown>[] }).rows?.[0]
    ?? null;

  // Also push through the canonical health pipeline so the value appears in
  // daily_health_summary and feeds into score recomputation.
  const rawSample = {
    metricType: body.metricKey,
    value: body.value,
    unit: body.unit,
    startTime: `${body.date}T12:00:00.000Z`,
  };
  const { metrics } = normalizeSamples(userId, body.source ?? "manual", [rawSample]);
  if (metrics.length) {
    await db.insert(healthMetricsTable).values(metrics);
  }
  await aggregateDate(userId, body.date);
  await recomputeScoresForUser(userId, [body.date]).catch(() => {});

  // Manual lab entries also land daily_health_summary data, so backfill
  // outcome_delta for any tracked recommendation whose day t+1 is now present.
  await sweepPendingOutcomeDeltas(userId).catch((err) => {
    req.log.warn({ err }, "outcome-delta sweep failed after lab entry");
    return 0;
  });

  await writeAudit(userId, "lab_entry_added", body.metricKey, {
    value: body.value,
    unit: body.unit,
    date: body.date,
    source: body.source,
  });

  res.status(201).json(row ?? { id: null });

});

/**
 * GET /health/lab/entries
 * List all stored lab entries for the authenticated user, newest first.
 */
router.get("/lab/entries", requireConsent("clinical_data"), async (req, res) => {
  const userId = req.dbUser!.id;
  const metricKey = typeof req.query.metricKey === "string" ? req.query.metricKey : undefined;
  const since = typeof req.query.since === "string" ? req.query.since : undefined;

  let query = sql`
    SELECT
      "id", "metric_key" as "metricKey", "label", "unit", "value",
      "date"::text, "source", "file_path" as "filePath", "notes",
      "created_at" as "createdAt"
    FROM "clinical_lab_entries"
    WHERE "user_id" = ${userId}::uuid
  `;

  if (metricKey) query = sql`${query} AND "metric_key" = ${metricKey}`;
  if (since) query = sql`${query} AND "date" >= ${since}::date`;
  query = sql`${query} ORDER BY "date" DESC, "created_at" DESC LIMIT 500`;

  const result = await db.execute(query) as unknown as { rows: Record<string, unknown>[] };
  res.json(result.rows ?? []);
});

/**
 * DELETE /health/lab/entries/:id
 * Delete a single lab entry. Only the owner can delete their own entries.
 */
router.delete("/lab/entries/:id", requireConsent("clinical_data"), async (req, res) => {
  const userId = req.dbUser!.id;
  const entryId = String(req.params.id);

  const result = await db.execute(
    sql`
      DELETE FROM "clinical_lab_entries"
      WHERE "id" = ${entryId}::uuid AND "user_id" = ${userId}::uuid
      RETURNING "id", "metric_key" as "metricKey", "date"::text, "source"
    `,
  ) as unknown as {
    rows: { id: string; metricKey: string; date: string; source: string }[];
  };

  const deleted = result.rows?.[0];
  if (!deleted) {
    res.status(404).json({ error: "not_found", message: "Lab entry not found" });
    return;
  }

  // The visible lab-entry row is only half the picture: POST /lab/entries also
  // normalizes the same value into health_metrics (used by daily summaries and
  // score recomputation). Deleting only the lab-entry row would leave the
  // sensitive clinical value alive in the canonical pipeline — mirror it here
  // by removing the derived metric for this exact (provider, metric, day) and
  // rebuilding the downstream aggregate + score, same as the other
  // delete/disconnect flows in this file.
  const canonical = canonicalMetricFor(deleted.metricKey);
  if (canonical) {
    const startTime = new Date(`${deleted.date}T12:00:00.000Z`);
    await db
      .delete(healthMetricsTable)
      .where(
        and(
          eq(healthMetricsTable.userId, userId),
          eq(healthMetricsTable.provider, deleted.source),
          eq(healthMetricsTable.metricType, canonical),
          eq(healthMetricsTable.startTime, startTime),
        ),
      );
    await aggregateDate(userId, deleted.date);
    await recomputeScoresForUser(userId, [deleted.date]).catch(() => {});
  }

  await writeAudit(userId, "lab_entry_deleted", deleted.metricKey, {
    date: deleted.date,
    derivedMetricRemoved: Boolean(canonical),
  });
  res.json({ id: deleted.id, deleted: true });
});

export default router;
