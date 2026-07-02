import assert from "node:assert/strict";
import { test } from "node:test";

import {
  applyActionsToDay,
  runEffect,
  workoutEffect,
} from "./feedbackLoop";
import { computeScore } from "./scoreEngine";
import {
  DayMetrics,
  FoodLog,
  FuelIntake,
  LoggedMeal,
  PillarProtocolCompletion,
  RunSession,
  WorkoutSession,
} from "./types";

const TODAY = "2026-06-28";
const YESTERDAY = "2026-06-27";

function baseDay(overrides: Partial<DayMetrics> = {}): DayMetrics {
  return {
    date: TODAY,
    // Recover
    hrv: 60,
    restingHR: 55,
    sleepDuration: 420,
    sleepEfficiency: 88,
    sleepConsistency: 70,
    subjectiveRecovery: 3,
    // Move
    steps: 5000,
    activeMinutes: 30,
    trainingLoad: 40,
    mobilityMinutes: 0,
    soreness: 2,
    goalAdherence: 60,
    // Fuel
    protein: 80,
    proteinTarget: 130,
    fiber: 20,
    hydration: 2,
    calories: 1800,
    calorieTarget: 2200,
    mealTimingScore: 70,
    supplementAdherence: 0.5,
    // Mind
    stress: 2,
    mood: 3,
    focus: 3,
    breathworkDone: false,
    ...overrides,
  };
}

function meal(date: string, p: number, f: number, c: number): LoggedMeal {
  return { id: `m_${date}_${p}`, date, name: "Test", protein: p, fiber: f, calories: c, at: 0 };
}

function foodLog(date: string, over: Partial<FoodLog> = {}): FoodLog {
  return {
    id: `fl_${date}`,
    date,
    name: "Log",
    mealType: "Mittag",
    servings: 1,
    protein: 30,
    carbs: 40,
    fat: 10,
    fiber: 8,
    calories: 450,
    at: 0,
    ...over,
  };
}

function workout(date: string, over: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: `w_${date}`,
    date,
    title: "Workout",
    category: "strength",
    sets: [],
    durationMin: 45,
    load: 50,
    completed: true,
    at: 0,
    ...over,
  };
}

function run(date: string, over: Partial<RunSession> = {}): RunSession {
  return {
    id: `r_${date}`,
    date,
    kind: "easy",
    distanceKm: 5,
    durationMin: 30,
    avgPaceSecPerKm: 360,
    load: 35,
    completed: true,
    at: 0,
    ...over,
  };
}

function protocol(date: string, effect: PillarProtocolCompletion["effect"]): PillarProtocolCompletion {
  return {
    id: `p_${date}`,
    date,
    protocolId: "proto1",
    pillar: "mind",
    title: "Protokoll",
    effect,
    at: 0,
  };
}

// ---- purity ----

test("applyActionsToDay does not mutate the base day", () => {
  const base = baseDay();
  const snapshot = { ...base };
  const out = applyActionsToDay(base, {
    loggedMeals: [meal(TODAY, 40, 10, 500)],
    workoutSessions: [workout(TODAY)],
  });
  assert.deepEqual(base, snapshot, "base must be untouched");
  assert.notEqual(out, base, "a new object must be returned");
});

test("no actions returns an identical (but new) day", () => {
  const base = baseDay();
  const out = applyActionsToDay(base, {});
  assert.deepEqual(out, base);
  assert.notEqual(out, base);
});

// ---- date gating ----

test("only actions on the base day's date are applied", () => {
  const base = baseDay();
  const out = applyActionsToDay(base, {
    loggedMeals: [meal(YESTERDAY, 40, 10, 500), meal(TODAY, 25, 5, 300)],
    foodLogs: [foodLog(YESTERDAY)],
    workoutSessions: [workout(YESTERDAY)],
    runSessions: [run(YESTERDAY)],
    protocolCompletions: [protocol(YESTERDAY, { breathworkDone: true })],
  });
  // Only the single TODAY meal applies.
  assert.equal(out.protein, base.protein + 25);
  assert.equal(out.fiber, base.fiber + 5);
  assert.equal(out.calories, base.calories + 300);
  // Yesterday's workout/run/protocol must NOT move Move/Mind inputs.
  assert.equal(out.trainingLoad, base.trainingLoad);
  assert.equal(out.steps, base.steps);
  assert.equal(out.breathworkDone, false);
});

test("all off-day actions yield an unchanged day", () => {
  const base = baseDay();
  const out = applyActionsToDay(base, {
    loggedMeals: [meal(YESTERDAY, 40, 10, 500)],
    workoutSessions: [workout(YESTERDAY)],
    runSessions: [run(YESTERDAY)],
    protocolCompletions: [protocol(YESTERDAY, { protein: 50, breathworkDone: true })],
  });
  assert.deepEqual(out, base);
});

// ---- Fuel ----

test("logged meals and food logs both add Fuel macros and nothing else", () => {
  const base = baseDay();
  const out = applyActionsToDay(base, {
    loggedMeals: [meal(TODAY, 20, 4, 250)],
    foodLogs: [foodLog(TODAY, { protein: 30, fiber: 8, calories: 450 })],
  });
  assert.equal(out.protein, base.protein + 50);
  assert.equal(out.fiber, base.fiber + 12);
  assert.equal(out.calories, base.calories + 700);
  // Move/Recover/Mind inputs untouched.
  assert.equal(out.trainingLoad, base.trainingLoad);
  assert.equal(out.activeMinutes, base.activeMinutes);
  assert.equal(out.steps, base.steps);
  assert.equal(out.breathworkDone, base.breathworkDone);
});

