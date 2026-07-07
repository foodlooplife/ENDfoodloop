# Training: Custom Workouts, Live Tracking & Templates

## What & Why
The Move pillar generates a daily workout plan but users can't build their own, can't adjust sets/reps mid-session, lose progress if the app closes, and can't save or reuse favourite sessions. This task delivers the full self-directed training loop.

## Done looks like
- **Adjust sets/reps/load live (#44):** during an active workout session, each set row has +/- controls for reps and load; changes persist to the session before scoring.
- **Custom workout builder (#45):** a "Eigenes Workout" flow lets users add exercises from a searchable list, set target sets/reps/load, name the workout, and start it.
- **Session persistence through force-quit (#48):** active session state (elapsed time, completed sets) is written to AsyncStorage after every set completion so a cold restart resumes cleanly.
- **End-to-end training test (#49):** a regression test builds a run session and a strength session, applies them through `applyActionsToDay`, and asserts training load, steps, active minutes, and mobility minutes accumulate correctly; also confirms weekly load sums across 7 days.
- **Weekly load accumulation test (#39):** confirms that a heavy training week (7 days of varied sessions) sums load correctly across days without double-counting or off-by-one errors.
- **Saved workout templates (#50):** users can save any completed or custom workout as a template, edit it later, and re-use it with one tap (deep-copied so editing a template doesn't alter past sessions).
- `pnpm --filter @workspace/health-coach run typecheck` passes.

## Out of scope
- AI-generated workout plan changes (score engine is untouched).
- Live GPS run tracking (already merged in #469).
- Wearable heart-rate display during workout.

## Steps
1. **Live set adjustment (#44)** — add per-set +/- controls to the active workout screen; write updated sets back to session state and persist to AsyncStorage.
2. **Session crash recovery (#48)** — write session state to AsyncStorage after every set and on every timer tick; on launch, check for a stale in-progress session and offer to resume or discard.
3. **Custom workout builder (#45)** — build the exercise-picker flow (searchable list from the existing exercise library), session builder UI, and start-session integration; sessions use the same `WorkoutSession` type so scoring is automatic.
4. **Saved templates (#50)** — add `savedWorkoutTemplates` to context (persisted), allow saving from any completed session or custom build, show a templates list, and deep-copy on re-use.
5. **Regression tests (#39, #49)** — tests cover weekly load accumulation across 7 days, run+workout `applyActionsToDay` accumulation, and session persistence round-trip.

## Relevant files
- `artifacts/health-coach/lib/feedbackLoop.ts`
- `artifacts/health-coach/lib/feedbackLoop.test.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/pillars.tsx`
