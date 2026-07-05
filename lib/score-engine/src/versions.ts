// Kap. 12.1 — Modell-/Policy-Versionierung.
//
// Every persisted Score and Recommendation snapshot carries these six version
// fields so a later change in the pipeline can be told apart from a change in
// the underlying data: "did the score change because the user's data changed,
// or because we shipped a different model/policy?"
//
// For the MVP these are simple deploy-time constants (no model registry). Bump
// the relevant constant whenever its stage changes in a way that could shift
// output for the SAME input data:
//   - connectorVersion            wearable/import connector mapping (summaryToDayMetrics)
//   - qualityModelVersion         data-quality/confidence scoring (pillar confidence)
//   - featureVersion              derived feature set feeding the engine (DayMetrics shape)
//   - scoreModelVersion           the Biological Score formula itself (scoreEngine.ts)
//   - recommendationPolicyVersion the recommendation utility/guardrail policy (recommendations.ts)
//   - coachPromptVersion          the Coach system prompt used to explain scores/recs
export interface ModelVersions {
  connectorVersion: string;
  qualityModelVersion: string;
  featureVersion: string;
  scoreModelVersion: string;
  recommendationPolicyVersion: string;
  coachPromptVersion: string;
}

export const CURRENT_MODEL_VERSIONS: ModelVersions = {
  connectorVersion: "connector@1.0.0",
  qualityModelVersion: "quality@1.0.0",
  featureVersion: "features@1.0.0",
  scoreModelVersion: "score-engine@2.0.0",
  recommendationPolicyVersion: "recommendation-policy@1.0.0",
  coachPromptVersion: "coach-prompt@1.0.0",
};
