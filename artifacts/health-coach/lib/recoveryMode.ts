// FoodLoop Digital Recovery Mode — deterministic in-app evening recovery coach.
//
// This is NOT a system-wide blocker. It is an opt-in, in-app evening protection
// that detects whether recovery is needed tonight (purely from existing demo
// metrics), and — during a configurable window — presents one of three modes:
//   - soft   → reminder only (opening is free)
//   - focus  → in-app hint with a conscious override
//   - strict → override only after a short reflection question
//
// History contract: `hist` always INCLUDES today as its last element. Baselines
// that are compared against today EXCLUDE today; the prior day is hist[len-2].
//
// Score effect lives in feedbackLoop.ts / FoodLoopContext (the existing
// action/impact path): a KEPT window honestly sets breathworkDone (Mind
// adherence + Consistency/Lifestyle) and feeds the next-morning Recover nudge.
// A conscious override is neutral. This file only computes the deterministic
// detection, window state and mode behavior the UI renders.

import {
  DayMetrics,
  RecoveryConfig,
  RecoveryGate,
  RecoveryMode,
  RecoveryOverrideReason,
  RecoveryStrain,
  RecoveryStrainFactor,
  RecoveryWindowLog,
  RecoveryWindowState,
} from "./types";

// ---------- defaults ----------
export const SLEEP_NEED_MIN = 480; // 8 h target (shared with recoveryReadiness)
export const STRAIN_NEEDED_THRESHOLD = 45; // strain score that recommends recovery

/** Always opt-in: disabled by default, sensible 22:00–06:30 Focus window. */
export const DEFAULT_RECOVERY_CONFIG: RecoveryConfig = {
  enabled: false,
  mode: "focus",
  startMinute: 22 * 60, // 1320
  endMinute: 6 * 60 + 30, // 390
};

// ---------- small helpers ----------
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
function std(a: number[]) {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
}

