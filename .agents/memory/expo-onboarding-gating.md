---
name: Expo onboarding gating
description: How FoodLoop gates the app behind onboarding without redirect races on hydration.
---

# Onboarding gating (expo-router + AsyncStorage)

Pattern used in `artifacts/health-coach`: a persisted `onboarded` flag plus a
`hydrated` flag in `FoodLoopContext` gate the whole tab group.

**Rule:** in `app/(tabs)/_layout.tsx`, `if (!hydrated) return null;` BEFORE
`if (!onboarded) return <Redirect href="/onboarding" />;`. The onboarding screen
itself does the inverse (`if (hydrated && onboarded) return <Redirect href="/(tabs)" />`)
so deep-links can't revisit it.

**Why:** AsyncStorage hydration is async. Without the `hydrated` guard the layout
renders with `onboarded=false` on the very first frame and redirects an
already-onboarded user to onboarding before storage is read (a redirect race /
flash). Context hydration must set `hydrated` in `.finally()` so it flips true
even if the read throws.

**How to apply:** any gate that depends on persisted state needs a separate
"have we loaded persisted state yet?" flag; never branch on the persisted value
alone during the first render.
