// FoodLoop Refill Reminder Engine — deterministic, purely derived from
// purchase state. No AsyncStorage reads here; the caller (FoodLoopContext)
// owns persistence and passes in the purchased items.
//
// Design principles:
//   - Reminders are DERIVED, never stored — recomputed on every render from
//     purchase list so they're always consistent with the source of truth.
//   - A reminder is eligible only after the product's refillAfterDays window
//     has been reached but before 2× that window (stops nagging forever).
//   - At most ONE reminder is surfaced at a time (the most overdue one).
//   - Products without a refillAfterDays value are silently skipped.

import { PurchaseEvent, Product } from "./types";

/** A single active refill reminder. */
export interface RefillReminder {
  purchase: PurchaseEvent;
  product: Product;
  daysOverdue: number; // 0 = due today, >0 = overdue by N days
  refillAfterDays: number;
}

function daysBetween(fromISO: string, toISO: string): number {
  const a = Date.parse(`${fromISO}T00:00:00Z`);
  const b = Date.parse(`${toISO}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

/**
 * Returns ALL active refill reminders for the given purchases. A reminder is
 * active when:
 *   daysSincePurchase >= product.refillAfterDays  (supply window reached)
 *   AND daysSincePurchase <= product.refillAfterDays * 2  (grace: stop after 2×)
 *
 * Sorted descending by overdue days — most urgent first.
 */
export function getActiveRefillReminders(args: {
  purchases: PurchaseEvent[];
  products: Product[];
  todayDate: string;
}): RefillReminder[] {
  const { purchases, products, todayDate } = args;
  const productMap = new Map<string, Product>(products.map((p) => [p.id, p]));

  const reminders: RefillReminder[] = [];

  for (const purchase of purchases) {
    const product = productMap.get(purchase.productId);
    if (!product || !product.refillAfterDays) continue;

    const daysSince = daysBetween(purchase.date, todayDate);
    const refillAt = product.refillAfterDays;
    const graceEnd = refillAt * 2;

    if (daysSince >= refillAt && daysSince <= graceEnd) {
      reminders.push({
        purchase,
        product,
        daysOverdue: Math.max(0, daysSince - refillAt),
        refillAfterDays: refillAt,
      });
    }
  }

  return reminders.sort((a, b) => b.daysOverdue - a.daysOverdue);
}

/**
 * Returns the single most-overdue refill reminder, or null. Surfaces at most
 * one reminder at a time to avoid overwhelming the user.
 */
export function topRefillReminder(args: {
  purchases: PurchaseEvent[];
  products: Product[];
  todayDate: string;
}): RefillReminder | null {
  const all = getActiveRefillReminders(args);
  return all.length ? all[0] : null;
}
