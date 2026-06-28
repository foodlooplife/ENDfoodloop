import assert from "node:assert/strict";
import { test } from "node:test";

import {
  FEEDBACK_REMINDER_DELAY_DAYS,
  FEEDBACK_REMINDER_WINDOW_DAYS,
  pendingFeedbackReminder,
} from "./shopEngine";
import { walletAvailableCents, walletCheckout } from "./shopServices";
import { CartLine, ProductUsageEvent, PurchaseEvent, WalletEntry } from "./types";

const DATE = "2026-06-28";

function purchase(over: Partial<PurchaseEvent>): PurchaseEvent {
  return {
    id: "pur_1",
    productId: "prod1",
    pillar: "recover",
    triggerTags: [],
    qty: 1,
    priceCents: 3990,
    walletCreditCents: 0,
    paidCents: 3990,
    date: DATE,
    at: 0,
    routineAdded: true,
    ...over,
  };
}

function isoDaysBefore(todayISO: string, days: number): string {
  const t = Date.parse(`${todayISO}T00:00:00Z`);
  return new Date(t - days * 86_400_000).toISOString().slice(0, 10);
}

const TODAY = "2026-06-28";

function creditWallet(amountCents: number): WalletEntry[] {
  return [
    {
      id: "seed_credit",
      type: "credit",
      amountCents,
      source: "Test",
      description: "seed",
      date: DATE,
    },
  ];
}

// prod1 = 3990, prod2 = 3490 (deterministic buyable demo products)
const cart: CartLine[] = [{ productId: "prod1", qty: 1 }]; // subtotal 3990

test("no credit: full price is paid, no wallet entry, balance unchanged", () => {
  const wallet = creditWallet(5000);
  const r = walletCheckout({ cart, walletEntries: wallet, useCredit: false, date: DATE });
  assert.equal(r.subtotalCents, 3990);
  assert.equal(r.creditAppliedCents, 0);
  assert.equal(r.paidCents, 3990);
  assert.equal(r.walletEntry, null);
  // Balance is unchanged because no wallet entry is created.
  const next = r.walletEntry ? [...wallet, r.walletEntry] : wallet;
  assert.equal(walletAvailableCents(next), 5000);
});

test("partial credit: debit equals credit consumed, never exceeds available", () => {
  const wallet = creditWallet(2000);
  const r = walletCheckout({ cart, walletEntries: wallet, useCredit: true, date: DATE });
  assert.equal(r.creditAppliedCents, 2000);
  assert.equal(r.paidCents, 1990);
  assert.ok(r.walletEntry);
  assert.equal(r.walletEntry!.type, "debit");
  // Debit reflects credit consumed, NOT the cash remainder.
  assert.equal(r.walletEntry!.amountCents, 2000);
  const next = [...wallet, r.walletEntry!];
  assert.equal(walletAvailableCents(next), 0);
});

test("full credit cover: wallet debited by subtotal, paid is zero", () => {
  const wallet = creditWallet(5000);
  const r = walletCheckout({ cart, walletEntries: wallet, useCredit: true, date: DATE });
  assert.equal(r.creditAppliedCents, 3990);
  assert.equal(r.paidCents, 0);
  assert.ok(r.walletEntry);
  assert.equal(r.walletEntry!.amountCents, 3990);
  const next = [...wallet, r.walletEntry!];
  // Balance drops by the covered subtotal, not to zero.
  assert.equal(walletAvailableCents(next), 1010);
});

test("per-line credit split sums back to the total applied credit", () => {
  const multi: CartLine[] = [
    { productId: "prod1", qty: 1 },
    { productId: "prod2", qty: 1 },
  ];
  const wallet = creditWallet(3000);
  const r = walletCheckout({ cart: multi, walletEntries: wallet, useCredit: true, date: DATE });
  const sumCredit = r.purchases.reduce((s, p) => s + p.walletCreditCents, 0);
  const sumPaid = r.purchases.reduce((s, p) => s + p.paidCents, 0);
  assert.equal(r.creditAppliedCents, 3000);
  // Proportional split rounds, so allow ±1 cent rounding drift across lines.
  assert.ok(Math.abs(sumCredit - 3000) <= 1);
  assert.equal(sumCredit + sumPaid, r.subtotalCents);
});

test("feedback reminder: surfaces a routine-added purchase with no usage after the delay", () => {
  const p = purchase({
    date: isoDaysBefore(TODAY, FEEDBACK_REMINDER_DELAY_DAYS),
  });
  const r = pendingFeedbackReminder({ purchases: [p], usage: [], todayDate: TODAY });
  assert.ok(r);
  assert.equal(r!.purchase.id, "pur_1");
  assert.equal(r!.daysSince, FEEDBACK_REMINDER_DELAY_DAYS);
});

test("feedback reminder: silent before the delay window opens", () => {
  const p = purchase({
    date: isoDaysBefore(TODAY, FEEDBACK_REMINDER_DELAY_DAYS - 1),
  });
  const r = pendingFeedbackReminder({ purchases: [p], usage: [], todayDate: TODAY });
  assert.equal(r, null);
});

test("feedback reminder: gives up after the window closes (no endless nag)", () => {
  const p = purchase({
    date: isoDaysBefore(TODAY, FEEDBACK_REMINDER_WINDOW_DAYS + 1),
  });
  const r = pendingFeedbackReminder({ purchases: [p], usage: [], todayDate: TODAY });
  assert.equal(r, null);
});

test("feedback reminder: never nudges a purchase without a routine added", () => {
  const p = purchase({
    routineAdded: false,
    date: isoDaysBefore(TODAY, FEEDBACK_REMINDER_DELAY_DAYS),
  });
  const r = pendingFeedbackReminder({ purchases: [p], usage: [], todayDate: TODAY });
  assert.equal(r, null);
});

test("feedback reminder: stops once usage feedback exists for the purchase", () => {
  const p = purchase({
    date: isoDaysBefore(TODAY, FEEDBACK_REMINDER_DELAY_DAYS),
  });
  const usage: ProductUsageEvent[] = [
    {
      id: "use_1",
      productId: p.productId,
      purchaseId: p.id,
      pillar: p.pillar,
      date: TODAY,
      at: 0,
      used: true,
      tolerated: true,
      helpful: 4,
      scoreChange: "besser",
      recommendAgain: true,
    },
  ];
  const r = pendingFeedbackReminder({ purchases: [p], usage, todayDate: TODAY });
  assert.equal(r, null);
});

test("feedback reminder: surfaces only one — the longest-waiting purchase", () => {
  const older = purchase({
    id: "pur_old",
    date: isoDaysBefore(TODAY, FEEDBACK_REMINDER_DELAY_DAYS + 4),
  });
  const newer = purchase({
    id: "pur_new",
    date: isoDaysBefore(TODAY, FEEDBACK_REMINDER_DELAY_DAYS),
  });
  const r = pendingFeedbackReminder({
    purchases: [newer, older],
    usage: [],
    todayDate: TODAY,
  });
  assert.ok(r);
  assert.equal(r!.purchase.id, "pur_old");
});
