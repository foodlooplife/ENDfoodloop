# E2E: Routine löschen → „Rückgängig" stellt Karte + Fortschritt wieder her

Repeatable end-to-end scenario for the Playwright testing subagent (`runTest`).
Verifies that the Undo toast after routine deletion visibly restores the routine
mini-card **including today's step progress** ("x/y erledigt").

## How to run

Execute via the testing skill with programmatic Clerk auth:

```js
runTest({ testClerkAuth: true, defaultScreenWidth: 400, defaultScreenHeight: 874, testPlan: /* plan below */ })
```

Prerequisites: workflows `artifacts/health-coach: expo` and
`artifacts/api-server: API Server` running.

Important environment constraints (see `.agents/memory/expo-web-e2e-login.md`):

- Do NOT use the auth screen's „Demo-Konto ansehen" button — without
  `EXPO_PUBLIC_DEMO_EMAIL`/`EXPO_PUBLIC_DEMO_PASSWORD` it is a dead end
  (main stack is `Stack.Protected guard={!!isSignedIn}`).
- Fresh users are redirected to the onboarding wizard; click through with
  defaults („Weiter") until the tab bar appears.
- Avoid full page reloads after login (launch overlay re-triggers).
- The action toast stays only ~4.2 s — tap „Rückgängig" immediately.

## Test plan

1. [New Context] Create a new browser context.
2. [Browser] Navigate to `/` (Expo web; first bundle can take 30–60 s).
3. [Clerk Auth] Sign in programmatically as a fresh random user
   (e.g. `routine-undo-<rand>@example.com`). Never drive Clerk's own UI.
4. [Browser] Complete the onboarding wizard with minimal/default choices
   until the bottom tab bar appears (free tier; skip any paywall).
5. [Browser] In-app: tab „Säulen" → open the **Recover** pillar detail.
6. [Browser] In the „KI-COACH" card tap chip „Routine erstellen"; wait for the
   step list and „Passt für mich — speichern" (AI routine or deterministic
   fallback „Abendroutine" — both valid).
7. [Browser] Tap „Passt für mich — speichern".
8. [Verify] Toast „Routine gespeichert"; mini-card shows
   `"<N> Schritte · heute 0/<N> erledigt"`. Note ROUTINE_NAME and N.
9. [Browser] Tap „Durchgehen"; the checklist modal (header „ROUTINE") opens.
10. [Browser] Mark ONE non-weigh step done (avoid „Gewicht"-input steps), tap „Fertig".
11. [Verify] Toast „Routine aktualisiert"; mini-card shows `heute 1/<N> erledigt`.
12. [Browser] Tap the trash icon (a11y „Routine löschen"). Toast
    „Routine gelöscht" with action pill „Rückgängig" appears at the top —
    click „Rückgängig" within 3 s (no screenshots in between).
13. [Verify — core assertion] The routine mini-card is back with the SAME
    ROUTINE_NAME and again reads `heute 1/<N> erledigt` — today's checkmark
    survived the delete + undo round trip.

## Last run

- Date: 2026-07-02
- Result: **PASSED** (testing subagent status `success`)
- Details: Recover pillar, fallback routine „Abendroutine" (3 steps).
  Saved → „heute 0/3 erledigt" → 1 step done → „heute 1/3 erledigt" →
  deleted → „Rückgängig" tapped within toast window → mini-card restored
  with „heute 1/3 erledigt" intact.
- Code under test: `components/pillar/PillarCoachSlot.tsx` (delete + Undo
  toast), `components/StatusToast.tsx` (action pill),
  `lib/pillarRoutine.ts` / `context/FoodLoopContext.tsx`
  (`restoreRoutine(removed, removedProgress)`).
