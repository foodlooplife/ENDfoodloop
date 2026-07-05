/**
 * Admin: Connect verification review + moderation.
 *
 * GET  /api/admin/connect/verification-applications             — list applications
 * POST /api/admin/connect/verification-applications/:id/review  — under_review/approved/rejected/needs_more_info
 * POST /api/admin/connect/users/:userId/verification             — direct grant/revoke (no application needed)
 * POST /api/admin/connect/users/:userId/public-posting            — toggle publicPostingEnabled
 * GET  /api/admin/connect/reports                                 — list content reports
 * POST /api/admin/connect/reports/:id/resolve                     — act on a report
 *
 * Self-guarded (requireAuth + requireRole("admin")); mounted before the
 * general admin router so this more-specific path wins first.
 */

import { Router, type IRouter, type Request, type Response } from "express";
import { aliasedTable, desc, eq } from "drizzle-orm";
import {
  db,
  usersTable,
  communityPostsTable,
  communityReportsTable,
  connectVerificationApplicationsTable,
  type ConnectVerificationStatus,
} from "@workspace/db";
import { requireAuth, requireRole } from "../lib/auth";

const REVIEW_DECISIONS = ["under_review", "approved", "rejected", "needs_more_info"] as const;
const REPORT_RESOLUTIONS = [
  "remove_content",
  "suspend_account",
  "restrict_public_posting",
  "remove_verification",
  "dismiss",
] as const;
type ReportResolutionAction = (typeof REPORT_RESOLUTIONS)[number];

const router: IRouter = Router();
router.use(requireAuth, requireRole("admin"));

type ApplicantMeta = {
  applicantName: string | null;
  applicantUsername: string | null;
  reviewerName: string | null;
};

export function shape(
  row: typeof connectVerificationApplicationsTable.$inferSelect,
  meta: ApplicantMeta = { applicantName: null, applicantUsername: null, reviewerName: null },
) {
  const links = Array.isArray(row.links) ? (row.links as string[]).filter((l) => typeof l === "string") : [];
  const topics = Array.isArray(row.topics)
    ? (row.topics as string[]).filter((t) => typeof t === "string")
    : [];
  return {
    id: row.id,
    userId: row.userId,
    displayName: meta.applicantName ?? "",
    username: meta.applicantUsername,
    accountType: row.accountType,
    reason: row.reason,
    links,
    credentialUrl: links[0] ?? null,
    topics,
    healthDisclosureConsent: row.healthDisclosureConsent,
    status: row.status,
    reviewNote: row.reviewNote ?? null,
    reviewedByUserId: row.reviewedByUserId ?? null,
    reviewerName: meta.reviewerName,
    submittedAt: row.submittedAt ? row.submittedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
  };
}

const reviewerUsers = aliasedTable(usersTable, "reviewer_users");

async function loadApplicantMeta(
  row: typeof connectVerificationApplicationsTable.$inferSelect,
): Promise<ApplicantMeta> {
  const [applicant] = await db
    .select({ name: usersTable.name, username: usersTable.username })
    .from(usersTable)
    .where(eq(usersTable.id, row.userId))
    .limit(1);
  let reviewerName: string | null = null;
  if (row.reviewedByUserId) {
    const [reviewer] = await db
      .select({ name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, row.reviewedByUserId))
      .limit(1);
    reviewerName = reviewer?.name ?? null;
  }
  return {
    applicantName: applicant?.name ?? null,
    applicantUsername: applicant?.username ?? null,
    reviewerName,
  };
}

