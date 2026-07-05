// FoodLoop pillar feature engines — fully deterministic.
// Every value below is derived purely from the demo Health Graph (history +
// today's raw metrics) or seeded per-day randomness. No external integrations
// (CGM/ECG/Apple Health/LLM/photo-AI) are involved — features either explain
// the existing data or feed it back through the documented check-in/meal hooks.
//
// The Biological Score in scoreEngine.ts remains the single source of truth;
// these engines never change it, they interpret it.

import { CustomSupplement, DayMetrics, FuelIntake, Protocol, Trip } from "./types";

// ---------- math + deterministic helpers ----------
export function clamp(v: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}
function mean(a: number[]) {
  return a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
}
function std(a: number[]) {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
}
function round(v: number, d = 0) {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}
function pct(value: number, base: number) {
  if (!base) return 0;
  return ((value - base) / base) * 100;
}

/** Stable 32-bit hash of a string (used to seed per-day deterministic values). */
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
/** Seeded mulberry32 RNG factory. */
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

// Anna's assumed age for physiological models (profile carries no birthdate).
const ASSUMED_AGE = 30;

function minutesToTime(totalMin: number): string {
  let m = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${h.toString().padStart(2, "0")}:${mm.toString().padStart(2, "0")}`;
}

// ============================================================
// RECOVER
// ============================================================

export interface SleepStage {
  key: "deep" | "rem" | "light" | "awake";
  label: string;
  minutes: number;
  pct: number; // share of total
}
export interface SleepArchitecture {
  totalMin: number;
  stages: SleepStage[];
  deepMin: number;
  remMin: number;
  lightMin: number;
  awakeMin: number;
  deepTargetMin: number;
  remTargetMin: number;
  deepDeficit: boolean;
  remDeficit: boolean;
  note: string;
}

/** Derive a plausible, deterministic sleep-stage breakdown from duration + efficiency. */
export function sleepArchitecture(day: DayMetrics): SleepArchitecture {
  const total = day.sleepDuration;
  const eff = day.sleepEfficiency / 100;
  const rng = rngFrom(hashStr(day.date + "sleep"));
  // Better efficiency → more deep + REM, less awake.
  const awakePct = clamp((1 - eff) * 0.7 + 0.02, 0.02, 0.18);
  const deepPct = clamp(0.17 + (eff - 0.85) * 0.5 + (rng() - 0.5) * 0.02, 0.1, 0.24);
  const remPct = clamp(0.21 + (eff - 0.85) * 0.4 + (rng() - 0.5) * 0.02, 0.12, 0.26);
  const lightPct = clamp(1 - awakePct - deepPct - remPct, 0.3, 0.7);

  const deepMin = Math.round(total * deepPct);
  const remMin = Math.round(total * remPct);
  const awakeMin = Math.round(total * awakePct);
  const lightMin = Math.max(0, total - deepMin - remMin - awakeMin);

  const deepTargetMin = 90;
  const remTargetMin = 90;
  const deepDeficit = deepMin < deepTargetMin;
  const remDeficit = remMin < remTargetMin;

  // Guard against a zero/absent total so pct never becomes NaN.
  const pctOf = (min: number) => (total > 0 ? min / total : 0);
  const stages: SleepStage[] = [
    { key: "deep", label: "Tiefschlaf", minutes: deepMin, pct: pctOf(deepMin) },
    { key: "rem", label: "REM", minutes: remMin, pct: pctOf(remMin) },
    { key: "light", label: "Leichtschlaf", minutes: lightMin, pct: pctOf(lightMin) },
    { key: "awake", label: "Wach", minutes: awakeMin, pct: pctOf(awakeMin) },
  ];

  let note: string;
  if (deepDeficit && remDeficit)
    note = "Tief- und REM-Schlaf unter Ziel — Regeneration & mentale Erholung eingeschränkt.";
  else if (deepDeficit)
    note = `Tiefschlaf ${deepTargetMin - deepMin} Min unter Ziel — körperliche Erholung leidet.`;
  else if (remDeficit)
    note = `REM ${remTargetMin - remMin} Min unter Ziel — kognitive Verarbeitung eingeschränkt.`;
  else note = "Schlafarchitektur ausgewogen — Tief- und REM-Anteil im Zielbereich.";

  return {
    totalMin: total,
    stages,
    deepMin,
    remMin,
    lightMin,
    awakeMin,
    deepTargetMin,
    remTargetMin,
    deepDeficit,
    remDeficit,
    note,
  };
}

export interface CausalFactor {
  id: string;
  label: string;
  severity: number; // 0-1
  detail: string;
}
export interface SleepRootCause {
  hasIssue: boolean;
  topCause: CausalFactor | null;
  confidence: number; // 0-100 share of the leading cause
  factors: CausalFactor[];
}

/** Rank the most likely causes of suboptimal recovery from available signals. */
export function sleepRootCause(day: DayMetrics, hist: DayMetrics[]): SleepRootCause {
  // `hist` ends with today, so the prior day is the second-to-last element.
  const yesterday = hist.length >= 2 ? hist[hist.length - 2] : day;
  const loadBase = mean(hist.slice(-28).map((d) => d.trainingLoad));

  const raw: CausalFactor[] = [
    {
      id: "meal_timing",
      label: "Späte / schwere Mahlzeit",
      severity: clamp((75 - day.mealTimingScore) / 60, 0, 1),
      detail: `Meal-Timing bei ${Math.round(day.mealTimingScore)}/100 — späte Mahlzeiten stören den Tiefschlaf.`,
    },
    {
      id: "consistency",
      label: "Unregelmäßige Schlafzeiten",
      severity: clamp((82 - day.sleepConsistency) / 50, 0, 1),
      detail: `Schlafkonsistenz bei ${Math.round(day.sleepConsistency)}/100 — schwankende Zeiten verschieben den Rhythmus.`,
    },
    {
      id: "prior_load",
      label: "Hohe Vortagesbelastung",
      severity: clamp((yesterday.trainingLoad - loadBase) / 120, 0, 1),
      detail: `Gestern Trainingslast ${Math.round(yesterday.trainingLoad)} (Ø ${Math.round(loadBase)}) — Nachbelastung hält das Nervensystem aktiv.`,
    },
    {
      id: "stress",
      label: "Erhöhter Stress",
      severity: clamp((day.stress - 2.5) / 2.5, 0, 1),
      detail: `Stress-Level ${day.stress.toFixed(1)}/5 — erhöhte Anspannung senkt die Schlafqualität.`,
    },
    {
      id: "short_sleep",
      label: "Kurze Schlafdauer",
      severity: clamp((470 - day.sleepDuration) / 140, 0, 1),
      detail: `Nur ${Math.floor(day.sleepDuration / 60)}h ${day.sleepDuration % 60}m Schlaf — zu wenig Zeit für volle Zyklen.`,
    },
  ];

  const factors = raw
    .filter((f) => f.severity > 0.12)
    .sort((a, b) => b.severity - a.severity);
  const totalSeverity = factors.reduce((s, f) => s + f.severity, 0);
  const hasIssue = factors.length > 0;
  const topCause = hasIssue ? factors[0] : null;
  const confidence =
    hasIssue && totalSeverity > 0
      ? Math.round((factors[0].severity / totalSeverity) * 100)
      : 0;

  return { hasIssue, topCause, confidence, factors };
}

export interface HrvFingerprint {
  today: number;
  baseline: number;
  variance: number;
  deltaPct: number;
  z: number;
  band: "unter" | "im" | "über";
  note: string;
  series: number[]; // last 14 days for the sparkline
}

export function hrvFingerprint(day: DayMetrics, hist: DayMetrics[]): HrvFingerprint {
  // Baseline excludes today so the z-score compares today against its history.
  const priorHist = hist.length >= 2 ? hist.slice(0, -1) : hist;
  const window = priorHist.slice(-30).map((d) => d.hrv);
  const baseline = mean(window);
  const variance = std(window);
  const z = variance > 0 ? (day.hrv - baseline) / variance : 0;
  const deltaPct = pct(day.hrv, baseline);
  const band: HrvFingerprint["band"] = z < -0.6 ? "unter" : z > 0.6 ? "über" : "im";
  let note: string;
  if (band === "unter")
    note = `${Math.abs(Math.round(deltaPct))} % unter Baseline — dein Nervensystem signalisiert erhöhte Belastung.`;
  else if (band === "über")
    note = `${Math.round(deltaPct)} % über Baseline — stark erholtes autonomes Nervensystem.`;
  else note = "Im persönlichen Normbereich — autonome Balance stabil.";

  return {
    today: day.hrv,
    baseline: round(baseline, 1),
    variance: round(variance, 1),
    deltaPct: round(deltaPct),
    z: round(z, 2),
    band,
    note,
    series: hist.slice(-14).map((d) => d.hrv),
  };
}

export interface CaffeineModel {
  cutoff: string; // last-coffee time, e.g. "13:45"
  bedtime: string;
  halfLifeH: number;
  hoursBefore: number;
  note: string;
}

/** Personalized caffeine cutoff: half-life model adjusted by recovery sensitivity. */
export function caffeineModel(day: DayMetrics, recoverScore: number): CaffeineModel {
  // Lower efficiency / recovery → treat the user as more caffeine-sensitive.
  const sensitivity = clamp((90 - day.sleepEfficiency) / 10 + (60 - recoverScore) / 40, 0, 3);
  const halfLifeH = round(5 + sensitivity * 0.6, 1);
  const hoursBefore = round(8 + sensitivity, 1);
  // Bedtime drifts later when consistency is poor (proxy for irregular schedule).
  const bedtimeMin = 22 * 60 + 45 + Math.round((82 - day.sleepConsistency) * 1.2);
  const cutoffMin = bedtimeMin - hoursBefore * 60;
  return {
    cutoff: minutesToTime(cutoffMin),
    bedtime: minutesToTime(bedtimeMin),
    halfLifeH,
    hoursBefore,
    note: `Halbwertszeit ~${halfLifeH} h. Letztes Koffein bis ${minutesToTime(cutoffMin)} Uhr, damit es zur Schlafenszeit (${minutesToTime(bedtimeMin)}) abgebaut ist.`,
  };
}

export interface BiohackProtocol {
  id: string;
  name: string;
  detail: string;
  durationMin: number;
  expectedHrvDelta: number; // estimated ms uplift
  recommended: boolean;
}

/** Evidence-based recovery protocols with deterministic expected HRV uplift. */
export function biohackingLibrary(recoverScore: number): BiohackProtocol[] {
  const need = clamp((70 - recoverScore) / 70, 0, 1); // worse recovery → bigger upside
  const list: Omit<BiohackProtocol, "recommended">[] = [
    {
      id: "cold",
      name: "Kälteexposition",
      detail: "2–3 Min kalt duschen oder Eisbad — aktiviert den Parasympathikus.",
      durationMin: 5,
      expectedHrvDelta: round(4 + need * 5, 1),
    },
    {
      id: "breath",
      name: "Box-Breathing 4-4-4-4",
      detail: "8 Min gleichmäßige Atmung senkt die Herzfrequenz und hebt die HRV.",
      durationMin: 8,
      expectedHrvDelta: round(3 + need * 4, 1),
    },
    {
      id: "478",
      name: "4-7-8 Atemprotokoll",
      detail: "Vor dem Schlafen — verlängerte Ausatmung beruhigt das Nervensystem.",
      durationMin: 6,
      expectedHrvDelta: round(2.5 + need * 4, 1),
    },
    {
      id: "nsdr",
      name: "NSDR / Yoga Nidra",
      detail: "20 Min geführte Tiefenentspannung als Mittags-Reset.",
      durationMin: 20,
      expectedHrvDelta: round(3 + need * 3.5, 1),
    },
    {
      id: "sauna",
      name: "Sauna",
      detail: "15–20 Min Hitze, dann Abkühlung — Hitzeadaption & Entspannung.",
      durationMin: 20,
      expectedHrvDelta: round(2 + need * 3, 1),
    },
    {
      id: "daylight",
      name: "Morgenlicht",
      detail: "10 Min Tageslicht in der ersten Stunde — stabilisiert den Rhythmus.",
      durationMin: 10,
      expectedHrvDelta: round(1.5 + need * 2.5, 1),
    },
  ];
  const sorted = [...list].sort((a, b) => b.expectedHrvDelta - a.expectedHrvDelta);
  const topId = sorted[0].id;
  return sorted.map((p) => ({ ...p, recommended: p.id === topId }));
}

/** Human-friendly hour+minute duration, e.g. 95 → "1 h 35 Min". */
function fmtHM(min: number): string {
  const m = Math.round(Math.abs(min));
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (h <= 0) return `${mm} Min`;
  if (mm === 0) return `${h} h`;
  return `${h} h ${mm} Min`;
}

export interface ReadinessReport {
  recoverScore: number;
  band: "niedrig" | "mittel" | "hoch";
  sleepNeedMin: number;
  lastNightMin: number;
  sleepDebtMin: number; // accumulated deficit over the last 7 nights
  consistency: number;
  rhrToday: number;
  rhrBaseline: number;
  rhrDelta: number; // today − baseline (positive = elevated / worse)
  why: string;
  different: string;
  measureTomorrow: string;
}

/**
 * Consolidated sleep & readiness summary. Sleep-debt sums the last 7 nights
 * (history INCLUDES today); the resting-HR and HRV baselines EXCLUDE today so
 * today is compared against its own history.
 */
export function recoveryReadiness(
  day: DayMetrics,
  hist: DayMetrics[],
  recoverScore: number,
): ReadinessReport {
  const need = 480; // 8 h reference need
  const last7 = hist.slice(-7);
  const sleepDebtMin = Math.round(
    last7.reduce((s, d) => s + Math.max(0, need - d.sleepDuration), 0),
  );
  const prior = hist.length >= 2 ? hist.slice(0, -1) : hist;
  const rhrBaseline = Math.round(
    mean(prior.slice(-30).map((d) => d.restingHR)) || day.restingHR,
  );
  const hrvBaseline = Math.round(
    mean(prior.slice(-30).map((d) => d.hrv)) || day.hrv,
  );
  const rhrDelta = Math.round(day.restingHR - rhrBaseline);
  const yesterday = hist.length >= 2 ? hist[hist.length - 2] : day;

  const band: ReadinessReport["band"] =
    recoverScore >= 70 ? "hoch" : recoverScore >= 50 ? "mittel" : "niedrig";

  let why: string;
  if (sleepDebtMin >= 180)
    why = `Über die letzten 7 Nächte hast du ${fmtHM(sleepDebtMin)} Schlafschuld angehäuft — das drückt deine Readiness.`;
  else if (rhrDelta >= 3)
    why = `Dein Ruhepuls liegt ${rhrDelta} bpm über deiner Baseline (${rhrBaseline} bpm) — ein Zeichen unvollständiger Erholung.`;
  else if (day.sleepConsistency < 70)
    why = `Deine Schlafzeiten schwanken (Konsistenz ${Math.round(day.sleepConsistency)}/100) — der Rhythmus ist noch nicht stabil.`;
  else if (day.sleepDuration < need - 30)
    why = `Letzte Nacht waren es nur ${fmtHM(day.sleepDuration)} — unter deinem Bedarf von ${fmtHM(need)}.`;
  else
    why = `Schlafdauer, Ruhepuls und Konsistenz liegen im grünen Bereich — dein System ist erholt.`;

  const durDelta = day.sleepDuration - yesterday.sleepDuration;
  const hrvDelta = day.hrv - yesterday.hrv;
  const durPhrase =
    Math.abs(durDelta) < 10
      ? "ähnlich lang wie in der Vornacht"
      : durDelta > 0
        ? `${fmtHM(durDelta)} länger als in der Vornacht`
        : `${fmtHM(-durDelta)} kürzer als in der Vornacht`;
  const hrvPhrase =
    Math.abs(hrvDelta) < 2
      ? "die HRV blieb stabil"
      : hrvDelta > 0
        ? `die HRV stieg um ${Math.round(hrvDelta)} ms`
        : `die HRV fiel um ${Math.round(-hrvDelta)} ms`;
  const different = `Heute hast du ${durPhrase} geschlafen, ${hrvPhrase}.`;

  const measureTomorrow = `Miss morgen früh direkt nach dem Aufwachen HRV und Ruhepuls: steigt die HRV über ${hrvBaseline} ms und nähert sich der Ruhepuls ${rhrBaseline} bpm, hat dein Körper die heutige Recovery angenommen.`;

  return {
    recoverScore: Math.round(recoverScore),
    band,
    sleepNeedMin: need,
    lastNightMin: day.sleepDuration,
    sleepDebtMin,
    consistency: Math.round(day.sleepConsistency),
    rhrToday: day.restingHR,
    rhrBaseline,
    rhrDelta,
    why,
    different,
    measureTomorrow,
  };
}

export interface WindDownStep {
  offsetMin: number; // minutes before bedtime (0 = bedtime)
  time: string;
  title: string;
  detail: string;
}
export interface WindDownPlan {
  bedtime: string;
  wake: string;
  steps: WindDownStep[];
  smartAlarmWindow: string;
  smartAlarmNote: string;
  routineNote: string;
}

// ---- Smart-Alarm real computation -------------------------------------------

export interface WakeWindow {
  recommendedWake: string;  // e.g. "06:52"
  windowStart: string;      // recommended − 15 min
  windowEnd: string;        // recommended + 15 min
  consistencyScore: number; // 0–100 average over the window
  hrvTrend: "rising" | "stable" | "falling";
  note: string;
}

/**
 * Deterministic wake-window computation using the last 7 days of sleep
 * consistency and HRV trend. No wearable polling, no LLM.
 *
 * Algorithm:
 *  1. Derive natural bedtime from sleepConsistency (same formula as windDownPlan).
 *  2. Add the 7-day average sleep duration to get the natural wake time.
 *  3. Shift ±15 min based on HRV trend (falling → later, rising → earlier).
 *  4. Return a ±15 min window centred on the result.
 */
export function computeWakeWindow(hist: DayMetrics[]): WakeWindow {
  const window7 = hist.slice(-7);
  if (window7.length === 0) {
    const defaultWake = 7 * 60; // 07:00 fallback
    return {
      recommendedWake: minutesToTime(defaultWake),
      windowStart: minutesToTime(defaultWake - 15),
      windowEnd: minutesToTime(defaultWake + 15),
      consistencyScore: 0,
      hrvTrend: "stable",
      note: "Noch nicht genug Daten für eine personalisierte Empfehlung.",
    };
  }

  const avgConsistency = mean(window7.map((d) => d.sleepConsistency));
  const avgSleepMin = mean(window7.map((d) => d.sleepDuration));

  // HRV trend: compare first half vs second half of the 7-day window.
  let hrvTrend: WakeWindow["hrvTrend"] = "stable";
  if (window7.length >= 4) {
    const mid = Math.floor(window7.length / 2);
    const earlyHrv = mean(window7.slice(0, mid).map((d) => d.hrv));
    const lateHrv = mean(window7.slice(mid).map((d) => d.hrv));
    const diff = lateHrv - earlyHrv;
    if (diff > 3) hrvTrend = "rising";
    else if (diff < -3) hrvTrend = "falling";
  }

  // Natural wake proxy: derive bedtime from last day's consistency, then add avg sleep.
  const lastDay = window7[window7.length - 1];
  const bedtimeMin = 22 * 60 + 45 + Math.round((82 - lastDay.sleepConsistency) * 1.2);
  let naturalWakeMin = bedtimeMin + Math.round(avgSleepMin);

  // HRV adjustment (max ±15 min shift).
  if (hrvTrend === "falling") naturalWakeMin += 15;
  else if (hrvTrend === "rising") naturalWakeMin -= 15;

  const note =
    hrvTrend === "falling"
      ? `HRV-Trend fallend (letzte ${window7.length} Tage) — mehr Erholung empfohlen. Weckfenster 15 Min nach deiner Normalzeit verschoben.`
      : hrvTrend === "rising"
        ? `HRV-Trend steigend (letzte ${window7.length} Tage) — Erholung gut. Weckfenster optimal ausgerichtet.`
        : `Schlafkonsistenz Ø ${Math.round(avgConsistency)}/100 (${window7.length} Tage). Weckfenster ±15 Min um deine natürliche Aufwachzeit.`;

  return {
    recommendedWake: minutesToTime(naturalWakeMin),
    windowStart: minutesToTime(naturalWakeMin - 15),
    windowEnd: minutesToTime(naturalWakeMin + 15),
    consistencyScore: Math.round(avgConsistency),
    hrvTrend,
    note,
  };
}

/** Bedtime-anchored wind-down routine plus a real smart-alarm wake window. */
export function windDownPlan(day: DayMetrics, recoverScore: number, hist: DayMetrics[] = []): WindDownPlan {
  const bedtimeMin =
    22 * 60 + 45 + Math.round((82 - day.sleepConsistency) * 1.2);
  const caf = caffeineModel(day, recoverScore);
  const intense = recoverScore < 55;
  const raw: Omit<WindDownStep, "time">[] = [
    {
      offsetMin: 90,
      title: "Letztes Koffein abgesetzt",
      detail: `Seit ${caf.cutoff} Uhr kein Koffein mehr — schützt deinen Tiefschlaf.`,
    },
    {
      offsetMin: 60,
      title: "Licht dimmen, Screens dunkler",
      detail: "Warmes, gedämpftes Licht signalisiert dem Körper die Melatonin-Freigabe.",
    },
    {
      offsetMin: 45,
      title: intense ? "10 Min sanfte Mobility" : "Leichtes Dehnen",
      detail: "Spannung lösen und den Parasympathikus aktivieren — keine intensive Belastung.",
    },
    {
      offsetMin: 20,
      title: "Bildschirme weglegen",
      detail: "Digital Sunset: blaues Licht und Reize raus aus dem Schlafzimmer.",
    },
    {
      offsetMin: 10,
      title: "Atemprotokoll 4-7-8",
      detail: "Verlängerte Ausatmung senkt Herzfrequenz und Anspannung.",
    },
    {
      offsetMin: 0,
      title: "Schlafenszeit",
      detail: `Zielzeit ${minutesToTime(bedtimeMin)} Uhr — gleiche Zeit stabilisiert den Rhythmus.`,
    },
  ];
  const steps: WindDownStep[] = raw.map((s) => ({
    ...s,
    time: minutesToTime(bedtimeMin - s.offsetMin),
  }));
  const wakeData = computeWakeWindow(hist.length > 0 ? hist : [day]);
  const routineWake = wakeData.recommendedWake;
  return {
    bedtime: minutesToTime(bedtimeMin),
    wake: routineWake,
    steps,
    smartAlarmWindow: `${wakeData.windowStart}–${wakeData.windowEnd}`,
    smartAlarmNote: wakeData.note,
    routineNote:
      day.sleepConsistency >= 80
        ? `Deine Zeiten sind bereits stabil (Konsistenz ${Math.round(day.sleepConsistency)}/100). Halte ${minutesToTime(bedtimeMin)}–${routineWake} Uhr auch am Wochenende.`
        : `Konsistenz ${Math.round(day.sleepConsistency)}/100 — ziele konsequent auf ${minutesToTime(bedtimeMin)} ins Bett und ${routineWake} raus, auch am Wochenende (±30 Min).`,
  };
}

export interface RecoveryLink {
  id: string;
  pillar: "fuel" | "move";
  title: string;
  detail: string;
  route: string;
  tone: "good" | "warn" | "neutral";
}

/** Cross-pillar links: how Fuel (meal-timing) and Move (load) drive recovery. */
export function recoveryConnections(
  day: DayMetrics,
  hist: DayMetrics[],
): RecoveryLink[] {
  const yesterday = hist.length >= 2 ? hist[hist.length - 2] : day;
  const loadBase =
    mean(hist.slice(-28).map((d) => d.trainingLoad)) || yesterday.trainingLoad;

  const mealWarn = day.mealTimingScore < 70;
  const loadHigh = yesterday.trainingLoad > loadBase * 1.25;

  return [
    {
      id: "fuel-meal-timing",
      pillar: "fuel",
      title: "Meal-Timing → Tiefschlaf",
      detail: mealWarn
        ? `Meal-Timing ${Math.round(day.mealTimingScore)}/100 — eine spätere, schwere Mahlzeit kostet dich Tiefschlaf. In Fuel die Chrono-Ernährung prüfen.`
        : `Meal-Timing ${Math.round(day.mealTimingScore)}/100 — dein Essfenster stützt den Schlaf. In Fuel feinjustieren.`,
      route: "/pillar/fuel",
      tone: mealWarn ? "warn" : "good",
    },
    {
      id: "move-load",
      pillar: "move",
      title: "Trainingslast → Nervensystem",
      detail: loadHigh
        ? `Gestern Last ${Math.round(yesterday.trainingLoad)} (Ø ${Math.round(loadBase)}) — hohe Nachbelastung hält dich wach. In Move heute auf Deload steuern.`
        : `Gestern Last ${Math.round(yesterday.trainingLoad)} (Ø ${Math.round(loadBase)}) — moderate Belastung, die Erholung zulässt. Belastung in Move steuern.`,
      route: "/pillar/move",
      tone: loadHigh ? "warn" : "neutral",
    },
  ];
}

export interface ProtocolEffectEstimate {
  hrvDelta: number; // expected ms uplift by next morning
  recoverPoints: number; // expected recover-score nudge
  note: string;
}

/** Deterministic, transparent estimate of a protocol's next-morning effect. */
export function protocolEffectEstimate(p: Protocol): ProtocolEffectEstimate {
  const tags = new Set([...p.goalTags, ...p.triggerTags]);
  let hrv = 2 + Math.min(4, p.durationMin / 6);
  if (p.effect.breathworkDone) hrv += 2.5;
  if (p.effect.mobilityMinutes) hrv += Math.min(2, p.effect.mobilityMinutes * 0.12);
  if (tags.has("hrv")) hrv += 1.5;
  hrv = round(hrv, 1);
  const recoverPoints = Math.max(1, Math.round(hrv * 0.45));
  return {
    hrvDelta: hrv,
    recoverPoints,
    note: `Erwartet bis morgen früh: HRV +${hrv} ms, Recover ≈ +${recoverPoints} Punkte.`,
  };
}

// ============================================================
// MOVE
// ============================================================

export interface LoadStatus {
  acute: number; // 7-day avg load
  chronic: number; // 28-day avg load
  acwr: number;
  tsb: number; // chronic - acute (form)
  zone: "niedrig" | "optimal" | "hoch";
  note: string;
  series: number[]; // last 14 days of training load
}

// `hist` already includes today as its last element (see FoodLoopContext),
// so the windows below count today exactly once.
export function loadStatus(_day: DayMetrics, hist: DayMetrics[]): LoadStatus {
  const series = hist.slice(-14).map((d) => d.trainingLoad);
  const acute = mean(hist.slice(-7).map((d) => d.trainingLoad));
  const chronic = mean(hist.slice(-28).map((d) => d.trainingLoad));
  const acwr = chronic > 0 ? acute / chronic : 1;
  const tsb = chronic - acute;
  const zone: LoadStatus["zone"] = acwr > 1.3 ? "hoch" : acwr < 0.8 ? "niedrig" : "optimal";
  let note: string;
  if (zone === "hoch")
    note = "Akutlast steigt schneller als deine Fitnessbasis — erhöhtes Überlastungsrisiko.";
  else if (zone === "niedrig")
    note = "Akutlast niedrig — Raum für progressiven Aufbau.";
  else note = "Belastungsverhältnis im Sweet-Spot (0,8–1,3).";
  return {
    acute: round(acute),
    chronic: round(chronic),
    acwr: round(acwr, 2),
    tsb: round(tsb),
    zone,
    note,
    series,
  };
}

export interface TrainingCalibration {
  capLevel: 1 | 2 | 3;
  cap: string;
  reason: string;
  recommendation: string;
}

/** Today's intensity ceiling, driven causally by recovery + load + soreness. */
export function trainingCalibration(
  day: DayMetrics,
  hist: DayMetrics[],
  recoverScore: number,
): TrainingCalibration {
  const load = loadStatus(day, hist);
  const limited = recoverScore < 60 || load.acwr > 1.4 || day.soreness >= 3.5;
  const moderate = recoverScore < 72 || load.acwr > 1.25 || day.soreness >= 2.8;

  if (limited) {
    const driver =
      recoverScore < 60
        ? `Recovery bei ${Math.round(recoverScore)}/100`
        : load.acwr > 1.4
          ? `ACWR ${load.acwr.toFixed(2)} (zu hoch)`
          : `Muskelkater ${day.soreness.toFixed(1)}/5`;
    return {
      capLevel: 1,
      cap: "Zone 2 / Mobility",
      reason: `${driver} → Intensität bewusst gedeckelt.`,
      recommendation: "25–35 Min Zone 2 oder Mobility. Keine Spitzen, Volumen nicht steigern.",
    };
  }
  if (moderate) {
    return {
      capLevel: 2,
      cap: "Moderat (bis Zone 3)",
      reason: "Bereitschaft solide, aber nicht voll — saubere, kontrollierte Einheit.",
      recommendation: "Eine klare Zielzone (Kraft ODER Ausdauer), Technik vor Intensität.",
    };
  }
  return {
    capLevel: 3,
    cap: "Frei — Qualitätseinheit",
    reason: `Recovery ${Math.round(recoverScore)}/100 und Form positiv (TSB ${load.tsb}).`,
    recommendation: "Schlüsseleinheit freigeben. Intensität sauber steuern, Cooldown einplanen.",
  };
}

export interface InjuryRisk {
  pct: number; // 0-100
  level: "niedrig" | "erhöht" | "hoch";
  drivers: string[];
  note: string;
}

export function injuryRisk(day: DayMetrics, hist: DayMetrics[]): InjuryRisk {
  const load = loadStatus(day, hist);
  const hrvWindow = hist.slice(-14).map((d) => d.hrv);
  const hrvTrend = mean(hrvWindow.slice(-3)) - mean(hrvWindow.slice(0, 3)); // neg = declining
  const drivers: string[] = [];
  let risk = 12;
  if (load.acwr > 1.3) {
    risk += (load.acwr - 1.3) * 90;
    drivers.push(`ACWR ${load.acwr.toFixed(2)} über Schwelle 1,3`);
  }
  if (day.soreness >= 3) {
    risk += (day.soreness - 2.5) * 12;
    drivers.push(`Anhaltender Muskelkater ${day.soreness.toFixed(1)}/5`);
  }
  if (hrvTrend < -2) {
    risk += Math.min(20, -hrvTrend * 2);
    drivers.push("HRV-Abwärtstrend über 2 Wochen");
  }
  if (load.acute - load.chronic > 25) {
    risk += 10;
    drivers.push("Akuter Belastungssprung gegenüber Basis");
  }
  const pctRisk = clamp(round(risk), 0, 95);
  const level: InjuryRisk["level"] = pctRisk >= 55 ? "hoch" : pctRisk >= 30 ? "erhöht" : "niedrig";
  const note =
    drivers.length === 0
      ? "Keine erhöhten Risikomarker — Belastung und Erholung im Gleichgewicht."
      : "Frühwarnung: Marker deuten auf steigendes Überlastungsrisiko in den nächsten Tagen.";
  return { pct: pctRisk, level, drivers, note };
}

export interface HrZone {
  zone: 1 | 2 | 3 | 4 | 5;
  label: string;
  lowBpm: number;
  highBpm: number;
  purpose: string;
}
export interface HrZones {
  maxHr: number;
  restingHr: number;
  zones: HrZone[];
  adjusted: boolean;
  note: string;
}

/**
 * Shared Karvonen HR zone definitions (zone boundaries as fractions of HRR).
 * Used by both `hrZones` (pillar engine) and `computeHRZones` (running engine)
 * so zone labels and percentages stay in one authoritative place.
 */
export const HR_ZONE_DEFS: readonly {
  z: HrZone["zone"]; label: string; lo: number; hi: number; purpose: string;
}[] = [
  { z: 1, label: "Zone 1 — Regeneration", lo: 0.5, hi: 0.6, purpose: "Aktive Erholung, Durchblutung" },
  { z: 2, label: "Zone 2 — Grundlage",    lo: 0.6, hi: 0.7, purpose: "Fettstoffwechsel, aerobe Basis" },
  { z: 3, label: "Zone 3 — Tempo",        lo: 0.7, hi: 0.8, purpose: "Aerobe Kapazität" },
  { z: 4, label: "Zone 4 — Schwelle",     lo: 0.8, hi: 0.9, purpose: "Laktatschwelle, VO₂" },
  { z: 5, label: "Zone 5 — Maximal",      lo: 0.9, hi: 1.0, purpose: "Spitzenleistung, anaerob" },
] as const;

/** Karvonen HR zones, optionally shifted down when recovery is low. */
export function hrZones(day: DayMetrics, recoverScore: number): HrZones {
  const maxHr = 220 - ASSUMED_AGE;
  const rhr = Math.round(day.restingHR);
  const reserve = maxHr - rhr;
  const adjusted = recoverScore < 60;
  const shift = adjusted ? 0.05 : 0; // pull intensity ceilings down on low-recovery days
  const zones: HrZone[] = HR_ZONE_DEFS.map((d) => ({
    zone: d.z,
    label: d.label,
    lowBpm: Math.round(rhr + reserve * Math.max(0, d.lo - shift)),
    highBpm: Math.round(rhr + reserve * Math.max(0, d.hi - shift)),
    purpose: d.purpose,
  }));
  return {
    maxHr,
    restingHr: rhr,
    zones,
    adjusted,
    note: adjusted
      ? "Zonen heute ~5 % nach unten korrigiert — niedrige Recovery begrenzt die sinnvolle Intensität."
      : "Zonen nach Karvonen (Herzfrequenzreserve) aus deinem aktuellen Ruhepuls.",
  };
}

export interface FitnessEstimate {
  vo2max: number;
  fitnessAge: number;
  chronoAge: number;
  delta: number; // chronoAge - fitnessAge (positive = fitter than age)
  rating: string;
  note: string;
}

/** Estimate VO₂max (Uth–Sørensen) and map to a fitness age. */
export function fitnessEstimate(day: DayMetrics, hist: DayMetrics[]): FitnessEstimate {
  const maxHr = 220 - ASSUMED_AGE;
  // Fall back to today's resting HR when history is empty so we never divide by zero.
  const rhrAvg = mean(hist.slice(-14).map((d) => d.restingHR)) || day.restingHR || maxHr;
  // Uth–Sørensen: VO2max ≈ 15.3 × (HRmax / HRrest), nudged by activity volume.
  const activityBonus = clamp((mean(hist.slice(-14).map((d) => d.activeMinutes)) - 45) / 30, -1, 2);
  const vo2max = round(15.3 * (maxHr / rhrAvg) + activityBonus, 1);
  // Rough VO2max→age mapping for an active adult.
  const fitnessAge = Math.round(clamp(85 - vo2max * 1.15, 18, 75));
  const delta = ASSUMED_AGE - fitnessAge;
  const rating =
    vo2max >= 50 ? "Exzellent" : vo2max >= 43 ? "Sehr gut" : vo2max >= 36 ? "Gut" : "Durchschnitt";
  const note =
    delta > 0
      ? `Geschätztes Fitnessalter ${fitnessAge} — rund ${delta} Jahre unter deinem kalendarischen Alter.`
      : `Geschätztes Fitnessalter ${fitnessAge} — Aufbau von Ausdauer würde es senken.`;
  return { vo2max, fitnessAge, chronoAge: ASSUMED_AGE, delta, rating, note };
}

export interface MobilityMove {
  name: string;
  durationSec: number;
  area: string;
}
export interface MobilityRoutine {
  focus: string;
  totalMin: number;
  moves: MobilityMove[];
}

export function mobilityRoutine(day: DayMetrics): MobilityRoutine {
  const sore = day.soreness >= 3;
  const moves: MobilityMove[] = sore
    ? [
        { name: "Katze-Kuh", durationSec: 60, area: "Wirbelsäule" },
        { name: "Hüftöffner (90/90)", durationSec: 90, area: "Hüfte" },
        { name: "Faszienrolle Beine", durationSec: 120, area: "Beine" },
        { name: "Brustöffner an der Wand", durationSec: 60, area: "Brust/Schulter" },
        { name: "Tiefe Hocke halten", durationSec: 90, area: "Knöchel/Hüfte" },
      ]
    : [
        { name: "Dynamische Beinschwünge", durationSec: 60, area: "Hüfte" },
        { name: "Welt-größter-Stretch", durationSec: 90, area: "Ganzkörper" },
        { name: "Schulterkreisen mit Band", durationSec: 60, area: "Schulter" },
        { name: "Ausfallschritt-Rotation", durationSec: 90, area: "Hüfte/Rumpf" },
      ];
  const totalMin = Math.round(moves.reduce((s, m) => s + m.durationSec, 0) / 60);
  return {
    focus: sore ? "Regenerative Mobility (erhöhter Muskelkater)" : "Aktivierende Mobility",
    totalMin,
    moves,
  };
}

// ============================================================
// FUEL
// ============================================================

export interface MacroSplit {
  proteinG: number;
  carbsG: number;
  fatG: number;
  proteinKcal: number;
  carbsKcal: number;
  fatKcal: number;
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
  calories: number;
}

/** Reconstruct a deterministic macro split from calories + logged protein. */
export function macroSplit(day: DayMetrics): MacroSplit {
  const proteinKcal = day.protein * 4;
  // Fat ~30 % of calories, remainder carbs (deterministic, clamped).
  const fatKcal = Math.round(day.calories * 0.3);
  const carbsKcal = Math.max(0, day.calories - proteinKcal - fatKcal);
  const carbsG = Math.round(carbsKcal / 4);
  const fatG = Math.round(fatKcal / 9);
  const total = day.calories || 1;
  return {
    proteinG: Math.round(day.protein),
    carbsG,
    fatG,
    proteinKcal,
    carbsKcal,
    fatKcal,
    proteinPct: round((proteinKcal / total) * 100),
    carbsPct: round((carbsKcal / total) * 100),
    fatPct: round((fatKcal / total) * 100),
    calories: day.calories,
  };
}

export interface Micronutrient {
  name: string;
  pctRda: number; // 0-130 of recommended daily allowance
  status: "gut" | "grenzwertig" | "niedrig";
  group: string;
  linkedTo?: string; // which intake driver it tracks
}
export interface MicronutrientReport {
  items: Micronutrient[];
  lowCount: number;
  borderlineCount: number;
  summary: string;
}

const MICRO_DEFS: { name: string; group: string; link?: keyof DayMetrics; driver?: string }[] = [
  { name: "Vitamin D", group: "Vitamine", driver: "supplement" },
  { name: "Vitamin B12", group: "Vitamine", driver: "supplement" },
  { name: "Vitamin B6", group: "Vitamine" },
  { name: "Vitamin B1 (Thiamin)", group: "Vitamine" },
  { name: "Vitamin B2 (Riboflavin)", group: "Vitamine" },
  { name: "Vitamin B3 (Niacin)", group: "Vitamine" },
  { name: "Folat (B9)", group: "Vitamine", driver: "fiber" },
  { name: "Vitamin C", group: "Vitamine", driver: "fiber" },
  { name: "Vitamin A", group: "Vitamine" },
  { name: "Vitamin E", group: "Vitamine" },
  { name: "Vitamin K", group: "Vitamine", driver: "fiber" },
  { name: "Biotin (B7)", group: "Vitamine" },
  { name: "Pantothensäure (B5)", group: "Vitamine" },
  { name: "Magnesium", group: "Mineralstoffe", driver: "fiber" },
  { name: "Eisen", group: "Mineralstoffe", driver: "protein" },
  { name: "Zink", group: "Mineralstoffe", driver: "protein" },
  { name: "Kalzium", group: "Mineralstoffe" },
  { name: "Kalium", group: "Mineralstoffe", driver: "fiber" },
  { name: "Natrium", group: "Mineralstoffe", driver: "hydration" },
  { name: "Phosphor", group: "Mineralstoffe", driver: "protein" },
  { name: "Selen", group: "Spurenelemente", driver: "supplement" },
  { name: "Kupfer", group: "Spurenelemente" },
  { name: "Mangan", group: "Spurenelemente", driver: "fiber" },
  { name: "Jod", group: "Spurenelemente", driver: "supplement" },
  { name: "Chrom", group: "Spurenelemente" },
  { name: "Molybdän", group: "Spurenelemente" },
  { name: "Omega-3 (EPA/DHA)", group: "Fettsäuren", driver: "supplement" },
  { name: "Omega-6", group: "Fettsäuren" },
  { name: "Cholin", group: "Sonstige", driver: "protein" },
  { name: "Ballaststoffe", group: "Sonstige", driver: "fiber" },
  { name: "Coenzym Q10", group: "Sonstige", driver: "supplement" },
  { name: "L-Carnitin", group: "Aminosäuren", driver: "protein" },
  { name: "Glutamin", group: "Aminosäuren", driver: "protein" },
  { name: "Leucin", group: "Aminosäuren", driver: "protein" },
  { name: "Taurin", group: "Aminosäuren" },
  { name: "Kreatin", group: "Sonstige", driver: "supplement" },
  { name: "Vitamin D3/K2", group: "Sonstige", driver: "supplement" },
];

export function micronutrients(day: DayMetrics): MicronutrientReport {
  const rng = rngFrom(hashStr(day.date + "micro"));
  // Guard the protein target so a zero target can't produce NaN ratios.
  const proteinRatio = clamp(day.proteinTarget > 0 ? day.protein / day.proteinTarget : 0, 0, 1.2);
  const fiberRatio = clamp(day.fiber / 30, 0, 1.2);
  const hydrationRatio = clamp(day.hydration / 2.5, 0, 1.2);
  const supp = day.supplementAdherence;

  const items: Micronutrient[] = MICRO_DEFS.map((d) => {
    let base = 70 + rng() * 45; // 70-115 baseline coverage
    let linkedTo: string | undefined;
    if (d.driver === "protein") {
      base = base * (0.6 + proteinRatio * 0.4);
      linkedTo = "Protein";
    } else if (d.driver === "fiber") {
      base = base * (0.55 + fiberRatio * 0.45);
      linkedTo = "Ballaststoffe";
    } else if (d.driver === "hydration") {
      base = base * (0.6 + hydrationRatio * 0.4);
      linkedTo = "Hydration";
    } else if (d.driver === "supplement") {
      base = base * (0.5 + supp * 0.5);
      linkedTo = "Supplement-Plan";
    }
    const pctRda = clamp(round(base), 20, 130);
    const status: Micronutrient["status"] =
      pctRda < 70 ? "niedrig" : pctRda < 90 ? "grenzwertig" : "gut";
    return { name: d.name, group: d.group, pctRda, status, linkedTo };
  });

  const lowCount = items.filter((i) => i.status === "niedrig").length;
  const borderlineCount = items.filter((i) => i.status === "grenzwertig").length;
  const summary =
    lowCount === 0
      ? `Alle ${items.length} Mikronährstoffe im grünen Bereich.`
      : `${lowCount} von ${items.length} Mikronährstoffen unter 70 % — meist an Ballaststoff- & Supplement-Lücken gekoppelt.`;
  return { items, lowCount, borderlineCount, summary };
}

// ---------- Micronutrient food sources (static, deterministic) ----------
//
// A static food catalog + per-nutrient coverage map (analog MEAL_LIBRARY /
// FERMENTED_SOURCES). Tapping a micronutrient gap surfaces 3-5 real foods
// that close it; the macros are per-portion so they can flow straight into
// the existing addFoodLog path. No LLM, no network — pure lookup.

interface MicroFoodDef {
  name: string;
  portion: string;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  calories: number;
}

const MICRO_FOOD_CATALOG = {
  lachs: { name: "Lachsfilet", portion: "150 g", protein: 30, carbs: 0, fat: 20, fiber: 0, calories: 300 },
  hering: { name: "Hering", portion: "100 g", protein: 18, carbs: 0, fat: 15, fiber: 0, calories: 210 },
  eier: { name: "Eier", portion: "2 Stück", protein: 13, carbs: 1, fat: 11, fiber: 0, calories: 155 },
  rind: { name: "Rinderfilet", portion: "150 g", protein: 32, carbs: 0, fat: 8, fiber: 0, calories: 210 },
  leber: { name: "Rinderleber", portion: "100 g", protein: 20, carbs: 4, fat: 4, fiber: 0, calories: 135 },
  huhn: { name: "Hähnchenbrust", portion: "150 g", protein: 35, carbs: 0, fat: 4, fiber: 0, calories: 180 },
  linsen: { name: "Linsen, gekocht", portion: "200 g", protein: 18, carbs: 40, fat: 1, fiber: 16, calories: 230 },
  kichererbsen: { name: "Kichererbsen", portion: "200 g", protein: 15, carbs: 45, fat: 5, fiber: 12, calories: 290 },
  kidneybohnen: { name: "Kidneybohnen", portion: "200 g", protein: 17, carbs: 40, fat: 1, fiber: 13, calories: 250 },
  hafer: { name: "Haferflocken", portion: "60 g", protein: 8, carbs: 36, fat: 4, fiber: 6, calories: 220 },
  vollkornbrot: { name: "Vollkornbrot", portion: "2 Scheiben", protein: 7, carbs: 40, fat: 2, fiber: 8, calories: 200 },
  quinoa: { name: "Quinoa, gekocht", portion: "200 g", protein: 8, carbs: 40, fat: 4, fiber: 5, calories: 240 },
  spinat: { name: "Spinat, gedünstet", portion: "200 g", protein: 6, carbs: 4, fat: 1, fiber: 5, calories: 50 },
  brokkoli: { name: "Brokkoli", portion: "200 g", protein: 6, carbs: 8, fat: 1, fiber: 6, calories: 70 },
  gruenkohl: { name: "Grünkohl", portion: "150 g", protein: 5, carbs: 6, fat: 1, fiber: 5, calories: 65 },
  paprika: { name: "Rote Paprika", portion: "1 Stück", protein: 2, carbs: 9, fat: 0, fiber: 3, calories: 45 },
  karotten: { name: "Karotten", portion: "2 Stück", protein: 1, carbs: 12, fat: 0, fiber: 5, calories: 60 },
  suesskartoffel: { name: "Süßkartoffel", portion: "200 g", protein: 3, carbs: 40, fat: 0, fiber: 6, calories: 180 },
  avocado: { name: "Avocado", portion: "½ Frucht", protein: 2, carbs: 6, fat: 15, fiber: 5, calories: 160 },
  banane: { name: "Banane", portion: "1 Stück", protein: 1, carbs: 27, fat: 0, fiber: 3, calories: 105 },
  orange: { name: "Orange", portion: "1 Stück", protein: 1, carbs: 15, fat: 0, fiber: 3, calories: 65 },
  kiwi: { name: "Kiwi", portion: "2 Stück", protein: 2, carbs: 20, fat: 1, fiber: 4, calories: 90 },
  beeren: { name: "Beerenmix", portion: "150 g", protein: 1, carbs: 15, fat: 0, fiber: 5, calories: 70 },
  mandeln: { name: "Mandeln", portion: "30 g", protein: 6, carbs: 6, fat: 15, fiber: 4, calories: 175 },
  walnuesse: { name: "Walnüsse", portion: "30 g", protein: 5, carbs: 4, fat: 20, fiber: 2, calories: 200 },
  paranuesse: { name: "Paranüsse", portion: "2 Stück", protein: 2, carbs: 1, fat: 7, fiber: 1, calories: 70 },
  kuerbiskerne: { name: "Kürbiskerne", portion: "30 g", protein: 9, carbs: 4, fat: 14, fiber: 2, calories: 170 },
  sonnenblumenkerne: { name: "Sonnenblumenkerne", portion: "30 g", protein: 6, carbs: 6, fat: 15, fiber: 3, calories: 175 },
  leinsamen: { name: "Leinsamen, geschrotet", portion: "2 EL", protein: 4, carbs: 6, fat: 8, fiber: 6, calories: 110 },
  chiasamen: { name: "Chiasamen", portion: "2 EL", protein: 4, carbs: 8, fat: 8, fiber: 9, calories: 120 },
  joghurt: { name: "Naturjoghurt", portion: "200 g", protein: 8, carbs: 10, fat: 7, fiber: 0, calories: 130 },
  kaese: { name: "Emmentaler", portion: "50 g", protein: 14, carbs: 0, fat: 15, fiber: 0, calories: 190 },
  huettenkaese: { name: "Hüttenkäse", portion: "200 g", protein: 24, carbs: 6, fat: 8, fiber: 0, calories: 200 },
  tofu: { name: "Tofu", portion: "150 g", protein: 18, carbs: 3, fat: 8, fiber: 2, calories: 145 },
  edamame: { name: "Edamame", portion: "150 g", protein: 17, carbs: 12, fat: 7, fiber: 8, calories: 180 },
  pilze: { name: "Champignons", portion: "200 g", protein: 6, carbs: 6, fat: 1, fiber: 4, calories: 60 },
  zartbitter: { name: "Zartbitterschokolade 85 %", portion: "20 g", protein: 2, carbs: 6, fat: 9, fiber: 2, calories: 120 },
  algen: { name: "Nori-Algen", portion: "5 g", protein: 2, carbs: 2, fat: 0, fiber: 2, calories: 20 },
  bruehe: { name: "Gemüsebrühe", portion: "1 Tasse", protein: 1, carbs: 2, fat: 0, fiber: 0, calories: 15 },
} satisfies Record<string, MicroFoodDef>;

type MicroFoodKey = keyof typeof MICRO_FOOD_CATALOG;

/** Per-nutrient food sources with approximate % RDA coverage per portion. */
const MICRO_FOOD_MAP: Record<string, { food: MicroFoodKey; pct: number }[]> = {
  "Vitamin D": [
    { food: "hering", pct: 100 }, { food: "lachs", pct: 80 }, { food: "eier", pct: 15 }, { food: "pilze", pct: 15 },
  ],
  "Vitamin B12": [
    { food: "leber", pct: 100 }, { food: "lachs", pct: 80 }, { food: "rind", pct: 60 }, { food: "eier", pct: 25 }, { food: "kaese", pct: 20 },
  ],
  "Vitamin B6": [
    { food: "kichererbsen", pct: 55 }, { food: "lachs", pct: 45 }, { food: "huhn", pct: 40 }, { food: "banane", pct: 25 },
  ],
  "Vitamin B1 (Thiamin)": [
    { food: "sonnenblumenkerne", pct: 45 }, { food: "hafer", pct: 35 }, { food: "linsen", pct: 30 }, { food: "vollkornbrot", pct: 25 },
  ],
  "Vitamin B2 (Riboflavin)": [
    { food: "eier", pct: 30 }, { food: "pilze", pct: 30 }, { food: "joghurt", pct: 25 }, { food: "mandeln", pct: 25 },
  ],
  "Vitamin B3 (Niacin)": [
    { food: "huhn", pct: 70 }, { food: "lachs", pct: 60 }, { food: "rind", pct: 45 }, { food: "pilze", pct: 25 },
  ],
  "Folat (B9)": [
    { food: "spinat", pct: 55 }, { food: "linsen", pct: 45 }, { food: "kichererbsen", pct: 40 }, { food: "brokkoli", pct: 30 }, { food: "gruenkohl", pct: 30 },
  ],
  "Vitamin C": [
    { food: "paprika", pct: 100 }, { food: "brokkoli", pct: 90 }, { food: "kiwi", pct: 90 }, { food: "orange", pct: 70 },
  ],
  "Vitamin A": [
    { food: "leber", pct: 100 }, { food: "karotten", pct: 100 }, { food: "suesskartoffel", pct: 100 }, { food: "gruenkohl", pct: 50 }, { food: "spinat", pct: 45 },
  ],
  "Vitamin E": [
    { food: "sonnenblumenkerne", pct: 65 }, { food: "mandeln", pct: 50 }, { food: "avocado", pct: 20 }, { food: "lachs", pct: 15 },
  ],
  "Vitamin K": [
    { food: "gruenkohl", pct: 100 }, { food: "spinat", pct: 100 }, { food: "brokkoli", pct: 90 }, { food: "avocado", pct: 20 },
  ],
  "Biotin (B7)": [
    { food: "eier", pct: 50 }, { food: "sonnenblumenkerne", pct: 25 }, { food: "mandeln", pct: 15 }, { food: "suesskartoffel", pct: 10 },
  ],
  "Pantothensäure (B5)": [
    { food: "sonnenblumenkerne", pct: 40 }, { food: "pilze", pct: 30 }, { food: "avocado", pct: 30 }, { food: "huhn", pct: 25 },
  ],
  Magnesium: [
    { food: "kuerbiskerne", pct: 40 }, { food: "mandeln", pct: 25 }, { food: "hafer", pct: 25 }, { food: "spinat", pct: 20 }, { food: "zartbitter", pct: 15 },
  ],
  Eisen: [
    { food: "leber", pct: 40 }, { food: "linsen", pct: 35 }, { food: "rind", pct: 25 }, { food: "kuerbiskerne", pct: 25 }, { food: "spinat", pct: 20 },
  ],
  Zink: [
    { food: "rind", pct: 55 }, { food: "kuerbiskerne", pct: 30 }, { food: "kaese", pct: 20 }, { food: "hafer", pct: 20 },
  ],
  Kalzium: [
    { food: "kaese", pct: 45 }, { food: "tofu", pct: 35 }, { food: "joghurt", pct: 25 }, { food: "gruenkohl", pct: 20 }, { food: "mandeln", pct: 10 },
  ],
  Kalium: [
    { food: "spinat", pct: 25 }, { food: "suesskartoffel", pct: 20 }, { food: "linsen", pct: 20 }, { food: "avocado", pct: 15 }, { food: "banane", pct: 12 },
  ],
  Natrium: [
    { food: "bruehe", pct: 30 }, { food: "kaese", pct: 20 }, { food: "vollkornbrot", pct: 15 }, { food: "huettenkaese", pct: 15 },
  ],
  Phosphor: [
    { food: "huettenkaese", pct: 35 }, { food: "lachs", pct: 35 }, { food: "kuerbiskerne", pct: 35 }, { food: "linsen", pct: 30 },
  ],
  Selen: [
    { food: "paranuesse", pct: 100 }, { food: "lachs", pct: 60 }, { food: "huhn", pct: 30 }, { food: "eier", pct: 25 },
  ],
  Kupfer: [
    { food: "leber", pct: 100 }, { food: "linsen", pct: 30 }, { food: "walnuesse", pct: 25 }, { food: "zartbitter", pct: 25 },
  ],
  Mangan: [
    { food: "hafer", pct: 80 }, { food: "quinoa", pct: 60 }, { food: "walnuesse", pct: 50 }, { food: "vollkornbrot", pct: 40 },
  ],
  Jod: [
    { food: "algen", pct: 100 }, { food: "hering", pct: 60 }, { food: "joghurt", pct: 15 }, { food: "eier", pct: 10 },
  ],
  Chrom: [
    { food: "brokkoli", pct: 30 }, { food: "vollkornbrot", pct: 20 }, { food: "huhn", pct: 10 }, { food: "banane", pct: 5 },
  ],
  Molybdän: [
    { food: "linsen", pct: 100 }, { food: "kidneybohnen", pct: 90 }, { food: "hafer", pct: 30 }, { food: "eier", pct: 15 },
  ],
  "Omega-3 (EPA/DHA)": [
    { food: "lachs", pct: 100 }, { food: "hering", pct: 100 }, { food: "leinsamen", pct: 80 }, { food: "chiasamen", pct: 70 }, { food: "walnuesse", pct: 60 },
  ],
  "Omega-6": [
    { food: "sonnenblumenkerne", pct: 80 }, { food: "walnuesse", pct: 60 }, { food: "tofu", pct: 20 }, { food: "avocado", pct: 15 },
  ],
  Cholin: [
    { food: "leber", pct: 100 }, { food: "eier", pct: 60 }, { food: "lachs", pct: 25 }, { food: "edamame", pct: 25 }, { food: "huettenkaese", pct: 15 },
  ],
  Ballaststoffe: [
    { food: "linsen", pct: 55 }, { food: "chiasamen", pct: 30 }, { food: "vollkornbrot", pct: 25 }, { food: "hafer", pct: 20 }, { food: "beeren", pct: 15 },
  ],
  "Coenzym Q10": [
    { food: "rind", pct: 30 }, { food: "hering", pct: 25 }, { food: "walnuesse", pct: 10 }, { food: "brokkoli", pct: 5 },
  ],
  "L-Carnitin": [
    { food: "rind", pct: 80 }, { food: "huhn", pct: 15 }, { food: "kaese", pct: 10 }, { food: "avocado", pct: 5 },
  ],
  Glutamin: [
    { food: "rind", pct: 40 }, { food: "huettenkaese", pct: 35 }, { food: "eier", pct: 25 }, { food: "tofu", pct: 25 },
  ],
  Leucin: [
    { food: "huhn", pct: 60 }, { food: "huettenkaese", pct: 50 }, { food: "tofu", pct: 30 }, { food: "eier", pct: 25 }, { food: "linsen", pct: 25 },
  ],
  Taurin: [
    { food: "lachs", pct: 40 }, { food: "hering", pct: 35 }, { food: "rind", pct: 30 }, { food: "eier", pct: 5 },
  ],
  Kreatin: [
    { food: "rind", pct: 40 }, { food: "hering", pct: 35 }, { food: "lachs", pct: 30 }, { food: "huhn", pct: 25 },
  ],
  "Vitamin D3/K2": [
    { food: "hering", pct: 80 }, { food: "kaese", pct: 25 }, { food: "leber", pct: 20 }, { food: "eier", pct: 15 },
  ],
};

export interface MicroFoodSuggestion extends MicroFoodDef {
  /** Approximate % of the daily requirement one portion covers. */
  coveragePct: number;
}

/**
 * Static food suggestions that close a given micronutrient gap.
 * Deterministic lookup, sorted by coverage — no LLM, no network.
 * Returns [] for unknown nutrient names.
 */
export function microFoodSuggestions(nutrient: string): MicroFoodSuggestion[] {
  const entries = MICRO_FOOD_MAP[nutrient];
  if (!entries) return [];
  return entries
    .map((e) => ({ ...MICRO_FOOD_CATALOG[e.food], coveragePct: e.pct }))
    .sort((a, b) => b.coveragePct - a.coveragePct)
    .slice(0, 5);
}

// ---------- Metabolism Fingerprint (adaptive TDEE) ----------
//
// "Measured, not estimated": instead of a population BMR formula, the true daily
// energy expenditure is back-calculated from the energy-balance identity over a
// trailing window — average intake minus the energy implied by the body-weight
// trend (7700 kcal per kg of body mass). This needs only logged calories + a
// body-weight series; no height/age/sex assumptions enter the TDEE itself.
//
// Metabolic adaptation (the well-documented slowdown during sustained deficits)
// is surfaced by comparing the measured TDEE of the window's first half vs its
// second half. The Biological Score is never touched.

export interface MetabolismFingerprint {
  status: "ok" | "insufficient";
  windowDays: number; // days actually used
  daysAvailable: number; // weight-logged days in history
  tdee: number; // kcal/day, measured via energy balance
  avgIntake: number; // kcal/day mean over the window
  weightChangeKg: number; // net trend change over the window (− = loss)
  weeklyRateKg: number; // kg/week trend
  dailyBalance: number; // kcal/day surplus(+)/deficit(−)
  trend: "abnehmend" | "stabil" | "zunehmend";
  confidence: "erste Schätzung" | "mittel" | "hoch";
  adaptationPct: number; // % change late-half vs early-half TDEE (− = slowed)
  adapted: boolean; // meaningful metabolic adaptation detected
  recommendedIntake: number; // kcal/day for the goal
  goalLabel: string;
  note: string;
  detail: string;
  weightSeries: number[]; // window, oldest → newest
  intakeSeries: number[]; // window, oldest → newest
}

/** Parse an ISO `YYYY-MM-DD` date into an integer day number (days since epoch). */
function isoToDayNum(date: string): number {
  const t = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(t) ? Math.round(t / 86_400_000) : 0;
}

/**
 * Least-squares slope of `ys` over explicit `xs` positions (per-unit-x change).
 * Using real calendar-day positions (not array indices) keeps the rate correct
 * even when weight logs are sparse or have gaps.
 */
function slopeXY(xs: number[], ys: number[]): number {
  const n = ys.length;
  if (n < 2) return 0;
  const xm = mean(xs);
  const ym = mean(ys);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - xm) * (ys[i] - ym);
    den += (xs[i] - xm) ** 2;
  }
  return den ? num / den : 0;
}

/** Energy-balance TDEE for a window slice (oldest → newest), day-delta aware. */
function tdeeFromWindow(days: number[], weights: number[], intakes: number[]): number {
  if (weights.length < 2) return mean(intakes);
  const slope = slopeXY(days, weights); // kg/day
  const dailyBalance = slope * 7700; // kcal/day stored (+ gain / − loss)
  return mean(intakes) - dailyBalance;
}

const KCAL_PER_KG = 7700;
const MAX_TDEE_WINDOW = 56;
const MIN_TDEE_WINDOW = 14;

/**
 * Adaptive TDEE / metabolism fingerprint from the body-weight + intake trend.
 * `hist` is the full history INCLUDING today as its last element.
 */
export function metabolismFingerprint(
  hist: DayMetrics[],
  goal: string,
): MetabolismFingerprint {
  // Use the most recent contiguous run of weight-logged days.
  const logged = hist.filter((d) => typeof d.weightKg === "number");
  const daysAvailable = logged.length;
  const goalKey = normGoal(goal);
  const goalLabel = GOAL_LABEL[goalKey];

  if (daysAvailable < MIN_TDEE_WINDOW) {
    return {
      status: "insufficient",
      windowDays: daysAvailable,
      daysAvailable,
      tdee: 0,
      avgIntake: 0,
      weightChangeKg: 0,
      weeklyRateKg: 0,
      dailyBalance: 0,
      trend: "stabil",
      confidence: "erste Schätzung",
      adaptationPct: 0,
      adapted: false,
      recommendedIntake: 0,
      goalLabel,
      note: `Stoffwechsel-Fingerprint sammelt noch Daten (${daysAvailable}/${MIN_TDEE_WINDOW} Tage).`,
      detail:
        "Sobald genug Gewichts- und Kalorienverläufe vorliegen, wird dein realer Tagesverbrauch aus der Energiebilanz berechnet — gemessen statt geschätzt.",
      weightSeries: logged.map((d) => d.weightKg as number),
      intakeSeries: logged.map((d) => d.calories),
    };
  }

  const windowDays = Math.min(MAX_TDEE_WINDOW, daysAvailable);
  const win = logged.slice(daysAvailable - windowDays); // oldest → newest
  const weights = win.map((d) => d.weightKg as number);
  const intakes = win.map((d) => d.calories);
  const dayNums = win.map((d) => isoToDayNum(d.date));
  const spanDays = dayNums[dayNums.length - 1] - dayNums[0]; // calendar days covered

  const avgIntake = Math.round(mean(intakes));
  const slope = slopeXY(dayNums, weights); // kg/day
  const weightChangeKg = round(slope * spanDays, 1);
  const weeklyRateKg = round(slope * 7, 2);
  const dailyBalance = Math.round(slope * KCAL_PER_KG);
  const tdee = Math.round(avgIntake - dailyBalance);

  const trend: MetabolismFingerprint["trend"] =
    weeklyRateKg <= -0.1 ? "abnehmend" : weeklyRateKg >= 0.1 ? "zunehmend" : "stabil";

  const confidence: MetabolismFingerprint["confidence"] =
    windowDays >= 56 ? "hoch" : windowDays >= 30 ? "mittel" : "erste Schätzung";

  // Metabolic adaptation: early vs late half measured TDEE.
  const half = Math.floor(windowDays / 2);
  let adaptationPct = 0;
  if (half >= 7) {
    const earlyTdee = tdeeFromWindow(
      dayNums.slice(0, half),
      weights.slice(0, half),
      intakes.slice(0, half),
    );
    const lateTdee = tdeeFromWindow(
      dayNums.slice(windowDays - half),
      weights.slice(windowDays - half),
      intakes.slice(windowDays - half),
    );
    if (earlyTdee > 0) adaptationPct = round(((lateTdee - earlyTdee) / earlyTdee) * 100, 1);
  }
  // Only flag a slowdown that coincides with an actual deficit (weight loss).
  const adapted = adaptationPct <= -4 && weightChangeKg < 0;

  // Goal-aware target intake.
  let recommendedIntake = tdee;
  if (goalKey === "cut") recommendedIntake = Math.round(Math.max(tdee * 0.8, tdee - 450));
  else if (goalKey === "build") recommendedIntake = tdee + 250;

  const rateAbs = Math.abs(weeklyRateKg).toFixed(2).replace(".", ",");
  const note =
    trend === "stabil"
      ? `Gemessener Verbrauch ≈ ${tdee} kcal/Tag · Gewicht stabil.`
      : `Gemessener Verbrauch ≈ ${tdee} kcal/Tag · ${rateAbs} kg/Woche ${trend === "abnehmend" ? "abnehmend" : "zunehmend"}.`;

  const detail = adapted
    ? `Über ${windowDays} Tage liegt dein Verbrauch bei ~${tdee} kcal — aus der Energiebilanz berechnet, nicht über eine Formel geschätzt. Dein Stoffwechsel hat sich im Defizit um ${Math.abs(adaptationPct)
        .toString()
        .replace(".", ",")} % verlangsamt (Adaption). Ein Refeed-Tag oder eine Diätpause kann ihn wieder anheben.`
    : `Über ${windowDays} Tage liegt dein Verbrauch bei ~${tdee} kcal — berechnet aus Ø ${avgIntake} kcal Zufuhr und einem Gewichtstrend von ${weightChangeKg
        .toString()
        .replace(".", ",")} kg. Das ist dein gemessener Tagesumsatz, nicht eine Schätzung.`;

  return {
    status: "ok",
    windowDays,
    daysAvailable,
    tdee,
    avgIntake,
    weightChangeKg,
    weeklyRateKg,
    dailyBalance,
    trend,
    confidence,
    adaptationPct,
    adapted,
    recommendedIntake,
    goalLabel,
    note,
    detail,
    weightSeries: weights,
    intakeSeries: intakes,
  };
}

type GoalKey = "cut" | "build" | "maintain";
const GOAL_LABEL: Record<GoalKey, string> = {
  cut: "Abnehmen",
  build: "Muskelaufbau",
  maintain: "Gewicht halten",
};
function normGoal(goal: string): GoalKey {
  const g = goal.toLowerCase();
  if (/weight|loss|abnehm|gewicht|fett|cut|defizit/.test(g)) return "cut";
  if (/muscle|muskel|aufbau|build|performance|leistung|mass/.test(g)) return "build";
  return "maintain";
}

export interface SupplementRec {
  name: string;
  evidence: "Stark" | "Moderat" | "Aufkommend";
  timing: string;
  reason: string;
  priority: number;
}

export function supplementIntelligence(
  day: DayMetrics,
  micro: MicronutrientReport,
): SupplementRec[] {
  const recs: SupplementRec[] = [];
  const low = (name: string) => micro.items.find((i) => i.name === name && i.status !== "gut");

  if (low("Vitamin D") || low("Vitamin D3/K2")) {
    recs.push({
      name: "Vitamin D3 + K2",
      evidence: "Stark",
      timing: "Morgens zur fetthaltigen Mahlzeit",
      reason: "Vitamin-D-Abdeckung unter Ziel — relevant für Knochen, Immunsystem & Recovery.",
      priority: 0.9,
    });
  }
  if (low("Omega-3 (EPA/DHA)")) {
    recs.push({
      name: "Omega-3 (EPA/DHA)",
      evidence: "Stark",
      timing: "Zur Hauptmahlzeit",
      reason: "Omega-3 niedrig — entzündungshemmend, unterstützt Herz & Regeneration.",
      priority: 0.85,
    });
  }
  if (low("Magnesium")) {
    recs.push({
      name: "Magnesium Glycinat",
      evidence: "Moderat",
      timing: "Abends",
      reason: "Magnesium grenzwertig — fördert Muskelentspannung & Schlafqualität.",
      priority: 0.7,
    });
  }
  if (day.protein < day.proteinTarget - 20) {
    recs.push({
      name: "Whey / Pflanzenprotein",
      evidence: "Stark",
      timing: "Post-Workout oder als Snack",
      reason: `Noch ${Math.round(day.proteinTarget - day.protein)} g bis zum Protein-Ziel.`,
      priority: 0.8,
    });
  }
  if (day.fiber < 25) {
    recs.push({
      name: "Präbiotische Ballaststoffe",
      evidence: "Moderat",
      timing: "Zu einer Mahlzeit, mit viel Wasser",
      reason: `Ballaststoffe bei ${Math.round(day.fiber)} g (Ziel 30 g) — Darmgesundheit & Sättigung.`,
      priority: 0.6,
    });
  }
  if (low("Kreatin")) {
    recs.push({
      name: "Kreatin Monohydrat",
      evidence: "Stark",
      timing: "Täglich 3–5 g, Zeitpunkt egal",
      reason: "Breit belegt für Kraft, Leistung und kognitive Funktion.",
      priority: 0.55,
    });
  }
  return recs.sort((a, b) => b.priority - a.priority).slice(0, 5);
}

// ---------- Persönliches Supplement-Protokoll ------------------------------
//
// When the user has defined an own stack (CustomSupplement[]), the daily
// supplement adherence is computed EXCLUSIVELY from that stack:
//   adherence = (# stack items taken today) / (stack size)
// "Taken today" derives from FuelIntake entries with kind === "supplement"
// whose `label` equals the supplement's `name` AND whose `date` equals today.
// The date filter IS the daily reset: on a new calendar day no entry matches,
// so every checkbox starts unchecked — yesterday's intakes never carry over.
// Without an own stack the function returns null and the caller keeps the
// existing AI-recommendation / additive adherence path unchanged.

/**
 * Pure adherence from the user's own supplement stack, or null when no stack
 * is defined (fallback to the AI-recommended path).
 */
export function customSupplementAdherence(
  stack: CustomSupplement[],
  intakes: FuelIntake[],
  todayDate: string,
): number | null {
  if (!stack.length) return null;
  const takenLabels = new Set(
    intakes
      .filter((i) => i.date === todayDate && i.kind === "supplement")
      .map((i) => i.label),
  );
  const taken = stack.filter((s) => takenLabels.has(s.name)).length;
  return clamp(taken / stack.length, 0, 1);
}

/** Per-supplement intake ratio over a rolling window, sorted worst-first. */
export interface SupplementAdherenceRow {
  id: string;
  name: string;
  pct: number; // 0-100, rounded
  daysTracked: number;
}

/**
 * Breaks the stack-wide adherence corridor down per individual supplement:
 * how often each stack item was actually taken over the last `history` days.
 * A supplement is only judged over the days it existed in the stack
 * (`addedAt` onward) — days before it was added never count against it.
 * Renames are honored via `aliases` so a rename never resets the streak to 0.
 * Pure/derived from existing FuelIntake + CustomSupplement data — no new
 * metrics, score untouched. Sorted ascending by `pct` so the most-skipped
 * supplement surfaces first.
 */
export function perSupplementAdherence(
  stack: CustomSupplement[],
  intakes: FuelIntake[],
  history: DayMetrics[],
): SupplementAdherenceRow[] {
  if (!stack.length || !history.length) return [];
  const days = history.slice(-28).map((d) => d.date);
  const takenByDate = new Map<string, Set<string>>();
  for (const i of intakes) {
    if (i.kind !== "supplement") continue;
    if (!takenByDate.has(i.date)) takenByDate.set(i.date, new Set());
    takenByDate.get(i.date)!.add(i.label);
  }
  const rows = stack.map((s) => {
    const names = new Set([s.name, ...(s.aliases ?? [])]);
    const eligibleDays = s.addedAt
      ? days.filter((date) => new Date(`${date}T23:59:59Z`).getTime() >= s.addedAt!)
      : days;
    if (!eligibleDays.length) return { id: s.id, name: s.name, pct: 0, daysTracked: 0 };
    const takenCount = eligibleDays.filter((date) => {
      const taken = takenByDate.get(date);
      if (!taken) return false;
      for (const n of names) if (taken.has(n)) return true;
      return false;
    }).length;
    return {
      id: s.id,
      name: s.name,
      pct: Math.round((takenCount / eligibleDays.length) * 100),
      daysTracked: eligibleDays.length,
    };
  });
  return rows
    .filter((r) => r.daysTracked > 0)
    .sort((a, b) => a.pct - b.pct);
}

/**
 * Rename-safe intake carry-over: when a stack supplement is renamed, today's
 * matching FuelIntake entries (kind === "supplement", date === todayDate,
 * label === oldName) must be renamed too — otherwise the checkbox and the
 * adherence silently drop although the user did take it. Past days are left
 * untouched (history stays honest). Returns the SAME array reference when
 * nothing matched so callers can skip persisting.
 */
export function renameSupplementIntakes(
  intakes: FuelIntake[],
  oldName: string,
  newName: string,
  todayDate: string,
): FuelIntake[] {
  if (!oldName || !newName || oldName === newName) return intakes;
  let changed = false;
  const next = intakes.map((i) => {
    if (i.kind === "supplement" && i.date === todayDate && i.label === oldName) {
      changed = true;
      return { ...i, label: newName };
    }
    return i;
  });
  return changed ? next : intakes;
}

/**
 * Alias bookkeeping for a supplement rename: past FuelIntake entries keep the
 * old label on purpose (history stays honest), so the supplement must remember
 * its former names — every multi-day label matcher (loop streaks, history
 * grouping) treats aliases as equivalent to the current name. Rules:
 *   - the old name is appended (oldest first), deduped
 *   - the new name never appears in the alias list (rename back → alias drops)
 * Pure; returns undefined when the resulting list is empty.
 */
export function recordSupplementAlias(
  aliases: string[] | undefined,
  oldName: string,
  newName: string,
): string[] | undefined {
  if (!oldName || !newName || oldName === newName) {
    return aliases?.length ? aliases : undefined;
  }
  const next = [...(aliases ?? []), oldName].filter(
    (a, idx, arr) => a !== newName && arr.indexOf(a) === idx,
  );
  return next.length ? next : undefined;
}

/**
 * One-time hydration migration: legacy free-text supplement names (the old
 * `NutritionProfile.supplements: string[]`) become structured goals with a
 * neutral default dose of 1 Kapsel/Tag. Deterministic ids so repeated
 * migrations of the same list yield identical entries.
 */
export function migrateSupplementStrings(names: string[] | undefined): CustomSupplement[] {
  return (names ?? [])
    .map((n) => n.trim())
    .filter((n) => n.length > 0)
    .map((name, idx) => ({
      id: `migrated-supp-${idx}-${name.toLowerCase().replace(/[^a-z0-9äöüß]+/gi, "-")}`,
      name,
      targetAmount: 1,
      unit: "Kapsel" as const,
    }));
}

export interface MealSlot {
  label: string;
  time: string;
  optimalWindow: string;
  status: "optimal" | "spät" | "ok";
  note: string;
}
export interface ChronoNutrition {
  meals: MealSlot[];
  eatingWindowH: number;
  lastMealGapH: number;
  note: string;
}

/** Deterministic meal schedule with chrononutrition windows. */
export function chronoNutrition(day: DayMetrics): ChronoNutrition {
  // mealTimingScore (0-100): higher = earlier last meal vs bedtime.
  const bedtime = 22 * 60 + 45;
  const lastMealGapMin = Math.round(60 + (day.mealTimingScore / 100) * 180); // 1–4 h before bed
  const lastMealMin = bedtime - lastMealGapMin;
  const firstMealMin = 7 * 60 + 30;
  const eatingWindowMin = lastMealMin - firstMealMin;

  const meals: MealSlot[] = [
    {
      label: "Frühstück",
      time: minutesToTime(firstMealMin),
      optimalWindow: "07:00–09:00",
      status: "optimal",
      note: "Protein + Tageslicht stabilisieren den Rhythmus.",
    },
    {
      label: "Mittagessen",
      time: minutesToTime(12 * 60 + 30),
      optimalWindow: "12:00–14:00",
      status: "optimal",
      note: "Größte Mahlzeit, wenn die Insulinsensitivität hoch ist.",
    },
    {
      label: "Snack",
      time: minutesToTime(16 * 60),
      optimalWindow: "15:00–17:00",
      status: "ok",
      note: "Protein-Snack hält die Sättigung bis zum Abendessen.",
    },
    {
      label: "Abendessen",
      time: minutesToTime(lastMealMin),
      optimalWindow: "bis 19:30",
      status: lastMealGapMin < 150 ? "spät" : "optimal",
      note:
        lastMealGapMin < 150
          ? "Letzte Mahlzeit zu nah an der Schlafenszeit — Tiefschlaf leidet."
          : "Ausreichender Abstand zur Schlafenszeit für guten Tiefschlaf.",
    },
  ];

  return {
    meals,
    eatingWindowH: round(eatingWindowMin / 60, 1),
    lastMealGapH: round(lastMealGapMin / 60, 1),
    note: `Essfenster ~${round(eatingWindowMin / 60, 1)} h, letzte Mahlzeit ${round(lastMealGapMin / 60, 1)} h vor dem Schlafen.`,
  };
}

export interface PeriWorkout {
  phase: "Vor" | "Während" | "Nach";
  title: string;
  detail: string;
}
export interface PeriWorkoutPlan {
  intensityLabel: string;
  items: PeriWorkout[];
  note: string;
}

export function periWorkout(day: DayMetrics): PeriWorkoutPlan {
  const hard = day.trainingLoad >= 120;
  const moderate = day.trainingLoad >= 70;
  const intensityLabel = hard ? "Intensive Einheit" : moderate ? "Moderate Einheit" : "Leichte Einheit";
  const items: PeriWorkout[] = [
    {
      phase: "Vor",
      title: "Pre-Workout (60–90 Min vorher)",
      detail: hard
        ? "Komplexe Kohlenhydrate + 20–30 g Protein für volle Glykogenspeicher."
        : "Leichter Snack mit Kohlenhydraten reicht aus.",
    },
    {
      phase: "Während",
      title: "Intra-Workout",
      detail: hard
        ? "Bei >75 Min Elektrolyte + schnelle Kohlenhydrate (30–60 g/h)."
        : "Wasser bzw. Elektrolyte genügen.",
    },
    {
      phase: "Nach",
      title: "Post-Workout (0–60 Min nachher)",
      detail: "25–40 g Protein + Kohlenhydrate im Verhältnis ~3:1 für Reparatur & Glykogen.",
    },
  ];
  return {
    intensityLabel,
    items,
    note: `Empfehlung an die heutige Trainingslast (${Math.round(day.trainingLoad)}) angepasst.`,
  };
}

export interface DemoMeal {
  id: string;
  name: string;
  detail: string;
  protein: number;
  fiber: number;
  calories: number;
}

/** Library of recognizable meals for the Foto-Logging demo. */
export const MEAL_LIBRARY: DemoMeal[] = [
  { id: "m1", name: "Hähnchen-Bowl mit Quinoa", detail: "Hähnchen, Quinoa, Brokkoli, Avocado", protein: 42, fiber: 11, calories: 560 },
  { id: "m2", name: "Lachs mit Süßkartoffel", detail: "Wildlachs, Süßkartoffel, Spinat", protein: 38, fiber: 8, calories: 520 },
  { id: "m3", name: "Skyr mit Beeren & Nüssen", detail: "Skyr, Heidelbeeren, Walnüsse, Leinsamen", protein: 28, fiber: 9, calories: 340 },
  { id: "m4", name: "Linsen-Dal", detail: "Rote Linsen, Gemüse, Vollkornreis", protein: 24, fiber: 16, calories: 480 },
  { id: "m5", name: "Tofu-Stir-Fry", detail: "Tofu, Edamame, Gemüse, Buchweizen", protein: 30, fiber: 13, calories: 500 },
  { id: "m6", name: "Rührei mit Avocado-Toast", detail: "3 Eier, Vollkornbrot, Avocado", protein: 26, fiber: 10, calories: 450 },
  { id: "m7", name: "Protein-Porridge", detail: "Haferflocken, Proteinpulver, Banane", protein: 32, fiber: 8, calories: 420 },
];

// ============================================================
// MIND
// ============================================================

export interface CognitivePoint {
  hour: number;
  value: number; // 0-100 cognitive readiness
}
export interface CognitiveForecast {
  hours: CognitivePoint[];
  peakHour: number;
  peakWindow: string;
  dipHour: number;
  dipWindow: string;
  note: string;
}

/** Hourly cognitive-performance curve from sleep quality, HRV state and stress. */
export function cognitiveForecast(day: DayMetrics, hist: DayMetrics[]): CognitiveForecast {
  const priorHist = hist.length >= 2 ? hist.slice(0, -1) : hist;
  const hrvBase = mean(priorHist.slice(-30).map((d) => d.hrv));
  const recoveryFactor = clamp(day.hrv / (hrvBase || day.hrv), 0.7, 1.2);
  const sleepFactor = clamp(day.sleepDuration / 480, 0.6, 1.1);
  const stressPenalty = (day.stress - 2.5) * 6;
  const base = 50 * recoveryFactor * sleepFactor + day.focus * 6 - stressPenalty;

  const hours: CognitivePoint[] = [];
  for (let h = 6; h <= 22; h++) {
    // Circadian shape: morning rise, post-lunch dip ~14h, evening decline.
    const circadian =
      18 * Math.sin(((h - 6) / 16) * Math.PI) - 10 * Math.exp(-((h - 14) ** 2) / 2);
    const eveningTaper = h >= 19 ? -(h - 19) * 5 : 0;
    hours.push({ hour: h, value: clamp(round(base + circadian + eveningTaper)) });
  }
  let peak = hours[0];
  let dip = hours[0];
  for (const p of hours) {
    if (p.value > peak.value) peak = p;
    if (p.hour >= 12 && p.hour <= 16 && p.value < dip.value) dip = p;
  }
  return {
    hours,
    peakHour: peak.hour,
    peakWindow: `${peak.hour}:00–${peak.hour + 1}:00`,
    dipHour: dip.hour,
    dipWindow: `${dip.hour}:00–${dip.hour + 1}:00`,
    note: `Deep-Work-Fenster gegen ${peak.hour}:00 Uhr, Nachmittagstief um ${dip.hour}:00 Uhr — Routineaufgaben in das Tief legen.`,
  };
}

export interface BurnoutRisk {
  pct: number;
  level: "niedrig" | "erhöht" | "hoch";
  drivers: string[];
  note: string;
}

/** Longitudinal burnout risk from HRV trend, sleep debt and sustained stress. */
export function burnoutRisk(day: DayMetrics, hist: DayMetrics[]): BurnoutRisk {
  const recent = hist.slice(-14);
  const hrvTrend = mean(recent.slice(-4).map((d) => d.hrv)) - mean(recent.slice(0, 4).map((d) => d.hrv));
  const avgStress = mean(recent.slice(-7).map((d) => d.stress));
  const sleepDebt = mean(recent.slice(-7).map((d) => Math.max(0, 460 - d.sleepDuration)));
  const drivers: string[] = [];
  let risk = 10;
  if (hrvTrend < -2) {
    risk += Math.min(28, -hrvTrend * 3);
    drivers.push("Sinkender HRV-Trend über 2 Wochen");
  }
  if (avgStress > 3) {
    risk += (avgStress - 3) * 22;
    drivers.push(`Anhaltender Stress (Ø ${avgStress.toFixed(1)}/5 über 7 Tage)`);
  }
  if (sleepDebt > 25) {
    risk += Math.min(20, sleepDebt / 3);
    drivers.push(`Schlafdefizit Ø ${Math.round(sleepDebt)} Min/Nacht`);
  }
  const pctRisk = clamp(round(risk), 0, 95);
  const level: BurnoutRisk["level"] = pctRisk >= 55 ? "hoch" : pctRisk >= 30 ? "erhöht" : "niedrig";
  const note =
    drivers.length === 0
      ? "Belastungsmarker stabil — kein erhöhtes Burnout-Risiko erkennbar."
      : "Längsschnitt-Marker deuten auf steigende chronische Belastung — frühzeitig gegensteuern.";
  return { pct: pctRisk, level, drivers, note };
}

export interface MeditationRec {
  type: string;
  durationMin: number;
  reason: string;
  expectedHrvDelta: number;
  expectedStressDrop: number; // points on 1-5
}

export function meditationRec(day: DayMetrics, recoverScore: number): MeditationRec {
  const need = clamp((day.stress - 2) / 3 + (60 - recoverScore) / 80, 0, 1.5);
  if (day.stress >= 3.5) {
    return {
      type: "Box-Breathing (4-4-4-4)",
      durationMin: 10,
      reason: "Hoher Stress — strukturierte Atmung aktiviert schnell den Parasympathikus.",
      expectedHrvDelta: round(4 + need * 4, 1),
      expectedStressDrop: round(0.8 + need * 0.4, 1),
    };
  }
  if (recoverScore < 60) {
    return {
      type: "NSDR / Yoga Nidra",
      durationMin: 20,
      reason: "Niedrige Recovery — tiefe Entspannung unterstützt die Regeneration.",
      expectedHrvDelta: round(3 + need * 3, 1),
      expectedStressDrop: round(0.6 + need * 0.4, 1),
    };
  }
  return {
    type: "Achtsamkeitsmeditation",
    durationMin: 12,
    reason: "Stabiler Zustand — Fokus-Training erhält deine mentale Klarheit.",
    expectedHrvDelta: round(2 + need * 2, 1),
    expectedStressDrop: round(0.4 + need * 0.3, 1),
  };
}

export interface DopamineState {
  level: "ausgeglichen" | "leicht erschöpft" | "erschöpft";
  pct: number; // 0-100 balance score (higher = better)
  signals: string[];
  protocol: string[];
}

/** Detect a dopamine-balance pattern from focus/mood/stress and a seeded screen proxy. */
export function dopamineState(day: DayMetrics): DopamineState {
  const rng = rngFrom(hashStr(day.date + "dopamine"));
  // Deterministic "screen-time" proxy in hours, nudged up by stress.
  const screenH = round(clamp(3.5 + (day.stress - 2.5) * 1.1 + rng() * 1.5, 1.5, 9), 1);
  const balance = clamp(
    round(60 + (day.focus - 3) * 12 + (day.mood - 3) * 8 - (screenH - 4) * 6 - (day.stress - 2.5) * 6),
    0,
    100,
  );
  const level: DopamineState["level"] =
    balance >= 65 ? "ausgeglichen" : balance >= 45 ? "leicht erschöpft" : "erschöpft";
  const signals = [
    `Geschätzte Bildschirmzeit ~${screenH} h`,
    `Fokus ${day.focus.toFixed(1)}/5 · Stimmung ${day.mood.toFixed(1)}/5`,
  ];
  if (day.stress >= 3.2) signals.push("Erhöhte Anspannung");
  const protocol =
    level === "ausgeglichen"
      ? [
          "Morgens 30 Min ohne Bildschirm starten.",
          "Tageslicht statt Scrollen in der ersten Stunde.",
        ]
      : [
          "Dopamin-Fasten: 60–90 Min am Vormittag ohne Reize.",
          "Bildschirmfreie Mahlzeiten als feste Anker.",
          "Belohnungen an echte Aktivität koppeln (Bewegung, Natur).",
          "Kurze Bewegungspausen statt Social-Media-Pausen.",
        ];
  return { level, pct: balance, signals, protocol };
}

// ============================================================
// MIND — Mental-Performance-System (Breathwork + Focus)
// ============================================================

export interface BreathPhase {
  key: "in" | "hold" | "out" | "hold2";
  label: string;
  seconds: number;
  scaleTo: number; // animated circle scale target (0.5–1)
}
export interface BreathPattern {
  id: "box" | "478";
  name: string;
  subtitle: string;
  description: string;
  phases: BreathPhase[];
  cycleSeconds: number;
}

/** Deterministic breathwork patterns for the player (no integrations). */
export const BREATHWORK_PATTERNS: Record<"box" | "478", BreathPattern> = {
  box: {
    id: "box",
    name: "Box Breathing",
    subtitle: "4 · 4 · 4 · 4",
    description:
      "Gleichmäßige Vier-Phasen-Atmung beruhigt das Nervensystem und schärft den Fokus.",
    phases: [
      { key: "in", label: "Einatmen", seconds: 4, scaleTo: 1 },
      { key: "hold", label: "Halten", seconds: 4, scaleTo: 1 },
      { key: "out", label: "Ausatmen", seconds: 4, scaleTo: 0.55 },
      { key: "hold2", label: "Halten", seconds: 4, scaleTo: 0.55 },
    ],
    cycleSeconds: 16,
  },
  "478": {
    id: "478",
    name: "4-7-8 Atmung",
    subtitle: "4 · 7 · 8",
    description:
      "Die verlängerte Ausatmung aktiviert den Parasympathikus — ideal zum Herunterfahren.",
    phases: [
      { key: "in", label: "Einatmen", seconds: 4, scaleTo: 1 },
      { key: "hold", label: "Halten", seconds: 7, scaleTo: 1 },
      { key: "out", label: "Ausatmen", seconds: 8, scaleTo: 0.5 },
    ],
    cycleSeconds: 19,
  },
};

export interface BreathDurationPreset {
  label: string;
  minutes: number;
  cycles: number;
}

/** Map nominal minute presets to whole breathing cycles for a pattern. */
export function breathDurationPresets(pattern: BreathPattern): BreathDurationPreset[] {
  return [2, 5, 8].map((m) => ({
    label: `${m} Min`,
    minutes: m,
    cycles: Math.max(1, Math.round((m * 60) / pattern.cycleSeconds)),
  }));
}

export interface EnergyEstimate {
  value: number; // 0-100
  label: "niedrig" | "moderat" | "hoch";
}

/** Derived mental energy from sleep, HRV vs. baseline, stress and recovery. */
export function energyLevel(day: DayMetrics, hist: DayMetrics[]): EnergyEstimate {
  const priorHist = hist.length >= 2 ? hist.slice(0, -1) : hist;
  const hrvBase = mean(priorHist.slice(-28).map((d) => d.hrv)) || day.hrv;
  const sleepScore = clamp((day.sleepDuration / 480) * 100);
  const hrvScore = clamp((day.hrv / (hrvBase || day.hrv)) * 60 + 20);
  const stressScore = clamp(((5 - day.stress) / 4) * 100);
  const recoveryScore = clamp((day.subjectiveRecovery / 5) * 100);
  const value = clamp(
    round(0.35 * sleepScore + 0.25 * hrvScore + 0.2 * stressScore + 0.2 * recoveryScore),
  );
  const label: EnergyEstimate["label"] =
    value >= 70 ? "hoch" : value >= 45 ? "moderat" : "niedrig";
  return { value, label };
}

/** Per-day mental overload index (0-100, higher = more loaded). */
function overloadIndex(d: DayMetrics, hrvBase: number): number {
  const stressLoad = ((d.stress - 1) / 4) * 45; // 0–45
  const sleepDebt = Math.max(0, 460 - d.sleepDuration);
  const sleepLoad = clamp((sleepDebt / 120) * 30, 0, 30); // 0–30
  const hrvDeficit =
    hrvBase > 0 ? clamp(((hrvBase - d.hrv) / hrvBase) * 100 * 0.25, 0, 25) : 0;
  return clamp(round(stressLoad + sleepLoad + hrvDeficit));
}

export interface MentalTracking {
  stress: number; // 1-5 (higher = worse)
  mood: number; // 1-5
  focus: number; // 1-5
  energy: number; // 0-100 derived
  energyLabel: EnergyEstimate["label"];
  overloadToday: number; // 0-100
  overloadSeries: number[]; // last 14 days
  trend: "steigend" | "stabil" | "sinkend";
  note: string;
}

/** Subjective Mind metrics plus a 14-day overload/burnout trend. */
export function mentalTracking(day: DayMetrics, hist: DayMetrics[]): MentalTracking {
  const priorHist = hist.length >= 2 ? hist.slice(0, -1) : hist;
  const hrvBase = mean(priorHist.slice(-28).map((d) => d.hrv)) || day.hrv;
  const en = energyLevel(day, hist);
  const series = hist.slice(-14).map((d) => overloadIndex(d, hrvBase));
  const overloadToday =
    series.length > 0 ? series[series.length - 1] : overloadIndex(day, hrvBase);
  const recentAvg = mean(series.slice(-3));
  const priorAvg = mean(series.slice(0, Math.max(1, series.length - 3)));
  const diff = recentAvg - priorAvg;
  const trend: MentalTracking["trend"] =
    diff > 6 ? "steigend" : diff < -6 ? "sinkend" : "stabil";
  const note =
    overloadToday >= 55
      ? "Deine mentale Last ist heute hoch — plane bewusst Entlastung ein."
      : trend === "steigend"
        ? "Die Belastung zieht über die letzten Tage an — frühzeitig gegensteuern."
        : "Deine mentale Last liegt im handhabbaren Bereich.";
  return {
    stress: day.stress,
    mood: day.mood,
    focus: day.focus,
    energy: en.value,
    energyLabel: en.label,
    overloadToday,
    overloadSeries: series,
    trend,
    note,
  };
}

export interface MentalAction {
  key: "breath" | "nsdr" | "calm" | "focus" | "walk";
  title: string;
  reason: string;
  durationMin: number;
  ctaLabel: string;
  href: string;
}

/** The single most sensible mental-performance action for today. */
export function mentalNextAction(
  day: DayMetrics,
  hist: DayMetrics[],
  recoverScore: number,
): MentalAction {
  const fc = cognitiveForecast(day, hist);
  if (day.stress >= 3.5) {
    return {
      key: "breath",
      title: "Box-Breathing jetzt",
      reason: `Stress liegt bei ${day.stress.toFixed(1)}/5 — strukturierte Atmung senkt die akute Anspannung in wenigen Minuten.`,
      durationMin: 5,
      ctaLabel: "Atem-Player öffnen",
      href: "/breathwork?pattern=box",
    };
  }
  if (recoverScore < 58) {
    return {
      key: "nsdr",
      title: "NSDR-Reset einlegen",
      reason:
        "Niedrige Recovery — eine kurze Nicht-Schlaf-Tiefenruhe stützt Regeneration und HRV.",
      durationMin: 15,
      ctaLabel: "4-7-8 Atmung starten",
      href: "/breathwork?pattern=478",
    };
  }
  if (day.mood <= 2.5) {
    return {
      key: "calm",
      title: "Stimmung stabilisieren",
      reason: `Stimmung bei ${day.mood.toFixed(1)}/5 — ruhige Atmung plus eine kurze Reflexion heben den emotionalen Zustand.`,
      durationMin: 8,
      ctaLabel: "4-7-8 Atmung starten",
      href: "/breathwork?pattern=478",
    };
  }
  if (day.focus <= 3) {
    return {
      key: "focus",
      title: "Deep-Work-Block",
      reason: `Fokus bei ${day.focus.toFixed(1)}/5 — nutze dein Leistungsfenster gegen ${fc.peakHour}:00 Uhr für einen ablenkungsfreien Block.`,
      durationMin: 50,
      ctaLabel: "Fokus-Timer starten",
      href: "/focus",
    };
  }
  return {
    key: "walk",
    title: "Walk & Talk",
    reason:
      "Stabiler mentaler Zustand — ein Bewegungs-Block hält Klarheit und Stimmung oben.",
    durationMin: 20,
    ctaLabel: "Walk-Timer starten",
    href: "/focus?mode=walk",
  };
}

// ============================================================
// MIND — Interventions-Matcher
// ------------------------------------------------------------
// Scores every Protocol in the library against the current physiological state
// and returns a weighted, deterministic ranking with a human-readable reason.
// Replaces the single-shot mentalNextAction heuristic without removing it
// (mentalNextAction still backs the Coach chip / quick-action card).
// ============================================================

export interface InterventionMatch {
  protocol: Protocol;
  matchScore: number; // 0-100
  rank: number; // 1-based
  reason: string;
  isTopMatch: boolean;
}

/**
 * Deterministic state-based matcher over the full protocol library.
 * Returns the top N matches (default 5), sorted by matchScore desc.
 *
 * Scoring rules:
 *  - Each protocol carries `triggerTags` that encode when it applies.
 *  - We derive "active tags" from today's physiological state.
 *  - Score = weighted overlap of active tags × per-tag severity.
 *  - Tie-break via a date-seeded shuffle so the list rotates slightly each day.
 */
export function interventionsMatcher(
  day: DayMetrics,
  hist: DayMetrics[],
  recoverScore: number,
  allProtocols: Protocol[],
  topN = 5,
): InterventionMatch[] {
  const priorHist = hist.length >= 2 ? hist.slice(0, -1) : hist;
  const hrvBase = mean(priorHist.slice(-28).map((d) => d.hrv)) || day.hrv;
  const burn = burnoutRisk(day, hist);
  const dop = dopamineState(day);
  const en = energyLevel(day, hist);
  const mt = mentalTracking(day, hist);

  // --- derive active trigger tags + weights ---
  const tagWeights: Record<string, number> = {};

  const addTag = (tag: string, weight: number) => {
    tagWeights[tag] = Math.max(tagWeights[tag] ?? 0, weight);
  };

  // Stress
  if (day.stress >= 4.0) addTag("stress-hoch", 1.0);
  else if (day.stress >= 3.2) addTag("stress-hoch", 0.7);
  else if (day.stress >= 2.5) addTag("stress-mittel", 0.4);

  // Mood
  if (day.mood <= 2.0) addTag("stimmung-niedrig", 1.0);
  else if (day.mood <= 2.8) addTag("stimmung-niedrig", 0.65);

  // Focus
  if (day.focus <= 2.0) addTag("fokus-niedrig", 1.0);
  else if (day.focus <= 3.0) addTag("fokus-niedrig", 0.55);

  // Recovery & fatigue
  if (recoverScore < 50) { addTag("recover-low", 1.0); addTag("müdigkeit", 0.8); }
  else if (recoverScore < 60) { addTag("recover-low", 0.6); addTag("müdigkeit", 0.4); }
  else if (recoverScore < 70) addTag("recover-mittel", 0.5);

  // HRV below baseline
  if (day.hrv < hrvBase * 0.9) addTag("hrv-niedrig", clamp((1 - day.hrv / hrvBase) * 2, 0, 1));

  // Burnout risk
  if (burn.pct >= 55) addTag("burnout-risiko", 1.0);
  else if (burn.pct >= 35) addTag("burnout-risiko", 0.55);

  // Dopamine depletion
  if (dop.level === "erschöpft") addTag("dopamin-erschoepft", 1.0);
  else if (dop.level === "leicht erschöpft") addTag("dopamin-erschoepft", 0.5);

  // Energy level
  if (en.value < 35) addTag("niedrig-energie", 1.0);
  else if (en.value < 50) addTag("niedrig-energie", 0.5);

  // Sleep deficit
  if (day.sleepDuration < 360) addTag("schlaf-defizit", 1.0);
  else if (day.sleepDuration < 420) addTag("schlaf-defizit", 0.6);

  // Resilience building (always mildly active for Mind protocols)
  addTag("resilienz-aufbau", 0.25);

  // Overload → structural focus
  if (mt.overloadToday > 60) addTag("fokus-niedrig", Math.max(tagWeights["fokus-niedrig"] ?? 0, 0.4));

  // --- score each protocol ---
  const rng = rngFrom(hashStr(day.date + "matcher"));

  // Filter to Mind + relevant cross-pillar protocols
  const candidates = allProtocols.filter(
    (p) => p.pillar === "mind" || p.triggerTags.some((t) => tagWeights[t] !== undefined),
  );

  const scored = candidates.map((proto) => {
    let score = 0;
    for (const tag of proto.triggerTags) {
      const w = tagWeights[tag];
      if (w !== undefined) score += w * 30;
    }
    // Tiny deterministic noise for stable tie-breaking (rotates daily)
    score += rng() * 3;
    score = clamp(round(score), 0, 100);

    // Build reason string from the most-weighted matched tag
    const matchedTags = proto.triggerTags.filter((t) => tagWeights[t] !== undefined);
    const topTag = matchedTags.sort((a, b) => (tagWeights[b] ?? 0) - (tagWeights[a] ?? 0))[0];
    const reason = buildInterventionReason(topTag, day, recoverScore, burn.pct, dop.level, en.value);

    return { proto, score, reason };
  });

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, topN).map((s, i) => ({
    protocol: s.proto,
    matchScore: s.score,
    rank: i + 1,
    reason: s.reason,
    isTopMatch: i === 0,
  }));
}

function buildInterventionReason(
  tag: string | undefined,
  day: DayMetrics,
  recoverScore: number,
  burnoutPct: number,
  dopLevel: DopamineState["level"],
  energyVal: number,
): string {
  switch (tag) {
    case "stress-hoch":
      return `Stress bei ${day.stress.toFixed(1)}/5 — schnelle parasympathische Aktivierung nötig.`;
    case "stimmung-niedrig":
      return `Stimmung bei ${day.mood.toFixed(1)}/5 — aktive Stimmungsregulation wirkt messbar.`;
    case "fokus-niedrig":
      return `Fokus bei ${day.focus.toFixed(1)}/5 — strukturierter Block nutzt dein Leistungsfenster.`;
    case "recover-low":
      return `Recovery bei ${Math.round(recoverScore)}/100 — Erholung vor Leistung.`;
    case "burnout-risiko":
      return `Burnout-Risiko bei ${burnoutPct}% — Entlastung und Sinn-Verankerung sind jetzt wirksam.`;
    case "dopamin-erschoepft":
      return `Dopamin-Balance: ${dopLevel} — Reizreduzierung und Bewegung helfen nachweislich.`;
    case "niedrig-energie":
      return `Energie bei ${energyVal}/100 — sanfte Aktivierung ohne Erschöpfung.`;
    case "schlaf-defizit":
      return `Schlafdefizit erkannt — Nervensystem-Beruhigung schützt die Erholung.`;
    case "hrv-niedrig":
      return `HRV unter Baseline — parasympathische Förderung über Atemarbeit.`;
    case "resilienz-aufbau":
      return `Systemische Stresstoleranz: dosierter Stressor für langfristige Adaptation.`;
    case "müdigkeit":
      return `Mentale Last hoch — tiefer Erholungsimpuls vor weiterer Belastung.`;
    default:
      return "Passend zu deinem heutigen Gesamtzustand.";
  }
}

// ============================================================
// SMART PROTOCOL SUGGESTION
// ------------------------------------------------------------
// Deterministic per-pillar protocol ranking based on today's weakest driver.
// Returns the single best-matching protocol from the given library for the
// specified pillar. Called by GuidedProtocols to pin the top suggestion.
// Never involves an LLM; rank is stable for the same day inputs.
// ============================================================

export interface ProtocolSuggestion {
  protocol: Protocol;
  reason: string;
  matchScore: number;
}

/** Score every protocol for a given pillar using today's state signals. */
export function suggestTodayProtocol(
  day: DayMetrics,
  hist: DayMetrics[],
  recoverScore: number,
  pillar: "recover" | "move" | "fuel" | "mind",
  library: Protocol[],
): ProtocolSuggestion | null {
  const candidates = library.filter((p) => p.pillar === pillar);
  if (!candidates.length) return null;

  const priorHist = hist.length >= 2 ? hist.slice(0, -1) : hist;

  // Build tag → weight map for the given pillar.
  const tagWeights: Record<string, number> = {};
  const addTag = (tag: string, weight: number) => {
    tagWeights[tag] = Math.max(tagWeights[tag] ?? 0, weight);
  };

  if (pillar === "recover") {
    const hrvBase = mean(priorHist.slice(-28).map((d) => d.hrv)) || day.hrv;
    if (recoverScore < 50) { addTag("recover-low", 1.0); addTag("schlaf-defizit", 0.8); }
    else if (recoverScore < 65) { addTag("recover-low", 0.6); addTag("recover-mittel", 0.4); }
    else addTag("recover-mittel", 0.3);
    if (day.sleepDuration < 360) addTag("schlaf-defizit", 1.0);
    else if (day.sleepDuration < 420) addTag("schlaf-defizit", 0.6);
    if (day.hrv < hrvBase * 0.9) addTag("hrv-niedrig", clamp((1 - day.hrv / hrvBase) * 2, 0, 1));
    if (day.sleepConsistency < 70) addTag("rhythmus", 0.6);
    if (recoverScore < 65) addTag("müdigkeit", 0.5);
    addTag("schlaf", 0.25);
    addTag("entspannung", 0.2);
  } else if (pillar === "move") {
    const loadWindow = priorHist.slice(-7).map((d) => d.trainingLoad);
    const acl = mean(loadWindow.slice(-1));
    const ctl = mean(loadWindow);
    const acwr = ctl > 0 ? acl / ctl : 1;
    if (acwr > 1.35) { addTag("acwr-hoch", 1.0); addTag("verletzungsrisiko", 0.7); }
    else if (acwr > 1.2) addTag("acwr-hoch", 0.5);
    if (day.soreness >= 4) addTag("verletzungsrisiko", 0.8);
    if (day.steps < 5000) addTag("wenig-bewegung", 1.0);
    else if (day.steps < 8000) addTag("wenig-bewegung", 0.5);
    if (day.mobilityMinutes < 5) addTag("steifheit", 0.6);
    if (day.activeMinutes < 20) addTag("wenig-bewegung", 0.5);
    addTag("aufbau", 0.2);
    addTag("prävention", 0.2);
  } else if (pillar === "fuel") {
    const pRatio = day.proteinTarget > 0 ? day.protein / day.proteinTarget : 1;
    if (pRatio < 0.6) addTag("protein-niedrig", 1.0);
    else if (pRatio < 0.8) addTag("protein-niedrig", 0.5);
    if (day.fiber < 20) addTag("ballaststoffe-niedrig", 0.8);
    else if (day.fiber < 28) addTag("ballaststoffe-niedrig", 0.4);
    if (day.hydration < 1.5) addTag("hydration-niedrig", 1.0);
    else if (day.hydration < 2.0) addTag("hydration-niedrig", 0.5);
    if (day.supplementAdherence < 0.5) addTag("mikro-lücke", 0.7);
    if (day.trainingLoad > 50) addTag("training-tag", 0.8);
    addTag("protein", 0.2);
    addTag("energie", 0.2);
  } else {
    // mind — reuse tag logic from interventionsMatcher
    const hrvBase = mean(priorHist.slice(-28).map((d) => d.hrv)) || day.hrv;
    const burn = burnoutRisk(day, hist);
    const dop = dopamineState(day);
    const en = energyLevel(day, hist);
    const mt = mentalTracking(day, hist);
    if (day.stress >= 4.0) addTag("stress-hoch", 1.0);
    else if (day.stress >= 3.2) addTag("stress-hoch", 0.7);
    else if (day.stress >= 2.5) addTag("stress-mittel", 0.4);
    if (day.mood <= 2.0) addTag("stimmung-niedrig", 1.0);
    else if (day.mood <= 2.8) addTag("stimmung-niedrig", 0.65);
    if (day.focus <= 2.0) addTag("fokus-niedrig", 1.0);
    else if (day.focus <= 3.0) addTag("fokus-niedrig", 0.55);
    if (recoverScore < 50) { addTag("recover-low", 1.0); addTag("müdigkeit", 0.8); }
    else if (recoverScore < 60) addTag("recover-low", 0.5);
    if (day.hrv < hrvBase * 0.9) addTag("hrv-niedrig", clamp((1 - day.hrv / hrvBase) * 2, 0, 1));
    if (burn.pct >= 55) addTag("burnout-risiko", 1.0);
    else if (burn.pct >= 35) addTag("burnout-risiko", 0.55);
    if (dop.level === "erschöpft") addTag("dopamin-erschoepft", 1.0);
    else if (dop.level === "leicht erschöpft") addTag("dopamin-erschoepft", 0.5);
    if (en.value < 35) addTag("niedrig-energie", 1.0);
    else if (en.value < 50) addTag("niedrig-energie", 0.5);
    if (day.sleepDuration < 360) addTag("schlaf-defizit", 1.0);
    else if (day.sleepDuration < 420) addTag("schlaf-defizit", 0.6);
    if (mt.overloadToday > 60) addTag("fokus-niedrig", Math.max(tagWeights["fokus-niedrig"] ?? 0, 0.4));
    addTag("resilienz-aufbau", 0.25);
  }

  // Score each candidate by trigger-tag overlap + tiny deterministic tiebreaker.
  const rng = rngFrom(hashStr(day.date + pillar + "suggest"));
  const scored = candidates.map((proto) => {
    let s = 0;
    for (const tag of proto.triggerTags) {
      const w = tagWeights[tag];
      if (w !== undefined) s += w * 30;
    }
    s += rng() * 2;
    s = clamp(round(s), 0, 100);

    const matchedTags = proto.triggerTags.filter((t) => tagWeights[t] !== undefined);
    const topTag = matchedTags.sort((a, b) => (tagWeights[b] ?? 0) - (tagWeights[a] ?? 0))[0];
    const reason = buildSuggestionReason(topTag, pillar, day, recoverScore);

    return { proto, score: s, reason };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best || best.score === 0) return null;

  return { protocol: best.proto, reason: best.reason, matchScore: best.score };
}

function buildSuggestionReason(
  tag: string | undefined,
  pillar: string,
  day: DayMetrics,
  recoverScore: number,
): string {
  switch (tag) {
    case "stress-hoch":
      return `Stress bei ${day.stress.toFixed(1)}/5 — Atemarbeit beruhigt das Nervensystem sofort.`;
    case "stimmung-niedrig":
      return `Stimmung bei ${day.mood.toFixed(1)}/5 — Reflexion und Bewegung wirken messbar.`;
    case "fokus-niedrig":
      return `Fokus bei ${day.focus.toFixed(1)}/5 — strukturierter Block hebt die kognitive Leistung.`;
    case "recover-low":
      return `Recovery bei ${Math.round(recoverScore)}/100 — Erholung hat jetzt Priorität.`;
    case "schlaf-defizit":
      return `Schlafdefizit erkannt — Wind-Down schützt die nächste Nacht.`;
    case "hrv-niedrig":
      return `HRV unter Baseline — langsame Atmung hebt die Herzratenvariabilität.`;
    case "protein-niedrig":
      return `Protein noch unter Ziel — jetzt ist der beste Zeitpunkt nachzuliefern.`;
    case "ballaststoffe-niedrig":
      return `Ballaststoffe unter Ziel — Darm und Stimmung profitieren sofort.`;
    case "hydration-niedrig":
      return `Noch unter Wasseraufnahme-Ziel — Hydration verbessert Fokus und Energie.`;
    case "acwr-hoch":
      return `Akute Belastung hoch — Entlastung schützt vor Übertraining.`;
    case "verletzungsrisiko":
      return `Erhöhtes Verletzungsrisiko — Prehab und Mobilität jetzt priorisieren.`;
    case "wenig-bewegung":
      return `Noch wenig Bewegung heute — leichte Aktivierung steigert die Energie.`;
    case "burnout-risiko":
      return `Burnout-Risiko erhöht — Entlastung und Sinn-Reflexion helfen jetzt.`;
    case "dopamin-erschoepft":
      return `Dopamin-Balance erschöpft — Reizpause und Bewegung im Freien wirken nachweislich.`;
    case "niedrig-energie":
      return `Energie niedrig — sanfte Aktivierung ohne weitere Erschöpfung.`;
    default:
      if (pillar === "recover") return `Optimales Protokoll für deine heutige Erholungsphase.`;
      if (pillar === "move") return `Passend zu deiner heutigen Trainingssituation.`;
      if (pillar === "fuel") return `Ergänzung, die deinen heutigen Ernährungsstand verbessert.`;
      return `Passend zu deinem heutigen Zustand.`;
  }
}

// ============================================================
// MIND — Mood-Korrelations-Engine
// ------------------------------------------------------------
// Computes Pearson correlations between the user's self-reported mood
// and key biomarkers / behaviour metrics derived from the demo history.
// Requires ≥14 days of data; degrades gracefully to "insufficient" otherwise.
// All correlations are directional observations, never causal claims.
// ============================================================

export interface MoodCorrelationFactor {
  key: string;
  label: string;
  direction: "positive" | "negative";
  strength: number; // normalised |r| 0-1
  confidence: "niedrig" | "mittel" | "hoch";
  insight: string; // human-readable correlation sentence
}

export interface MoodCorrelation {
  status: "ok" | "insufficient";
  daysAnalyzed: number;
  minDaysRequired: number;
  factors: MoodCorrelationFactor[]; // sorted by |r| desc, only |r|>=0.15
  topFactor: MoodCorrelationFactor | null;
  summary: string;
}

/** Pearson correlation coefficient — returns 0 when variance is zero. */
function pearsonR(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 4) return 0;
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0, dx2 = 0, dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  return denom === 0 ? 0 : clamp(num / denom, -1, 1);
}

/**
 * Deterministic mood-biomarker correlation over the demo history.
 *
 * Biomarkers tested (all available from DayMetrics, no integrations):
 *   • sleepEfficiency (same night) — prev-day metric
 *   • sleepDuration (same night) — prev-day metric
 *   • HRV (same day)
 *   • stress (same day, expected negative)
 *   • trainingLoad (same day, non-linear — uses lagged load)
 *
 * "history" must INCLUDE today as last element (FoodLoop contract).
 */
export function moodCorrelation(hist: DayMetrics[]): MoodCorrelation {
  const MIN_DAYS = 14;

  if (hist.length < MIN_DAYS) {
    return {
      status: "insufficient",
      daysAnalyzed: hist.length,
      minDaysRequired: MIN_DAYS,
      factors: [],
      topFactor: null,
      summary: `Noch ${MIN_DAYS - hist.length} weitere Tage Check-in-Daten nötig, um Zusammenhänge sicher zu erkennen.`,
    };
  }

  // Use up to 56 days for a stable window
  const window = hist.slice(-56);
  const n = window.length;

  // Mood series
  const mood = window.map((d) => d.mood);

  // Biomarker series (for lagged metrics, use index 0 = no prior → skip first)
  const hrv = window.map((d) => d.hrv);
  const stress = window.map((d) => d.stress);

  // Lagged: prior-night sleep (index i → hist[i-1], skip i=0)
  const laggedSleepEff = window.slice(1).map((d) => d.sleepEfficiency);
  const laggedSleepDur = window.slice(1).map((d) => d.sleepDuration);
  const laggedMood = mood.slice(1); // align with lagged biomarkers

  // Lagged training load (load yesterday → mood today)
  const laggedLoad = window.slice(0, -1).map((d) => d.trainingLoad);

  // Compute correlations
  const rHrv = pearsonR(hrv, mood);
  const rStress = pearsonR(stress, mood);
  const rSleepEff = laggedMood.length >= 10 ? pearsonR(laggedSleepEff, laggedMood) : 0;
  const rSleepDur = laggedMood.length >= 10 ? pearsonR(laggedSleepDur, laggedMood) : 0;
  const rLoad = laggedLoad.length >= 10 ? pearsonR(laggedLoad, laggedMood) : 0;

  const THRESHOLD = 0.15;

  const candidates: { key: string; r: number; label: string; insightPos: string; insightNeg: string }[] = [
    {
      key: "hrv",
      r: rHrv,
      label: "HRV",
      insightPos: `Höhere HRV-Werte gehen in deiner Historie mit besserer Stimmung einher (r = ${rHrv.toFixed(2)}).`,
      insightNeg: `Niedrigere HRV ist mit gedrückter Stimmung assoziiert (r = ${rHrv.toFixed(2)}).`,
    },
    {
      key: "stress",
      r: rStress,
      label: "Stress",
      insightPos: `Stressreduktion ist in deinen Daten mit deutlich besserer Stimmung verknüpft (r = ${rStress.toFixed(2)}).`,
      insightNeg: `Erhöhter Stress geht in deiner Historie mit sinkender Stimmung einher (r = ${Math.abs(rStress).toFixed(2)}).`,
    },
    {
      key: "sleep_efficiency",
      r: rSleepEff,
      label: "Schlafqualität (Vorabend)",
      insightPos: `Bessere Schlafeffizienz am Vorabend verbessert deine Stimmung am nächsten Tag messbar (r = ${rSleepEff.toFixed(2)}).`,
      insightNeg: `Schlechte Schlafeffizienz ist mit geringerer Stimmung am Folgetag assoziiert (r = ${rSleepEff.toFixed(2)}).`,
    },
    {
      key: "sleep_duration",
      r: rSleepDur,
      label: "Schlafdauer (Vorabend)",
      insightPos: `Längerer Schlaf geht in deinen Daten mit besserer Stimmung am Folgetag einher (r = ${rSleepDur.toFixed(2)}).`,
      insightNeg: `Verkürzte Schlafdauer ist mit Stimmungsdips am Folgetag assoziiert (r = ${rSleepDur.toFixed(2)}).`,
    },
    {
      key: "training_load",
      r: rLoad,
      label: "Trainingsbelastung (Vortag)",
      insightPos: `Moderate Trainingsbelastung geht in deiner Historie mit besserer Stimmung einher (r = ${rLoad.toFixed(2)}).`,
      insightNeg: `Hohe Trainingsbelastung ist mit niedrigerer Stimmung am Folgetag assoziiert (r = ${Math.abs(rLoad).toFixed(2)}).`,
    },
  ];

  const factors: MoodCorrelationFactor[] = candidates
    .filter((c) => Math.abs(c.r) >= THRESHOLD)
    .map((c) => {
      const absR = Math.abs(c.r);
      const direction: "positive" | "negative" = c.r >= 0 ? "positive" : "negative";
      const confidence: MoodCorrelationFactor["confidence"] =
        absR >= 0.4 ? "hoch" : absR >= 0.28 ? "mittel" : "niedrig";
      return {
        key: c.key,
        label: c.label,
        direction,
        strength: round(absR, 2),
        confidence,
        insight: direction === "positive" ? c.insightPos : c.insightNeg,
      };
    })
    .sort((a, b) => b.strength - a.strength);

  const topFactor = factors[0] ?? null;

  const summary =
    factors.length === 0
      ? `${n} Tage analysiert — noch kein klarer Zusammenhang erkennbar. Mehr Check-in-Daten erhöhen die Aussagekraft.`
      : topFactor
        ? `Stärkster Einfluss auf deine Stimmung in ${n} Tagen: ${topFactor.label} (${topFactor.confidence}e Konfidenz).`
        : "";

  return {
    status: "ok",
    daysAnalyzed: n,
    minDaysRequired: MIN_DAYS,
    factors,
    topFactor,
    summary,
  };
}

// ============================================================
// MIND — Resilienz-Aufbauprogramm (12-Wochen-Hormese)
// ------------------------------------------------------------
// A deterministic 12-week progressive hormesis programme derived purely from
// the program start date and the existing demo history.  The adaptation
// measurement uses HRV trend (the most reliable proxy available from DayMetrics).
// No new metrics, no integrations.
// ============================================================

export type ResilienzPhase = "foundation" | "adaptation" | "peak" | "integration";

export interface ResilienzWeekAssignment {
  stressor: string; // main physical stressor
  stressorDuration: string; // e.g. "30 Sek", "2 Runden"
  breathwork: string; // breathwork component
  mindPractice: string; // mindfulness/reflection component
  goal: string; // one-line week goal
  protocolId: string; // links to PROTOCOL_LIBRARY for the stressor
}

export interface ResilienzAdaptation {
  hrvBaseline: number; // average HRV in the 14 days before the programme
  hrvNow: number; // average HRV over the last 7 days
  delta: number; // signed improvement (positive = adapted)
  trend: "steigend" | "stabil" | "sinkend";
  adaptationPct: number; // 0-100 adaptation index
  weeklySeries: number[]; // weekly HRV averages since start (for the sparkline)
}

export interface ResilienzProgramState {
  startDate: string; // ISO date when the programme started
  currentWeek: number; // 1-12 (12 = programme complete week)
  currentDay: number; // 1-84
  phase: ResilienzPhase;
  phaseLabel: string;
  phaseWeek: number; // week within the current phase (1-3)
  weekAssignment: ResilienzWeekAssignment;
  adaptation: ResilienzAdaptation;
  streak: number; // consecutive days with breathworkDone since start
  completedDays: number; // days since start with breathworkDone
  progressPct: number; // 0-100
  nextMilestone: string;
  programComplete: boolean;
}

// Week-level programme table (12 entries, one per week)
const RESILIENZ_WEEKS: ResilienzWeekAssignment[] = [
  // Phase 1: Foundation (weeks 1-3)
  { stressor: "Kältereiz", stressorDuration: "30 Sek", breathwork: "Box-Breathing 4 Min", mindPractice: "Dankbarkeits-Reflexion", goal: "Grundroutine etablieren", protocolId: "pr-cold-shower-mind" },
  { stressor: "Kältereiz", stressorDuration: "45 Sek", breathwork: "Box-Breathing 6 Min", mindPractice: "Bodyscan", goal: "Nervensystem kennenlernen", protocolId: "pr-cold-shower-mind" },
  { stressor: "Wim-Hof-Atmung", stressorDuration: "1 Runde", breathwork: "Wim-Hof + Atemanhalten", mindPractice: "Morgen-Journaling", goal: "CO₂-Toleranz aufbauen", protocolId: "pr-wim-hof" },
  // Phase 2: Adaptation (weeks 4-6)
  { stressor: "Kältereiz", stressorDuration: "60 Sek", breathwork: "Kohärenz-Atmung 10 Min", mindPractice: "Visualisierung", goal: "Anpassungsreaktion verstärken", protocolId: "pr-cold-shower-mind" },
  { stressor: "Wim-Hof-Atmung", stressorDuration: "2 Runden", breathwork: "Wim-Hof + Kältereiz", mindPractice: "Fokus-Sprint 50 Min", goal: "Mentale Stresstoleranz steigern", protocolId: "pr-wim-hof" },
  { stressor: "Kältereiz", stressorDuration: "90 Sek", breathwork: "Kohärenz-Atmung 10 Min", mindPractice: "Abend-Reflexion", goal: "Stressanpassung messen", protocolId: "pr-cold-shower-mind" },
  // Phase 3: Peak (weeks 7-9)
  { stressor: "Wim-Hof-Atmung", stressorDuration: "3 Runden", breathwork: "Wim-Hof + Box-Breathing", mindPractice: "Mentale Visualisierung", goal: "Maximale Adaptation", protocolId: "pr-wim-hof" },
  { stressor: "Sauna / Wärme", stressorDuration: "15–20 Min", breathwork: "Box-Breathing 8 Min", mindPractice: "Werte-Klärung", goal: "Hitze-Hormese integrieren", protocolId: "pr-heat-exposure" },
  { stressor: "Kaltes Bad", stressorDuration: "2–3 Min", breathwork: "Wim-Hof 3 Runden", mindPractice: "Handy-freier Morgen", goal: "Maximale Stresstoleranz", protocolId: "pr-cold-plunge" },
  // Phase 4: Integration (weeks 10-12)
  { stressor: "Kältereiz", stressorDuration: "90 Sek", breathwork: "Kohärenz-Atmung", mindPractice: "Naturspaziergang", goal: "Konsolidierung & Nachhaltig keit", protocolId: "pr-cold-shower-mind" },
  { stressor: "Wim-Hof-Atmung", stressorDuration: "2 Runden", breathwork: "Box-Breathing", mindPractice: "Soziale Verbindung", goal: "Routine in den Alltag integrieren", protocolId: "pr-wim-hof" },
  { stressor: "Eigene Wahl", stressorDuration: "nach Gefühl", breathwork: "Eigene Wahl", mindPractice: "Programm-Reflexion", goal: "Langzeit-Routine festigen", protocolId: "pr-cold-shower-mind" },
];

const RESILIENZ_MILESTONES: Record<number, string> = {
  3: "Phase 2 — Adaptation beginnt in Woche 4",
  6: "Phase 3 — Peak-Intensität ab Woche 7",
  9: "Phase 4 — Integration & Konsolidierung ab Woche 10",
  12: "Programm abgeschlossen — du hast 12 Wochen Hormese aufgebaut!",
};

function isoToMs(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

/** Whole-day difference between two YYYY-MM-DD strings. */
function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((isoToMs(toISO) - isoToMs(fromISO)) / 86_400_000);
}

/**
 * Derive the full Resilienz-Programme state from a start date + history.
 * Pure function — no side effects.
 *
 * `hist` follows the FoodLoop contract: last element is today.
 */
export function buildResilienzProgram(
  startDate: string,
  hist: DayMetrics[],
): ResilienzProgramState {
  const today = hist.length > 0 ? hist[hist.length - 1].date : startDate;
  const daysSinceStart = Math.max(0, daysBetween(startDate, today));
  const TOTAL_DAYS = 84; // 12 weeks × 7 days

  const programComplete = daysSinceStart >= TOTAL_DAYS;
  const currentDay = Math.min(daysSinceStart + 1, TOTAL_DAYS);
  const currentWeek = Math.min(Math.ceil(currentDay / 7), 12);
  const phaseIdx = Math.floor((currentWeek - 1) / 3); // 0=foundation,1=adaptation,2=peak,3=integration
  const phaseMap: ResilienzPhase[] = ["foundation", "adaptation", "peak", "integration"];
  const phaseLabelMap: Record<ResilienzPhase, string> = {
    foundation: "Grundlage",
    adaptation: "Anpassung",
    peak: "Intensivierung",
    integration: "Integration",
  };
  const phase = phaseMap[clamp(phaseIdx, 0, 3)] as ResilienzPhase;
  const phaseLabel = phaseLabelMap[phase];
  const phaseWeek = ((currentWeek - 1) % 3) + 1;
  const weekAssignment = RESILIENZ_WEEKS[Math.max(0, currentWeek - 1)] ?? RESILIENZ_WEEKS[11];

  // Progress
  const progressPct = clamp(round((daysSinceStart / TOTAL_DAYS) * 100));

  // Milestone
  const nextMilestoneWeek = [3, 6, 9, 12].find((w) => w >= currentWeek) ?? 12;
  const nextMilestone = RESILIENZ_MILESTONES[nextMilestoneWeek] ?? "";

  // --- HRV Adaptation ---
  const startMs = isoToMs(startDate);
  const beforeProgram = hist.filter((d) => isoToMs(d.date) < startMs);
  const duringProgram = hist.filter((d) => isoToMs(d.date) >= startMs);

  const hrvBaseline = mean(
    (beforeProgram.length >= 7 ? beforeProgram : hist).slice(-14).map((d) => d.hrv),
  ) || (hist[0]?.hrv ?? 60);

  const hrvNow = mean(
    (duringProgram.length >= 7 ? duringProgram : hist).slice(-7).map((d) => d.hrv),
  ) || hrvBaseline;

  const delta = round(hrvNow - hrvBaseline, 1);
  const trend: ResilienzAdaptation["trend"] =
    delta > 2 ? "steigend" : delta < -2 ? "sinkend" : "stabil";

  // adaptationPct: map delta into 0-100 (baseline → +20ms = 100%)
  const adaptationPct = clamp(round(50 + (delta / 20) * 50));

  // Weekly HRV series since start: one point per 7-day bucket
  const weeklySeries: number[] = [];
  for (let w = 0; w < currentWeek; w++) {
    const weekStart = new Date(startMs + w * 7 * 86_400_000).toISOString().slice(0, 10);
    const weekEnd = new Date(startMs + (w + 1) * 7 * 86_400_000).toISOString().slice(0, 10);
    const weekHist = hist.filter((d) => d.date >= weekStart && d.date < weekEnd);
    if (weekHist.length > 0) {
      weeklySeries.push(round(mean(weekHist.map((d) => d.hrv)), 1));
    }
  }

  // Streak: consecutive days from today backwards where breathworkDone = true
  // (within programme window)
  const programmeDays = hist.filter((d) => d.date >= startDate);
  let streak = 0;
  for (let i = programmeDays.length - 1; i >= 0; i--) {
    if (programmeDays[i].breathworkDone) streak++;
    else break;
  }

  const completedDays = programmeDays.filter((d) => d.breathworkDone).length;

  return {
    startDate,
    currentWeek,
    currentDay,
    phase,
    phaseLabel,
    phaseWeek,
    weekAssignment,
    adaptation: { hrvBaseline: round(hrvBaseline, 1), hrvNow: round(hrvNow, 1), delta, trend, adaptationPct, weeklySeries },
    streak,
    completedDays,
    progressPct,
    nextMilestone,
    programComplete,
  };
}

// ============================================================
// TRAVEL MODE
// ------------------------------------------------------------
// Deterministically adapts the daily plan for a trip. Everything is derived
// from the trip's timezone offset + travel date + the existing demo metrics —
// no real flight/maps/weather integration. Wording stays wellness-safe (no
// medical claims). East = phase advance (clock ahead, harder), West = phase
// delay (clock behind, easier).
// ============================================================

export type JetlagDirection = "ost" | "west" | "keine";

export interface TravelAdjustment {
  id: string;
  icon: string; // Feather icon name
  title: string;
  detail: string; // concrete, actionable recommendation
  why: string; // short, plain-language rationale
}

export interface TravelPlan {
  destination: string;
  tzOffsetHours: number; // signed, rounded
  direction: JetlagDirection;
  directionLabel: string; // "Ostwärts" / "Westwärts" / "Gleiche Zeitzone"
  severity: "leicht" | "moderat" | "stark";
  adjustDays: number; // estimated days to fully adapt
  departureLabel: string; // "heute" / "morgen" / "in N Tagen"
  bedtimeHome: string; // "HH:MM"
  bedtimeShifted: string; // "HH:MM"
  bedtimeShiftMin: number; // signed; negative = earlier (advance), positive = later (delay)
  caffeineCutoffHome: string;
  caffeineCutoffShifted: string;
  stepGoalBase: number;
  stepGoal: number;
  adjustments: TravelAdjustment[];
  summary: string; // single line for the Today banner
  safetyNote: string;
  /** Present when built with a tripDay offset (e.g. "Abreisetag", "Ankunftstag", "Tag 2 am Zielort"). */
  dayLabel?: string;
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function round500(n: number): number {
  return Math.round(n / 500) * 500;
}

/** Whole-day difference between two YYYY-MM-DD dates (to - from). */
function isoDiffDays(fromISO: string, toISO: string): number {
  const [fy, fm, fd] = fromISO.split("-").map(Number);
  const [ty, tm, td] = toISO.split("-").map(Number);
  const a = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const b = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.round((b - a) / 86400000);
}

function relativeDayLabel(diff: number): string {
  if (diff <= 0) return "heute";
  if (diff === 1) return "morgen";
  if (diff === 2) return "übermorgen";
  return `in ${diff} Tagen`;
}

function travelWorkoutLine(severity: TravelPlan["severity"]): string {
  if (severity === "stark")
    return "Mobility-Flow: 8–10 Min Dehnen + ruhige Atmung, am Ankunftstag keine intensive Belastung.";
  if (severity === "moderat")
    return "Bodyweight-Zirkel, locker: 3× (10 Kniebeugen, 8 Liegestütze, 20 s Plank, 30 s Hampelmänner).";
  return "Hotelgym oder Bodyweight: 4× (12 Kniebeugen, 10 Liegestütze, 12 Ausfallschritte/Seite, 30 s Plank).";
}

/**
 * Deterministic Travel-Mode plan for a trip. Pure function of the trip, today's
 * metrics, the recent history (step baseline) and today's Recover pillar score.
 *
 * @param tripDay Optional 0-based day offset within the trip (0 = departure day,
 *   1 = first full day at destination, …). When provided the returned
 *   `adjustments` are calibrated to that specific day of the arc.
 */
export function buildTravelPlan(
  trip: Trip,
  day: DayMetrics,
  hist: DayMetrics[],
  recoverScore: number,
  tripDay?: number,
): TravelPlan {
  const off = Math.round(trip.tzOffsetHours);
  const mag = Math.abs(off);
  const direction: JetlagDirection = off > 0 ? "ost" : off < 0 ? "west" : "keine";
  const directionLabel =
    direction === "ost" ? "Ostwärts" : direction === "west" ? "Westwärts" : "Gleiche Zeitzone";
  const severity: TravelPlan["severity"] = mag >= 6 ? "stark" : mag >= 3 ? "moderat" : "leicht";
  // East adapts ~1 day per timezone; West phase-delays and adapts a bit faster.
  const adjustDays =
    direction === "keine" ? 0 : Math.max(1, Math.round(mag * (direction === "ost" ? 1 : 0.66)));

  const diff = isoDiffDays(day.date, trip.departureDate);
  const departureLabel = relativeDayLabel(diff);

  // Bedtime anchor (same model the Recover engines use), then shift toward the
  // destination: earlier for east (advance), later for west (delay).
  const bedtimeHomeMin = 22 * 60 + 45 + Math.round((82 - day.sleepConsistency) * 1.2);
  const shiftMagMin = clamp(mag * 20, 0, 90);
  const bedtimeShiftMin = direction === "ost" ? -shiftMagMin : direction === "west" ? shiftMagMin : 0;
  const bedtimeHome = minutesToTime(bedtimeHomeMin);
  const bedtimeShifted = minutesToTime(bedtimeHomeMin + bedtimeShiftMin);

  // Caffeine cutoff tracks the shifted sleep schedule.
  const caf = caffeineModel(day, recoverScore);
  const caffeineCutoffHome = caf.cutoff;
  const caffeineCutoffShifted = minutesToTime(timeToMinutes(caf.cutoff) + bedtimeShiftMin);

  // Step goal from the recent baseline, tempered on heavier jetlag.
  const baseSteps = Math.round(mean(hist.slice(-14).map((d) => d.steps)) || day.steps);
  const stepFactor = severity === "stark" ? 0.7 : severity === "moderat" ? 0.85 : 1;
  const stepGoalBase = round500(baseSteps);
  const stepGoal = Math.max(4000, round500(baseSteps * stepFactor));

  const lightTip =
    direction === "ost"
      ? "Suche am Zielort morgens helles Tageslicht und meide grelles Licht am späten Abend — das zieht deine innere Uhr nach vorne."
      : direction === "west"
        ? "Hol dir am Zielort abends Licht und meide frühes Morgenlicht — das verschiebt deine innere Uhr nach hinten."
        : "Behalte deinen gewohnten Licht- und Schlafrhythmus bei — keine Zeitumstellung nötig.";

  // Per-day arc: linearly interpolate the shift from 0 → full over adjustDays.
  // tripDay=0 = departure day (prepare), tripDay=1 = first day at destination, …
  const arcDay = typeof tripDay === "number" ? Math.max(0, tripDay) : undefined;
  const dayProgress =
    arcDay !== undefined && adjustDays > 0
      ? clamp(arcDay / adjustDays, 0, 1)
      : 1; // default = full plan (no arc offset)

  // Effective shift for this specific arc day.
  const effectiveShiftMin = Math.round(bedtimeShiftMin * dayProgress);
  const effectiveBedtime = minutesToTime(bedtimeHomeMin + effectiveShiftMin);
  const effectiveCaffCutoff = minutesToTime(timeToMinutes(caf.cutoff) + effectiveShiftMin);

  // Day-specific workout intensity: recovery-focused on early days, normal later.
  const dayWorkoutSeverity: TravelPlan["severity"] =
    arcDay !== undefined && arcDay <= 1 && severity !== "leicht" ? "stark" : severity;

  // Day label for headings
  const dayLabel =
    arcDay === undefined
      ? ""
      : arcDay === 0
        ? "Abreisetag"
        : arcDay === 1
          ? "Ankunftstag"
          : `Tag ${arcDay} am Zielort`;

  // Remaining adaptation days from this arc day onward.
  const remainingDays = arcDay !== undefined ? Math.max(0, adjustDays - arcDay) : adjustDays;

  // Light tip changes slightly based on adaptation progress.
  const dayLightTip =
    direction === "ost"
      ? arcDay !== undefined && arcDay === 0
        ? "Vermeide heute abend blaues Licht — nutze Dimmer und warmes Licht ab 20 Uhr, um die innere Uhr vorzubereiten."
        : lightTip
      : direction === "west"
        ? arcDay !== undefined && arcDay === 0
          ? "Heute abend kannst du noch etwas länger Licht tanken — dein Körper wird am Zielort später müde."
          : lightTip
        : lightTip;

  const adjustments: TravelAdjustment[] = [
    {
      id: "sleep",
      icon: "moon",
      title: "Schlafenszeit anpassen",
      detail:
        direction === "keine"
          ? `Bleib bei deiner Schlafenszeit gegen ${bedtimeHome} Uhr.`
          : arcDay === 0
            ? `Bereite dich vor: Geh heute ${Math.abs(Math.round(effectiveShiftMin))} Min ${bedtimeShiftMin < 0 ? "früher" : "später"} ins Bett (${effectiveBedtime} Uhr) — kleiner erster Schritt.`
            : `Ziel-Schlafenszeit: ${effectiveBedtime} Uhr${remainingDays > 0 ? ` (noch ${remainingDays} ${remainingDays === 1 ? "Tag" : "Tage"} bis zur vollen Anpassung auf ${bedtimeShifted} Uhr)` : " — Anpassung abgeschlossen"}.`,
      why: `${directionLabel}${mag ? ` ${mag} h` : ""} → ${
        direction === "ost"
          ? "innere Uhr nach vorne"
          : direction === "west"
            ? "innere Uhr nach hinten"
            : "kein Versatz"
      }. Plane ~${adjustDays} ${adjustDays === 1 ? "Tag" : "Tage"} zur Anpassung.`,
    },
    {
      id: "light",
      icon: "sun",
      title: "Lichtexposition steuern",
      detail: dayLightTip,
      why: "Tageslicht ist der stärkste Taktgeber für deine innere Uhr.",
    },
    {
      id: "caffeine",
      icon: "coffee",
      title: "Koffeinfenster verschieben",
      detail:
        direction === "keine"
          ? `Letztes Koffein wie gewohnt bis ${caffeineCutoffHome} Uhr.`
          : `Letztes Koffein bis ${effectiveCaffCutoff} Uhr${arcDay !== undefined && arcDay === 0 ? " (erster Schritt)" : ""} — angepasst an deine heutige Schlafenszeit.`,
      why: "Koffein zu nah an der verschobenen Schlafenszeit blockiert den Tiefschlaf.",
    },
    {
      id: "meals",
      icon: "clock",
      title: "Mahlzeiten-Timing",
      detail:
        arcDay === 0
          ? direction === "ost"
            ? "Iss heute etwas früher und halte das Abendessen leicht — bereite deinen Körper auf die neue Zeit vor."
            : direction === "west"
              ? "Iss heute wie gewohnt — ab Ankunft konsequent nach lokaler Zeit essen."
              : "Behalte deine gewohnten Essenszeiten bei."
          : direction === "ost"
            ? `Ab heute nach lokaler Zeit essen: Frühstück pünktlich, Abendessen ${remainingDays > 1 ? "leicht halten" : "wie zu Hause"}.`
            : direction === "west"
              ? `Mahlzeiten weiter nach hinten schieben — lokale Zeit konsequent einhalten.`
              : "Behalte deine gewohnten Essenszeiten bei.",
      why: "Mahlzeiten sind ein Zeitgeber — lokale Essenszeiten beschleunigen die Anpassung.",
    },
    {
      id: "hydration",
      icon: "droplet",
      title: "Hydration",
      detail:
        arcDay === 0
          ? "Trinke am Reisetag alle 1–2 Stunden ein Glas Wasser und plane ~0,5 L extra ein; Alkohol und zu viel Koffein meiden."
          : "Mindestens 2 L Wasser/Tag am Zielort — Klimaanlage und ggf. höhere Temperatur erhöhen den Bedarf.",
      why: "Reisen — besonders Flüge — trocknet aus und verstärkt Jetlag-Symptome.",
    },
    {
      id: "recovery",
      icon: "heart",
      title: "Recovery-Reminder",
      detail:
        arcDay === 0
          ? recoverScore < 55
            ? "Deine Recovery ist aktuell niedrig — plane heute einen NSDR-/Atem-Block und einen ruhigen ersten Abend ein."
            : "Plane kurze Bewegungspausen und am Ankunftstag eine 10-Min-Atemübung zum Herunterfahren."
          : remainingDays <= 1
            ? "Fast angepasst — weiter auf guten Schlaf achten und kurze Entspannungsblöcke einbauen."
            : `Noch ${remainingDays} ${remainingDays === 1 ? "Tag" : "Tage"} Anpassungsphase — täglich 10 Min Atemübung hilft dem Nervensystem.`,
      why: "Reise-Stress plus Zeitversatz erhöhen die Belastung — bewusste Erholung gleicht aus.",
    },
    {
      id: "workout",
      icon: "activity",
      title:
        arcDay === 0
          ? "Heute: Reisetag"
          : dayWorkoutSeverity === "stark"
            ? "Leichtes Reise-Workout"
            : severity === "leicht"
              ? "Hotelgym / Bodyweight"
              : `Training Tag ${arcDay ?? 1}`,
      detail:
        arcDay === 0
          ? "Heute Ruhe oder maximal ein leichter Spaziergang — Energie für die Anreise sparen."
          : travelWorkoutLine(dayWorkoutSeverity),
      why: "Leichte Bewegung am Zielort hilft, die innere Uhr zu stellen — keine harte Einheit bei starkem Jetlag.",
    },
    {
      id: "steps",
      icon: "trending-up",
      title: "Schrittziel",
      detail:
        arcDay === 0
          ? `Ziel heute: ${Math.max(3000, round500(stepGoal * 0.6)).toLocaleString("de-DE")} Schritte — Reisetag, leicht halten.`
          : `Zielschritte: ${stepGoal.toLocaleString("de-DE")} (Basis: ${stepGoalBase.toLocaleString("de-DE")}). Spaziergänge im Tageslicht bevorzugen.`,
      why: "Ein moderat angepasstes Ziel respektiert die Reisebelastung, hält dich aber in Bewegung.",
    },
  ];

  const summary =
    direction === "keine"
      ? `Du reist ${departureLabel} nach ${trip.destination} — gleiche Zeitzone, dein Rhythmus bleibt.`
      : arcDay !== undefined
        ? arcDay === 0
          ? `Abreisetag nach ${trip.destination} (${off > 0 ? "+" : ""}${off} h) — leichte Vorbereitung auf die neue Zeit.`
          : remainingDays <= 0
            ? `Tag ${arcDay}: Vollständig an ${trip.destination} angepasst — weiter guten Rhythmus halten.`
            : `Tag ${arcDay} in ${trip.destination} — noch ${remainingDays} ${remainingDays === 1 ? "Tag" : "Tage"} bis zur vollen Anpassung.`
        : `Du reist ${departureLabel} nach ${trip.destination} (${off > 0 ? "+" : ""}${off} h, ${directionLabel.toLowerCase()}) — Schlafenszeit, Koffeinfenster und Training sind angepasst.`;

  return {
    destination: trip.destination,
    tzOffsetHours: off,
    direction,
    directionLabel,
    severity,
    adjustDays,
    departureLabel,
    bedtimeHome,
    bedtimeShifted,
    bedtimeShiftMin,
    caffeineCutoffHome,
    caffeineCutoffShifted,
    stepGoalBase,
    stepGoal,
    adjustments,
    summary,
    safetyNote:
      "FoodLoop ist ein Wellness-Produkt und ersetzt keine medizinische Beratung. Bei zeitgebundener Medikamenteneinnahme kläre Reise-Anpassungen ärztlich ab.",
    dayLabel: dayLabel || undefined,
  };
}

// ============================================================
// Gut Health — Darmgesundheits-Protokoll (Gut-Brain-Achse)
// ============================================================
//
// Tracks fiber coverage (from DayMetrics), fermented-food servings, and
// prebiotic servings (both from FuelIntakes). Logged fermented and prebiotic
// entries fold into `today.fiber` via the feedback loop (2 g / 5 g per
// serving), so the Biological Score already reacts live. These engines produce
// INFORMATIONAL coverage / correlation reports — the score formula never
// changes. Gut score is a purely local indicator (never fed to scoreEngine).
//
// Gut-brain correlation uses a simplified Pearson-like coefficient over the
// fiber vs mood/focus series from history, requiring ≥ 14 days.

/** Food-library goal tags considered gut-relevant. */
export const GUT_RELEVANT_TAGS = ["fermentiert", "probiotika", "ballaststoffe", "verdauung"];

/** Quick-add entries for the GutHealthTracker. */
export const FERMENTED_SOURCES: { label: string; kind: "fermented" | "prebiotic" }[] = [
  { label: "Kefir (1 Glas)", kind: "fermented" },
  { label: "Naturjoghurt (1 Portion)", kind: "fermented" },
  { label: "Sauerkraut (2 EL)", kind: "fermented" },
  { label: "Tempeh (1 Portion)", kind: "fermented" },
  { label: "Kombucha (1 Flasche)", kind: "fermented" },
];

export const PREBIOTIC_SOURCES: { label: string; kind: "fermented" | "prebiotic" }[] = [
  { label: "Flohsamenschalen (5 g)", kind: "prebiotic" },
  { label: "Inulin-Pulver (5 g)", kind: "prebiotic" },
  { label: "Chicorée / Artischocke", kind: "prebiotic" },
];

export interface GutHealthStatus {
  fiberG: number;           // today's fiber from DayMetrics (already includes fold-in)
  fiberPct: number;         // % of 30 g target (capped at 120)
  fiberStatus: "niedrig" | "ok" | "gut";
  fermentedCount: number;   // today's logged fermented servings
  prebioticCount: number;   // today's logged prebiotic servings
  fermentedStatus: "keine" | "ein" | "aktiv";
  /** 0-100 informational composite (not a score-engine input). */
  gutScore: number;
  gutBand: "niedrig" | "aufbauend" | "aktiv" | "optimal";
  summary: string;
  tip: string;
}

/**
 * Compute today's gut-health coverage from DayMetrics + today's FuelIntakes.
 * The `fuelIntakesToday` slice should be pre-filtered to today's date.
 * Purely informational — the score formula is never modified.
 */
export function gutHealthDeepDive(
  day: DayMetrics,
  fuelIntakesToday: FuelIntake[],
): GutHealthStatus {
  const fiberG = Math.max(0, day.fiber);
  const fiberPct = clamp(Math.round((fiberG / 30) * 100), 0, 120);
  const fiberStatus: GutHealthStatus["fiberStatus"] =
    fiberPct < 60 ? "niedrig" : fiberPct < 90 ? "ok" : "gut";

  const fermentedCount = fuelIntakesToday
    .filter((i) => i.kind === "fermented")
    .reduce((s, i) => s + i.amount, 0);
  const prebioticCount = fuelIntakesToday
    .filter((i) => i.kind === "prebiotic")
    .reduce((s, i) => s + i.amount, 0);

  const fermentedStatus: GutHealthStatus["fermentedStatus"] =
    fermentedCount === 0 ? "keine" : fermentedCount === 1 ? "ein" : "aktiv";

  // Gut score: 50 % fiber coverage + 30 % fermented diversity + 20 % prebiotic
  const fermentedNorm = clamp(fermentedCount * 35, 0, 100);
  const prebioticNorm = clamp(prebioticCount * 50, 0, 100);
  const gutScore = Math.round(fiberPct * 0.5 + fermentedNorm * 0.3 + prebioticNorm * 0.2);

  const gutBand: GutHealthStatus["gutBand"] =
    gutScore < 30
      ? "niedrig"
      : gutScore < 55
        ? "aufbauend"
        : gutScore < 80
          ? "aktiv"
          : "optimal";

  const summary =
    gutBand === "optimal"
      ? `Ballaststoffe, fermentierte Lebensmittel und Präbiotika gut abgedeckt.`
      : gutBand === "aktiv"
        ? `Solide Basis — noch Potenzial bei ${fermentedCount < 1 ? "fermentierten Lebensmitteln" : "Ballaststoffen"}.`
        : gutBand === "aufbauend"
          ? `Aufbauphase — füge täglich 1–2 fermentierte Quellen hinzu.`
          : `Darmgesundheit ausbaufähig — Ballaststoffe & fermentierte Lebensmittel erhöhen.`;

  const tip =
    fiberStatus === "niedrig"
      ? `Ziel: 30 g Ballaststoffe/Tag — Hülsenfrüchte, Vollkorn & Gemüse bringen dich schnell dorthin.`
      : fermentedCount < 1
        ? `Ein Glas Kefir oder eine Portion Joghurt reicht für die tägliche fermentierte Quelle.`
        : prebioticCount < 1
          ? `Präbiotika (Chicorée, Artischocke, Flohsamen) füttern die Darmbakterien — täglich sinnvoll.`
          : `Super — Darm-Trias aus Ballaststoffen, fermentierten Lebensmitteln und Präbiotika heute erfüllt.`;

  return {
    fiberG: Math.round(fiberG),
    fiberPct,
    fiberStatus,
    fermentedCount,
    prebioticCount,
    fermentedStatus,
    gutScore,
    gutBand,
    summary,
    tip,
  };
}

export interface GutBrainInsight {
  status: "insufficient" | "ok";
  daysAnalyzed: number;
  highFiberDays: number;        // days with fiber ≥ 25 g
  lowFiberDays: number;         // days with fiber < 15 g
  /** Average mood (1-5) on high-fiber vs low-fiber days. */
  moodHighFiber: number;
  moodLowFiber: number;
  /** Average focus (1-5) on high-fiber vs low-fiber days. */
  focusHighFiber: number;
  focusLowFiber: number;
  /** Signed Pearson-like correlation of fiber vs mood (-1 to 1). */
  correlationMood: number;
  /** Signed Pearson-like correlation of fiber vs focus (-1 to 1). */
  correlationFocus: number;
  /** Human-readable insight derived from the correlation. */
  insight: string;
  confidence: "gering" | "mittel" | "hoch";
  mindLink: string;
}

/** Pearson correlation between two equal-length arrays. Returns 0 on constant input. */
function pearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 3) return 0;
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const den = Math.sqrt(dx2 * dy2);
  return den ? round(num / den, 2) : 0;
}

/**
 * Compute the Gut-Brain insight from history (INCLUDES today as last element).
 * Requires ≥ 14 days for a meaningful correlation; returns `status: "insufficient"` otherwise.
 */
export function gutBrainInsight(hist: DayMetrics[]): GutBrainInsight {
  const MIN_DAYS = 14;
  const daysAnalyzed = hist.length;

  if (daysAnalyzed < MIN_DAYS) {
    return {
      status: "insufficient",
      daysAnalyzed,
      highFiberDays: 0,
      lowFiberDays: 0,
      moodHighFiber: 0,
      moodLowFiber: 0,
      focusHighFiber: 0,
      focusLowFiber: 0,
      correlationMood: 0,
      correlationFocus: 0,
      insight: `Mindestens ${MIN_DAYS} Tage Verlaufsdaten benötigt (bisher ${daysAnalyzed}) — noch ${MIN_DAYS - daysAnalyzed} Tage bis zur ersten Gut-Brain-Analyse.`,
      confidence: "gering",
      mindLink: "Mit mehr Daten wird die Gut-Brain-Achse sichtbar.",
    };
  }

  const window = hist.slice(-56); // max 56 days, history ends with today
  const fibers = window.map((d) => d.fiber);
  const moods = window.map((d) => d.mood);
  const focuses = window.map((d) => d.focus);

  const HIGH_FIBER = 25;
  const LOW_FIBER = 15;

  const highFiberDays = window.filter((d) => d.fiber >= HIGH_FIBER).length;
  const lowFiberDays = window.filter((d) => d.fiber < LOW_FIBER).length;

  const highGroup = window.filter((d) => d.fiber >= HIGH_FIBER);
  const lowGroup = window.filter((d) => d.fiber < LOW_FIBER);

  const moodHighFiber = highGroup.length ? round(mean(highGroup.map((d) => d.mood)), 1) : 0;
  const moodLowFiber = lowGroup.length ? round(mean(lowGroup.map((d) => d.mood)), 1) : 0;
  const focusHighFiber = highGroup.length ? round(mean(highGroup.map((d) => d.focus)), 1) : 0;
  const focusLowFiber = lowGroup.length ? round(mean(lowGroup.map((d) => d.focus)), 1) : 0;

  const correlationMood = pearson(fibers, moods);
  const correlationFocus = pearson(fibers, focuses);

  const confidence: GutBrainInsight["confidence"] =
    window.length >= 56 ? "hoch" : window.length >= 28 ? "mittel" : "gering";

  // Build insight from the stronger correlation
  const moodDelta = highGroup.length && lowGroup.length ? round(moodHighFiber - moodLowFiber, 1) : 0;
  const focusDelta = highGroup.length && lowGroup.length ? round(focusHighFiber - focusLowFiber, 1) : 0;

  let insight: string;
  if (highFiberDays < 3 || lowFiberDays < 3) {
    insight = "Zu wenig Kontrast in den Ballaststoff-Tagen — logge mehr Abwechslung für eine aussagekräftige Analyse.";
  } else if (Math.abs(correlationMood) >= 0.3 || Math.abs(correlationFocus) >= 0.3) {
    const moodDir = moodDelta > 0 ? "besser" : "schlechter";
    const focusDir = focusDelta > 0 ? "schärfer" : "trüber";
    insight = `An deinen ${highFiberDays} Hochballaststoff-Tagen (≥ ${HIGH_FIBER} g) war deine Stimmung im Schnitt ${moodDelta > 0 ? "+" : ""}${moodDelta.toString().replace(".", ",")} Punkte ${moodDir} und dein Fokus ${focusDelta > 0 ? "+" : ""}${focusDelta.toString().replace(".", ",")} Punkte ${focusDir} als an Tagen mit wenig Ballaststoffen.`;
  } else {
    insight = `Bisher kein klarer Gut-Brain-Zusammenhang sichtbar — die Darmachse braucht oft Wochen, um sich in Stimmung & Fokus zu zeigen. Weiter konsistent tracken.`;
  }

  const mindLinkVerb =
    correlationFocus >= 0.25
      ? "stärkt deinen Fokus"
      : correlationMood >= 0.25
        ? "hebt deine Stimmung"
        : "hat langfristigen Einfluss auf Stimmung & Fokus";
  const mindLink = `Mehr Ballaststoffe ${mindLinkVerb} laut deinen eigenen Daten → Fuel & Mind verbunden.`;

  return {
    status: "ok",
    daysAnalyzed: window.length,
    highFiberDays,
    lowFiberDays,
    moodHighFiber,
    moodLowFiber,
    focusHighFiber,
    focusLowFiber,
    correlationMood,
    correlationFocus,
    insight,
    confidence,
    mindLink,
  };
}

// ── Gut contributions & recommendation (informational, score untouched) ──

/** One logged gut entry's contribution to today's fiber fold-in. */
export interface GutContribution {
  id: string;
  label: string;
  kind: "fermented" | "prebiotic";
  /** Fiber-equivalent grams folded in by the feedback loop (2 g / 5 g per serving). */
  fiberG: number;
  /** Share of today's total gut-tracked fiber fold-in (0–100, 0 when nothing logged). */
  sharePct: number;
}

/**
 * Per-entry breakdown of today's gut-tracked fiber fold-in, largest first.
 * `fuelIntakesToday` should be pre-filtered to today's date. Purely
 * informational — mirrors the feedback-loop constants (fermented 2 g,
 * prebiotic 5 g per serving) without touching the score path.
 */
export function gutContributions(fuelIntakesToday: FuelIntake[]): GutContribution[] {
  const rows = fuelIntakesToday
    .filter((i) => i.kind === "fermented" || i.kind === "prebiotic")
    .map((i) => ({
      id: i.id,
      label: i.label,
      kind: i.kind as "fermented" | "prebiotic",
      fiberG: (i.kind === "fermented" ? 2 : 5) * i.amount,
    }));
  const total = rows.reduce((s, r) => s + r.fiberG, 0);
  return rows
    .map((r) => ({
      ...r,
      sharePct: total > 0 ? Math.round((r.fiberG / total) * 100) : 0,
    }))
    .sort((a, b) => b.fiberG - a.fiberG);
}

/**
 * Deterministic "was du noch tracken könntest" line for the insight card.
 * Priority: fermented gap → prebiotic gap → fiber gap → all covered.
 */
export function gutRecommendation(status: GutHealthStatus): string {
  if (status.fermentedCount === 0)
    return "Heute noch nicht getrackt: eine fermentierte Quelle — z. B. ein Glas Kefir oder eine Portion Naturjoghurt.";
  if (status.prebioticCount === 0)
    return "Heute noch nicht getrackt: eine präbiotische Quelle — z. B. Flohsamenschalen oder Chicorée.";
  if (status.fiberPct < 90)
    return "Ballaststoffe noch unter Ziel — eine ballaststoffreiche Portion (Linsen, Haferflocken oder Beeren) schließt die Lücke.";
  return "Alle drei Bereiche heute abgedeckt — Vielfalt zählt mehr als Menge, weiter so.";
}
