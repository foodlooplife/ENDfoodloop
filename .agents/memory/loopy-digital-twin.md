---
name: Loopy Digital Twin learning system
description: Architecture of the Loopy branding + deterministic learning layer in the Digital Twin screen
---

# Loopy Digital Twin learning system

## Rule
`COACH_NAME = "Loopy"` lives in `constants/coach.ts` and is used ONLY in the Twin screen and its sub-components (twin.tsx, TwinCoachBottomSheet, AskYourTwinCard). Outside the Twin, the generic "Coach" label is used.

## Architecture

- **`lib/twinAccuracy.ts`** — `computeTwinAccuracy(history, sources, feedbackCount)` → `TwinAccuracy` (0–100, `TwinStage`, completeness flags, factors). Fully deterministic.
- **`lib/twinPatterns.ts`** — `computeTwinPatterns(history)` → `TwinPattern[]`. 7 detectors. Needs ≥14 days.
- **`lib/coachConfidence.ts`** — `getResponseConfidence(patterns, historyDays, accuracyScore)` → appended to each Loopy response.
- **`lib/twinMemory.ts`** — AsyncStorage CRUD for `TwinMemoryItem` + `LoopyFeedback`. Consent-gated (block L). `patternsToMemoryItems()` converts detected patterns to memory items.
- **`components/twin/LoopyFeedbackBar.tsx`** — Horizontal chip strip below each Loopy response. 6 chips. Monochrome via `useColors()` (active chip = ink fill).
- **`components/twin/TwinCoachBottomSheet.tsx`** — Takes `history` prop; computes patterns + confidence per response.
- **`components/twin/AskYourTwinCard.tsx`** — 4 Loopy-specific chips always in the list: "Was hast du über mich gelernt?", "Wie genau ist mein Twin?", "Was fehlt noch?", "Warum ist die Empfehlung heute besser?".

## Twin.tsx tab structure
`Tab = "home" | "system" | "timeline" | "changes" | "simulations" | "memory"`

`TwinAccuracySection` renders in `HomeTab` between `AskYourTwinCard` and the Status card. `MemoryTab` renders pattern-derived memory items.

## coach.ts intent routing
5 new intent blocks added BEFORE all other intents in `buildBaseResponse`:
1. "gelernt" / "was weißt du" → learned patterns summary
2. "wie genau" + twin/loopy → accuracy explanation
3. "fehlt" + twin/daten → data completeness guidance
4. "empfehlung" + besser/heute → why recommendations improve
5. "erkläre" + "genauer" → confidence/evidence explanation

**Why:** German typographic quotes „…" in string literals cause TS parse errors (TS1002 unterminated string literal) — use plain single or double quotes instead.
