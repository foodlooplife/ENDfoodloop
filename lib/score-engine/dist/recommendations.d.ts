import { PlanAction, PreferenceProfile, Recommendation, ScoreResult } from "./types";
export declare function buildRecommendations(score: ScoreResult, prefs?: PreferenceProfile): Recommendation[];
/** Build the daily plan timeline from the score state. */
export declare function buildDailyPlan(score: ScoreResult): PlanAction[];
//# sourceMappingURL=recommendations.d.ts.map