// ---- scaled portions (MicroFoodSheet portion multiplier) ----
//
// CONTRACT: A FoodLog's macros (protein/fiber/calories/carbs/fat) are FINAL,
// already scaled by the portion multiplier at logging time. `servings` is
// pure METADATA (for display/re-logging) and must NEVER be multiplied into
// the score path — doing so would double-count the scaling.

test("a 0.5x FoodLog adds exactly its (already halved) macros — servings is metadata", () => {
  const base = baseDay();
  // MicroFoodSheet halves the macros itself before logging a 0.5x portion.
  const out = applyActionsToDay(base, {
    foodLogs: [
      foodLog(TODAY, { servings: 0.5, protein: 15, carbs: 20, fat: 5, fiber: 4, calories: 225 }),
    ],
  });
  assert.equal(out.protein, base.protein + 15, "protein must be added as-is (no servings scaling)");
  assert.equal(out.fiber, base.fiber + 4, "fiber must be added as-is (no servings scaling)");
  assert.equal(out.calories, base.calories + 225, "calories must be added as-is (no servings scaling)");
});

test("servings never multiplies macros in the score path (0.5x vs 2x with equal macros)", () => {
  const base = baseDay();
  // Same final macros, wildly different servings metadata. If anyone ever
  // multiplies by servings in applyActionsToDay, these two outputs diverge.
  const macros = { protein: 30, carbs: 40, fat: 10, fiber: 8, calories: 450 };
  const half = applyActionsToDay(base, {
    foodLogs: [foodLog(TODAY, { servings: 0.5, ...macros })],
  });
  const double = applyActionsToDay(base, {
    foodLogs: [foodLog(TODAY, { servings: 2, ...macros })],
  });
  assert.deepEqual(half, double, "identical macros must yield identical days regardless of servings");
  assert.equal(half.protein, base.protein + 30);
  assert.equal(half.fiber, base.fiber + 8);
  assert.equal(half.calories, base.calories + 450);
});

test("scaled FoodLog flows through the recompute path with its final macros only", () => {
  const base = baseDay();
  // End-to-end guard: a 0.5x log of a 60g-protein / 12g-fiber / 800-kcal item
  // (i.e. logged as 30/6/400) must move the score exactly like a plain
  // 30/6/400 full-portion log — the multiplier is fully baked in upstream.
  const hist = priorHistory();
  const scaledHalf = computeScore(
    applyActionsToDay(base, {
      foodLogs: [foodLog(TODAY, { servings: 0.5, protein: 30, fiber: 6, calories: 400 })],
    }),
    hist,
  );
  const plainFull = computeScore(
    applyActionsToDay(base, {
      foodLogs: [foodLog(TODAY, { servings: 1, protein: 30, fiber: 6, calories: 400 })],
    }),
    hist,
  );
  assert.deepEqual(scaledHalf, plainFull, "score must depend only on the final macros, never on servings");
});

// ---- Move ----

test("workoutEffect maps a strength session to load + active minutes only", () => {
  const s = workout(TODAY, { category: "strength", load: 50, durationMin: 45 });
  assert.deepEqual(workoutEffect(s), {
    trainingLoad: 50,
    activeMinutes: 45,
    mobilityMinutes: 0,
  });
});

test("workoutEffect counts mobility/recovery sessions as mobility minutes", () => {
  const mob = workout(TODAY, { category: "mobility", load: 10, durationMin: 20 });
  assert.equal(workoutEffect(mob).mobilityMinutes, 20);
  const rec = workout(TODAY, { category: "recovery", load: 8, durationMin: 25 });
  assert.equal(workoutEffect(rec).mobilityMinutes, 25);
});

test("runEffect derives steps from distance (~1300/km)", () => {
  const r = run(TODAY, { distanceKm: 5, load: 35, durationMin: 30 });
  assert.deepEqual(runEffect(r), {
    trainingLoad: 35,
    activeMinutes: 30,
    steps: 6500,
  });
});

test("completed workouts/runs shift Move inputs; nothing else moves", () => {
  const base = baseDay();
  const out = applyActionsToDay(base, {
    workoutSessions: [workout(TODAY, { load: 50, durationMin: 45 })],
    runSessions: [run(TODAY, { load: 35, durationMin: 30, distanceKm: 5 })],
  });
  assert.equal(out.trainingLoad, base.trainingLoad + 85);
  assert.equal(out.activeMinutes, base.activeMinutes + 75);
  assert.equal(out.steps, base.steps + 6500);
  // Fuel/Recover/Mind inputs untouched.
  assert.equal(out.protein, base.protein);
  assert.equal(out.fiber, base.fiber);
  assert.equal(out.breathworkDone, base.breathworkDone);
});

test("incomplete sessions on the right day are ignored", () => {
  const base = baseDay();
  const out = applyActionsToDay(base, {
    workoutSessions: [workout(TODAY, { completed: false })],
    runSessions: [run(TODAY, { completed: false })],
  });
  assert.equal(out.trainingLoad, base.trainingLoad);
  assert.equal(out.activeMinutes, base.activeMinutes);
  assert.equal(out.steps, base.steps);
});

