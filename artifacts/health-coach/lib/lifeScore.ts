// FoodLoop Life Score — the deterministic composite that frames the big 0–100
// value on Today / Score-Detail.
//
// It wraps the existing Biological Score (the 4 scientific pillars, computed by
// scoreEngine.ts) and adds three SUPPLEMENTARY, equally deterministic
// sub-scores derived ONLY from data the app already has:
//
//   • Consistency — check-in / action streaks + plan adherence + routine rate
//                   (from history goalAdherence / breathwork / steps + today's
//                    logged engagement).
//   • Social      — community embeddedness & participation + real bookings
//                   (from joined groups/buddies/challenges/events, kudos,
//                    bookings, and the ambient community reach).
//   • Lifestyle   — sleep rhythm, meal timing, wind-down quality & recovery
//                   behaviour (from sleepConsistency / mealTimingScore /
//                    sleepEfficiency / breathwork + mobility).
//
// Weighting keeps the scientific pillars DOMINANT: the 4 pillars contribute
// 80 % of the Life Score (their internal relative weighting is preserved), and
// the three sub-scores share the remaining 20 %. Everything is pure and
// deterministic given its inputs — the same history + signals always yields the
// same Life Score.
//
// History contract (see .agents/memory/pillar-engine-history-contract.md):
// `history` ALWAYS includes today as its last element. These engines never
// re-append today; means use trailing windows that include today, and streaks
// walk backwards from the last element.

import { clamp, categoryOf, computeScore } from "./scoreEngine";
import {
  DayMetrics,
  LifeComponentKey,
  LifeScoreComponent,
  LifeScoreResult,
  LifeScoreSignals,
  PillarKey,
  ScoreResult,
  SubScore,
  SubScoreFactor,
} from "./types";

// ---------- weighting ----------

/** Share of the Life Score carried by the 4 scientific pillars (dominant). */
export const PILLAR_SHARE = 0.8;

/** Internal relative weights of the pillars (mirror scoreEngine PILLAR_WEIGHTS). */
const PILLAR_RELATIVE: Record<PillarKey, number> = {
  recover: 0.35,
  move: 0.25,
  fuel: 0.25,
  mind: 0.15,
};

/** Supplementary sub-score weights (share of the whole Life Score). */
export const SUB_WEIGHTS: Record<"consistency" | "social" | "lifestyle", number> = {
  consistency: 0.08,
  lifestyle: 0.07,
  social: 0.05,
};

/** Effective weight each component carries in the composite (sums to 1.0). */
export const LIFE_COMPONENT_WEIGHTS: Record<LifeComponentKey, number> = {
  recover: PILLAR_RELATIVE.recover * PILLAR_SHARE, // 0.28
  move: PILLAR_RELATIVE.move * PILLAR_SHARE, // 0.20
  fuel: PILLAR_RELATIVE.fuel * PILLAR_SHARE, // 0.20
  mind: PILLAR_RELATIVE.mind * PILLAR_SHARE, // 0.12
  consistency: SUB_WEIGHTS.consistency, // 0.08
  social: SUB_WEIGHTS.social, // 0.05
  lifestyle: SUB_WEIGHTS.lifestyle, // 0.07
};

export const LIFE_COMPONENT_LABELS: Record<LifeComponentKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
  consistency: "Consistency",
  social: "Social",
  lifestyle: "Lifestyle",
};

const WINDOW = 14; // trailing days used for the sub-score means/streaks

// ---------- helpers ----------

function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}

/** Fraction (0-1) of days in `xs` that satisfy `pred`. */
function rate<T>(xs: T[], pred: (x: T) => boolean): number {
  if (xs.length === 0) return 0;
  return xs.filter(pred).length / xs.length;
}

