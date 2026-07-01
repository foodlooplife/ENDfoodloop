// Lightweight in-memory handoff for an in-progress Move session.
//
// The Workout Builder / templates set a pending workout, then navigate to the
// Workout Player which reads it once on mount. The pending workout is also
// written to AsyncStorage so it survives app reloads — the player reads from
// AsyncStorage as a fallback when the in-memory value is null.
//
// Active session persistence (crash recovery) is handled by activeSessionStore.ts.

import { BuiltWorkout } from "./moveEngine";
import {
  clearPendingWorkout as asyncClear,
  savePendingWorkout,
} from "./activeSessionStore";

let pendingWorkout: BuiltWorkout | null = null;

export function setPendingWorkout(w: BuiltWorkout) {
  pendingWorkout = w;
  savePendingWorkout(w); // fire-and-forget; survives reload
}

export function getPendingWorkout(): BuiltWorkout | null {
  return pendingWorkout;
}

export function clearPendingWorkout() {
  pendingWorkout = null;
  asyncClear(); // fire-and-forget
}
