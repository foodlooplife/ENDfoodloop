// FoodLoop Autopilot — deterministic, transparent, confirmation-gated.
//
// The Autopilot semi-automates FoodLoop's closed loop. When the user activates
// it, FoodLoop deterministically derives a weekly rhythm + a set of daily
// suggested actions (training, meal, recovery protocol, hydration, supplement,
// check-in reminder, wind-down/sleep, partner booking). EVERY suggestion is:
//   • transparent — it carries a plain-language "Warum schlägt FoodLoop das vor?"
//   • adjustable — a deep link routes the user to tweak it manually
//   • rejectable — the user can decline it
//   • confirmation-gated — NOTHING runs until the user confirms it; a confirmed
//     suggestion flows through the SAME context loggers as a manual action, so
//     the deterministic score + rewards react exactly as they would normally.
//
// The engine is a pure function of the existing demo metrics + score — it only
// COMPOSES the existing deterministic pillar engines. No new metrics, no
// integrations, no real external execution (no real bookings/orders/push), no
// background execution. Wording stays wellness-safe (Hinweise, keine Diagnosen).

import { buildDailyOperatingPlan, type LoadDirective } from "./dailyPlan";
import { buildDayMealPlan, dietTagFromStyle, macroTargets } from "./fuelPlanner";
import {
  caffeineModel,
  mentalNextAction,
  micronutrients,
  recoveryReadiness,
  supplementIntelligence,
  trainingCalibration,
} from "./pillarEngines";
import { computeScore, PILLAR_META } from "./scoreEngine";
import type {
  DayMetrics,
  ExerciseCategory,
  FuelIntake,
  LoggedMeal,
  PillarKey,
  PillarProtocolCompletion,
  ScoreResult,
  WorkoutSession,
} from "./types";

// ---------------------------------------------------------------- seeding
// Local copies of the project's deterministic RNG helpers (same as the other
// engines) so the week rhythm stays stable per date without any shared state.
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WATER_TARGET_L = 2.5;

// ---------------------------------------------------------------- types
/** The category of a single Autopilot suggestion. */
export type AutopilotKind =
  | "training"
  | "meal"
  | "recovery"
  | "hydration"
  | "supplement"
  | "checkin"
  | "sleep"
  | "booking";

/**
 * How confirming a proposal executes. Each "log" mode maps 1:1 onto an existing
 * context logger so a confirmed Autopilot action is indistinguishable from a
 * manual one (same score + rewards path). "navigate" proposals are reminders /
 * suggestions that the user completes on the linked screen — they never execute
 * anything automatically.
 */
export type AutopilotExec =
  | { mode: "workout"; payload: Omit<WorkoutSession, "id" | "at" | "date"> }
  | { mode: "meal"; payload: Omit<LoggedMeal, "id" | "at" | "date"> }
  | { mode: "protocol"; payload: Omit<PillarProtocolCompletion, "id" | "at" | "date"> }
  | { mode: "fuel"; payload: Omit<FuelIntake, "id" | "at" | "date"> }
  | { mode: "navigate" };

export type AutopilotStatus = "pending" | "confirmed" | "rejected" | "adjusted" | "expired";

/** A single, fully-explained Autopilot suggestion. DERIVED — never persisted. */
export interface AutopilotProposal {
  id: string; // stable per day+kind, e.g. "ap:2026-06-28:training"
  date: string; // YYYY-MM-DD
  kind: AutopilotKind;
  pillar: PillarKey;
  icon: string; // Feather icon name
  title: string; // what FoodLoop proposes
  detail: string; // concrete description of the action it would take
  reason: string; // "Warum schlägt FoodLoop das vor?"
  ctaLabel: string; // confirm-button label
  route: string; // deep link to adjust / complete manually
  exec: AutopilotExec;
  priority: number; // higher = more urgent (sort order)
  autoExecutes: boolean; // true = confirming runs an action; false = reminder only
  notificationTime: { hour: number; minute: number }; // preferred local notification time
}

/**
 * A user decision on a proposal — the ONLY persisted half of the Autopilot
 * ledger. Stores enough display data to render the reasoning history even after
 * the underlying proposal stops being generated (e.g. the goal is met).
 */