/** Blend factors (each value 0-100, weights sum to 1) into a 0-100 score. */
function blend(factors: SubScoreFactor[]): number {
  const total = factors.reduce((s, f) => s + f.value * f.weight, 0);
  return Math.round(clamp(total));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

// ============================================================
// Consistency — "Zeigst du verlässlich auf?"
// ============================================================

export function computeConsistency(
  history: DayMetrics[],
  opts: { checkinToday?: boolean; loggedActionsToday?: number } = {},
): SubScore {
  const win = history.slice(-WINDOW);

  // 1) Plan-Treue: how well planned targets were met (goalAdherence is 0-100).
  const planValue = round1(clamp(mean(win.map((d) => d.goalAdherence))));

  // 2) Routine-Streak: share of days an active routine (breathwork) was done.
  const routineRate = rate(win, (d) => d.breathworkDone);
  const routineValue = round1(clamp(routineRate * 100));

  // 3) Aktivitäts-Regelmäßigkeit: share of days that cleared a movement bar.
  const activeRate = rate(win, (d) => d.steps >= 7000);
  const activeValue = round1(clamp(activeRate * 100));

  // 4) Aktueller Streak: consecutive days (ending today) that count as "engaged"
  //    — a met plan OR a cleared movement bar. Mapped against the window length.
  let streak = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const d = history[i];
    if (d.goalAdherence >= 60 || d.steps >= 7000) streak++;
    else break;
  }
  const streakValue = round1(clamp((Math.min(streak, WINDOW) / WINDOW) * 100));

  const factors: SubScoreFactor[] = [
    {
      key: "plan",
      label: "Plan-Treue",
      value: planValue,
      weight: 0.35,
      detail: `Ø Zielerreichung der letzten ${win.length} Tage: ${Math.round(planValue)} %.`,
    },
    {
      key: "routine",
      label: "Routine-Konstanz",
      value: routineValue,
      weight: 0.25,
      detail: `Aktive Routine an ${Math.round(routineRate * win.length)} von ${win.length} Tagen.`,
    },
    {
      key: "active",
      label: "Bewegungs-Regelmäßigkeit",
      value: activeValue,
      weight: 0.2,
      detail: `Bewegungsziel an ${Math.round(activeRate * win.length)} von ${win.length} Tagen erreicht.`,
    },
    {
      key: "streak",
      label: "Aktueller Streak",
      value: streakValue,
      weight: 0.2,
      detail: `${streak} ${streak === 1 ? "Tag" : "Tage"} in Folge dabei.`,
    },
  ];

  let score = blend(factors);

  // Today's live engagement gives a small, bounded lift (closing the daily loop).
  const checkinBonus = opts.checkinToday ? 4 : 0;
  const actionBonus = Math.min(8, (opts.loggedActionsToday ?? 0) * 2);
  score = Math.round(clamp(score + checkinBonus + actionBonus));

  return {
    key: "consistency",
    label: "Consistency",
    score,
    summary: consistencySummary(score, streak),
    factors,
  };
}

function consistencySummary(score: number, streak: number): string {
  if (score >= 80) return `Sehr verlässlich — ${streak} Tage Streak tragen dich.`;
  if (score >= 60) return "Gute Konstanz, ein paar Lücken bleiben.";
  if (score >= 40) return "Unregelmäßig — kleine tägliche Anker helfen.";
  return "Wenig Konstanz zuletzt — starte mit einer Mini-Routine.";
}

// ============================================================
// Social — "Wie eingebunden & aktiv bist du in der Community?"
// ============================================================

export function computeSocial(signals: LifeScoreSignals): SubScore {
  // Ambient embeddedness from the surrounding community (stable demo reach).
  const ambient = clamp(20 + signals.communityReach * 0.7, 0, 60);

  // 1) Verbindungen: groups joined + accountability buddies.
  const connections = signals.joinedGroups + signals.buddyConnections;
  const connectionsValue = round1(clamp(ambient * 0.7 + connections * 12));

  // 2) Teilnahme: challenges, event RSVPs and feed kudos.
  const participation =
    signals.joinedChallenges * 12 + signals.eventRSVPs * 10 + signals.likedPosts * 5;
  const participationValue = round1(clamp(ambient + participation));

  // 3) Buchungen: real-world partner sessions booked.
  const bookingValue = round1(clamp(20 + signals.bookings * 18));

  const factors: SubScoreFactor[] = [
    {
      key: "connections",
      label: "Verbindungen",
      value: connectionsValue,
      weight: 0.35,
      detail: `${signals.joinedGroups} Gruppen · ${signals.buddyConnections} Buddies in deinem Umfeld.`,
    },
    {
      key: "participation",
      label: "Teilnahme",
      value: participationValue,
      weight: 0.35,
      detail: `${signals.joinedChallenges} Challenges · ${signals.eventRSVPs} Events · ${signals.likedPosts} Kudos.`,
    },
    {
      key: "bookings",
      label: "Buchungen",
      value: bookingValue,
      weight: 0.3,
      detail: `${signals.bookings} gebuchte Partner-Sessions.`,
    },
  ];

  const score = blend(factors);
  return {
    key: "social",
    label: "Social",
    score,
    summary: socialSummary(score),
    factors,
  };
}

