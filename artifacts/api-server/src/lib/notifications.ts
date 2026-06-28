import { and, eq, inArray } from "drizzle-orm";
import { db, pushTokensTable, type PushToken } from "@workspace/db";
import { logger } from "./logger";

// Expo's push delivery endpoint. We talk to it with the global fetch (Node 20+)
// rather than pulling in the expo-server-sdk dependency — the wire contract is
// small and stable, and this keeps the server dependency-light.
const EXPO_PUSH_ENDPOINT = "https://exp.host/--/api/v2/push/send";
const EXPO_BATCH_SIZE = 100;

export interface PushMessage {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface SendResult {
  sent: number;
  failed: number;
  removed: number;
  message: string;
}

// An Expo push token looks like `ExponentPushToken[xxxxxxxx]` (or the newer
// `ExpoPushToken[...]`). Reject anything else before hitting the network.
export function isExpoPushToken(token: string): boolean {
  return /^Expo(nent)?PushToken\[[^\]]+\]$/.test(token.trim());
}

interface ExpoTicket {
  status: "ok" | "error";
  id?: string;
  message?: string;
  details?: { error?: string };
}

/**
 * Send a push message to every enabled device token owned by a user.
 *
 * Token lifecycle is maintained here: any token Expo reports as
 * `DeviceNotRegistered` (uninstalled / token rotated) is deleted, and other
 * delivery errors are recorded on the row so a future sweep can act on them.
 * In development there are no real device tokens, so this is a graceful no-op.
 */
export async function sendPushToUser(
  userId: string,
  message: PushMessage,
): Promise<SendResult> {
  const tokens = await db
    .select()
    .from(pushTokensTable)
    .where(
      and(eq(pushTokensTable.userId, userId), eq(pushTokensTable.enabled, true)),
    );

  if (tokens.length === 0) {
    return { sent: 0, failed: 0, removed: 0, message: "no_registered_devices" };
  }

  return sendToTokens(tokens, message);
}

async function sendToTokens(
  tokens: PushToken[],
  message: PushMessage,
): Promise<SendResult> {
  let sent = 0;
  let failed = 0;
  const toRemove: string[] = [];

  for (let i = 0; i < tokens.length; i += EXPO_BATCH_SIZE) {
    const batch = tokens.slice(i, i + EXPO_BATCH_SIZE);
    const payload = batch.map((t) => ({
      to: t.token,
      title: message.title,
      body: message.body,
      sound: "default" as const,
      data: message.data ?? {},
    }));

    let tickets: ExpoTicket[] = [];
    try {
      const res = await fetch(EXPO_PUSH_ENDPOINT, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        failed += batch.length;
        logger.error(
          { status: res.status },
          "Expo push request failed (non-2xx)",
        );
        continue;
      }
      const json = (await res.json()) as { data?: ExpoTicket[] };
      tickets = json.data ?? [];
    } catch (err) {
      failed += batch.length;
      logger.error({ err }, "Expo push request threw");
      continue;
    }

    // Tickets come back positionally aligned with the messages we sent.
    for (let j = 0; j < batch.length; j++) {
      const ticket = tickets[j];
      const token = batch[j];
      if (ticket?.status === "ok") {
        sent += 1;
        continue;
      }
      failed += 1;
      const errorCode = ticket?.details?.error;
      if (errorCode === "DeviceNotRegistered") {
        toRemove.push(token.id);
      } else if (errorCode) {
        await db
          .update(pushTokensTable)
          .set({ lastError: errorCode })
          .where(eq(pushTokensTable.id, token.id))
          .catch(() => {});
      }
    }
  }

  if (toRemove.length > 0) {
    await db
      .delete(pushTokensTable)
      .where(inArray(pushTokensTable.id, toRemove))
      .catch((err) => logger.error({ err }, "Failed pruning dead push tokens"));
  }

  return {
    sent,
    failed,
    removed: toRemove.length,
    message: sent > 0 ? "sent" : failed > 0 ? "all_failed" : "no_devices",
  };
}

// ---- Reminder message catalog ----------------------------------------------
// The product-level reminders the app (or a scheduler) can trigger. Kept here
// so the copy lives next to the delivery path.
export const REMINDER_MESSAGES = {
  checkin: {
    title: "Zeit für deinen Check-in",
    body: "15 Sekunden – dein Biological Score aktualisiert sich sofort.",
    data: { route: "/checkin", kind: "checkin" },
  },
  daily_plan: {
    title: "Dein Tagesplan ist bereit",
    body: "Sieh dir an, was heute für dich zählt.",
    data: { route: "/", kind: "daily_plan" },
  },
} as const satisfies Record<string, PushMessage>;

export type ReminderKind = keyof typeof REMINDER_MESSAGES;
