// FoodLoop scoring domain types — shared by the app and the api-server so both
// run the IDENTICAL deterministic Biological Score computation (no drift).

export type PillarKey = "recover" | "move" | "fuel" | "mind";

export type MetricDirection =
  | "higher_is_better"
  | "lower_is_better"
  | "target_range";

/** Raw daily metrics — the normalized "Health Graph" inputs for one day. */
export interface DayMetrics {
  date: string; // YYYY-MM-DD
  // Recover
  hrv: number; // RMSSD ms
  restingHR: number; // bpm
  sleepDuration: number; // minutes
  sleepEfficiency: number; // %
  sleepConsistency: number; // 0-100 (derived from bedtime variance)
  subjectiveRecovery: number; // 1-5
  // Move
  steps: number;
  activeMinutes: number;
  trainingLoad: number; // session load (TSS-like), 0-220
  mobilityMinutes: number;
  soreness: number; // 1-5 (higher = worse)
  goalAdherence: number; // 0-100
  // Fuel
  protein: number; // g
  proteinTarget: number; // g
  fiber: number; // g
  hydration: number; // liters
  calories: number; // kcal
  calorieTarget: number; // kcal
  mealTimingScore: number; // 0-100 (last meal vs bedtime)
  supplementAdherence: number; // 0-1
  weightKg?: number; // body weight (optional; powers adaptive-TDEE / metabolism fingerprint, never used by the score)
  // Mind
  stress: number; // 1-5 (higher = worse)
  mood: number; // 1-5
  focus: number; // 1-5
  breathworkDone: boolean;
  // Optional extended check-in dimensions (1-5). Undefined = no effect, so older
  // persisted check-ins and all generated history stay score-stable.
  energy?: number; // 1-5 (higher = better) — feeds Move + Fuel
  anxiety?: number; // 1-5 (higher = worse) — feeds Mind, mirrors stress
  sleepQuality?: number; // 1-5 (higher = better) — feeds Recover, complements subjectiveRecovery
}

export interface MetricBreakdown {
  key: string;
  label: string;
  pillar: PillarKey;
  weight: number; // share within its pillar (0-1)
  rawValue: number;
  displayValue: string;
  baselineMean?: number;
  z?: number;
  direction: MetricDirection;
  score: number; // 0-100
  explanation: string;
}

export interface ScoreDriver {
  direction: "positive" | "negative";
  pillar: PillarKey;
  metricKey: string;
  impact: number; // signed contribution
  title: string;
  explanation: string;
  recommendedAction?: string;
}

export interface PillarResult {
  key: PillarKey;
  score: number; // 0-100
  metrics: MetricBreakdown[];
  /**
   * Data-quality confidence for this pillar alone (0-1): completeness of the
   * required raw signals × source reliability × baseline stability (history
   * length). Below 0.4 the pillar is flagged `dataIncomplete` and its weight
   * in the total is halved (see `dynamicPillarWeights`).
   */
  confidence: number;
  /** True when `confidence < 0.4` — surface "Datenlage unvollständig" in UI. */
  dataIncomplete: boolean;
  /** Effective share (0-1) this pillar actually contributed to `total`, after
   * confidence-based dynamic reweighting. Sums to 1 across all four pillars. */
  weight: number;
}

export type ScoreCategory = "Low" | "Caution" | "Balanced" | "Strong" | "Peak";

/**
 * Result of the Kap. 9 safety layer: hard caps/penalties applied on top of
 * the weighted pillar sum, plus flags consumed by the recommendation
 * guardrails (Kap. 11.3) so unsafe intensity/diet suggestions never surface.
 */
export interface ScoreSafetyInfo {
  /** Recover < 35 caps the total Biological Score at 70. */
  biologicalScoreCapped: boolean;
  cappedAt: number | null;
  /** Recover < 45 + high Move load (ACWR > 1.3): 5-15pt penalty applied. */
  recoverMovePenaltyApplied: number;
  /** Blocks/downgrades high-intensity Move recommendations. */
  moveIntenseBlocked: boolean;
  /** When set, Move recommendations must stay within Zone 1/2. */
  moveCapZone: "zone1_2" | null;
  /** 7-day sleep debt > 5h: raises Recover's urgency in the recommendation ranking. */
  recoverPriorityBoost: boolean;
  /** Human-readable audit trail of which safety rules fired. */
  notes: string[];
}

/**
 * One entry of the cross-pillar rulebook (Kap. 10): a named
 * Beobachtung -> Hypothese -> Effekt -> Empfehlung chain linking signals
 * across pillars that no single-pillar engine would otherwise surface.
 */
