import AsyncStorage from "@react-native-async-storage/async-storage";

const QUEUE_KEY = "@foodloop/pending_orders_v1";
const MAX_RETRIES = 3;
const API_BASE = (process.env["EXPO_PUBLIC_API_BASE_URL"] ?? "").replace(/\/$/, "");

export type PendingOrderPayload = {
  items: {
    productId: string;
    productName: string;
    qty: number;
    unitPriceCents: number;
  }[];
  paymentMethod: string;
  walletCreditCents: number;
  discountCents: number;
  codeApplied?: string;
};

type PendingOrderEntry = {
  id: string;
  payload: PendingOrderPayload;
  attempts: number;
  createdAt: number;
};

type PostResult = "success" | "server_error" | "network_error";

async function readQueue(): Promise<PendingOrderEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as PendingOrderEntry[];
  } catch {
    return [];
  }
}

async function writeQueue(queue: PendingOrderEntry[]): Promise<void> {
  try {
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // silent — storage failure must not crash the app
  }
}

export async function enqueueOrder(payload: PendingOrderPayload): Promise<void> {
  const queue = await readQueue();
  const entry: PendingOrderEntry = {
    id: `order_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    payload,
    attempts: 0,
    createdAt: Date.now(),
  };
  await writeQueue([...queue, entry]);
}

async function postOrder(
  payload: PendingOrderPayload,
  token: string,
): Promise<PostResult> {
  try {
    const res = await fetch(`${API_BASE}/api/shop/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    return res.ok ? "success" : "server_error";
  } catch {
    // fetch threw — network is down or request timed out
    return "network_error";
  }
}

/**
 * Attempt to send all pending orders that failed while offline.
 *
 * Must only be called when auth is ready and a valid token can be obtained.
 * If getToken returns null the flush is skipped entirely — no retry counters
 * are incremented — so transient auth state never burns the retry budget.
 *
 * Network errors (fetch throws) also leave the retry counter unchanged;
 * only confirmed server-side failures (4xx/5xx) count toward MAX_RETRIES.
 */
export async function flushPendingOrders(
  getToken: () => Promise<string | null>,
): Promise<void> {
  const queue = await readQueue();
  if (!queue.length) return;

  // If auth is not yet available, skip entirely — do not touch counters.
  const token = await getToken().catch(() => null);
  if (!token) return;

  const remaining: PendingOrderEntry[] = [];

  for (const entry of queue) {
    const result = await postOrder(entry.payload, token);

    if (result === "success") {
      // Sent — drop from queue.
      continue;
    }

    if (result === "network_error") {
      // Connectivity is down — preserve entry unchanged, retry next time.
      remaining.push(entry);
      continue;
    }

    // Server error (4xx / 5xx) — this is a real failure, count the attempt.
    const nextAttempts = entry.attempts + 1;
    if (nextAttempts < MAX_RETRIES) {
      remaining.push({ ...entry, attempts: nextAttempts });
    }
    // else: exhausted retries — silently discard
  }

  await writeQueue(remaining);
}
