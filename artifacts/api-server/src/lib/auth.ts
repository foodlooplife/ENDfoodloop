import type { Request, Response, NextFunction, RequestHandler } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import { eq } from "drizzle-orm";
import { db, usersTable, type User, type UserRole } from "@workspace/db";
import { sendWelcomeEmail } from "./mail";
import { logger } from "./logger";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      // The authenticated, JIT-provisioned local user record.
      dbUser?: User;
    }
  }
}

/** Parsed, lowercased ADMIN_EMAILS allowlist (comma-separated env var). */
function adminEmailAllowlist(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Promote a just-resolved user to the admin role when their verified email is in
 * the ADMIN_EMAILS allowlist. Idempotent — a no-op once the user is already an
 * admin or when the allowlist is empty. Returns the (possibly updated) record.
 */
async function maybePromoteAdmin(user: User): Promise<User> {
  if (user.role === "admin") return user;
  const allow = adminEmailAllowlist();
  if (allow.size === 0 || !allow.has(user.email.toLowerCase())) return user;
  const updated = await db
    .update(usersTable)
    .set({ role: "admin" })
    .where(eq(usersTable.id, user.id))
    .returning();
  return updated[0] ?? user;
}

/**
 * requireAuth resolves the Clerk session from the incoming request and links it
 * to a row in our own `users` table (just-in-time provisioning). On the first
 * authenticated request for a Clerk identity we create the local record,
 * pulling the verified email + name from Clerk. The resolved record is attached
 * as `req.dbUser` so downstream handlers operate on the *own* user only.
 */
export const requireAuth: RequestHandler = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const auth = getAuth(req);
    const clerkUserId = auth?.userId;
    if (!clerkUserId) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }

    const existing = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.clerkUserId, clerkUserId))
      .limit(1);

    let user: User | undefined = existing[0];

    if (!user) {
      const clerkUser = await clerkClient.users.getUser(clerkUserId);
      const email =
        clerkUser.primaryEmailAddress?.emailAddress ??
        clerkUser.emailAddresses[0]?.emailAddress;
      const name =
        [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") ||
        null;

      if (!email) {
        res.status(400).json({ error: "missing_email" });
        return;
      }

      // Guard against silent account takeover: only link to a pre-existing
      // record with the same email when that record has never been claimed
      // by another Clerk identity yet (clerkUserId is still null — e.g. a
      // pre-provisioned row created via an admin/partner invite). If the
      // email already belongs to a DIFFERENT, already-linked Clerk identity,
      // blindly reassigning its clerkUserId here would hand a brand-new
      // sign-in all of that other account's data (health, billing, partner
      // records) — the exact "I landed in someone else's account" failure
      // mode. Reject instead of silently merging.
      const byEmail = await db
        .select()
        .from(usersTable)
        .where(eq(usersTable.email, email))
        .limit(1);
      const existingByEmail = byEmail[0];

      if (
        existingByEmail?.clerkUserId &&
        existingByEmail.clerkUserId !== clerkUserId
      ) {
        logger.error(
          { clerkUserId, email, existingOwner: existingByEmail.clerkUserId },
          "requireAuth: refusing to relink email already owned by another Clerk identity",
        );
        res.status(409).json({ error: "email_already_linked" });
        return;
      }

      // Either creates a fresh row, or claims a pre-existing not-yet-linked
      // record with the same email. Either way we end up with exactly one
      // row carrying this Clerk identity.
      const inserted = await db
        .insert(usersTable)
        .values({ clerkUserId, email, name })
        .onConflictDoUpdate({
          target: usersTable.email,
          set: { clerkUserId, name },
        })
        .returning();
      user = inserted[0];

      // Fire the welcome email best-effort: it must never block or fail the
      // request that triggered provisioning. The mailer itself is fault
      // tolerant (retries + skips when no provider is configured).
      if (user) {
        void sendWelcomeEmail(user.email, { name: user.name }).catch((err) => {
          logger.warn({ err }, "welcome email failed");
        });
      }
    }

    if (!user) {
      res.status(500).json({ error: "user_provisioning_failed" });
      return;
    }

    // Admin bootstrap: signed-in users whose verified email is listed in the
    // ADMIN_EMAILS env (comma-separated) are promoted to the admin role. This is
    // how a real admin comes to exist for the operating dashboard — there is no
    // silent fallback; without the env var, no one is auto-promoted.
    user = await maybePromoteAdmin(user);

    req.dbUser = user;
    next();
  } catch (err) {
    req.log?.error({ err }, "requireAuth failed");
    res.status(500).json({ error: "auth_error" });
  }
};

/**
 * requireRole guards a route so only users holding one of the given roles may
 * proceed. Must be mounted *after* requireAuth so `req.dbUser` is populated.
 * Role enforcement happens entirely server-side and cannot be bypassed by the
 * client.
 */
export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.dbUser;
    if (!user) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    if (!roles.includes(user.role)) {
      res.status(403).json({ error: "forbidden" });
      return;
    }
    next();
  };
}

/**
 * tryAuth is an optional-auth middleware for public routes that benefit from
 * knowing the authenticated user (e.g. to annotate read/save state).
 * Unlike requireAuth it never rejects the request — it simply populates
 * req.dbUser when a valid Clerk token is present and calls next() regardless.
 */
export const tryAuth: RequestHandler = async (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  try {
    const auth = getAuth(req);
    const clerkUserId = auth?.userId;
    if (!clerkUserId) {
      next();
      return;
    }
    const existing = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.clerkUserId, clerkUserId))
      .limit(1);
    if (existing[0]) {
      req.dbUser = existing[0];
    }
  } catch {
    // Optional auth — silently skip on error
  }
  next();
};