/** Format minutes-from-midnight as a 24h "HH:MM" string. */
export function formatMinute(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${h.toString().padStart(2, "0")}:${mm.toString().padStart(2, "0")}`;
}

/** Human "Xh Ym" / "Ym" for a positive minute duration. */
export function formatDuration(min: number): string {
  const total = Math.max(0, Math.round(min));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h <= 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

/** Minutes-from-midnight for a Date (defaults to now). Pure given the input. */
export function minuteOfDay(d: Date = new Date()): number {
  return d.getHours() * 60 + d.getMinutes();
}

// ---------- window state (wrap-around safe) ----------
/**
 * Where `nowMinute` sits relative to the configured window. The window may wrap
 * past midnight (e.g. 22:00 → 06:30). Deterministic: depends only on inputs.
 */
export function windowState(
  config: RecoveryConfig,
  nowMinute: number,
): RecoveryWindowState {
  const now = ((Math.round(nowMinute) % 1440) + 1440) % 1440;
  const start = ((config.startMinute % 1440) + 1440) % 1440;
  const end = ((config.endMinute % 1440) + 1440) % 1440;
  const wraps = start > end; // crosses midnight

  const inside = wraps ? now >= start || now < end : now >= start && now < end;

  const mod = (v: number) => ((v % 1440) + 1440) % 1440;
  const minutesToStart = inside ? 0 : mod(start - now);
  const minutesToEnd = inside ? mod(end - now) : 0;

  let phase: RecoveryWindowState["phase"];
  if (inside) phase = "inside";
  else {
    // "after" = the window already closed earlier today and start is later;
    // otherwise the next event is the upcoming start → "before".
    phase = "before";
  }

  let label: string;
  if (inside) {
    label = `Recovery-Fenster aktiv · endet ${formatMinute(end)}`;
  } else {
    label = `Fenster startet ${formatMinute(start)} · in ${formatDuration(minutesToStart)}`;
  }

  return {
    phase,
    active: inside,
    nowMinute: now,
    minutesToStart,
    minutesToEnd,
    label,
  };
}

// ---------- strain detection ----------
/**
 * Deterministic "recovery needed today" assessment, derived only from existing
 * demo metrics. `recoverScore` is the live Recover pillar score (0..100) so the
 * detection stays consistent with the Biological Score the user already sees.
 */
export function recoveryStrain(
  hist: DayMetrics[],
  recoverScore: number,
): RecoveryStrain {
  const today = hist[hist.length - 1];
  const prior = hist.slice(0, -1); // EXCLUDE today from baselines vs today

  // 1) 7-night sleep debt vs need (most recent 7, incl. today).
  const last7Sleep = hist.slice(-7).map((d) => d.sleepDuration);
  const debtMin = last7Sleep.reduce((s, v) => s + Math.max(0, SLEEP_NEED_MIN - v), 0);
  const sleepDebt: RecoveryStrainFactor = {
    key: "sleep_debt",
    label: "Schlafdefizit",
    detail:
      debtMin > 0
        ? `${formatDuration(debtMin)} Defizit über 7 Nächte`
        : "Kein Schlafdefizit",
    severity: clamp(debtMin / 240), // 4 h debt → full
    active: debtMin >= 90,
  };

  // 2) Low HRV vs 28-day baseline (excluding today).
  const hrvBase = prior.slice(-28).map((d) => d.hrv);
  const hrvMean = mean(hrvBase);
  const hrvStd = std(hrvBase);
  const hrvZ = hrvStd > 1e-4 ? (today.hrv - hrvMean) / hrvStd : 0;
  const lowHrv: RecoveryStrainFactor = {
    key: "low_hrv",
    label: "Niedrige HRV",
    detail:
      hrvMean > 0
        ? `HRV ${Math.round(today.hrv)} ms vs Ø ${Math.round(hrvMean)} ms`
        : `HRV ${Math.round(today.hrv)} ms`,
    severity: clamp(-hrvZ / 2), // 2σ below → full
    active: hrvZ <= -0.6,
  };

  // 3) High subjective stress (1–5 check-in).
  const highStress: RecoveryStrainFactor = {
    key: "high_stress",
    label: "Hoher Stress",
    detail: `Stress ${today.stress}/5`,
    severity: clamp((today.stress - 2) / 3),
    active: today.stress >= 4,
  };

  // 4) Low Recover pillar (today's live score).
  const lowRecover: RecoveryStrainFactor = {
    key: "low_recover",
    label: "Niedrige Erholung",
    detail: `Recover-Score ${Math.round(recoverScore)}`,
    severity: clamp((60 - recoverScore) / 40),
    active: recoverScore < 55,
  };

  // 5) Late meal (low meal-timing score = ate close to bedtime).
  const lateMeal: RecoveryStrainFactor = {
    key: "late_meal",
    label: "Spätes Essen",
    detail: `Meal-Timing ${Math.round(today.mealTimingScore)}`,
    severity: clamp((65 - today.mealTimingScore) / 50),
    active: today.mealTimingScore < 55,
  };

  // 6) High acute training load vs 28-day baseline (excluding today).
  const loadBase = prior.slice(-28).map((d) => d.trainingLoad);
  const loadMean = mean(loadBase);
  const loadRatio = loadMean > 0 ? today.trainingLoad / loadMean : 1;
  const highLoad: RecoveryStrainFactor = {
    key: "high_load",
    label: "Hohe Trainingslast",
    detail:
      loadMean > 0
        ? `Last ${Math.round(today.trainingLoad)} (Ø ${Math.round(loadMean)})`
        : `Last ${Math.round(today.trainingLoad)}`,
    severity: clamp((loadRatio - 1) / 0.6),
    active: loadRatio >= 1.25,
  };

  // 7) Training likely tomorrow — derived from the recent rhythm: a high weekly
  //    volume on a comparatively light day implies a session is due tomorrow.
  //    Honest heuristic from existing load metrics (no schedule/integration).
  const weekVol = mean(hist.slice(-7).map((d) => d.trainingLoad));
  const lightToday = loadMean > 0 ? today.trainingLoad < loadMean * 0.85 : false;
  const tomorrowLikely = weekVol >= 55 && lightToday;
  const trainingTomorrow: RecoveryStrainFactor = {
    key: "training_tomorrow",
    label: "Training morgen",
    detail: tomorrowLikely
      ? "Nach leichtem Tag ist morgen eine Einheit fällig"
      : "Kein intensives Training erwartet",
    severity: tomorrowLikely ? 0.6 : 0,
    active: tomorrowLikely,
  };

  const factors: RecoveryStrainFactor[] = [
    sleepDebt,
    lowHrv,
    highStress,
    lowRecover,
    lateMeal,
    highLoad,
    trainingTomorrow,
  ];

  // Weighted strain index (Recover-leaning weights), 0..100.
  const weights: Record<RecoveryStrainFactor["key"], number> = {
    sleep_debt: 24,
    low_hrv: 20,
    high_stress: 16,
    low_recover: 18,
    late_meal: 8,
    high_load: 8,
    training_tomorrow: 6,
  };
  const raw = factors.reduce((s, f) => s + f.severity * weights[f.key], 0);
  const score = Math.round(clamp(raw, 0, 100));
  const needed = score >= STRAIN_NEEDED_THRESHOLD;

  // Active factors first, then by severity, for a stable display order.
  const sorted = [...factors].sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    return b.severity - a.severity;
  });
  const dominant = sorted.find((f) => f.active) ?? sorted[0];

  const headline = needed
    ? "Recovery heute empfohlen"
    : "Heute kein erhöhter Erholungsbedarf";
  const reason = needed
    ? `${dominant.label}: ${dominant.detail}.`
    : "Deine Werte liegen im grünen Bereich — der Schutz bleibt sanft.";

  return { score, needed, headline, reason, factors: sorted };
}

// ---------- mode gate ----------
/**
 * Decide what the UI presents: the active mode behavior given config + strain +
 * window + whether tonight has already been decided. Deterministic.
 */
export function recoveryGate(
  config: RecoveryConfig,
  strain: RecoveryStrain,
  window: RecoveryWindowState,
  todayLog: RecoveryWindowLog | null,
): RecoveryGate {
  if (!config.enabled) {
    return {
      kind: "off",
      armed: false,
      needsReflection: false,
      allowsDirectOpen: true,
      title: "Recovery Mode ist aus",
      body: "Aktiviere den abendlichen Schutz, um bewusster herunterzufahren.",
    };
  }

  // Protection is "armed" inside the window. Strain raises the emphasis but the
  // window itself drives the experience; outside the window it is idle.
  const armed = window.active && (todayLog?.outcome !== "override");

  if (!window.active) {
    return {
      kind: "idle",
      armed: false,
      needsReflection: false,
      allowsDirectOpen: true,
      title: "Außerhalb des Fensters",
      body: strain.needed
        ? `${strain.reason} Heute Abend hilft dir der Schutz besonders.`
        : "Der Schutz greift automatisch zur eingestellten Zeit.",
    };
  }

  switch (config.mode) {
    case "soft":
      return {
        kind: "soft",
        armed,
        needsReflection: false,
        allowsDirectOpen: true,
        title: "Sanfte Erinnerung",
        body: "Zeit zum Herunterfahren. Öffnen ist frei — wir erinnern nur.",
      };
    case "strict":
      return {
        kind: "strict",
        armed,
        needsReflection: true,
        allowsDirectOpen: false,
        title: "Strikter Schutz",
        body: "Öffnen nur nach einer kurzen Reflexion — bewusst statt reflexhaft.",
      };
    case "focus":
    default:
      return {
        kind: "focus",
        armed,
        needsReflection: false,
        allowsDirectOpen: false,
        title: "Fokus-Schutz",
        body: "Ein bewusster Override ist möglich — du entscheidest aktiv.",
      };
  }
}

// ---------- override options ----------
export interface RecoveryOverrideOption {
  reason: RecoveryOverrideReason;
  label: string;
  icon: string; // Feather icon name
}

/** The override reasons offered when leaving the recovery mode. */
export const OVERRIDE_OPTIONS: RecoveryOverrideOption[] = [
  { reason: "notfall", label: "Notfall", icon: "alert-triangle" },
  { reason: "arbeit", label: "Arbeit", icon: "briefcase" },
  { reason: "sozial", label: "Soziale Nachricht", icon: "message-circle" },
  { reason: "kurz", label: "Nur kurz öffnen", icon: "clock" },
];

export function overrideReasonLabel(reason: RecoveryOverrideReason): string {
  return (
    OVERRIDE_OPTIONS.find((o) => o.reason === reason)?.label ?? "Override"
  );
}

export const MODE_META: Record<
  RecoveryMode,
  { label: string; tagline: string; icon: string }
> = {
  soft: {
    label: "Soft",
    tagline: "Nur Erinnerung",
    icon: "bell",
  },
  focus: {
    label: "Focus",
    tagline: "Bewusster Override",
    icon: "shield",
  },
  strict: {
    label: "Strict",
    tagline: "Override nach Reflexion",
    icon: "lock",
  },
};

/** The Strict-mode reflection prompt shown before an override is allowed. */
export const REFLECTION_QUESTION =
  "Warum möchtest du den Recovery Mode deaktivieren?";