// ---- protocol completions ----

test("protocol completions apply their declared effect", () => {
  const base = baseDay({ supplementAdherence: 0.4 });
  const out = applyActionsToDay(base, {
    protocolCompletions: [
      protocol(TODAY, { breathworkDone: true, supplementAdherence: 0.3, mobilityMinutes: 15 }),
    ],
  });
  assert.equal(out.breathworkDone, true);
  assert.equal(out.supplementAdherence, 0.7);
  assert.equal(out.mobilityMinutes, base.mobilityMinutes + 15);
});

test("carbs and fat in an effect are tracked but never scored (not applied)", () => {
  const base = baseDay();
  // carbs/fat are not DayMetrics inputs — they must not throw or appear.
  const out = applyActionsToDay(base, {
    protocolCompletions: [protocol(TODAY, { carbs: 100, fat: 40, protein: 10 })],
  });
  assert.equal(out.protein, base.protein + 10);
  const rec = out as unknown as Record<string, unknown>;
  assert.equal(rec.carbs, undefined);
  assert.equal(rec.fat, undefined);
});

// ---- clamping / guardrails ----

test("trainingLoad is clamped to the 0–240 ceiling", () => {
  const base = baseDay({ trainingLoad: 200 });
  const out = applyActionsToDay(base, {
    workoutSessions: [workout(TODAY, { load: 100, durationMin: 60 })],
  });
  assert.equal(out.trainingLoad, 240);
});

test("supplementAdherence is clamped to 0–1", () => {
  const base = baseDay({ supplementAdherence: 0.9 });
  const out = applyActionsToDay(base, {
    protocolCompletions: [protocol(TODAY, { supplementAdherence: 0.5 })],
  });
  assert.equal(out.supplementAdherence, 1);
});

test("negative effects cannot push macros below zero", () => {
  const base = baseDay({ protein: 5, fiber: 2, calories: 100 });
  const out = applyActionsToDay(base, {
    protocolCompletions: [protocol(TODAY, { protein: -50, fiber: -50, calories: -500 })],
  });
  assert.equal(out.protein, 0);
  assert.equal(out.fiber, 0);
  assert.equal(out.calories, 0);
});

// ---- determinism ----

test("same inputs produce a deeply equal output (deterministic)", () => {
  const actions = {
    loggedMeals: [meal(TODAY, 20, 4, 250)],
    workoutSessions: [workout(TODAY)],
    runSessions: [run(TODAY)],
    protocolCompletions: [protocol(TODAY, { breathworkDone: true })],
  };
  const a = applyActionsToDay(baseDay(), actions);
  const b = applyActionsToDay(baseDay(), actions);
  assert.deepEqual(a, b);
});

// ---- end-to-end: action -> recomputed Biological Score ----
//
// These tests close the integration gap: they prove a completed action does
// not just shift raw metrics, but actually flows through the SAME recompute
// path FoodLoopContext uses (`applyActionsToDay` -> `computeScore`) into a
// different total score. The context computes the score as
// `computeScore(today, baseHistory.slice(0, -1))` — i.e. the history passed to
// the engine EXCLUDES today (today is the first arg). We mirror that here.

/** A deterministic prior-day history (excludes today, like the context path). */
function priorHistory(n = 28): DayMetrics[] {
  const days: DayMetrics[] = [];
  for (let i = 0; i < n; i++) {
    const dd = String(i + 1).padStart(2, "0");
    days.push(baseDay({ date: `2026-05-${dd}` }));
  }
  return days;
}

/** Mirror the context recompute path for a base day + its actions. */
function scoreWith(base: DayMetrics, actions: Parameters<typeof applyActionsToDay>[1]) {
  const hist = priorHistory();
  const today = applyActionsToDay(base, actions);
  return computeScore(today, hist);
}

test("a completed Fuel meal raises the recomputed Biological Score", () => {
  const base = baseDay();
  const noAction = scoreWith(base, {});
  // Meal pushes protein 80->130 (target), fiber 20->30 (target) and calories
  // 1800->2200 (target) — all three Fuel inputs improve, so total must rise.
  const withAction = scoreWith(base, {
    loggedMeals: [meal(TODAY, 50, 10, 400)],
  });
  assert.ok(
    withAction.total > noAction.total,
    `expected total to rise, got ${noAction.total} -> ${withAction.total}`,
  );
  assert.ok(withAction.pillars.fuel.score > noAction.pillars.fuel.score);
});

test("a completed Mind protocol (breathwork) raises the recomputed score", () => {
  const base = baseDay();
  const noAction = scoreWith(base, {});
  // Breathwork flips mind_adherence 40 -> 90 with no side effects.
  const withAction = scoreWith(base, {
    protocolCompletions: [protocol(TODAY, { breathworkDone: true })],
  });
  assert.ok(
    withAction.total > noAction.total,
    `expected total to rise, got ${noAction.total} -> ${withAction.total}`,
  );
  assert.ok(withAction.pillars.mind.score > noAction.pillars.mind.score);
});

