---
name: Reduced Motion is a load-time snapshot in Reanimated
description: react-native-reanimated's useReducedMotion() is captured once at module load (native _REANIMATED_IS_REDUCED_MOTION / web matchMedia), not reactive — matters for verifying accessibility toggles.
---

# Reduced Motion is a load-time snapshot in Reanimated

`useReducedMotion()` (react-native-reanimated v4) does NOT subscribe to live OS/browser
accessibility changes. It reads the reduced-motion preference exactly once when the JS module
loads (`IS_REDUCED_MOTION_ENABLED_IN_SYSTEM` computed at import time) and returns that cached
value for the lifetime of the JS bundle. On native this comes from `global._REANIMATED_IS_REDUCED_MOTION`;
on web from `window.matchMedia('(prefers-reduced-motion: reduce)').matches`. Reanimated's own
JSDoc says so explicitly: "Changing the reduced motion system setting doesn't cause your
components to rerender."

**Why:** discovered while verifying FoodLoop's Today-screen count-up score animation
(`useCountUp` in `app/(tabs)/index.tsx`) and the `FadeInUp` entrance animations on
`MiniInsightCard`/`DiscoveryCard`. The app-side gating logic was already correct
(`reduceMotion ? snap/no-entering : animate`), so any e2e verification must set the
OS/browser reduced-motion preference **before the app's first load** (e.g. Playwright
`context.emulateMedia({ reducedMotion: 'reduce' })` prior to `page.goto`, or toggling iOS
Accessibility settings before launching/relaunching the app) — toggling it while the app is
already running will not change behavior until the JS bundle reloads.

**How to apply:** when asked to verify reduced-motion behavior for this app, don't try to
toggle mid-session; verify via source-level gating (`reduceMotion` flag threading) plus a
fresh-load e2e test. Note the FoodLoop demo path requires clicking through a 6-step onboarding
wizard before reaching the Today tab, which alone can burn the ~600s e2e budget — keep such a
test extremely tight (skip verbose assertions, use direct selectors) or rely on code review +
typecheck instead of a live e2e run.
