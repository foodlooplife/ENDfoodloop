// FoodLoop Move workout builder — fully deterministic.
//
// Turns today's readiness (recovery + training load + soreness, via
// `trainingCalibration`) into a concrete, executable session: a balanced gym
// workout (exercises + sets/reps/target load) and a running plan
// (kind/distance/pace/load). Both are produced purely from the existing demo
// Health Graph and the internal exercise library — no GPS, no external APIs.
//
// The Biological Score formula never changes; completing these sessions only
// moves today's raw INPUTS (trainingLoad / activeMinutes / steps / mobility)
// through `lib/feedbackLoop.ts`.

import { exerciseProvider } from "./providers";
import { trainingCalibration } from "./pillarEngines";
import { DayMetrics, Exercise, ExerciseCategory, RunKind } from "./types";

// ---------- deterministic helpers ----------
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rngFrom(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function round(v: number, d = 0) {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}
/** Deterministic sample of up to `n` distinct items using a seeded RNG. */
function sampleDistinct<T>(pool: T[], n: number, rng: () => number): T[] {
  const arr = [...pool];
  // Fisher–Yates with the seeded RNG.
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.min(n, arr.length));
}

// ============================================================
// Gym workout
// ============================================================
export interface PlannedExercise {
  exercise: Exercise;
  sets: number;
  reps: number;
  targetRpe: number;
  loadPerSet: number;
  totalLoad: number;
}

export interface GeneratedWorkout {
  id: string; // stable per day + calibration
  title: string;
  focus: string;
  capLevel: 1 | 2 | 3;
  cap: string;
  intent: string;
  category: ExerciseCategory; // primary session category
  exercises: PlannedExercise[];
  totalSets: number;
  estLoad: number;
  estDurationMin: number;
}

// Movement patterns for a balanced strength session (hinge, squat, push, pull, core).
const STRENGTH_PATTERNS: { tag: string; reps: number }[] = [
  { tag: "hüfte", reps: 6 },
  { tag: "beine", reps: 8 },
  { tag: "druck", reps: 8 },
  { tag: "zug", reps: 10 },
  { tag: "rumpf", reps: 12 },
];

/**
 * Build today's executable gym workout. Deterministic for a given day +
 * calibration: low readiness → a restorative Mobility/Zone-2 session, otherwise
 * a balanced strength session whose volume scales with the intensity ceiling.
 */
export function buildWorkout(
  day: DayMetrics,
  hist: DayMetrics[],
  recoverScore: number,
): GeneratedWorkout {
  const cal = trainingCalibration(day, hist, recoverScore);
  const seed = hashStr(`${day.date}:move:${cal.capLevel}`);
  const rng = rngFrom(seed);

  // --- restorative day (capLevel 1) ---
  if (cal.capLevel === 1) {
    const pool = [
      ...exerciseProvider.list({ pillar: "move", category: "mobility" }),
      ...exerciseProvider.list({ pillar: "move", category: "recovery" }),
    ];
    const chosen = sampleDistinct(pool, 5, rng);
    const exercises: PlannedExercise[] = chosen.map((e) => ({
      exercise: e,
      sets: 2,
      reps: 10,
      targetRpe: 4,
      loadPerSet: e.loadPerSet,
      totalLoad: e.loadPerSet * 2,
    }));
    const totalSets = exercises.reduce((s, e) => s + e.sets, 0);
    return {
      id: `wk-${seed}`,
      title: "Regeneration · Mobility & Core",
      focus: "Mobilität, Stabilität, Durchblutung",
      capLevel: cal.capLevel,
      cap: cal.cap,
      intent: cal.reason,
      category: "mobility",
      exercises,
      totalSets,
      estLoad: exercises.reduce((s, e) => s + e.totalLoad, 0),
      estDurationMin: chosen.length * 3,
    };
  }

  // --- strength day (capLevel 2 = moderate, 3 = key session) ---
  const isKey = cal.capLevel === 3;
  const sets = isKey ? 4 : 3;
  const targetRpe = isKey ? 8 : 7;
  const count = isKey ? 5 : 4;
  const patterns = STRENGTH_PATTERNS.slice(0, count);

  const used = new Set<string>();
  const exercises: PlannedExercise[] = [];
  for (const p of patterns) {
    let pool = exerciseProvider.list({
      pillar: "move",
      category: "strength",
      goalTag: p.tag,
    });
    // On a merely-moderate day, keep the most demanding (Athlet) lifts out.
    if (!isKey) pool = pool.filter((e) => e.difficulty !== "Athlet");
    pool = pool.filter((e) => !used.has(e.id));
    if (pool.length === 0) continue;
    const [e] = sampleDistinct(pool, 1, rng);
    used.add(e.id);
    exercises.push({
      exercise: e,
      sets,
      reps: p.reps,
      targetRpe,
      loadPerSet: e.loadPerSet,
      totalLoad: e.loadPerSet * sets,
    });
  }

  const totalSets = exercises.reduce((s, e) => s + e.sets, 0);
  return {
    id: `wk-${seed}`,
    title: isKey ? "Kraft · Ganzkörper (Schlüsseleinheit)" : "Kraft · Ganzkörper (kontrolliert)",
    focus: "Ganzkörper-Kraft, balancierte Bewegungsmuster",
    capLevel: cal.capLevel,
    cap: cal.cap,
    intent: cal.reason,
    category: "strength",
    exercises,
    totalSets,
    estLoad: exercises.reduce((s, e) => s + e.totalLoad, 0),
    estDurationMin: count * (sets * 2 + 1),
  };
}

