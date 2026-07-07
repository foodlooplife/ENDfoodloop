# Autopilot & Smart Alarm

## What & Why
Autopilot proposes habit changes but doesn't remind users at the right time of day, doesn't show how much it moved the score, and can slip unconfirmed suggestions through a day rollover. The Smart-Alarm wake-window feature exists as a placeholder and has never been wired to real data.

## Done looks like
- **Timed Autopilot reminders (#121):** each Autopilot proposal carries a preferred notification time (morning / pre-workout / evening); when the user confirms a proposal, a local push notification is scheduled for that window using expo-notifications; cancelable from the Autopilot screen.
- **Score impact display (#122):** the Autopilot screen shows a "Diese Woche: +X Punkte durch Autopilot" row derived from comparing the score of days where the user followed an Autopilot suggestion vs. days they didn't; deterministic, reads from persisted decision log.
- **Day-rollover confirmation guard (#123):** at midnight, any unconfirmed Autopilot proposal is automatically expired (not silently converted to confirmed); a regression test runs a day-rollover against a pending proposal and asserts it ends up in the `expired` state, not `confirmed`.
- **Real Smart-Alarm wake window (#47):** the Smart-Alarm screen reads the user's `sleepConsistency` and `hrv` trend from the last 7 days, computes a recommended wake window (±15 min of their natural wake time), and renders it instead of a static placeholder; deterministic, no LLM.
- `pnpm --filter @workspace/health-coach run typecheck` passes.

## Out of scope
- Background location or HealthKit polling for wake-time detection.
- Changes to the Autopilot proposal generation algorithm.

## Steps
1. **Timed Autopilot push notifications (#121)** — map proposal type to a preferred time window; on user confirmation, schedule a repeating local notification via expo-notifications; surface a "Erinnerung aktiv" badge on confirmed proposals.
2. **Score impact row (#122)** — add a `computeAutopilotImpact(decisions, history)` pure function that diffs followed vs. ignored days; render the result on the Autopilot screen header.
3. **Day-rollover guard + test (#123)** — run the rollover check at day boundary; mark pending proposals as `expired`; regression test confirms the state transition.
4. **Smart-Alarm real computation (#47)** — replace the placeholder with a `computeWakeWindow(history)` function using `sleepConsistency` and `hrv` trend; render the recommended window with a ±15 min range indicator.

## Relevant files
- `artifacts/health-coach/lib/autopilot.ts`
- `artifacts/health-coach/lib/autopilot.test.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
