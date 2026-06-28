import assert from "node:assert/strict";
import { test } from "node:test";

import { walletAvailableCents, walletCheckout } from "./shopServices";
import { CartLine, WalletEntry } from "./types";

const DATE = "2026-06-28";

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
