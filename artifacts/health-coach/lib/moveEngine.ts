// FoodLoop Move subsystem engine — fully deterministic, score-driven.
//
// This turns the Move pillar into a real training system (running + gym) that
// is *intelligent because it is steered by the Biological Score*, not because
// it talks to any device. Everything here is derived from the demo Health Graph
// (history + today's metrics + the score) or from seeded per-input randomness.
// No GPS / HR strap / audio — the Running Player simulates pace & heart rate
// from the deterministic pace model below.

import { EXERCISE_LIBRARY } from "./data/exercises";
import { fitnessEstimate } from "./pillarEngines";
import {
  DayMetrics,
  Difficulty,
  Exercise,
  RunActivity,
  RunKind,
  RunningPlan,
  RunningWorkout,
  RunSession,
  WeatherContext,
  WorkoutSession,
} from "./types";
import { buildRunDashboard, adaptDailyWorkout } from "./runningEngine";

// ---------- local deterministic helpers ----------
function clampN(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
function round(v: number, d = 0) {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}
function mean(a: number[]) {
  return a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
}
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
const DIFF_RANK: Record<Difficulty, number> = {
  Einsteiger: 1,
  Fortgeschritten: 2,
  Athlet: 3,
};

export function fmtPace(secPerKm: number): string {
  const s = Math.round(secPerKm);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}
export function fmtClock(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = m.toString().padStart(2, "0");
  const ss = r.toString().padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
export function fmtDuration(min: number): string {
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

function daysAgo(dateIso: string, todayIso: string): number {
  const a = Date.parse(dateIso + "T00:00:00");
  const b = Date.parse(todayIso + "T00:00:00");
  if (Number.isNaN(a) || Number.isNaN(b)) return 9999;
  return Math.round((b - a) / 86400000);
}

// ============================================================
// RUNNING — pace model
// ============================================================

export const RUN_KIND_META: Record<
  RunKind,
  { label: string; short: string; zone: string; purpose: string }
> = {
  recovery: { label: "Regenerationslauf", short: "Regeneration", zone: "Zone 1", purpose: "Aktive Erholung, lockere Durchblutung" },
  easy: { label: "Lockerer Dauerlauf", short: "Locker", zone: "Zone 2", purpose: "Aerobe Basis im Plauderton" },
  zone2: { label: "Zone-2-Lauf", short: "Zone 2", zone: "Zone 2", purpose: "Fettstoffwechsel & Grundlagenausdauer" },
  long: { label: "Langer Lauf", short: "Long Run", zone: "Zone 2–3", purpose: "Ermüdungsresistenz, Distanz über Tempo" },
  tempo: { label: "Tempolauf", short: "Tempo", zone: "Zone 4", purpose: "Laktatschwelle anheben" },
  intervall: { label: "Intervalltraining", short: "Intervalle", zone: "Zone 5", purpose: "VO₂max & Spitzentempo" },
};

/** Deterministic target paces (sec/km) per run kind, derived from VO₂max. */
export function runPaces(day: DayMetrics, hist: DayMetrics[]): Record<RunKind, number> {
  const vo2 = fitnessEstimate(day, hist).vo2max;
  // Threshold pace: ~4:15/km at VO₂max 50, +6 s/km per point below.
  const threshold = clampN(255 + (50 - vo2) * 6, 210, 420);
  return {
    intervall: Math.round(threshold - 22),
    tempo: Math.round(threshold),
    long: Math.round(threshold + 68),
    zone2: Math.round(threshold + 78),
    easy: Math.round(threshold + 92),
    recovery: Math.round(threshold + 112),
  };
}

/** Map an instantaneous pace to a heart-rate zone label + bpm (simulation). */
export function paceToHr(
  paceSecPerKm: number,
  paces: Record<RunKind, number>,
  restingHR: number,
): { bpm: number; zone: number; label: string } {
  const maxHr = 190;
  const fastest = paces.intervall;
  const slowest = paces.recovery;
  const t = clampN((slowest - paceSecPerKm) / (slowest - fastest || 1), 0, 1);
  const bpm = Math.round(restingHR + (maxHr - restingHR) * (0.55 + t * 0.42));
  const frac = (bpm - restingHR) / (maxHr - restingHR);
  const zone = frac < 0.6 ? 1 : frac < 0.7 ? 2 : frac < 0.8 ? 3 : frac < 0.9 ? 4 : 5;
  const labels = ["", "Zone 1", "Zone 2", "Zone 3", "Zone 4", "Zone 5"];
  return { bpm, zone, label: labels[zone] };
}

/** Deterministic per-second simulated pace for a live run (seeded by elapsed). */
export function simulatePace(
  kind: RunKind,
  elapsedSec: number,
  paces: Record<RunKind, number>,
): number {
  const target = paces[kind];
  // Warmup drift over the first 90 s, then small seeded oscillation.
  const warm = elapsedSec < 90 ? (90 - elapsedSec) / 90 * 22 : 0;
  const rng = rngFrom(hashStr(kind + Math.floor(elapsedSec / 5)));
  const wobble = (rng() - 0.5) * (kind === "intervall" ? 28 : 14);
  // Intervals alternate hard/float on a 60s cycle.
  const interval =
    kind === "intervall" ? (Math.floor(elapsedSec / 60) % 2 === 0 ? -18 : 55) : 0;
  return clampN(target + warm + wobble + interval, 150, 460);
}

export const RUN_LOAD_PER_KM: Record<RunKind, number> = {
  recovery: 5,
  easy: 7,
  zone2: 8,
  long: 9,
  tempo: 12,
  intervall: 14,
};

export function runLoad(kind: RunKind, distanceKm: number): number {
  return Math.round(RUN_LOAD_PER_KM[kind] * distanceKm);
}

// ============================================================
// RUN PLANS (5K / 10K / Halbmarathon / Marathon)
// ============================================================

export type RunPlanId = "5k" | "10k" | "halbmarathon" | "marathon";

export interface PlanSessionSpec {
  type: RunKind;
  km: number;
  note: string;
}
export interface RunPlan {
  id: RunPlanId;
  title: string;
  subtitle: string;
  weeks: number;
  daysPerWeek: number;
  weeklyKm: number;
  description: string;
  /** A representative training week (the rhythm repeats & progresses). */
  week: PlanSessionSpec[];
}

export const RUN_PLANS: RunPlan[] = [
  {
    id: "5k",
    title: "5 km",
    subtitle: "Erste 5 km sicher durchlaufen",
    weeks: 6,
    daysPerWeek: 3,
    weeklyKm: 18,
    description:
      "Einstiegsplan mit lockeren Läufen und kurzen Intervallen. Baut Grundlage auf, ohne zu überlasten.",
    week: [
      { type: "easy", km: 4, note: "Lockerer Dauerlauf, Plauderton" },
      { type: "intervall", km: 5, note: "6 × 400 m zügig, Trabpausen" },
      { type: "long", km: 7, note: "Ruhiger längerer Lauf" },
    ],
  },
  {
    id: "10k",
    title: "10 km",
    subtitle: "Unter Renndruck 10 km laufen",
    weeks: 8,
    daysPerWeek: 4,
    weeklyKm: 32,
    description:
      "Mischung aus Zone-2-Volumen, Tempoläufen und Intervallen. Schärft die Schwelle für ein schnelles 10K.",
    week: [
      { type: "zone2", km: 6, note: "Grundlagenlauf Zone 2" },
      { type: "tempo", km: 7, note: "20 Min Schwellentempo eingebettet" },
      { type: "intervall", km: 6, note: "5 × 800 m im 10K-Tempo" },
      { type: "long", km: 13, note: "Langer Lauf, gleichmäßig" },
    ],
  },
  {
    id: "halbmarathon",
    title: "Halbmarathon",
    subtitle: "21,1 km souverän finishen",
    weeks: 12,
    daysPerWeek: 4,
    weeklyKm: 45,
    description:
      "Volumenorientiert mit langem Lauf als Anker. Tempoarbeit hält die Schwelle, Zone 2 trägt die Distanz.",
    week: [
      { type: "zone2", km: 8, note: "Grundlagenlauf" },
      { type: "tempo", km: 10, note: "2 × 15 Min an der Schwelle" },
      { type: "easy", km: 7, note: "Lockerer Lauf zur Regeneration" },
      { type: "long", km: 20, note: "Langer Lauf, letzte 5 km zügiger" },
    ],
  },
  {
    id: "marathon",
    title: "Marathon",
    subtitle: "42,2 km vorbereiten",
    weeks: 16,
    daysPerWeek: 5,
    weeklyKm: 64,
    description:
      "Hohe aerobe Basis, langer Lauf bis 32 km, Marathon-Renntempo-Blöcke. Erfordert konsequente Regeneration.",
    week: [
      { type: "zone2", km: 10, note: "Grundlagenlauf" },
      { type: "tempo", km: 12, note: "Marathon-Renntempo-Block" },
      { type: "easy", km: 8, note: "Lockerer Lauf" },
      { type: "zone2", km: 12, note: "Mittlerer Dauerlauf" },
      { type: "long", km: 30, note: "Langer Lauf mit Verpflegung" },
    ],
  },
];

export function getRunPlan(id: RunPlanId): RunPlan {
  return RUN_PLANS.find((p) => p.id === id) ?? RUN_PLANS[0];
}

export interface NextRunSession {
  type: RunKind;
  km: number;
  note: string;
  paceSecPerKm: number;
  estMinutes: number;
  gated: boolean;
  gateNote?: string;
}

/**
 * The next session of a plan, score-gated. Cycles through the weekly template
 * using how many runs are already logged, and swaps hard sessions for easy/
 * recovery when recovery is low.
 */
export function nextRunSession(
  plan: RunPlan,
  runsCompleted: number,
  day: DayMetrics,
  hist: DayMetrics[],
  recoverScore: number,
): NextRunSession {
  const paces = runPaces(day, hist);
  const spec = plan.week[runsCompleted % plan.week.length];
  let type = spec.type;
  let note = spec.note;
  let gated = false;
  let gateNote: string | undefined;

  const isHard = type === "tempo" || type === "intervall";
  if (recoverScore < 60 && (isHard || type === "long")) {
    type = recoverScore < 50 ? "recovery" : "easy";
    gated = true;
    gateNote = `Recovery ${Math.round(
      recoverScore,
    )}/100 → harte Einheit auf ${RUN_KIND_META[type].label} reduziert. Score schützt dich.`;
    note = "Bewusst locker — Intensität verschoben, bis die Erholung zurück ist.";
  } else if (recoverScore < 72 && type === "intervall") {
    type = "tempo";
    gated = true;
    gateNote = `Recovery moderat → Intervalle auf einen kontrollierten Tempolauf gedeckelt.`;
  }

  const paceSecPerKm = paces[type];
  const estMinutes = Math.round((spec.km * paceSecPerKm) / 60);
  return { type, km: spec.km, note, paceSecPerKm, estMinutes, gated, gateNote };
}

// ============================================================
// RUN STATS — weekly / monthly volume + personal bests
// ============================================================

export interface RunPB {
  label: string;
  km: number;
  timeSec: number | null;
  paceSecPerKm: number | null;
}
export interface RunStats {
  totalKm: number;
  weekKm: number;
  monthKm: number;
  runCount: number;
  longestKm: number;
  avgPaceSecPerKm: number | null;
  pbs: RunPB[];
}

const PB_DEFS: { label: string; km: number }[] = [
  { label: "5 km", km: 5 },
  { label: "10 km", km: 10 },
  { label: "Halbmarathon", km: 21.1 },
  { label: "Marathon", km: 42.2 },
];

export function runStats(runs: RunSession[], todayIso: string): RunStats {
  const done = runs.filter((r) => r.completed);
  const totalKm = round(done.reduce((s, r) => s + r.distanceKm, 0), 1);
  const weekKm = round(
    done.filter((r) => daysAgo(r.date, todayIso) < 7).reduce((s, r) => s + r.distanceKm, 0),
    1,
  );
  const monthKm = round(
    done.filter((r) => daysAgo(r.date, todayIso) < 30).reduce((s, r) => s + r.distanceKm, 0),
    1,
  );
  const longestKm = done.length ? round(Math.max(...done.map((r) => r.distanceKm)), 1) : 0;
  const paces = done.filter((r) => r.distanceKm >= 1).map((r) => r.avgPaceSecPerKm);
  const avgPaceSecPerKm = paces.length ? Math.round(mean(paces)) : null;

  const pbs: RunPB[] = PB_DEFS.map((d) => {
    const eligible = done.filter((r) => r.distanceKm >= d.km - 0.05 && r.avgPaceSecPerKm > 0);
    if (!eligible.length) return { label: d.label, km: d.km, timeSec: null, paceSecPerKm: null };
    const best = eligible.reduce((a, b) => (a.avgPaceSecPerKm <= b.avgPaceSecPerKm ? a : b));
    return {
      label: d.label,
      km: d.km,
      paceSecPerKm: best.avgPaceSecPerKm,
      timeSec: Math.round(best.avgPaceSecPerKm * d.km),
    };
  });

  return { totalKm, weekKm, monthKm, runCount: done.length, longestKm, avgPaceSecPerKm, pbs };
}

// ============================================================
// GYM — workout builder
// ============================================================

export type WorkoutGoal = "kraft" | "hypertrophie" | "ausdauer" | "ganzkörper" | "mobility" | "rehab";
export type EquipmentScope = "gym" | "home" | "bodyweight";

export interface WorkoutBuilderParams {
  goal: WorkoutGoal;
  durationMin: number; // 20 | 30 | 45 | 60
  equipment: EquipmentScope;
  level: Difficulty;
  muscleFocus: string[]; // [] = automatisch / ganzkörper
}

export interface BuiltSet {
  reps?: number;
  weightHint?: string; // monochrome textual load hint (no fake kg from devices)
  durationSec?: number;
  rpe: number;
  restSec: number;
}
export interface BuiltBlock {
  exerciseId: string;
  name: string;
  muscleGroups: string[];
  sets: BuiltSet[];
  supersetWith?: string; // name of the paired exercise
  note?: string;
}
export interface BuiltWorkout {
  title: string;
  goal: WorkoutGoal;
  blocks: BuiltBlock[];
  estimatedLoad: number;
  estimatedDurationMin: number;
  recoveryGated: boolean;
  rationale: string;
}

const HOME_EQUIPMENT = new Set([
  "Kurzhanteln",
  "Kurzhantel",
  "Kettlebell",
  "Theraband",
  "Bank",
  "Box",
  "Faszienrolle",
  "Schrägbank",
]);

function equipmentAllowed(e: Exercise, scope: EquipmentScope): boolean {
  if (scope === "gym") return true;
  if (e.equipment.length === 0) return true;
  if (scope === "bodyweight") return false;
  return e.equipment.every((eq) => HOME_EQUIPMENT.has(eq));
}

const GOAL_CATEGORIES: Record<WorkoutGoal, Exercise["category"][]> = {
  kraft: ["strength"],
  hypertrophie: ["strength"],
  ausdauer: ["strength", "recovery"],
  ganzkörper: ["strength", "recovery"],
  mobility: ["mobility", "recovery"],
  rehab: ["recovery", "mobility"],
};

const GOAL_SCHEME: Record<
  WorkoutGoal,
  { sets: number; reps?: number; durationSec?: number; rpe: number; rest: number; count: number; load: string }
> = {
  kraft: { sets: 5, reps: 5, rpe: 8, rest: 150, count: 5, load: "schwer (≈85 %)" },
  hypertrophie: { sets: 4, reps: 10, rpe: 8, rest: 75, count: 6, load: "mittel (≈70 %)" },
  ausdauer: { sets: 3, reps: 18, rpe: 7, rest: 45, count: 5, load: "leicht, zügig" },
  ganzkörper: { sets: 4, reps: 8, rpe: 7, rest: 90, count: 5, load: "mittel" },
  mobility: { sets: 2, durationSec: 60, rpe: 4, rest: 25, count: 6, load: "Eigengewicht" },
  rehab: { sets: 3, reps: 12, rpe: 5, rest: 45, count: 5, load: "leicht, sauber" },
};

const COUNT_FOR_DURATION: Record<number, number> = { 20: 3, 30: 4, 45: 5, 60: 6 };

export function buildWorkout(
  params: WorkoutBuilderParams,
  day: DayMetrics,
  recoverScore: number,
  weather?: WeatherContext,
): BuiltWorkout {
  const scheme = GOAL_SCHEME[params.goal];
  const cats = GOAL_CATEGORIES[params.goal];
  const rng = rngFrom(
    hashStr(`${params.goal}|${params.equipment}|${params.level}|${params.muscleFocus.join(",")}|${day.date}`),
  );

  let pool = EXERCISE_LIBRARY.filter(
    (e) =>
      e.pillar === "move" &&
      cats.includes(e.category) &&
      DIFF_RANK[e.difficulty] <= DIFF_RANK[params.level] &&
      equipmentAllowed(e, params.equipment),
  );
  if (params.muscleFocus.length) {
    const focusHits = pool.filter((e) =>
      e.muscleGroups.some((m) => params.muscleFocus.some((f) => m.includes(f))),
    );
    if (focusHits.length >= 3) pool = focusHits;
  }

  // Recovery gating: low recovery → fewer sets, softer RPE, prefer prep/recovery work.
  const gated = recoverScore < 60;
  if (gated) {
    const soft = pool.filter((e) => e.category === "recovery" || e.category === "mobility" || e.loadPerSet <= 5);
    if (soft.length >= 3) pool = soft;
  }

  // Weather gating: extreme conditions → prefer indoor/mobility/recovery work.
  const weatherExtreme =
    weather != null &&
    (weather.condition === "storm" ||
      weather.condition === "rain" ||
      weather.temperatureCelsius >= 33 ||
      weather.temperatureCelsius <= -5);
  if (weatherExtreme) {
    const indoor = pool.filter(
      (e) =>
        e.category === "recovery" ||
        e.category === "mobility" ||
        e.equipment.length === 0 ||
        (params.equipment !== "bodyweight" && e.equipment.every((eq) => HOME_EQUIPMENT.has(eq))),
    );
    if (indoor.length >= 3) pool = indoor;
  }

  // Deterministic shuffle, then take target count.
  const shuffled = [...pool].sort(() => rng() - 0.5);
  const targetCount = Math.min(COUNT_FOR_DURATION[params.durationMin] ?? scheme.count, shuffled.length);
  const picked = shuffled.slice(0, targetCount);

  const setCount = gated ? Math.max(2, scheme.sets - 1) : scheme.sets;
  const rpe = gated ? Math.max(4, scheme.rpe - 2) : scheme.rpe;

  const blocks: BuiltBlock[] = picked.map((e, i) => {
    const sets: BuiltSet[] = Array.from({ length: setCount }, (_, si) => ({
      reps: scheme.reps,
      durationSec: scheme.durationSec,
      weightHint: scheme.durationSec ? undefined : scheme.load,
      rpe: clampN(rpe + (si === setCount - 1 && !gated ? 1 : 0), 3, 10),
      restSec: scheme.rest,
    }));
    // Pair accessory lifts into supersets for hypertrophie/ganzkörper time-saving.
    const superset =
      (params.goal === "hypertrophie" || params.goal === "ganzkörper") &&
      i % 2 === 1 &&
      picked[i - 1]
        ? picked[i - 1].name
        : undefined;
    return {
      exerciseId: e.id,
      name: e.name,
      muscleGroups: e.muscleGroups,
      sets,
      supersetWith: superset,
    };
  });

  const estimatedLoad = blocks.reduce((s, b) => {
    const ex = EXERCISE_LIBRARY.find((e) => e.id === b.exerciseId);
    return s + (ex ? ex.loadPerSet * b.sets.length : 0);
  }, 0);
  const estimatedDurationMin = Math.round(
    blocks.reduce((s, b) => s + b.sets.length * ((b.sets[0].restSec ?? 60) + 40), 0) / 60,
  );

  const goalTitle: Record<WorkoutGoal, string> = {
    kraft: "Kraft",
    hypertrophie: "Hypertrophie",
    ausdauer: "Kraftausdauer",
    ganzkörper: "Ganzkörper",
    mobility: "Mobility",
    rehab: "Reha & Prävention",
  };
  const rationale = gated
    ? `Recovery ${Math.round(recoverScore)}/100 → Volumen reduziert, RPE gedeckelt, gelenkschonende Auswahl. Der Score steuert die Härte.`
    : `Auf ${goalTitle[params.goal]} (${params.level}) abgestimmt, ${params.durationMin} Min, ${
        params.equipment === "gym" ? "Studio" : params.equipment === "home" ? "Home-Equipment" : "nur Körpergewicht"
      }.`;

  return {
    title: `${goalTitle[params.goal]} · ${params.durationMin} Min`,
    goal: params.goal,
    blocks,
    estimatedLoad: Math.round(estimatedLoad),
    estimatedDurationMin,
    recoveryGated: gated,
    rationale,
  };
}

// ============================================================
// WORKOUT TEMPLATES (ready-made splits)
// ============================================================

export interface WorkoutTemplate {
  id: string;
  title: string;
  subtitle: string;
  goal: WorkoutGoal;
  exerciseIds: string[];
}

export const WORKOUT_TEMPLATES: WorkoutTemplate[] = [
  {
    id: "tpl-push",
    title: "Push (Drücken)",
    subtitle: "Brust · Schultern · Trizeps",
    goal: "hypertrophie",
    exerciseIds: ["ex-bench-press", "ex-ohp", "ex-incline-press", "ex-db-shoulder-press", "ex-pushup"],
  },
  {
    id: "tpl-pull",
    title: "Pull (Ziehen)",
    subtitle: "Rücken · Bizeps",
    goal: "hypertrophie",
    exerciseIds: ["ex-pullup", "ex-bent-row", "ex-lat-pulldown", "ex-db-row", "ex-farmer-carry"],
  },
  {
    id: "tpl-legs",
    title: "Legs (Beine)",
    subtitle: "Quadrizeps · Gesäß · Hamstrings",
    goal: "kraft",
    exerciseIds: ["ex-back-squat", "ex-rdl", "ex-hip-thrust", "ex-split-squat", "ex-calf-raise"],
  },
  {
    id: "tpl-upper",
    title: "Upper Body",
    subtitle: "Kompletter Oberkörper",
    goal: "ganzkörper",
    exerciseIds: ["ex-bench-press", "ex-bent-row", "ex-ohp", "ex-lat-pulldown", "ex-db-row"],
  },
  {
    id: "tpl-lower",
    title: "Lower Body",
    subtitle: "Beine & Hüfte",
    goal: "kraft",
    exerciseIds: ["ex-back-squat", "ex-deadlift", "ex-hip-thrust", "ex-lunge", "ex-calf-raise"],
  },
  {
    id: "tpl-fullbody",
    title: "Full Body",
    subtitle: "Effizientes Ganzkörper-Training",
    goal: "ganzkörper",
    exerciseIds: ["ex-goblet-squat", "ex-pushup", "ex-db-row", "ex-romanian-kb-swing", "ex-plank"],
  },
  {
    id: "tpl-hybrid",
    title: "Hybrid (Kraft + Kondition)",
    subtitle: "Kraft trifft Ausdauer",
    goal: "ausdauer",
    exerciseIds: ["ex-romanian-kb-swing", "ex-goblet-squat", "ex-farmer-carry", "ex-step-up", "ex-pushup"],
  },
  {
    id: "tpl-prehab",
    title: "Prehab & Stabilität",
    subtitle: "Verletzungsprävention, Rumpf",
    goal: "rehab",
    exerciseIds: ["ex-nordic-curl", "ex-band-walk", "ex-dead-bug", "ex-bird-dog", "ex-tibialis-raise"],
  },
];

/** Turn a template into a runnable workout, score-gated like the builder. */
export function templateToWorkout(
  tpl: WorkoutTemplate,
  level: Difficulty,
  day: DayMetrics,
  recoverScore: number,
): BuiltWorkout {
  const scheme = GOAL_SCHEME[tpl.goal];
  const gated = recoverScore < 60;
  const setCount = gated ? Math.max(2, scheme.sets - 1) : scheme.sets;
  const rpe = gated ? Math.max(4, scheme.rpe - 2) : scheme.rpe;

  const blocks: BuiltBlock[] = tpl.exerciseIds
    .map((id) => EXERCISE_LIBRARY.find((e) => e.id === id))
    .filter((e): e is Exercise => !!e)
    .map((e) => ({
      exerciseId: e.id,
      name: e.name,
      muscleGroups: e.muscleGroups,
      sets: Array.from({ length: setCount }, () => ({
        reps: scheme.reps,
        durationSec: scheme.durationSec,
        weightHint: scheme.durationSec ? undefined : scheme.load,
        rpe,
        restSec: scheme.rest,
      })),
    }));

  const estimatedLoad = blocks.reduce((s, b) => {
    const ex = EXERCISE_LIBRARY.find((e) => e.id === b.exerciseId);
    return s + (ex ? ex.loadPerSet * b.sets.length : 0);
  }, 0);
  const estimatedDurationMin = Math.round(
    blocks.reduce((s, b) => s + b.sets.length * ((b.sets[0].restSec ?? 60) + 40), 0) / 60,
  );

  return {
    title: tpl.title,
    goal: tpl.goal,
    blocks,
    estimatedLoad: Math.round(estimatedLoad),
    estimatedDurationMin,
    recoveryGated: gated,
    rationale: gated
      ? `Recovery niedrig → ${tpl.title} mit reduziertem Volumen und gedeckeltem RPE.`
      : `${tpl.title} · ${level}. Vorlage als Startpunkt — passe Last & Wiederholungen im Player an.`,
  };
}

// ============================================================
// PROGRESSION — 1RM, PRs, volume per muscle group
// ============================================================

/** Epley estimated 1-rep-max. */
export function estimate1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return round(weightKg * (1 + reps / 30), 1);
}

export interface PersonalRecord {
  exerciseId: string;
  name: string;
  bestWeightKg: number;
  best1RM: number;
  bestReps: number;
  lastDate: string;
}

export function personalRecords(sessions: WorkoutSession[]): PersonalRecord[] {
  const byEx = new Map<string, PersonalRecord>();
  for (const s of sessions) {
    for (const set of s.sets) {
      if (!set.done || !set.weightKg || !set.reps) continue;
      const ex = EXERCISE_LIBRARY.find((e) => e.id === set.exerciseId);
      const name = ex?.name ?? set.exerciseId;
      const e1rm = estimate1RM(set.weightKg, set.reps);
      const cur = byEx.get(set.exerciseId);
      if (!cur || e1rm > cur.best1RM) {
        byEx.set(set.exerciseId, {
          exerciseId: set.exerciseId,
          name,
          bestWeightKg: set.weightKg,
          best1RM: e1rm,
          bestReps: set.reps,
          lastDate: s.date,
        });
      }
    }
  }
  return [...byEx.values()].sort((a, b) => b.best1RM - a.best1RM);
}

export interface MuscleVolume {
  muscle: string;
  sets: number;
  volumeKg: number;
}

/** Weekly training volume distributed across muscle groups. */
export function volumeByMuscle(
  sessions: WorkoutSession[],
  todayIso: string,
  windowDays = 7,
): MuscleVolume[] {
  const map = new Map<string, MuscleVolume>();
  for (const s of sessions) {
    if (daysAgo(s.date, todayIso) >= windowDays) continue;
    for (const set of s.sets) {
      if (!set.done) continue;
      const ex = EXERCISE_LIBRARY.find((e) => e.id === set.exerciseId);
      if (!ex) continue;
      const vol = (set.weightKg ?? 0) * (set.reps ?? 0);
      for (const m of ex.muscleGroups) {
        const cur = map.get(m) ?? { muscle: m, sets: 0, volumeKg: 0 };
        cur.sets += 1;
        cur.volumeKg += vol;
        map.set(m, cur);
      }
    }
  }
  return [...map.values()]
    .map((m) => ({ ...m, volumeKg: Math.round(m.volumeKg) }))
    .sort((a, b) => b.sets - a.sets);
}

// ============================================================
// RUNNING ↔ MOVE BRIDGE
// ============================================================

/**
 * Running context for the Move pillar.
 *
 * Computes running-specific Move metrics from stored `RunActivity` entries
 * and an optional `RunningPlan`, then surfaces them alongside the existing
 * Move-pillar data (load, injury risk, HR zones) so the Move feature screen
 * has a single composable entry-point for all movement data.
 *
 * - `weekKm` / `totalKm` come from `buildRunDashboard`
 * - `nextWorkout` is plan-aware and recovery-adapted via `adaptDailyWorkout`
 * - `acwr` re-uses the existing Move load ACWR formula for consistency
 *
 * hist must include today as its last element (history contract).
 */
export interface RunningMoveContext {
  weekKm: number;
  totalKm: number;
  avgPaceSecPerKm: number;
  acwr: number;
  nextWorkout: RunningWorkout | null;
  recentActivities: RunActivity[];
}

export function runningContextForMove(
  hist: DayMetrics[],
  activities: RunActivity[],
  plan?: RunningPlan | null,
  score?: { total: number; pillars: { recover: { score: number } } },
): RunningMoveContext {
  const today = hist[hist.length - 1];

  const dashboard = buildRunDashboard(hist, activities);

  let nextWorkout: RunningWorkout | null = dashboard.nextWorkout;
  if (plan && score) {
    const adapted = adaptDailyWorkout(plan, today, hist, score);
    nextWorkout = adapted.workout;
  }

  const acuteLoad  = mean(hist.slice(-7).map((d) => d.trainingLoad));
  const chronicLoad = mean(hist.slice(-28).map((d) => d.trainingLoad)) || acuteLoad;
  const acwr = chronicLoad > 0 ? round(acuteLoad / chronicLoad, 2) : 1;

  return {
    weekKm:            dashboard.weekKm,
    totalKm:           dashboard.totalKm,
    avgPaceSecPerKm:   dashboard.avgPaceSecPerKm,
    acwr,
    nextWorkout,
    recentActivities:  dashboard.recentActivities,
  };
}
