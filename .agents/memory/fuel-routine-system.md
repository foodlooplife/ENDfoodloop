---
name: Pillar routine system
description: Contracts for the per-pillar KI-Coach slots, deterministic routine parsing, and idempotent quick-run logging (all 4 pillars).
---

# Pillar routine system (formerly Fuel-only)

- **Generalized to all 4 pillars.** `lib/pillarRoutine.ts` (replaces `fuelRoutine.ts`) holds `ROUTINE_CONFIG: Record<PillarKey, …>` with per-pillar default names, slot titles, allowed tags, chips, and rule-based fallbacks. Components are `PillarCoachSlot` / `RoutineQuickRun` with a `pillar` prop — never add a parallel per-pillar copy.
- **Routine text is parsed deterministically.** The LLM answers in a strict line format (`ROUTINE: Name` header + `N. [TAG|amount|window] Label`). Tags: WIEGEN/WASSER/SUPPLEMENT/MAHLZEIT (fuel), ATMUNG (mind/recover), MOBILITY/SPAZIERGANG (move/recover), ABSCHALTEN (recover), SONSTIGES (all). `parseRoutineFromText(text, pillar)` is the only source of structure; `buildFallbackRoutine` supplies a rule-based routine when the LLM is unreachable. Never persist raw LLM text as the routine.
- **Max ONE routine per pillar.** `pillarRoutines: Partial<Record<PillarKey, PillarRoutine>>` in FoodLoopContext (legacy `fuelRoutine` state is migrated on hydrate/snapshot). Multiple routines per pillar means changing this contract deliberately, not adding parallel state.
- **Completion is idempotent per day+step.** The pure helper `applyRoutineCompletion` (in `lib/pillarRoutine.ts`, loggers injected, RN-free) merges step results into date-keyed progress and fires logger effects only for step ids NOT already in `loggedStepIds`; `completeRoutine(pillar, results)` in the context is a thin wrapper. Step-kind → logger mapping: weigh→logWeight, hydration/supplement/meal→addFuelIntake/addFoodLog, breathwork→mind breathworkDone, mobility→move mobilityMinutes, walk→move steps+activeMinutes, winddown/custom→no metric effect.
  - **Why:** logger effects feed the deterministic score; double entries or back-door metric bumps would distort pillar metrics silently. The logic is pure (RN-free) so `node --import tsx --test` regression tests lock the contract.
  - **How to apply:** any new step kind must go into `applyRoutineCompletion` (not the context), route through an existing context logger, only move metrics it honestly influences, be guarded by the same `loggedStepIds` set, and get a test. Skipped steps count as handled but log nothing; a step only enters the guard set when its effect actually fired (e.g. weigh without a valid value stays eligible).
- **Reminder is opt-in.** `useFuelRoutineReminder` (task #938) schedules a local reminder only when the explicit setting is enabled and today's routine still has open steps.
- **Home card visibility:** the "Nächste Aktionen" card aggregates ALL pillars with open routines and renders only while today has undecided steps; it self-resets next day because progress is date-keyed. Don't add a separate "dismissed" flag.
- **Toast API:** `showToast` takes `{ message, detail?, icon? }` — there is no `title` field.