export interface AutopilotDecision {
  id: string;
  proposalId: string;
  date: string; // YYYY-MM-DD the decision applies to
  kind: AutopilotKind;
  title: string;
  reason: string;
  pillar: PillarKey;
  status: Exclude<AutopilotStatus, "pending">;
  at: number; // timestamp
}

/** One day in the deterministic weekly rhythm. */
export interface AutopilotWeekDay {
  offset: number; // 0 = today
  dayLabel: string; // "Mo" … "So"
  dateLabel: string; // "Heute" | "Di, 30. Jun"
  focus: string; // "Schlüsseleinheit" | "Moderate Einheit" | "Aktive Erholung"
  pillar: PillarKey;
  load: LoadDirective;
  reason: string;
}

// ---------------------------------------------------------------- notification time mapping
/** Preferred daily notification time per proposal kind. */
const KIND_NOTIFICATION_TIME: Record<AutopilotKind, { hour: number; minute: number }> = {
  training: { hour: 9, minute: 0 },
  recovery: { hour: 8, minute: 0 },
  meal: { hour: 17, minute: 30 },
  hydration: { hour: 8, minute: 0 },
  supplement: { hour: 8, minute: 0 },
  checkin: { hour: 8, minute: 0 },
  sleep: { hour: 21, minute: 30 },
  booking: { hour: 9, minute: 0 },
};

// ---------------------------------------------------------------- helpers
const WEEKDAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const MONTHS = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

/** Add `days` whole days to a YYYY-MM-DD date, returning a Date (UTC-safe). */
function addDays(iso: string, days: number): Date {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000);
}

function fmtHM(min: number): string {
  const m = Math.round(Math.abs(min));
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (h <= 0) return `${mm} Min`;
  if (mm === 0) return `${h} h`;
  return `${h} h ${mm} Min`;
}

/** Resolve a proposal's status against the persisted decision ledger. */
export function proposalStatus(
  proposal: { id: string },
  decisions: AutopilotDecision[],
): AutopilotStatus {
  const d = decisions.find((x) => x.proposalId === proposal.id);
  return d ? d.status : "pending";
}

// ---------------------------------------------------------------- daily proposals
/**
 * Build today's Autopilot suggestions, deterministically, by composing the
 * existing pillar engines. `hist` INCLUDES today as its last element (FoodLoop
 * history contract). Suggestions are only emitted when their underlying marker
 * actually calls for them; the screen then filters out anything already decided.
 */