export interface CrossPillarSignal {
  id: string;
  /** Beobachtung: the factual, data-grounded observation. */
  observation: string;
  /** Hypothese: the plausible (non-diagnostic) explanation. */
  hypothesis: string;
  /** Pillars this signal's effect/recommendation is scoped to. */
  pillarsAffected: PillarKey[];
  /** Effekt: what this implies for planning/scoring. */
  effect: string;
  /** Empfehlung: the concrete next step. */
  recommendation: string;
}

/**
 * A deterministic per-user preference profile. It only re-weights how well a
 * recommendation fits the user (its `preferenceFit`); it never changes the
 * Biological Score. All multipliers are relative to a neutral 1.0 — an empty
 * profile leaves recommendations exactly as the unweighted engine produces them.
 */
export interface PreferenceProfile {
  /** Multiplier per pillar (>1 boosts, <1 dampens) from the user's goals. */
  pillarFit: Partial<Record<PillarKey, number>>;
  /** Multiplier per effort tier, down-weighting repeatedly-rejected tiers. */
  effortFit: Partial<Record<RecommendationEffort, number>>;
}

/** Aggregate recommendation-feedback counts used to shape a PreferenceProfile. */
export interface PreferenceFeedbackCounts {
  tooHard: number;
  tooEasy: number;
  helpful: number;
  notHelpful: number;
}

export interface ScoreResult {
  date: string;
  total: number; // 0-100
  category: ScoreCategory;
  confidence: number; // 0-1
  pillars: Record<PillarKey, PillarResult>;
  drivers: ScoreDriver[];
  /** Single strongest positive driver, or null if none qualify. */
  topDriver: ScoreDriver | null;
  /** Single strongest negative driver, or null if none qualify. */
  topBlocker: ScoreDriver | null;
  /** One concrete, concise next action derived from topBlocker (or a
   * maintenance nudge when nothing is blocking). Always non-empty. */
  bestNextAction: string;
  safety: ScoreSafetyInfo;
  crossPillarSignals: CrossPillarSignal[];
}

export interface PlanAction {
  id: string;
  slot: "Morgen" | "Mittag" | "Nachmittag" | "Abend";
  title: string;
  detail: string;
  pillar: PillarKey;
  done: boolean;
}

export type RecommendationType =
  | "recover"
  | "fuel"
  | "move"
  | "mind"
  | "shop"
  | "connect"
  | "rehab";

/**
 * Kap. 11.2 recommendation kinds — the "shape" of the intervention, distinct
 * from `type` (which pillar/surface it belongs to).
 */
export type RecommendationKind =
  | "daily_action"
  | "plan_adjustment"
  | "recovery_protocol"
  | "fuel_protocol"
  | "mind_protocol"
  | "education_bite"
  | "community_accountability"
  | "medical_referral";

export type RecommendationEffort = "gering" | "mittel" | "hoch";

/** Kap. 11 recommendation-utility factors, kept for transparency/debugging. */
export interface RecommendationUtility {
  impact: number; // 0-1, magnitude of the underlying driver
  urgency: number; // 0-1, how time-sensitive acting on it is
  feasibility: number; // 0-1, how realistic it is to do today
  safety: number; // 0-1, 0 = guardrail-blocked
  confidence: number; // 0-1, data confidence backing the suggestion
  preferenceFit: number; // 0-1, fit with known user preferences/goals
  friction: number; // 0-1, subtracted — cost/effort of following through
  /** impact*urgency*feasibility*safety*confidence*preferenceFit - friction */
  score: number;
}

export interface Recommendation {
  id: string;
  type: RecommendationType;
  /** Kap. 11.2 category of intervention. */
  kind: RecommendationKind;
  title: string;
  reason: string;
  action: string;
  pillar: PillarKey;
  confidence: number;
  /** Kept for backward compatibility with DB persistence; equals `utility.score`. */
  priority: number;
  // ---- Kap 11.1 full action-card fields ----
  /** "Warum jetzt" — why this matters today specifically. */
  whyNow: string;
  /** "Was genau" — the concrete instruction. */
  whatExactly: string;
  /** "Aufwand" — effort tier. */
  effort: RecommendationEffort;
  /** "Erwarteter Effekt" — what changes if followed. */
  expectedEffect: string;
  /** "Feedback-Optionen" — quick-reply options the user can give back. */
  feedbackOptions: string[];
  /** "Datenkonfidenz" — data confidence backing this specific suggestion (0-1). */
  dataConfidence: number;
  utility: RecommendationUtility;
  /** Required disclaimer text whenever the suggestion touches supplements. */
  supplementDisclaimer?: string;
}
