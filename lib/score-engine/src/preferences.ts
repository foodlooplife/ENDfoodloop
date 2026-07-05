// FoodLoop preference profile — a deterministic, per-user re-weighting of how
// well a recommendation fits the user. It NEVER touches the Biological Score;
// it only feeds `preferenceFit` inside buildRecommendations. Absent inputs yield
// an empty profile (all multipliers neutral), which keeps the engine output
// identical to the unweighted baseline.

import {
  PillarKey,
  PreferenceFeedbackCounts,
  PreferenceProfile,
  RecommendationEffort,
} from "./types";

// Rank-weighted pillar boosts: the user's top goal pillar gets the strongest
// lift, lower-ranked ones progressively less. Pillars the user did not
// prioritise stay neutral (no entry -> multiplier 1).
const PILLAR_BOOSTS = [1.15, 1.08, 1.03];

/**
 * Build a deterministic preference profile from the user's prioritised goal
 * pillars and (optionally) aggregate recommendation feedback.
 *
 * @param goalPillars Pillars the user prioritised, highest priority first.
 *                    Duplicates keep their earliest (highest) rank.
 * @param feedback    Aggregate feedback counts across recommendations.
 */
export function buildPreferenceProfile(input: {
  goalPillars?: PillarKey[];
  feedback?: PreferenceFeedbackCounts;
}): PreferenceProfile {
  const pillarFit: Partial<Record<PillarKey, number>> = {};
  const goalPillars = input.goalPillars ?? [];
  let rank = 0;
  for (const p of goalPillars) {
    if (p in pillarFit) continue; // keep highest rank for duplicates
    pillarFit[p] = PILLAR_BOOSTS[rank] ?? 1.0;
    rank += 1;
  }

  const effortFit: Partial<Record<RecommendationEffort, number>> = {};
  const fb = input.feedback;
  if (fb) {
    // Repeatedly "too hard" -> the user prefers lower-effort interventions.
    if (fb.tooHard >= 2) {
      effortFit.hoch = 0.7;
      effortFit.mittel = 0.85;
    }
    // Repeatedly "too easy" -> gently dampen the lowest-effort tier so more
    // substantial actions can surface.
    if (fb.tooEasy >= 2) {
      effortFit.gering = 0.85;
    }
  }

  return { pillarFit, effortFit };
}
