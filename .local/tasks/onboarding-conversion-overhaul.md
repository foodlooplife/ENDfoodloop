# Onboarding Conversion Overhaul

## What & Why
Replace the current 13-step medical-questionnaire-style onboarding (`app/onboarding.tsx`) with a short, high-conversion flow (6–8 screens, ~60–90 seconds) that leads with value and personality before asking for data. The core principle: show what FoodLoop is and why it matters first, capture email early, understand life context (not workout minutes), infer a rough goal/problem, offer data-source connect as skippable, and generate a first "loop" the user can act on immediately — landing on Today, never on pricing/paywall/profile.

## Done looks like
- New user flow: Hero (what FoodLoop is) → Benefits (3 bullets) → Name/Email/Age/Height/Weight (email required, height/weight/gender skippable) → Life situation (daily activity pattern, available time/day, life-context tags) → "What feels hardest" (multi-select problems) → "What to improve first" (goal direction) → Connect data sources (skippable, mocked/real where already supported) → "Your first loop is ready" summary (primary focus, first action, confidence note) → lands on Today.
- No pricing, paywall, subscription tier selection, or intro video anywhere in this flow. Existing plan/tier selection and privacy-consent screens move to a later point in the app (e.g. reachable from Profile/Settings or a post-Today prompt), not blocking the initial 60–90s path.
- Every screen has one primary decision, a short headline/subheadline, calm Apple-style visuals (four pillars flowing into a core), and honors `useReducedMotion` / monochrome (scoped color exceptions only where already sanctioned).
- Skipping is always available except for email; skipped fields show a positive, low-pressure microcopy instead of an error.
- Data collected (life context, problems, goal direction, skipped fields) feeds a real "initial focus" derivation used to render the closing screen and to bias the very first daily plan/recommendations — not just cosmetic copy.
- After the closing screen, the user lands on the existing Today tab (unchanged navigation), which already shows a first score/plan; no new Today redesign is required unless a field it needs is missing.
- Existing detailed health/body/nutrition/training/sleep/mind/rhythm/privacy-consent data collection is preserved but deferred — reachable progressively later (e.g. profile completion prompts), not deleted. Existing users who already completed onboarding are unaffected (no re-onboarding forced).
- Full workspace typecheck and the Expo Metro bundle both pass; existing pillarEngines/score tests remain green (no scoring logic forked).

## Out of scope
- The 15-second daily check-in feature after Today (separate concern; only wire it in if trivially already present, otherwise note as future work).
- Any backend `onboarding_progress`/`life_context`/`user_problems` server tables — this is a local, AsyncStorage-persisted flow like today, extending the existing `HealthProfile`/`UserProfile` shapes in-app; no new API endpoints or schema unless something is truly required for cross-device resume (out of scope here).
- Redesigning Today itself — only ensure it renders sensibly with the new (possibly sparser) initial profile data.
- New wearable integrations beyond what already exists in the current Data Sources step.

## Steps
1. **Flow restructuring** — Rebuild the onboarding step sequence per the new order (Hero, Benefits, Basic+Email, Life Situation, Problems, Goal Direction, Data Sources, First Loop Summary), removing the intro video, tier/pricing selection, and heavy medical/body/nutrition/training/sleep/rhythm/privacy screens from this initial path.
2. **New/updated data captured** — Add life-situation tags (daily pattern, available time/day, life-context descriptor) and problem selection (multi-select) as new lightweight fields on the existing profile/health-profile model with sensible defaults, without breaking existing `HealthProfile` consumers (score engine, pillar engines, recommendations must not be forced to change their contracts).
3. **Initial focus derivation** — Implement a small deterministic mapping (life context + problems + goal direction → primary focus text, first action, confidence level) used only for onboarding's closing screen and to seed initial recommendation weighting, consistent with the existing deterministic-scoring architecture (no LLM, no new scoring fork).
4. **Deferred screens relocation** — Move the existing detailed body/nutrition/training/sleep/mind/rhythm/privacy-consent/tier-selection screens to a reachable-later entry point (e.g. a "complete your profile" flow from Profile/Settings), preserving their current logic and defaults so nothing regresses for users who do fill them in later.
5. **Visual & copy pass** — Apply the specified calm Apple-style visuals (pillars flowing into a core, subtle progress, micro-interactions) and the given English copy tone across all new/kept screens, matching existing monochrome + Reanimated/SVG conventions.
6. **Verification** — Confirm new users complete the shortened flow and land on Today with a coherent first score/plan; confirm existing onboarded users are unaffected; run full typecheck and Metro bundle verification.

## Architectural constraints
- Score remains fully deterministic (`lib/scoreEngine.ts` / pillar engines untouched in their contracts); onboarding-derived context may only bias which recommendations/weights are surfaced, never bypass or reimplement scoring.
- Strictly monochrome; no new color tokens outside already-sanctioned scoped exceptions.
- Reanimated/SVG/Gradient/Blur only for motion; respect `useReducedMotion`.
- Do not remove data the rest of the app depends on (e.g. consent flags, tier selection) — relocate, don't delete.
- Persistence stays AsyncStorage-based via `FoodLoopContext`, consistent with current architecture; no backend schema changes for onboarding progress.

## Relevant files
- `artifacts/health-coach/app/onboarding.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/onboardingData.ts`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/health-coach/components/onboarding/parts.tsx`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/dailyPlan.ts`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/(tabs)/_layout.tsx`
