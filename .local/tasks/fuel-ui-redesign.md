# Fuel Section UI Redesign

## What & Why
Overhaul the Fuel pillar detail screen to match the high-fidelity mockup: a premium black hero score card, cleaner tab structure (Track → Plan → Insights → Verlauf), smooth animated tab transitions, and concrete actionable content in every tab. The current screen has all the data but lacks the Apple Health–style visual polish and UX clarity shown in the reference.

## Done looks like
- Opening the Fuel pillar shows a large black hero card with animated score count-up to 76, an animated progress bar, STATUS HEUTE section, "HEUTE PRIORISIEREN" (Protein & Hydration, concrete gap) and "GRÖSSTES POTENZIAL" (Meal Timing, score 64, explanatory text) insight cards
- Header row: `← Zurück` pill on the left, "Fuel" centered, share icon on the right (no separate row)
- Four tabs in order: **Track** (default), **Plan**, **Insights**, **Verlauf** — clean underline style, black active, gray inactive; animated sliding underline on switch
- Tab content fades out/in with subtle vertical lift (~300 ms); staggered card entrance inside new tab
- **Track tab**: three equal-weight logging buttons (Foto / Barcode / Suche); always-expanded macro summary card (Kalorien, Protein, KH, Fett with goal tick marks on progress bars); horizontal "Zuletzt verwendet" quick-add pills; top edge of Mikronährstoffe card peeking below to imply scroll
- **Plan tab**: "Dein Fuel Plan für heute" header, three time-block cards (Morgen / Mittag / Abend each with concrete tip), "Warum dieser Plan?" explanation card, "Plan anpassen" button
- **Insights tab**: "Was deinen Fuel Score heute beeinflusst" header, three driver cards (Protein +12, Meal Timing −8, Hydration +6) with colored delta badges (monochrome: positive = dark, negative = light/outlined per existing palette), "7-Tage-Trend" placeholder chart card
- **Verlauf tab**: "Fuel Verlauf" header, list of Heute 76 / Gestern 72 / Montag 68 with inline horizontal score bars; minimal, no extra chrome
- All animations respect `useReducedMotion`; strictly monochrome (no color tints outside the existing g1–g7 palette)

## Out of scope
- Changes to the score engine or data model
- The other three pillars (Move, Recover, Mind)
- Backend / API changes
- Any screen other than the Fuel pillar detail (`pillar/[key].tsx` when key === "fuel")

## Steps
1. **Hero card rebuild** — Replace the existing Fuel hero header with a large black rounded card (`g1` background). Animate the score from 0 → actual value on mount using Reanimated shared values. Animate the progress bar width from 0 → score %. Add STATUS HEUTE label + headline + description text below the bar. Ensure `useReducedMotion` snaps to final values instantly.

2. **Insight cards inside hero** — Add two tappable sub-cards inside the hero card: (A) "HEUTE PRIORISIEREN" with title, concrete gap subtext, and arrow; (B) "GRÖSSTES POTENZIAL" with title, score number, small progress bar, and explanation text. Wire A's onPress to navigate to the Track tab; B's onPress navigates to Insights tab.

3. **Tab bar redesign** — Replace the existing pill/button tabs with a clean underline tab bar in order: Track, Plan, Insights, Verlauf. Use an Animated.View underline that slides horizontally to the active tab via `withTiming`. Active label is black/bold, inactive is `g4`.

4. **Animated tab transitions** — Wrap each tab content pane in an entrance animation: fade-in + translateY from +8 → 0 on enter, fade-out + translateY to -8 on exit, ~300 ms `Easing.bezier(0.25, 0.1, 0.25, 1)`. Cards within the new pane appear with 40 ms stagger. Respect `useReducedMotion`.

5. **Track tab content** — Rebuild the Track tab to show: three equal-size logging buttons (Foto primary black, Barcode and Suche same visual weight but outlined style to maintain hierarchy); always-visible macro summary card with four `ProgressBar` rows (Kalorien/Protein/KH/Fett, each with gray track, dark fill, rounded ends, small goal tick at target); horizontal `ScrollView` of "+ Hähnchenbrust / + Skyr mit Beeren / + Kaffee" quick-add pills under "Zuletzt verwendet"; bottom peek of a Mikronährstoffe card.

6. **Plan tab content** — Build the Plan tab with a header card ("Dein Fuel Plan für heute" + subtext), three `TimeBlockCard` rows for Morgen / Mittag / Abend each showing an icon, title, and one-line tip; a "Warum dieser Plan?" card with explanatory text; a ghost-style "Plan anpassen" button at the bottom.

7. **Insights tab content** — Build the Insights tab with a header card, three `DriverImpactCard` components (label, impact delta, short explanation), and a minimal "7-Tage-Trend" placeholder chart card using react-native-svg (a simple 7-point polyline over a gray grid).

8. **Verlauf tab content** — Build the Verlauf tab with a "Fuel Verlauf" header and a flat list of day rows (Heute / Gestern / Montag), each showing the date label, score number, and a short horizontal filled bar proportional to the score. Derive data from the existing `fuelHistory` from `FoodLoopContext`.

9. **Typecheck & cleanup** — Run `pnpm --filter @workspace/health-coach run typecheck` to confirm no regressions. Remove any dead code left from the old Fuel header structure.

## Relevant files
- `artifacts/health-coach/app/pillar/[key].tsx`
- `artifacts/health-coach/constants/colors.ts`
- `artifacts/health-coach/hooks/useColors.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/lib/scoreEngine.ts`
- `attached_assets/image_1782997964337.png`
