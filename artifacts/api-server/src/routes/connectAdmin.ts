/**
 * Admin: Connect verification application review.
 *
 * GET  /api/admin/connect/verification-applications        — list applications
 * POST /api/admin/connect/verification-applications/:id/review — approve/reject
 *
 * Self-guarded (requireAuth + requireRole("admin")); mounted before the
 * general admin router so this more-specific path wins first.
 */

import { Router, type IRouter, type Request, type Response } from "express";
import { and, desc, eq } from "drizzle-orm";
import {
  db,
  usersTable,
  connectVerificationApplicationsTable,
} from "@workspace/db";
import { requireAuth, requireRole } from "../lib/auth";

const router: IRouter = Router();
router.use(requireAuth, requireRole("admin"));

function shape(row: typeof connectVerificationApplicationsTable.$inferSelect) {
  const links = Array.isArray(row.links) ? (row.links as string[]) : [];
  return {
    id: row.id,
    userId: row.userId,
    displayName: "",
    reason: row.reason,
    credentialUrl: links[0] ?? null,
    status: row.status,
    reviewNote: row.reviewNote ?? null,
    reviewedByUserId: row.reviewedByUserId ?? null,
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
  };
}

router.get("/", async (req: Request, res: Response) => {
  const status = typeof req.query["status"] === "string" ? req.query["status"] : undefined;

  try {
    const rows = await db
      .select()
      .from(connectVerificationApplicationsTable)
      .where(
        status
          ? eq(connectVerificationApplicationsTable.status, status as never)
          : undefined,
      )
      .orderBy(desc(connectVerificationApplicationsTable.createdAt));

    res.json({ applications: rows.map(shape) });
  } catch (err) {
    req.log.error({ err }, "listConnectVerificationApplications failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/:id/review", async (req: Request, res: Response) => {
  const reviewerId = req.dbUser!.id;
  const { id } = req.params as { id: string };
  const { decision, note } = req.body as Record<string, unknown>;

  if (decision !== "approved" && decision !== "rejected") {
    res.status(400).json({ error: "invalid_decision" });
    return;
  }

  try {
    const [application] = await db
      .select()
      .from(connectVerificationApplicationsTable)
      .where(eq(connectVerificationApplicationsTable.id, id))
      .limit(1);

    if (!application) {
      res.status(404).json({ error: "not_found" });
      return;
    }

    const [updated] = await db
      .update(connectVerificationApplicationsTable)
      .set({
        status: decision,
        reviewNote: typeof note === "string" ? note.slice(0, 2000) : null,
        reviewedByUserId: reviewerId,
        reviewedAt: new Date(),
      })
      .where(eq(connectVerificationApplicationsTable.id, id))
      .returning();

    if (!updated) {
      res.status(500).json({ error: "internal_error" });
      return;
    }

    // Hard rule (task #1086): approval only ever sets isVerified. It never
    // touches publicPostingEnabled — the user must separately opt in via
    // PUT /community/settings/public-posting, so both gates must be true
    // for public/followers visibility.
    if (decision === "approved") {
      await db
        .update(usersTable)
        .set({ isVerified: true })
        .where(eq(usersTable.id, application.userId));
    }

    res.json(shape(updated));
  } catch (err) {
    req.log.error({ err }, "reviewConnectVerificationApplication failed");
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
