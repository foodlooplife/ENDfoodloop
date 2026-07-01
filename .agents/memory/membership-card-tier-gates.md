---
name: MembershipCard & tier gates
description: Profile-tab tier display, score-trend gate, shop product gate — design constraints and gotchas.
---

## MembershipCard (profile.tsx)

Inserted after goal chips, before Privacy Center section. Self-contained component with its own `useColors()` and `useRouter()` — no prop drilling needed. Inverted black card for athlete/longevity/demo, light card for free. `entitlementStatus` already available in `ProfileScreen` via `useEntitlement()`.

**Why:** The original "Mitgliedschaft & Pläne" button was buried in "Demo & Mehr". The card is the main Task #796 visual deliverable.

## Score trend gate (score-detail.tsx)

`ScoreTrend` wrapped in `<UpgradeGate featureKey="score_trend_30d">` with a skeleton as teaser. Replaced the old `ScoreTrendNudge` (which was non-blocking) with the proper blocking gate.

**How to apply:** featureKey `score_trend_30d` requires `athlete`. `score_trend_90d` is also `athlete`. Free users see blurred skeleton + upgrade modal.

## Shop product gate (shop.tsx)

`handleOpenProduct(p)` replaces direct `setDetailProduct(p)` calls in both recommendations and catalog. Checks `p.tierAccess !== "free"` directly against `entitlementStatus === "free"` — **do NOT use `canAccessFeature(..., "shop_supplements")`** because `shop_supplements` has `requiredTier: null` and always returns true for all tiers.

**Why:** The FEATURE_MATRIX `shop_supplements` feature is intentionally free for everyone (it's the discovery layer). Premium gating must be done per-product via `p.tierAccess` field.

## RevenueCat integration status

`proposeIntegration('revenuecat')` is not available as a standard Replit integration. App gracefully falls back to Stripe-only mode via `isRevenueCatConfigured()` returning false when RC keys are absent. RC SDK is installed and ready; seed script at `scripts/src/seedRevenueCat.ts` can be run once RC keys are provisioned manually.
