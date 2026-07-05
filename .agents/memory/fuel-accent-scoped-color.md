---
name: Fuel pillar scoped color exception
description: How the calorie/macro screens got a colorful redesign inside a strictly-monochrome app
---

The Fuel pillar (Home calorie/fuel card + photo-scan flow) is a second sanctioned
colorful exception, alongside the Connect studio-booking screens and the Digital
Twin hologram body. Pattern: a new local constant file (`constants/fuelAccent.ts`,
mirrors `constants/connectAccent.ts`) holds macro colors (carbs orange, fat purple,
protein green) plus scan/camera tones — `colors.ts` stays fully grayscale.

**Why:** the reference redesign needed real macro-color coding (progress ring,
macro bars, CTA) that a monochrome palette can't express, but the rest of the app
(nav, other pillars, rest of Home) must stay strictly black/white per project
identity.

**How to apply:**
- New colorful UI lives in new components (e.g. `FuelCalorieCard.tsx`) or is
  threaded into existing ones via an optional `accentColor` prop that defaults to
  the neutral `c.ink` (see `MacroGoalRow` in `FuelDetailScreen.tsx`) — never hardcode
  the accent as the only path, so non-Fuel callers stay monochrome by default.
- Score/macro/photo-recognition computation (`scoreEngine.ts`, `pillarEngines.ts`,
  `fuelPlanner.ts`) is visualization-only consumed here; never modify it to add
  color-driven logic.
- Real stock photos (via image-search, not AI-generated) were used for the header/meal
  thumbnails, stored under `assets/images/fuel/`.
