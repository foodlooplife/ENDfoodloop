---
name: Expo web e2e login path
description: How the Playwright testing subagent gets past FoodLoop's auth gate on web — demo button is a dead end, use programmatic Clerk auth.
---

# Expo web e2e login path

For e2e runs against the FoodLoop Expo web build, do NOT route the test through the auth screen's "Demo-Konto ansehen" button. Without `EXPO_PUBLIC_DEMO_EMAIL`/`EXPO_PUBLIC_DEMO_PASSWORD` it only sets `demoMode` (banner appears) but the main stack is gated by `Stack.Protected guard={!!isSignedIn}`, so `router.replace("/")` lands back on the auth screen — the test stalls.

**How to apply:**
- Call `runTest({ testClerkAuth: true, ... })` and use a `[Clerk Auth]` sign-in step with a fresh random email; never drive Clerk's own UI.
- A fresh signed-in user is redirected to the multi-step onboarding wizard (`app/(tabs)/_layout.tsx` redirects when `!onboarded`); the test plan must instruct completing it with defaults ("Weiter" through all steps) before reaching the tabs.
- Avoid full page reloads after login (launch overlay re-triggers); navigate in-app only.
- Toasts with an action stay only ~4.2s (`SHOW_MS_WITH_ACTION`); tell the tester to click the action pill immediately and skip screenshots in between.

**Why:** discovered while e2e-verifying the routine delete→Rückgängig flow; first run failed stuck on the auth screen with the demo banner showing.