test("an off-day action produces NO change in the recomputed score", () => {
  const base = baseDay();
  const noAction = scoreWith(base, {});
  // Same actions, but dated YESTERDAY: date-gating must yield an identical
  // score (verified at the score level, not just the metric level).
  const offDay = scoreWith(base, {
    loggedMeals: [meal(YESTERDAY, 50, 10, 400)],
    foodLogs: [foodLog(YESTERDAY)],
    workoutSessions: [workout(YESTERDAY)],
    runSessions: [run(YESTERDAY)],
    protocolCompletions: [protocol(YESTERDAY, { protein: 50, breathworkDone: true })],
  });
  assert.equal(offDay.total, noAction.total);
  assert.deepEqual(offDay, noAction);
});

// ---- day rollover: a completed action carries into the NEXT day ----
//
// `feedbackLoop.ts` documents a second promise beyond same-day gating: "On a
// real day rollover the prior day's applied inputs become part of history,
// which is how a completed action carries into the next day." The context
// realizes this because `today` is derived as
// `applyActionsToDay(baseHistory[last], actions)` and the score is
// `computeScore(today, baseHistory.slice(0, -1))`. On a real rollover
// baseHistory grows by one: yesterday's APPLIED day (not the bare base day)
// becomes the last element of history. The Move pillar's load windows
// (ATL/CTL/ACWR/TSB) read straight from that history, so a workout logged on
// day N still shapes day N+1's score even though the action object itself is
// date-gated out of day N+1. The tests below pin both halves of that contract.

const DAY_N = "2026-06-27";
const DAY_N1 = "2026-06-28";

/** A heavy completed strength session — big enough to move the load windows. */
const heavyWorkout = (date: string) =>
  workout(date, { load: 120, durationMin: 90 });

test("an action folded into history still shapes the next day's score", () => {
  // Stable prior window that EXCLUDES day N (mirrors baseHistory.slice(0, -1)).
  const priorBeforeN = priorHistory(28);
  const dayN = baseDay({ date: DAY_N });

  // Rollover WITHOUT a day-N action: the bare base day enters history.
  const dayNplain = applyActionsToDay(dayN, {});
  const histNoCarry = [...priorBeforeN, dayNplain];

  // Rollover WITH a heavy day-N workout: the APPLIED day enters history.
  const dayNapplied = applyActionsToDay(dayN, {
    workoutSessions: [heavyWorkout(DAY_N)],
  });
  const histWithCarry = [...priorBeforeN, dayNapplied];

  // Sanity: the workout actually raised day N's load before it was folded in.
  assert.ok(
    dayNapplied.trainingLoad > dayNplain.trainingLoad,
    "the day-N workout must raise day N's training load",
  );

  // Day N+1 itself has NO same-day actions; only history differs.
  const dayNext = baseDay({ date: DAY_N1 });
  const nextNoCarry = computeScore(dayNext, histNoCarry);
  const nextWithCarry = computeScore(dayNext, histWithCarry);

  // The carried-over load reaches day N+1 through the Move load windows — the
  // next day is NOT reset to a clean slate.
  assert.notEqual(
    nextWithCarry.pillars.move.score,
    nextNoCarry.pillars.move.score,
    "yesterday's workout must still move today's Move pillar",
  );
  assert.notEqual(
    nextWithCarry.total,
    nextNoCarry.total,
    "yesterday's workout must still move today's total score",
  );
  // A heavy prior-day session lifts acute load vs the fitness base, which the
  // engine reads as reduced readiness (lower TSB / higher ACWR) → lower Move.
  assert.ok(
    nextWithCarry.pillars.move.score < nextNoCarry.pillars.move.score,
    `expected carried load to lower Move, got ${nextNoCarry.pillars.move.score} -> ${nextWithCarry.pillars.move.score}`,
  );
});

// ---- FuelIntake fold-in ----
//
// `applyActionsToDay` routes each FuelIntake kind to its exact DayMetrics
// field. These tests assert the three paths exhaustively:
//   hydration  → day.hydration  (scored by the Fuel pillar)
//   supplement → day.supplementAdherence (clamped to 1.0)
//   caffeine   → score-neutral: NO metric changes

function hydrationIntake(date: string, liters: number): FuelIntake {
  return { id: `hi_${date}`, date, kind: "hydration", label: "Wasser", amount: liters, at: 0 };
}

function supplementIntake(date: string, fraction: number): FuelIntake {
  return { id: `si_${date}`, date, kind: "supplement", label: "Omega-3", amount: fraction, at: 0 };
}

function caffeineIntake(date: string, mg: number): FuelIntake {
  return { id: `ci_${date}`, date, kind: "caffeine", label: "Espresso", amount: mg, at: 0 };
}

test("hydration FuelIntake adds to day.hydration", () => {
  const base = baseDay({ hydration: 1.0 });
  const out = applyActionsToDay(base, {
    fuelIntakes: [
      hydrationIntake(TODAY, 0.5),
      hydrationIntake(TODAY, 0.75),
    ],
  });
  assert.equal(out.hydration, 2.25, "hydration should accumulate across multiple entries");
  // All other score-affecting metrics must be unchanged.
  assert.equal(out.protein, base.protein);
  assert.equal(out.fiber, base.fiber);
  assert.equal(out.calories, base.calories);
  assert.equal(out.supplementAdherence, base.supplementAdherence);
  assert.equal(out.breathworkDone, base.breathworkDone);
  assert.equal(out.trainingLoad, base.trainingLoad);
});

