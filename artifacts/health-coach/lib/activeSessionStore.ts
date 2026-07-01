// Persistence layer for in-progress run and workout sessions.
//
// Both players (run.tsx / workout.tsx) call save* on every meaningful state
// change and clear* on successful save. On mount they call load* — if a
// snapshot exists the player offers a resume / discard choice.
//
// All functions swallow errors so a storage failure never crashes a session.

import AsyncStorage from "@react-native-async-storage/async-storage";

import { BuiltWorkout } from "./moveEngine";
import { RunKind } from "./types";

const KEY_RUN = "@foodloop/active_run_v1";
const KEY_WORKOUT = "@foodloop/active_workout_v1";
const KEY_PENDING = "@foodloop/pending_workout_v1";

// ── Types ────────────────────────────────────────────────────────────────────

export interface Coord { lat: number; lng: number }

export interface PersistedRun {
  kind: RunKind;
  phase: "running" | "paused";
  elapsed: number;
  distance: number;
  splits: number[];
  waypoints: Coord[];
  savedAt: number; // Date.now()
}

export interface PersistedSetState {
  id: string;
  reps: number;
  weightKg: number;
  durationSec?: number;
  rpe: number;
  hint?: string;
  done: boolean;
}

export interface PersistedBlockState {
  exerciseId: string;
  name: string;
  muscleGroups: string[];
  supersetWith?: string;
  isDuration: boolean;
  sets: PersistedSetState[];
}

export interface PersistedWorkout {
  workout: BuiltWorkout;
  blocks: PersistedBlockState[];
  current: number;
  elapsed: number;
  savedAt: number;
}

// ── Run ──────────────────────────────────────────────────────────────────────

export async function saveActiveRun(run: PersistedRun): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY_RUN, JSON.stringify(run));
  } catch {
    // never throw — storage failure must not interrupt a session
  }
}

export async function loadActiveRun(): Promise<PersistedRun | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY_RUN);
    return raw ? (JSON.parse(raw) as PersistedRun) : null;
  } catch {
    return null;
  }
}

export async function clearActiveRun(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY_RUN);
  } catch {}
}

// ── Workout ──────────────────────────────────────────────────────────────────

export async function saveActiveWorkout(w: PersistedWorkout): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY_WORKOUT, JSON.stringify(w));
  } catch {}
}

export async function loadActiveWorkout(): Promise<PersistedWorkout | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY_WORKOUT);
    return raw ? (JSON.parse(raw) as PersistedWorkout) : null;
  } catch {
    return null;
  }
}

export async function clearActiveWorkout(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY_WORKOUT);
  } catch {}
}

// ── Pending workout handoff ──────────────────────────────────────────────────

export async function savePendingWorkout(w: BuiltWorkout): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY_PENDING, JSON.stringify(w));
  } catch {}
}

export async function loadPendingWorkout(): Promise<BuiltWorkout | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY_PENDING);
    return raw ? (JSON.parse(raw) as BuiltWorkout) : null;
  } catch {
    return null;
  }
}

export async function clearPendingWorkout(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY_PENDING);
  } catch {}
}
