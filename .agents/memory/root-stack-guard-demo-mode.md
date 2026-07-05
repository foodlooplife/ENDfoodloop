---
name: Root stack guard must admit demoMode
description: app/_layout.tsx Stack.Protected guards gate on more than isSignedIn; demoMode is a valid client-only auth state
---

The root `RootLayoutNav` in `app/_layout.tsx` gates its two `Stack.Protected`
groups — the `(auth)` group and the main app group — on a single `authed`
boolean. That boolean must be `!!isSignedIn || demoMode`, not `isSignedIn`
alone.

**Why:** The demo button ("Demo-Konto ansehen") intentionally supports a
client-only path with no real Clerk session: when `EXPO_PUBLIC_DEMO_EMAIL` /
`EXPO_PUBLIC_DEMO_PASSWORD` aren't configured (the default/expected state),
`handleDemo` in `app/(auth)/index.tsx` calls `setDemoMode(true)` then
`router.replace("/")` without ever creating a Clerk session. If the stack
guard only checks `isSignedIn`, that visitor is bounced straight back to the
`(auth)` group — the "Demo-Modus aktiv" banner shows but the user never
actually leaves the login screen.

**How to apply:** Any time you touch the `Stack.Protected` guards in
`app/_layout.tsx`, re-derive the "is this visitor allowed into the main
app" condition from both `isSignedIn` (real Clerk auth) and `demoMode`
(FoodLoopContext client state) — never from `isSignedIn` in isolation. If a
future feature adds another client-only "logged in enough" state, fold it
into the same `authed` derivation rather than adding parallel ad hoc checks.