function socialSummary(score: number): string {
  if (score >= 80) return "Stark vernetzt — Community trägt deine Routine.";
  if (score >= 60) return "Gut eingebunden, aktiv dabei.";
  if (score >= 40) return "Teilweise dabei — eine Gruppe oder Buchung hebt es.";
  return "Kaum aktiv — eine Verbindung in der Community hilft.";
}

// ============================================================
// Lifestyle — "Tragen deine Alltags-Gewohnheiten dich?"
// ============================================================

export function computeLifestyle(history: DayMetrics[]): SubScore {
  const win = history.slice(-WINDOW);

  // 1) Schlafrhythmus: regularity of bed/wake timing (sleepConsistency 0-100).
  const rhythmValue = round1(clamp(mean(win.map((d) => d.sleepConsistency))));

  // 2) Meal-Timing: how well meals sit relative to sleep (mealTimingScore 0-100).
  const mealValue = round1(clamp(mean(win.map((d) => d.mealTimingScore))));

  // 3) Wind-Down: sleep efficiency as a proxy for evening down-regulation.
  const windDownValue = round1(clamp(mean(win.map((d) => d.sleepEfficiency))));

  // 4) Recovery-Verhalten: days with breathwork OR a mobility block.
  const recoveryRate = rate(
    win,
    (d) => d.breathworkDone || d.mobilityMinutes >= 10,
  );
  const recoveryValue = round1(clamp(recoveryRate * 100));

  const factors: SubScoreFactor[] = [
    {
      key: "rhythm",
      label: "Schlafrhythmus",
      value: rhythmValue,
      weight: 0.35,
      detail: `Ø Rhythmus-Konstanz ${Math.round(rhythmValue)} % über ${win.length} Tage.`,
    },
    {
      key: "meal_timing",
      label: "Meal-Timing",
      value: mealValue,
      weight: 0.3,
      detail: `Ø Meal-Timing-Score ${Math.round(mealValue)} %.`,
    },
    {
      key: "wind_down",
      label: "Wind-Down",
      value: windDownValue,
      weight: 0.2,
      detail: `Ø Schlafeffizienz ${Math.round(windDownValue)} % als Abend-Down-Regulation.`,
    },
    {
      key: "recovery_behaviour",
      label: "Recovery-Verhalten",
      value: recoveryValue,
      weight: 0.15,
      detail: `Atem-/Mobility-Routine an ${Math.round(recoveryRate * win.length)} von ${win.length} Tagen.`,
    },
  ];

  const score = blend(factors);
  return {
    key: "lifestyle",
    label: "Lifestyle",
    score,
    summary: lifestyleSummary(score),
    factors,
  };
}

function lifestyleSummary(score: number): string {
  if (score >= 80) return "Alltag stützt dich — Rhythmus & Timing sitzen.";
  if (score >= 60) return "Solide Gewohnheiten mit Feinschliff-Potenzial.";
  if (score >= 40) return "Rhythmus schwankt — ein fester Anker hilft.";
  return "Gewohnheiten unruhig — beginne mit konstanten Zeiten.";
}

// ============================================================
// Composite Life Score
// ============================================================

function composeTotal(
  bioTotal: number,
  consistency: number,
  social: number,
  lifestyle: number,
): number {
  const total =
    bioTotal * PILLAR_SHARE +
    consistency * SUB_WEIGHTS.consistency +
    social * SUB_WEIGHTS.social +
    lifestyle * SUB_WEIGHTS.lifestyle;
  return Math.round(clamp(total));
}

function buildComponents(
  bio: ScoreResult,
  consistency: SubScore,
  social: SubScore,
  lifestyle: SubScore,
): LifeScoreComponent[] {
  const pillarKeys: PillarKey[] = ["recover", "move", "fuel", "mind"];
  const rows: LifeScoreComponent[] = pillarKeys.map((k) => {
    const w = LIFE_COMPONENT_WEIGHTS[k];
    const s = bio.pillars[k].score;
    return {
      key: k,
      label: LIFE_COMPONENT_LABELS[k],
      kind: "pillar",
      score: Math.round(s),
      weight: w,
      contribution: round1(s * w),
    };
  });
  ([consistency, social, lifestyle] as SubScore[]).forEach((sub) => {
    const w = LIFE_COMPONENT_WEIGHTS[sub.key];
    rows.push({
      key: sub.key,
      label: sub.label,
      kind: "sub",
      score: Math.round(sub.score),
      weight: w,
      contribution: round1(sub.score * w),
    });
  });
  return rows;
}

