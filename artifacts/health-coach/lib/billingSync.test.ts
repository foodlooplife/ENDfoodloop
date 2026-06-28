// Regression tests for the post-billing-browser decision logic.
//
// These guard the split in app/membership.tsx (openInBrowser): after the
// checkout / customer-portal browser session closes we must run the
// direct-Stripe sync ONLY when the browser reported "success", and otherwise
// just refresh from cache. Getting this wrong either:
//   - syncs on every dismiss/cancel (wasted Stripe call on every open), or
//   - skips the sync after a real change (the plan hero shows stale data).
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import { billingActionForResult } from "./billingSync";

test("success result triggers the direct-Stripe sync", () => {
  assert.equal(billingActionForResult("success"), "sync");
});

test("cancel result only refreshes the cache (no sync)", () => {
  assert.equal(billingActionForResult("cancel"), "refresh");
});

test("dismiss result only refreshes the cache (no sync)", () => {
  assert.equal(billingActionForResult("dismiss"), "refresh");
});

test("an unexpected result type is treated as no-change (refresh only)", () => {
  assert.equal(billingActionForResult("locked"), "refresh");
  assert.equal(billingActionForResult(""), "refresh");
});

test("the two branches are mutually exclusive and independently reachable", () => {
  const sync = billingActionForResult("success");
  const refresh = billingActionForResult("dismiss");
  assert.notEqual(sync, refresh);
  // Only "success" maps to "sync"; everything else maps to "refresh".
  for (const t of ["cancel", "dismiss", "opened", "unknown"]) {
    assert.equal(billingActionForResult(t), "refresh");
  }
});
