---
name: Fuel routine system
description: Contracts for the Fuel KI-Coach slot, routine parsing, and idempotent quick-run logging.
---

# Fuel routine system

- **Routine text is parsed deterministically.** The LLM answers in a strict line format (`ROUTINE: Name` header + `N. [WIEGEN|WASSER|SUPPLEMENT|MAHLZEIT|SONSTIGES|amount|window] Label`). `parseRoutineFromText` in `lib/fuelRoutine.ts` is the only source of structure; if it fails or the LLM is unreachable, `buildFallbackRoutine` supplies a rule-based routine. Never persist raw LLM text as the routine.
- **Exactly one Fuel routine.** `fuelRoutine` in FoodLoopContext is a single object (or null), not a list. Extending to multiple routines/pillars means generalizing the parser + prompts, not adding parallel state ad hoc.
- **Completion is idempotent per day+step.** The pure helper `applyRoutineCompletion` (in `lib/fuelRoutine.ts`, loggers injected) records statuses in `fuelRoutineProgress` (keyed to today's date) and fires logger effects (logWeight / addFuelIntake / addFoodLog) only for step ids NOT already in `loggedStepIds`. `completeFuelRoutine` in the context is a thin wrapper. Reopening/re-finishing the quick-run popup must never double-log.
  - **Why:** logger effects feed the deterministic score; double entries would distort Fuel metrics silently. The logic is pure (RN-free) so `node --import tsx --test` regression tests (`lib/fuelRoutine.test.ts`) lock the contract.
  - **How to apply:** any new step kind must go into `applyRoutineCompletion` (not the context), route through an existing context logger, be guarded by the same `loggedStepIds` set, and get a test. Skipped steps count as handled but log nothing; a step only enters the guard set when its effect actually fired.
- **Home card visibility:** the "Nächste Aktionen" card renders only while today has undecided steps; it self-resets next day because progress is date-keyed. Don't add a separate "dismissed" flag.
- **Toast API:** `showToast` takes `{ message, detail?, icon? }` — there is no `title` field.
