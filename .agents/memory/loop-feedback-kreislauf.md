---
name: Loop-Feedback-Kreislauf
description: Shop-Käufe/Bookings → Pillar-Tracking; PillarLoopSuggestion in Context; persist rules
---

## Kern-Design

- `PillarLoopSuggestion` (types.ts): source/refId/label/pillar/trackingType(supplement|session)/dateISO/activatedAt?
- `lib/loopEngine.ts`: buildLoopSuggestionsFromOrder, buildBookingLoopSuggestion, computeLoopStreak, computeActiveLoops, buildLoopHintLine
- Streak = consecutive days mit FuelIntake kind="supplement" + 6-char prefix-match auf label
- Rename-Überleben: vergangene Intakes behalten bewusst das alte Label (Historie ehrlich); `CustomSupplement.aliases` (via `recordSupplementAlias` bei Rename in updateUserSupplement) + `buildSupplementAliasIndex(userSupplements)` als optionaler Param an computeLoopStreak/computeActiveLoops überbrücken alt↔neu. Jeder neue multi-day Label-Matcher MUSS den Alias-Index nutzen, sonst bricht er beim Rename

## Regeln

- `Product` hat KEIN `isService`-Feld → shop products immer `isService: false`
- `addLoopSuggestion` ist idempotent (gleiche id wird ignoriert)
- Buchungs-Suggestion wird AUTOMATISCH in `confirm()` (book.tsx) erstellt, NICHT nur on CTA tap
- `loopSuggestions` MUSS im `persist()` base-object UND in der dep-list stehen, sonst werden sie beim nächsten unrelated persist überschrieben
- Score wird NIE berührt — reine Motivation/Scaffolding
- Coach-Hint via `loopHint?: string` Parameter in `coachContextEntry`

**Why:** Ohne auto-suggest verpasst der Nutzer die Loop-Suggestion wenn er keinen CTA tappt. Ohne persist-Eintrag löscht der nächste persist() die Suggestions.

**How to apply:** Jeder neue "Feedback-Kreislauf"-Trigger (neuer Shop-Kauf, neue Buchung) muss sofort nach dem Confirm-Schritt addLoopSuggestion aufrufen — nicht erst im UI-CTA-Handler.
