import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, pushTokensTable } from "@workspace/db";
import {
  RegisterPushTokenBody,
  UnregisterPushTokenBody,
  TriggerReminderBody,
} from "@workspace/api-zod";
import {
  isExpoPushToken,
  REMINDER_MESSAGES,
  sendPushToUser,
} from "../lib/notifications";

const router: IRouter = Router();

// Register (or re-register) a device push token for the authenticated user.
router.post("/tokens", async (req, res) => {
  const parsed = RegisterPushTokenBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body", message: parsed.error.message });
    return;
  }
  const { token, platform, deviceName } = parsed.data;
  if (!isExpoPushToken(token)) {
    res.status(400).json({ error: "invalid_token" });
    return;
  }

  const userId = req.dbUser!.id;
  // The token is globally unique to a device install, so on conflict we
  // re-point it to the current user and re-enable it (handles reinstall or a
  // different account signing in on the same hardware).
  const rows = await db
    .insert(pushTokensTable)
    .values({
      userId,
      token,
      platform: platform ?? null,
      deviceName: deviceName ?? null,
      enabled: true,
    })
    .onConflictDoUpdate({
      target: pushTokensTable.token,
      set: {
        userId,
        platform: platform ?? null,
        deviceName: deviceName ?? null,
        enabled: true,
        lastError: null,
        updatedAt: new Date(),
      },
    })
    .returning();

  res.json(rows[0]);
});

// Disable a token (consent withdrawn / sign-out). Idempotent and scoped to the
// authenticated user's own tokens.
router.post("/tokens/unregister", async (req, res) => {
  const parsed = UnregisterPushTokenBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body", message: parsed.error.message });
    return;
  }
  await db
    .update(pushTokensTable)
    .set({ enabled: false, updatedAt: new Date() })
    .where(
      and(
        eq(pushTokensTable.token, parsed.data.token),
        eq(pushTokensTable.userId, req.dbUser!.id),
      ),
    );
  res.json({ sent: 0, failed: 0, removed: 0, message: "unregistered" });
});

// Demonstrable trigger path: send a test push to the current user's devices.
router.post("/test", async (req, res) => {
  const result = await sendPushToUser(req.dbUser!.id, {
    title: "FoodLoop Test-Push",
    body: "Push-Benachrichtigungen sind aktiv. 🎉",
    data: { route: "/", kind: "test" },
  });
  res.json(result);
});

// Trigger a daily reminder (check-in or daily plan) — the same code path a
// server-side scheduler would call.
router.post("/reminders", async (req, res) => {
  const parsed = TriggerReminderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body", message: parsed.error.message });
    return;
  }
  const msg = REMINDER_MESSAGES[parsed.data.kind];
  const result = await sendPushToUser(req.dbUser!.id, msg);
  res.json(result);
});

export default router;