export function buildAutopilotProposals(
  day: DayMetrics,
  hist: DayMetrics[],
  score: ScoreResult,
  goal: string,
  dietaryStyle: string,
): AutopilotProposal[] {
  const recoverScore = score.pillars.recover.score;
  const plan = buildDailyOperatingPlan(day, hist, score, goal);
  const calib = trainingCalibration(day, hist, recoverScore);
  const readiness = recoveryReadiness(day, hist, recoverScore);
  const mind = mentalNextAction(day, hist, recoverScore);
  const macros = macroTargets(day, goal);
  const caf = caffeineModel(day, recoverScore);
  const supps = supplementIntelligence(day, micronutrients(day));

  const limiting = plan.limitingPillar;
  const out: Omit<AutopilotProposal, "notificationTime">[] = [];
  const mk = (kind: AutopilotKind) => `ap:${day.date}:${kind}`;

  // --- Training (always present — the day always has a Move directive) ---
  {
    const cat: ExerciseCategory =
      calib.capLevel === 1 ? "mobility" : calib.capLevel === 2 ? "strength" : "strength";
    const durationMin = calib.capLevel === 1 ? 30 : calib.capLevel === 2 ? 45 : 60;
    const load = calib.capLevel === 1 ? 30 : calib.capLevel === 2 ? 60 : 90;
    const title =
      calib.capLevel === 1
        ? "Lockere Einheit: Zone 2 / Mobility"
        : calib.capLevel === 2
          ? "Moderate, saubere Einheit"
          : "Schlüsseleinheit freigeben";
    out.push({
      id: mk("training"),
      date: day.date,
      kind: "training",
      pillar: "move",
      icon: "activity",
      title,
      detail: `${durationMin} Min · ${calib.cap} · Last ~${load}`,
      reason: calib.reason,
      ctaLabel: "Einheit übernehmen",
      route: "/pillar/move",
      exec: {
        mode: "workout",
        payload: {
          title,
          category: cat,
          sets: [],
          durationMin,
          load,
          completed: true,
        },
      },
      priority: calib.capLevel === 1 ? 86 : 74,
      autoExecutes: true,
    });
  }

  // --- Recovery protocol (NSDR / breathing) — when the mind engine calls for a
  //     restorative protocol, or readiness is anything but high. ---
  if (mind.key === "nsdr" || mind.key === "breath" || mind.key === "calm" || readiness.band !== "hoch") {
    const protocolId = mind.key === "breath" ? "box" : mind.key === "nsdr" ? "nsdr" : "wind-down";
    out.push({
      id: mk("recovery"),
      date: day.date,
      kind: "recovery",
      pillar: "mind",
      icon: "wind",
      title: mind.title,
      detail: `${mind.durationMin} Min · geführtes Protokoll`,
      reason: mind.reason,
      ctaLabel: "Protokoll abschließen",
      route: mind.href,
      exec: {
        mode: "protocol",
        payload: {
          protocolId,
          pillar: "mind",
          title: mind.title,
          effect: { breathworkDone: true },
        },
      },
      priority: readiness.band === "niedrig" ? 88 : 70,
      autoExecutes: true,
    });
  }

  // --- Meal — when protein is still meaningfully short of the day's target. ---
  if (macros.remainingProtein > 15) {
    const dayPlan = buildDayMealPlan(day.date, {
      diet: dietTagFromStyle(dietaryStyle),
      weakPillar: limiting ?? "fuel",
      goal,
    });
    const best = dayPlan.meals.reduce<(typeof dayPlan.meals)[number] | null>(
      (acc, m) => (!acc || m.protein > acc.protein ? m : acc),
      null,
    );
    if (best) {
      out.push({
        id: mk("meal"),
        date: day.date,
        kind: "meal",
        pillar: "fuel",
        icon: "coffee",
        title: `Mahlzeit: ${best.template.name}`,
        detail: `${best.protein} g Protein · ${best.fiber} g Ballaststoffe · ${best.calories} kcal`,
        reason: `Noch ${macros.remainingProtein} g bis zum Protein-Ziel ${macros.proteinTarget} g — diese Mahlzeit schließt die Lücke.`,
        ctaLabel: "Mahlzeit loggen",
        route: "/pillar/fuel",
        exec: {
          mode: "meal",
          payload: {
            name: best.template.name,
            protein: best.protein,
            fiber: best.fiber,
            calories: best.calories,
          },
        },
        priority: 64,
        autoExecutes: true,
      });
    }
  }

  // --- Hydration — when the day is below the water target. ---
  {
    const remaining = Math.round((WATER_TARGET_L - day.hydration) * 10) / 10;
    if (remaining > 0.2) {
      const amount = Math.min(0.5, remaining);
      out.push({
        id: mk("hydration"),
        date: day.date,
        kind: "hydration",
        pillar: "fuel",
        icon: "droplet",
        title: `Wasser: ${amount.toFixed(1).replace(".", ",")} L`,
        detail: `Bringt dich näher an dein Tagesziel von ${WATER_TARGET_L.toFixed(1).replace(".", ",")} L`,
        reason: `Noch ${remaining.toFixed(1).replace(".", ",")} L bis zum Ziel — gleichmäßiges Trinken stützt Recovery & Fokus.`,
        ctaLabel: "Glas eintragen",
        route: "/pillar/fuel",
        exec: {
          mode: "fuel",
          payload: { kind: "hydration", label: "Wasser (Autopilot)", amount },
        },
        priority: 48,
        autoExecutes: true,
      });
    }
  }

  // --- Supplement — when the supplement engine flags a real gap. ---
  if (supps.length > 0) {
    const top = supps[0];
    out.push({
      id: mk("supplement"),
      date: day.date,
      kind: "supplement",
      pillar: "fuel",
      icon: "plus-circle",
      title: `Supplement: ${top.name}`,
      detail: `${top.timing} · Evidenz: ${top.evidence}`,
      reason: top.reason,
      ctaLabel: "Als genommen markieren",
      route: "/pillar/fuel",
      exec: {
        mode: "fuel",
        payload: { kind: "supplement", label: top.name, amount: 0.34 },
      },
      priority: 44,
      autoExecutes: true,
    });
  }

  // --- Check-in reminder — a nudge; confirming opens the 15-second check-in. ---
  out.push({
    id: mk("checkin"),
    date: day.date,
    kind: "checkin",
    pillar: "recover",
    icon: "check-circle",
    title: "Täglicher Check-in",
    detail: "15 Sekunden — bewegt deinen Biological Score direkt",
    reason: "Dein subjektiver Check-in kalibriert den Score auf dein heutiges Befinden — der wichtigste tägliche Datenpunkt.",
    ctaLabel: "Check-in öffnen",
    route: "/checkin",
    exec: { mode: "navigate" },
    priority: 80,
    autoExecutes: false,
  });

  // --- Wind-down / sleep reminder — bedtime anchored, never auto-executed. ---
  out.push({
    id: mk("sleep"),
    date: day.date,
    kind: "sleep",
    pillar: "recover",
    icon: "moon",
    title: `Wind-Down & Schlafenszeit ${caf.bedtime}`,
    detail: "Bildschirme dimmen, Routine starten, gleiche Zeit halten",
    reason:
      readiness.sleepDebtMin >= 120
        ? `Schlafschuld ${fmtHM(readiness.sleepDebtMin)} über 7 Nächte — heute bewusst früher herunterfahren.`
        : "Eine feste Schlafenszeit stabilisiert deinen Rhythmus und schützt den Tiefschlaf.",
    ctaLabel: "Erinnerung annehmen",
    route: "/pillar/recover",
    exec: { mode: "navigate" },
    priority: readiness.sleepDebtMin >= 180 ? 84 : 40,
    autoExecutes: false,
  });

  // --- Partner booking suggestion — surfaced when a pillar limits the day. No
  //     real booking happens (out of scope); confirming opens Connect. ---
  if (limiting) {
    const meta = PILLAR_META[limiting];
    out.push({
      id: mk("booking"),
      date: day.date,
      kind: "booking",
      pillar: limiting,
      icon: "users",
      title: `Passenden ${meta.label}-Partner finden`,
      detail: "In Connect — nach deinem schwächsten Pillar gerankt",
      reason: `${meta.label} limitiert dich heute — ein passender Partner kann gezielt unterstützen. (Buchung bestätigst du selbst in Connect.)`,
      ctaLabel: "In Connect ansehen",
      route: "/(tabs)/discover",
      exec: { mode: "navigate" },
      priority: 36,
      autoExecutes: false,
    });
  }

  out.sort((a, b) => (b.priority !== a.priority ? b.priority - a.priority : a.id.localeCompare(b.id)));
  return out.map((p) => ({ ...p, notificationTime: KIND_NOTIFICATION_TIME[p.kind] }));
}

