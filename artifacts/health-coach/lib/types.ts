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

export type PartnerCategory =
  | "Yoga"
  | "Fitness"
  | "Pilates"
  | "Recovery"
  | "Laufen"
  | "Calisthenics";

export const PARTNER_CATEGORIES: PartnerCategory[] = [
  "Yoga",
  "Fitness",
  "Pilates",
  "Recovery",
  "Laufen",
  "Calisthenics",
];

export interface PartnerSession {
  id: string;
  dayOffset: number; // 0 = heute, 1 = morgen, 2 = übermorgen
  time: string; // "18:30"
  durationMin: number;
  spotsLeft: number;
  title: string;
  description: string; // session-specific
  intensity: "Sanft" | "Moderat" | "Intensiv";
}

export interface PartnerLocation {
  id: string;
  name: string;
  category: PartnerCategory;
  pillar: PillarKey;
  quality: number; // 0-5
  distanceKm: number;
  city: string;
  address: string;
  bio: string;
  priceEuro: number;
  icon: string; // Feather icon name
  matchToday: boolean;
  sessions: PartnerSession[];
}

/** A confirmed (demo) booking. */
export interface Booking {
  id: string;
  partnerId: string;
  partner: string;
  category: string;
  sessionId: string;
  sessionTitle: string;
  time: string;
  dateISO: string; // the session date
  createdAt: number;
  rated: boolean;
}

/** Result of a completed session rating one-pager. */
export interface SessionRating {
  bookingId: string;
  partnerId: string;
  overall: number; // 1 Nicht gut · 2 Okay · 3 Gut · 4 Fantastisch
  intensity?: string;
  bodyAfter?: string;
  improvements?: string[];
  comment?: string;
  createdAt: number;
}

/** A user-submitted "recommend a partner" entry. */
export interface PartnerSuggestion {
  id: string;
  name: string;
  location: string;
  category: string;
  contact?: string;
  createdAt: number;
}

/** "Diese Empfehlung passt nicht" feedback that tunes Loop-Match. */
export interface MatchFeedback {
  id: string;
  partnerId: string;
  reasons: string[];
  comment?: string;
  createdAt: number;
}

/** One explainable data point inside a Loop-Match block. */
export interface LoopFactor {
  id: string;
  icon: string;
  title: string;
  status: "positive" | "neutral";
  statusLabel: string;
  detail: string;
}

/** An inline action attached to a Coach reply. */
export interface CoachChip {
  id: string;
  label: string;
  icon: string; // Feather icon
  kind: "ask" | "route"; // ask = send as a question, route = navigate
  value: string; // question text (ask) or href (route)
}

export interface CoachMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
  chips?: CoachChip[];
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

/** A logged meal (Foto-AI demo) — adds to today's fuel and recomputes the score. */
export interface LoggedMeal {
  id: string;
  date: string; // YYYY-MM-DD the meal applies to (gates day rollover)
  name: string;
  protein: number; // g
  fiber: number; // g
  calories: number; // kcal
  at: number; // timestamp
}

/** 15-second subjective morning check-in — feeds the deterministic score. */
export interface DailyCheckin {
  date: string; // YYYY-MM-DD the check-in applies to (gates day rollover)
  recovery: number; // 1-5 (higher = better)
  soreness: number; // 1-5 (higher = worse)
  stress: number; // 1-5 (higher = worse)
  mood: number; // 1-5 (higher = better)
  focus: number; // 1-5 (higher = better)
  breathwork: boolean;
  at: number; // timestamp
}

export type WalletEntryType = "credit" | "debit" | "hold" | "reversal";

export interface WalletEntry {
  id: string;
  type: WalletEntryType;
  amountCents: number; // signed by type in the ledger view
  source: string;
  description: string;
  date: string; // YYYY-MM-DD
  relatedBooking?: string;
}

/** Aggregated, anonymized corporate cohort. avgScore is null when members < minN. */
export interface CorporateCohort {
  id: string;
  label: string;
  members: number;
  avgScore: number | null;
  recover: number | null;
  move: number | null;
  fuel: number | null;
  mind: number | null;
  trend: number; // signed pp change vs last period
}

export interface CorporateOrg {
  name: string;
  totalSeats: number;
  activeSeats: number;
  minN: number; // anonymization threshold (default 10)
  participation: number; // 0-100
  avgScore: number;
  scoreTrend: number; // signed pp
  cohorts: CorporateCohort[];
}
