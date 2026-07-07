# Home Screen Redesign — Health Control Center

## What & Why
Rebuild the FoodLoop Today screen into a premium "Health Control Center" that answers three questions in under 3 seconds: How is my body today? What is my most important action? How do I quickly log or start something? The current screen has all the right data but its layout and interactions are not yet Apple-quality. This task delivers a visually striking, calm, monochrome redesign with a new hero hierarchy, a Quick Loop floating action button, and a redesigned AI Coach card — while keeping every existing engine and score calculation untouched.

## Done looks like
- Opening the app shows a greeting header (time-of-day salutation + user name) and a large cinematic Life Score orb with a one-line verdict and a "vs. gestern" delta badge
- A **Next Best Action** card sits directly below the hero — one sentence, one "Jetzt starten" CTA, links to the relevant pillar/protocol
- A floating **Quick Loop** pill button (bottom-center) is always visible while scrolling; tapping it opens a spring-animated bottom sheet with 12 grouped quick-action rows (Talk to Coach · Log Food · Start Workout · Log Water · Breathwork · Recovery Check · Scan Barcode · Add Weight · Sleep Routine · Digital Recovery Mode · Book Session · Daily Check-in); each row navigates to the existing screen for that action
- The **AI Coach card** shows a context-sensitive prompt (different copy for low recovery vs. low fuel vs. evening), with two tappable CTAs: "Sprechen" (placeholder, links to coach tab) and "Chatten" (links to coach tab with intent=ask)
- **Four Pillar micro-cards** in a 2×2 grid each show: pillar name · score · one-line status · a small Sparkline trend; tapping navigates to the pillar screen
- **Today Timeline** (Tagesablauf) is rendered as a minimal vertical list with time, icon, label and a route — reusing the existing `scheduleRows` from `buildDailyOperatingPlan`
- A slim **Connect / Shop / Rewards teaser** row sits below the timeline (top partner recommendation · top shop product · current reward points balance); each chip opens the respective screen
- All animations use Reanimated 4 + react-native-svg only; Quick Loop sheet uses spring config for enter/exit; Score orb count-up and ring sweep are preserved; pillar cards slide-fade in on mount
- Design is strictly monochrome (g1–g7 palette), light surface only — no hue, no dark mode
- Existing `OperatingPlan.tsx` is preserved as-is and remains accessible by tapping "Vollständiger Plan" inside the screen, but is no longer the primary focal point of Today

## Out of scope
- Voice AI Coach (planned separately)
- Any new data sources, sensors, or API calls — all data comes from existing context
- Changes to score engines, pillar engines, or demo data
- "Digital Recovery Mode" app-blocking logic (the quick action only navigates to the Recover pillar for now with a placeholder screen link)
- Barcode scanning implementation (the Scan Barcode action opens the existing food-search placeholder)
- Dark mode

## Steps

1. **Extract and refactor the Today screen layout** — Break `app/(tabs)/index.tsx` into the new section order: `GreetingHeader` → `LifeScoreHero` → `NextBestActionCard` → `PillarGrid` → `AICoachCard` → `TodayTimeline` (reuse `scheduleRows`) → `ConnectShopRewardsTeaser`. Move the full `OperatingPlan` below a "Vollständiger Plan" expand chevron so it is accessible but not the primary layout block. Keep all existing data hooks (`useFoodLoopContext`, `useMemo` for `buildDailyOperatingPlan`) in place.

2. **Build `GreetingHeader` component** — Time-of-day greeting (Guten Morgen/Nachmittag/Abend) in large weight, user name, and a one-line contextual health-status sub-line derived from the limiting pillar verdict. Logo mark + date/time eyebrow stays as today.

3. **Upgrade `LifeScoreHero`** — Wrap the existing `ScoreRing` (VolumetricScoreOrb) in a new hero container. Add a prominent "vs. gestern" delta badge (monochrome pill, + or − with arrow). Add a single-sentence verdict beneath the orb using the existing `scoreVerdict` string. Ensure the orb count-up animation still runs on mount.

4. **Build `NextBestActionCard`** — Derives its content from `dailyPlan.pillarRows[0]` (highest-priority recommendation). Shows: label · one-sentence reason · "Jetzt starten" button that navigates to the plan row's `route`. Card uses `Card` from `components/ui.tsx` with a slightly elevated shadow style (monochrome).

5. **Build `PillarGrid` (2×2)** — Four cards, each containing: pillar icon (Feather) · name · score · `StatusPill` · `Sparkline` (last 7 days from `buildScoreSeries`). Tap navigates to `/pillar/[key]`. Cards slide-fade in with a staggered Reanimated enter animation (50 ms per card).

6. **Build `AICoachCard`** — Context-sensitive copy: detect whether recovery is limiting pillar, fuel is low, or current hour ≥ 20 to pick the right copy variant (3 variants). "Sprechen" chip navigates to `/coach`; "Chatten" chip navigates to `/coach?intent=ask`. Placeholder mic icon is shown but disabled (tapping shows a "Coming soon" toast until the Voice Coach task is merged).

7. **Build `QuickLoopButton` + `QuickLoopSheet`** — A rounded pill FAB (`Quick Loop` label + `+` icon) pinned with `position: absolute` at bottom-center inside a `KeyboardAvoidingView`-safe wrapper. Tapping triggers a `useSharedValue` opacity/translateY spring into a bottom sheet (`Modal` with transparent background + blur). Sheet lists 12 actions in three groups (Top / Health / Lifestyle) using `FlatList`. Each row has a Feather icon + German label + right chevron; tapping closes the sheet and calls `router.push(route)`. Sheet dismisses on swipe-down (pan gesture with Reanimated) or backdrop tap.

8. **Build `ConnectShopRewardsTeaser`** — A single horizontal scrollable chip row. First chip: top `loopMatch`-ranked partner name + "Buchen" → `/partner/[id]`; second chip: top evidence-tier shop product → `/shop`; third chip: reward points balance → `/rewards`. Each chip is a small monochrome rounded badge with label.

9. **Wire `TodayTimeline`** — Replace the existing `PlanTimeline` with a simplified vertical list using `scheduleRows` from `buildDailyOperatingPlan`. Each row: time label (g5) · Feather icon · label (g1) · right-chevron tap → `route`. No checkboxes — this is a view-only timeline.

10. **Polish and consistency pass** — Verify all g1–g7 tokens are used correctly (no hardcoded hex). Ensure `tapFeedback()` haptics fire on all CTAs. Run `pnpm --filter @workspace/health-coach run typecheck` and resolve any errors. Remove any color leaks.

## Relevant files
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/components/OperatingPlan.tsx`
- `artifacts/health-coach/components/ScoreRing.tsx`
- `artifacts/health-coach/components/ui.tsx`
- `artifacts/health-coach/components/pillars/parts.tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/hooks/useColors.ts`
- `artifacts/health-coach/lib/dailyPlan.ts`
- `artifacts/health-coach/lib/loopMatch.ts`
- `artifacts/health-coach/lib/rewardsEngine.ts`
- `artifacts/health-coach/lib/scoreEngine.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/components/Logo.tsx`
