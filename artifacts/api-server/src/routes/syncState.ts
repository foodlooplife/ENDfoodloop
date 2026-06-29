import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { eq } from "drizzle-orm";
import { db, appStateSnapshotsTable } from "@workspace/db";
import { GetSyncStateResponse, PutSyncStateBody } from "@workspace/api-zod";
import { writeAudit } from "../lib/audit";

const router: IRouter = Router();

/**
 * GET /me/sync-state
 *
 * Returns the server-side app-state snapshot for the authenticated user.
 * 404 when no snapshot exists (first-time on a new device).
 */
router.get("/", async (req, res) => {
  const userId = req.dbUser!.id;
  const [row] = await db
    .select()
    .from(appStateSnapshotsTable)
    .where(eq(appStateSnapshotsTable.userId, userId))
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "not_found", message: "No sync state found" });
    return;
  }

  res.json(
    GetSyncStateResponse.parse({
      payload: row.payload,
      clientUpdatedAt: row.clientUpdatedAt,
      serverUpdatedAt: row.serverUpdatedAt,
    }),
  );
});

/**
 * PUT /me/sync-state
 *
 * Upserts the app-state snapshot atomically (single SQL statement).
 *
 * Conflict rule: last writer wins by `clientUpdatedAt`.
 * The ON CONFLICT clause compares timestamps inside the DB engine, so
 * two concurrent writes cannot both win — the higher `client_updated_at`
 * is always kept, regardless of which INSERT reaches the server first.
 *
 * If the stored snapshot is newer, the row is unchanged and the response
 * returns the server's current version so the losing client can apply it.
 */
router.put("/", async (req, res) => {
  const parsed = PutSyncStateBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body", message: parsed.error.message });
    return;
  }

  const userId = req.dbUser!.id;
  const { payload, clientUpdatedAt } = parsed.data;
  const incomingTs = new Date(clientUpdatedAt);
  const serverNow = new Date();

  /**
   * Single atomic upsert:
   *   INSERT … ON CONFLICT (user_id) DO UPDATE SET
   *     payload          = CASE WHEN excluded.client_updated_at > app_state_snapshots.client_updated_at
   *                             THEN excluded.payload
   *                             ELSE app_state_snapshots.payload END,
   *     client_updated_at = GREATEST(excluded.client_updated_at, app_state_snapshots.client_updated_at),
   *     server_updated_at = CASE WHEN excluded.client_updated_at > app_state_snapshots.client_updated_at
   *                              THEN excluded.server_updated_at
   *                              ELSE app_state_snapshots.server_updated_at END
   *   RETURNING *
   *
   * This guarantees the winning snapshot is the one with the higher
   * client_updated_at, evaluated atomically inside Postgres with no TOCTOU gap.
   * The RETURNING row is always the winner — both the winner and the loser
   * can determine who won by inspecting the returned client_updated_at.
   */
  const [upserted] = await db
    .insert(appStateSnapshotsTable)
    .values({
      userId,
      payload,
      clientUpdatedAt: incomingTs,
      serverUpdatedAt: serverNow,
    })
    .onConflictDoUpdate({
      target: appStateSnapshotsTable.userId,
      set: {
        payload: sql`CASE WHEN excluded.client_updated_at > ${appStateSnapshotsTable.clientUpdatedAt}
                          THEN excluded.payload
                          ELSE ${appStateSnapshotsTable.payload} END`,
        clientUpdatedAt: sql`GREATEST(excluded.client_updated_at, ${appStateSnapshotsTable.clientUpdatedAt})`,
        serverUpdatedAt: sql`CASE WHEN excluded.client_updated_at > ${appStateSnapshotsTable.clientUpdatedAt}
                                  THEN excluded.server_updated_at
                                  ELSE ${appStateSnapshotsTable.serverUpdatedAt} END`,
      },
    })
    .returning();

  // Only write to the audit log when the incoming snapshot actually won
  // (i.e. it was the newer one). Skip the audit when we return the server's
  // current snapshot to a losing client.
  const incoming_won = upserted.clientUpdatedAt.getTime() === incomingTs.getTime();
  if (incoming_won) {
    await writeAudit(userId, "sync_state_uploaded", undefined, { clientUpdatedAt });
  }

  res.json(
    GetSyncStateResponse.parse({
      payload: upserted.payload,
      clientUpdatedAt: upserted.clientUpdatedAt,
      serverUpdatedAt: upserted.serverUpdatedAt,
    }),
  );
});

export default router;