// ============================================================
// Running
// ============================================================
export const RUN_KINDS: RunKind[] = ["easy", "tempo", "intervall", "long"];

interface RunDef {
  label: string;
  basePaceSec: number; // seconds per km at full readiness
  defaultKm: number;
  loadPerKm: number;
  zone: string;
  intent: string;
}

const RUN_DEFS: Record<RunKind, RunDef> = {
  easy: {
    label: "Lockerer Dauerlauf",
    basePaceSec: 390,
    defaultKm: 5,
    loadPerKm: 6,
    zone: "Zone 2",
    intent: "Aerobe Basis ohne Belastungsspitzen.",
  },
  tempo: {
    label: "Tempolauf",
    basePaceSec: 315,
    defaultKm: 6,
    loadPerKm: 9,
    zone: "Zone 3–4",
    intent: "Schwellentempo für mehr Tempohärte.",
  },
  intervall: {
    label: "Intervalltraining",
    basePaceSec: 285,
    defaultKm: 6,
    loadPerKm: 11,
    zone: "Zone 4–5",
    intent: "VO₂max-Reize in harten Intervallen mit Trabpausen.",
  },
  long: {
    label: "Langer Lauf",
    basePaceSec: 405,
    defaultKm: 12,
    loadPerKm: 6,
    zone: "Zone 2",
    intent: "Grundlagenausdauer über Distanz.",
  },
};

export interface RunPlan {
  kind: RunKind;
  label: string;
  distanceKm: number;
  paceSecPerKm: number;
  paceLabel: string; // "6:30 /km"
  durationMin: number;
  estLoad: number;
  zone: string;
  intent: string;
}

export function defaultRunDistance(kind: RunKind): number {
  return RUN_DEFS[kind].defaultKm;
}

export function fmtPace(secPerKm: number): string {
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return `${m}:${s.toString().padStart(2, "0")} /km`;
}

/** Recommend a run kind from today's readiness (deterministic). */
export function recommendRunKind(
  day: DayMetrics,
  hist: DayMetrics[],
  recoverScore: number,
): RunKind {
  const cal = trainingCalibration(day, hist, recoverScore);
  if (cal.capLevel === 1) return "easy";
  if (cal.capLevel === 2) return "tempo";
  // Free day: alternate the two hardest sessions deterministically by date.
  return hashStr(day.date) % 2 === 0 ? "intervall" : "tempo";
}

/** Build a concrete run plan for a kind + distance, pace tuned by readiness. */
export function buildRunPlan(
  kind: RunKind,
  distanceKm: number,
  recoverScore: number,
): RunPlan {
  const def = RUN_DEFS[kind];
  const dist = Math.max(1, round(distanceKm, 1));
  // Lower recovery → slightly slower target pace; high recovery → slightly faster.
  const adj = recoverScore < 60 ? 1.04 : recoverScore < 72 ? 1.0 : 0.98;
  const paceSec = Math.round(def.basePaceSec * adj);
  const durationMin = round((dist * paceSec) / 60);
  const estLoad = round(dist * def.loadPerKm);
  return {
    kind,
    label: def.label,
    distanceKm: dist,
    paceSecPerKm: paceSec,
    paceLabel: fmtPace(paceSec),
    durationMin,
    estLoad,
    zone: def.zone,
    intent: def.intent,
  };
}
