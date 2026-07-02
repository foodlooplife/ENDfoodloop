// FoodLoop core domain types.
//
// The deterministic scoring types (DayMetrics, the pillar/score result shapes,
// and the recommendation shapes) live in the shared @workspace/score-engine lib
// so the app and the api-server compute the IDENTICAL Biological Score. They are
// re-exported here so existing `@/lib/types` imports keep working unchanged.

export type {
  PillarKey,
  MetricDirection,
  DayMetrics,
  MetricBreakdown,
  ScoreDriver,
  PillarResult,
  ScoreCategory,
  ScoreResult,
  PlanAction,
  RecommendationType,
  Recommendation,
} from "@workspace/score-engine";

import type {
  PillarKey,
  ScoreCategory,
} from "@workspace/score-engine";

// ============================================================
// FoodLoop Life Score
// ------------------------------------------------------------
// The Life Score wraps the deterministic Biological Score (the 4 scientific
// pillars) and adds three SUPPLEMENTARY, equally deterministic sub-scores —
// Consistency, Social and Lifestyle — derived only from existing demo data
// (history metrics + logged engagement). The pillars stay dominant (80 % of the
// composite); the three sub-scores add the remaining 20 %. No invented metrics.
// ============================================================

/** The three supplementary sub-score keys. */
export type SubScoreKey = "consistency" | "social" | "lifestyle";

/** Any weighted component of the Life Score (a pillar or a sub-score). */
export type LifeComponentKey = PillarKey | SubScoreKey;

/** A single transparent factor inside a sub-score (the "why"). */
export interface SubScoreFactor {
  key: string;
  label: string;
  value: number; // 0-100 normalized contribution
  weight: number; // share within the sub-score (sums to 1)
  detail: string; // human-readable derivation
}

/** A deterministic supplementary sub-score (0-100) with its factor breakdown. */
export interface SubScore {
  key: SubScoreKey;
  label: string;
  score: number; // 0-100
  summary: string; // one-line interpretation
  factors: SubScoreFactor[];
}

/** A weighted component row of the Life Score (pillar or sub-score). */
export interface LifeScoreComponent {
  key: LifeComponentKey;
  label: string;
  kind: "pillar" | "sub";
  score: number; // 0-100
  weight: number; // share of the Life Score (0-1, all components sum to 1)
  contribution: number; // score * weight (points it adds to the total)
}

/** Runtime engagement signals feeding the Social and Consistency sub-scores. */
export interface LifeScoreSignals {
  // social / community
  joinedGroups: number;
  buddyConnections: number;
  joinedChallenges: number;
  eventRSVPs: number;
  likedPosts: number;
  bookings: number; // total partner bookings (active + past)
  communityReach: number; // ambient: nearby community members (stable demo)
  // consistency engagement (today)
  checkinToday: boolean;
  loggedActionsToday: number; // meals / sessions / protocols logged today
}

/** The composite Life Score: dominant pillars + supplementary sub-scores. */
export interface LifeScoreResult {
  date: string;
  total: number; // 0-100 composite
  category: ScoreCategory;
  bioTotal: number; // the underlying Biological Score (4 pillars)
  consistency: SubScore;
  social: SubScore;
  lifestyle: SubScore;
  components: LifeScoreComponent[]; // all 7, weights sum to 1
  deltaVsYesterday: number | null; // signed pp change vs yesterday's Life Score
  topComponent: LifeScoreComponent | null; // strongest contributor
  weakComponent: LifeScoreComponent | null; // biggest opportunity
}

// ============================================================
// Weather context (slim, engine-side — no UI WeatherData needed)
// ------------------------------------------------------------
// Derived from the WeatherData returned by useWeather, then passed as an
// optional parameter to the planning engines. All engines degrade gracefully
// when this is absent (undefined/null).
// ============================================================

/** Condition bucket derived from WMO weather codes. */
export type WeatherCondition = "clear" | "cloudy" | "rain" | "storm" | "snow";

/**
 * Slim weather snapshot used by the plan / run engines.
 * Intentionally minimal — engines must not depend on raw WMO codes.
 */
export interface WeatherContext {
  /** Ambient air temperature in °C. */
  temperatureCelsius: number;
  /** Simplified condition bucket. */
  condition: WeatherCondition;
  /** Wind speed in km/h. */
  windspeedKph: number;
}

export interface UserProfile {
  displayName: string;
  primaryGoal: string; // Energy | Performance | Weight | Recovery | Longevity | Stress
  trainingLevel: string; // Einsteiger | Fortgeschritten | Athlet
  dietaryStyle: string;
  city: string;
  activities: string[];
}

// ============================================================
// Extended onboarding health profile
// ------------------------------------------------------------
// A structured, persistent profile captured during the multi-step onboarding.
// It is CONTEXT/DEFAULTS only — it never feeds the deterministic Biological
// Score (the score stays sourced from DayMetrics). Sensitive blocks (body,
// medical) are consent-gated and skippable. Every field has a sensible default
// (see makeDefaultHealthProfile) so returning users migrate without data loss.
// ============================================================

export type Gender = "weiblich" | "maennlich" | "divers" | "keine_angabe";

/** A user goal with an explicit priority rank (1 = highest). */
export interface GoalPriority {
  goalId: string; // matches a goalOptions id
  rank: number;
}

export type ActivityLevel =
  | "sitzend"
  | "leicht_aktiv"
  | "aktiv"
  | "sehr_aktiv";

/** Sensitive body & medical data — consent-gated, skippable. */
export interface BodyProfile {
  heightCm: number | null;
  weightKg: number | null;
  targetWeightKg: number | null;
  bodyFatPct: number | null;
  muscleMassKg: number | null;
  injuries: string[];
  allergies: string[];
  intolerances: string[];
  conditions: string[]; // chronische Erkrankungen
  notes: string;
}

export interface ActivityProfile {
  level: ActivityLevel;
  sportsPerWeek: number;
  jobStrain: "sitzend" | "gemischt" | "koerperlich";
  fitnessSelf: number; // 1-5 self-assessment
}

/** Allowed dose units for a user-defined supplement goal. */
export type SupplementUnit = "g" | "mg" | "ml" | "IU" | "Kapsel";

/**
 * A user-defined daily supplement goal (e.g. „Kreatin Monohydrat – 2 g/Tag").
 * One tap in the Supplement-Protokoll = full daily dose taken (no intra-day
 * splitting). The daily reset is date-based: taken-state derives from TODAY's
 * `FuelIntake` entries (`kind === "supplement"`, matched by `label === name`),
 * so yesterday's checkmarks never appear today.
 */
export interface CustomSupplement {
  id: string;
  name: string;
  /** Daily target amount in `unit` (display only — one tap = full dose). */
  targetAmount: number;
  unit: SupplementUnit;
  /** Optional free-text timing, e.g. "morgens" or "zum Training". */
  timing?: string;
  /**
   * Former names of this supplement (rename history, oldest first, deduped,
   * never containing the current `name`). Past FuelIntake entries deliberately
   * keep their old label (history stays honest), so every matcher that works
   * across multiple days (loop streaks, history grouping) must treat these
   * aliases as equivalent to `name` — otherwise a rename silently breaks
   * streaks. Maintained by `recordSupplementAlias` on rename.
   */
  aliases?: string[];
  /**
   * When this supplement was (re-)added, ms epoch. Lets a re-add or an Undo
   * ("Rückgängig") outlive an older removal tombstone in the cross-device
   * sync merge (removal wins only if it is newer). Optional for legacy
   * entries — missing counts as 0, so the tombstone always wins for them.
   */
  addedAt?: number;
}

export interface NutritionProfile {
  dietType: string;
  mealsPerDay: number;
  eatsBreakfast: boolean;
  intermittentFasting: boolean;
  fastingWindow: string; // "16:8" | "" 
  caffeinePerDay: number; // cups/day
  waterGoalL: number;
  /** Daily protein target in grams (feeds DayMetrics.proteinTarget). */
  proteinTarget: number;
  /** Daily calorie target in kcal (feeds DayMetrics.calorieTarget). */
  calorieTarget: number;
  preferences: string[];
  noGos: string[];
  /**
   * Legacy free-text supplement names from onboarding. Migrated once at
   * hydration into `userSupplements` (context state) via
   * `migrateSupplementStrings` when no persisted stack exists yet.
   */
  supplements: string[];
  /** Structured user supplement stack (successor of `supplements`). */
  customSupplements?: CustomSupplement[];
  cookingTime: "wenig" | "mittel" | "viel";
}

export interface TrainingProfile {
  goal: string;
  sports: string[];
  hasGym: boolean;
  equipment: string[];
  level: string; // reuses trainingLevels
  sessionsPerWeek: number;
  sessionDurationMin: number;
  preferredTime: "morgens" | "mittags" | "abends" | "flexibel";
  rehabActive: boolean;
  rehabNote: string;
}

