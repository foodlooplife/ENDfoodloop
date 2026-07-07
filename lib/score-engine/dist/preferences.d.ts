import { PillarKey, PreferenceFeedbackCounts, PreferenceProfile } from "./types";
/**
 * Build a deterministic preference profile from the user's prioritised goal
 * pillars and (optionally) aggregate recommendation feedback.
 *
 * @param goalPillars Pillars the user prioritised, highest priority first.
 *                    Duplicates keep their earliest (highest) rank.
 * @param feedback    Aggregate feedback counts across recommendations.
 */
export declare function buildPreferenceProfile(input: {
    goalPillars?: PillarKey[];
    feedback?: PreferenceFeedbackCounts;
}): PreferenceProfile;
//# sourceMappingURL=preferences.d.ts.map