// FoodLoop deterministic feedback loop.
//
// This is the single, documented place where completed/logged actions move the
// Biological Score. The score FORMULA in scoreEngine.ts never changes — actions
// only move the raw metric INPUTS the engine already reads (protein, fiber,
// trainingLoad, mobilityMinutes, breathworkDone, …). The four pillar subsystems
// (Move / Fuel / Recover / Mind) all funnel their executable actions through
// `applyActionsToDay` so the loop stays consistent and testable.
//
// Day-gating: only actions whose `date` equals the base day's date are applied,
// so yesterday's actions auto-expire on a day rollover (same contract as
// loggedMeals / checkin). Persisted history keeps all entries; the score effect
// is gated here. On a real day rollover the prior day's applied inputs become
// part of history, which is how a completed action "carries into the next day".

import {
  ActionMetricEffect,
  DayMetrics,
  FoodLog,
  FuelIntake,
  LoggedMeal,
  PillarProtocolCompletion,
  RecoveryWindowLog,
  RunSession,
  WorkoutSession,
} from "./types";

export interface DayActions {
  loggedMeals?: LoggedMeal[];
  foodLogs?: FoodLog[];
  fuelIntakes?: FuelIntake[];
  workoutSessions?: WorkoutSession[];
  runSessions?: RunSession[];
  protocolCompletions?: PillarProtocolCompletion[];
  recoveryLogs?: RecoveryWindowLog[];
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Deterministic metric effect of a completed strength/mobility/etc. session. */
export function workoutEffect(s: WorkoutSession): ActionMetricEffect {
  const isMobility = s.category === "mobility" || s.category === "recovery";
  return {
    trainingLoad: s.load,
    activeMinutes: s.durationMin,
    mobilityMinutes: isMobility ? s.durationMin : 0,
  };
}

/** Deterministic metric effect of a completed run. ~1300 Schritte je km. */
export function runEffect(r: RunSession): ActionMetricEffect {
  return {
    trainingLoad: r.load,
    activeMinutes: r.durationMin,
    steps: Math.round(r.distanceKm * 1300),
  };
}

function applyEffect(d: DayMetrics, e: ActionMetricEffect): void {
  if (e.trainingLoad) d.trainingLoad += e.trainingLoad;
  if (e.activeMinutes) d.activeMinutes += e.activeMinutes;
  if (e.steps) d.steps += e.steps;
  if (e.mobilityMinutes) d.mobilityMinutes += e.mobilityMinutes;
  if (e.protein) d.protein += e.protein;
  if (e.fiber) d.fiber += e.fiber;
  if (e.calories) d.calories += e.calories;
  if (e.hydration) d.hydration += e.hydration;
  if (e.supplementAdherence)
    d.supplementAdherence = clamp01(d.supplementAdherence + e.supplementAdherence);
  if (e.breathworkDone) d.breathworkDone = true;
}

/**
 * Apply a day's completed actions to its base metrics. Returns a NEW DayMetrics
 * (the input is not mutated). Pure and deterministic: same inputs → same output.
 */
export function applyActionsToDay(
  base: DayMetrics,
  actions: DayActions,
): DayMetrics {
  const onDay = <T extends { date: string }>(xs?: T[]): T[] =>
    (xs ?? []).filter((x) => x.date === base.date);

  const d: DayMetrics = { ...base };

  // FUEL — logged meals (legacy) + richer food logs both add macros.
  for (const m of onDay(actions.loggedMeals)) {
    d.protein += m.protein;
    d.fiber += m.fiber;
    d.calories += m.calories;
  }
  for (const f of onDay(actions.foodLogs)) {
    d.protein += f.protein;
    d.fiber += f.fiber;
    d.calories += f.calories;
  }
  // FUEL — hydration & supplement intakes move their score inputs directly;
  // caffeine is tracked for the Recover link only (no direct score metric).
  // fermented/prebiotic foods each contribute fiber (gut health fold-in path):
  //   fermented: 2 g fiber per serving (moderate, typical of fermented veg / dairy)
  //   prebiotic:  5 g fiber per serving (higher, e.g. inulin / psyllium dose)
  // Both fold through the existing `fiber` metric so the Biological Score reacts
  // live — the score formula in scoreEngine.ts is never modified.
  for (const i of onDay(actions.fuelIntakes)) {
    if (i.kind === "hydration") d.hydration += i.amount;
    else if (i.kind === "supplement")
      d.supplementAdherence = clamp01(d.supplementAdherence + i.amount);
    else if (i.kind === "fermented") d.fiber += 2 * i.amount;
    else if (i.kind === "prebiotic") d.fiber += 5 * i.amount;
  }

  // MOVE — completed sessions add load / minutes / steps.
  for (const s of onDay(actions.workoutSessions)) {
    if (s.completed) applyEffect(d, workoutEffect(s));
  }
  for (const r of onDay(actions.runSessions)) {
    if (r.completed) applyEffect(d, runEffect(r));
  }

  // RECOVER / MIND / FUEL — protocol completions carry their own effect.
  for (const c of onDay(actions.protocolCompletions)) {
    applyEffect(d, c.effect);
  }

  // MIND — a KEPT recovery window is an honest evening recovery routine, so it
  // sets the Mind adherence input (breathworkDone). This also lifts the
  // Consistency / Lifestyle sub-scores via the breathwork signal in history.
  // The next-morning Recover nudge is delivered separately through the capped
  // scoreImpact path (see FoodLoopContext). A conscious override is neutral.
  for (const log of onDay(actions.recoveryLogs)) {
    if (log.outcome === "kept") d.breathworkDone = true;
  }

  // Guardrails so accumulated inputs stay in plausible ranges.
  d.trainingLoad = Math.max(0, Math.min(240, d.trainingLoad));
  d.steps = Math.max(0, d.steps);
  d.protein = Math.max(0, d.protein);
  d.fiber = Math.max(0, d.fiber);
  d.calories = Math.max(0, d.calories);
  d.mobilityMinutes = Math.max(0, d.mobilityMinutes);
  d.hydration = Math.max(0, d.hydration);
  d.supplementAdherence = clamp01(d.supplementAdherence);

  return d;
}
