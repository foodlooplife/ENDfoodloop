// FoodLoop Move — deterministic multi-sport periodization engine.
//
// Implements macro/meso/micro-cycle planning with automatic deload weeks,
// taper/peak for events, and five sport-specific performance models:
//   • Laufen     → VDOT / Jack-Daniels pace zones
//   • Radfahren  → FTP / Coggan 7-zone power model
//   • Kraft      → 1RM % load zones (Prilepin-inspired)
//   • Schwimmen  → CSS (Critical Swim Speed) / SWOLF pace zones
//   • HIIT       → RPE / work:rest / HR-zone prescription
//
// History contract: hist always includes today as its last element.
// Score engine is NEVER touched — this is a training prescription engine only.

import { fitnessEstimate } from "./pillarEngines";
import type {
  CyclePhase,
  CyclingPerformanceModel,
  DayMetrics,
  HiitPerformanceModel,
  MoveGoal,
  PaceZone,
  PeriodizedPlan,
  PeriodizedSession,
  PeriodizedWeek,
  PowerZone,
  RunningPerformanceModel,
  SportPerformanceModel,
  SportType,
  StrengthPerformanceModel,
  StrengthZone,
  SwimPaceZone,
  SwimmingPerformanceModel,
} from "./types";

// ============================================================
// HELPERS
// ============================================================

/**
 * Estimate the Jack Daniels T-pace (threshold) in sec/km from VO2max.
 *
 * Formula chain:
 *   vVO2max (m/min) = 29.54 + 5.000663 × v - 0.007546 × v²   (Daniel's vVO2max polynomial)
 *   T velocity       = vVO2max × 0.875                         (T pace ≈ 87.5 % VO2max)
 *   T sec/km         = 1000 / (T_velocity / 60)
 */
