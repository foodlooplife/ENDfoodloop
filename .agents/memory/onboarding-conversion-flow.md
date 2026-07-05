---
name: Short onboarding vs complete-profile split
description: How the FoodLoop first-run onboarding was split from a 13-step flow into a short flow + deferred profile screen.
---

`app/onboarding.tsx` is now Hero → steps[Benefits, BasicInfo+Email, LifeSituation, Problems, GoalDirection, DataSources] → Generating → Summary → always finishes with tier "free" and navigates straight to `/(tabs)` (Today). It never shows pricing/tier-selection, privacy-consent toggles, or the detailed body/nutrition/training/sleep/mind/rhythm steps.

Those deferred steps live in `app/complete-profile.tsx` (collapsible SectionCard sections), reachable later via a "Profil vervollständigen" entry point on the Profile tab. Tier selection links out to the existing `app/membership.tsx`; privacy consent links out to the existing consent toggles already on `app/(tabs)/profile.tsx` — neither was duplicated.

**Why:** conversion-focused onboarding needs to be ~60-90s; moving high-friction steps to a post-signup entry point (rather than deleting them) keeps them available without blocking activation.

**How to apply:** if asked to add a new onboarding step or a new profile-completion field, decide up front which bucket it belongs to — anything that can wait until after the user reaches Today belongs in `complete-profile.tsx`, not in `onboarding.tsx`.

Demo-mode activation (`handleStartDemo`) only sets local state (`setDemoMode`/`setDemoExpiresAt` with a locally-computed 30-day estimate) — it does NOT call any billing/demo API directly. The app-wide `useDemoSync()` hook (mounted in `app/_layout.tsx`) is what later reconciles the local estimate against the server-authoritative value via `GET /api/billing/demo` for signed-in users. Don't add a second demo-activation fetch inside onboarding; it's redundant and there's no confirmed POST endpoint for it.

**Life-context must bias weighting, not just copy.** `initialFocus.ts` treats goals/problems as primary/secondary signals and life-situation (goal-independent context like daily pattern/available time) as a tertiary fallback + confidence tie-break only — it never overrides an explicit goal or problem pillar. `FoodLoopContext`'s `preferenceProfile` folds life-situation pillars into `goalPillars` at the lowest priority so recommendation weighting actually shifts (not just the Summary copy), while goals/problems still win when present.

**Show confidence explicitly, don't just imply it.** The onboarding Summary must render `focus.confidence` as its own labeled element distinct from the score-card's `score.confidence` — code review flagged silently computing a confidence value that never reaches the user as a functional gap, not just a copy nicety.
