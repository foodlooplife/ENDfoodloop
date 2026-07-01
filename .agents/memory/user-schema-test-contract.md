---
name: User schema expansion test contract
description: How to keep tests green when adding new columns to the User DB schema
---

When you add new columns to `lib/db/src/schema/users.ts`, the Drizzle-inferred `User` type grows. Every test file that builds a mock user object must be updated.

**Files to check (grep for `trialEndsAt` or `isDemoAccount` to find all fixtures):**
- `artifacts/api-server/src/lib/billing.test.ts` — multiple factory functions
- `artifacts/api-server/src/lib/__tests__/billing-expiry.test.ts`
- `artifacts/api-server/src/lib/__tests__/billing-webhook.test.ts`
- `artifacts/api-server/src/lib/__tests__/stripe-webhook-deletion.test.ts`
- `artifacts/api-server/src/routes/__tests__/premium-gate.test.ts`
- `artifacts/api-server/src/routes/__tests__/consent-privacy-rules.test.ts` (buildApp inline object — also needs non-new fields like clerkUserId)

**Pattern:** Add `newColumn: null` (or appropriate default) after `trialEndsAt` in every factory. For factories with `...overrides`, add before the spread so overrides can still win.

**FoodLoopContext side:** Any new state field that is persisted to AsyncStorage must also be added to the `Persisted` interface (around line 527 of `FoodLoopContext.tsx`).

**Analytics side:** Any new analytics event added to `AnalyticsEventMap` in `lib/analytics.ts` must also be added to the `catalogSamples` object in `lib/analytics.test.ts` or the exhaust-check test fails.

**Why:** TypeScript requires the object literal to match the full User shape. Because TS intersects (not widens) type casts like `req as T & { dbUser: unknown }`, the cast doesn't help — you must add the fields to the literal itself.
