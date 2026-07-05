// FoodLoop Recommendation Engine — now shared via @workspace/score-engine so the
// app and the api-server build the same deterministic recommendations.
export {
  buildRecommendations,
  buildDailyPlan,
  buildPreferenceProfile,
} from "@workspace/score-engine";
