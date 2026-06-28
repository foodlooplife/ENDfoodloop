// Lightweight in-memory handoff for an in-progress Move session.
//
// The Workout Builder / templates set a pending workout, then navigate to the
// Workout Player which reads it once on mount. Nothing here needs to persist —
// a half-finished workout is intentionally ephemeral — so this stays out of the
// AsyncStorage-backed FoodLoop context to avoid re-render churn.

import { BuiltWorkout } from "./moveEngine";

let pendingWorkout: BuiltWorkout | null = null;

export function setPendingWorkout(w: BuiltWorkout) {
  pendingWorkout = w;
}

export function getPendingWorkout(): BuiltWorkout | null {
  return pendingWorkout;
}

export function clearPendingWorkout() {
  pendingWorkout = null;
}
