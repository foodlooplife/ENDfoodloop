---
name: Autopilot design
description: How FoodLoop Autopilot stays deterministic, transparent, and confirmation-gated without double-awarding.
---

Autopilot semi-automates the closed loop. Design rules to keep consistent:

- **Proposals + week are DERIVED, never persisted.** `buildAutopilotProposals`/`buildAutopilotWeek` are pure functions composing existing pillar engines (dailyPlan, trainingCalibration, recoveryReadiness, mentalNextAction, macroTargets, caffeineModel, supplementIntelligence, buildDayMealPlan). Stable proposal id `ap:<date>:<kind>`. Only user *decisions* persist.
  **Why:** same reason as the rewards ledger — re-deriving on every load means reloads can't double-award; persisting only decisions keeps the reasoning history renderable without regenerating proposals.

- **Confirm routes through the EXISTING context loggers.** `exec.mode` maps 1:1: workout→logWorkoutSession, meal→logMeal, protocol→completeProtocol, fuel→addFuelIntake. So a confirmed Autopilot action is indistinguishable from a manual one — the deterministic score + rewards react identically with no new code path.
  **How to apply:** never add a parallel scoring/reward path for Autopilot; if a new action kind is added, wire its exec to the existing logger.

- **`navigate` proposals are reminders only** (check-in, wind-down/sleep, partner booking). Confirming records the decision and opens the linked screen; nothing auto-executes. No real external execution (bookings/orders/push) and no background execution — out of scope by design.

- **Pending filtering lives in the screen + a context count**, not the engine: a proposal is pending unless decided today; the check-in proposal also drops once a real check-in exists for today. Keeps the engine pure/testable.