// ---------------------------------------------------------------- weekly rhythm
function focusForLoad(load: LoadDirective): { focus: string; pillar: PillarKey } {
  if (load === "build") return { focus: "Schlüsseleinheit", pillar: "move" };
  if (load === "reduce") return { focus: "Aktive Erholung", pillar: "recover" };
  return { focus: "Moderate Einheit", pillar: "move" };
}

function reasonForLoad(load: LoadDirective, offset: number): string {
  if (offset === 0) {
    return load === "build"
      ? "Bereitschaft hoch — heute ist Leistung freigegeben."
      : load === "reduce"
        ? "Erholung limitiert — Belastung heute bewusst zurücknehmen."
        : "Systeme in Balance — Qualität vor Maximallast.";
  }
  return load === "build"
    ? "Geplantes Leistungsfenster nach Erholungstagen."
    : load === "reduce"
      ? "Eingeplanter Erholungstag, um Belastung zu absorbieren."
      : "Moderater Reiz hält die Form ohne Überlastung.";
}

/**
 * Deterministic 7-day rhythm. Day 0 mirrors today's real load directive (the
 * truth from the current score). Days 1–6 follow a periodised pattern — never
 * two hard days back-to-back, at least two easy/recovery days — seeded by the
 * week's anchor date so it is stable across reloads.
 */
