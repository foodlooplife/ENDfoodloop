# Today Screen: Plan Items, Life Score Glance & UX Polish

## What & Why
The Today screen is FoodLoop's daily home, but several key surfaces are missing or broken: plan items can't be checked off, the Life Score breakdown is hidden inside the score tab, the Quick Loop FAB clips under the tab bar on small devices, prevention offers and earned points are not surfaced, and the Pillar cards always navigate away instead of offering a quick inline peek.

## Done looks like
- **Mark plan items done (#109):** each daily plan item has a checkmark; tapping it marks it complete, triggers `applyActionsToDay` for the corresponding action metric effect, and the Biological Score visibly responds (animated score badge).
- **Daily plan score-band correctness (#110):** the plan reads correctly (right action count, right difficulty labels) across all five score bands (< 40, 40–55, 55–70, 70–85, > 85); regression tests cover all bands.
- **Life Score glance on Today (#103):** the Today header area shows a compact Life Score row (Biological + 3 sub-scores as small pills) so users don't have to tap into the score tab.
- **Prevention offers (#68):** when the `loopMatch` engine has prevention-category matches for today, a horizontal scroll strip of compact offer cards appears on Today below the Quick Loop section.
- **Earned points on Today (#85):** the Today AI-Coach card shows the user's current reward points balance and a "du hast X Punkte" mini-line so users notice the reward system without visiting the Shop tab.
- **Quick Loop scrollable + FAB safe area (#127, #129):** the Quick Loop action sheet is scrollable (all 12 actions reachable on 375 pt screens); the FAB uses `useSafeAreaInsets` so it never overlaps the iOS tab bar.
- **Pillar card inline preview (#128):** tapping a Pillar card expands an inline preview panel (score, top metric, today's top action) dismissible with another tap; still navigates fully on the "Mehr" CTA.
- **Feedback nudge (#24, #25):** after the 5th session in a week, a dismissible bottom banner asks for App Store feedback; the user can dismiss once and it doesn't reappear for 14 days; state is persisted.
- `pnpm --filter @workspace/health-coach run typecheck` passes.

## Out of scope
- Rehab Coach card (delivered in Rehab task).
- Active Coach role badge (delivered in merged Coach Presence task).

## Steps
1. **Plan item check-off + score feedback (#109, #110)** — wire `applyActionsToDay` to each plan item's done-tap; animate the score badge; add regression tests covering all 5 score bands.
2. **Life Score compact row (#103)** — add a `LifeScoreGlance` component to the Today header showing biological + 3 sub-scores as pills; reads from `lifeScore.ts`.
3. **Prevention offers strip (#68)** — render a horizontal `PreventionOfferStrip` on Today when `loopMatch` returns prevention-category matches; tapping opens the partner profile.
4. **Reward points mini-line + Quick Loop layout fixes (#85, #127, #129)** — add points display to the AI-Coach card; make the Quick Loop sheet scrollable; add `useSafeAreaInsets` bottom padding to the FAB.
5. **Pillar inline preview (#128)** — expand Pillar cards to an inline accordion on tap (top metric + action CTA); "Mehr" still navigates to the full pillar screen.
6. **Feedback nudge (#24, #25)** — session-count tracking (persisted), dismissible banner after 5th session, 14-day re-show suppression.

## Relevant files
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/lib/dailyPlan.ts`
- `artifacts/health-coach/lib/lifeScore.ts`
- `artifacts/health-coach/lib/loopMatch.ts`
- `artifacts/health-coach/lib/rewardsEngine.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
