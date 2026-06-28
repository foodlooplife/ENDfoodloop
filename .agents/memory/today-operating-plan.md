---
name: Today AI operating plan
description: Today screen is the single deterministic daily plan; the old recommendation cards + plan-done feedback loop were intentionally dropped from Today.
---

The FoodLoop Today screen is built around one deterministic "Was soll ich heute tun?"
operating plan (`lib/dailyPlan.ts` → `buildDailyOperatingPlan(day, hist, score, goal)`,
rendered by `components/OperatingPlan.tsx`).

**Rule:** the operating plan must only *compose existing deterministic pillar engines*
(caffeineModel, recoveryReadiness, loadStatus, trainingCalibration, chronoNutrition,
cognitiveForecast, dopamineState, supplementIntelligence, mentalNextAction, injuryRisk,
burnoutRisk, `fuelPlanner.macroTargets`). Never invent new metrics or add integrations —
the score stays the single source of truth and the plan just orchestrates it.

**Why:** the whole product thesis is a genuinely deterministic score that engines only
*explain*. The load directive comes from `trainingCalibration.capLevel` (1→reduce,
3→build, else maintain), so it stays consistent with the Move pillar's own calibration.

**Decision — dropped from Today (do not re-add as redundant):** the "Fokus heute" card,
the "Empfohlene Aktionen" horizontal rail, and the checkable `PlanTimeline` were removed
because the operating plan covers all of it. `plan` / `togglePlanAction` still exist in
`FoodLoopContext` (untouched) but are no longer surfaced on Today, so the plan-done
contribution to `scoreImpact` is effectively dormant. The real feedback loop now runs
through logged meals / workouts / protocols, not plan toggles. If you reintroduce a
checkable element on Today, wire it to that existing context API rather than adding a
parallel one.
