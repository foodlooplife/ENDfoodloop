---
name: Onboarding HealthProfile is context-only
description: The multi-step onboarding HealthProfile must stay defaults/context and never influence the deterministic Biological Score.
---

The extensive onboarding captures a structured `HealthProfile` (body, activity,
nutrition, training, recovery, mind, work, goal priorities). It is persisted in
`FoodLoopContext` and used only as **defaults/context** — for personalizing
recommendations, coach tone, planner targets, etc.

**Rule:** never wire `healthProfile` into `computeScore` / the score engine.
The Biological Score stays sourced exclusively from `DayMetrics` history + the
action feedback loop. Profile inputs (height, goals, diet style…) must not change
the score for identical metrics.

**Why:** the score's credibility is its determinism (replit.md "Score is
genuinely deterministic"). Letting subjective onboarding answers move it would
break that contract and make the number non-reproducible across reloads.

**How to apply:** when adding profile-driven features, read `healthProfile` to
adjust *recommendations/UI/targets* only. If you ever need profile data near the
score, route it through the existing recommendation/plan layer, not the engine.
New persisted profile fields need a `mergeHealthProfile` default so returning
users don't get `undefined`.
