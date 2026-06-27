// FoodLoop core domain types.

export type PillarKey = "recover" | "move" | "fuel" | "mind";

export type MetricDirection =
  | "higher_is_better"
  | "lower_is_better"
  | "target_range";

/** Raw daily metrics — the demo "Health Graph" inputs for one day. */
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
  // Mind
  stress: number; // 1-5 (higher = worse)
  mood: number; // 1-5
  focus: number; // 1-5
  breathworkDone: boolean;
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
}

export type ScoreCategory = "Low" | "Caution" | "Balanced" | "Strong" | "Peak";

export interface ScoreResult {
  date: string;
  total: number; // 0-100
  category: ScoreCategory;
  confidence: number; // 0-1
  pillars: Record<PillarKey, PillarResult>;
  drivers: ScoreDriver[];
}

export interface UserProfile {
  displayName: string;
  primaryGoal: string; // Energy | Performance | Weight | Recovery | Longevity | Stress
  trainingLevel: string; // Einsteiger | Fortgeschritten | Athlet
  dietaryStyle: string;
  city: string;
  activities: string[];
}

export interface ConsentBlock {
  id: string; // A-G
  title: string;
  purpose: string;
  enabled: boolean;
}

export interface DataSource {
  id: string;
  name: string;
  sf: string; // sf symbol
  connected: boolean;
  reliability: number; // 0-1
  lastSync?: string;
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
  | "connect";

export interface Recommendation {
  id: string;
  type: RecommendationType;
  title: string;
  reason: string;
  action: string;
  pillar: PillarKey;
  confidence: number;
  priority: number;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  evidenceTier: "Stark" | "Moderat" | "Aufkommend";
  reason: string;
  pillar: PillarKey;
  trigger: string;
}

export interface PartnerLocation {
  id: string;
  name: string;
  category: string; // Mobility, Yoga, Physio, Run Club, Performance Gym, Breathwork
  pillar: PillarKey;
  quality: number; // 0-5
  distanceKm: number;
  slots: string[]; // demo time slots
  matchToday: boolean;
}

export interface CoachMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
}

export interface AuditEntry {
  id: string;
  date: string;
  event: string;
}

export interface GoalOption {
  id: string;
  label: string;
  detail: string;
  icon: string; // Feather icon
}

export interface CommunityPost {
  id: string;
  author: string;
  initial: string;
  accent: PillarKey;
  timeAgo: string;
  text: string;
  metric: string; // relative progress only — never absolute health data
  kudos: number;
}

export interface Challenge {
  id: string;
  title: string;
  detail: string;
  pillar: PillarKey;
  participants: number;
  daysLeft: number;
  progress: number; // 0-100
}

export interface InvestorMetric {
  label: string;
  value: string;
  delta: string;
  positive: boolean;
  icon: string;
}

export interface PipelineStage {
  label: string;
  count: number;
  color: string;
}