router.get("/verification-applications", async (req: Request, res: Response) => {
  const status = typeof req.query["status"] === "string" ? req.query["status"] : undefined;

  try {
    const rows = await db
      .select({
        app: connectVerificationApplicationsTable,
        applicantName: usersTable.name,
        applicantUsername: usersTable.username,
        reviewerName: reviewerUsers.name,
      })
      .from(connectVerificationApplicationsTable)
      .leftJoin(usersTable, eq(connectVerificationApplicationsTable.userId, usersTable.id))
      .leftJoin(
        reviewerUsers,
        eq(connectVerificationApplicationsTable.reviewedByUserId, reviewerUsers.id),
      )
      .where(
        status
          ? eq(connectVerificationApplicationsTable.status, status as never)
          : undefined,
      )
      .orderBy(desc(connectVerificationApplicationsTable.createdAt));

    res.json(
      rows.map((r) =>
        shape(r.app, {
          applicantName: r.applicantName ?? null,
          applicantUsername: r.applicantUsername ?? null,
          reviewerName: r.reviewerName ?? null,
        }),
      ),
    );
  } catch (err) {
    req.log.error({ err }, "listConnectVerificationApplications failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/verification-applications/:id/review", async (req: Request, res: Response) => {
  const reviewerId = req.dbUser!.id;
  const { id } = req.params as { id: string };
  const { decision, note } = req.body as Record<string, unknown>;

  if (typeof decision !== "string" || !REVIEW_DECISIONS.includes(decision as never)) {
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
        status: decision as ConnectVerificationStatus,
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

    // Hard rule: approval only ever sets isVerified. It never
    // touches publicPostingEnabled — the user must separately opt in via
    // PUT /community/settings/public-posting, so both gates must be true
    // for public/followers visibility.
    if (decision === "approved") {
      await db
        .update(usersTable)
        .set({ isVerified: true })
        .where(eq(usersTable.id, application.userId));
    }

    const meta = await loadApplicantMeta(updated);
    res.json(shape(updated, meta));
  } catch (err) {
    req.log.error({ err }, "reviewConnectVerificationApplication failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Direct grant/revoke (no application required) ───────────────────────────
router.post("/users/:userId/verification", async (req: Request, res: Response) => {
  const { userId } = req.params as { userId: string };
  const { isVerified } = req.body as Record<string, unknown>;

  if (typeof isVerified !== "boolean") {
    res.status(400).json({ error: "is_verified_required" });
    return;
  }

  try {
    const [updated] = await db
      .update(usersTable)
      .set({ isVerified })
      .where(eq(usersTable.id, userId))
      .returning({ id: usersTable.id, isVerified: usersTable.isVerified });

    if (!updated) {
      res.status(404).json({ error: "not_found" });
      return;
    }

    res.json({ userId: updated.id, isVerified: updated.isVerified });
  } catch (err) {
    req.log.error({ err }, "grantOrRevokeConnectVerification failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Toggle publicPostingEnabled on behalf of a user ─────────────────────────
router.post("/users/:userId/public-posting", async (req: Request, res: Response) => {
  const { userId } = req.params as { userId: string };
  const { publicPostingEnabled } = req.body as Record<string, unknown>;

  if (typeof publicPostingEnabled !== "boolean") {
    res.status(400).json({ error: "public_posting_enabled_required" });
    return;
  }

  try {
    const [updated] = await db
      .update(usersTable)
      .set({ publicPostingEnabled })
      .where(eq(usersTable.id, userId))
      .returning({ id: usersTable.id, publicPostingEnabled: usersTable.publicPostingEnabled });

    if (!updated) {
      res.status(404).json({ error: "not_found" });
      return;
    }

    res.json({ userId: updated.id, publicPostingEnabled: updated.publicPostingEnabled });
  } catch (err) {
    req.log.error({ err }, "setConnectPublicPostingAdmin failed");
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Content reports: list + resolve ─────────────────────────────────────────
router.get("/reports", async (req: Request, res: Response) => {
  const resolvedParam = req.query["resolved"];
  const onlyPending = resolvedParam === undefined ? true : resolvedParam !== "true";

  try {
    const rows = await db
      .select({
        id: communityReportsTable.id,
        postId: communityReportsTable.postId,
        userId: communityReportsTable.userId,
        reason: communityReportsTable.reason,
        createdAt: communityReportsTable.createdAt,
        reviewedAt: communityReportsTable.reviewedAt,
        resolutionAction: communityReportsTable.resolutionAction,
        postAuthorId: communityPostsTable.userId,
        postAuthorName: usersTable.name,
        postAuthorUsername: usersTable.username,
        postCaption: communityPostsTable.caption,
        postHiddenAt: communityPostsTable.hiddenAt,
      })
      .from(communityReportsTable)
      .leftJoin(communityPostsTable, eq(communityReportsTable.postId, communityPostsTable.id))
      .leftJoin(usersTable, eq(communityPostsTable.userId, usersTable.id))
      .orderBy(desc(communityReportsTable.createdAt));

    const filtered = onlyPending ? rows.filter((r) => r.reviewedAt === null) : rows;

    res.json(
      filtered.map((r) => ({
        id: r.id,
        postId: r.postId,
        reporterUserId: r.userId,
        reason: r.reason,
        createdAt: r.createdAt.toISOString(),
        reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
        resolutionAction: r.resolutionAction ?? null,
        postAuthorId: r.postAuthorId ?? null,
        postAuthorName: r.postAuthorName ?? null,
        postAuthorUsername: r.postAuthorUsername ?? null,
        postCaption: r.postCaption ?? null,
        postHiddenAt: r.postHiddenAt ? r.postHiddenAt.toISOString() : null,
      })),
    );
  } catch (err) {
    req.log.error({ err }, "listConnectReports failed");
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/reports/:id/resolve", async (req: Request, res: Response) => {
  const reviewerId = req.dbUser!.id;
  const { id } = req.params as { id: string };
  const { action } = req.body as Record<string, unknown>;

  if (typeof action !== "string" || !REPORT_RESOLUTIONS.includes(action as never)) {
    res.status(400).json({ error: "invalid_action" });
    return;
  }
  const resolution = action as ReportResolutionAction;

  try {
    const [report] = await db
      .select()
      .from(communityReportsTable)
      .where(eq(communityReportsTable.id, id))
      .limit(1);

    if (!report) {
      res.status(404).json({ error: "not_found" });
      return;
    }

    const [post] = await db
      .select({ id: communityPostsTable.id, userId: communityPostsTable.userId })
      .from(communityPostsTable)
      .where(eq(communityPostsTable.id, report.postId))
      .limit(1);

    // Every non-dismiss action is scoped to the reported post's author —
    // never to the reporter, and never to an arbitrary userId from the body.
    if (post) {
      switch (resolution) {
        case "remove_content":
          await db
            .update(communityPostsTable)
            .set({ hiddenAt: new Date() })
            .where(eq(communityPostsTable.id, post.id));
          break;
        case "suspend_account":
          await db.update(usersTable).set({ isSuspended: true }).where(eq(usersTable.id, post.userId));
          break;
        case "restrict_public_posting":
          await db
            .update(usersTable)
            .set({ publicPostingEnabled: false })
            .where(eq(usersTable.id, post.userId));
          break;
        case "remove_verification":
          await db.update(usersTable).set({ isVerified: false }).where(eq(usersTable.id, post.userId));
          break;
        case "dismiss":
          break;
      }
    }

    const [updated] = await db
      .update(communityReportsTable)
      .set({
        reviewedAt: new Date(),
        resolutionAction: resolution,
        reviewedByUserId: reviewerId,
      })
      .where(eq(communityReportsTable.id, id))
      .returning();

    if (!updated) {
      res.status(500).json({ error: "internal_error" });
      return;
    }

    const [refreshedPost] = post
      ? await db
          .select({
            userId: communityPostsTable.userId,
            caption: communityPostsTable.caption,
            hiddenAt: communityPostsTable.hiddenAt,
            authorName: usersTable.name,
            authorUsername: usersTable.username,
          })
          .from(communityPostsTable)
          .leftJoin(usersTable, eq(communityPostsTable.userId, usersTable.id))
          .where(eq(communityPostsTable.id, post.id))
          .limit(1)
      : [];

    res.json({
      id: updated.id,
      postId: updated.postId,
      reporterUserId: updated.userId,
      reason: updated.reason,
      createdAt: updated.createdAt.toISOString(),
      reviewedAt: updated.reviewedAt ? updated.reviewedAt.toISOString() : null,
      resolutionAction: updated.resolutionAction ?? null,
      postAuthorId: refreshedPost?.userId ?? null,
      postAuthorName: refreshedPost?.authorName ?? null,
      postAuthorUsername: refreshedPost?.authorUsername ?? null,
      postCaption: refreshedPost?.caption ?? null,
      postHiddenAt: refreshedPost?.hiddenAt ? refreshedPost.hiddenAt.toISOString() : null,
    });
  } catch (err) {
    req.log.error({ err }, "resolveConnectReport failed");
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
