// Deterministic "initial focus" derivation for the short onboarding.
//
// Combines the user's life context + self-reported problems + prioritised
// goals into a single starting focus (pillar, headline text, first action,
// confidence). Pure and deterministic — no LLM, no randomness. This is
// CONTEXT/WEIGHTING only: it never recomputes or forks the Biological Score
// (lib/scoreEngine.ts remains the sole source of truth for the score).

import { goalOptions, goalPillar } from "./demoData";
import type { DailyPatternId, GoalPriority, LifeContextId, PillarKey, ProblemTag } from "./types";

/** Maps a self-reported problem tag to the pillar it most directly loads. */
export function problemPillar(problem: ProblemTag): PillarKey | null {
  switch (problem) {
    case "sleep":
      return "recover";
    case "energy":
      return "recover";
    case "nutrition":
      return "fuel";
    case "stress":
      return "mind";
    case "motivation":
    case "consistency":
      return "mind";
    case "time":
      return null; // logistical constraint, not tied to one pillar
    default:
      return null;
  }
}

/**
 * Ordered, deduped list of pillars implied by the reported problems.
 * Order follows the order problems were selected (first tap = strongest
 * signal), matching how `buildPreferenceProfile` treats first-seen pillars
 * as the highest-weighted ones.
 */
export function problemPillars(problems: ProblemTag[]): PillarKey[] {
  const out: PillarKey[] = [];
  for (const p of problems) {
    const pillar = problemPillar(p);
    if (pillar && !out.includes(pillar)) out.push(pillar);
  }
  return out;
}

/**
 * Maps the life-situation bucket to the pillar it most directly loads —
 * e.g. shift work erodes recovery, an active lifestyle centers on movement.
 * Lowest-priority signal (goal > problems > life situation), used only when
 * neither goal nor problems point to a pillar, and as a confidence tie-break.
 */
export function lifeContextPillar(context: LifeContextId): PillarKey | null {
  switch (context) {
    case "shift_worker":
      return "recover";
    case "athlete":
      return "move";
    case "office":
      return "move";
    case "parent":
    case "student":
      return "mind";
    default:
      return null;
  }
}

/** Maps the daily-rhythm bucket to the pillar it most directly loads. */
export function dailyPatternPillar(pattern: DailyPatternId): PillarKey | null {
  switch (pattern) {
    case "irregular":
    case "night_owl":
      return "recover";
    default:
      return null;
  }
}

/**
 * Ordered, deduped list of pillars implied by the life-situation answers
 * (context bucket, then daily-rhythm bucket). Same first-seen-wins ordering
 * as `problemPillars`.
 */
export function lifeSituationPillars(input: {
  lifeContext: LifeContextId;
  dailyPattern: DailyPatternId;
}): PillarKey[] {
  const out: PillarKey[] = [];
  const fromContext = lifeContextPillar(input.lifeContext);
  if (fromContext) out.push(fromContext);
  const fromPattern = dailyPatternPillar(input.dailyPattern);
  if (fromPattern && !out.includes(fromPattern)) out.push(fromPattern);
  return out;
}

const LIFE_CONTEXT_NOTE: Record<LifeContextId, string> = {
  student: "mit deinem unregelmäßigen Studien-Alltag",
  parent: "auch mit wenig planbarer Zeit",
  shift_worker: "trotz wechselnder Schichten",
  office: "gut in deinen Büroalltag integriert",
  athlete: "abgestimmt auf dein Training",
  other: "passend zu deinem Alltag",
};

const PILLAR_LABEL: Record<PillarKey, string> = {
  recover: "Recovery",
  move: "Bewegung",
  fuel: "Fuel",
  mind: "Mind",
};

const PILLAR_ACTION: Record<PillarKey, string> = {
  recover: "Wir starten mit deinem Schlaf- & Erholungsfenster.",
  move: "Wir starten mit einem realistischen Bewegungsziel für deinen Alltag.",
  fuel: "Wir starten mit einer einfachen, machbaren Ernährungsroutine.",
  mind: "Wir starten mit einer kurzen täglichen Mind-Übung.",
};

export interface InitialFocus {
  /** The pillar the first days of recommendations will lean towards. */
  pillar: PillarKey;
  /** Headline shown on the closing "first loop" summary screen. */
  focusText: string;
  /** The concrete first action suggested on the summary screen. */
  focusAction: string;
  /** 0-1 confidence: higher when goal + problems agree on the same pillar. */
  confidence: number;
}

/**
 * Deterministically derives the starting focus from life context, reported
 * problems, and prioritised goals. Goal signal takes priority (it's an
 * explicit intent); problems refine/confirm it. Never touches the score.
 */
export function computeInitialFocus(input: {
  lifeContext: LifeContextId;
  dailyPattern: DailyPatternId;
  problems: ProblemTag[];
  goalPriorities: GoalPriority[];
}): InitialFocus {
  const topGoal = [...input.goalPriorities].sort((a, b) => a.rank - b.rank)[0];
  const goalPillarKey = topGoal ? goalPillar(topGoal.goalId) : null;
  const problemPillarList = problemPillars(input.problems);
  const situationPillarList = lifeSituationPillars(input);

  const pillar: PillarKey =
    goalPillarKey ?? problemPillarList[0] ?? situationPillarList[0] ?? "recover";
  const agrees = goalPillarKey != null && problemPillarList.includes(goalPillarKey);
  const situationAgrees = situationPillarList.includes(pillar);
  let confidence = agrees ? 0.9 : problemPillarList.length > 0 || goalPillarKey ? 0.7 : 0.5;
  // The life situation (context + rhythm) is a lower-priority signal than an
  // explicit goal or a reported problem, but when it independently points to
  // the same pillar we already picked, that's additional corroborating
  // evidence — nudge confidence up (capped at 1).
  if (situationAgrees) confidence = Math.min(1, confidence + 0.05);

  const goalLabel = goalOptions.find((g) => g.id === topGoal?.goalId)?.label;
  const contextNote = LIFE_CONTEXT_NOTE[input.lifeContext];
  const pillarLabel = PILLAR_LABEL[pillar];

  const focusText = goalLabel
    ? `Dein Fokus: ${pillarLabel} — ${goalLabel}, ${contextNote}.`
    : `Dein Fokus: ${pillarLabel}, ${contextNote}.`;

  return {
    pillar,
    focusText,
    focusAction: PILLAR_ACTION[pillar],
    confidence,
  };
}