test("hydration FuelIntake is date-gated", () => {
  const base = baseDay({ hydration: 1.0 });
  const out = applyActionsToDay(base, {
    fuelIntakes: [
      hydrationIntake(YESTERDAY, 1.5),
    ],
  });
  assert.equal(out.hydration, base.hydration, "off-day hydration intake must not apply");
});

test("supplement FuelIntake increments supplementAdherence (clamped to 1.0)", () => {
  const base = baseDay({ supplementAdherence: 0.6 });
  const out = applyActionsToDay(base, {
    fuelIntakes: [supplementIntake(TODAY, 0.3)],
  });
  // Use approximate equality because 0.6 + 0.3 = 0.8999... in IEEE 754.
  assert.ok(
    Math.abs(out.supplementAdherence - 0.9) < 1e-9,
    `expected supplementAdherence ≈ 0.9, got ${out.supplementAdherence}`,
  );
  // No other metric changes.
  assert.equal(out.hydration, base.hydration);
  assert.equal(out.protein, base.protein);
});

test("supplement FuelIntake is clamped to 1.0 even when it would overflow", () => {
  const base = baseDay({ supplementAdherence: 0.8 });
  const out = applyActionsToDay(base, {
    fuelIntakes: [supplementIntake(TODAY, 0.5)],
  });
  assert.equal(out.supplementAdherence, 1.0, "supplementAdherence must not exceed 1.0");
});

test("supplement FuelIntake accumulates correctly across multiple entries before clamping", () => {
  const base = baseDay({ supplementAdherence: 0.0 });
  const out = applyActionsToDay(base, {
    fuelIntakes: [
      supplementIntake(TODAY, 0.3),
      supplementIntake(TODAY, 0.4),
    ],
  });
  assert.equal(out.supplementAdherence, 0.7);
});

test("caffeine FuelIntake does NOT change any score-affecting metric", () => {
  const base = baseDay();
  const out = applyActionsToDay(base, {
    fuelIntakes: [
      caffeineIntake(TODAY, 80),
      caffeineIntake(TODAY, 120),
    ],
  });
  // Every DayMetrics field that feeds the score engine must be unchanged.
  assert.equal(out.hydration, base.hydration, "hydration unchanged by caffeine");
  assert.equal(out.supplementAdherence, base.supplementAdherence, "supplementAdherence unchanged by caffeine");
  assert.equal(out.protein, base.protein);
  assert.equal(out.fiber, base.fiber);
  assert.equal(out.calories, base.calories);
  assert.equal(out.trainingLoad, base.trainingLoad);
  assert.equal(out.steps, base.steps);
  assert.equal(out.activeMinutes, base.activeMinutes);
  assert.equal(out.mobilityMinutes, base.mobilityMinutes);
  assert.equal(out.breathworkDone, base.breathworkDone);
  assert.equal(out.stress, base.stress);
  assert.equal(out.mood, base.mood);
  assert.equal(out.focus, base.focus);
  assert.equal(out.hrv, base.hrv);
  assert.equal(out.restingHR, base.restingHR);
  assert.equal(out.sleepDuration, base.sleepDuration);
  assert.equal(out.sleepEfficiency, base.sleepEfficiency);
  assert.equal(out.sleepConsistency, base.sleepConsistency);
  assert.equal(out.subjectiveRecovery, base.subjectiveRecovery);
});

test("caffeine FuelIntake score-neutrality: recomputed total is identical to baseline", () => {
  const base = baseDay();
  const hist = priorHistory();
  const baseScore = computeScore(applyActionsToDay(base, {}), hist);
  const withCaffeine = computeScore(
    applyActionsToDay(base, { fuelIntakes: [caffeineIntake(TODAY, 200)] }),
    hist,
  );
  assert.equal(withCaffeine.total, baseScore.total,
    "caffeine must not change the Biological Score total");
  assert.deepEqual(withCaffeine, baseScore,
    "full ScoreResult must be identical when only caffeine is logged");
});

test("combined hydration + supplement + caffeine intakes on the same day accumulate correctly", () => {
  const base = baseDay({ hydration: 1.0, supplementAdherence: 0.4 });
  const out = applyActionsToDay(base, {
    fuelIntakes: [
      hydrationIntake(TODAY, 0.75),
      supplementIntake(TODAY, 0.35),
      caffeineIntake(TODAY, 80),
      hydrationIntake(TODAY, 0.5),
    ],
  });
  // hydration: 1.0 + 0.75 + 0.5 = 2.25
  assert.equal(out.hydration, 2.25);
  // supplementAdherence: 0.4 + 0.35 = 0.75
  assert.equal(out.supplementAdherence, 0.75);
  // caffeine leaves other metrics unchanged
  assert.equal(out.protein, base.protein);
  assert.equal(out.trainingLoad, base.trainingLoad);
  assert.equal(out.breathworkDone, base.breathworkDone);
});

