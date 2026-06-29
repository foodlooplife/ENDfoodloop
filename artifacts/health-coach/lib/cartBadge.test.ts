import assert from "node:assert/strict";
import { test } from "node:test";

import { cartItemCount, classicCartBadge, nativeCartBadge } from "./cartBadge";
import { cartAdd, cartRemove, cartSetQty } from "./shopServices";
import { CartLine } from "./types";

test("cartItemCount: empty cart counts zero", () => {
  assert.equal(cartItemCount([]), 0);
});

test("cartItemCount: sums quantities across lines, not line count", () => {
  const cart: CartLine[] = [
    { productId: "prod1", qty: 2 },
    { productId: "prod2", qty: 3 },
  ];
  assert.equal(cartItemCount(cart), 5);
});

test("count stays accurate through add / increment / remove", () => {
  let cart: CartLine[] = [];
  assert.equal(cartItemCount(cart), 0);

  cart = cartAdd(cart, "prod1");
  assert.equal(cartItemCount(cart), 1);

  cart = cartAdd(cart, "prod2", 2);
  assert.equal(cartItemCount(cart), 3);

  // Adding the same product increments the existing line, never adds a row.
  cart = cartAdd(cart, "prod1");
  assert.equal(cart.length, 2);
  assert.equal(cartItemCount(cart), 4);

  cart = cartSetQty(cart, "prod2", 1);
  assert.equal(cartItemCount(cart), 3);

  cart = cartRemove(cart, "prod1");
  assert.equal(cartItemCount(cart), 1);

  // Setting qty to 0 drops the line entirely.
  cart = cartSetQty(cart, "prod2", 0);
  assert.equal(cartItemCount(cart), 0);
});

test("nativeCartBadge: hidden when the cart is empty", () => {
  assert.deepEqual(nativeCartBadge(0), { hidden: true, label: "0" });
});

test("nativeCartBadge: visible with the exact count", () => {
  assert.deepEqual(nativeCartBadge(1), { hidden: false, label: "1" });
  assert.deepEqual(nativeCartBadge(42), { hidden: false, label: "42" });
});

test("nativeCartBadge: shows 99 at the boundary and 99+ beyond it", () => {
  assert.equal(nativeCartBadge(99).label, "99");
  assert.equal(nativeCartBadge(100).label, "99+");
  assert.equal(nativeCartBadge(250).label, "99+");
});

test("classicCartBadge: undefined (hidden) when empty", () => {
  assert.equal(classicCartBadge(0), undefined);
});

test("classicCartBadge: returns the numeric count when non-empty", () => {
  assert.equal(classicCartBadge(1), 1);
  assert.equal(classicCartBadge(7), 7);
  assert.equal(classicCartBadge(120), 120);
});