export function buildAutopilotWeek(
  day: DayMetrics,
  hist: DayMetrics[],
  score: ScoreResult,
  goal: string,
): AutopilotWeekDay[] {
  const plan = buildDailyOperatingPlan(day, hist, score, goal);
  const rng = mulberry32(hashStr(`${day.date}:autopilot-week`));

  // A balanced base rhythm; rotate its start deterministically per week so the
  // demo isn't always identical, while staying stable for a given date.
  const base: LoadDirective[] = ["build", "maintain", "reduce", "maintain", "build", "reduce", "maintain"];
  const rot = Math.floor(rng() * base.length);

  const days: AutopilotWeekDay[] = [];
  let prev: LoadDirective | null = null;
  for (let offset = 0; offset < 7; offset++) {
    let load: LoadDirective;
    if (offset === 0) {
      load = plan.load;
    } else {
      load = base[(offset + rot) % base.length];
      // Never schedule two build days back-to-back; soften to maintain.
      if (load === "build" && prev === "build") load = "maintain";
    }
    prev = load;

    const d = addDays(day.date, offset);
    const dateLabel =
      offset === 0
        ? "Heute"
        : `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()}. ${MONTHS[d.getUTCMonth()]}`;
    const { focus, pillar } = focusForLoad(load);
    days.push({
      offset,
      dayLabel: WEEKDAYS[d.getUTCDay()],
      dateLabel,
      focus,
      pillar,
      load,
      reason: reasonForLoad(load, offset),
    });
  }
  return days;
}

// ---------------------------------------------------------------- score impact
/**
 * Compare average Biological Score on days where the user confirmed at least
 * one Autopilot proposal vs. days with no confirmed suggestion (last 7 days).
 * Deterministic — reads only from the decision log and history, no LLM.
 */
export interface AutopilotImpact {
  deltaPts: number;     // avg score(followed) − avg score(ignored), rounded to 1 decimal
  followedDays: number; // days in last 7 with ≥1 confirmed proposal
  ignoredDays: number;  // days in last 7 with 0 confirmed proposals
  hasData: boolean;     // false when there isn't enough variance to compute
}

export function computeAutopilotImpact(
  decisions: AutopilotDecision[],
  history: DayMetrics[],
): AutopilotImpact {
  const last7 = history.slice(-7);
  if (last7.length < 2) {
    return { deltaPts: 0, followedDays: 0, ignoredDays: 0, hasData: false };
  }

  const confirmedDates = new Set(
    decisions.filter((d) => d.status === "confirmed").map((d) => d.date),
  );

  const followedScores: number[] = [];
  const ignoredScores: number[] = [];
  const histLen = history.length;

  last7.forEach((day, idx) => {
    // Use all history before this day for the baseline normalization.
    const prior = history.slice(0, histLen - 7 + idx);
    const s = computeScore(day, prior).total;
    if (confirmedDates.has(day.date)) {
      followedScores.push(s);
    } else {
      ignoredScores.push(s);
    }
  });

  if (followedScores.length === 0 || ignoredScores.length === 0) {
    return {
      deltaPts: 0,
      followedDays: followedScores.length,
      ignoredDays: ignoredScores.length,
      hasData: false,
    };
  }

  const avg = (arr: number[]) => arr.reduce((s, x) => s + x, 0) / arr.length;
  const deltaPts = Math.round((avg(followedScores) - avg(ignoredScores)) * 10) / 10;

  return {
    deltaPts,
    followedDays: followedScores.length,
    ignoredDays: ignoredScores.length,
    hasData: true,
  };
}

// ---------------------------------------------------------------- day-rollover guard
/**
 * Expire any proposals from a date before `today` that have no recorded
 * decision. Call this at day-rollover time while yesterday's proposals are
 * still available in memory.
 *
 * Returns a new decisions array with expired entries appended; if nothing
 * needs expiring, the original array reference is returned unchanged.
 */
export function expireStaleProposals(
  decisions: AutopilotDecision[],
  staleProposals: Pick<AutopilotProposal, "id" | "date" | "kind" | "title" | "pillar">[],
  today: string,
): AutopilotDecision[] {
  const decided = new Set(decisions.map((d) => d.proposalId));
  const toExpire = staleProposals.filter(
    (p) => p.date < today && !decided.has(p.id),
  );
  if (toExpire.length === 0) return decisions;
  const now = Date.now();
  return [
    ...decisions,
    ...toExpire.map((p) => ({
      id: `exp:${p.id}`,
      proposalId: p.id,
      date: p.date,
      kind: p.kind,
      title: p.title,
      reason: "Nicht vor Mitternacht bestätigt — automatisch abgelaufen.",
      pillar: p.pillar,
      status: "expired" as const,
      at: now,
    })),
  ];
}