test("combined intakes: only same-day entries apply (multi-kind date-gating)", () => {
  const base = baseDay({ hydration: 1.0, supplementAdherence: 0.4 });
  const out = applyActionsToDay(base, {
    fuelIntakes: [
      hydrationIntake(TODAY, 0.5),
      hydrationIntake(YESTERDAY, 1.0),  // off-day → dropped
      supplementIntake(TODAY, 0.2),
      supplementIntake(YESTERDAY, 0.5), // off-day → dropped
      caffeineIntake(YESTERDAY, 80),    // off-day, also score-neutral anyway
    ],
  });
  assert.equal(out.hydration, 1.5, "only today's hydration applies");
  // 0.4 + 0.2 = 0.6000...1 in IEEE 754 — use approximate equality.
  assert.ok(
    Math.abs(out.supplementAdherence - 0.6) < 1e-9,
    `expected supplementAdherence ≈ 0.6, got ${out.supplementAdherence}`,
  );
});

// ---- end FuelIntake section ----

// ---- Mind breathwork carryover regression (#41) ----
//
// Completing a Mind protocol with breathworkDone:true on day N must:
//   (a) raise the SAME-DAY Mind score (same-day path, score engine reads today.breathworkDone)
//   (b) persist breathworkDone=true in the applied DayMetrics that enters history,
//       so the carryover plumbing is intact and future history-aware scoring can use it.
//
// The score engine's mind_adherence uses today's breathworkDone as the primary signal
// (90 when done / 40 baseline) and adds a small history boost from the 6-day
// breathwork rate (up to +20 pts) so yesterday's session measurably carries over.

test("breathwork protocol on day N: same-day Mind score rises; next-day Mind score benefits from history (#41)", () => {
  const hist = priorHistory(28); // 28 days, all breathworkDone=false

  const dayN = baseDay({ date: DAY_N, breathworkDone: false });

  // (a) Same-day score WITHOUT breathwork.
  const dayNplain = applyActionsToDay(dayN, {});
  const scoreWithout = computeScore(dayNplain, hist);

  // (b) Same-day score WITH breathwork protocol.
  const dayNWithBreath = applyActionsToDay(dayN, {
    protocolCompletions: [protocol(DAY_N, { breathworkDone: true })],
  });
  const scoreWith = computeScore(dayNWithBreath, hist);

  // Completing breathwork raises Mind pillar score today (breathworkDone false→true).
  assert.ok(
    scoreWith.pillars.mind.score > scoreWithout.pillars.mind.score,
    `expected Mind score to rise on day N: ${scoreWithout.pillars.mind.score} → ${scoreWith.pillars.mind.score}`,
  );
  assert.ok(
    scoreWith.total > scoreWithout.total,
    `expected total score to rise on day N: ${scoreWithout.total} → ${scoreWith.total}`,
  );

  // (c) Plumbing check: the applied DayMetrics that rolls into history has breathworkDone=true.
  assert.equal(
    dayNWithBreath.breathworkDone,
    true,
    "the history entry for day N must carry breathworkDone=true",
  );

  // (d) A non-breathwork day must keep breathworkDone=false in history (date-gating).
  assert.equal(
    dayNplain.breathworkDone,
    false,
    "a day without a breathwork protocol must keep breathworkDone=false in history",
  );

  // (e) NEXT-DAY effect: day N+1 has breathworkDone=false today, but its history includes
  //     day N with breathworkDone=true. The mind_adherence score uses the recent 6-day
  //     breathwork rate as a context boost, so the Mind pillar score on N+1 is HIGHER
  //     when day N's session is in history than when it is not.
  const dayNext = baseDay({ date: DAY_N1, breathworkDone: false });

  // History WITH day N breathwork (the applied, breathworkDone=true entry).
  const histWithBreathCarry = [...hist, dayNWithBreath];
  const nextScoreWithHistory = computeScore(dayNext, histWithBreathCarry);

  // History WITHOUT day N breathwork (the plain, breathworkDone=false entry).
  const histNoBreathCarry = [...hist, dayNplain];
  const nextScoreNoHistory = computeScore(dayNext, histNoBreathCarry);

  assert.ok(
    nextScoreWithHistory.pillars.mind.score > nextScoreNoHistory.pillars.mind.score,
    `day N+1 Mind score must be higher when day N had breathwork: ` +
      `${nextScoreNoHistory.pillars.mind.score} → ${nextScoreWithHistory.pillars.mind.score}`,
  );
});

test("the carried-over action does not double-count as a same-day action on N+1", () => {
  const dayNext = baseDay({ date: DAY_N1 });
  // The day-N action object is still present in the actions list on N+1 (the
  // app keeps full executable-action history) but it is dated day N.
  const appliedOnNext = applyActionsToDay(dayNext, {
    workoutSessions: [heavyWorkout(DAY_N)],
    loggedMeals: [meal(DAY_N, 50, 10, 400)],
    protocolCompletions: [protocol(DAY_N, { breathworkDone: true })],
  });
  // Date-gating must drop it: today's raw inputs are untouched, so it lives
  // ONLY in history and is never re-applied a second time.
  assert.deepEqual(appliedOnNext, dayNext);
});

// ---- Favourite re-log → Fuel score regression test (#52) ----
//
// Simulates what `logMealFavorite` does in context: a saved MealFavorite is
// converted to FoodLog entries (one per food) and folded into the day via
// `applyActionsToDay`. This test pins the end-to-end path from favourite →
// `foodLogs` → `applyActionsToDay` → `computeScore`, confirming that re-logging
// a favourite genuinely raises the Fuel pillar score vs. the no-meal baseline.