export interface RecoveryProfile {
  avgSleepHours: number;
  bedtime: string; // "23:00"
  wakeTime: string; // "06:30"
  sleepQuality: number; // 1-5
  troubleFallingAsleep: boolean;
  nightWaking: boolean;
  alcoholEvening: "nie" | "selten" | "regelmaessig";
  caffeineAfter14: boolean;
  morningFeeling: number; // 1-5
}

export interface MindProfile {
  stressLevel: number; // 1-5
  focusLevel: number; // 1-5
  energyLevel: number; // 1-5
  mood: number; // 1-5
  mentalLoad: "niedrig" | "mittel" | "hoch";
  interests: string[]; // Atemarbeit | Meditation | Journaling | ...
  coachingStyle: "sanft" | "direkt" | "analytisch" | "motivierend";
}

export type WeekdayKey = "mo" | "di" | "mi" | "do" | "fr" | "sa" | "so";

export interface WorkSchedule {
  workDays: WeekdayKey[];
  workStart: string; // "09:00"
  workEnd: string; // "18:00"
  shiftWork: boolean;
  homeOffice: "nie" | "teilweise" | "immer";
  preferredTrainingTime: "morgens" | "mittags" | "abends" | "flexibel";
  weekendDiffers: boolean;
}

/** The full structured onboarding profile, persisted across restarts. */
export interface HealthProfile {
  version: number;
  completedAt: string | null; // ISO date when onboarding finished
  gender: Gender;
  dateOfBirth: string; // YYYY-MM-DD | ""
  city?: string; // home city for location fallback (e.g. "München")
  country: string;
  language: string;
  goalPriorities: GoalPriority[];
  body: BodyProfile;
  activity: ActivityProfile;
  nutrition: NutritionProfile;
  training: TrainingProfile;
  recovery: RecoveryProfile;
  mind: MindProfile;
  work: WorkSchedule;
  imageUri?: string; // local URI of the user's profile photo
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

/** Shop product category (drives the catalog sections). */
export type ProductCategory =
  | "fuel"
  | "move"
  | "recover"
  | "mind"
  | "programs"
  | "hardware";

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  "fuel",
  "move",
  "recover",
  "mind",
  "programs",
  "hardware",
];

/** Evidence strength: 1 = stark, 2 = solide, 3 = moderat, 4 = aufkommend. */
export type EvidenceTier = 1 | 2 | 3 | 4;

/** The always-shown free alternative to a paid product. */
export interface FreeAlternative {
  title: string;
  detail: string;
  route?: string; // optional in-app route (e.g. a pillar protocol)
}

/** Tier access level for shop products. */
export type ProductTierAccess = "free" | "athlete" | "longevity";

export interface Product {
  id: string;
  name: string;
  brand: string;
  partner?: string; // Connect partner display name that fulfils/sponsors (if any)
  partnerId?: string; // demoPartners / live partner id — keyed reference for sheet/navigation
  category: ProductCategory;
  pillar: PillarKey; // primary pillar
  pillarTags: PillarKey[]; // all pillars it can support
  triggerTags: string[]; // metric keys (scoreEngine) that justify it
  evidenceTier: EvidenceTier;
  priceCents: number;
  blurb: string; // short catalog line
  reason: string; // why it helps (claim-free)
  medicalClaimFree: boolean;
  requiresConsent: boolean; // needs a partner-data consent to be recommended
  freeAlternative: FreeAlternative;
  usageInstructions: string;
  observe: string; // what to watch after using it
  safetyNotes?: string;
  affiliateUrl?: string; // prepared field, never used in the demo
  active: boolean;
  placeholder?: boolean; // hardware/testing "kommt später", not buyable
  // Extended marketplace fields
  tierAccess?: ProductTierAccess; // gating tier; absent = "free"
  refillAfterDays?: number; // expected supply duration → refill reminder
  suitableFor?: string[]; // e.g. ["Athlet", "Veganer"]
  notSuitableFor?: string[]; // safety warnings, e.g. ["Schwangerschaft"]
  ingredients?: string; // plain-text ingredient list
  warningText?: string; // supplement/regulatory warning
  qualityScore?: number; // 0-100 internal curation score
  demoRating?: number; // 1-5 display star rating
  subscriptionAvailable?: boolean;
  // Conversion-overhaul fields (Apple/Whoop-Stil)
  dosageLabel?: string; // e.g. "400 mg"
  takingTime?: string; // e.g. "20:00 Uhr" — used in Today schedule rows
  mechanism?: string[]; // 1–3 sentences: how it works (claim-free)
  faqItems?: { question: string; answer: string }[]; // product detail FAQ
}

/** A curated product bundle sold at a discount vs individual prices. */
export interface ShopBundle {
  id: string;
  name: string;
  description: string;
  targetAudience: string; // e.g. "Läufer & Ausdauersportler"
  pillars: PillarKey[];
  productIds: string[];
  originalPriceCents: number; // sum of individual prices
  bundlePriceCents: number; // discounted bundle price
  highlight?: string; // short tagline for hero card
  tierAccess?: ProductTierAccess;
}

/** A line in the (local) cart. */
export interface CartLine {
  productId: string;
  qty: number;
}

/** Recorded purchase — produces only a weak *expected* score impact. */
export interface PurchaseEvent {
  id: string;
  productId: string;
  pillar: PillarKey;
  triggerTags: string[];
  qty: number;
  priceCents: number;
  walletCreditCents: number;
  paidCents: number;
  date: string; // YYYY-MM-DD
  at: number;
  routineAdded: boolean;
  usageSlot?: string; // "Morgens" | "Vor Training" | ...
}

export type UsageScoreChange = "besser" | "gleich" | "schlechter";

/** Actual product usage + feedback — the only thing that yields observed/confirmed impact. */
export interface ProductUsageEvent {
  id: string;
  productId: string;
  purchaseId: string;
  pillar: PillarKey;
  date: string; // YYYY-MM-DD
  at: number;
  used: boolean;
  tolerated: boolean;
  helpful: number; // 1-5
  scoreChange: UsageScoreChange;
  recommendAgain: boolean;
  note?: string;
}

export type ImpactKind =
  | "expected" // purchase only — tiny
  | "observed" // genuine usage
  | "confirmed" // sustained positive usage/feedback
  | "negative" // bad tolerance / worse outcome
  | "dismissed"; // user actively rejected (suppresses future recs)

export type ImpactSource =
  | "purchase"
  | "usage"
  | "connect_session"
  | "workout"
  | "protocol";

/** A small, capped, confidence-weighted, transparent contributor to a pillar. */
export interface ScoreImpactEvent {
  id: string;
  pillar: PillarKey;
  kind: ImpactKind;
  value: number; // signed pillar points (pre-cap)
  confidence: number; // 0-1
  source: ImpactSource;
  productId?: string;
  refId?: string;
  date: string; // YYYY-MM-DD
  label: string; // human-readable, for transparency
}

/** An explainable shop recommendation derived from the score. */
export interface ProductRecommendation {
  id: string;
  product: Product;
  pillar: PillarKey;
  triggerKey: string; // metric key
  triggerLabel: string;
  reason: string;
  strength: number; // 0-1 normalized priority
  confidence: number; // 0-1
  optional: boolean; // notwendig vs optional
  freeFirst: boolean; // show the free routine before the product
  observe: string;
}

/** Prepared provider abstraction (local now, swappable for the api-server later). */
export interface ProductProvider {
  id: string;
  name: string;
  list(): Product[];
}

export type PartnerCategory =
  | "Yoga"
  | "Fitness"
  | "Pilates"
  | "Recovery"
  | "Laufen"
  | "Calisthenics"
  | "Nutrition";

