---
name: Loop-Feedback-Kreislauf (Task #793)
description: Shop-Käufe/Bookings → Pillar-Tracking → Coach-Hint; PillarLoopSuggestion in Context
---

## Kern-Design

- `PillarLoopSuggestion` (types.ts): source/refId/label/pillar/trackingType(supplement|session)/dateISO/activatedAt?
- `lib/loopEngine.ts`: buildLoopSuggestionsFromOrder, buildBookingLoopSuggestion, computeLoopStreak, computeActiveLoops, buildLoopHintLine
- Streak = consecutive days mit FuelIntake kind="supplement" + 6-char prefix-match auf label

## Regeln

- `Product` hat KEIN `isService`-Feld → shop products immer `isService: false`
- `addLoopSuggestion` ist idempotent (gleiche id wird ignoriert)
- Score wird NIE berührt — reine Motivation/Scaffolding
- Coach-Hint via `loopHint?: string` Parameter in `coachContextEntry`

**Why:** Shop items sind alle physisch (Supplements), keine Services → kein isService auf Product-Typ.