test("re-logging a favourite meal via foodLogs raises the Fuel pillar score", () => {
  // Simulate a saved favourite (e.g. "Post-Workout Shake"):
  // 1 serving = 40g protein, 5g fiber, 350 kcal.
  // logMealFavorite converts each MealFavoriteFood into a FoodLog dated today.
  const favoriteFoodLog: import("./types").FoodLog = {
    id: "fav_relog_1",
    date: TODAY,
    foodItemId: "fav_item_1",
    name: "Post-Workout Shake",
    mealType: "Snack",
    servings: 1,
    protein: 40,
    carbs: 20,
    fat: 8,
    fiber: 5,
    calories: 350,
    source: "favorite",
    at: 0,
  };

  const base = baseDay();
  const hist = priorHistory();

  const baseScore = computeScore(applyActionsToDay(base, {}), hist);
  const withFav = computeScore(
    applyActionsToDay(base, { foodLogs: [favoriteFoodLog] }),
    hist,
  );

  assert.ok(
    withFav.pillars.fuel.score > baseScore.pillars.fuel.score,
    `Fuel score must rise after re-logging a favourite: ${baseScore.pillars.fuel.score} -> ${withFav.pillars.fuel.score}`,
  );
  assert.ok(
    withFav.total > baseScore.total,
    `Total score must rise after re-logging a favourite: ${baseScore.total} -> ${withFav.total}`,
  );
});

test("multiple re-logged favourite foods accumulate correctly in Fuel macros", () => {
  const TODAY_DATE = TODAY;
  // Simulate a 2-food favourite (e.g. "Chicken Bowl").
  const food1: import("./types").FoodLog = {
    id: "fav_f1",
    date: TODAY_DATE,
    name: "Grilled Chicken",
    mealType: "Mittag",
    servings: 1,
    protein: 35,
    carbs: 0,
    fat: 5,
    fiber: 0,
    calories: 185,
    source: "favorite",
    at: 0,
  };
  const food2: import("./types").FoodLog = {
    id: "fav_f2",
    date: TODAY_DATE,
    name: "Brown Rice",
    mealType: "Mittag",
    servings: 1,
    protein: 5,
    carbs: 45,
    fat: 2,
    fiber: 3,
    calories: 218,
    source: "favorite",
    at: 1,
  };

  const base = baseDay();
  const out = applyActionsToDay(base, { foodLogs: [food1, food2] });

  assert.equal(out.protein, base.protein + 40, "both foods' protein must accumulate");
  assert.equal(out.fiber, base.fiber + 3, "both foods' fiber must accumulate");
  assert.equal(out.calories, base.calories + 403, "both foods' calories must accumulate");
  // Move/Recover/Mind inputs must be untouched.
  assert.equal(out.trainingLoad, base.trainingLoad);
  assert.equal(out.breathworkDone, base.breathworkDone);
});

// ============================================================
// END-TO-END TRAINING TESTS (#39, #49)
// ============================================================
//
// These tests prove that strength sessions and run sessions both accumulate
// their Move metric effects correctly through applyActionsToDay, and that
// weekly load sums across 7 days without double-counting or off-by-one errors.

// ---- helpers ----

function trainingDay(
  dateIso: string,
  sessions: {
    workouts?: Partial<WorkoutSession>[];
    runs?: Partial<RunSession>[];
  } = {},
): { base: DayMetrics; actions: Parameters<typeof applyActionsToDay>[1] } {
  const base = baseDay({ date: dateIso });
  return {
    base,
    actions: {
      workoutSessions: (sessions.workouts ?? []).map((w, i) =>
        workout(dateIso, { id: `w_${dateIso}_${i}`, ...w }),
      ),
      runSessions: (sessions.runs ?? []).map((r, i) =>
        run(dateIso, { id: `r_${dateIso}_${i}`, ...r }),
      ),
    },
  };
}

// ---- run + strength same-day accumulation (#49) ----

test("E2E: run + strength session on the same day accumulate all Move metrics", () => {
  const DATE = "2026-06-01";
  const base = baseDay({ date: DATE, trainingLoad: 0, activeMinutes: 0, steps: 0, mobilityMinutes: 0 });

  const out = applyActionsToDay(base, {
    workoutSessions: [workout(DATE, { load: 55, durationMin: 50, category: "strength" })],
    runSessions: [run(DATE, { load: 40, durationMin: 35, distanceKm: 7 })],
  });

  // Training load: 55 (strength) + 40 (run) = 95
  assert.equal(out.trainingLoad, 95, "training load must sum strength + run");
  // Active minutes: 50 (strength) + 35 (run) = 85
  assert.equal(out.activeMinutes, 85, "active minutes must sum strength + run");
  // Steps: 7 km × 1300 = 9100 (only runs add steps)
  assert.equal(out.steps, 9100, "steps must come only from run distance");
  // Mobility minutes: strength category => 0
  assert.equal(out.mobilityMinutes, 0, "strength session adds no mobility minutes");
  // Fuel inputs untouched
  assert.equal(out.protein, base.protein);
  assert.equal(out.fiber, base.fiber);
});

test("E2E: mobility session on the same day as a run accumulates mobility minutes separately", () => {
  const DATE = "2026-06-02";
  const base = baseDay({ date: DATE, trainingLoad: 0, activeMinutes: 0, steps: 0, mobilityMinutes: 0 });

  const out = applyActionsToDay(base, {
    workoutSessions: [workout(DATE, { load: 12, durationMin: 25, category: "mobility" })],
    runSessions: [run(DATE, { load: 35, durationMin: 30, distanceKm: 5 })],
  });

  assert.equal(out.trainingLoad, 47);
  assert.equal(out.activeMinutes, 55);
  assert.equal(out.mobilityMinutes, 25, "mobility session minutes must appear in mobilityMinutes");
  assert.equal(out.steps, 6500);
});