export const PARTNER_CATEGORIES: PartnerCategory[] = [
  "Yoga",
  "Fitness",
  "Pilates",
  "Recovery",
  "Laufen",
  "Calisthenics",
  "Nutrition",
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

/** Opening window for a single day-of-week (0 = Monday … 6 = Sunday). */
export interface PartnerOpenHours {
  dayOfWeek: number; // 0 = Mon … 6 = Sun
  open: string;  // "HH:MM"
  close: string; // "HH:MM"
}

export interface PartnerLocation {
  id: string;
  name: string;
  category: PartnerCategory;
  pillar: PillarKey;
  quality: number; // 0-5
  distanceKm: number; // demo default (km from München centre); recomputed live from device/search location
  lat: number;
  lng: number;
  city: string;
  address: string;
  bio: string;
  priceEuro: number;
  icon: string; // Feather icon name
  matchToday: boolean;
  /** Weekly opening hours. If absent the partner is treated as always available. */
  openHours?: PartnerOpenHours[];
  sessions: PartnerSession[];
}

/** Status of a user-initiated shop/product request. */
export type ShopRequestStatus = "pending" | "approved" | "rejected";

export interface ShopRequest {
  id: string;
  productId: string;
  productName: string;
  requestedAt: number; // ms timestamp
  status: ShopRequestStatus;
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
  groupHelped?: boolean; // did the group/setting help? (feeds matching)
  rebook?: boolean; // would book again? (feeds matching)
  comment?: string;
  createdAt: number;
}

/**
 * Today's activity intensity band, derived deterministically from the score.
 * The whole Connect-Community-Layer matches people/groups/events to the band,
 * not just to location.
 */
export type IntensityBand = "high" | "easy" | "recovery";

/** Score-driven "what should I do today" recommendation (the Loop's first step). */
export interface ActivityRecommendation {
  band: IntensityBand;
  bandLabel: string; // "High-Performance" | "Easy" | "Recovery"
  activity: string; // e.g. "45-min Mobility"
  pillar: PillarKey;
  category: PartnerCategory;
  timeHint: string; // e.g. "18:30"
  why: string; // "Recovery niedrig → sanfte Mobility heute"
}

/** A community group (Run Club, Mobility/Recovery group, …). */
export interface CommunityGroup {
  id: string;
  name: string;
  kind: string; // "Run Club" | "Mobility Group" | …
  category: PartnerCategory;
  pillar: PillarKey;
  intensity: IntensityBand;
  partnerId?: string; // optional venue/partner link
  members: number;
  communityMembers: number; // "X aus deiner Community"
  level: string; // "Alle Level" | "Fortgeschritten"
  schedule: string; // "Di & Do · 18:30"
  location: string;
  privacyNote: string; // what (little) is shared
}

/** A bookable/attendable community event. */
export interface CommunityEvent {
  id: string;
  title: string;
  category: PartnerCategory;
  pillar: PillarKey;
  intensity: IntensityBand;
  partnerId?: string;
  groupId?: string;
  dayOffset: number; // 0 = heute
  time: string; // "18:30"
  durationMin: number;
  location: string;
  attendees: number;
  friendsAttending: number; // people from your community going
  isPartnerEvent: boolean;
}

/** An accountability-buddy suggestion (opt-in, privacy-first). */
export interface Buddy {
  id: string;
  name: string;
  initial: string;
  goal: string; // shared, self-chosen goal — never health data
  level: string;
  city: string;
  distanceKm: number;
  sharedActivity: string;
  matchReason: string;
}

/**
 * A real tandem buddy connected via invite code.
 * Stored under a separate AsyncStorage key that survives demo resets.
 */
export interface RealBuddy {
  id: string;
  name: string;
  initial: string;
  inviteCode: string; // the code they shared (normalized 8-char)
  connectedAt: string; // ISO date of connection
  /** ISO dates on which YOU confirmed your buddy checked in today. */
  checkinDates: string[];
}

/** Feedback collected after an event/booking — visibly tunes future matches. */
export interface EventFeedback {
  id: string;
  refId: string; // eventId or bookingId
  intensityFit: string; // "Zu sanft" | "Genau richtig" | "Zu intensiv"
  groupHelped: boolean;
  rebook: boolean;
  createdAt: number;
}

/** A user-submitted "recommend a partner" entry. */
export interface PartnerSuggestion {
  id: string;
  name: string;
  location: string;
  category: string;
  contact?: string;
  description?: string;
  /** Lifecycle status — "pending" = eingegangen, "activated" = aktiviert */
  status?: "pending" | "activated";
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
  /** Compact labels of which data sources informed this reply (e.g. ["Schlaf", "HRV"]). */
  dataSources?: string[];
}

/**
 * Durable user preferences the Coach carries across conversations.
 * All fields are optional — the Coach merges what it learns over time.
 */
export interface CoachMemory {
  /** e.g. "morgens", "mittags", "abends" */
  preferredTrainingTime?: string;
  /** e.g. "proteinreich", "pflanzenbasiert", "mediterran" */
  nutritionStyle?: string;
  /** Body areas with recurring issues e.g. ["linkes Knie"] */
  injuries?: string[];
  /** e.g. "zahlen", "gefühl", "gemeinschaft", "wettkampf" */
  motivationStyle?: string;
  /** Short free-form notes derived from conversations */
  notes?: string[];
  /** ISO date of last update */
  updatedAt?: string;
}

/** Daily Coach usage tracker — resets automatically on date rollover. */
export interface CoachDailyUsage {
  date: string;
  count: number;
}

/** Selectable AI Coach personas/modes. "balanced" is the neutral default. */
export type CoachRoleId =
  | "balanced"
  | "performance"
  | "nutrition"
  | "sleep"
  | "rehab"
  | "longevity"
  | "mental"
  | "executive"
  | "beginner"
  | "athlete"
  | "weightloss";

/** Time-/context-driven proactive Coach entry kind. */
export type CoachContextKind =
  | "morning"
  | "preworkout"
  | "postworkout"
  | "evening"
  | "weekly";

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

/**
 * Qualitative Connect-feed reactions. Deliberately NOT a single "like" and
 * never a public vanity count — the feed shows *which* reactions resonate, not
 * how many. Strictly monochrome: differentiated by icon + wording, never hue.
 */
export type FeedReactionId = "stark" | "inspiriert" | "dabei" | "respekt";

export interface FeedReactionDef {
  id: FeedReactionId;
  label: string;
  icon: string; // Feather icon
}

export type FeedPostKind = "partner" | "achievement" | "user";

/**
 * A privacy-first Connect feed post. Partner posts carry a partner/session link
 * so they route into the existing booking flow; achievement & user posts share
 * relative progress only (never absolute health values, never follower counts).
 */
export interface FeedPost {
  id: string;
  kind: FeedPostKind;
  author: string;
  initial: string;
  pillar: PillarKey; // monochrome accent + activity-matching dimension
  category?: PartnerCategory;
  intensity?: IntensityBand;
  timeAgo: string;
  text: string;
  metric?: string; // relative progress only — never absolute health data
  imageUri?: string; // optional attached photo (local uri)
  partnerId?: string; // bookable partner posts deep-link here
  sessionId?: string; // optional specific bookable session
  createdAt?: number; // set for user-created posts (newest-first ordering)
}

export interface Challenge {
  id: string;
  title: string;
  detail: string;
  pillar: PillarKey;
  participants: number;
  daysLeft: number;
  progress: number; // 0-100
  category?: PartnerCategory; // links the challenge to bookable activity
  partnerId?: string; // optional partner sponsoring / hosting the challenge
  groupId?: string; // optional group the challenge runs with
}

/** A single day-stamped personal challenge check-in (drives live progress). */
export interface ChallengeCheckin {
  id: string;
  challengeId: string;
  date: string; // YYYY-MM-DD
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
  // Extended dimensions (optional for backwards compatibility with persisted
  // check-ins written before these fields existed). All 1-5.
  energy?: number; // 1-5 (higher = better) — feeds Fuel + Move
  anxiety?: number; // 1-5 (higher = worse) — feeds Mind
  sleepQuality?: number; // 1-5 (higher = better) — feeds Recover
  at: number; // timestamp
}

/**
 * A user-created trip for Travel Mode. Everything downstream is derived
 * deterministically from the timezone offset + existing demo metrics — no real
 * flight/maps/weather integration.
 */
export interface Trip {
  id: string;
  destination: string; // free-text city / place name
  tzOffsetHours: number; // signed offset of the destination vs. home (e.g. Tokyo = +8)
  departureDate: string; // YYYY-MM-DD
  createdAt: number;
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

// ============================================================
// Rewards system (earn & redeem)
// ------------------------------------------------------------
// Points are EARNED deterministically for healthy behaviour (derived purely
// from the central state — never stored, so reloads can never double-award) and
// REDEEMED for demo perks. Redemptions that grant a wallet credit flow through
// the existing wallet-credit path, so a redeemed discount is usable in the shop
// checkout demo. Everything stays a demo — no real payment.
// ============================================================

/** Which deterministic behaviour earned the points. */
export type RewardRuleId =
  | "checkin"
  | "meal"
  | "breathwork"
  | "workout"
  | "sleep"
  | "recovery"
  | "booking"
  | "challenge"
  | "consistency"
  | "improvement";

/**
 * A single earned-points entry. DERIVED from state, never persisted — its `id`
 * is a stable idempotency key (per action/day) so recomputing on reload yields
 * exactly the same ledger (no double-award).
 */
export interface RewardEarnEntry {
  id: string; // stable idempotency key, e.g. "earn:meal:2026-06-28"
  ruleId: RewardRuleId;
  points: number;
  label: string;
  date: string; // YYYY-MM-DD
  pillar?: PillarKey;
}

/** What a redemption category maps to (drives the catalog sections + icon). */
export type RewardCategory =
  | "shop"
  | "supplement"
  | "partner"
  | "recover"
  | "coaching"
  | "corporate";

/** A redeemable catalog option (demo). */
export interface RewardCatalogItem {
  id: string;
  title: string;
  detail: string;
  category: RewardCategory;
  pointsCost: number;
  /** Wallet credit granted on redemption (cents). 0 = perk only, no credit. */
  creditCents: number;
  icon: string; // Feather icon
}

/** A persisted redemption — the only stored half of the rewards ledger. */
export interface RewardRedemption {
  id: string;
  itemId: string;
  title: string;
  pointsCost: number;
  creditCents: number;
  date: string; // YYYY-MM-DD
  at: number;
  walletEntryId?: string; // links to the wallet credit it created (if any)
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

// ============================================================
// Prevention Hub (Prävention / Versicherung)
// ------------------------------------------------------------
// Connects the user to prevention, insurers, employers and supplemental
// insurance — DSGVO-by-design, opt-in only. All offers are a deterministic
// demo catalog; nothing is ever shared without an explicit consent opt-in.
// ============================================================

export type PreventionCategory =
  | "kurs" // Präventionskurs (§20 SGB V)
  | "erstattung" // erstattungsfähiges Angebot
  | "kasse" // Krankenkassenprogramm
  | "corporate" // Corporate Benefit (BGM)
  | "versicherung" // Zusatzversicherung
  | "vorsorge" // Vorsorge-Reminder / Check-up
  | "bonus"; // Bonusprogramm

export const PREVENTION_CATEGORIES: PreventionCategory[] = [
  "kurs",
  "erstattung",
  "kasse",
  "corporate",
  "versicherung",
  "vorsorge",
  "bonus",
];

/**
 * A deterministic demo prevention/insurance offer. It declares which pillar(s)
 * it pays into, which metric/goal triggers justify it, and the possible
 * (demo) subsidy/reimbursement. `requiresConsent` offers can only be SHARED
 * after an explicit opt-in (consent block H) — browsing is always allowed.
 */
export interface PreventionOffer {
  id: string;
  title: string;
  provider: string; // Kasse / Anbieter / Arbeitgeber / Versicherer
  category: PreventionCategory;
  pillar: PillarKey; // primary pillar it pays into
  pillarTags: PillarKey[]; // all pillars it supports
  triggerTags: string[]; // metric keys / goal tags that justify it
  summary: string; // claim-free description
  payoff: string; // "worauf es einzahlt" — plain language
  subsidyCents: number; // possible Zuschuss/Erstattung (demo), 0 = none
  subsidyLabel: string; // e.g. "bis zu 80 % erstattet"
  requiresConsent: boolean; // sharing needs explicit opt-in (consent H)
  evidenceNote: string; // medizin-sicher / claim-free framing
  actionLabel: string; // e.g. "Erstattung beantragen"
  reminderCadence?: string; // for Vorsorge reminders, e.g. "jährlich"
}

/** An explainable, ranked prevention match derived from the score. */
export interface PreventionMatch {
  offer: PreventionOffer;
  pillar: PillarKey;
  reason: string; // why it fits today (claim-free)
  strength: number; // 0-1 normalized ranking
  isLimiting: boolean; // pays into the weakest pillar today
  pillarScore: number; // the targeted pillar's current sub-score
}

// ============================================================
// Pillar subsystem foundation (Move / Fuel / Recover / Mind)
// ------------------------------------------------------------
// Shared types so each pillar can become a full executable subsystem:
// a browsable Library (exercises / foods / protocols), executable actions
// (workout & run sessions, food logs, protocol completions) and a
// deterministic feedback loop. Everything stays derivable from the demo
// Health Graph — no real external integrations.
// ============================================================

/**
 * Where a library entity originates. Today everything is `internal` (the
 * deterministic demo libraries). The other values are prepared extension
 * points (a future API, a partner catalog, a human expert or the AI coach)
 * — the app has no runtime dependency on them yet.
 */
export type LibrarySource = "internal" | "api" | "partner" | "expert" | "coach";

export type ExerciseCategory =
  | "strength"
  | "running"
  | "mobility"
  | "recovery"
  | "mind";

export type Difficulty = "Einsteiger" | "Fortgeschritten" | "Athlet";

export interface Exercise {
  id: string;
  name: string;
  pillar: PillarKey;
  category: ExerciseCategory;
  muscleGroups: string[];
  equipment: string[]; // [] = Körpergewicht / kein Gerät
  difficulty: Difficulty;
  instructions: string[];
  contraindications: string[];
  /** Approx. metabolic load contributed per typical working set / unit. */
  loadPerSet: number;
  goalTags: string[];
  source: LibrarySource;
}

export type FoodCategory =
  | "Protein"
  | "Kohlenhydrate"
  | "Gemüse"
  | "Obst"
  | "Fett"
  | "Milchprodukt"
  | "Hülsenfrucht"
  | "Getränk"
  | "Snack";

/** Optional micronutrient profile (per reference serving). */
export interface FoodMicros {
  magnesiumMg?: number;
  ironMg?: number;
  calciumMg?: number;
  potassiumMg?: number;
  vitaminCMg?: number;
  vitaminDIu?: number;
  omega3G?: number;
}

export interface FoodItem {
  id: string;
  name: string;
  category: FoodCategory;
  pillar: PillarKey; // primary pillar (usually "fuel")
  servingLabel: string; // reference serving, e.g. "100 g" | "1 Portion"
  protein: number; // g per serving
  carbs: number; // g
  fat: number; // g
  fiber: number; // g
  calories: number; // kcal
  micros?: FoodMicros;
  goalTags: string[];
  source: LibrarySource;
}

/**
 * Deterministic, documented effect of a completed action on TODAY's raw
 * metric inputs. The Biological Score formula never changes — completed
 * actions only move the inputs the engine already reads.
 */
export interface ActionMetricEffect {
  trainingLoad?: number; // additive (load units)
  activeMinutes?: number; // additive (min)
  steps?: number; // additive
  mobilityMinutes?: number; // additive (min)
  protein?: number; // additive (g)
  fiber?: number; // additive (g)
  carbs?: number; // additive (g) — tracked, not scored
  fat?: number; // additive (g) — tracked, not scored
  calories?: number; // additive (kcal)
  hydration?: number; // additive (L)
  supplementAdherence?: number; // additive, result clamped to 0–1
  breathworkDone?: boolean; // sets true
}

/** A reusable, pillar-linked protocol (a guided playbook). */
export interface Protocol {
  id: string;
  pillar: PillarKey;
  title: string;
  summary: string;
  durationMin: number;
  /** When this protocol should surface (e.g. "recover-low", "stress-high"). */
  triggerTags: string[];
  /** What it helps with (e.g. "sleep", "hrv", "focus"). */
  goalTags: string[];
  steps: string[];
  safetyNotes: string[];
  /** Deterministic effect on today's inputs when completed. */
  effect: ActionMetricEffect;
  source: LibrarySource;
}

export type RunKind =
  | "easy"
  | "zone2"
  | "tempo"
  | "intervall"
  | "long"
  | "recovery";

// ----- execution entities -----

export interface ExerciseSet {
  id: string;
  exerciseId: string;
  reps?: number;
  weightKg?: number;
  durationSec?: number;
  distanceM?: number;
  rpe?: number; // 1–10 perceived exertion
  done: boolean;
}

/** A planned (not yet executed) workout — produced by the downstream Move task. */
export interface WorkoutPlan {
  id: string;
  pillar: PillarKey;
  title: string;
  focus: string;
  exerciseIds: string[];
  estimatedLoad: number;
  source: LibrarySource;
}

export interface WorkoutSession {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  category: ExerciseCategory;
  planId?: string;
  sets: ExerciseSet[];
  durationMin: number;
  load: number; // session metabolic load (TSS-like)
  completed: boolean;
  rpe?: number; // 1–10 session perceived exertion
  abortedReason?: string; // set when ended early (e.g. pain)
  at: number;
}

/** One exercise entry in a saved workout template. */
export interface WorkoutTemplateExercise {
  exerciseId: string;
  name: string;
  targetSets: number;
  targetReps: number;
  targetWeightKg: number;
}

/**
 * A workout template saved by the user — either hand-built in the custom
 * builder or derived from a completed session. Deep-copied on re-use so
 * editing a template never alters past sessions.
 */
export interface WorkoutTemplate {
  id: string;
  name: string;
  category: ExerciseCategory;
  exercises: WorkoutTemplateExercise[];
  estimatedDurationMin: number;
  createdAt: number; // unix ms
  /** Source session id when created from a completed session. */
  fromSessionId?: string;
  /**
   * Stamped on Undo/restore after a deletion so the restored template beats
   * its removal tombstone in the cross-device sync merge (`createdAt` stays
   * the original save time). Absent on templates that were never restored.
   */
  addedAt?: number; // unix ms
}

export interface RunSession {
  id: string;
  date: string; // YYYY-MM-DD
  kind: RunKind;
  distanceKm: number;
  durationMin: number;
  avgPaceSecPerKm: number;
  load: number;
  completed: boolean;
  rpe?: number; // 1–10 perceived exertion
  feeling?: number; // 1–5 subjective feeling (higher = better)
  splits?: number[]; // sec per km, per completed km
  abortedReason?: string;
  at: number;
}

/** How a FoodLog entry was captured — drives the source badge in the Verlauf tab. */
export type FoodLogSource = "photo" | "barcode" | "search" | "library" | "favorite";

/** A richer food log entry (foundation for the Fuel tracker). */
export interface FoodLog {
  id: string;
  date: string; // YYYY-MM-DD
  foodItemId?: string; // optional link to the FoodItem library
  name: string;
  mealType: "Frühstück" | "Mittag" | "Abend" | "Snack";
  servings: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  calories: number;
  source?: FoodLogSource; // how it was logged (photo AI, barcode, search, …)
  /**
   * Absolute portion size in grams (barcode logging). The macros above are
   * ALREADY computed for this many grams — grams is stored so the log records
   * the real amount eaten, never a raw per-100g multiplier. Optional because
   * photo/search entries don't carry a gram basis.
   */
  grams?: number;
  /**
   * Captured photo data URIs (Foto-KI logging only). Shown as thumbnails in the
   * Fuel Verlauf so users can revisit the meal that was analyzed.
   */
  photoUris?: string[];
  at: number;
}

/**
 * A meal adopted from the deterministic Ernährungsplan (Plan-Tab → „Als
 * Mahlzeit loggen"). Tracked separately from FoodLog so the Fuel Verlauf can
 * explain that the meal came from the plan and why it fits the day. It does NOT
 * feed the Biological Score itself — score input continues to flow through the
 * existing logMeal path — it is a Verlauf/chronicle record only.
 */
export interface MealPlanLog {
  id: string;
  date: string; // YYYY-MM-DD
  at: number;
  mealType: "Frühstück" | "Mittag" | "Abend" | "Snack";
  name: string;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  calories: number;
  planSource: "weekly" | "daily";
}

/** One food inside a saved meal favorite (a re-loggable FoodLog payload). */
export interface MealFavoriteFood {
  foodItemId?: string; // optional link to the FoodItem library
  name: string;
  servings: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  calories: number;
}

/**
 * A user-saved, reusable meal — a named set of foods (with servings) for a
 * given mealType. Re-logging a favorite re-applies addFoodLog for each food.
 */
export interface MealFavorite {
  id: string;
  name: string;
  mealType: "Frühstück" | "Mittag" | "Abend" | "Snack";
  foods: MealFavoriteFood[];
  createdAt: number;
  /**
   * When this favorite was (re-)added, ms epoch. Stamped on Undo/restore so
   * the restored favorite outlives an older removal tombstone in the
   * cross-device sync merge; `createdAt` stays the original save time.
   * The merge falls back to `createdAt` when `addedAt` is missing.
   */
  addedAt?: number;
}

/** One ingredient inside a Standardmahlzeit (a reusable meal template). */
export interface StandardMealIngredient {
  id: string;
  name: string;
  kcal: number;
  protein: number; // g
  carbs: number; // g
  fat: number; // g
  fiber?: number; // g (optional — not every entry method captures fiber)
}

/**
 * A user-saved Standardmahlzeit — a reusable, named meal template built from
 * ingredients. One tap ("Schnell loggen") re-applies its summed macros as a
 * FoodLog for today, so it flows through the same deterministic feedback loop
 * as every other logged meal. Estimated totals are the sum of the ingredients.
 */
export interface StandardMeal {
  id: string;
  name: string;
  ingredients: StandardMealIngredient[];
  estimatedKcal: number;
  estimatedProtein: number; // g
  estimatedCarbs: number; // g
  estimatedFat: number; // g
  estimatedFiber: number; // g
  /** "exact" = genau gewogen, "rough" = Pi-mal-Daumen-Schätzung */
  precision: "exact" | "rough";
  createdAt: number;
  /**
   * Stamped on Undo/restore after a deletion so the restored meal beats its
   * removal tombstone in the cross-device sync merge (`createdAt` stays the
   * original save time). Absent on meals that were never restored.
   */
  addedAt?: number; // unix ms
}

/**
 * A logged hydration / caffeine / supplement intake. Hydration and supplement
 * intakes move TODAY's score inputs through the same deterministic feedback
 * loop as meals; caffeine is tracked for the Recover (caffeine-timing) link but
 * has no direct score metric.
 */
export interface FuelIntake {
  id: string;
  date: string; // YYYY-MM-DD
  kind: "hydration" | "caffeine" | "supplement" | "fermented" | "prebiotic";
  label: string;
  /**
   * hydration: liters
   * caffeine: mg
   * supplement: adherence fraction (0-1 per item)
   * fermented: count of servings (1 per log)
   * prebiotic: count of servings (1 per log)
   */
  amount: number;
  at: number;
}

// ── Pillar-Routinen (KI-Coach Slot) ──────────────────────────────────────────

/**
 * Step kinds a routine can contain — each maps to exactly one logger effect.
 * Fuel:    weigh / hydration / supplement / meal
 * Move:    mobility (min) / walk (min)
 * Recover: winddown (kept evening wind-down; logs a Recover protocol
 *          completion with an EMPTY effect — no metric back-door)
 * Mind:    breathwork (min; sets the honest breathworkDone input)
 * custom:  checklist-only, no logger effect.
 */
export type RoutineStepKind =
  | "weigh"
  | "hydration"
  | "supplement"
  | "meal"
  | "breathwork"
  | "mobility"
  | "walk"
  | "winddown"
  | "custom";

/**
 * One ordered step of a saved routine. `amount` semantics per kind:
 *   hydration → liters, meal → grams protein,
 *   breathwork/mobility/walk → minutes, others → unused.
 */
export interface RoutineStep {
  id: string;
  kind: RoutineStepKind;
  /** Short user-facing step label, e.g. "0,5 L Wasser trinken". */
  label: string;
  amount?: number;
  /** Optional time window, e.g. "nach dem Aufstehen". */
  window?: string;
}

/**
 * A saved per-pillar routine (max. ONE per pillar; parsed deterministically
 * from the Coach answer or built rule-based as fallback).
 */
export interface PillarRoutine {
  id: string;
  pillar: PillarKey;
  name: string;
  steps: RoutineStep[];
  createdAt: number;
  updatedAt: number;
}

/** Per-day completion status of a routine step. Skipped counts as handled but logs nothing. */
export type RoutineStepStatus = "done" | "skipped";

/**
 * Day-keyed routine progress. `loggedStepIds` records which steps already ran
 * through the context loggers TODAY — the idempotency guard that prevents
 * double-logging when the quick-run popup is reopened.
 */
export interface RoutineProgress {
  date: string; // YYYY-MM-DD
  steps: Record<string, RoutineStepStatus>;
  /** Per-step value overrides chosen at completion time (weight kg, water liters, minutes). */
  values: Record<string, number>;
  loggedStepIds: string[];
}

/**
 * Per-pillar opt-in setting for the local routine reminder notification
 * (max. one reminder per day per pillar; delivery additionally requires
 * consent block "I"). `time` is a custom "HH:MM" (24-hour); `null` means
 * "automatic" — derived from the routine's earliest step time window.
 */
export interface RoutineReminderSetting {
  enabled: boolean;
  time: string | null;
}

/** Category of a gut-health quick source (drives the fiber fold-in kind). */
export type GutSourceCategory = "fermented" | "prebiotic" | "fiber";

/**
 * A quick-add entry in the gut-health tracker. Defaults ship with the app
 * (constants/gutHealthInfo.ts); users can add custom foods and shop products.
 * Purely a logging convenience — the score fold-in stays the existing
 * fermented (+2 g) / prebiotic (+5 g) fiber path.
 */
export interface GutHealthQuickSource {
  id: string;
  name: string;
  unit: string; // e.g. "Glas", "Portion", "g"
  amount: number; // default serving amount in `unit`
  category: GutSourceCategory;
  isCustom: boolean;
  /** Short German info text (≤ 3 sentences) — only for curated entries. */
  infoText?: string;
  /** Optimal daily dose as display string, e.g. "1 Glas (250 ml) täglich". */
  optimalDose?: string;
  /** Set when the entry was added from a shop product. */
  productId?: string;
  /**
   * Unix ms timestamp when the user added this custom/shop entry.
   * Used by the sync merge: a removal tombstone only suppresses the entry if
   * the removal happened AFTER this add (re-adding beats an older removal).
   * Curated defaults and legacy entries have no addedAt (treated as 0).
   */
  addedAt?: number;
}

/** Legacy single-Fuel-routine persisted shape (pre pillar-routines) — kept for hydration migration only. */
export type LegacyFuelRoutine = Omit<PillarRoutine, "pillar">;

/** A daily body-weight measurement logged by the user. */
export interface WeightLog {
  id: string;
  date: string; // YYYY-MM-DD
  kg: number;
  at: number; // Unix ms timestamp
}

/**
 * A manually entered sleep record for the preceding night (+ optional nap).
 * `date` is the calendar day the user *woke up* on (= "today").
 * Duration is derived: (wake − bed, crossing midnight) + napMinutes.
 */
export interface SleepLog {
  id: string;
  /** YYYY-MM-DD — the day the user woke up. */
  date: string;
  /** Hour user went to bed (0–23). */
  bedtimeHour: number;
  /** Minute user went to bed (0 or 30). */
  bedtimeMinute: number;
  /** Hour user woke up (0–23). */
  wakeHour: number;
  /** Minute user woke up (0 or 30). */
  wakeMinute: number;
  /** Extra nap duration in minutes (0 = no nap). */
  napMinutes: number;
  at: number;
}

/** A completed pillar protocol — feeds the deterministic feedback loop. */
export interface PillarProtocolCompletion {
  id: string;
  date: string; // YYYY-MM-DD
  protocolId: string;
  pillar: PillarKey;
  title: string;
  effect: ActionMetricEffect;
  /** Optional post-session feeling captured by the protocol player. */
  feeling?: "ruhiger" | "gleich" | "unruhiger";
  at: number;
}

// ---------- Pillar Loop Suggestions (Shop/Booking → Track) ----------

/**
 * A pending or activated tracking suggestion created when the user buys a
 * product or books a session. Stored in FoodLoopContext, persisted to
 * AsyncStorage. NEVER affects the score — purely motivational scaffolding.
 */
export interface PillarLoopSuggestion {
  id: string;
  /** Whether this came from a shop checkout or a Connect booking. */
  source: "shop" | "booking";
  /** productId or bookingId that created this suggestion. */
  refId: string;
  /** Human-readable label, e.g. "Magnesium" or "Yoga bei Flow Studio". */
  label: string;
  pillar: PillarKey;
  /** supplement = daily logging in Fuel track; session = one-off session log. */
  trackingType: "supplement" | "session";
  /** ISO date the suggestion was created. */
  dateISO: string;
  /** Unix ms timestamp when the user tapped "Aktivieren". Undefined = pending. */
  activatedAt?: number;
}

// ---------- Lab Timeline (visueller Gesundheits-Verlauf) ----------

/** Grouping for the Lab Timeline cards. */
export type LabMetricCategory = "vitals" | "body" | "lab";

/** Whether a higher value is the goal for a Lab Timeline metric. */
export type LabMetricDirection = "higher_is_better" | "lower_is_better" | "neutral";

/** One dated sample of a Lab Timeline metric. */
export interface LabPoint {
  date: string; // YYYY-MM-DD
  value: number;
}

/** A manually entered real lab/blood-test result from the user. */
export interface LabEntry {
  id: string;
  /** Matches a known lab metric key or any custom name. */
  key: string;
  /** Server-side canonical metric key, e.g. "lab_vitamin_d", "blood_glucose". */
  metricKey?: string;
  label: string;
  unit: string;
  value: number;
  /** ISO date YYYY-MM-DD */
  date: string;
  /** How the value was captured. "manual" = typed in; others indicate device/file import. */
  source?: "manual" | "pdf_upload" | "ekg_device" | "cgm_dexcom" | "cgm_abbott";
  /** Server-assigned UUID after a successful POST /health/lab/entries. */
  serverId?: string;
}

/**
 * A single Lab Timeline metric: definition + its full (90-day) series.
 * `derived` flags deterministic demo lab/body values that are NOT real
 * measurements (clearly labeled in the UI; medicine-safe, no diagnosis).
 */
export interface LabMetric {
  key: string;
  label: string;
  unit: string; // display unit suffix, e.g. "ms", "h", "%", "ng/ml"
  icon: string; // Feather icon name
  category: LabMetricCategory;
  direction: LabMetricDirection;
  precision: number; // decimals for display
  derived: boolean;
  description: string;
  series: LabPoint[]; // chronological, oldest first, today last
}

/** Aggregated stats over a chosen window of a Lab Timeline series. */
export interface LabStats {
  min: number;
  max: number;
  avg: number;
  first: number; // smoothed early baseline
  last: number; // smoothed recent baseline
  delta: number; // last - first
  deltaPct: number; // percent change vs |first|
  trend: "up" | "down" | "flat";
}

/** One formatted highlight line in the progress summary header. */
export interface LabSummaryEntry {
  key: string;
  label: string;
  text: string; // e.g. "−12 %", "−1,4 Jahre"
  improved: boolean;
}

/** The deterministic progress summary at the top of the Lab Timeline. */
export interface LabSummary {
  sinceLabel: string; // e.g. "März 2026"
  entries: LabSummaryEntry[];
}

/** A pixel coordinate in a Lab Timeline chart. */
export interface LabChartPoint {
  x: number;
  y: number;
}

/** Resolved SVG geometry for one Lab Timeline metric chart. */
export interface LabChartGeometry {
  line: string; // SVG path "d" for the line
  area: string; // SVG path "d" for the filled area
  avgY: number; // y of the average reference line
  last: LabChartPoint; // last data point (endpoint marker)
  points: LabChartPoint[]; // all plotted points
}

/** Layout dimensions for a Lab Timeline chart. */
export interface LabChartDims {
  height: number;
  padTop: number;
  padBottom: number;
}

// ============================================================
// Rehab Mode (Reha nach Verletzung / OP)
// ------------------------------------------------------------
// A deterministic recovery companion. Everything is derived from the user's
// self-reported rehab log plus the existing Recover metrics. FoodLoop only
// *recommends* and *organizes* — it never diagnoses. Medizin-sichere Sprache
// is enforced at the copy level ("FoodLoop empfiehlt", "bitte ärztlich
// abklären"); there is no medical advice, only structured guidance.
// ============================================================

/** Kind of injury / surgery a rehab case tracks. */
export type RehabType =
  | "acl" // Kreuzband (ACL)
  | "knee" // Knie-OP
  | "hip" // Hüft-OP
  | "shoulder" // Schulter-OP
  | "back" // Rücken
  | "muscle" // Muskelverletzung
  | "rts"; // allgemeine Sport-Rückkehr

/** An active (or archived) rehab case. */
export interface RehabCase {
  id: string;
  type: RehabType;
  label: string; // human label of the type, e.g. "Kreuzband (ACL)"
  bodyArea: string; // e.g. "Knie", "Schulter"
  injuryDate: string; // YYYY-MM-DD of injury / OP
  note?: string;
  createdAt: number;
  active: boolean;
}

/** One daily rehab self-report. */
export interface RehabEntry {
  id: string;
  date: string; // YYYY-MM-DD
  pain: number; // 0–10 (higher = worse)
  swelling: number; // 0–4 (0 keine … 4 stark)
  mobility: number; // 0–100 % Beweglichkeit vs. gesunde Seite
  symmetry: number; // 0–100 % Kraftsymmetrie vs. gesunde Seite
  reps?: number; // completed reps per session (0 = rest day / not tracked)
  at: number;
}

/** A return-to-sport phase. */
export type RehabPhaseKey =
  | "protect" // Schutz & Entzündung
  | "restore" // Beweglichkeit
  | "strengthen" // Kraft & Symmetrie
  | "rts" // Return-to-Sport Aufbau
  | "return"; // zurück im Sport

export interface RehabPhase {
  key: RehabPhaseKey;
  label: string;
  weeks: string; // human week range label
  focus: string;
  criteria: string[]; // exit criteria (to advance)
}

/** Recommended daily loading band derived deterministically. */
export type RehabIntensity =
  | "rest" // Ruhe & Schutz
  | "mobility" // Mobility statt Belastung
  | "light" // leichte kontrollierte Belastung
  | "load" // kontrolliertes Krafttraining
  | "progress"; // progressive Belastung

// ---------- Digital Recovery Mode (in-app evening recovery coach) -----------
// An opt-in, in-app evening protection (NOT a system blocker). A configurable
// recovery window + three modes nudge the user to wind down. A KEPT window
// deterministically improves Mind/Recover via the existing action/impact path;
// a conscious override is neutral (no penalty). Everything below is derived from
// existing demo metrics — no fake integrations.

/** The three protection intensities. */
export type RecoveryMode = "soft" | "focus" | "strict";

/** Opt-in configuration of the evening recovery window. */
export interface RecoveryConfig {
  enabled: boolean; // always opt-in → defaults to false
  mode: RecoveryMode;
  startMinute: number; // minutes from midnight, e.g. 22:00 → 1320
  endMinute: number; // minutes from midnight, e.g. 06:30 → 390 (wraps midnight)
}

/** Why the user wants to leave the recovery mode (Strict/Focus override flow). */
export type RecoveryOverrideReason =
  | "notfall"
  | "arbeit"
  | "sozial"
  | "kurz";

/** A single per-evening decision: window kept, or consciously overridden. */
export interface RecoveryWindowLog {
  id: string;
  date: string; // YYYY-MM-DD the evening window belongs to
  outcome: "kept" | "override";
  mode: RecoveryMode; // mode active when the decision was made
  reason?: RecoveryOverrideReason; // present only for an override
  reflection?: string; // optional Strict-mode reflection answer
  at: number;
}

/** One deterministic strain signal that argues for recovery tonight. */
export interface RecoveryStrainFactor {
  key:
    | "sleep_debt"
    | "low_hrv"
    | "high_stress"
    | "low_recover"
    | "late_meal"
    | "high_load"
    | "training_tomorrow";
  label: string;
  detail: string; // short German explanation
  severity: number; // 0..1 contribution
  active: boolean; // whether it crosses its trigger threshold
}

/** Deterministic "recovery needed today" assessment from existing metrics. */
export interface RecoveryStrain {
  score: number; // 0..100 strain index
  needed: boolean; // score crosses the recommend threshold
  headline: string; // one-line German verdict
  reason: string; // the single dominant reason line
  factors: RecoveryStrainFactor[]; // all factors (active first)
}

// ============================================================
// Widget Board — configurable Today-screen widget layout
// ============================================================

/**
 * The 8 standard configurable widget slots on the Today screen.
 * Conditional system widgets (autopilot, travel, rehab, payment) are
 * anchored to fixed positions and not part of this config.
 */
export type WidgetId =
  | "nba"           // Next-Best-Action card
  | "pillars"       // 2×2 Pillar grid
  | "coach"         // AI Coach card
  | "timeline"      // Today schedule rows
  | "trend"         // Score-Verlauf chart
  | "dailyplan"     // Full OperatingPlan (Tagesziel + pillar rows)
  | "rewards"       // Rewards balance + next perk
  | "healthgraph";  // HealthGraphConstellation card

export const DEFAULT_WIDGET_ORDER: WidgetId[] = [
  "nba",
  "pillars",
  "coach",
  "timeline",
  "trend",
  "dailyplan",
  "rewards",
  "healthgraph",
];

export interface WidgetConfig {
  ids: WidgetId[];        // ordered list of ALL widgets (visible + hidden)
  hidden: WidgetId[];     // which ones are currently hidden
}

// ============================================================
// Connect Social Health Network types
// ============================================================

/**
 * The 14 post types in the Social Health Network feed.
 * Includes system/partner types (`partner_post`, `event`) that regular users cannot author.
 */
export type ConnectPostType =
  | "workout"
  | "run"
  | "gym_session"
  | "meal"
  | "recipe"
  | "recovery"
  | "sleep"
  | "mind"
  | "challenge"
  | "progress"
  | "biological_score"
  | "event"
  | "coach_tip"
  | "partner_post";

/** Post types that a regular user can author (excludes partner_post and event). */
export type UserConnectPostType = Exclude<ConnectPostType, "partner_post" | "event">;

/** Privacy level for sharing health stats on a post. */
export type PostPrivacyLevel =
  | "achievement_only"
  | "selected_stats"
  | "full_stats"
  | "anonymous";

/** Health metric shown inside a health-stats card on a post. */
export interface ConnectStatItem {
  label: string;
  value: string;
  icon: string; // Feather icon
}

/** A comment on a Connect post (demo, locally appended). */
export interface ConnectComment {
  id: string;
  authorName: string;
  initial: string;
  text: string;
  timeAgo: string;
}

/** Fields shared by every ConnectPost variant. */
interface ConnectPostBase {
  id: string;
  authorId: string; // "me" for the current user, else a profile id
  authorName: string;
  authorUsername: string;
  initial: string;
  pillar: PillarKey;
  caption: string;
  stats: ConnectStatItem[]; // type-specific metrics (monochrome)
  privacy: PostPrivacyLevel;
  likeCount: number; // base count (local liked state adds 1)
  commentCount: number;
  saveCount: number;
  timeAgo: string;
  createdAt: number;
  challengeId?: string; // for challenge posts
  clubId?: string; // for club feed posts
  isFollowing?: boolean; // whether the viewer follows this author
  isDemo?: boolean; // seeded demo post (not user-created)
}

/**
 * A partner-authored or event post — `partnerId` is REQUIRED so UI code can
 * always navigate to the partner profile without a nullability guard.
 */
export interface PartnerConnectPost extends ConnectPostBase {
  type: "partner_post" | "event";
  partnerId: string;
}

/**
 * A user-authored or coach post — `partnerId` is optional (may tag a partner
 * studio where the activity took place, but is never structurally required).
 */
export interface UserConnectPost extends ConnectPostBase {
  type: Exclude<ConnectPostType, "partner_post" | "event">;
  partnerId?: string;
}

/** A full Instagram-style social post in the Connect feed. */
export type ConnectPost = PartnerConnectPost | UserConnectPost;

/** A story ring item in the horizontal stories row. */
export interface ConnectStory {
  id: string;
  authorId: string;
  authorName: string;
  initial: string;
  type: "score" | "workout" | "meal" | "run" | "recovery" | "mind" | "challenge" | "event" | "coach_tip";
  typeLabel: string;
  seen: boolean;
  slides: ConnectStorySlide[];
}

/** A single slide inside a StoryViewer. */
export interface ConnectStorySlide {
  id: string;
  headline: string;
  subtext: string;
  stat?: string; // e.g. "76 / 100"
  icon: string; // Feather icon
}

/** A health-focused club (Run Club, Zone 2, etc.). */
export interface Club {
  id: string;
  name: string;
  category: string; // "Laufen" | "Fitness" | "Recovery" | "Yoga" | "Mind" | "Nutrition"
  pillar: PillarKey;
  memberCount: number;
  description: string;
  icon: string; // Feather icon
  location: string;
  schedule: string; // "Mo & Mi · 18:30"
  joined: boolean; // default joined state (mutable in useConnectStore)
  isDemo?: boolean;
}

/** A connect event (Run Club session, Gym class, Workshop, etc.). */
export interface ConnectEvent {
  id: string;
  title: string;
  category: string;
  pillar: PillarKey;
  icon: string;
  dateLabel: string; // "Mo, 30. Jun · 18:30"
  dateISO: string; // YYYY-MM-DD for calendar
  time: string; // "18:30"
  durationMin: number;
  location: string;
  participantCount: number;
  maxParticipants?: number;
  partnerId?: string; // optional associated partner
  clubId?: string; // optional associated club
  description: string;
  joined: boolean;
  isDemo?: boolean;
}

/** An Instagram-style user profile in Connect. */
export interface ConnectProfile {
  id: string;
  displayName: string;
  username: string;
  bio: string;
  initial: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  streakDays: number;
  primaryGoal: string;
  badges: string[]; // e.g. ["7-Day Streak", "Recovery Pro"]
  pillar: PillarKey; // dominant pillar
  isDemo?: boolean;
}

// ============================================================
// Running Feature — Datenmodell
// ============================================================

/** Running goal type — drives plan length, weekly volume and target pace. */
export type RunningGoalType =
  | "5k"
  | "10k"
  | "halbmarathon"
  | "marathon"
  | "ausdauer"
  | "fettverbrennung";

/** The user's current running goal. */
export interface RunningGoal {
  id: string;
  type: RunningGoalType;
  label: string;
  targetDistanceKm?: number;
  targetPaceSecPerKm?: number;
  targetDate?: string; // YYYY-MM-DD
  currentPaceSecPerKm?: number; // baseline pace at goal creation
  planId?: string;
  createdAt: number;
}

/** HR zones computed from age + resting HR (Karvonen formula). */
export interface HeartRateZone {
  zone: 1 | 2 | 3 | 4 | 5;
  label: string;
  lowBpm: number;
  highBpm: number;
  purpose: string;
}

export interface HeartRateZones {
  maxHr: number;
  restingHr: number;
  zones: HeartRateZone[];
  note: string;
}

/** One km split inside a RunActivity. */
export interface RunSplit {
  km: number;
  paceSecPerKm: number;
  elapsedSec: number;
  heartRateBpm?: number;
}

/** Distribution of time across HR zones during a run. */
export interface RunHRZoneDistribution {
  zone: 1 | 2 | 3 | 4 | 5;
  pct: number; // 0–100
  durationSec: number;
}

/**
 * A richer run record capturing per-km splits, HR zone distribution and
 * optional analysis links. Used by the new Running feature; the lighter
 * RunSession type still feeds the Biological Score feedback loop.
 */
export interface RunActivity {
  id: string;
  date: string; // YYYY-MM-DD
  kind: RunKind;
  distanceKm: number;
  durationSec: number;
  avgPaceSecPerKm: number;
  bestKmPaceSecPerKm?: number;
  avgHeartRateBpm?: number;
  maxHeartRateBpm?: number;
  hrZoneDistribution?: RunHRZoneDistribution[];
  elevationGainM?: number;
  calories?: number;
  load: number; // TSS-like training load unit
  splits?: RunSplit[];
  rpe?: number; // 1–10
  feeling?: number; // 1–5 (higher = better)
  note?: string;
  planId?: string;
  workoutId?: string;
  at: number;
}

/** One interval repeat inside a structured workout. */
export interface RunInterval {
  reps: number;
  distanceM?: number;
  durationSec?: number;
  targetPaceSecPerKm: number;
  recoveryDurationSec: number;
  recoveryPaceSecPerKm?: number;
}

/** A planned run session that is part of a RunningPlan. */
export interface RunningWorkout {
  id: string;
  week: number; // 1-indexed week in the plan
  day: number; // day of week 1–7 (1 = Monday)
  kind: RunKind;
  title: string;
  description: string;
  distanceKm: number;
  targetPaceSecPerKm?: number;
  targetHRZone?: 1 | 2 | 3 | 4 | 5;
  durationMin?: number;
  warmupMin?: number;
  cooldownMin?: number;
  intervals?: RunInterval[];
  completedActivityId?: string; // set when this workout was completed
  status: "planned" | "completed" | "skipped" | "adapted";
  rationale: string;
}

/** A multi-week running plan tailored to a RunningGoal. */
export interface RunningPlan {
  id: string;
  goalType: RunningGoalType;
  title: string;
  subtitle: string;
  totalWeeks: number;
  currentWeek: number;
  runsPerWeek: number;
  startDate: string; // YYYY-MM-DD
  targetDate?: string;
  workouts: RunningWorkout[];
  adaptedForRecovery: boolean;
  rationale: string;
}

/** Tracked running shoe (mileage alert when maxKm is approached). */
export interface RunningShoe {
  id: string;
  name: string;
  brand: string;
  totalKm: number;
  maxKm: number; // recommended retirement threshold
  purchaseDate: string;
  active: boolean;
  note?: string;
}

/** One explainable insight in a post-run analysis. */
export interface RunAnalysisInsight {
  key: string;
  label: string;
  value: string;
  sentiment: "positive" | "neutral" | "warning";
  detail: string;
}

/** Structured post-run analysis returned by analyzeRun(). */
export interface RunAnalysis {
  activityId: string;
  date: string;
  headline: string;
  summary: string;
  loadImpact: "low" | "moderate" | "high";
  hrZoneAccuracy: number; // 0–100: proximity to target zones
  paceStability: number; // 0–100: consistency across splits
  insights: RunAnalysisInsight[];
  tomorrowRec: string; // German recommendation
  scoreDelta: number; // estimated Move pillar impact (signed)
}

/** All-up running stats for the dashboard view. */
export interface RunPBRecord {
  label: string; // "5 km" | "10 km" | "Halbmarathon"
  paceSecPerKm: number;
  date: string;
}

export interface RunDashboardData {
  weekKm: number;
  monthKm: number;
  totalKm: number;
  currentStreakDays: number;
  longestStreakDays: number;
  avgPaceSecPerKm: number; // 4-week rolling average
  avgWeeklyKm: number; // 4-week rolling average
  pbs: RunPBRecord[];
  weeklyLoad: number;
  nextWorkout: RunningWorkout | null;
  recentActivities: RunActivity[];
}

/** Where "now" sits relative to the configured window (wrap-around safe). */
export interface RecoveryWindowState {
  phase: "before" | "inside" | "after";
  active: boolean; // inside the window right now
  nowMinute: number;
  minutesToStart: number; // minutes until the window opens (0 if inside/after)
  minutesToEnd: number; // minutes until the window closes (0 if outside)
  label: string; // short German status line
}

/** What the UI should present given config + strain + window + today's log. */
export interface RecoveryGate {
  kind: "off" | "idle" | "soft" | "focus" | "strict";
  armed: boolean; // protection is actively engaged right now
  needsReflection: boolean; // Strict: override requires a reflection answer
  allowsDirectOpen: boolean; // Soft: opening is free (reminder only)
  title: string;
  body: string;
}

// ============================================================
// MOVE PERIODIZATION ENGINE
// ============================================================

/** Sports supported by the periodization engine. */
export type SportType = "laufen" | "radfahren" | "kraft" | "schwimmen" | "hiit";

/** Training phase within a macro/meso cycle. */
export type CyclePhase = "aufbau" | "entwicklung" | "peak" | "deload" | "taper";

/** A running pace zone (Jack Daniels VDOT model). */
export interface PaceZone {
  zone: 1 | 2 | 3 | 4 | 5;
  label: string;
  description: string;
  paceSecPerKm: number;
  paceRangeLabel: string; // e.g. "5:30–5:50 /km"
  purpose: string;
}

/** A cycling power zone (Coggan 7-zone model). */
export interface PowerZone {
  zone: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  label: string;
  minPctFtp: number;
  maxPctFtp: number;
  minWatt: number;
  maxWatt: number;
  purpose: string;
}

/** A strength load zone (% 1RM → rep/set recommendations). */
export interface StrengthZone {
  label: string;
  pct1RM: number;
  reps: string;
  sets: string;
  rpe: string;
  purpose: string;
}

/** A swim pace zone based on CSS. */
export interface SwimPaceZone {
  zone: 1 | 2 | 3 | 4;
  label: string;
  secPer100m: number;
  paceLabel: string;
  purpose: string;
}

/** Running-specific sport performance model (VDOT / pace zones). */
export interface RunningPerformanceModel {
  sport: "laufen";
  vdot: number;
  thresholdPaceSecPerKm: number;
  paceZones: PaceZone[];
  note: string;
}

/** Cycling-specific sport performance model (FTP / power zones). */
export interface CyclingPerformanceModel {
  sport: "radfahren";
  ftp: number;
  ftpWkg: number;
  weightKg: number;
  powerZones: PowerZone[];
  note: string;
}

/** Strength-specific sport performance model (% 1RM load zones). */
export interface StrengthPerformanceModel {
  sport: "kraft";
  strengthZones: StrengthZone[];
  note: string;
}

/** Swimming-specific sport performance model (CSS / SWOLF / pace zones). */
export interface SwimmingPerformanceModel {
  sport: "schwimmen";
  css: number;
  cssSecPer100m: number;
  swolfTarget: number;
  paceZones: SwimPaceZone[];
  note: string;
}

/** HIIT/Functional sport performance model (RPE / work:rest / rounds). */
export interface HiitPerformanceModel {
  sport: "hiit";
  workSec: number;
  restSec: number;
  targetHRZone: 3 | 4 | 5;
  roundsPerSession: number;
  note: string;
}

/** Union of all sport performance models. */
export type SportPerformanceModel =
  | RunningPerformanceModel
  | CyclingPerformanceModel
  | StrengthPerformanceModel
  | SwimmingPerformanceModel
  | HiitPerformanceModel;

/** One scheduled session inside a periodized week. */
export interface PeriodizedSession {
  day: number;
  title: string;
  kind: string;
  durationMin: number;
  targetVolumePct: number;
  intensityLabel: string;
  note: string;
}

/** One micro-cycle (week) inside a periodized plan. */
export interface PeriodizedWeek {
  week: number;
  meso: number;
  phase: CyclePhase;
  targetVolumePct: number;
  sessions: PeriodizedSession[];
  deload: boolean;
  taper: boolean;
}

/** Full multi-week periodized training plan (macro → meso → micro). */
export interface PeriodizedPlan {
  id: string;
  sport: SportType;
  goalLabel: string;
  startDate: string;
  targetDate?: string;
  totalWeeks: number;
  peakWeek: number;
  mesoLength: number;
  weeks: PeriodizedWeek[];
  performanceModel: SportPerformanceModel;
  rationale: string;
}

/** The user's current cross-sport training goal (persisted). */
export interface MoveGoal {
  id: string;
  sport: SportType;
  goalLabel: string;
  targetDate?: string;
  daysPerWeek: number;
  level: "Einsteiger" | "Fortgeschritten" | "Athlet";
  planId?: string;
  createdAt: number;
}
