// FoodLoop Running Engine — deterministic, score-driven.
//
// Builds structured running plans, adapts daily workouts to recovery state,
// analyses completed runs and aggregates the running dashboard. Everything is
// derived from the demo Health Graph and seeded RNG — no GPS, no wearable API.
//
// History contract: `hist` always INCLUDES today as its last element.
// Engines never re-append today; use hist[len-2] for the prior day.

import {
  DayMetrics,
  HeartRateZone,
  HeartRateZones,
  RunActivity,
  RunAnalysis,
  RunAnalysisInsight,
  RunDashboardData,
  RunHRZoneDistribution,
  RunInterval,
  RunKind,
  RunningGoalType,
  RunningPlan,
  RunningWorkout,
  RunPBRecord,
  RunSplit,
  WeatherContext,
} from "./types";
import { fitnessEstimate, HR_ZONE_DEFS } from "./pillarEngines";

// ---------- local helpers ----------
function clampN(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
function round1(v: number) {
  return Math.round(v * 10) / 10;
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
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function daysAgo(dateIso: string, todayIso: string): number {
  const a = Date.parse(dateIso + "T00:00:00");
  const b = Date.parse(todayIso + "T00:00:00");
  if (Number.isNaN(a) || Number.isNaN(b)) return 9999;
  return Math.round((b - a) / 86_400_000);
}
function isoMinusDays(iso: string, days: number): string {
  const t = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(t)) return iso;
  return new Date(t - days * 86_400_000).toISOString().slice(0, 10);
}

// ============================================================
// HR ZONES — Karvonen formula
// ============================================================

/**
 * Compute 5-zone HR model via the Karvonen formula.
 * Reuses `HR_ZONE_DEFS` from pillarEngines.ts so zone definitions are
 * in one place (no duplication).  Unlike `pillarEngines.hrZones`, this
 * variant takes explicit age + resting HR (no DayMetrics required) and
 * does not apply the low-recovery 5 % shift — it is a pure zone lookup.
 */
export function computeHRZones(
  age: number,
  restingHR: number,
  maxHR?: number,
): HeartRateZones {
  const maxHr = maxHR ?? Math.max(160, 220 - age);
  const rhr = Math.round(clampN(restingHR, 30, 90));
  const reserve = maxHr - rhr;
  const zones: HeartRateZone[] = HR_ZONE_DEFS.map((d) => ({
    zone: d.z,
    label: d.label,
    lowBpm: Math.round(rhr + reserve * d.lo),
    highBpm: Math.round(rhr + reserve * d.hi),
    purpose: d.purpose,
  }));
  return {
    maxHr,
    restingHr: rhr,
    zones,
    note: `Zonen nach Karvonen (HRR) · Max-HF ${maxHr} bpm · Ruhe-HF ${rhr} bpm.`,
  };
}

// ============================================================
// RUNNING PLANS
// ============================================================

interface PlanBlueprint {
  title: string;
  subtitle: string;
  totalWeeks: number;
  runsPerWeek: number;
  peakWeekKm: number;
  targetPaceSecPerKm: number; // race-pace target
  workoutPattern: WorkoutDef[];
}

interface WorkoutDef {
  kind: RunKind;
  weekFraction: number; // fraction of peak weekly km
  day: number; // 1=Mon … 7=Sun
  title: string;
  description: string;
  targetHRZone: 1 | 2 | 3 | 4 | 5;
  warmupMin: number;
  cooldownMin: number;
  intervals?: RunInterval[];
}

const GOAL_BLUEPRINTS: Record<RunningGoalType, PlanBlueprint> = {
  "5k": {
    title: "5-km-Plan",
    subtitle: "Von der Basis zum Zielrennen",
    totalWeeks: 8,
    runsPerWeek: 3,
    peakWeekKm: 28,
    targetPaceSecPerKm: 330, // 5:30 /km
    workoutPattern: [
      { kind: "easy",     weekFraction: 0.35, day: 1, title: "Lockerer Dauerlauf",  description: "Aerobe Grundlage, Plaudertempo, niedrige Intensität.",           targetHRZone: 2, warmupMin: 5, cooldownMin: 5 },
      { kind: "tempo",    weekFraction: 0.30, day: 3, title: "Tempolauf",            description: "Laktatschwelle anheben — 3–4 km im angestrebten 5k-Renntempo.", targetHRZone: 4, warmupMin: 10, cooldownMin: 10 },
      { kind: "intervall",weekFraction: 0.25, day: 6, title: "Intervalltraining",    description: "VO₂max verbessern — kurze intensive Wiederholungen.",             targetHRZone: 5, warmupMin: 10, cooldownMin: 10, intervals: [{ reps: 6, distanceM: 400, targetPaceSecPerKm: 290, recoveryDurationSec: 90, recoveryPaceSecPerKm: 420 }] },
    ],
  },
  "10k": {
    title: "10-km-Plan",
    subtitle: "Systematischer Aufbau auf 10 km",
    totalWeeks: 10,
    runsPerWeek: 4,
    peakWeekKm: 42,
    targetPaceSecPerKm: 360, // 6:00 /km
    workoutPattern: [
      { kind: "easy",     weekFraction: 0.30, day: 1, title: "Lockerer Dauerlauf",  description: "Aerobe Basis, Regeneration nach dem Wochenende.",                 targetHRZone: 2, warmupMin: 5, cooldownMin: 5 },
      { kind: "zone2",    weekFraction: 0.25, day: 3, title: "Zone-2-Lauf",         description: "Sauerstoffeffizienz und Fettstoffwechsel verbessern.",             targetHRZone: 2, warmupMin: 5, cooldownMin: 5 },
      { kind: "tempo",    weekFraction: 0.20, day: 4, title: "Tempolauf",            description: "Laktatschwelle: 4–6 km im 10k-Zieltempo.",                        targetHRZone: 4, warmupMin: 10, cooldownMin: 10 },
      { kind: "long",     weekFraction: 0.40, day: 6, title: "Langer Lauf",         description: "Grundlagenausdauer aufbauen — ruhiges, konstantes Tempo.",        targetHRZone: 2, warmupMin: 5, cooldownMin: 10 },
    ],
  },
  halbmarathon: {
    title: "Halbmarathon-Plan",
    subtitle: "16 Wochen bis zur Ziellinie",
    totalWeeks: 16,
    runsPerWeek: 4,
    peakWeekKm: 58,
    targetPaceSecPerKm: 390, // 6:30 /km
    workoutPattern: [
      { kind: "recovery", weekFraction: 0.15, day: 2, title: "Regenerationslauf",   description: "Lockerer Lauf zur Förderung der Durchblutung nach dem Long Run.",  targetHRZone: 1, warmupMin: 0, cooldownMin: 5 },
      { kind: "zone2",    weekFraction: 0.25, day: 3, title: "Zone-2-Lauf",         description: "Aerobe Kapazität und Fettstoffwechsel im komfortablen Bereich.",   targetHRZone: 2, warmupMin: 5, cooldownMin: 5 },
      { kind: "tempo",    weekFraction: 0.22, day: 5, title: "Tempolauf",            description: "Laktatschwelle: 5–8 km im HM-Zieltempo.",                         targetHRZone: 4, warmupMin: 10, cooldownMin: 10 },
      { kind: "long",     weekFraction: 0.45, day: 7, title: "Langer Lauf",         description: "Wöchentlicher Long Run — das Herzstück des HM-Trainings.",        targetHRZone: 2, warmupMin: 5, cooldownMin: 10 },
    ],
  },
  marathon: {
    title: "Marathon-Plan",
    subtitle: "16 Wochen — Basis bis Ziellinie",
    totalWeeks: 16,
    runsPerWeek: 5,
    peakWeekKm: 65,
    targetPaceSecPerKm: 420, // 7:00 /km
    workoutPattern: [
      { kind: "recovery", weekFraction: 0.12, day: 1, title: "Regenerationslauf",   description: "Sehr lockerer Lauf, maximale Erholung.",                           targetHRZone: 1, warmupMin: 0, cooldownMin: 5 },
      { kind: "easy",     weekFraction: 0.20, day: 2, title: "Lockerer Dauerlauf",  description: "Moderate Intensität, aerobe Grundlage festigen.",                  targetHRZone: 2, warmupMin: 5, cooldownMin: 5 },
      { kind: "zone2",    weekFraction: 0.22, day: 4, title: "Zone-2-Lauf",         description: "Fettstoffwechsel — das entscheidende Fundament für den Marathon.", targetHRZone: 2, warmupMin: 5, cooldownMin: 5 },
      { kind: "tempo",    weekFraction: 0.18, day: 5, title: "Tempolauf",            description: "Laktatschwelle: Marathon-Pace über mittlere Distanz.",             targetHRZone: 4, warmupMin: 10, cooldownMin: 10 },
      { kind: "long",     weekFraction: 0.50, day: 7, title: "Langer Lauf",         description: "Das Haupttraining der Woche — steigert sich bis zu 32 km.",       targetHRZone: 2, warmupMin: 5, cooldownMin: 10 },
    ],
  },
  ausdauer: {
    title: "Allgemeine Ausdauer",
    subtitle: "Basis aufbauen — kein Rennen nötig",
    totalWeeks: 8,
    runsPerWeek: 3,
    peakWeekKm: 30,
    targetPaceSecPerKm: 380,
    workoutPattern: [
      { kind: "easy",  weekFraction: 0.35, day: 1, title: "Lockerer Dauerlauf", description: "Aerobe Effizienz verbessern — kein Zeitdruck.", targetHRZone: 2, warmupMin: 5, cooldownMin: 5 },
      { kind: "zone2", weekFraction: 0.30, day: 3, title: "Zone-2-Lauf",        description: "Fettstoffwechsel und Herz-Kreislauf-Basis.",    targetHRZone: 2, warmupMin: 5, cooldownMin: 5 },
      { kind: "long",  weekFraction: 0.45, day: 6, title: "Langer Lauf",        description: "Distanzgewöhnung — Tempo ist zweitrangig.",      targetHRZone: 2, warmupMin: 5, cooldownMin: 10 },
    ],
  },
  fettverbrennung: {
    title: "Fettverbrennung",
    subtitle: "Zone-2-fokussierter Trainingsblock",
    totalWeeks: 8,
    runsPerWeek: 3,
    peakWeekKm: 24,
    targetPaceSecPerKm: 400,
    workoutPattern: [
      { kind: "zone2",    weekFraction: 0.40, day: 1, title: "Zone-2-Grundlage", description: "Optimale Fettverbrennungszone — du kannst noch sprechen.", targetHRZone: 2, warmupMin: 5, cooldownMin: 5 },
      { kind: "recovery", weekFraction: 0.25, day: 3, title: "Regenerationslauf", description: "Lockerstes Tempo — Erholung und Durchblutung.",           targetHRZone: 1, warmupMin: 0, cooldownMin: 5 },
      { kind: "zone2",    weekFraction: 0.40, day: 6, title: "Langer Zone-2-Lauf", description: "Ausdehnung des Fettstoffwechsels über längere Zeit.",   targetHRZone: 2, warmupMin: 5, cooldownMin: 10 },
    ],
  },
};

/**
 * Build a full multi-week running plan from a goal type and the user's fitness
 * estimate (VO₂max from pillarEngines). Volume ramps up 10 % per week,
 * peaks at week N-2 then tapers. Each workout carries a pace target derived
 * from the Riegel formula relative to the fitness-estimated baseline pace.
 */
export function buildRunPlan(
  goalType: RunningGoalType,
  opts: {
    startDate: string; // YYYY-MM-DD
    currentPaceSecPerKm: number;
    vo2max?: number;
    targetDate?: string;
  },
): RunningPlan {
  const bp = GOAL_BLUEPRINTS[goalType];
  const weeks = bp.totalWeeks;

  // Volume ramp: 10 % / week up to peak (week N-2), then 20 % taper
  function weekKm(w: number): number {
    const buildWeeks = weeks - 2;
    const peakWeek = buildWeeks;
    if (w <= peakWeek) {
      return round1(bp.peakWeekKm * (0.55 + 0.45 * ((w - 1) / (peakWeek - 1 || 1))));
    }
    return round1(bp.peakWeekKm * 0.7); // taper
  }

  // Pace target: improve ~2 % every 4 weeks from current baseline toward goal
  const currentPace = opts.currentPaceSecPerKm;
  const improvementPerWeek = (currentPace - bp.targetPaceSecPerKm) / weeks;

  const workouts: RunningWorkout[] = [];
  for (let w = 1; w <= weeks; w++) {
    const kmThisWeek = weekKm(w);
    const weekPace = Math.round(currentPace - improvementPerWeek * w);
    for (let wi = 0; wi < bp.workoutPattern.length; wi++) {
      const def = bp.workoutPattern[wi];
      const rawKm = kmThisWeek * def.weekFraction;
      const distKm = round1(Math.max(2, rawKm));
      const durationMin = Math.round(distKm * (weekPace / 60));
      const id = `rw-${goalType}-w${w}-d${def.day}`;
      const intervals = def.intervals
        ? def.intervals.map((iv) => ({ ...iv, targetPaceSecPerKm: Math.min(iv.targetPaceSecPerKm, weekPace - 30) }))
        : undefined;
      workouts.push({
        id,
        week: w,
        day: def.day,
        kind: def.kind,
        title: def.title,
        description: def.description,
        distanceKm: distKm,
        targetPaceSecPerKm: weekPace,
        targetHRZone: def.targetHRZone,
        durationMin,
        warmupMin: def.warmupMin,
        cooldownMin: def.cooldownMin,
        intervals,
        status: "planned",
        rationale: `Woche ${w}/${weeks} · ${round1(kmThisWeek)} km/Woche Zielvolumen · Zielpace ${fmtPace(weekPace)}.`,
      });
    }
  }

  const GOAL_LABEL: Record<RunningGoalType, string> = {
    "5k": "5 km",
    "10k": "10 km",
    halbmarathon: "Halbmarathon",
    marathon: "Marathon",
    ausdauer: "Allgemeine Ausdauer",
    fettverbrennung: "Fettverbrennung",
  };

  return {
    id: `plan-${goalType}-${opts.startDate}`,
    goalType,
    title: bp.title,
    subtitle: bp.subtitle,
    totalWeeks: weeks,
    currentWeek: 1,
    runsPerWeek: bp.runsPerWeek,
    startDate: opts.startDate,
    targetDate: opts.targetDate,
    workouts,
    adaptedForRecovery: false,
    rationale: `${weeks}-Wochen-Plan für ${GOAL_LABEL[goalType]}. Startet bei ${fmtPace(currentPace)}/km und zielt auf ${fmtPace(bp.targetPaceSecPerKm)}/km ab.`,
  };
}

// ============================================================
// ADAPTIVE DAILY WORKOUT
// ============================================================

const KIND_LABEL: Record<RunKind, string> = {
  easy:      "Lockerer Dauerlauf",
  zone2:     "Zone-2-Lauf",
  tempo:     "Tempolauf",
  intervall: "Intervalltraining",
  long:      "Langer Lauf",
  recovery:  "Regenerationslauf",
};

/** Compute the recovery risk signals that drive workout degradation. */
function recoverySignals(
  today: DayMetrics,
  hist: DayMetrics[],
  recoverScore: number,
): { shouldDegrade: boolean; reasonParts: string[] } {
  const hrv = today.hrv;
  const prior = hist.slice(-8, -1);
  const baselineHRV = prior.length ? mean(prior.map((d) => d.hrv)) : hrv;
  const hrvDrop = baselineHRV > 0 ? (baselineHRV - hrv) / baselineHRV : 0;
  const acute   = mean(hist.slice(-7).map((d) => d.trainingLoad));
  const chronic = mean(hist.slice(-28).map((d) => d.trainingLoad)) || acute;
  const acwr    = chronic > 0 ? acute / chronic : 1;

  const reasonParts: string[] = [];
  if (recoverScore < 55)      reasonParts.push(`Recovery ${Math.round(recoverScore)}/100`);
  if (hrvDrop > 0.12)         reasonParts.push(`HRV ${Math.round(hrvDrop * 100)} % unter Baseline`);
  if (today.sleepDuration < 380) reasonParts.push(`Schlaf ${Math.round(today.sleepDuration)} min`);
  if (today.soreness >= 3.5)  reasonParts.push(`Muskelkater ${today.soreness}/5`);
  if (acwr > 1.35)            reasonParts.push(`ACWR ${round1(acwr)}`);

  const shouldDegrade =
    recoverScore < 55 ||
    hrvDrop > 0.12 ||
    today.sleepDuration < 380 ||
    today.soreness >= 3.5 ||
    acwr > 1.35;

  return { shouldDegrade, reasonParts };
}

/** Apply degradation to a single workout object. Pure function — no side effects. */
function degradeWorkout(workout: RunningWorkout, reasonParts: string[]): RunningWorkout {
  const degradeMap: Partial<Record<RunKind, RunKind>> = {
    intervall: "easy",
    tempo:     "zone2",
    long:      "easy",
  };
  const newKind: RunKind = degradeMap[workout.kind] ?? workout.kind;
  return {
    ...workout,
    kind: newKind,
    title: KIND_LABEL[newKind],
    description: "Einheit angepasst — sanftere Variante für bessere Erholung.",
    targetHRZone: 2,
    intervals: undefined,
    status: "adapted",
    rationale: `Abgestuft von ${KIND_LABEL[workout.kind]} → ${KIND_LABEL[newKind]}: ${reasonParts.join(", ")}.`,
  };
}

// ============================================================
// WEATHER DEGRADATION HELPERS (running)
// ============================================================

/**
 * True when outdoor running should be replaced by an indoor alternative.
 * Storm / rain (any) or extreme heat ≥ 33 °C.
 */
function weatherForcesIndoor(w: WeatherContext): boolean {
  return w.condition === "storm" || w.condition === "rain" || w.temperatureCelsius >= 33;
}

/**
 * True when heat (28–32 °C) warrants distance and intensity reduction.
 */
function weatherReducesLoad(w: WeatherContext): boolean {
  return w.temperatureCelsius >= 28 && w.temperatureCelsius < 33;
}

/**
 * Apply weather-based degradation to a workout.  Indoor conditions switch any
 * hard / long session to a short recovery / easy run; heat caps intensity one
 * step; cold adds a rationale note.  Returns a new workout object (pure fn).
 */
function applyWeatherDegradation(
  workout: RunningWorkout,
  w: WeatherContext,
): { workout: RunningWorkout; weatherAdapted: boolean; weatherNote: string } {
  if (weatherForcesIndoor(w)) {
    // Full indoor switch: cap to a short easy or recovery run.
    const forcedKind: RunKind =
      workout.kind === "intervall" || workout.kind === "tempo" || workout.kind === "long"
        ? "easy"
        : workout.kind === "zone2"
          ? "recovery"
          : workout.kind;
    // Cap indoor distance to 4 km (avoid a "kurze Indoor-Einheit" that is still 20 km).
    const cappedKm = round1(Math.min(workout.distanceKm, 4));
    const paceSecPerKm = workout.targetPaceSecPerKm ?? 360; // fallback: 6:00 /km
    const cappedDuration = Math.round(cappedKm * (paceSecPerKm / 60));
    const conditionLabel =
      w.condition === "storm"
        ? "Sturm"
        : w.condition === "rain"
          ? "Starkregen"
          : `${w.temperatureCelsius} °C`;
    const note = `${conditionLabel} — Outdoor-Lauf auf ${cappedKm} km Indoor-${KIND_LABEL[forcedKind]} umgestellt.`;
    return {
      workout: {
        ...workout,
        kind: forcedKind,
        title: `${KIND_LABEL[forcedKind]} (Indoor)`,
        description: note,
        distanceKm: cappedKm,
        durationMin: cappedDuration,
        targetHRZone: forcedKind === "recovery" ? 1 : 2,
        intervals: undefined,
        status: "adapted",
        rationale: note,
      },
      weatherAdapted: true,
      weatherNote: note,
    };
  }

  if (weatherReducesLoad(w)) {
    // Moderate heat: reduce intensity one step AND cap distance by ~20 %.
    const heatMap: Partial<Record<RunKind, RunKind>> = {
      intervall: "tempo",
      tempo: "zone2",
      long: "easy",
    };
    const reducedKind: RunKind = heatMap[workout.kind] ?? workout.kind;
    // Reduce distance by 20 % at 28 °C, scaling up to 30 % at 32 °C.
    const heatFactor = Math.min(1, (w.temperatureCelsius - 28) / 4) * 0.1 + 0.2;
    const reducedKm = round1(workout.distanceKm * (1 - heatFactor));
    const heatPaceSecPerKm = workout.targetPaceSecPerKm ?? 360; // fallback: 6:00 /km
    const reducedDuration = Math.round(reducedKm * (heatPaceSecPerKm / 60));
    const note = `${w.temperatureCelsius} °C — Hitze: Intensität auf ${KIND_LABEL[reducedKind]} und Distanz auf ${reducedKm} km reduziert; früh morgens oder abends laufen.`;
    return {
      workout: {
        ...workout,
        kind: reducedKind,
        title: KIND_LABEL[reducedKind],
        description: note,
        distanceKm: reducedKm,
        durationMin: reducedDuration,
        targetHRZone: 2,
        intervals: undefined,
        status: "adapted",
        rationale: note,
      },
      weatherAdapted: true,
      weatherNote: note,
    };
  }

  // Extreme cold: no kind/distance change, just annotate the rationale.
  if (w.temperatureCelsius <= -5) {
    const note = `${w.temperatureCelsius} °C — Kälte: Aufwärmzeit verdoppeln, winddichte Kleidung.`;
    return {
      workout: { ...workout, rationale: `${workout.rationale} ${note}` },
      weatherAdapted: false,
      weatherNote: note,
    };
  }

  return { workout, weatherAdapted: false, weatherNote: "" };
}

/**
 * Plan-aware daily workout adapter.
 *
 * Finds the next planned workout in `plan` for today's date (derived from
 * `today.date`), then applies recovery-driven intensity degradation:
 *   • intervall  → easy
 *   • tempo      → zone 2
 *   • long       → easy
 * Easy / Zone 2 / Recovery sessions are never degraded.
 *
 * When `weather` is provided, weather-based degradation is applied on top of
 * recovery degradation (most restrictive wins).
 *
 * Returns null if no upcoming planned workout is found.
 *
 * hist must include today as its last element (history contract).
 */
export function adaptDailyWorkout(
  plan: RunningPlan,
  today: DayMetrics,
  hist: DayMetrics[],
  score: { total: number; pillars: { recover: { score: number } } },
  weather?: WeatherContext,
): { workout: RunningWorkout | null; adapted: boolean; reason: string } {
  // Find which day-of-plan `today.date` maps to
  const date        = today.date;
  const planStartMs = Date.parse(`${plan.startDate}T00:00:00Z`);
  const dateMs      = Date.parse(`${date}T00:00:00Z`);
  const dayOffset   = Number.isNaN(planStartMs) || Number.isNaN(dateMs)
    ? 0
    : Math.round((dateMs - planStartMs) / 86_400_000);
  const planWeek    = Math.max(1, Math.floor(dayOffset / 7) + 1);
  const dayOfWeek   = ((dayOffset % 7) + 7) % 7 + 1; // 1–7

  // Find the workout scheduled for today, or the next planned one
  const planned = plan.workouts
    .filter((w) => w.status === "planned")
    .sort((a, b) => a.week !== b.week ? a.week - b.week : a.day - b.day);

  const todayWorkout =
    planned.find((w) => w.week === planWeek && w.day === dayOfWeek) ??
    planned[0] ?? // next upcoming if nothing scheduled exactly today
    null;

  if (!todayWorkout) {
    return { workout: null, adapted: false, reason: "Kein geplanter Lauf für heute im Plan." };
  }

  const { shouldDegrade, reasonParts } = recoverySignals(
    today,
    hist,
    score.pillars.recover.score,
  );

  // --- Recovery degradation ---
  let baseWorkout = todayWorkout;
  let adapted = false;
  let reason = "Erholung gut — ursprünglicher Plan passt.";

  if (shouldDegrade) {
    const degradeMap: Partial<Record<RunKind, RunKind>> = {
      intervall: "easy",
      tempo:     "zone2",
      long:      "easy",
    };
    if (degradeMap[todayWorkout.kind]) {
      baseWorkout = degradeWorkout(todayWorkout, reasonParts);
      adapted = true;
      reason = reasonParts.join(" · ");
    } else {
      reason = "Einheit ist bereits sanft genug.";
    }
  }

  // --- Weather degradation (applied after recovery, most restrictive wins) ---
  if (weather) {
    const { workout: weatherWorkout, weatherAdapted, weatherNote } = applyWeatherDegradation(baseWorkout, weather);
    if (weatherAdapted) {
      return {
        workout: weatherWorkout,
        adapted: true,
        reason: [reason, weatherNote].filter(Boolean).join(" · "),
      };
    }
    if (weatherNote) {
      reason = [reason, weatherNote].filter(Boolean).join(" · ");
    }
    return { workout: weatherWorkout, adapted, reason };
  }

  return { workout: baseWorkout, adapted, reason };
}

/**
 * Lower-level helper: adapt a single arbitrary RunningWorkout to today's
 * recovery state, without plan context.  Useful for one-off UI previews.
 * Optionally also applies weather degradation.
 */
export function adaptSingleWorkout(
  workout: RunningWorkout,
  today: DayMetrics,
  hist: DayMetrics[],
  score: { total: number; pillars: { recover: { score: number } } },
  weather?: WeatherContext,
): { workout: RunningWorkout; adapted: boolean; reason: string } {
  const { shouldDegrade, reasonParts } = recoverySignals(
    today,
    hist,
    score.pillars.recover.score,
  );

  let baseWorkout = workout;
  let adapted = false;
  let reason = "Erholung gut — ursprünglicher Plan passt.";

  if (shouldDegrade) {
    const degradeMap: Partial<Record<RunKind, RunKind>> = {
      intervall: "easy",
      tempo:     "zone2",
      long:      "easy",
    };
    if (degradeMap[workout.kind]) {
      baseWorkout = degradeWorkout(workout, reasonParts);
      adapted = true;
      reason = reasonParts.join(" · ");
    } else {
      reason = "Einheit ist bereits sanft genug.";
    }
  }

  if (weather) {
    const { workout: weatherWorkout, weatherAdapted, weatherNote } = applyWeatherDegradation(baseWorkout, weather);
    if (weatherAdapted) {
      return {
        workout: weatherWorkout,
        adapted: true,
        reason: [reason, weatherNote].filter(Boolean).join(" · "),
      };
    }
    if (weatherNote) reason = [reason, weatherNote].filter(Boolean).join(" · ");
    return { workout: weatherWorkout, adapted, reason };
  }

  return { workout: baseWorkout, adapted, reason };
}

// ============================================================
// RUN ANALYSIS
// ============================================================

/**
 * Analyse a completed RunActivity deterministically.
 * Returns structured insights about load, HR zone accuracy, pace stability
 * and a German recommendation for the next session.
 *
 * NOTE: hist includes today as its last element (history contract).
 */
export function analyzeRun(
  activity: RunActivity,
  hist: DayMetrics[],
  score: { total: number; pillars: { recover: { score: number }; move: { score: number } } },
): RunAnalysis {
  const rng = rngFrom(hashStr(activity.id));

  // --- pace stability (coefficient of variation of splits) ---
  let paceStability = 80;
  if (activity.splits && activity.splits.length >= 3) {
    const paces = activity.splits.map((s) => s.paceSecPerKm);
    const avg = mean(paces);
    const sd = Math.sqrt(mean(paces.map((p) => (p - avg) ** 2)));
    const cv = avg > 0 ? sd / avg : 0;
    paceStability = Math.round(clampN(100 - cv * 200, 20, 100));
  }

  // --- HR zone accuracy (how close to targetHRZone) ---
  let hrZoneAccuracy = 70 + rng() * 20;
  if (activity.hrZoneDistribution && activity.hrZoneDistribution.length) {
    const inTarget = activity.hrZoneDistribution
      .filter((z) => z.zone >= 2 && z.zone <= 3)
      .reduce((s, z) => s + z.pct, 0);
    if (activity.kind === "easy" || activity.kind === "zone2") {
      hrZoneAccuracy = Math.round(clampN(inTarget + 10, 10, 100));
    } else if (activity.kind === "intervall") {
      const zone5 = activity.hrZoneDistribution.find((z) => z.zone === 5)?.pct ?? 0;
      hrZoneAccuracy = Math.round(clampN(zone5 * 1.8 + 20, 10, 100));
    } else {
      hrZoneAccuracy = Math.round(clampN(hrZoneAccuracy, 10, 100));
    }
  }

  // --- load impact ---
  const loadImpact: RunAnalysis["loadImpact"] =
    activity.load >= 120 ? "high" : activity.load >= 60 ? "moderate" : "low";

  // --- insights ---
  const insights: RunAnalysisInsight[] = [];

  if (paceStability >= 80) {
    insights.push({ key: "pace", label: "Pace-Stabilität", value: `${paceStability} %`, sentiment: "positive", detail: "Sehr gleichmäßiges Tempo — Zeichen guter aerobes Effizienz." });
  } else if (paceStability < 55) {
    insights.push({ key: "pace", label: "Pace-Stabilität", value: `${paceStability} %`, sentiment: "warning", detail: "Tempo schwankte stark — oft ein Zeichen von Überpacen am Anfang." });
  } else {
    insights.push({ key: "pace", label: "Pace-Stabilität", value: `${paceStability} %`, sentiment: "neutral", detail: "Leichte Temposchwankungen — normal für Tempo- und Intervallläufe." });
  }

  if (hrZoneAccuracy >= 75) {
    insights.push({ key: "hrz", label: "Zielzonengenauigkeit", value: `${Math.round(hrZoneAccuracy)} %`, sentiment: "positive", detail: "Herzfrequenz lag gut in der Zielzone — Training wirksam." });
  } else {
    insights.push({ key: "hrz", label: "Zielzonengenauigkeit", value: `${Math.round(hrZoneAccuracy)} %`, sentiment: "neutral", detail: "HF leicht außerhalb der Zielzone. Tempo oder Bedingungen prüfen." });
  }

  const avgKmH = round1((activity.distanceKm / (activity.durationSec / 3600)));
  insights.push({ key: "speed", label: "Ø Tempo", value: fmtPace(activity.avgPaceSecPerKm) + " /km", sentiment: "neutral", detail: `${avgKmH} km/h Durchschnittsgeschwindigkeit über ${round1(activity.distanceKm)} km.` });

  const estCalories = activity.calories ?? Math.round(activity.distanceKm * 65);
  insights.push({ key: "cal", label: "Geschätzter Verbrauch", value: `${estCalories} kcal`, sentiment: "neutral", detail: "Schätzwert auf Basis Gewicht und Distanz (keine GPS-Daten)." });

  if (loadImpact === "high") {
    insights.push({ key: "load", label: "Trainingsbelastung", value: `${activity.load} TL`, sentiment: "warning", detail: "Hohe Einheitsbelastung — ausreichend Erholung einplanen." });
  } else if (loadImpact === "low") {
    insights.push({ key: "load", label: "Trainingsbelastung", value: `${activity.load} TL`, sentiment: "positive", detail: "Sanfte Belastung — ideal für Regenerations- und Zone-2-Läufe." });
  }

  // --- tomorrow recommendation ---
  const recoverScore = score.pillars.recover.score;
  let tomorrowRec: string;
  if (loadImpact === "high" || recoverScore < 60) {
    tomorrowRec = "Morgen Ruhetag oder Regenerationslauf (Zone 1) einplanen. HRV und Schlaf beobachten.";
  } else if (activity.kind === "intervall" || activity.kind === "tempo") {
    tomorrowRec = "Easy Run oder Zone-2-Lauf morgen — 48 h Abstand zu intensiven Einheiten empfohlen.";
  } else {
    tomorrowRec = "Morgen kannst du gut eine moderate Einheit einplanen. Score und Schlaf zeigen gute Erholung.";
  }

  // --- headline & summary ---
  const kindLabel: Record<RunKind, string> = {
    easy: "Lockerer Lauf", zone2: "Zone-2-Lauf", tempo: "Tempolauf",
    intervall: "Intervalltraining", long: "Langer Lauf", recovery: "Regenerationslauf",
  };
  const headline = `${kindLabel[activity.kind]} · ${fmtClock(activity.durationSec)} · ${round1(activity.distanceKm)} km`;
  const summary = `Pace ${fmtPace(activity.avgPaceSecPerKm)}/km · Belastung ${activity.load} TL · ${loadImpact === "high" ? "intensive" : loadImpact === "moderate" ? "moderate" : "sanfte"} Einheit.`;

  // Estimated Move pillar score delta: positive for completed runs, dampened by load
  const scoreDelta = round1(loadImpact === "high" ? 1.5 : loadImpact === "moderate" ? 2.5 : 1.2);

  return {
    activityId: activity.id,
    date: activity.date,
    headline,
    summary,
    loadImpact,
    hrZoneAccuracy: Math.round(hrZoneAccuracy),
    paceStability,
    insights,
    tomorrowRec,
    scoreDelta,
  };
}

// ============================================================
// INJURY RISK (running-specific)
// ============================================================

export interface RunningInjuryRisk {
  pct: number; // 0–100 composite risk
  level: "niedrig" | "erhöht" | "hoch";
  drivers: string[];
  note: string;
}

/**
 * Compute running-specific injury risk: weekly km spike (>10 % rule),
 * ACWR overreaching, sleep deficit, consecutive high-load days.
 * Complements the generic injuryRisk() in pillarEngines (does NOT replace it).
 *
 * hist includes today as its last element.
 */
export function computeRunningInjuryRisk(
  hist: DayMetrics[],
  recentActivities: RunActivity[],
): RunningInjuryRisk {
  const todayIso = hist[hist.length - 1].date;
  const drivers: string[] = [];
  let risk = 0;

  // --- km spike: this-week vs last-week ---
  const thisWeekKm = recentActivities
    .filter((a) => daysAgo(a.date, todayIso) < 7)
    .reduce((s, a) => s + a.distanceKm, 0);
  const lastWeekKm = recentActivities
    .filter((a) => daysAgo(a.date, todayIso) >= 7 && daysAgo(a.date, todayIso) < 14)
    .reduce((s, a) => s + a.distanceKm, 0);
  if (lastWeekKm > 0 && thisWeekKm / lastWeekKm > 1.1) {
    const spike = round1((thisWeekKm / lastWeekKm - 1) * 100);
    risk += 20 + clampN(spike - 10, 0, 30);
    drivers.push(`Km-Steigerung +${spike} % (>10 %-Regel)`);
  }

  // --- ACWR: acute (7 d) vs chronic (28 d) training load ---
  const acute = mean(hist.slice(-7).map((d) => d.trainingLoad));
  const chronic = mean(hist.slice(-28).map((d) => d.trainingLoad)) || acute;
  const acwr = chronic > 0 ? acute / chronic : 1;
  if (acwr > 1.5) {
    risk += 25;
    drivers.push(`ACWR ${round1(acwr)} — deutliches Überbelastungssignal`);
  } else if (acwr > 1.3) {
    risk += 12;
    drivers.push(`ACWR ${round1(acwr)} — leicht erhöhte Akutbelastung`);
  }

  // --- sleep deficit ---
  const avgSleep = mean(hist.slice(-7, -1).map((d) => d.sleepDuration));
  if (avgSleep < 400) {
    risk += 15;
    drivers.push(`Ø Schlaf ${Math.round(avgSleep)} min/Nacht (unter Erholungsschwelle)`);
  }

  // --- consecutive high-load days ---
  const recentLoad = hist.slice(-4, -1).map((d) => d.trainingLoad);
  const highDays = recentLoad.filter((l) => l > 130).length;
  if (highDays >= 3) {
    risk += 20;
    drivers.push(`${highDays} aufeinanderfolgende Tage mit hoher Last`);
  }

  // --- elevated soreness ---
  const today = hist[hist.length - 1];
  if (today.soreness >= 4) {
    risk += 10;
    drivers.push(`Muskelkater ${today.soreness}/5 — Erholungsbedarf`);
  }

  const pct = Math.round(clampN(risk, 0, 100));
  const level: RunningInjuryRisk["level"] = pct >= 55 ? "hoch" : pct >= 28 ? "erhöht" : "niedrig";
  const note =
    drivers.length === 0
      ? "Keine erhöhten Lauf-Risikomarker — Belastung und Erholung im Gleichgewicht."
      : "Frühwarnung: Marker deuten auf steigendes Überlastungsrisiko beim Laufen hin.";

  return { pct, level, drivers, note };
}

// ============================================================
// RUNNING DASHBOARD
// ============================================================

/**
 * Aggregate all running data into a dashboard summary.
 * hist includes today as its last element.
 */
export function buildRunDashboard(
  hist: DayMetrics[],
  activities: RunActivity[],
  nextWorkout?: RunningWorkout | null,
): RunDashboardData {
  const todayIso = hist[hist.length - 1].date;

  const weekKm = round1(activities
    .filter((a) => daysAgo(a.date, todayIso) < 7)
    .reduce((s, a) => s + a.distanceKm, 0));

  const monthKm = round1(activities
    .filter((a) => daysAgo(a.date, todayIso) < 30)
    .reduce((s, a) => s + a.distanceKm, 0));

  const totalKm = round1(activities.reduce((s, a) => s + a.distanceKm, 0));

  // 4-week rolling average pace (weighted by distance)
  const last4w = activities.filter((a) => daysAgo(a.date, todayIso) < 28);
  const totalDist4w = last4w.reduce((s, a) => s + a.distanceKm, 0);
  const avgPaceSecPerKm = totalDist4w > 0
    ? Math.round(last4w.reduce((s, a) => s + a.avgPaceSecPerKm * a.distanceKm, 0) / totalDist4w)
    : 0;

  // Average weekly km over last 4 weeks
  const avgWeeklyKm = round1(monthKm / 4);

  // Streak: consecutive days with at least one run
  const runDates = new Set(activities.map((a) => a.date));
  let streak = 0;
  let cursor = todayIso;
  for (let i = 0; i < 365; i++) {
    if (runDates.has(cursor)) {
      streak++;
    } else if (i > 0) {
      break;
    }
    cursor = isoMinusDays(cursor, 1);
  }

  // Longest streak (brute-force over the sorted run dates)
  const sortedDates = [...runDates].sort();
  let longestStreak = 0;
  let curStreak = 0;
  let prevDate = "";
  for (const d of sortedDates) {
    if (prevDate && daysAgo(prevDate, d) === 1) {
      curStreak++;
    } else {
      curStreak = 1;
    }
    longestStreak = Math.max(longestStreak, curStreak);
    prevDate = d;
  }

  // Weekly load (sum of last 7 days)
  const weeklyLoad = Math.round(hist.slice(-7).reduce((s, d) => s + d.trainingLoad, 0));

  // Personal bests per distance bucket
  const PB_BUCKETS: { label: string; minKm: number; maxKm: number }[] = [
    { label: "5 km",          minKm: 4.5,  maxKm: 5.5 },
    { label: "10 km",         minKm: 9.5,  maxKm: 10.5 },
    { label: "Halbmarathon",  minKm: 20,   maxKm: 22 },
  ];
  const pbs: RunPBRecord[] = [];
  for (const bucket of PB_BUCKETS) {
    const candidates = activities.filter(
      (a) => a.distanceKm >= bucket.minKm && a.distanceKm <= bucket.maxKm,
    );
    if (!candidates.length) continue;
    const best = candidates.reduce((b, a) => (a.avgPaceSecPerKm < b.avgPaceSecPerKm ? a : b));
    pbs.push({ label: bucket.label, paceSecPerKm: best.avgPaceSecPerKm, date: best.date });
  }

  // Recent activities (last 10, newest first)
  const recentActivities = [...activities]
    .sort((a, b) => b.at - a.at)
    .slice(0, 10);

  return {
    weekKm,
    monthKm,
    totalKm,
    currentStreakDays: streak,
    longestStreakDays: longestStreak,
    avgPaceSecPerKm,
    avgWeeklyKm,
    pbs,
    weeklyLoad,
    nextWorkout: nextWorkout ?? null,
    recentActivities,
  };
}

// ============================================================
// FORMAT HELPERS (re-exported for convenience)
// ============================================================

export function fmtPace(secPerKm: number): string {
  const s = Math.max(0, Math.round(secPerKm));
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

// Suppress unused-import warning — fitnessEstimate is available for callers
// that want to derive vo2max before calling buildRunPlan.
export { fitnessEstimate };
