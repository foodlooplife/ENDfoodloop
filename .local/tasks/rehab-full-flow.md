# Rehab: Full User Flow — Demo, Logging, Progress & Guard

## What & Why
The rehab engine exists but users have no polished way to interact with it: there is no demo case to see it in action, no quick-log from Today, no visual progress indicator, and the rehab card can ghost-appear even when no case is active after a cold restart.

## Done looks like
- **Demo rehab case (#92):** on first app launch (or from a dev menu entry), a realistic pre-filled rehab case (e.g., "Knierehabilitation nach VKB-OP", phase 1 active, realistic metrics) is seeded so the feature is immediately understandable in demos and TestFlight.
- **Log rehab values from Today (#104):** when a rehab case is active, the Today screen's Rehab Coach card includes an inline quick-log row for the day's required metrics (pain score, range-of-motion, rep count) without navigating to a separate screen.
- **Visual rehab progress (#105):** the Rehab screen shows a horizontal phase timeline (Schutz → Mobilität → Kraft → Return-to-Sport) with the current phase highlighted and a progress bar within the phase; deterministic, reads only from `rehabEngine`.
- **Rehab card ghost guard (#106):** the Rehab card on Today is never rendered when no case is active, even after cold-start (check persisted `rehabCase` from context, not just in-memory state); a snapshot/regression test covers the no-case state across restart.
- `pnpm --filter @workspace/health-coach run typecheck` passes.

## Out of scope
- Rehab prescription from a clinician (B2B feature).
- Photo-based ROM measurement.
- Coach engine changes (covered by merged Coach Engine task).

## Steps
1. **Demo case seeder (#92)** — add a `seedDemoRehabCase()` function that inserts a realistic `RehabCase` into context on first launch (behind a dev/demo flag); the case has plausible history and is currently mid-phase-2.
2. **Today quick-log row (#104)** — extend the Rehab Coach card on Today with an inline form for the day's required metrics; on submit, dispatch the log action and update the current day's rehab data in context.
3. **Phase timeline visual (#105)** — build a `RehabTimeline` component showing phases as connected nodes with a progress fill; use only monochrome tokens; render on the Rehab detail screen.
4. **Ghost card guard + test (#106)** — gate the Rehab card rendering on a persisted `rehabCase !== null` check (not just a context-derived boolean); add a regression test that cold-simulates null `rehabCase` and asserts no Rehab card renders.

## Relevant files
- `artifacts/health-coach/lib/rehabEngine.ts`
- `artifacts/health-coach/lib/rehabEngine.test.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/rehab.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