/**
 * Compose the Life Score from an already-computed Biological Score (so it stays
 * consistent with the Score-to-Cart adjusted pillars shown elsewhere) plus the
 * three deterministic sub-scores. `history` must include today as its last
 * element. `prevTotal` is yesterday's Life Score total (for the trend delta).
 */
export function computeLifeScore(
  bio: ScoreResult,
  history: DayMetrics[],
  signals: LifeScoreSignals,
  prevTotal?: number | null,
): LifeScoreResult {
  const consistency = computeConsistency(history, {
    checkinToday: signals.checkinToday,
    loggedActionsToday: signals.loggedActionsToday,
  });
  const social = computeSocial(signals);
  const lifestyle = computeLifestyle(history);

  const total = composeTotal(
    bio.total,
    consistency.score,
    social.score,
    lifestyle.score,
  );

  const components = buildComponents(bio, consistency, social, lifestyle);
  const sorted = [...components].sort((a, b) => b.score - a.score);
  const topComponent = sorted[0] ?? null;
  const weakComponent = sorted[sorted.length - 1] ?? null;

  const deltaVsYesterday =
    prevTotal === undefined || prevTotal === null ? null : total - prevTotal;

  return {
    date: bio.date,
    total,
    category: categoryOf(total),
    bioTotal: bio.total,
    consistency,
    social,
    lifestyle,
    components,
    deltaVsYesterday,
    topComponent,
    weakComponent,
  };
}

/**
 * Deterministic per-day Life Score series for the trend chart. Recomputes each
 * day's Biological Score from its own prior window (matching buildScoreSeries)
 * and each day's sub-scores from the history up to and including that day.
 *
 * Runtime engagement (the social participation + today's check-in/actions) only
 * applies to the final day — historical days use the ambient community baseline
 * only, since per-day engagement isn't tracked. The pillars carry 80 %, so the
 * series tracks the genuine biological trend with the supplementary lift.
 */
export function buildLifeScoreSeries(
  history: DayMetrics[],
  signals: LifeScoreSignals,
  window: number,
): { date: string; total: number }[] {
  const series: { date: string; total: number }[] = [];
  const start = Math.max(0, history.length - window);
  const ambientSignals: LifeScoreSignals = {
    joinedGroups: 0,
    buddyConnections: 0,
    joinedChallenges: 0,
    eventRSVPs: 0,
    likedPosts: 0,
    bookings: 0,
    communityReach: signals.communityReach,
    checkinToday: false,
    loggedActionsToday: 0,
  };
  for (let i = start; i < history.length; i++) {
    const isLast = i === history.length - 1;
    const day = history[i];
    const prior = history.slice(0, i); // for the bio baseline
    const upto = history.slice(0, i + 1); // includes `day` as last (contract)
    const bio = computeScore(day, prior);
    const s = isLast ? signals : ambientSignals;
    const consistency = computeConsistency(
      upto,
      isLast
        ? { checkinToday: signals.checkinToday, loggedActionsToday: signals.loggedActionsToday }
        : {},
    );
    const social = computeSocial(s);
    const lifestyle = computeLifestyle(upto);
    series.push({
      date: day.date,
      total: composeTotal(bio.total, consistency.score, social.score, lifestyle.score),
    });
  }
  return series;
}

/**
 * Per-day sub-score series for sparklines in the Life Score trend chart.
 * Mirrors `buildLifeScoreSeries` but surfaces the three sub-score values
 * individually so the trend chart can render each as a separate sparkline.
 * Same history contract: `history` ends with today; `window` caps the output.
 */
export function buildSubScoreSeries(
  history: DayMetrics[],
  signals: LifeScoreSignals,
  window: number,
): { date: string; consistency: number; lifestyle: number; social: number }[] {
  const series: { date: string; consistency: number; lifestyle: number; social: number }[] = [];
  const start = Math.max(0, history.length - window);
  const ambientSignals: LifeScoreSignals = {
    joinedGroups: 0,
    buddyConnections: 0,
    joinedChallenges: 0,
    eventRSVPs: 0,
    likedPosts: 0,
    bookings: 0,
    communityReach: signals.communityReach,
    checkinToday: false,
    loggedActionsToday: 0,
  };
  for (let i = start; i < history.length; i++) {
    const isLast = i === history.length - 1;
    const day = history[i];
    const upto = history.slice(0, i + 1);
    const s = isLast ? signals : ambientSignals;
    const consistency = computeConsistency(
      upto,
      isLast
        ? { checkinToday: signals.checkinToday, loggedActionsToday: signals.loggedActionsToday }
        : {},
    );
    const social = computeSocial(s);
    const lifestyle = computeLifestyle(upto);
    series.push({
      date: day.date,
      consistency: consistency.score,
      lifestyle: lifestyle.score,
      social: social.score,
    });
  }
  return series;
}

