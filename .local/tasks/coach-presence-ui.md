# Coach Presence & Recommendation Explanations

## What & Why
The Coach is powerful but under-surfaced. Recommendations outside the shop have no "warum?" explanation, the active Coach persona is invisible outside the Coach tab, proactive day-guidance disappears once the user sends a message, and the rehab context the engine now knows has no entry point on Today. This task makes the Coach discoverable and closes the explanation loop everywhere a recommendation appears.

## Done looks like
- **Explain any recommendation (#26):** a "Coach fragen" deep-link on the partner profile and on recommended workouts/protocols opens the chat with a tailored explanation of why that partner/workout was recommended — reusing the existing shop deep-link pattern.
- **Active role is visible on Today (#108):** the Today AI-Coach card shows the current Coach mode (and offers a quick switch), so users always know who's advising them.
- **Proactive guidance persists through a session (#107):** the morning/pre-post-training/evening/weekly proactive entries no longer vanish after the first message — a lightweight dismissible "heute" banner (or a day/time-rollover refresh) keeps them available.
- **Rehab entry point on Today (#114):** when a rehab case is active, Today shows a compact rehab Coach card with the headline recommendation and a one-tap "Warum heute nur Mobility?" question.
- **Sub-score questions verifiably send (#100):** an automated UI test (testing/Playwright skill) opens the Coach screen, taps the dynamic sub-score suggestion, and confirms the correct message is sent and the reply addresses that sub-score.
- `pnpm --filter @workspace/health-coach run typecheck` passes.

## Out of scope
- The deterministic explanation logic and rehab/Life-Score awareness in the engine (delivered by the Coach Engine task this depends on).
- Voice and read-aloud controls.

## Steps
1. **Partner/workout "Coach fragen" deep-links (#26)** — add the explanation functions for partner and workout/protocol recommendations to the engine, and wire "Coach fragen" buttons on the partner profile and protocol screens that deep-link into the chat (extend the existing product deep-link handler in the Coach screen).
2. **Active role on Today + quick switch (#108)** — show the current Coach persona on the Today AI-Coach card with a quick switch.
3. **Persistent proactive entries (#107)** — keep the day-accompanying proactive entries visible after the chat has messages via a dismissible banner or a day/time-rollover refresh.
4. **Rehab Coach card on Today (#114)** — render a compact rehab Coach card on Today only when a rehab case is active, with the headline recommendation + a one-tap question.
5. **Sub-score send verification (#100)** — add the UI test confirming the sub-score suggestion sends and is answered correctly.

## Relevant files
- `artifacts/health-coach/app/(tabs)/coach.tsx`
- `artifacts/health-coach/app/(tabs)/index.tsx`
- `artifacts/health-coach/app/partner/[id].tsx`
- `artifacts/health-coach/app/protocol/[id].tsx`
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
