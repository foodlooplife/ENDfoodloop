// FoodLoop local shop service layer.
//
// These functions mirror the prompt-side API route schema (productProvider,
// recommendation, cart, walletCheckout, productFeedback, scoreImpact) but run
// fully locally on the deterministic engines. They keep the call sites stable so
// the whole layer can later be swapped against the shared api-server without
// touching the UI.

import { demoProducts } from "./demoData";
import {
  aggregateImpact,
  buildImpactEvents,
  CompletedProtocol,
  CompletedSession,
  ImpactSummary,
} from "./scoreImpact";
import {
  buildShopRecommendations,
  shopRecToRecommendation,
  ShopContext,
  topShopRecommendation,
} from "./shopEngine";
import {
  CartLine,
  Product,
  ProductProvider,
  ProductRecommendation,
  ProductUsageEvent,
  PurchaseEvent,
  Recommendation,
  WalletEntry,
} from "./types";

// ---------- productProvider ----------

/** Live catalog populated by useShopProducts once the API responds. */
let _apiCatalog: Product[] | null = null;

/** Called by useShopProducts when a successful API response arrives. */
export function setCatalogCache(products: Product[]): void {
  _apiCatalog = products;
}

export const localProductProvider: ProductProvider = {
  id: "local-demo",
  name: "FoodLoop Demo-Katalog",
  list: () => _apiCatalog ?? demoProducts,
};

export function getProduct(id: string): Product | undefined {
  return (_apiCatalog ?? demoProducts).find((p) => p.id === id);
}

// ---------- recommendation ----------
export function listShopRecommendations(
  ctx: ShopContext,
  limit: number,
): ProductRecommendation[] {
  return buildShopRecommendations(ctx, limit);
}

export function getTodayShopRecommendation(
  ctx: ShopContext,
): Recommendation | null {
  const rec = topShopRecommendation(ctx);
  return rec ? shopRecToRecommendation(rec) : null;
}

// ---------- cart ----------
export function cartAdd(cart: CartLine[], productId: string, qty = 1): CartLine[] {
  const existing = cart.find((l) => l.productId === productId);
  if (existing) {
    return cart.map((l) =>
      l.productId === productId ? { ...l, qty: l.qty + qty } : l,
    );
  }
  return [...cart, { productId, qty }];
}

export function cartSetQty(
  cart: CartLine[],
  productId: string,
  qty: number,
): CartLine[] {
  if (qty <= 0) return cart.filter((l) => l.productId !== productId);
  return cart.map((l) => (l.productId === productId ? { ...l, qty } : l));
}

export function cartRemove(cart: CartLine[], productId: string): CartLine[] {
  return cart.filter((l) => l.productId !== productId);
}

export function cartSubtotalCents(cart: CartLine[]): number {
  return cart.reduce((sum, l) => {
    const p = getProduct(l.productId);
    return sum + (p ? p.priceCents * l.qty : 0);
  }, 0);
}

// ---------- wallet ----------
export function walletAvailableCents(entries: WalletEntry[]): number {
  let avail = 0;
  let held = 0;
  for (const e of entries) {
    if (e.type === "credit" || e.type === "reversal") avail += e.amountCents;
    else if (e.type === "debit") avail -= e.amountCents;
    else if (e.type === "hold") held += e.amountCents;
  }
  return Math.max(0, avail - held);
}

export interface CheckoutResult {
  purchases: PurchaseEvent[];
  walletEntry: WalletEntry | null;
  subtotalCents: number;
  creditAppliedCents: number;
  paidCents: number;
}

/**
 * Demo checkout: applies available wallet credit, records a single ledger debit
 * for the wallet credit consumed, and emits one PurchaseEvent per cart line.
 * Pure helper — the caller owns persistence/state.
 */
export function walletCheckout(args: {
  cart: CartLine[];
  walletEntries: WalletEntry[];
  useCredit: boolean;
  date: string; // today's ISO day
}): CheckoutResult {
  const { cart, walletEntries, useCredit, date } = args;
  const subtotal = cartSubtotalCents(cart);
  const available = useCredit ? walletAvailableCents(walletEntries) : 0;
  const creditApplied = Math.min(available, subtotal);
  const paid = subtotal - creditApplied;

  const at = Date.now();
  const purchases: PurchaseEvent[] = cart.map((line, i) => {
    const p = getProduct(line.productId)!;
    const lineTotal = p.priceCents * line.qty;
    // Distribute the applied credit proportionally across lines for the record.
    const lineCredit =
      subtotal > 0 ? Math.round((lineTotal / subtotal) * creditApplied) : 0;
    return {
      id: `pur_${at}_${i}`,
      productId: p.id,
      pillar: p.pillar,
      triggerTags: p.triggerTags,
      qty: line.qty,
      priceCents: lineTotal,
      walletCreditCents: lineCredit,
      paidCents: lineTotal - lineCredit,
      date,
      at,
      routineAdded: false,
    };
  });

  // The wallet ledger only moves by the credit actually consumed; the cash
  // remainder (`paid`) settles via the payment processor, not the wallet.
  const walletEntry: WalletEntry | null =
    creditApplied > 0
      ? {
          id: `wdebit_${at}`,
          type: "debit",
          amountCents: creditApplied,
          source: "Shop",
          description: `Shop · ${cart.reduce((s, l) => s + l.qty, 0)} Artikel`,
          date,
        }
      : null;

  return {
    purchases,
    walletEntry,
    subtotalCents: subtotal,
    creditAppliedCents: creditApplied,
    paidCents: paid,
  };
}

// ---------- productFeedback ----------
export function buildUsageEvent(args: {
  purchase: PurchaseEvent;
  date: string;
  used: boolean;
  tolerated: boolean;
  helpful: number;
  scoreChange: ProductUsageEvent["scoreChange"];
  recommendAgain: boolean;
  note?: string;
}): ProductUsageEvent {
  const at = Date.now();
  return {
    id: `use_${at}`,
    productId: args.purchase.productId,
    purchaseId: args.purchase.id,
    pillar: args.purchase.pillar,
    date: args.date,
    at,
    used: args.used,
    tolerated: args.tolerated,
    helpful: args.helpful,
    scoreChange: args.scoreChange,
    recommendAgain: args.recommendAgain,
    note: args.note,
  };
}

// ---------- scoreImpact ----------
export function computeImpactSummary(args: {
  todayDate: string;
  baseConfidence: number;
  purchases: PurchaseEvent[];
  usage: ProductUsageEvent[];
  sessions: CompletedSession[];
  protocols: CompletedProtocol[];
}): ImpactSummary {
  const events = buildImpactEvents(args);
  return aggregateImpact(events);
}
