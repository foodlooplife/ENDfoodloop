import { db, auditLogTable } from "@workspace/db";

/**
 * Append a row to the immutable audit trail. Privacy-relevant actions (consent
 * changes, data export, account deletion) call this so the user has a
 * transparent record (GDPR accountability). Best-effort: a failed audit write
 * must never block the underlying operation, so callers may ignore rejections.
 */
export async function writeAudit(
  userId: string,
  action: string,
  detail?: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  await db.insert(auditLogTable).values({
    userId,
    action,
    detail: detail ?? null,
    metadataJson: metadata ?? null,
  });
}