function thresholdPaceFromVo2(vo2max: number): number {
  const v = clamp(vo2max, 20, 85);
  const vVo2 = 29.54 + 5.000663 * v - 0.007546 * v * v; // m/min at 100% VO2max
  const tVel = vVo2 * 0.875; // T pace = 87.5% VO2max intensity
  return Math.round(1000 / (tVel / 60)); // sec/km
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}
function round(v: number, d = 0) {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}
function fmtPaceSec(secPerKm: number): string {
  const s = Math.max(0, Math.round(secPerKm));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
function fmtSecPer100m(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
/** Build a stable plan ID from content — same inputs always produce the same string. */
function planId(sport: SportType, goalLabel: string, startDate: string, totalWeeks: number): string {
  return `pz-${hashStr(sport + goalLabel + startDate + String(totalWeeks)).toString(16)}`;
}

// ============================================================
// SPORT PERFORMANCE MODELS
// ============================================================

/**
 * Derive a running performance model from existing fitness data.
 * Uses VDOT ≈ VO2max (Jack Daniels system): threshold pace + 5 training zones.
 *
 * Zone boundaries (% of threshold pace):
 *   Z1 Easy:         +25 %   (long aerobic base)
 *   Z2 Marathon:     +10 %   (marathon pace)
 *   Z3 Threshold:     0 %    (lactate threshold)
 *   Z4 Interval:    −10 %    (VO2max pace)
 *   Z5 Repetition:  −20 %    (speed / neuromuscular)
 */
function runningModel(
  hist: DayMetrics[],
  today: DayMetrics,
): RunningPerformanceModel {
  const fit = fitnessEstimate(today, hist);
  const vo2 = isFinite(fit.vo2max) ? fit.vo2max : 40; // safe fallback
  const vdot = round(vo2, 1);

  const threshold = thresholdPaceFromVo2(vo2); // sec/km

  const zones: PaceZone[] = [
    {
      zone: 1,
      label: "E – Easy",
      description: "Locker, komfortabel",
      paceSecPerKm: round(threshold * 1.25),
      paceRangeLabel: `${fmtPaceSec(round(threshold * 1.2))}–${fmtPaceSec(round(threshold * 1.3))} /km`,
      purpose: "Aerobe Basis, aktive Erholung, lange Läufe",
    },
    {
      zone: 2,
      label: "M – Marathon",
      description: "Kontrollierte Ausdauer",
      paceSecPerKm: round(threshold * 1.10),
      paceRangeLabel: `${fmtPaceSec(round(threshold * 1.05))}–${fmtPaceSec(round(threshold * 1.15))} /km`,
      purpose: "Wettkampf-Marathontempo, langes Dauertempo",
    },
    {
      zone: 3,
      label: "T – Threshold",
      description: "Anstrengend, kontrolliert",
      paceSecPerKm: threshold,
      paceRangeLabel: `${fmtPaceSec(round(threshold * 0.97))}–${fmtPaceSec(round(threshold * 1.03))} /km`,
      purpose: "Laktatschwelle erhöhen, Tempoausdauer",
    },
    {
      zone: 4,
      label: "I – Intervall",
      description: "Schwer, ~5-min-Tempo",
      paceSecPerKm: round(threshold * 0.90),
      paceRangeLabel: `${fmtPaceSec(round(threshold * 0.88))}–${fmtPaceSec(round(threshold * 0.92))} /km`,
      purpose: "VO2max steigern, Intervalleinheiten",
    },
    {
      zone: 5,
      label: "R – Repetition",
      description: "Sehr kurz, sehr schnell",
      paceSecPerKm: round(threshold * 0.80),
      paceRangeLabel: `${fmtPaceSec(round(threshold * 0.77))}–${fmtPaceSec(round(threshold * 0.83))} /km`,
      purpose: "Schnelligkeit, neuromuskuläre Effizienz",
    },
  ];

  return {
    sport: "laufen",
    vdot,
    thresholdPaceSecPerKm: threshold,
    paceZones: zones,
    note: `VDOT ${vdot} → Schwellentemp ${fmtPaceSec(threshold)}/km. Basiert auf VO2max-Schätzung (${round(vo2, 1)} ml/kg/min) aus Trainingsdaten.`,
  };
}

/**
 * Derive a cycling FTP + Coggan 7-zone power model.
 *
 * FTP estimation: VO2max in ml/kg/min → peak aerobic power W/kg
 *   W_pk/kg = (VO2max − 7) / 10.8   (validated cycling regression)
 *   FTP = 75 % of peak aerobic power
 */
function cyclingModel(
  hist: DayMetrics[],
  today: DayMetrics,
): CyclingPerformanceModel {
  const fit = fitnessEstimate(today, hist);
  const weightKg = today.weightKg ?? 70;
  const vo2 = isFinite(fit.vo2max) ? fit.vo2max : 40; // safe fallback
  const peakWkg = clamp((vo2 - 7) / 10.8, 1.5, 8);
  const ftpWkg = round(peakWkg * 0.75, 2);
  const ftp = Math.round(ftpWkg * weightKg);

  const ZONE_DEFS: Array<{
    zone: 1 | 2 | 3 | 4 | 5 | 6 | 7;
    label: string;
    minPct: number;
    maxPct: number;
    purpose: string;
  }> = [
    { zone: 1, label: "Z1 – Aktive Erholung",   minPct: 0,   maxPct: 55,  purpose: "Warm-up, Cool-down, Regeneration" },
    { zone: 2, label: "Z2 – Ausdauer",           minPct: 56,  maxPct: 75,  purpose: "Aerobe Basis, lange Ausfahrten" },
    { zone: 3, label: "Z3 – Tempo",              minPct: 76,  maxPct: 90,  purpose: "Schwellenausdauer, Zeitfahren" },
    { zone: 4, label: "Z4 – Laktatschwelle",     minPct: 91,  maxPct: 105, purpose: "FTP-Training, 20-min-Blöcke" },
    { zone: 5, label: "Z5 – VO2max",             minPct: 106, maxPct: 120, purpose: "3–8-min-Intervalle" },
    { zone: 6, label: "Z6 – Anaerob",            minPct: 121, maxPct: 150, purpose: "30–60-s-Sprints" },
    { zone: 7, label: "Z7 – Neuromuskulär",      minPct: 151, maxPct: 999, purpose: "Maximale Sprints, < 15 s" },
  ];

  const powerZones: PowerZone[] = ZONE_DEFS.map((z) => ({
    zone: z.zone,
    label: z.label,
    minPctFtp: z.minPct,
    maxPctFtp: z.maxPct,
    minWatt: Math.round(ftp * z.minPct / 100),
    maxWatt: z.maxPct >= 150 ? Math.round(ftp * 2.2) : Math.round(ftp * z.maxPct / 100),
    purpose: z.purpose,
  }));

  return {
    sport: "radfahren",
    ftp,
    ftpWkg,
    weightKg,
    powerZones,
    note: `Geschätztes FTP: ${ftp} W (${ftpWkg} W/kg). Basiert auf VO2max ${round(vo2, 1)} ml/kg/min. Für ein genaues FTP einen 20-min-Ramp-Test empfohlen.`,
  };
}

/**
 * Strength performance model: % 1RM load zones (Prilepin / NSCA).
 * No absolute weight — provides relative load guidance for any exercise.
 */
function strengthModel(): StrengthPerformanceModel {
  const zones: StrengthZone[] = [
    { label: "Maximalkraft",    pct1RM: 95, reps: "1–3",  sets: "3–5", rpe: "9–10", purpose: "Maximalkraft, Wettkampf-Peaking" },
    { label: "Kraft",           pct1RM: 85, reps: "3–5",  sets: "4–6", rpe: "8–9",  purpose: "Kraft aufbauen, neuromuskuläre Effizienz" },
    { label: "Kraft-Hypertrophie", pct1RM: 75, reps: "5–8", sets: "3–5", rpe: "7–8", purpose: "Kraft + Muskelmasse, Übergangsphase" },
    { label: "Hypertrophie",    pct1RM: 67, reps: "8–12", sets: "3–4", rpe: "6–8",  purpose: "Muskelmasse aufbauen" },
    { label: "Kraftausdauer",   pct1RM: 50, reps: "15–20", sets: "2–3", rpe: "5–7", purpose: "Muskeldauer, Metabolismus" },
    { label: "Aktive Erholung", pct1RM: 30, reps: "20+",  sets: "2",   rpe: "3–4",  purpose: "Pump, Erholung, Rehabilitation" },
  ];

  return {
    sport: "kraft",
    strengthZones: zones,
    note: "Last-Intensitätszonen basierend auf deinem 1RM. Starte jede Mesozyklus-Phase mit 70 % und steigere wöchentlich um 2,5–5 %.",
  };
}

/**
 * Swimming performance model: CSS estimation from VO2max, SWOLF target, 4 pace zones.
 *
 * CSS estimation: CSS (m/s) ≈ VO2max × 0.0098  (validated approximation for pool swimming)
 * SWOLF = stroke count + seconds per 25 m; lower is better.
 */
function swimmingModel(
  hist: DayMetrics[],
  today: DayMetrics,
): SwimmingPerformanceModel {
  const fit = fitnessEstimate(today, hist);
  const vo2 = isFinite(fit.vo2max) ? fit.vo2max : 40; // safe fallback
  const css = clamp(vo2 * 0.0098, 0.6, 2.2); // m/s
  const cssSecPer100m = round(100 / css, 0);

  // SWOLF target: elite ~28, good ~33, average ~38, beginner ~45
  const swolfTarget = Math.round(clamp(45 - (vo2 - 25) * 0.35, 28, 45));

  const zones: SwimPaceZone[] = [
    {
      zone: 1,
      label: "Z1 – Locker",
      secPer100m: round(cssSecPer100m * 1.30),
      paceLabel: fmtSecPer100m(round(cssSecPer100m * 1.30)) + " /100m",
      purpose: "Warm-up, Cool-down, Technikfokus",
    },
    {
      zone: 2,
      label: "Z2 – Ausdauer",
      secPer100m: round(cssSecPer100m * 1.15),
      paceLabel: fmtSecPer100m(round(cssSecPer100m * 1.15)) + " /100m",
      purpose: "Aerobe Basis, lange Serien (1000–3000 m)",
    },
    {
      zone: 3,
      label: "Z3 – CSS",
      secPer100m: cssSecPer100m,
      paceLabel: fmtSecPer100m(cssSecPer100m) + " /100m",
      purpose: "CSS-Schwelle, 400–600-m-Intervalle",
    },
    {
      zone: 4,
      label: "Z4 – Sprint",
      secPer100m: round(cssSecPer100m * 0.85),
      paceLabel: fmtSecPer100m(round(cssSecPer100m * 0.85)) + " /100m",
      purpose: "50–100-m-Sprints, anaerober Überschuss",
    },
  ];

  return {
    sport: "schwimmen",
    css: round(css, 3),
    cssSecPer100m,
    swolfTarget,
    paceZones: zones,
    note: `Geschätzte CSS: ${fmtSecPer100m(cssSecPer100m)} /100m (${round(css * 60, 1)} m/min). SWOLF-Ziel: ≤${swolfTarget}. Für genaue CSS einen 400- + 200-m-Testversuch empfehlen.`,
  };
}

/**
 * HIIT/Functional performance model: work:rest ratio and HR zone prescription
 * adapted from training load and recovery capacity.
 */
function hiitModel(
  today: DayMetrics,
  level: MoveGoal["level"],
): HiitPerformanceModel {
  const levelMap: Record<
    MoveGoal["level"],
    { workSec: number; restSec: number; zone: 3 | 4 | 5; rounds: number }
  > = {
    Einsteiger:     { workSec: 20, restSec: 40, zone: 3, rounds: 6 },
    Fortgeschritten:{ workSec: 30, restSec: 30, zone: 4, rounds: 8 },
    Athlet:         { workSec: 40, restSec: 20, zone: 5, rounds: 10 },
  };
  const cfg = levelMap[level];

  // Recovery-gated: dial back if soreness high or load elevated
  const gated = today.soreness >= 4 || today.trainingLoad > 150;
  const workSec = gated ? Math.round(cfg.workSec * 0.75) : cfg.workSec;
  const restSec = gated ? Math.round(cfg.restSec * 1.25) : cfg.restSec;
  const rounds = gated ? Math.max(4, cfg.rounds - 2) : cfg.rounds;
  const zone = gated ? Math.max(3, cfg.zone - 1) as 3 | 4 | 5 : cfg.zone;

  return {
    sport: "hiit",
    workSec,
    restSec,
    targetHRZone: zone,
    roundsPerSession: rounds,
    note: gated
      ? `Erholung beachten (Soreness ${today.soreness}/5) — Volumen und Intensität reduziert.`
      : `Arbeit:Pause = ${workSec}s:${restSec}s, ${rounds} Runden. HF-Zielzone ${zone}.`,
  };
}

/**
 * Derive the sport-specific performance model for the given sport.
 * hist must include today as its last element.
 */
export function sportPerformanceModel(
  sport: SportType,
  hist: DayMetrics[],
  level: MoveGoal["level"] = "Fortgeschritten",
): SportPerformanceModel {
  const today = hist[hist.length - 1];
  switch (sport) {
    case "laufen":    return runningModel(hist, today);
    case "radfahren": return cyclingModel(hist, today);
    case "kraft":     return strengthModel();
    case "schwimmen": return swimmingModel(hist, today);
    case "hiit":      return hiitModel(today, level);
  }
}

// ============================================================
// PERIODIZATION — MACRO / MESO / MICRO
// ============================================================

/**
 * Determine total plan weeks from startDate and optional targetDate.
 * Minimum 4 weeks, maximum 52 weeks. Default 12 weeks.
 */
function planWeeks(startDate: string, targetDate?: string): number {
  if (!targetDate) return 12;
  const ms = Date.parse(`${targetDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`);
  const weeks = Math.round(ms / (7 * 86_400_000));
  return clamp(weeks, 4, 52);
}

/** Determine which meso block (1-indexed) a given week belongs to. */
function mesoForWeek(week: number, mesoLen: number): number {
  return Math.floor((week - 1) / mesoLen) + 1;
}

/**
 * Build macro → meso → micro cycle structure.
 *
 * Rules:
 * - Meso length: 4 weeks (configurable, min 3 max 6)
 * - Within a 4-week meso: weeks 1–3 build (65 % → 85 % → 100 %), week 4 deload (60 %)
 * - Last 2 weeks before event: taper (70 % → 50 %)
 * - The week immediately before event: peak (45 %)
 * - Volume ramps across mesos: meso 1 tops at 85 %, meso 2+ tops at 100 %
 */
function buildWeekStructure(
  totalWeeks: number,
  mesoLen = 4,
  hasPeak = false,
): Array<{ phase: CyclePhase; meso: number; volPct: number; deload: boolean; taper: boolean }> {
  const result = [];
  const taperStart = hasPeak ? Math.max(1, totalWeeks - 1) : totalWeeks + 1;
  const peakWeek   = hasPeak ? totalWeeks : totalWeeks + 1;

  for (let w = 1; w <= totalWeeks; w++) {
    const meso = mesoForWeek(w, mesoLen);
    const posInMeso = ((w - 1) % mesoLen) + 1; // 1–mesoLen
    const isDeload = posInMeso === mesoLen;
    const isTaper = w >= taperStart && w < peakWeek;
    const isPeak  = w === peakWeek;

    let phase: CyclePhase;
    let volPct: number;

    if (isPeak) {
      phase = "peak";
      volPct = 45;
    } else if (isTaper) {
      phase = "taper";
      const taperLen = peakWeek - taperStart;
      const taperPos = w - taperStart + 1;
      volPct = round(70 - (taperPos / Math.max(1, taperLen)) * 20);
    } else if (isDeload) {
      phase = "deload";
      volPct = 60;
    } else {
      // Build within meso
      const buildPos = posInMeso; // 1 to mesoLen-1
      const maxInMeso = meso === 1 ? 85 : 100;
      const minInMeso = 65;
      volPct = round(minInMeso + (buildPos / (mesoLen - 1)) * (maxInMeso - minInMeso));
      phase = buildPos <= Math.ceil((mesoLen - 1) / 2) ? "aufbau" : "entwicklung";
    }

    result.push({ phase, meso, volPct: clamp(volPct, 40, 100), deload: isDeload, taper: isTaper || isPeak });
  }
  return result;
}

// ---- session prescriptions per sport ----

function runningSessions(
  daysPerWeek: number,
  volPct: number,
  phase: CyclePhase,
): PeriodizedSession[] {
  const baseDuration = 45; // base session duration at 100 %
  const dur = Math.max(20, Math.round(baseDuration * volPct / 100));

  type RunDef = { day: number; kind: string; title: string; intensityLabel: string; durationAdj: number; note: string };
  const templates: RunDef[] = [
    { day: 2, kind: "zone2",    title: "Zone-2-Lauf",       intensityLabel: "Zone 2", durationAdj: 1.1, note: "Aerobe Basis. Komfortables Gesprächtempo halten." },
    { day: 4, kind: "tempo",    title: "Tempolauf",          intensityLabel: "Zone 3–4", durationAdj: 0.8, note: phase === "deload" || phase === "taper" ? "Leichtes Tempo — kein Vollgas." : "Laktatschwelle pushen. RPE 7–8." },
    { day: 6, kind: "long",     title: "Langer Lauf",        intensityLabel: "Zone 2", durationAdj: 1.6, note: "Lockeres Tempo, keine Uhr — Distanz im Fokus." },
    { day: 3, kind: "intervall",title: "Intervalltraining",  intensityLabel: "Zone 4–5", durationAdj: 0.7, note: phase === "deload" ? "Ausgelassen in Deload-Woche." : "400–1000 m Wiederholungen, volles Erholungsintervall." },
    { day: 5, kind: "easy",     title: "Easy Run",           intensityLabel: "Zone 1–2", durationAdj: 0.7, note: "Erholungslauf, sehr locker." },
  ];

  const filtered = templates.slice(0, Math.min(daysPerWeek, templates.length));
  if (phase === "deload" || phase === "taper" || phase === "peak") {
    filtered.splice(3); // Remove interval + 5th session in recovery phases
  }
  const used = filtered.slice(0, daysPerWeek);

  return used.map((t) => ({
    day: t.day,
    title: t.title,
    kind: t.kind,
    durationMin: Math.max(15, Math.round(dur * t.durationAdj)),
    targetVolumePct: volPct,
    intensityLabel: t.intensityLabel,
    note: t.note,
  }));
}

function cyclingSessions(
  daysPerWeek: number,
  volPct: number,
  phase: CyclePhase,
): PeriodizedSession[] {
  const baseDuration = 60;
  const dur = Math.max(30, Math.round(baseDuration * volPct / 100));

  const templates = [
    { day: 2, title: "Grundlagenausdauer",  kind: "endurance",  adj: 1.0, zone: "Z2",     note: "Stabile aerobe Basis, Trittfrequenz 85–95 rpm." },
    { day: 4, title: "Schwellenintervalle", kind: "threshold",  adj: 0.7, zone: "Z4",     note: phase === "deload" ? "Z3 nur, leichter Durchschnitt." : "3×10–15 min @FTP, 5 min Pause. RPE 8." },
    { day: 6, title: "Lange Ausfahrt",      kind: "long",       adj: 1.8, zone: "Z2–Z3",  note: "Aerobe Ausdauer aufbauen. Isogel mitnehmen." },
    { day: 3, title: "VO2max-Intervalle",   kind: "vo2max",     adj: 0.6, zone: "Z5",     note: phase === "deload" ? "Ausgelassen." : "5×3–4 min @110–120 % FTP." },
    { day: 5, title: "Recovery Ride",       kind: "recovery",   adj: 0.5, zone: "Z1",     note: "Sehr leicht, < 55 % FTP. Beine locker machen." },
  ];

  const base = templates.slice(0, Math.min(daysPerWeek, templates.length));
  const used = (phase === "deload" || phase === "taper" || phase === "peak")
    ? base.filter((t) => t.kind !== "vo2max").slice(0, Math.max(2, daysPerWeek - 1))
    : base.slice(0, daysPerWeek);

  return used.map((t) => ({
    day: t.day,
    title: t.title,
    kind: t.kind,
    durationMin: Math.max(20, Math.round(dur * t.adj)),
    targetVolumePct: volPct,
    intensityLabel: t.zone,
    note: t.note,
  }));
}

function kraftSessions(
  daysPerWeek: number,
  volPct: number,
  phase: CyclePhase,
): PeriodizedSession[] {
  const baseDuration = 60;
  const dur = Math.max(30, Math.round(baseDuration * volPct / 100));

  const phaseLabel: Record<CyclePhase, { pct: number; intensity: string }> = {
    aufbau:      { pct: 75, intensity: "Hypertrophie (70–80 % 1RM)" },
    entwicklung: { pct: 82, intensity: "Kraft-Hypertrophie (75–85 % 1RM)" },
    peak:        { pct: 92, intensity: "Maximalkraft (88–95 % 1RM)" },
    deload:      { pct: 55, intensity: "Aktive Erholung (40–60 % 1RM)" },
    taper:       { pct: 68, intensity: "Kraft erhalten (65–75 % 1RM)" },
  };
  const pl = phaseLabel[phase];

  const templates = [
    { day: 1, title: "Push-Tag (Drücken)",   kind: "push",    note: `Brust / Schultern / Trizeps @ ${pl.intensity}.` },
    { day: 3, title: "Pull-Tag (Ziehen)",    kind: "pull",    note: `Rücken / Bizeps @ ${pl.intensity}.` },
    { day: 5, title: "Bein-Tag",             kind: "legs",    note: `Quad / Hamstring / Gesäß @ ${pl.intensity}.` },
    { day: 2, title: "Upper-Body",           kind: "upper",   note: `Gesamter Oberkörper, moderate Last.` },
    { day: 4, title: "Full-Body",            kind: "fullbody",note: `Ganzkörper @ 60–70 % 1RM.` },
  ];

  const used = templates.slice(0, Math.min(daysPerWeek, templates.length));
  return used.map((t) => ({
    day: t.day,
    title: t.title,
    kind: t.kind,
    durationMin: Math.max(25, dur),
    targetVolumePct: pl.pct,
    intensityLabel: pl.intensity,
    note: t.note,
  }));
}

function schwimmSessions(
  daysPerWeek: number,
  volPct: number,
  phase: CyclePhase,
): PeriodizedSession[] {
  const baseDuration = 45;
  const dur = Math.max(20, Math.round(baseDuration * volPct / 100));

  const templates = [
    { day: 2, title: "Technik & Ausdauer",  kind: "technique", note: "50 % Technikfokus (Drills), 50 % lockeres Z1-Schwimmen. SWOLF tracken." },
    { day: 4, title: "CSS-Schwelle",        kind: "threshold", note: phase === "deload" ? "Locker, 70 % CSS-Pace." : "6×100m @CSS + 20 s Pause, 3 Sätze." },
    { day: 6, title: "Lange Einheit",       kind: "long",      note: "1500–3000 m Z2, durchgehend. Pacing-Geduld." },
    { day: 3, title: "Sprint-Intervalle",   kind: "sprint",    note: phase === "deload" ? "Ausgelassen." : "8×50m @Z4-Sprint, 1 min Pause." },
    { day: 5, title: "Erholungsschwimmen",  kind: "recovery",  note: "Sehr locker, Drillserien, SWOLF ≤ Ziel." },
  ];

  const used = (phase === "deload" || phase === "taper" || phase === "peak")
    ? templates.filter((t) => t.kind !== "sprint").slice(0, Math.max(2, daysPerWeek - 1))
    : templates.slice(0, daysPerWeek);

  return used.slice(0, daysPerWeek).map((t) => ({
    day: t.day,
    title: t.title,
    kind: t.kind,
    durationMin: Math.max(15, dur),
    targetVolumePct: volPct,
    intensityLabel: phase === "deload" ? "Z1–Z2" : phase === "peak" ? "Sehr leicht" : "Z2–Z3",
    note: t.note,
  }));
}

function hiitSessions(
  daysPerWeek: number,
  volPct: number,
  phase: CyclePhase,
): PeriodizedSession[] {
  const baseDuration = 35;
  const dur = Math.max(15, Math.round(baseDuration * volPct / 100));

  const templates = [
    { day: 2, title: "HIIT – Kraft",        kind: "strength-hiit", note: phase === "deload" ? "50 % Intensität, Mobilität." : "Kniebeuge / Liegestütz-Komplexe. Work:Rest laut Modell." },
    { day: 4, title: "HIIT – Kondition",    kind: "cardio-hiit",   note: phase === "deload" ? "Locker." : "Burpees / Jump Squats / Mountain Climbers. HF-Zone 4–5." },
    { day: 6, title: "Functional Circuit",  kind: "circuit",       note: "Ganzkörper-Zirkel, 6–8 Stationen. Kurze Pausen." },
    { day: 3, title: "Tabata",              kind: "tabata",        note: phase === "deload" ? "Ausgelassen." : "Klassisches Tabata (20s/10s), 8 Runden." },
    { day: 5, title: "Active Recovery",     kind: "recovery",      note: "Yoga / Mobility, kein HIIT." },
  ];

  const used = (phase === "deload" || phase === "taper" || phase === "peak")
    ? templates.filter((t) => t.kind !== "tabata").slice(0, Math.max(2, daysPerWeek - 1))
    : templates.slice(0, daysPerWeek);

  return used.slice(0, daysPerWeek).map((t) => ({
    day: t.day,
    title: t.title,
    kind: t.kind,
    durationMin: Math.max(15, dur),
    targetVolumePct: volPct,
    intensityLabel: phase === "deload" ? "Locker" : phase === "peak" ? "Sehr leicht" : "HF Z4–Z5",
    note: t.note,
  }));
}

function sessionsForSport(
  sport: SportType,
  daysPerWeek: number,
  volPct: number,
  phase: CyclePhase,
): PeriodizedSession[] {
  switch (sport) {
    case "laufen":    return runningSessions(daysPerWeek, volPct, phase);
    case "radfahren": return cyclingSessions(daysPerWeek, volPct, phase);
    case "kraft":     return kraftSessions(daysPerWeek, volPct, phase);
    case "schwimmen": return schwimmSessions(daysPerWeek, volPct, phase);
    case "hiit":      return hiitSessions(daysPerWeek, volPct, phase);
  }
}

// ---- rationale text ----

const SPORT_LABEL: Record<SportType, string> = {
  laufen:    "Laufen",
  radfahren: "Radfahren",
  kraft:     "Kraft",
  schwimmen: "Schwimmen",
  hiit:      "HIIT / Functional",
};

const PHASE_LABEL: Record<CyclePhase, string> = {
  aufbau:      "Aufbau",
  entwicklung: "Entwicklung",
  peak:        "Peak",
  deload:      "Deload",
  taper:       "Taper",
};

function buildRationale(
  sport: SportType,
  goalLabel: string,
  totalWeeks: number,
  mesoLen: number,
  targetDate?: string,
): string {
  const parts: string[] = [
    `${SPORT_LABEL[sport]}-Makrozyklus (${totalWeeks} Wochen, Mesozyklen à ${mesoLen} Wochen).`,
    `Jeweils 3 Aufbauwochen + 1 Deload-Woche sichern progressive Belastung ohne Übertraining.`,
  ];
  if (targetDate) parts.push(`Taper in den letzten 2 Wochen vor dem Ereignis (${targetDate}).`);
  parts.push(`Ziel: ${goalLabel}.`);
  return parts.join(" ");
}

// ============================================================
// PUBLIC API
// ============================================================

/**
 * Build a full periodized plan for the given sport and goal.
 *
 * @param sport      Which sport discipline.
 * @param goalLabel  Human-readable goal string (persisted for display).
 * @param startDate  ISO date the plan begins (YYYY-MM-DD).
 * @param hist       Full history array — today is the last element.
 * @param goal       The MoveGoal for level + daysPerWeek.
 * @param targetDate Optional event date (YYYY-MM-DD). If provided, plan tapers into it.
 */
export function buildPeriodizedPlan(
  sport: SportType,
  goalLabel: string,
  startDate: string,
  hist: DayMetrics[],
  goal: Pick<MoveGoal, "level" | "daysPerWeek">,
  targetDate?: string,
): PeriodizedPlan {
  const totalWeeks = planWeeks(startDate, targetDate);
  const mesoLen = 4;
  const hasPeak = !!targetDate;
  const weekDefs = buildWeekStructure(totalWeeks, mesoLen, hasPeak);
  const peakWeek = hasPeak ? totalWeeks : Math.max(1, totalWeeks - 1);

  const perfModel = sportPerformanceModel(sport, hist, goal.level);

  const weeks: PeriodizedWeek[] = weekDefs.map((wd, i) => {
    const weekNum = i + 1;
    const sessions = sessionsForSport(sport, goal.daysPerWeek, wd.volPct, wd.phase);
    return {
      week: weekNum,
      meso: wd.meso,
      phase: wd.phase,
      targetVolumePct: wd.volPct,
      sessions,
      deload: wd.deload,
      taper: wd.taper,
    };
  });

  const pid = planId(sport, goalLabel, startDate, totalWeeks);

  return {
    id: pid,
    sport,
    goalLabel,
    startDate,
    targetDate,
    totalWeeks,
    peakWeek,
    mesoLength: mesoLen,
    weeks,
    performanceModel: perfModel,
    rationale: buildRationale(sport, goalLabel, totalWeeks, mesoLen, targetDate),
  };
}

// ============================================================
// PLAN STATUS HELPERS
// ============================================================

/** Number of days between two ISO date strings (positive if b > a). */
function daysBetween(a: string, b: string): number {
  return Math.round(
    (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000,
  );
}

/**
 * Determine which week of the plan today falls in (1-indexed).
 * Returns 0 if before start, and totalWeeks + 1 if AFTER the plan ends
 * (so callers can detect "plan completed" by checking > totalWeeks).
 * NOT clamped at totalWeeks so that post-plan state is reachable.
 */
export function currentPlanWeekNumber(plan: PeriodizedPlan, todayIso: string): number {
  const elapsed = daysBetween(plan.startDate, todayIso);
  if (elapsed < 0) return 0;
  const week = Math.floor(elapsed / 7) + 1;
  // Allow past-end (returns totalWeeks+1 when plan is done)
  return Math.max(0, week);
}

/** Return the PeriodizedWeek for today, or null if outside plan range. */
export function currentPeriodizedWeek(
  plan: PeriodizedPlan,
  todayIso: string,
): PeriodizedWeek | null {
  const weekNum = currentPlanWeekNumber(plan, todayIso);
  return plan.weeks.find((w) => w.week === weekNum) ?? null;
}

/** Human-readable phase label in German. */
export function phaseLabel(phase: CyclePhase): string {
  return PHASE_LABEL[phase] ?? phase;
}

/** German sport label. */
export function sportLabel(sport: SportType): string {
  return SPORT_LABEL[sport] ?? sport;
}

/** Days remaining until the target event (positive) or 0 if passed. */
export function daysToEvent(plan: PeriodizedPlan, todayIso: string): number {
  if (!plan.targetDate) return 0;
  return Math.max(0, daysBetween(todayIso, plan.targetDate));
}

/** Weeks remaining in the plan from today. Returns 0 when plan is complete. */
export function weeksRemaining(plan: PeriodizedPlan, todayIso: string): number {
  const weekNum = currentPlanWeekNumber(plan, todayIso);
  if (weekNum > plan.totalWeeks) return 0; // plan complete
  return Math.max(0, plan.totalWeeks - weekNum + 1);
}

/** A compact status line for today's phase. */
export function planStatusLine(plan: PeriodizedPlan, todayIso: string): string {
  const week = currentPeriodizedWeek(plan, todayIso);
  if (!week) return "Plan abgeschlossen";
  const remaining = weeksRemaining(plan, todayIso);
  const parts = [
    `Woche ${week.week}/${plan.totalWeeks}`,
    phaseLabel(week.phase),
    week.deload ? "· Deload-Woche" : "",
    `· ${remaining} Wochen verbleibend`,
  ];
  return parts.filter(Boolean).join(" ");
}

// ============================================================
// FORMAT HELPERS
// ============================================================

/** Format a pace (sec/km) as "M:SS /km". */
export function fmtPace(secPerKm: number): string {
  return fmtPaceSec(secPerKm) + " /km";
}

/** Format a swim pace (sec/100m) as "M:SS /100m". */
export function fmtSwimPace(secPer100m: number): string {
  return fmtSecPer100m(secPer100m) + " /100m";
}

/** Numeric progress 0–100 of how far through the macro cycle we are. */
export function macroCycleProgress(plan: PeriodizedPlan, todayIso: string): number {
  const wn = currentPlanWeekNumber(plan, todayIso);
  return clamp(Math.round((wn / plan.totalWeeks) * 100), 0, 100);
}

/**
 * Apply daily recovery calibration to a set of periodized sessions.
 *
 * Mirrors the logic used by `adaptDailyWorkout` for the running plan path:
 * when `capLevel` is "reduce" (overload / poor recovery), high-intensity sessions
 * are downgraded to the next zone down and duration is capped at 80 %.
 * When "maintain", sessions are unchanged. When "build", an optional note is added.
 *
 * The score is NEVER touched here — this is a display / prescription adapter only.
 *
 * @param sessions   Sessions from the current periodized week (from the plan)
 * @param capLevel   From `trainingCalibration(today, hist, recoverScore).capLevel`
 * @param recoverScore Recover pillar score 0–100 (for additional guard)
 */
export function adaptPeriodizedSessions(
  sessions: PeriodizedSession[],
  capLevel: "reduce" | "maintain" | "build",
  recoverScore: number,
): PeriodizedSession[] {
  if (capLevel === "maintain" && recoverScore >= 50) return sessions;

  return sessions.map((s): PeriodizedSession => {
    if (capLevel === "reduce" || recoverScore < 40) {
      // High-intensity sessions (Zone 4–5, Intervall, VO2max) are downgraded
      const isHighIntensity = /zone\s*(4|5)|4.5|5|intervall|vo2max|sprint|maxkraft|explosiv/i.test(
        s.intensityLabel + " " + s.kind,
      );
      if (isHighIntensity) {
        return {
          ...s,
          durationMin: Math.max(15, Math.round(s.durationMin * 0.8)),
          intensityLabel: s.intensityLabel.replace(/zone\s*4.5/i, "Zone 3–4").replace(/zone\s*5/i, "Zone 4").replace(/zone\s*4/i, "Zone 3"),
          note: `⚠ Erholung niedrig — Intensität reduziert. Original: ${s.intensityLabel}. ${s.note}`.trim(),
        };
      }
    }
    if (capLevel === "build" && !s.note.includes("aufbauen")) {
      return { ...s, note: s.note + " Heute Aufbautag — volle Intensität möglich." };
    }
    return s;
  });
}

/** Volume index 0–1 for display bars, derived from target volume % */
export function volumeIndex(volPct: number): number {
  return clamp(volPct / 100, 0, 1);
}

// ============================================================
// PLANNED-LOAD ESTIMATION (forward-looking Fuel framing)
// ============================================================

/** ISO weekday 1–7 (Mon–Sun) for a YYYY-MM-DD date. */
function isoWeekday(dateIso: string): number {
  const d = new Date(`${dateIso}T00:00:00Z`).getUTCDay(); // 0=Sun … 6=Sat
  return d === 0 ? 7 : d;
}

/**
 * TRIMP-like training-load estimate on the same 0–220 scale that
 * `DayMetrics.trainingLoad` (and therefore `adaptiveFuelFrame`) uses. It is a
 * deterministic mapping of a session's own duration × intensity onto that
 * scale — no new metric is introduced, it only re-expresses the plan's existing
 * prescription as a load number the Fuel frame can consume.
 *
 * @param durationMin Session duration in minutes.
 * @param intensity   Free-text intensity descriptor (zone label + kind).
 */
export function estimateSessionLoad(durationMin: number, intensity: string): number {
  const t = intensity.toLowerCase();
  let factor: number;
  if (
    /z4|z5|zone\s*4|zone\s*5|4–5|4-5|intervall|vo2max|sprint|tabata|maximalkraft|explosiv|hf z4/.test(t)
  ) {
    factor = 4.0;
  } else if (/z3|zone\s*3|3–4|3-4|tempo|threshold|schwelle|css|hiit/.test(t)) {
    factor = 2.6;
  } else if (
    /z2|zone\s*2|2–3|2-3|long|lang|endurance|hypertroph|kraft|circuit|functional|push|pull|leg|upper|fullbody|ftp/.test(
      t,
    )
  ) {
    factor = 1.7;
  } else if (
    /z1|zone\s*1|easy|recovery|erholung|locker|sehr leicht|mobil|yoga|technik|technique/.test(t)
  ) {
    factor = 1.0;
  } else {
    factor = 1.6;
  }
  return clamp(Math.round(durationMin * factor), 0, 220);
}

/** The training planned for a specific calendar date, derived from a plan. */
export interface PlannedTrainingDay {
  date: string; // ISO YYYY-MM-DD of the planned day
  weekday: number; // 1–7 (Mon–Sun)
  hasSession: boolean;
  title: string; // session title, or "Rest-Tag" when none
  intensityLabel: string;
  load: number; // estimated training load (0 on a rest day)
}

/**
 * Look up the planned training for a specific calendar date inside a periodized
 * plan and express it as an estimated training load. Used to feed the
 * forward-looking ("vorausschauende") Fuel frame: it reads the plan the user
 * already has and never recomputes the Biological Score.
 *
 * Returns a rest-day frame (load 0) when the date has no scheduled session or
 * falls outside the plan's week range.
 */
export function plannedTrainingForDate(
  plan: PeriodizedPlan,
  dateIso: string,
): PlannedTrainingDay {
  const weekday = isoWeekday(dateIso);
  const weekNum = currentPlanWeekNumber(plan, dateIso);
  const week = plan.weeks.find((w) => w.week === weekNum) ?? null;
  const session = week?.sessions.find((s) => s.day === weekday) ?? null;
  if (!session) {
    return {
      date: dateIso,
      weekday,
      hasSession: false,
      title: "Rest-Tag",
      intensityLabel: "Ruhetag",
      load: 0,
    };
  }
  return {
    date: dateIso,
    weekday,
    hasSession: true,
    title: session.title,
    intensityLabel: session.intensityLabel,
    load: estimateSessionLoad(session.durationMin, `${session.intensityLabel} ${session.kind}`),
  };
}

/** All available sport goals, keyed by sport type. */
export const SPORT_GOALS: Record<SportType, Array<{ id: string; label: string }>> = {
  laufen: [
    { id: "5k",            label: "5 km laufen" },
    { id: "10k",           label: "10 km laufen" },
    { id: "halbmarathon",  label: "Halbmarathon" },
    { id: "marathon",      label: "Marathon" },
    { id: "ausdauer",      label: "Allgemeine Ausdauer" },
    { id: "fettverbrennung", label: "Fettverbrennung" },
  ],
  radfahren: [
    { id: "gran_fondo",    label: "Gran Fondo / Sportif" },
    { id: "ftp_boost",     label: "FTP steigern" },
    { id: "ausdauer",      label: "Ausdauer aufbauen" },
    { id: "abnehmen",      label: "Gewichtsreduktion" },
  ],
  kraft: [
    { id: "maximalkraft",  label: "Maximalkraft" },
    { id: "hypertrophie",  label: "Muskelmasse aufbauen" },
    { id: "ganzkörper",    label: "Ganzkörper-Fitness" },
    { id: "rehabilitation",label: "Reha / Prävention" },
  ],
  schwimmen: [
    { id: "1500m",         label: "1500 m freistil" },
    { id: "triathlon",     label: "Triathlon-Schwimmen" },
    { id: "technik",       label: "Technik verbessern" },
    { id: "ausdauer",      label: "Ausdauer aufbauen" },
  ],
  hiit: [
    { id: "fettverbrennung", label: "Fettverbrennung" },
    { id: "ausdauer",       label: "Kondition aufbauen" },
    { id: "kraft_kondition",label: "Kraft + Kondition" },
  ],
};