test("E2E: multiple sessions accumulate additively without clamping below the ceiling", () => {
  const DATE = "2026-06-03";
  // Start at moderate load so accumulation stays below the 240 ceiling.
  const base = baseDay({ date: DATE, trainingLoad: 20, activeMinutes: 10, steps: 3000 });

  const out = applyActionsToDay(base, {
    workoutSessions: [
      workout(DATE, { load: 30, durationMin: 30, category: "strength" }),
      workout(DATE, { load: 20, durationMin: 20, category: "mobility" }),
    ],
    runSessions: [run(DATE, { load: 25, durationMin: 25, distanceKm: 4 })],
  });

  // total load: 20 + 30 + 20 + 25 = 95
  assert.equal(out.trainingLoad, 95);
  // active minutes: 10 + 30 + 20 + 25 = 85
  assert.equal(out.activeMinutes, 85);
  // steps: 3000 + 4 × 1300 = 8200
  assert.equal(out.steps, 8200);
  // mobility: 0 (base) + 20 (mobility session) = 20
  assert.equal(out.mobilityMinutes, 20);
});

// ---- weekly load accumulation (#39) ----

test("Weekly load: 7 days of varied sessions sum load correctly without double-counting", () => {
  const WEEK_START = "2026-06-09"; // Monday

  const weekDays = [
    { date: "2026-06-09", sessions: { workouts: [{ load: 60, durationMin: 45 }] } },
    { date: "2026-06-10", sessions: { runs: [{ load: 42, durationMin: 35, distanceKm: 6 }] } },
    { date: "2026-06-11", sessions: { workouts: [{ load: 55, durationMin: 50, category: "strength" as const }, { load: 10, durationMin: 20, category: "mobility" as const }] } },
    { date: "2026-06-12", sessions: {} }, // rest day
    { date: "2026-06-13", sessions: { workouts: [{ load: 70, durationMin: 60 }] } },
    { date: "2026-06-14", sessions: { runs: [{ load: 80, durationMin: 75, distanceKm: 14 }] } },
    { date: "2026-06-15", sessions: { workouts: [{ load: 15, durationMin: 30, category: "recovery" as const }] } },
  ];

  const expectedLoads = [60, 42, 65, 0, 70, 80, 15];
  const expectedTotal = expectedLoads.reduce((s, x) => s + x, 0); // 332

  let weeklyLoad = 0;
  for (let i = 0; i < weekDays.length; i++) {
    const { date, sessions } = weekDays[i];
    const base = baseDay({ date, trainingLoad: 0 });
    const out = applyActionsToDay(base, {
      workoutSessions: (sessions.workouts ?? []).map((w, j) =>
        workout(date, { id: `w_${date}_${j}`, ...w }),
      ),
      runSessions: (sessions.runs ?? []).map((r, j) =>
        run(date, { id: `r_${date}_${j}`, ...r }),
      ),
    });
    const dayLoad = out.trainingLoad; // base is 0 so delta = total
    assert.equal(
      dayLoad,
      expectedLoads[i],
      `day ${i + 1} (${date}) load should be ${expectedLoads[i]}, got ${dayLoad}`,
    );
    weeklyLoad += dayLoad;
  }

  assert.equal(weeklyLoad, expectedTotal, `weekly load sum should be ${expectedTotal}, got ${weeklyLoad}`);
});

test("Weekly load: only completed sessions count; incomplete sessions don't inflate the week total", () => {
  const dates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 5, 16 + i));
    return d.toISOString().slice(0, 10);
  });

  let completedLoad = 0;
  for (const date of dates) {
    const base = baseDay({ date, trainingLoad: 0 });
    const out = applyActionsToDay(base, {
      workoutSessions: [
        workout(date, { id: `done_${date}`, load: 50, completed: true }),
        workout(date, { id: `bail_${date}`, load: 999, completed: false }), // must be ignored
      ],
    });
    completedLoad += out.trainingLoad;
  }

  assert.equal(completedLoad, 50 * 7, "only completed sessions must contribute to weekly load");
});

test("Weekly load: same-day clamping at 240 applies per day, not globally", () => {
  const date = "2026-06-23";
  const base = baseDay({ date, trainingLoad: 0 });

  // Single massive session: 300 load, should be clamped to 240.
  const out = applyActionsToDay(base, {
    workoutSessions: [workout(date, { load: 300, durationMin: 120 })],
  });
  assert.equal(out.trainingLoad, 240, "per-day training load must be clamped to 240");

  // Summed across two separate days: each day is independently clamped.
  const date2 = "2026-06-24";
  const base2 = baseDay({ date: date2, trainingLoad: 0 });
  const out2 = applyActionsToDay(base2, {
    workoutSessions: [workout(date2, { load: 300, durationMin: 120 })],
  });
  // Each day clamps independently; the cross-day sum can exceed 240.
  assert.equal(out.trainingLoad + out2.trainingLoad, 480, "cross-day load sums without inter-day clamping");
});