/** Sum of nearby community members — the ambient social reach (stable demo). */
export function communityReachOf(
  groups: { communityMembers: number }[],
): number {
  return groups.reduce((s, g) => s + (g.communityMembers ?? 0), 0);
}

// ============================================================
// Weekly delta insight — deterministic human-readable sentences
// ============================================================

export interface WeeklyInsight {
  /** 2–3 sentences explaining what moved in the last 7 days. */
  sentences: string[];
  /** The sub-score that changed the most (absolute delta). */
  topMover: "consistency" | "lifestyle" | "social" | null;
  /** Signed delta of the topMover (positive = improved). */
  topDelta: number;
}

/**
 * Derive 2–3 German sentences explaining which sub-score moved the most
 * over the last 7 days and WHY, using the factor detail from the current
 * SubScore objects. Purely deterministic — no LLM, no API calls.
 *
 * `subScoreSeries` must end with today (history contract). Requires at
 * least 2 data points; returns an empty insight for shorter series.
 */
export function buildWeeklyInsight(
  subScoreSeries: { date: string; consistency: number; lifestyle: number; social: number }[],
  consistency: SubScore,
  social: SubScore,
  lifestyle: SubScore,
): WeeklyInsight {
  const empty: WeeklyInsight = { sentences: [], topMover: null, topDelta: 0 };
  if (subScoreSeries.length < 2) return empty;

  // Last 7 data points (or fewer if history is short).
  const week = subScoreSeries.slice(-7);
  const first = week[0];
  const last = week[week.length - 1];

  const deltas: { key: "consistency" | "lifestyle" | "social"; delta: number }[] = [
    { key: "consistency", delta: last.consistency - first.consistency },
    { key: "lifestyle", delta: last.lifestyle - first.lifestyle },
    { key: "social", delta: last.social - first.social },
  ];

  // Sort by absolute magnitude — biggest mover first.
  const sorted = [...deltas].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  const scoreMap: Record<string, SubScore> = { consistency, lifestyle, social };

  const sentences: string[] = [];

  for (const entry of sorted.slice(0, 3)) {
    const sub = scoreMap[entry.key];
    const d = Math.round(entry.delta);
    const current = Math.round(
      entry.key === "consistency"
        ? last.consistency
        : entry.key === "lifestyle"
          ? last.lifestyle
          : last.social,
    );
    const daysInWindow = week.length;

    if (Math.abs(d) < 1) {
      // Stable — cite the strongest factor as the anchor holding the score.
      const anchor = sub.factors.reduce((best, f) =>
        f.value > best.value ? f : best,
      );
      sentences.push(
        `${sub.label} ist diese Woche stabil bei ${current} geblieben — ${anchor.label} hält das Niveau.`,
      );
      continue;
    }

    const improved = d > 0;
    const direction = improved ? "gestiegen" : "gesunken";
    const sign = improved ? "+" : "";

    // Pick the factor most likely responsible for the delta:
    // - score rose  → cite the highest-value factor (the lever that pulled it up)
    // - score fell  → cite the lowest-value factor (the drag pulling it down)
    // Both choices are directionally consistent with the reported delta.
    const topFactor = improved
      ? sub.factors.reduce((best, f) => (f.value > best.value ? f : best))
      : sub.factors.reduce((best, f) => (f.value < best.value ? f : best));

    // Generate a sentence that references the factor's detail string.
    let sentence = `${sub.label} ist in den letzten ${daysInWindow} Tagen um ${sign}${d} ${direction} (jetzt ${current}) — ${topFactor.detail}`;
    // Ensure it ends with a period.
    if (!sentence.endsWith(".")) sentence += ".";
    sentences.push(sentence);
  }

  const top = sorted[0];
  return {
    sentences,
    topMover: top ? top.key : null,
    topDelta: top ? Math.round(top.delta) : 0,
  };
}
