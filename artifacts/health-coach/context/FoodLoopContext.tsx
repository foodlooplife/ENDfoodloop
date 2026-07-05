import { useStableGetToken } from "@/hooks/useStableGetToken";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORAGE_KEY } from "@/lib/syncStorageKey";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, Platform } from "react-native";

import {
  identifyUser,
  setAnalyticsConsent,
  track,
} from "@/lib/analytics";
import { showToast } from "@/components/StatusToast";
import { buildWidgetSnapshot } from "@/lib/widgetSnapshot";
import { readPendingCheckin, writeWidgetSnapshot } from "@/modules/WidgetBridge";
import {
  mergePendingWatchCheckin,
  foldWatchCheckinDelta,
} from "@/lib/watchCheckinUtils";
import { ScoreToastController } from "@/lib/scoreToast";
import {
  analyticsConsentGranted,
  toggleConsentBlock,
} from "@/lib/consentGates";
import { applyActionsToDay } from "@/lib/feedbackLoop";
import { applyRoutineCompletion, restorePillarRoutine } from "@/lib/pillarRoutine";
import { migratePillarRoutines, migratePillarRoutineProgress } from "@/lib/routineMigration";
import { migrateUserSupplements } from "@/lib/supplementMigration";
import { resolveStandardMeals } from "@/lib/standardMealMigration";
import { mergeGutHealthQuickSources } from "@/lib/gutSourceMerge";
import {
  buildDailyPlan,
  buildRecommendations,
  buildPreferenceProfile,
} from "@/lib/recommendations";
import { buildScoreSeries, computeScore } from "@/lib/scoreEngine";
import { applySleepLogOverride } from "@/lib/sleepOverride";
import {
  buildRedemption,
  canRedeem,
  computeEarnEntries,
  EARN_WINDOW_DAYS,
  rewardCatalogItem,
  RewardContext,
  rewardsBalance,
} from "@/lib/rewardsEngine";
import {
  buildLifeScoreSeries,
  buildSubScoreSeries,
  communityReachOf,
  computeLifeScore,
} from "@/lib/lifeScore";
import { computeRpi, type RpiBreakdown } from "@/lib/community";
import {
  applyRehabToRecommendations,
  latestEntry as rehabLatestEntry,
  rehabDailyRecommendation,
  type RehabDailyRec,
} from "@/lib/rehabEngine";
import {
  TEST_PHASE_FREE_PLANS,
  type EntitlementTier,
  type SubscriptionStatus,
} from "@/lib/featureAccess";
import { useWeather, type WeatherState } from "@/hooks/useWeather";
import { useUserLocation, type UserLocationState } from "@/hooks/useUserLocation";
import { useShopProducts } from "@/hooks/useShopProducts";
import {
  annaProfile,
  defaultAudit,
  defaultConsents,
  defaultSources,
  demoBuddies,
  demoChallenges,
  demoEvents,
  demoFeed,
  demoFeedPosts,
  demoGroups,
  demoPartners,
  demoProducts,
  demoRunActivities,
  demoRunningGoal,
  demoRunningPlan,
  demoStandardMeals,
  demoWallet,
  generateHistory,
  goalPillar,
  seedDemoRehabCase,
  shopBundles,
} from "@/lib/demoData";
import { lifeSituationPillars, problemPillars } from "@/lib/initialFocus";
import {
  demoHealthProfile,
  mergeHealthProfile,
} from "@/lib/onboardingData";
import { DEFAULT_RECOVERY_CONFIG } from "@/lib/recoveryMode";
import {
  CompletedProtocol,
  CompletedSession,
  ImpactSummary,
} from "@/lib/scoreImpact";
import {
  buildShopRecommendations,
  FeedbackReminder,
  pendingFeedbackReminder,
  shopRecToRecommendation,
  ShopContext,
  topShopRecommendation,
} from "@/lib/shopEngine";
import {
  buildUsageEvent,
  cartAdd,
  cartRemove,
  cartSetQty,
  computeImpactSummary,
  walletAvailableCents,
  walletCheckout,
} from "@/lib/shopServices";
import {
  generateInviteCode,
  normalizeCode,
  isValidCode,
} from "@/lib/buddyInvite";

import {
  AuditEntry,
  Booking,
  CartLine,
  CoachDailyUsage,
  CoachMemory,
  CoachMessage,
  CoachRoleId,
  ChallengeCheckin,
  ConsentBlock,
  CustomSupplement,
  DailyCheckin,
  DataSource,
  DayMetrics,
  EventFeedback,
  FeedPost,
  FeedReactionId,
  FoodLog,
  FuelIntake,
  GutHealthQuickSource,
  GutSourceCategory,
  HealthProfile,
  LegacyFuelRoutine,
  PillarRoutine,
  RoutineProgress,
  RoutineReminderSetting,
  RoutineStepStatus,
  WeightLog,
  SleepLog,
  LifeScoreResult,
  LifeScoreSignals,
  LoggedMeal,
  MealFavorite,
  StandardMeal,
  MealPlanLog,
  MatchFeedback,
  PartnerSuggestion,
  PillarKey,
  PillarLoopSuggestion,
  PillarProtocolCompletion,
  PlanAction,
  Product,
  ProductRecommendation,
  ProductUsageEvent,
  PurchaseEvent,
  RecoveryConfig,
  RecoveryMode,
  RecoveryOverrideReason,
  RecoveryWindowLog,
  Recommendation,
  RealBuddy,
  RewardEarnEntry,
  RewardRedemption,
  RehabCase,
  RehabEntry,
  MoveGoal,
  PeriodizedPlan,
  RunActivity,
  RunningGoal,
  RunningPlan,
  RunSession,
  ScoreResult,
  SessionRating,
  LabEntry,
  ShopRequest,
  Trip,
  UserProfile,
  WalletEntry,
  WidgetConfig,
  WidgetId,
  WorkoutSession,
  WorkoutTemplate,
  DEFAULT_WIDGET_ORDER,
} from "@/lib/types";

import {
  buildTravelPlan,
  customSupplementAdherence,
  recordSupplementAlias,
  renameSupplementIntakes,
  TravelPlan,
} from "@/lib/pillarEngines";
import { DEFAULT_GUT_HEALTH_SOURCES } from "@/constants/gutHealthInfo";
import {
  buildAutopilotProposals,
  buildAutopilotWeek,
  computeAutopilotImpact,
  expireStaleProposals,
  proposalStatus,
  type AutopilotDecision,
  type AutopilotImpact,
  type AutopilotProposal,
  type AutopilotStatus,
  type AutopilotWeekDay,
} from "@/lib/autopilot";
import * as Notifications from "expo-notifications";
import { computeTwinPatterns } from "@/lib/twinPatterns";
import {
  applyStandardMealUpdate,
  buildFoodLogFromMeal,
  isDuplicateQuickLog,
  isDuplicateWorkoutQuickLog,
  removeStandardMealById,
  restoreStandardMeal as restoreStandardMealById,
  restoreMealFavorite as restoreMealFavoriteById,
  restoreUserSupplement as restoreUserSupplementById,
} from "@/lib/standardMealUtils";
import {
  computeLoopyBadgeCount,
  loadSeenPatternIds,
  markHighPatternsSeen,
  maybeFireLoopyNotification,
} from "@/lib/loopyNotifications";

let __idCounter = 0;
const uid = () => `${Date.now().toString(36)}-${(__idCounter++).toString(36)}`;

export interface Account {
  id: string;
  email: string;
  name: string | null;
  role: string;
}

interface FoodLoopState {
  account: Account | null;
  profile: UserProfile;
  history: DayMetrics[];
  today: DayMetrics;
  score: ScoreResult;
  lifeScore: LifeScoreResult;
  lifeScoreSeries: { date: string; total: number }[];
  subScoreSeries: { date: string; consistency: number; lifestyle: number; social: number }[];
  recommendations: Recommendation[];
  plan: PlanAction[];
  consents: ConsentBlock[];
  sources: DataSource[];
  audit: AuditEntry[];
  coachMessages: CoachMessage[];
  coachRole: CoachRoleId;
  coachMemory: CoachMemory;
  coachDailyUsage: CoachDailyUsage;
  cart: CartLine[];
  purchases: PurchaseEvent[];
  productUsage: ProductUsageEvent[];
  productDismissals: Record<string, number>;
  walletEntries: WalletEntry[];
  walletAvailableCents: number;
  rewardEarnEntries: RewardEarnEntry[];
  rewardRedemptions: RewardRedemption[];
  rewardsPoints: number;
  rewardsEarnedTotal: number;
  scoreImpact: ImpactSummary;
  shopRecommendations: ProductRecommendation[];
  topShopRec: ProductRecommendation | null;
  feedbackReminder: FeedbackReminder | null;
  bookings: Booking[];
  sessionRatings: SessionRating[];
  partnerSuggestions: PartnerSuggestion[];
  matchFeedback: MatchFeedback[];
  shopRequests: ShopRequest[];

  hydrated: boolean;
  onboarded: boolean;
  joinedChallenges: string[];
  likedPosts: string[];
  // Connect feed: user-created posts + qualitative (multi-)reactions per post.
  feedPosts: FeedPost[];
  postReactions: Record<string, FeedReactionId[]>;
  joinedGroups: string[];
  eventRSVPs: string[];
  buddyConnections: string[];
  eventFeedback: EventFeedback[];
  challengeCheckins: ChallengeCheckin[];
  checkInChallenge: (challengeId: string) => void;
  reportedPosts: string[];
  reportPost: (id: string) => void;
  leaderboardOptIn: boolean;
  setLeaderboardOptIn: (v: boolean) => void;
  /** Haptic feedback on each breathwork phase change. Default true. */
  breathworkHapticsEnabled: boolean;
  setBreathworkHapticsEnabled: (v: boolean) => void;
  /** Spoken/audio phase cues during breathwork sessions. Default true. */
  breathworkAudioEnabled: boolean;
  setBreathworkAudioEnabled: (v: boolean) => void;
  rpi: RpiBreakdown;
  checkin: DailyCheckin | null;
  // Completed check-ins from previous days, archived on day rollover so the
  // Mind-Verlauf keeps showing them after `checkin` (today's slot) rolls over.
  checkinHistory: DailyCheckin[];
  // Set briefly when a pending Apple Watch Quick Check-in is consumed, so the
  // Today screen can confirm the wrist input landed and show the score delta.
  watchCheckin: { at: number; scoreBefore: number; scoreDelta: number } | null;
  clearWatchCheckin: () => void;
  loggedMeals: LoggedMeal[];
  foodLogs: FoodLog[];
  mealPlanLogs: MealPlanLog[];
  mealFavorites: MealFavorite[];
  standardMeals: StandardMeal[];
  fuelIntakes: FuelIntake[];
  userSupplements: CustomSupplement[];
  gutHealthQuickSources: GutHealthQuickSource[];
  /** Saved routines per pillar (KI-Coach slots), max. ONE per pillar. */
  pillarRoutines: Partial<Record<PillarKey, PillarRoutine>>;
  /** Day-keyed completion progress per pillar routine (today only). */
  pillarRoutineProgress: Partial<Record<PillarKey, RoutineProgress>>;
  weightLogs: WeightLog[];
  sleepLogs: SleepLog[];
  workoutSessions: WorkoutSession[];
  runSessions: RunSession[];
  // ---- Running Feature --------------------------------------------------------
  runActivities: RunActivity[];
  runningPlan: RunningPlan | null;
  runningGoal: RunningGoal | null;
  moveGoal: MoveGoal | null;
  periodizedPlan: PeriodizedPlan | null;
  addRunActivity: (a: RunActivity) => void;
  setRunningPlan: (p: RunningPlan | null) => void;
  setRunningGoal: (g: RunningGoal | null) => void;
  setMoveGoal: (g: MoveGoal | null) => void;
  setPeriodizedPlan: (p: PeriodizedPlan | null) => void;
  // ---------------------------------------------------------------------------
  protocolCompletions: PillarProtocolCompletion[];
  rehabCase: RehabCase | null;
  rehabEntries: RehabEntry[];
  rehabDaily: RehabDailyRec | null;
  recoveryConfig: RecoveryConfig;
  recoveryLogs: RecoveryWindowLog[];

  // ---- Loopy Badge -----------------------------------------------------------
  loopyBadgeCount: number;
  clearLoopyBadge: () => void;

  // ---- Autopilot -------------------------------------------------------------
  autopilotEnabled: boolean;
  autopilotProposals: AutopilotProposal[];
  autopilotWeek: AutopilotWeekDay[];
  autopilotDecisions: AutopilotDecision[];
  autopilotPendingCount: number;
  autopilotProposalStatus: (proposalId: string) => AutopilotStatus;
  setAutopilotEnabled: (on: boolean) => void;
  autopilotImpact: AutopilotImpact;
  autopilotNotifications: Record<string, string>;
  confirmAutopilotProposal: (p: AutopilotProposal) => void;
  rejectAutopilotProposal: (p: AutopilotProposal) => void;
  adjustAutopilotProposal: (p: AutopilotProposal) => void;
  cancelAutopilotReminder: (proposalId: string) => Promise<void>;
  clearAutopilotDecisions: () => void;

  // ---- Widget Board ----------------------------------------------------------
  widgetConfig: WidgetConfig;
  reorderWidgets: (ids: WidgetId[]) => void;
  toggleWidget: (id: WidgetId) => void;

  togglePlanAction: (id: string) => void;
  submitCheckin: (c: Omit<DailyCheckin, "at" | "date">) => void;
  clearCheckin: () => void;
  logMeal: (m: Omit<LoggedMeal, "id" | "at" | "date">) => void;
  removeMeal: (id: string) => void;
  addFoodLog: (f: Omit<FoodLog, "id" | "at" | "date">) => void;
  removeFoodLog: (id: string) => void;
  updateFoodLog: (id: string, patch: Partial<Pick<FoodLog, "mealType" | "servings" | "grams" | "protein" | "carbs" | "fat" | "fiber" | "calories">>) => void;
  addMealPlanLog: (m: Omit<MealPlanLog, "id" | "at" | "date">) => void;
  removeMealPlanLog: (id: string) => void;
  saveMealFavorite: (f: Omit<MealFavorite, "id" | "createdAt">) => void;
  removeMealFavorite: (id: string) => void;
  restoreMealFavorite: (favorite: MealFavorite) => void;
  logMealFavorite: (id: string) => void;
  addStandardMeal: (m: Omit<StandardMeal, "id" | "createdAt">) => void;
  removeStandardMeal: (id: string) => void;
  restoreStandardMeal: (meal: StandardMeal) => void;
  updateStandardMeal: (id: string, patch: Omit<StandardMeal, "id" | "createdAt">) => void;
  /**
   * Quick-log a Standardmahlzeit: applies its summed macros as ONE FoodLog for
   * today (same deterministic path as every logged meal). Returns the created
   * FoodLog id so the caller can offer an Undo (removeFoodLog), or null if the
   * template no longer exists.
   */
  logStandardMeal: (id: string) => string | null;
  addFuelIntake: (i: Omit<FuelIntake, "id" | "at" | "date">) => void;
  removeFuelIntake: (id: string) => void;
  addUserSupplement: (s: Omit<CustomSupplement, "id">) => void;
  updateUserSupplement: (id: string, patch: Partial<Omit<CustomSupplement, "id">>) => void;
  removeUserSupplement: (id: string) => void;
  restoreUserSupplement: (supplement: CustomSupplement, index: number) => void;
  /** Save (create or replace) a pillar's single routine; resets its day progress. */
  saveRoutine: (routine: PillarRoutine) => void;
  deleteRoutine: (pillar: PillarKey) => void;
  /**
   * Undo for a routine deletion: restores the EXACT same routine (same id)
   * together with today's step progress captured at deletion time, so
   * checkmarks and the per-day loggedStepIds guard survive. Idempotent — a
   * double-tap on "Rückgängig" (or a newer routine on the pillar) is a no-op.
   */
  restoreRoutine: (routine: PillarRoutine, savedProgress: RoutineProgress | null) => void;
  /**
   * Apply quick-run results for TODAY for one pillar's routine. Idempotent:
   * each done step runs its logger effect at most once per day (tracked via
   * loggedStepIds); skipped steps log nothing. May be called multiple times per day.
   */
  completeRoutine: (
    pillar: PillarKey,
    results: { stepId: string; status: RoutineStepStatus; value?: number }[],
  ) => void;
  /** Add a user-defined gut-health quick source (custom food). */
  addCustomGutHealthSource: (input: {
    name: string;
    unit: string;
    amount: number;
    category: GutSourceCategory;
  }) => void;
  /**
   * Add a gut-tagged shop product as quick source (id `shop-<productId>`).
   * Returns false when the product is already in the list (dedupe).
   */
  addGutHealthSourceFromProduct: (product: Product) => boolean;
  /** Remove a custom/shop-added quick source (curated defaults stay). */
  removeGutHealthQuickSource: (id: string) => void;
  logWeight: (kg: number) => void;
  removeWeightLog: (id: string) => void;
  logSleep: (entry: Omit<SleepLog, "id" | "at" | "date">) => void;
  removeSleepLog: (id: string) => void;
  logWorkoutSession: (s: Omit<WorkoutSession, "id" | "at" | "date">) => void;
  removeWorkoutSession: (id: string) => void;
  logRunSession: (r: Omit<RunSession, "id" | "at" | "date">) => void;
  removeRunSession: (id: string) => void;
  // ---- Workout Templates -------------------------------------------------------
  savedWorkoutTemplates: WorkoutTemplate[];
  saveWorkoutTemplate: (t: Omit<WorkoutTemplate, "id" | "createdAt">) => void;
  removeWorkoutTemplate: (id: string) => void;
  updateWorkoutTemplate: (id: string, patch: Partial<Omit<WorkoutTemplate, "id" | "createdAt">>) => void;
  // ---------------------------------------------------------------------------
  labEntries: LabEntry[];
  addLabEntry: (e: Omit<LabEntry, "id">) => void;
  removeLabEntry: (id: string) => void;
  completeProtocol: (
    c: Omit<PillarProtocolCompletion, "id" | "at" | "date">,
  ) => void;
  removeProtocolCompletion: (id: string) => void;
  startRehabCase: (
    c: Omit<RehabCase, "id" | "createdAt" | "active">,
  ) => void;
  endRehabCase: () => void;
  addRehabEntry: (e: Omit<RehabEntry, "id" | "at" | "date">) => void;
  removeRehabEntry: (id: string) => void;
  setRecoveryEnabled: (enabled: boolean) => void;
  setRecoveryMode: (mode: RecoveryMode) => void;
  setRecoveryWindow: (startMinute: number, endMinute: number) => void;
  keepRecoveryWindow: () => void;
  overrideRecoveryWindow: (
    reason: RecoveryOverrideReason,
    reflection?: string,
  ) => void;
  clearTodayRecoveryLog: () => void;
  toggleConsent: (id: string) => void;
  toggleSource: (id: string) => void;
  addCoachMessage: (m: CoachMessage) => void;
  updateCoachMessage: (id: string, patch: Partial<CoachMessage>) => void;
  clearCoach: () => void;
  setCoachRole: (role: CoachRoleId) => void;
  updateCoachMemory: (patch: Partial<CoachMemory>) => void;
  incrementCoachUsage: (date: string) => void;
  addToCart: (id: string, qty?: number) => void;
  setCartQty: (id: string, qty: number) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  checkout: (useCredit: boolean, pointsCents?: number) => PurchaseEvent[];
  redeemReward: (itemId: string) => boolean;
  markRoutineAdded: (purchaseId: string) => void;
  logProductUsage: (
    args: Omit<Parameters<typeof buildUsageEvent>[0], "date">,
  ) => void;
  dismissProduct: (productId: string) => void;
  addBooking: (b: Omit<Booking, "id" | "createdAt" | "rated">) => string;
  cancelBooking: (id: string) => void;
  rateSession: (r: Omit<SessionRating, "createdAt">) => void;
  suggestPartner: (s: Omit<PartnerSuggestion, "id" | "createdAt">) => void;
  sendMatchFeedback: (f: Omit<MatchFeedback, "id" | "createdAt">) => void;
  requestShopItem: (productId: string, productName: string) => void;
  withdrawShopRequest: (id: string) => void;
  updateProfile: (p: Partial<UserProfile>) => void;
  healthProfile: HealthProfile;
  updateHealthProfile: (hp: HealthProfile) => void;
  setAccount: (a: Account | null) => void;
  completeOnboarding: (p: Partial<UserProfile>, hp?: HealthProfile) => void;
  resetOnboarding: () => void;
  toggleChallenge: (id: string) => void;
  toggleLike: (id: string) => void;
  /** Toggle a qualitative reaction on a feed post (multiple allowed per post). */
  toggleReaction: (postId: string, reaction: FeedReactionId) => void;
  /** Create a user feed post (achievement/share). Returns the new post id. */
  createPost: (input: {
    text: string;
    pillar: PillarKey;
    metric?: string;
    imageUri?: string;
  }) => string;
  toggleGroup: (id: string) => void;
  toggleEventRSVP: (id: string) => void;
  requestBuddy: (id: string) => void;
  /** My own invite code to share with friends (persists across demo resets). */
  myInviteCode: string;
  /** Real tandem buddies connected via invite code (persist across demo resets). */
  realBuddies: RealBuddy[];
  /**
   * Connect to a buddy by entering the code they shared.
   * Returns "ok" | "invalid_code" | "already_connected".
   */
  connectBuddy: (code: string, name: string) => "ok" | "invalid_code" | "already_connected";
  /** Remove a real buddy connection. */
  disconnectBuddy: (id: string) => void;
  /**
   * Mark that your buddy checked in today (can only be called once per day).
   * Returns false if already confirmed today.
   */
  confirmBuddyCheckin: (buddyId: string) => boolean;
  sendEventFeedback: (f: Omit<EventFeedback, "id" | "createdAt">) => void;
  trip: Trip | null;
  travelActive: boolean;
  activeTravelPlan: TravelPlan | null;
  setTrip: (t: Omit<Trip, "id" | "createdAt">) => void;
  clearTrip: () => void;
  toggleTravelActive: (active: boolean) => void;
  /** Last-seen rehab phase label per case id — used to detect phase transitions. */
  rehabLastSeenPhase: Record<string, string>;
  /** Call when the Coach has shown the user their current rehab phase. */
  markRehabPhaseSeen: (caseId: string, phaseLabel: string) => void;
  reseed: () => void;
  /** Seed the demo ACL rehab case (8 weeks post-OP, 14 entries). Callable from
   *  dev/demo menus and automatically wired into `reseed()`. */
  seedRehabDemo: () => void;
  demoMode: boolean;
  setDemoMode: (on: boolean) => void;
  /** ISO string of when the 30-day demo mode expires. Null when not in demo. */
  demoExpiresAt: string | null;
  setDemoExpiresAt: (v: string | null) => void;
  enableAllConsents: () => void;
  resilienzStartDate: string | null;
  startResilienzProgram: () => void;
  resetResilienzProgram: () => void;

  // ---- Guidance System -------------------------------------------------------
  /** IDs of all guidance items (tour steps, tips, recap) the user has seen. */
  seenGuidance: string[];
  /** Mark a guidance item as seen (persisted, never shown again). */
  markGuidanceSeen: (id: string) => void;
  /** Reset all guidance so the user sees the tour again from scratch. */
  resetGuidance: () => void;

  /** Morning reminder time in "HH:MM" format (24-hour). Default "08:00". */
  reminderTime: string;
  /** Update the morning reminder time. Persisted to AsyncStorage. */
  setReminderTime: (t: string) => void;

  /**
   * Per-pillar opt-in for the local routine reminder notification (max. one
   * reminder per day per pillar). Default: no entry = off — the user must
   * explicitly enable it per pillar in the profile settings, and delivery
   * additionally requires consent block "I". `time: null` means "automatic":
   * derived from the routine's earliest step time window.
   */
  routineReminders: Partial<Record<PillarKey, RoutineReminderSetting>>;
  /** Patch a pillar's routine reminder setting. Persisted to AsyncStorage. */
  setRoutineReminder: (pillar: PillarKey, patch: Partial<RoutineReminderSetting>) => void;

  selectedTier: EntitlementTier;
  subscriptionStatus: SubscriptionStatus;
  isTestPlan: boolean;
  setSelectedTier: (tier: EntitlementTier) => void;
  /** Current weather state for the user's location (Munich demo coords). Status
   *  is "idle" until the fetch resolves; consumers must check status before use. */
  weather: WeatherState;
  /** Device location state. Status is "idle" until the user explicitly requests it. */
  userLocation: UserLocationState;
  /** Request device location permission and get coordinates for weather. */
  requestWeatherLocation: () => Promise<void>;

  // ---- Cloud Sync -----------------------------------------------------------
  /**
   * Monotonic timestamp (ms) of the last local `persist()` call. The
   * AppStateSyncManager watches this to schedule debounced server uploads.
   * 0 = no local change since hydration.
   */
  lastPersistAt: number;
  /**
   * Apply a server-downloaded snapshot to local state. Should only be called
   * when the server snapshot is verified to be newer than the local state.
   * The score is never affected — it is always recomputed deterministically.
   */
  applyServerSnapshot: (payload: unknown) => void;

  // ---- Score-Feedback-Kreislauf (Shop & Bookings → Track) --------------------
  /** Pending + activated tracking suggestions from shop orders and bookings. */
  loopSuggestions: PillarLoopSuggestion[];
  /** Add a new loop suggestion (idempotent: same id is ignored). */
  addLoopSuggestion: (s: PillarLoopSuggestion) => void;
  /** Mark a suggestion as activated (sets activatedAt timestamp). */
  activateLoopSuggestion: (id: string) => void;
  /** Permanently dismiss a loop suggestion. */
  dismissLoopSuggestion: (id: string) => void;
}

const FoodLoopContext = createContext<FoodLoopState | null>(null);

const BUDDY_STORAGE_KEY = "foodloop_buddy_v1";
const REHAB_PHASE_KEY = "foodloop_rehab_phase_v1";

interface BuddyPersisted {
  myInviteCode: string;
  realBuddies: RealBuddy[];
}

interface Persisted {
  profile: UserProfile;
  healthProfile: HealthProfile;
  consents: ConsentBlock[];
  sources: DataSource[];
  completedPlan: string[];
  cart: CartLine[];
  purchases: PurchaseEvent[];
  productUsage: ProductUsageEvent[];
  productDismissals: Record<string, number>;
  walletEntries: WalletEntry[];
  rewardRedemptions: RewardRedemption[];
  bookings: Booking[];
  sessionRatings: SessionRating[];
  partnerSuggestions: PartnerSuggestion[];
  matchFeedback: MatchFeedback[];
  shopRequests?: ShopRequest[];
  onboarded: boolean;
  joinedChallenges: string[];
  likedPosts: string[];
  feedPosts: FeedPost[];
  postReactions: Record<string, FeedReactionId[]>;
  joinedGroups: string[];
  eventRSVPs: string[];
  buddyConnections: string[];
  eventFeedback: EventFeedback[];
  challengeCheckins: ChallengeCheckin[];
  reportedPosts: string[];
  leaderboardOptIn: boolean;
  breathworkHapticsEnabled?: boolean;
  breathworkAudioEnabled?: boolean;
  checkin: DailyCheckin | null;
  checkinHistory: DailyCheckin[];
  loggedMeals: LoggedMeal[];
  foodLogs: FoodLog[];
  mealPlanLogs: MealPlanLog[];
  mealFavorites: MealFavorite[];
  standardMeals?: StandardMeal[];
  fuelIntakes: FuelIntake[];
  userSupplements?: CustomSupplement[];
  /** Legacy single-Fuel-routine keys (pre pillar-routines) — read for migration only. */
  fuelRoutine?: LegacyFuelRoutine | null;
  fuelRoutineProgress?: RoutineProgress | null;
  pillarRoutines?: Partial<Record<PillarKey, PillarRoutine>>;
  pillarRoutineProgress?: Partial<Record<PillarKey, RoutineProgress>>;
  gutHealthQuickSources?: GutHealthQuickSource[];
  /**
   * Removal tombstones for custom/shop gut sources (id → removedAt ms).
   * Persisted so the cross-device snapshot merge can suppress deliberately
   * removed entries instead of resurrecting them via the id-union merge.
   */
  gutSourceTombstones?: Record<string, number>;
  /** Removal tombstones for own supplements (id → removedAt ms) — same pattern. */
  supplementTombstones?: Record<string, number>;
  /** Removal tombstones for fuel intakes (id → removedAt ms) — same pattern. */
  fuelIntakeTombstones?: Record<string, number>;
  /** Removal tombstones for meal favorites (id → removedAt ms) — same pattern. */
  mealFavoriteTombstones?: Record<string, number>;
  /** Removal tombstones for Standardmahlzeiten (id → removedAt ms) — same pattern. */
  standardMealTombstones?: Record<string, number>;
  /** Removal tombstones for workout templates (id → removedAt ms) — same pattern. */
  workoutTemplateTombstones?: Record<string, number>;
  workoutSessions: WorkoutSession[];
  runSessions: RunSession[];
  savedWorkoutTemplates?: WorkoutTemplate[];
  runActivities?: RunActivity[];
  runningPlan?: RunningPlan | null;
  runningGoal?: RunningGoal | null;
  moveGoal?: MoveGoal | null;
  periodizedPlan?: PeriodizedPlan | null;
  protocolCompletions: PillarProtocolCompletion[];
  weightLogs: WeightLog[];
  sleepLogs?: SleepLog[];
  trip: Trip | null;
  travelActive: boolean;
  rehabCase: RehabCase | null;
  rehabEntries: RehabEntry[];
  recoveryConfig: RecoveryConfig;
  recoveryLogs: RecoveryWindowLog[];
  coachRole: CoachRoleId;
  coachMemory: CoachMemory;
  coachDailyUsage: CoachDailyUsage;
  autopilotEnabled: boolean;
  autopilotDecisions: AutopilotDecision[];
  autopilotNotifications?: Record<string, string>;
  demoMode: boolean;
  selectedTier: EntitlementTier;
  subscriptionStatus: SubscriptionStatus;
  isTestPlan: boolean;
  labEntries?: LabEntry[];
  resilienzStartDate: string | null;
  seenGuidance?: string[];
  reminderTime?: string;
  /** Legacy (pre per-pillar reminders): migrated into `routineReminders.fuel` on hydrate. */
  fuelRoutineReminderEnabled?: boolean;
  /** Legacy (pre per-pillar reminders): migrated into `routineReminders.fuel` on hydrate. */
  fuelRoutineReminderTime?: string | null;
  routineReminders?: Partial<Record<PillarKey, RoutineReminderSetting>>;
  loopSuggestions?: PillarLoopSuggestion[];
  demoExpiresAt: string | null;
}

// München city centre — fallback used for the Connect map, partner data, and
// weather when the user has not granted location permission.
const DEMO_WEATHER_COORDS = { lat: 48.137, lng: 11.576 };

export function FoodLoopProvider({ children }: { children: React.ReactNode }) {
  const getToken = useStableGetToken();
  const baseHistory = useMemo(() => generateHistory(), []);

  // Location is requested on-demand only (not on cold start). When granted the
  // real device coords are forwarded to useWeather; otherwise the München demo
  // default is used so the hook never sits idle.
  const userLocationState = useUserLocation();
  const weatherCoords = userLocationState.coords ?? DEMO_WEATHER_COORDS;

  // Non-blocking: status stays "idle" → "loading" → "ready" | "unavailable".
  // All consumers must guard on status === "ready" before using the data.
  const weather = useWeather(weatherCoords);
  const [checkin, setCheckin] = useState<DailyCheckin | null>(null);
  // Archived once a past day's checkin rolls over so the Mind-Verlauf keeps
  // showing it. Never rewritten in place (append-only, ordered by date).
  const [checkinHistory, setCheckinHistory] = useState<DailyCheckin[]>([]);
  const [watchCheckin, setWatchCheckin] = useState<
    { at: number; scoreBefore: number; scoreDelta: number } | null
  >(null);
  const [loggedMeals, setLoggedMeals] = useState<LoggedMeal[]>([]);
  const [foodLogs, setFoodLogs] = useState<FoodLog[]>([]);
  const [mealPlanLogs, setMealPlanLogs] = useState<MealPlanLog[]>([]);
  const [mealFavorites, setMealFavorites] = useState<MealFavorite[]>([]);
  // Standardmahlzeiten start with the three demo seeds; a persisted value
  // (including an explicitly emptied list) always wins after hydration.
  const [standardMeals, setStandardMeals] = useState<StandardMeal[]>(demoStandardMeals);
  const [fuelIntakes, setFuelIntakes] = useState<FuelIntake[]>([]);
  const [userSupplements, setUserSupplements] = useState<CustomSupplement[]>([]);
  const [pillarRoutines, setPillarRoutines] = useState<Partial<Record<PillarKey, PillarRoutine>>>({});
  const [pillarRoutineProgress, setPillarRoutineProgress] = useState<Partial<Record<PillarKey, RoutineProgress>>>({});
  // Curated defaults always come fresh from code (info texts stay updatable);
  // hydration re-appends persisted custom/shop entries by id.
  const [gutHealthQuickSources, setGutHealthQuickSources] = useState<GutHealthQuickSource[]>(
    DEFAULT_GUT_HEALTH_SOURCES,
  );
  // Removal tombstones (id → removedAt ms) so a source removed on this device
  // stays removed after a sync merge with another device's snapshot.
  const [gutSourceTombstones, setGutSourceTombstones] = useState<Record<string, number>>({});
  // Same tombstone pattern for the other deliberately deletable, long-lived
  // id-keyed lists: own supplements, fuel intakes and meal favorites.
  const [supplementTombstones, setSupplementTombstones] = useState<Record<string, number>>({});
  const [fuelIntakeTombstones, setFuelIntakeTombstones] = useState<Record<string, number>>({});
  const [mealFavoriteTombstones, setMealFavoriteTombstones] = useState<Record<string, number>>({});
  const [standardMealTombstones, setStandardMealTombstones] = useState<Record<string, number>>({});
  const [workoutTemplateTombstones, setWorkoutTemplateTombstones] = useState<Record<string, number>>({});
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>([]);
  const [sleepLogs, setSleepLogs] = useState<SleepLog[]>([]);
  const [workoutSessions, setWorkoutSessions] = useState<WorkoutSession[]>([]);
  const [runSessions, setRunSessions] = useState<RunSession[]>([]);
  const [savedWorkoutTemplates, setSavedWorkoutTemplates] = useState<WorkoutTemplate[]>([]);
  const [labEntries, setLabEntries] = useState<LabEntry[]>([]);
  const [runActivities, setRunActivitiesState] = useState<RunActivity[]>(demoRunActivities);
  const [runningPlan, setRunningPlanState] = useState<RunningPlan | null>(demoRunningPlan);
  const [runningGoal, setRunningGoalState] = useState<RunningGoal | null>(demoRunningGoal);
  const [moveGoal, setMoveGoalState] = useState<MoveGoal | null>(null);
  const [periodizedPlan, setPeriodizedPlanState] = useState<PeriodizedPlan | null>(null);
  const [protocolCompletions, setProtocolCompletions] = useState<
    PillarProtocolCompletion[]
  >([]);
  const [trip, setTripState] = useState<Trip | null>(null);
  const [travelActive, setTravelActive] = useState(false);
  const [rehabCase, setRehabCase] = useState<RehabCase | null>(null);
  const [rehabEntries, setRehabEntries] = useState<RehabEntry[]>([]);
  const [rehabLastSeenPhase, setRehabLastSeenPhaseState] = useState<Record<string, string>>({});
  const [recoveryConfig, setRecoveryConfig] = useState<RecoveryConfig>(
    DEFAULT_RECOVERY_CONFIG,
  );
  const [recoveryLogs, setRecoveryLogs] = useState<RecoveryWindowLog[]>([]);
  const [demoMode, setDemoModeState] = useState(false);
  const [demoExpiresAt, setDemoExpiresAtState] = useState<string | null>(null);
  const [coachMemory, setCoachMemory] = useState<CoachMemory>({});
  const [coachDailyUsage, setCoachDailyUsage] = useState<CoachDailyUsage>({
    date: "",
    count: 0,
  });
  const [autopilotEnabled, setAutopilotEnabledState] = useState(false);
  const [selectedTier, setSelectedTierState] = useState<EntitlementTier>("free");
  const [subscriptionStatus, setSubscriptionStatusState] = useState<SubscriptionStatus>("none");
  const [isTestPlan, setIsTestPlanState] = useState(false);
  const [autopilotDecisions, setAutopilotDecisions] = useState<
    AutopilotDecision[]
  >([]);
  const [autopilotNotifications, setAutopilotNotifications] = useState<
    Record<string, string>
  >({});
  const [resilienzStartDate, setResilienzStartDate] = useState<string | null>(null);

  // ---- Score-Feedback-Kreislauf ----------------------------------------------
  const [loopSuggestions, setLoopSuggestions] = useState<PillarLoopSuggestion[]>([]);

  // ---- Guidance System --------------------------------------------------------
  const [seenGuidance, setSeenGuidance] = useState<string[]>([]);

  // ---- Notification Settings -------------------------------------------------
  const [reminderTime, setReminderTimeState] = useState("08:00");
  const [routineReminders, setRoutineRemindersState] = useState<
    Partial<Record<PillarKey, RoutineReminderSetting>>
  >({});

  // Real tandem buddies — stored under a separate key so they survive demo resets.
  const [myInviteCode, setMyInviteCode] = useState<string>(() => generateInviteCode());
  const [realBuddies, setRealBuddies] = useState<RealBuddy[]>([]);

  // ---- Widget Board -----------------------------------------------------------
  const WIDGET_STORAGE_KEY = "@foodloop/widgets";
  const [widgetConfig, setWidgetConfig] = useState<WidgetConfig>({
    ids: [...DEFAULT_WIDGET_ORDER],
    hidden: [],
  });

  // Declared here (before the `today` memo) so profile targets are readable
  // within the same render cycle.
  const [healthProfile, setHealthProfile] =
    useState<HealthProfile>(demoHealthProfile);

  // Today's metrics = generated baseline, overridden by the subjective check-in
  // and augmented by meals logged today (Foto-Logging). The score is genuinely
  // recomputed from these inputs — both are daily hooks that move the
  // deterministic Biological Score.
  const today = useMemo<DayMetrics>(() => {
    const base = baseHistory[baseHistory.length - 1];
    let day: DayMetrics = base;

    // Apply user-personalised nutrition targets from the health profile.
    // This lets "Ziele anpassen" changes flow into the Fuel pillar score
    // (protein ratio, calorie deviation) without touching the score formula.
    day = {
      ...day,
      proteinTarget: healthProfile.nutrition.proteinTarget,
      calorieTarget: healthProfile.nutrition.calorieTarget,
    };
    // Only apply a check-in that belongs to today's date (auto-expires on rollover).
    if (checkin && checkin.date === base.date) {
      day = {
        ...day,
        subjectiveRecovery: checkin.recovery,
        soreness: checkin.soreness,
        stress: checkin.stress,
        mood: checkin.mood,
        focus: checkin.focus,
        breathworkDone: base.breathworkDone || checkin.breathwork,
        // Extended dimensions flow into the score only when the check-in carries
        // them (undefined = neutral, so older check-ins stay score-stable).
        energy: checkin.energy,
        anxiety: checkin.anxiety,
        sleepQuality: checkin.sleepQuality,
      };
    }
    // All executable actions (meals, food logs, workout/run sessions, completed
    // protocols) are folded into today's INPUTS via the single deterministic
    // feedback loop. Date-gated, so they auto-expire on a day rollover. The
    // Biological Score then genuinely recomputes from these inputs.
    day = applyActionsToDay(day, {
      loggedMeals,
      foodLogs,
      fuelIntakes,
      workoutSessions,
      runSessions,
      protocolCompletions,
      recoveryLogs,
    });
    // Own supplement stack defined → supplement adherence is taken/total from
    // TODAY's intakes (date-gated = daily reset), replacing the seeded/additive
    // value. No stack → null → keep the existing AI/demo path untouched.
    const ownAdherence = customSupplementAdherence(userSupplements, fuelIntakes, base.date);
    if (ownAdherence !== null) {
      day = { ...day, supplementAdherence: ownAdherence };
    }
    // If the user logged a weight for today, override the seeded value so
    // metabolismFingerprint sees the real measurement. Most-recent entry wins.
    const todayWeightLog = weightLogs
      .filter((w) => w.date === base.date)
      .sort((a, b) => b.at - a.at)[0];
    if (todayWeightLog) {
      day = { ...day, weightKg: todayWeightLog.kg };
    }
    // If the user manually entered last night's sleep, override sleepDuration so
    // the Recover score uses the real measurement instead of the seeded demo value.
    // Math lives in lib/sleepOverride.ts so the regression test covers it.
    day = applySleepLogOverride(day, sleepLogs);
    return day;
  }, [
    baseHistory,
    healthProfile,
    checkin,
    loggedMeals,
    foodLogs,
    fuelIntakes,
    userSupplements,
    weightLogs,
    sleepLogs,
    workoutSessions,
    runSessions,
    protocolCompletions,
    recoveryLogs,
  ]);

  const history = useMemo(
    () => [...baseHistory.slice(0, -1), today],
    [baseHistory, today],
  );
  // Base score (without the Score-to-Cart impact) — used only to seed the plan.
  const baseScore = useMemo(
    () => computeScore(today, baseHistory.slice(0, -1)),
    [today, baseHistory],
  );

  const [profile, setProfile] = useState<UserProfile>(annaProfile);
  const [account, setAccountState] = useState<Account | null>(null);
  const [consents, setConsents] = useState<ConsentBlock[]>(defaultConsents);
  const [sources, setSources] = useState<DataSource[]>(defaultSources);
  const [audit] = useState<AuditEntry[]>(defaultAudit);
  const [plan, setPlan] = useState<PlanAction[]>(() =>
    buildDailyPlan(baseScore),
  );
  const [coachMessages, setCoachMessages] = useState<CoachMessage[]>([]);
  const [coachRole, setCoachRoleState] = useState<CoachRoleId>("balanced");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [purchases, setPurchases] = useState<PurchaseEvent[]>([]);
  const [productUsage, setProductUsage] = useState<ProductUsageEvent[]>([]);
  const [productDismissals, setProductDismissals] = useState<
    Record<string, number>
  >({});
  const [walletEntries, setWalletEntries] = useState<WalletEntry[]>(demoWallet);
  const [rewardRedemptions, setRewardRedemptions] = useState<
    RewardRedemption[]
  >([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [sessionRatings, setSessionRatings] = useState<SessionRating[]>([]);
  const [partnerSuggestions, setPartnerSuggestions] = useState<
    PartnerSuggestion[]
  >([]);
  const [matchFeedback, setMatchFeedback] = useState<MatchFeedback[]>([]);
  const [shopRequests, setShopRequests] = useState<ShopRequest[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [loopyBadgeCount, setLoopyBadgeCount] = useState(0);
  const [joinedChallenges, setJoinedChallenges] = useState<string[]>([]);
  const [likedPosts, setLikedPosts] = useState<string[]>([]);
  const [feedPosts, setFeedPosts] = useState<FeedPost[]>([]);
  const [postReactions, setPostReactions] = useState<
    Record<string, FeedReactionId[]>
  >({});
  const [joinedGroups, setJoinedGroups] = useState<string[]>([]);
  const [eventRSVPs, setEventRSVPs] = useState<string[]>([]);
  const [buddyConnections, setBuddyConnections] = useState<string[]>([]);
  const [eventFeedback, setEventFeedback] = useState<EventFeedback[]>([]);
  const [challengeCheckins, setChallengeCheckins] = useState<ChallengeCheckin[]>([]);
  const [reportedPosts, setReportedPosts] = useState<string[]>([]);
  const [leaderboardOptIn, setLeaderboardOptInState] = useState(false);
  const [breathworkHapticsEnabled, setBreathworkHapticsEnabledState] = useState(true);
  const [breathworkAudioEnabled, setBreathworkAudioEnabledState] = useState(true);

  // ---- Score-to-Cart feedback loop -------------------------------------------
  // Completed Connect sessions (past bookings) resolved to their pillar, plus
  // finished plan actions, plus purchase/usage events feed the capped impact.
  const scoreImpact = useMemo<ImpactSummary>(() => {
    const todayDate = today.date;
    const sessions: CompletedSession[] = bookings
      .filter((b) => b.dateISO < todayDate)
      .map((b) => {
        const partner = demoPartners.find((p) => p.id === b.partnerId);
        return {
          id: b.id,
          pillar: partner?.pillar ?? "move",
          date: b.dateISO,
        };
      });
    const planProtocols: CompletedProtocol[] = plan
      .filter((a) => a.done)
      .map((a) => ({ id: a.id, pillar: a.pillar, date: todayDate }));
    // Completed library/player protocols carry over on FOLLOWING days only
    // (date < today). Today's effect already lands via the raw-metric feedback
    // loop, so excluding today here prevents double-counting while still
    // delivering the documented "next-morning" recover nudge.
    const completionProtocols: CompletedProtocol[] = protocolCompletions
      .filter((p) => p.date < todayDate)
      .map((p) => ({ id: p.id, pillar: p.pillar, date: p.date }));
    // A KEPT recovery window earns its Recover benefit the NEXT morning (you
    // slept protected), so it carries forward like a completed protocol — capped
    // by the same scoreImpact path. Overrides are neutral and never counted.
    const recoveryProtocols: CompletedProtocol[] = recoveryLogs
      .filter((r) => r.outcome === "kept" && r.date < todayDate)
      .map((r) => ({ id: `rec_${r.id}`, pillar: "recover" as const, date: r.date }));
    const protocols = [
      ...planProtocols,
      ...completionProtocols,
      ...recoveryProtocols,
    ];
    return computeImpactSummary({
      todayDate,
      baseConfidence: baseScore.confidence,
      purchases,
      usage: productUsage,
      sessions,
      protocols,
    });
  }, [today.date, bookings, plan, baseScore.confidence, purchases, productUsage, protocolCompletions, recoveryLogs]);

  const score = useMemo(
    () => computeScore(today, baseHistory.slice(0, -1), scoreImpact.perPillar),
    [today, baseHistory, scoreImpact],
  );

  // Latest score total kept in a ref so applyPendingWatchCheckin can read the
  // pre-check-in value without re-registering its AppState listener on every
  // recompute.
  const scoreTotalRef = useRef(score.total);
  useEffect(() => {
    scoreTotalRef.current = score.total;
  }, [score.total]);

  // After a Watch check-in is applied the score recomputes on the next render;
  // fold the resulting delta into the watchCheckin flag so the Today screen can
  // animate it. Frozen after a short window so unrelated later recomputes don't
  // retroactively rewrite the wrist-input delta.
  useEffect(() => {
    setWatchCheckin((prev) => foldWatchCheckinDelta(prev, score.total));
  }, [score.total]);

  const clearWatchCheckin = useCallback(() => setWatchCheckin(null), []);

  // Dezente System-Rückmeldung: nach einem Recompute (Check-in, Logging,
  // abgeschlossenes Protokoll …) wird der neue Score kurz quittiert. Der erste
  // Wert nach der Hydration wird übersprungen, schnelle Folgeänderungen werden
  // zu EINER Quittung entprellt, damit es ruhig statt aufdringlich bleibt.
  const scoreToastRef = useRef<ScoreToastController | null>(null);
  if (scoreToastRef.current === null) {
    scoreToastRef.current = new ScoreToastController({
      emit: ({ total }) =>
        showToast({
          message: "Score neu berechnet",
          detail: `Biological Score ${total}`,
          icon: "refresh-cw",
        }),
    });
  }
  useEffect(() => {
    const controller = scoreToastRef.current!;
    controller.push(hydrated, score.total);
    return () => controller.cancel();
  }, [hydrated, score.total]);

  // ---- Demo rehab auto-seed ---------------------------------------------------
  // When the app loads for the first time in demo mode and no rehab case was
  // persisted (e.g. fresh install or after clearing storage), seed the ACL demo
  // case automatically so the Rehab Coach card is visible on the first launch.
  // The ref prevents re-seeding if the user later clears their own case.
  const rehabAutoSeeded = useRef(false);
  useEffect(() => {
    if (!hydrated) return;
    if (!demoMode) return;
    if (rehabCase !== null) return;
    if (rehabAutoSeeded.current) return;
    rehabAutoSeeded.current = true;
    const todayISO = baseHistory[baseHistory.length - 1].date;
    const { rehabCase: demoCase, rehabEntries: demoEntries } = seedDemoRehabCase(todayISO);
    setRehabCase(demoCase);
    setRehabEntries(demoEntries);
    persist({ rehabCase: demoCase, rehabEntries: demoEntries });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  // ---- Loopy New-Pattern Badge -----------------------------------------------
  // After hydration, compare current High-confidence patterns against the set
  // the user has already seen. Any new ones → bump the badge count and fire a
  // local notification (idempotent: each pattern ID fires at most once).
  useEffect(() => {
    if (!hydrated) return;
    const patterns = computeTwinPatterns(history);
    loadSeenPatternIds().then((seenIds) => {
      const count = computeLoopyBadgeCount(patterns, seenIds);
      setLoopyBadgeCount(count);
      if (count > 0) {
        maybeFireLoopyNotification(patterns).catch(() => {});
      }
    }).catch(() => {});
  }, [hydrated, history]);

  const clearLoopyBadge = useCallback(() => {
    const patterns = computeTwinPatterns(history);
    markHighPatternsSeen(patterns).catch(() => {});
    setLoopyBadgeCount(0);
  }, [history]);

  // ---- iOS Widget & Apple Watch snapshot ------------------------------------
  // Schreibt einen schlanken Snapshot in die App Group UserDefaults, damit
  // WidgetKit-Widgets und die Watch-App denselben deterministischen Score
  // anzeigen wie die App. Wird nach jedem Score-Recompute (Check-in, Logging …)
  // ausgelöst und triggert WidgetCenter.reloadAllTimelines() — kein zweiter
  // Rechenpfad, nur Visualisierung. Auf Android und Web ist dies ein no-op.
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const snap = buildWidgetSnapshot(score);
    void writeWidgetSnapshot(snap);
  }, [score]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Community: Relative Performance Index --------------------------------
  // Deterministic, recovery-aware improvement index vs. the user's OWN baseline.
  // Recomputes live when the score moves; NEVER changes the Biological Score.
  const rpi = useMemo<RpiBreakdown>(() => computeRpi(history, score), [history, score]);

  // ---- FoodLoop Life Score ---------------------------------------------------
  // The composite that frames the big value: the dominant scientific pillars
  // (80 %) plus three supplementary, equally deterministic sub-scores (20 %) —
  // Consistency, Social and Lifestyle — derived only from existing demo data.
  const lifeSignals = useMemo<LifeScoreSignals>(() => {
    const todayDate = today.date;
    const loggedActionsToday =
      loggedMeals.filter((m) => m.date === todayDate).length +
      foodLogs.filter((f) => f.date === todayDate).length +
      workoutSessions.filter((s) => s.date === todayDate).length +
      runSessions.filter((r) => r.date === todayDate).length +
      protocolCompletions.filter((p) => p.date === todayDate).length;
    return {
      joinedGroups: joinedGroups.length,
      buddyConnections: buddyConnections.length,
      joinedChallenges: joinedChallenges.length,
      eventRSVPs: eventRSVPs.length,
      likedPosts: likedPosts.length,
      bookings: bookings.length,
      communityReach: communityReachOf(demoGroups),
      checkinToday: !!checkin && checkin.date === todayDate,
      loggedActionsToday,
    };
  }, [
    today.date,
    loggedMeals,
    foodLogs,
    workoutSessions,
    runSessions,
    protocolCompletions,
    joinedGroups,
    buddyConnections,
    joinedChallenges,
    eventRSVPs,
    likedPosts,
    bookings,
    checkin,
  ]);

  const lifeScore = useMemo<LifeScoreResult>(() => {
    // Yesterday's Life Score (ambient social baseline) for the trend delta.
    const series = buildLifeScoreSeries(history, lifeSignals, 2);
    const prevTotal = series.length >= 2 ? series[0].total : null;
    return computeLifeScore(score, history, lifeSignals, prevTotal);
  }, [score, history, lifeSignals]);

  // Deterministic Travel-Mode plan, derived only when a trip is set and active.
  const activeTravelPlan = useMemo<TravelPlan | null>(() => {
    if (!trip || !travelActive) return null;
    return buildTravelPlan(trip, today, history, score.pillars.recover.score);
  }, [trip, travelActive, today, history, score]);

  // Deterministic 90-day Life Score trend for the "Score-Verlauf" chart, so the
  // trend tracks the same composite value that headlines Today / Score-Detail.
  const lifeScoreSeries = useMemo(
    () => buildLifeScoreSeries(history, lifeSignals, 90),
    [history, lifeSignals],
  );

  // Deterministic 90-day sub-score series (Consistency / Lifestyle / Social)
  // for the sub-score sparklines in the Life Score trend chart.
  const subScoreSeries = useMemo(
    () => buildSubScoreSeries(history, lifeSignals, 90),
    [history, lifeSignals],
  );

  const walletAvail = useMemo(
    () => walletAvailableCents(walletEntries),
    [walletEntries],
  );

  // ---- Rewards: deterministically derived earn ledger ------------------------
  // Earn entries are a pure function of state (never persisted), so a reload can
  // never double-award. The score series feeds the consistency / improvement
  // rules; everything else reads the central action state.
  const rewardEarnEntries = useMemo<RewardEarnEntry[]>(() => {
    const series = buildScoreSeries(history, EARN_WINDOW_DAYS + 1);
    const ctx: RewardContext = {
      todayDate: today.date,
      history: history.map((d) => ({
        date: d.date,
        sleepDuration: d.sleepDuration,
        subjectiveRecovery: d.subjectiveRecovery,
      })),
      scoreSeries: series,
      checkin,
      loggedMeals,
      foodLogs,
      workoutSessions,
      runSessions,
      protocolCompletions,
      bookings,
      joinedChallenges,
      challenges: demoChallenges,
      challengeCheckins: challengeCheckins.map((ci) => ({
        challengeId: ci.challengeId,
        date: ci.date,
      })),
    };
    return computeEarnEntries(ctx);
  }, [
    history,
    today.date,
    checkin,
    loggedMeals,
    foodLogs,
    workoutSessions,
    runSessions,
    protocolCompletions,
    bookings,
    joinedChallenges,
    challengeCheckins,
  ]);

  const rewardsEarnedTotal = useMemo(
    () => rewardEarnEntries.reduce((s, e) => s + e.points, 0),
    [rewardEarnEntries],
  );

  const rewardsPoints = useMemo(
    () => rewardsBalance(rewardEarnEntries, rewardRedemptions),
    [rewardEarnEntries, rewardRedemptions],
  );

  // Load product catalog from API; fall back to demoProducts while loading or on error.
  const shopProductsResult = useShopProducts();
  const catalogProducts =
    shopProductsResult.status === "ok" ? shopProductsResult.products : demoProducts;

  const shopRecommendations = useMemo<ProductRecommendation[]>(() => {
    const ctx: ShopContext = {
      score,
      profile,
      products: catalogProducts,
      consents,
      purchases,
      usage: productUsage,
      dismissals: productDismissals,
    };
    return buildShopRecommendations(ctx, 6);
  }, [score, profile, catalogProducts, consents, purchases, productUsage, productDismissals]);

  const topShopRec = useMemo<ProductRecommendation | null>(() => {
    const ctx: ShopContext = {
      score,
      profile,
      products: catalogProducts,
      consents,
      purchases,
      usage: productUsage,
      dismissals: productDismissals,
    };
    return topShopRecommendation(ctx);
  }, [score, profile, catalogProducts, consents, purchases, productUsage, productDismissals]);

  // Gentle reminder to close the loop: a purchase with a routine added but no
  // usage feedback yet (after a few days, within a window). At most one at a time.
  const feedbackReminder = useMemo<FeedbackReminder | null>(
    () =>
      pendingFeedbackReminder({
        purchases,
        usage: productUsage,
        todayDate: today.date,
      }),
    [purchases, productUsage, today.date],
  );

  // The active rehab daily recommendation (deterministic), derived from the
  // most recent rehab log and today's Recover score.
  const rehabDaily = useMemo(() => {
    if (!rehabCase || !rehabCase.active) return null;
    return rehabDailyRecommendation({
      caseType: rehabCase.type,
      entry: rehabLatestEntry(rehabEntries, today.date),
      recoverScore: score.pillars.recover.score,
    });
  }, [rehabCase, rehabEntries, today.date, score.pillars.recover.score]);

  // Combine the score-driven actions with at most one shop recommendation, then
  // fold in the active rehab case: it pins a top recommendation and, while pain
  // is elevated, deterministically removes high-intensity Move recommendations.
  // Derive a deterministic per-user preference profile from the prioritised
  // onboarding goals (rank 1 first). It only re-weights how well each
  // recommendation fits the user (preferenceFit) — it never changes the score.
  const preferenceProfile = useMemo(() => {
    const fromGoals = [...healthProfile.goalPriorities]
      .sort((a, b) => a.rank - b.rank)
      .map((g) => goalPillar(g.goalId))
      .filter((p): p is PillarKey => p !== null);
    // Onboarding "problems" refine the goal-derived pillars: they're appended
    // after (buildPreferenceProfile keeps the first-seen, i.e. highest-rank,
    // occurrence of each pillar), so an explicit goal always outranks a
    // problem tag but a problem can still surface a pillar no goal named.
    const fromProblems = problemPillars(healthProfile.problems);
    // The life situation (context bucket + daily rhythm) is the lowest-
    // priority signal: it only surfaces a pillar goals/problems didn't
    // already name, e.g. shift work nudging Recover for someone who picked
    // an unrelated top goal.
    const fromSituation = lifeSituationPillars({
      lifeContext: healthProfile.lifeContext,
      dailyPattern: healthProfile.dailyPattern,
    });
    const goalPillars = [...fromGoals, ...fromProblems, ...fromSituation];
    return buildPreferenceProfile({ goalPillars });
  }, [
    healthProfile.goalPriorities,
    healthProfile.problems,
    healthProfile.lifeContext,
    healthProfile.dailyPattern,
  ]);

  const recommendations = useMemo<Recommendation[]>(() => {
    const base = buildRecommendations(score, preferenceProfile);
    const withShop = topShopRec
      ? [...base, shopRecToRecommendation(topShopRec)]
      : base;
    const ranked = withShop.sort((a, b) => b.priority - a.priority).slice(0, 4);
    return applyRehabToRecommendations(ranked, rehabCase, rehabDaily).slice(0, 4);
  }, [score, preferenceProfile, topShopRec, rehabCase, rehabDaily]);

  // hydrate
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        try {
          const p: Persisted = JSON.parse(raw);
          if (p.profile) setProfile(p.profile);
          // Merge any health-profile fields added since the cache was written
          // over the current defaults so returning users never lose data and
          // always pick up newly added profile fields.
          if (p.healthProfile)
            setHealthProfile(mergeHealthProfile(p.healthProfile));
          if (p.consents) {
            // Merge any consent blocks added since the cache was written so
            // new opt-ins always appear.
            const byId = new Map(p.consents.map((b) => [b.id, b]));
            setConsents(
              defaultConsents.map((d) => byId.get(d.id) ?? d),
            );
          }
          if (p.sources) setSources(p.sources);
          if (p.cart) setCart(p.cart);
          if (p.purchases) setPurchases(p.purchases);
          if (p.productUsage) setProductUsage(p.productUsage);
          if (p.productDismissals) setProductDismissals(p.productDismissals);
          if (p.walletEntries?.length) setWalletEntries(p.walletEntries);
          if (p.rewardRedemptions?.length)
            setRewardRedemptions(p.rewardRedemptions);
          if (p.bookings) setBookings(p.bookings);
          if (p.sessionRatings) setSessionRatings(p.sessionRatings);
          if (p.partnerSuggestions) setPartnerSuggestions(p.partnerSuggestions);
          if (p.matchFeedback) setMatchFeedback(p.matchFeedback);
          if (p.shopRequests?.length) setShopRequests(p.shopRequests);
          if (p.onboarded) setOnboarded(true);
          if (p.joinedChallenges) setJoinedChallenges(p.joinedChallenges);
          if (p.likedPosts) setLikedPosts(p.likedPosts);
          if (p.feedPosts) setFeedPosts(p.feedPosts);
          if (p.postReactions) setPostReactions(p.postReactions);
          if (p.joinedGroups) setJoinedGroups(p.joinedGroups);
          if (p.eventRSVPs) setEventRSVPs(p.eventRSVPs);
          if (p.buddyConnections) setBuddyConnections(p.buddyConnections);
          if (p.eventFeedback) setEventFeedback(p.eventFeedback);
          if (p.challengeCheckins) setChallengeCheckins(p.challengeCheckins);
          if (p.reportedPosts) setReportedPosts(p.reportedPosts);
          if (typeof p.leaderboardOptIn === "boolean")
            setLeaderboardOptInState(p.leaderboardOptIn);
          if (typeof p.breathworkHapticsEnabled === "boolean")
            setBreathworkHapticsEnabledState(p.breathworkHapticsEnabled);
          if (typeof p.breathworkAudioEnabled === "boolean")
            setBreathworkAudioEnabledState(p.breathworkAudioEnabled);
          {
            const todayISO = baseHistory[baseHistory.length - 1].date;
            const restoredHistory = p.checkinHistory ?? [];
            if (p.checkin && p.checkin.date === todayISO) {
              setCheckin(p.checkin);
              setCheckinHistory(restoredHistory);
            } else if (p.checkin) {
              // A check-in from a previous session rolled over while the app
              // was closed — archive it instead of silently dropping it.
              setCheckin(null);
              setCheckinHistory(
                restoredHistory.some((c) => c.date === p.checkin!.date)
                  ? restoredHistory
                  : [...restoredHistory, p.checkin],
              );
            } else {
              setCheckinHistory(restoredHistory);
            }
          }
          if (p.loggedMeals?.length) {
            const todayISO = baseHistory[baseHistory.length - 1].date;
            setLoggedMeals(p.loggedMeals.filter((m) => m.date === todayISO));
          }
          // Executable-action history is kept in full (the History tab shows
          // past entries); the score effect is date-gated at compute time.
          if (p.foodLogs?.length) setFoodLogs(p.foodLogs);
          if (p.mealPlanLogs?.length) setMealPlanLogs(p.mealPlanLogs);
          if (p.mealFavorites?.length) setMealFavorites(p.mealFavorites);
          // Key-presence guard so a user-emptied list survives a reload; blobs
          // written before this feature existed keep the demo seeds.
          // (Pure logic in lib/standardMealMigration.ts, tested standalone.)
          {
            const resolvedStandardMeals = resolveStandardMeals(p, demoStandardMeals);
            if (resolvedStandardMeals !== undefined) setStandardMeals(resolvedStandardMeals);
          }
          if (p.fuelIntakes?.length) setFuelIntakes(p.fuelIntakes);
          // Own supplement stack: key-presence guard (a user-emptied stack must
          // survive a reload). Blobs written before this feature existed migrate
          // the legacy health-profile supplements once.
          // (Pure logic in lib/supplementMigration.ts, tested standalone.)
          {
            const migratedSupplements = migrateUserSupplements(p);
            if (migratedSupplements !== undefined) setUserSupplements(migratedSupplements);
          }
          // Key-presence guards so explicitly deleted routines survive a
          // reload. New keyed records win; legacy single-Fuel keys migrate.
          // (Pure logic in lib/routineMigration.ts, shared with the snapshot path.)
          {
            const migratedRoutines = migratePillarRoutines(p);
            if (migratedRoutines !== undefined) setPillarRoutines(migratedRoutines);
            const migratedProgress = migratePillarRoutineProgress(p);
            if (migratedProgress !== undefined) setPillarRoutineProgress(migratedProgress);
          }
          // Curated defaults come fresh from code (so info texts / new
          // defaults always appear); persisted custom & shop entries are
          // re-appended by id — same merge idea as the consent blocks.
          // (Pure logic in lib/gutSourceMerge.ts, shared with the snapshot path.)
          if ("gutHealthQuickSources" in p) {
            setGutHealthQuickSources(
              mergeGutHealthQuickSources(
                DEFAULT_GUT_HEALTH_SOURCES,
                p.gutHealthQuickSources,
                p.gutSourceTombstones ?? {},
              ),
            );
          }
          if (p.gutSourceTombstones) setGutSourceTombstones(p.gutSourceTombstones);
          if (p.supplementTombstones) setSupplementTombstones(p.supplementTombstones);
          if (p.fuelIntakeTombstones) setFuelIntakeTombstones(p.fuelIntakeTombstones);
          if (p.mealFavoriteTombstones) setMealFavoriteTombstones(p.mealFavoriteTombstones);
          if (p.standardMealTombstones) setStandardMealTombstones(p.standardMealTombstones);
          if (p.workoutTemplateTombstones) setWorkoutTemplateTombstones(p.workoutTemplateTombstones);
          if (p.weightLogs?.length) setWeightLogs(p.weightLogs);
          if (p.sleepLogs?.length) setSleepLogs(p.sleepLogs);
          if (p.workoutSessions?.length) setWorkoutSessions(p.workoutSessions);
          if (p.runSessions?.length) setRunSessions(p.runSessions);
          if (p.savedWorkoutTemplates?.length) setSavedWorkoutTemplates(p.savedWorkoutTemplates);
          if (p.labEntries?.length) setLabEntries(p.labEntries);
          // Key-presence guards: restores null/empty values explicitly set by
          // the user (e.g. setRunningPlan(null) must survive a reload).
          if ("runActivities" in p) setRunActivitiesState(p.runActivities ?? demoRunActivities);
          if ("runningPlan"   in p) setRunningPlanState(p.runningPlan ?? null);
          if ("runningGoal"   in p) setRunningGoalState(p.runningGoal ?? null);
          if ("moveGoal"      in p) setMoveGoalState(p.moveGoal ?? null);
          if ("periodizedPlan" in p) setPeriodizedPlanState(p.periodizedPlan ?? null);
          if (p.protocolCompletions?.length)
            setProtocolCompletions(p.protocolCompletions);
          if (p.trip) setTripState(p.trip);
          if (typeof p.travelActive === "boolean") setTravelActive(p.travelActive);
          if (p.rehabCase) setRehabCase(p.rehabCase);
          if (p.rehabEntries?.length) setRehabEntries(p.rehabEntries);
          AsyncStorage.getItem(REHAB_PHASE_KEY).then((raw) => {
            if (raw) {
              try { setRehabLastSeenPhaseState(JSON.parse(raw)); } catch { /* ignore */ }
            }
          }).catch(() => {});
          // Merge persisted recovery config over the defaults so future config
          // fields always get a sensible value for returning users.
          if (p.recoveryConfig)
            setRecoveryConfig({ ...DEFAULT_RECOVERY_CONFIG, ...p.recoveryConfig });
          if (p.recoveryLogs?.length) setRecoveryLogs(p.recoveryLogs);
          if (p.coachRole) setCoachRoleState(p.coachRole);
          if (p.coachMemory) setCoachMemory(p.coachMemory);
          if (p.coachDailyUsage) setCoachDailyUsage(p.coachDailyUsage);
          if (typeof p.demoMode === "boolean") setDemoModeState(p.demoMode);
          if (typeof p.demoExpiresAt === "string" || p.demoExpiresAt === null)
            setDemoExpiresAtState(p.demoExpiresAt ?? null);
          if (typeof p.autopilotEnabled === "boolean")
            setAutopilotEnabledState(p.autopilotEnabled);
          if (p.autopilotDecisions?.length)
            setAutopilotDecisions(p.autopilotDecisions);
          if (p.autopilotNotifications)
            setAutopilotNotifications(p.autopilotNotifications);
          if (p.selectedTier) setSelectedTierState(p.selectedTier);
          if (p.subscriptionStatus) setSubscriptionStatusState(p.subscriptionStatus);
          if (typeof p.isTestPlan === "boolean") setIsTestPlanState(p.isTestPlan);
          if (p.completedPlan?.length) {
            setPlan((prev) =>
              prev.map((a) => ({ ...a, done: p.completedPlan.includes(a.id) })),
            );
          }
          // Merge seenGuidance: keep what was seen, but don't lose any entry.
          // New guidance IDs (added in later releases) start as unseen for all users.
          if (p.seenGuidance?.length) setSeenGuidance(p.seenGuidance);
          if (p.reminderTime) setReminderTimeState(p.reminderTime);
          if (p.routineReminders && typeof p.routineReminders === "object") {
            setRoutineRemindersState(p.routineReminders);
          } else if (typeof p.fuelRoutineReminderEnabled === "boolean") {
            // Migrate the legacy Fuel-only reminder fields into the
            // per-pillar map so existing opt-ins survive the upgrade.
            setRoutineRemindersState({
              fuel: {
                enabled: p.fuelRoutineReminderEnabled,
                time: typeof p.fuelRoutineReminderTime === "string" ? p.fuelRoutineReminderTime : null,
              },
            });
          }
          if (p.loopSuggestions?.length) setLoopSuggestions(p.loopSuggestions);
        } catch {
          // ignore corrupt cache — keep defaults
        }
      })
      .finally(() => setHydrated(true));
  }, []);

  // Load real buddy data from its own storage key (survives demo resets).
  useEffect(() => {
    AsyncStorage.getItem(BUDDY_STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        try {
          const b: BuddyPersisted = JSON.parse(raw);
          if (b.myInviteCode) setMyInviteCode(b.myInviteCode);
          if (b.realBuddies) setRealBuddies(b.realBuddies);
        } catch {
          // ignore corrupt cache
        }
      });
  }, []);

  const persistBuddy = useCallback(
    (patch: Partial<BuddyPersisted>) => {
      const data: BuddyPersisted = {
        myInviteCode,
        realBuddies,
        ...patch,
      };
      AsyncStorage.setItem(BUDDY_STORAGE_KEY, JSON.stringify(data)).catch(() => {});
    },
    [myInviteCode, realBuddies],
  );

  // Widget Board: hydrate from its own lightweight AsyncStorage key so it
  // doesn't inflate the main Persisted blob. Missing known widget ids (added
  // in a later release) are appended at the end so no widget is ever lost.
  useEffect(() => {
    AsyncStorage.getItem(WIDGET_STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        try {
          const parsed = JSON.parse(raw) as WidgetConfig;
          // Merge: keep persisted order, but append any new ids not yet stored.
          const knownSet = new Set(parsed.ids);
          const merged: WidgetId[] = [
            ...parsed.ids,
            ...DEFAULT_WIDGET_ORDER.filter((id) => !knownSet.has(id)),
          ];
          setWidgetConfig({ ids: merged, hidden: parsed.hidden ?? [] });
        } catch { /* ignore corrupt data */ }
      })
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Analytics consent is driven by Privacy Center block G ("Anonyme Forschung"
  // / anonymous_research). When it is off, analytics no-ops entirely.
  useEffect(() => {
    setAnalyticsConsent(analyticsConsentGranted(consents));
  }, [consents]);

  // Pseudonymous identity = the signed-in account id (never name/email).
  useEffect(() => {
    identifyUser(account?.id ?? null);
  }, [account]);

  // Monotonically incremented every time persist() fires. The sync manager
  // watches this to know when to schedule a server upload.
  const [lastPersistAt, setLastPersistAt] = useState<number>(0);

  const persist = useCallback(
    (patch: Partial<Persisted>) => {
      const data: Persisted = {
        profile,
        healthProfile,
        consents,
        sources,
        completedPlan: plan.filter((a) => a.done).map((a) => a.id),
        cart,
        rewardRedemptions,
        purchases,
        productUsage,
        productDismissals,
        walletEntries,
        bookings,
        sessionRatings,
        partnerSuggestions,
        matchFeedback,
        shopRequests,
        onboarded,
        joinedChallenges,
        likedPosts,
        feedPosts,
        postReactions,
        joinedGroups,
        eventRSVPs,
        buddyConnections,
        eventFeedback,
        challengeCheckins,
        reportedPosts,
        leaderboardOptIn,
        breathworkHapticsEnabled,
        breathworkAudioEnabled,
        checkin,
        checkinHistory,
        loggedMeals,
        foodLogs,
        mealPlanLogs,
        mealFavorites,
        standardMeals,
        fuelIntakes,
        userSupplements,
        pillarRoutines,
        pillarRoutineProgress,
        gutHealthQuickSources,
        gutSourceTombstones,
        supplementTombstones,
        fuelIntakeTombstones,
        mealFavoriteTombstones,
        standardMealTombstones,
        workoutTemplateTombstones,
        weightLogs,
        sleepLogs,
        workoutSessions,
        runSessions,
        savedWorkoutTemplates,
        labEntries,
        runActivities,
        runningPlan,
        runningGoal,
        protocolCompletions,
        trip,
        travelActive,
        rehabCase,
        rehabEntries,
        recoveryConfig,
        recoveryLogs,
        coachRole,
        coachMemory,
        coachDailyUsage,
        demoMode,
        demoExpiresAt,
        autopilotEnabled,
        autopilotDecisions,
        autopilotNotifications,
        selectedTier,
        subscriptionStatus,
        isTestPlan,
        resilienzStartDate,
        seenGuidance,
        reminderTime,
        routineReminders,
        loopSuggestions,
        ...patch,
      };
      // Curated gut-health defaults always come fresh from code — persist only
      // custom/shop entries (non-default ids). Both hydrate paths (startup +
      // applyServerSnapshot) re-merge defaults, so old blobs stay compatible,
      // and the server snapshot never carries stale copies of the defaults.
      const gutDefaultIds = new Set(DEFAULT_GUT_HEALTH_SOURCES.map((d) => d.id));
      data.gutHealthQuickSources = (data.gutHealthQuickSources ?? []).filter(
        (s) => !gutDefaultIds.has(s.id),
      );
      const now = Date.now();
      // _localUpdatedAt is written into the blob itself so AppStateSyncManager
      // can compare it against the server's clientUpdatedAt on cold start/restart,
      // even after in-memory lastPersistAt has been reset to 0.
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, _localUpdatedAt: now })).catch(() => {});
      setLastPersistAt(now);
    },
    [profile, healthProfile, consents, sources, plan, cart, purchases, productUsage, productDismissals, walletEntries, rewardRedemptions, bookings, sessionRatings, partnerSuggestions, matchFeedback, onboarded, joinedChallenges, likedPosts, feedPosts, postReactions, joinedGroups, eventRSVPs, buddyConnections, eventFeedback, challengeCheckins, reportedPosts, leaderboardOptIn, breathworkHapticsEnabled, breathworkAudioEnabled, checkin, checkinHistory, loggedMeals, foodLogs, mealPlanLogs, mealFavorites, standardMeals, fuelIntakes, userSupplements, pillarRoutines, pillarRoutineProgress, gutHealthQuickSources, gutSourceTombstones, supplementTombstones, fuelIntakeTombstones, mealFavoriteTombstones, standardMealTombstones, workoutTemplateTombstones, weightLogs, sleepLogs, workoutSessions, runSessions, savedWorkoutTemplates, labEntries, runActivities, runningPlan, runningGoal, protocolCompletions, trip, travelActive, rehabCase, rehabEntries, recoveryConfig, recoveryLogs, coachRole, coachMemory, coachDailyUsage, demoMode, autopilotEnabled, autopilotDecisions, autopilotNotifications, selectedTier, subscriptionStatus, isTestPlan, resilienzStartDate, seenGuidance, reminderTime, routineReminders, loopSuggestions],
  );

  const submitCheckin = useCallback(
    (c: Omit<DailyCheckin, "at" | "date">) => {
      const next: DailyCheckin = {
        ...c,
        date: baseHistory[baseHistory.length - 1].date,
        at: Date.now(),
      };
      setCheckin(next);
      persist({ checkin: next });
    },
    [persist, baseHistory],
  );

  const clearCheckin = useCallback(() => {
    setCheckin(null);
    persist({ checkin: null });
  }, [persist]);

  // Day-rollover archiving: `checkin` is date-scoped (auto-expires for
  // scoring the moment `today.date` moves on), but a completed check-in
  // should still be visible in the Mind-Verlauf afterwards. If the app stays
  // open across midnight, move the stale checkin into checkinHistory once.
  useEffect(() => {
    if (!checkin) return;
    const todayISO = baseHistory[baseHistory.length - 1].date;
    if (checkin.date === todayISO) return;
    const archived = checkin;
    setCheckinHistory((prev) =>
      prev.some((c) => c.date === archived.date) ? prev : [...prev, archived],
    );
    setCheckin(null);
    persist({ checkin: null, checkinHistory: [...checkinHistory, archived] });
  }, [checkin, baseHistory, persist, checkinHistory]);

  // Apple Watch Quick Check-in: the Watch writes a pending payload (recovery +
  // mood) into the shared App Group; the phone consumes it here and applies it
  // through the normal check-in path. The Watch only captures the two subjective
  // inputs — neutral defaults (3) fill the rest, and any existing check-in for
  // today keeps its other fields. The native read is a consume (read + clear),
  // so the same check-in is never applied twice.
  const applyPendingWatchCheckin = useCallback(async () => {
    const pending = await readPendingCheckin();
    if (!pending) return;
    const todayDate = baseHistory[baseHistory.length - 1].date;
    const next = mergePendingWatchCheckin(pending, checkin, todayDate);
    setCheckin(next);
    persist({ checkin: next });
    // Snapshot the pre-check-in score so the Today screen can confirm the wrist
    // input landed and animate the resulting delta. The actual delta is folded
    // in by the score-watching effect once the recompute settles.
    setWatchCheckin({ at: next.at, scoreBefore: scoreTotalRef.current, scoreDelta: 0 });
    showToast({
      message: "Check-in von der Apple Watch übernommen",
      icon: "watch",
    });
  }, [baseHistory, checkin, persist]);

  // Consume any pending Watch check-in after hydration and every time the app
  // returns to the foreground.
  useEffect(() => {
    if (!hydrated) return;
    void applyPendingWatchCheckin();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void applyPendingWatchCheckin();
    });
    return () => sub.remove();
  }, [hydrated, applyPendingWatchCheckin]);

  const setTrip = useCallback(
    (t: Omit<Trip, "id" | "createdAt">) => {
      const next: Trip = { ...t, id: uid(), createdAt: Date.now() };
      setTripState(next);
      setTravelActive(true);
      persist({ trip: next, travelActive: true });
    },
    [persist],
  );

  const clearTrip = useCallback(() => {
    setTripState(null);
    setTravelActive(false);
    persist({ trip: null, travelActive: false });
  }, [persist]);

  const toggleTravelActive = useCallback(
    (active: boolean) => {
      setTravelActive(active);
      persist({ travelActive: active });
    },
    [persist],
  );

  const logMeal = useCallback(
    (m: Omit<LoggedMeal, "id" | "at" | "date">) => {
      setLoggedMeals((prev) => {
        const next: LoggedMeal[] = [
          ...prev,
          {
            ...m,
            id: uid(),
            date: baseHistory[baseHistory.length - 1].date,
            at: Date.now(),
          },
        ];
        persist({ loggedMeals: next });
        return next;
      });
      track("meal_logged");
    },
    [persist, baseHistory],
  );

  const removeMeal = useCallback(
    (id: string) => {
      setLoggedMeals((prev) => {
        const next = prev.filter((m) => m.id !== id);
        persist({ loggedMeals: next });
        return next;
      });
    },
    [persist],
  );

  const addFoodLog = useCallback(
    (f: Omit<FoodLog, "id" | "at" | "date">) => {
      setFoodLogs((prev) => {
        const next: FoodLog[] = [
          ...prev,
          {
            ...f,
            id: uid(),
            date: baseHistory[baseHistory.length - 1].date,
            at: Date.now(),
          },
        ];
        persist({ foodLogs: next });
        return next;
      });
    },
    [persist, baseHistory],
  );

  const removeFoodLog = useCallback(
    (id: string) => {
      setFoodLogs((prev) => {
        const next = prev.filter((x) => x.id !== id);
        persist({ foodLogs: next });
        return next;
      });
    },
    [persist],
  );

  const updateFoodLog = useCallback(
    (
      id: string,
      patch: Partial<Pick<FoodLog, "mealType" | "servings" | "grams" | "protein" | "carbs" | "fat" | "fiber" | "calories">>,
    ) => {
      setFoodLogs((prev) => {
        const next = prev.map((f) => (f.id === id ? { ...f, ...patch } : f));
        persist({ foodLogs: next });
        return next;
      });
    },
    [persist],
  );

  // A meal adopted from the Ernährungsplan. Recorded for the Fuel Verlauf only —
  // the score input continues to flow through logMeal, so this never double-counts.
  const addMealPlanLog = useCallback(
    (m: Omit<MealPlanLog, "id" | "at" | "date">) => {
      setMealPlanLogs((prev) => {
        const next: MealPlanLog[] = [
          ...prev,
          {
            ...m,
            id: uid(),
            date: baseHistory[baseHistory.length - 1].date,
            at: Date.now(),
          },
        ];
        persist({ mealPlanLogs: next });
        return next;
      });
      track("meal_logged");
    },
    [persist, baseHistory],
  );

  const removeMealPlanLog = useCallback(
    (id: string) => {
      setMealPlanLogs((prev) => {
        const next = prev.filter((x) => x.id !== id);
        persist({ mealPlanLogs: next });
        return next;
      });
    },
    [persist],
  );

  const saveMealFavorite = useCallback(
    (f: Omit<MealFavorite, "id" | "createdAt">) => {
      setMealFavorites((prev) => {
        const next: MealFavorite[] = [
          ...prev,
          { ...f, id: uid(), createdAt: Date.now() },
        ];
        persist({ mealFavorites: next });
        return next;
      });
    },
    [persist],
  );

  const addFuelIntake = useCallback(
    (i: Omit<FuelIntake, "id" | "at" | "date">) => {
      setFuelIntakes((prev) => {
        const next: FuelIntake[] = [
          ...prev,
          {
            ...i,
            id: Date.now().toString(),
            date: baseHistory[baseHistory.length - 1].date,
            at: Date.now(),
          },
        ];
        persist({ fuelIntakes: next });
        return next;
      });
    },
    [persist, baseHistory],
  );

  const removeFuelIntake = useCallback(
    (id: string) => {
      setFuelIntakes((prev) => {
        const next = prev.filter((x) => x.id !== id);
        // Tombstone the removal so the cross-device sync merge cannot
        // resurrect this intake from another device's older snapshot.
        setFuelIntakeTombstones((prevTombs) => {
          const nextTombs = { ...prevTombs, [id]: Date.now() };
          persist({ fuelIntakes: next, fuelIntakeTombstones: nextTombs });
          return nextTombs;
        });
        return next;
      });
    },
    [persist],
  );

  const addUserSupplement = useCallback(
    (s: Omit<CustomSupplement, "id">) => {
      setUserSupplements((prev) => {
        const next: CustomSupplement[] = [
          ...prev,
          {
            ...s,
            id: `supp-${Date.now().toString(36)}-${prev.length}`,
            // addedAt lets this entry outlive an older removal tombstone in
            // the cross-device sync merge (removal wins only if it is newer).
            addedAt: Date.now(),
          },
        ];
        persist({ userSupplements: next });
        return next;
      });
    },
    [persist],
  );

  const addCustomGutHealthSource = useCallback(
    (input: { name: string; unit: string; amount: number; category: GutSourceCategory }) => {
      setGutHealthQuickSources((prev) => {
        const next: GutHealthQuickSource[] = [
          ...prev,
          {
            id: `custom-${Date.now().toString(36)}`,
            name: input.name.trim(),
            unit: input.unit.trim(),
            amount: input.amount,
            category: input.category,
            isCustom: true,
            // addedAt lets a re-add outlive an older removal tombstone in the
            // cross-device sync merge (removal wins only if it is newer).
            addedAt: Date.now(),
          },
        ];
        persist({ gutHealthQuickSources: next });
        return next;
      });
    },
    [persist],
  );

  const updateUserSupplement = useCallback(
    (id: string, patch: Partial<Omit<CustomSupplement, "id">>) => {
      setUserSupplements((prev) => {
        const existing = prev.find((s) => s.id === id);
        const next = prev.map((s) => {
          if (s.id !== id) return s;
          const merged = { ...s, ...patch, id };
          // Rename: remember the old name as alias so multi-day label matchers
          // (loop streaks, history grouping) keep matching past FuelIntake
          // entries that deliberately retain the old label.
          if (patch.name && existing?.name && patch.name !== existing.name) {
            merged.aliases = recordSupplementAlias(s.aliases, existing.name, patch.name);
          }
          return merged;
        });
        persist({ userSupplements: next });
        // "Taken today" matches via FuelIntake.label === CustomSupplement.name.
        // On rename, carry today's matching supplement intakes over to the new
        // name so the checkmark and adherence survive the edit.
        const oldName = existing?.name;
        const newName = patch.name;
        if (oldName && newName && newName !== oldName) {
          const todayDate = baseHistory[baseHistory.length - 1].date;
          setFuelIntakes((prevIntakes) => {
            const nextIntakes = renameSupplementIntakes(prevIntakes, oldName, newName, todayDate);
            if (nextIntakes === prevIntakes) return prevIntakes;
            persist({ fuelIntakes: nextIntakes });
            return nextIntakes;
          });
        }
        return next;
      });
    },
    [persist, baseHistory],
  );

  const removeUserSupplement = useCallback(
    (id: string) => {
      setUserSupplements((prev) => {
        const next = prev.filter((s) => s.id !== id);
        // Tombstone the removal so the cross-device sync merge cannot
        // resurrect this supplement from another device's older snapshot.
        setSupplementTombstones((prevTombs) => {
          const nextTombs = { ...prevTombs, [id]: Date.now() };
          persist({ userSupplements: next, supplementTombstones: nextTombs });
          return nextTombs;
        });
        return next;
      });
    },
    [persist],
  );

  // Undo for a supplement deletion: re-inserts the EXACT same supplement
  // (same id) at its original position. Idempotent — a double-tap on
  // "Rückgängig" can't duplicate the entry. The restored entry carries a
  // fresh addedAt so it beats the removal tombstone written moments earlier
  // (never clear the tombstone itself — a cleared key would be resurrected
  // by the key-union tombstone merge).
  const restoreUserSupplement = useCallback(
    (supplement: CustomSupplement, index: number) => {
      setUserSupplements((prev) => {
        const next = restoreUserSupplementById(
          prev,
          { ...supplement, addedAt: Date.now() },
          index,
        );
        persist({ userSupplements: next });
        return next;
      });
    },
    [persist],
  );

  const addGutHealthSourceFromProduct = useCallback(
    (product: Product): boolean => {
      const id = `shop-${product.id}`;
      if (gutHealthQuickSources.some((s) => s.id === id)) return false;
      // Parse "5 g" / "30 g" style dosage labels into amount + unit; anything
      // non-numeric falls back to one Portion.
      const m = product.dosageLabel?.match(/^(\d+(?:[.,]\d+)?)\s*(.+)$/);
      const amount = m ? Number(m[1]!.replace(",", ".")) : 1;
      const unit = m ? m[2]!.trim() : "Portion";
      setGutHealthQuickSources((prev) => {
        if (prev.some((s) => s.id === id)) return prev;
        const next: GutHealthQuickSource[] = [
          ...prev,
          {
            id,
            name: product.name,
            unit,
            amount: Number.isFinite(amount) && amount > 0 ? amount : 1,
            // Shop gut products are fiber/prebiotic supplements → prebiotic
            // fold-in path (+5 g); no new intake kind, score path unchanged.
            category: "prebiotic",
            isCustom: true,
            optimalDose: product.dosageLabel,
            productId: product.id,
            // Shop ids are deterministic (`shop-<productId>`), so a re-add
            // after a removal MUST carry a fresh addedAt to beat the tombstone.
            addedAt: Date.now(),
          },
        ];
        persist({ gutHealthQuickSources: next });
        return next;
      });
      return true;
    },
    [persist, gutHealthQuickSources],
  );

  const removeGutHealthQuickSource = useCallback(
    (id: string) => {
      setGutHealthQuickSources((prev) => {
        const target = prev.find((s) => s.id === id);
        if (!target || !target.isCustom) return prev; // curated defaults stay
        const next = prev.filter((s) => s.id !== id);
        // Tombstone the removal so the cross-device sync merge cannot
        // resurrect this source from another device's older snapshot.
        setGutSourceTombstones((prevTombs) => {
          const nextTombs = { ...prevTombs, [id]: Date.now() };
          persist({ gutHealthQuickSources: next, gutSourceTombstones: nextTombs });
          return nextTombs;
        });
        return next;
      });
    },
    [persist],
  );

  const addLoopSuggestion = useCallback(
    (s: PillarLoopSuggestion) => {
      setLoopSuggestions((prev) => {
        if (prev.some((x) => x.id === s.id)) return prev;
        const next = [...prev, s];
        persist({ loopSuggestions: next });
        return next;
      });
    },
    [persist],
  );

  const activateLoopSuggestion = useCallback(
    (id: string) => {
      setLoopSuggestions((prev) => {
        const next = prev.map((s) =>
          s.id === id ? { ...s, activatedAt: Date.now() } : s,
        );
        persist({ loopSuggestions: next });
        return next;
      });
    },
    [persist],
  );

  const dismissLoopSuggestion = useCallback(
    (id: string) => {
      setLoopSuggestions((prev) => {
        const next = prev.filter((s) => s.id !== id);
        persist({ loopSuggestions: next });
        return next;
      });
    },
    [persist],
  );

  const logWeight = useCallback(
    (kg: number) => {
      const date = baseHistory[baseHistory.length - 1].date;
      setWeightLogs((prev) => {
        // Replace any earlier entry for the same date so each day has one value.
        const filtered = prev.filter((w) => w.date !== date);
        const next: WeightLog[] = [
          ...filtered,
          { id: uid(), date, kg, at: Date.now() },
        ];
        persist({ weightLogs: next });
        return next;
      });
    },
    [persist, baseHistory],
  );

  const removeWeightLog = useCallback(
    (id: string) => {
      setWeightLogs((prev) => {
        const next = prev.filter((w) => w.id !== id);
        persist({ weightLogs: next });
        return next;
      });
    },
    [persist],
  );

  const logSleep = useCallback(
    (entry: Omit<SleepLog, "id" | "at" | "date">) => {
      const date = baseHistory[baseHistory.length - 1].date;
      setSleepLogs((prev) => {
        // One entry per day — most-recent wins.
        const filtered = prev.filter((s) => s.date !== date);
        const next: SleepLog[] = [
          ...filtered,
          { id: uid(), date, at: Date.now(), ...entry },
        ];
        persist({ sleepLogs: next });
        return next;
      });
    },
    [persist, baseHistory],
  );

  const removeSleepLog = useCallback(
    (id: string) => {
      setSleepLogs((prev) => {
        const next = prev.filter((s) => s.id !== id);
        persist({ sleepLogs: next });
        return next;
      });
    },
    [persist],
  );

  const removeMealFavorite = useCallback(
    (id: string) => {
      setMealFavorites((prev) => {
        const next = prev.filter((m) => m.id !== id);
        // Tombstone the removal so the cross-device sync merge cannot
        // resurrect this favorite from another device's older snapshot.
        setMealFavoriteTombstones((prevTombs) => {
          const nextTombs = { ...prevTombs, [id]: Date.now() };
          persist({ mealFavorites: next, mealFavoriteTombstones: nextTombs });
          return nextTombs;
        });
        return next;
      });
    },
    [persist],
  );

  // Undo for a favorite deletion: re-inserts the EXACT same favorite (same
  // id/createdAt) at its original position. Idempotent — a double-tap on
  // "Rückgängig" can't duplicate the favorite. A fresh addedAt lets the
  // restored favorite beat the removal tombstone written moments earlier
  // (createdAt stays the original save time; never clear the tombstone —
  // a cleared key would be resurrected by the key-union tombstone merge).
  const restoreMealFavorite = useCallback(
    (favorite: MealFavorite) => {
      setMealFavorites((prev) => {
        const next = restoreMealFavoriteById(prev, { ...favorite, addedAt: Date.now() });
        persist({ mealFavorites: next });
        return next;
      });
    },
    [persist],
  );

  // Re-log a saved favorite: re-apply a FoodLog for each of its foods, dated to
  // today so the macros flow into today's score (same path as addFoodLog).
  const logMealFavorite = useCallback(
    (id: string) => {
      const fav = mealFavorites.find((m) => m.id === id);
      if (!fav) return;
      setFoodLogs((prev) => {
        const date = baseHistory[baseHistory.length - 1].date;
        const now = Date.now();
        const added: FoodLog[] = fav.foods.map((food, i) => ({
          foodItemId: food.foodItemId,
          name: food.name,
          mealType: fav.mealType,
          servings: food.servings,
          protein: food.protein,
          carbs: food.carbs,
          fat: food.fat,
          fiber: food.fiber,
          calories: food.calories,
          source: "favorite" as const,
          id: uid(),
          date,
          at: now + i,
        }));
        const next = [...prev, ...added];
        persist({ foodLogs: next });
        return next;
      });
    },
    [mealFavorites, persist, baseHistory],
  );
  const addStandardMeal = useCallback(
    (m: Omit<StandardMeal, "id" | "createdAt">) => {
      setStandardMeals((prev) => {
        const next: StandardMeal[] = [
          ...prev,
          { ...m, id: uid(), createdAt: Date.now() },
        ];
        persist({ standardMeals: next });
        return next;
      });
    },
    [persist],
  );

  const removeStandardMeal = useCallback(
    (id: string) => {
      setStandardMeals((prev) => {
        // Only the template list is touched — FoodLogs previously
        // quick-logged from this template remain untouched (historical data).
        const next = removeStandardMealById(prev, id);
        // Tombstone the removal so the cross-device sync merge cannot
        // resurrect this Standardmahlzeit from another device's snapshot.
        setStandardMealTombstones((prevTombs) => {
          const nextTombs = { ...prevTombs, [id]: Date.now() };
          persist({ standardMeals: next, standardMealTombstones: nextTombs });
          return nextTombs;
        });
        return next;
      });
    },
    [persist],
  );

  // Undo for a template deletion: re-inserts the EXACT same template (same
  // id/createdAt) at its original position. Idempotent — a double-tap on
  // "Rückgängig" can't duplicate the template. A fresh addedAt lets the
  // restored meal beat the removal tombstone written moments earlier
  // (createdAt stays the original save time; never clear the tombstone —
  // a cleared key would be resurrected by the key-union tombstone merge).
  const restoreStandardMeal = useCallback(
    (meal: StandardMeal) => {
      setStandardMeals((prev) => {
        const next = restoreStandardMealById(prev, { ...meal, addedAt: Date.now() });
        persist({ standardMeals: next });
        return next;
      });
    },
    [persist],
  );

  const updateStandardMeal = useCallback(
    (id: string, patch: Omit<StandardMeal, "id" | "createdAt">) => {
      setStandardMeals((prev) => {
        const next = applyStandardMealUpdate(prev, id, patch);
        persist({ standardMeals: next });
        return next;
      });
    },
    [persist],
  );

  // Quick-log a Standardmahlzeit: ONE aggregate FoodLog for today with the
  // template's summed macros — same deterministic feedback loop as every other
  // logged meal, so the Biological Score genuinely recomputes. Returns the
  // created FoodLog id so the caller can offer an Undo via removeFoodLog.
  // A fast double-tap on "Schnell loggen" is swallowed by a per-meal debounce
  // (isDuplicateQuickLog) so the same meal can never be logged twice in one tap.
  const lastQuickLogRef = useRef<{ mealId: string; at: number } | null>(null);
  const logStandardMeal = useCallback(
    (id: string): string | null => {
      const meal = standardMeals.find((m) => m.id === id);
      if (!meal) return null;
      const now = Date.now();
      if (isDuplicateQuickLog(lastQuickLogRef.current, id, now)) return null;
      lastQuickLogRef.current = { mealId: id, at: now };
      const entry = buildFoodLogFromMeal(
        meal,
        baseHistory[baseHistory.length - 1].date,
        uid(),
      );
      setFoodLogs((prev) => {
        const next = [...prev, entry];
        persist({ foodLogs: next });
        return next;
      });
      track("meal_logged");
      return entry.id;
    },
    [standardMeals, persist, baseHistory],
  );

  // A fast double-tap on "Schnell loggen (3 Sätze)" is swallowed by a
  // per-exercise debounce (isDuplicateWorkoutQuickLog) so the same session
  // can never be logged twice in one tap.  The exercise id is taken from the
  // first set's exerciseId (quick-log always sends a single exercise); for
  // full-workout flows that mix exercises the guard key falls back to the
  // workout title so semantically different sessions still pass through.
  const lastWorkoutQuickLogRef = useRef<{ exerciseId: string; at: number } | null>(null);
  const logWorkoutSession = useCallback(
    (s: Omit<WorkoutSession, "id" | "at" | "date">) => {
      const now = Date.now();
      const guardKey = s.sets[0]?.exerciseId ?? s.title;
      if (isDuplicateWorkoutQuickLog(lastWorkoutQuickLogRef.current, guardKey, now)) return;
      lastWorkoutQuickLogRef.current = { exerciseId: guardKey, at: now };
      setWorkoutSessions((prev) => {
        const next: WorkoutSession[] = [
          ...prev,
          {
            ...s,
            id: uid(),
            date: baseHistory[baseHistory.length - 1].date,
            at: now,
          },
        ];
        persist({ workoutSessions: next });
        return next;
      });
      track("workout_logged", { kind: s.category });
    },
    [persist, baseHistory],
  );

  const removeWorkoutSession = useCallback(
    (id: string) => {
      setWorkoutSessions((prev) => {
        const next = prev.filter((x) => x.id !== id);
        persist({ workoutSessions: next });
        return next;
      });
    },
    [persist],
  );

  // ---- Workout Templates -------------------------------------------------------

  const saveWorkoutTemplate = useCallback(
    (t: Omit<WorkoutTemplate, "id" | "createdAt">) => {
      const next: WorkoutTemplate = { ...t, id: uid(), createdAt: Date.now() };
      setSavedWorkoutTemplates((prev) => {
        const updated = [next, ...prev];
        persist({ savedWorkoutTemplates: updated });
        return updated;
      });
    },
    [persist],
  );

  const removeWorkoutTemplate = useCallback(
    (id: string) => {
      setSavedWorkoutTemplates((prev) => {
        const next = prev.filter((t) => t.id !== id);
        // Tombstone the removal so the cross-device sync merge cannot
        // resurrect this template from another device's snapshot.
        setWorkoutTemplateTombstones((prevTombs) => {
          const nextTombs = { ...prevTombs, [id]: Date.now() };
          persist({ savedWorkoutTemplates: next, workoutTemplateTombstones: nextTombs });
          return nextTombs;
        });
        return next;
      });
    },
    [persist],
  );

  const updateWorkoutTemplate = useCallback(
    (id: string, patch: Partial<Omit<WorkoutTemplate, "id" | "createdAt">>) => {
      setSavedWorkoutTemplates((prev) => {
        const next = prev.map((t) => (t.id === id ? { ...t, ...patch } : t));
        persist({ savedWorkoutTemplates: next });
        return next;
      });
    },
    [persist],
  );

  // ---------------------------------------------------------------------------

  const logRunSession = useCallback(
    (r: Omit<RunSession, "id" | "at" | "date">) => {
      setRunSessions((prev) => {
        const next: RunSession[] = [
          ...prev,
          {
            ...r,
            id: uid(),
            date: baseHistory[baseHistory.length - 1].date,
            at: Date.now(),
          },
        ];
        persist({ runSessions: next });
        return next;
      });
    },
    [persist, baseHistory],
  );

  const removeRunSession = useCallback(
    (id: string) => {
      setRunSessions((prev) => {
        const next = prev.filter((x) => x.id !== id);
        persist({ runSessions: next });
        return next;
      });
    },
    [persist],
  );

  const addLabEntry = useCallback(
    (e: Omit<LabEntry, "id">) => {
      const localId = Math.random().toString(36).slice(2, 10);
      setLabEntries((prev) => {
        const next = [...prev, { ...e, id: localId }];
        persist({ labEntries: next });
        return next;
      });
      // Fire-and-forget: persist to server health pipeline when available.
      // Uses the Clerk auth token so the requireAuth middleware accepts the call.
      // Failures are silent — local state is the source of truth for the app.
      const domain = typeof process !== "undefined" ? process.env?.EXPO_PUBLIC_DOMAIN ?? "" : "";
      if (domain && e.metricKey && e.value != null) {
        getToken()
          .then((token) => {
            const headers: Record<string, string> = { "Content-Type": "application/json" };
            if (token) headers["Authorization"] = `Bearer ${token}`;
            return fetch(`https://${domain}/api/health/lab/entries`, {
              method: "POST",
              headers,
              body: JSON.stringify({
                metricKey: e.metricKey,
                label: e.label,
                unit: e.unit,
                value: e.value,
                date: e.date ?? new Date().toISOString().slice(0, 10),
                source: e.source ?? "manual",
              }),
            });
          })
          .catch(() => {});
      }
    },
    [persist, getToken],
  );

  const removeLabEntry = useCallback(
    (id: string) => {
      setLabEntries((prev) => {
        const next = prev.filter((x) => x.id !== id);
        persist({ labEntries: next });
        return next;
      });
    },
    [persist],
  );

  const addRunActivity = useCallback(
    (a: RunActivity) => {
      setRunActivitiesState((prev) => {
        const next = [...prev, a];
        persist({ runActivities: next });
        return next;
      });
    },
    [persist],
  );

  const setRunningPlan = useCallback(
    (p: RunningPlan | null) => {
      setRunningPlanState(p);
      persist({ runningPlan: p });
    },
    [persist],
  );

  const setMoveGoal = useCallback(
    (g: MoveGoal | null) => {
      setMoveGoalState(g);
      persist({ moveGoal: g });
    },
    [persist],
  );

  const setPeriodizedPlan = useCallback(
    (p: PeriodizedPlan | null) => {
      setPeriodizedPlanState(p);
      persist({ periodizedPlan: p });
    },
    [persist],
  );

  const setRunningGoal = useCallback(
    (g: RunningGoal | null) => {
      setRunningGoalState(g);
      persist({ runningGoal: g });
    },
    [persist],
  );

  const completeProtocol = useCallback(
    (c: Omit<PillarProtocolCompletion, "id" | "at" | "date">) => {
      setProtocolCompletions((prev) => {
        const next: PillarProtocolCompletion[] = [
          ...prev,
          {
            ...c,
            id: uid(),
            date: baseHistory[baseHistory.length - 1].date,
            at: Date.now(),
          },
        ];
        persist({ protocolCompletions: next });
        return next;
      });
    },
    [persist, baseHistory],
  );

  // ---- Pillar-Routinen (KI-Coach Slots) --------------------------------------
  // Max. ONE routine per pillar. The routine itself and only user DECISIONS
  // (per-day step statuses + loggedStepIds) persist. Logger effects run through
  // the existing loggers (logWeight / addFuelIntake / addFoodLog /
  // completeProtocol) so the score reacts identically to manual tracking;
  // loggedStepIds is the per-day idempotency guard against double-logging.

  const saveRoutine = useCallback(
    (routine: PillarRoutine) => {
      setPillarRoutines((prevR) => {
        const nextRoutines = { ...prevR, [routine.pillar]: routine };
        setPillarRoutineProgress((prevP) => {
          // A new/changed step set invalidates old per-step statuses.
          const nextProgress = { ...prevP };
          delete nextProgress[routine.pillar];
          persist({ pillarRoutines: nextRoutines, pillarRoutineProgress: nextProgress });
          return nextProgress;
        });
        return nextRoutines;
      });
    },
    [persist],
  );

  const deleteRoutine = useCallback(
    (pillar: PillarKey) => {
      setPillarRoutines((prevR) => {
        const nextRoutines = { ...prevR };
        delete nextRoutines[pillar];
        setPillarRoutineProgress((prevP) => {
          const nextProgress = { ...prevP };
          delete nextProgress[pillar];
          persist({ pillarRoutines: nextRoutines, pillarRoutineProgress: nextProgress });
          return nextProgress;
        });
        return nextRoutines;
      });
    },
    [persist],
  );

  // Undo for a routine deletion: restores the EXACT same routine plus today's
  // step progress captured at deletion time. Idempotent — a double-tap on
  // "Rückgängig" can't duplicate state or overwrite a newer routine.
  const restoreRoutine = useCallback(
    (routine: PillarRoutine, savedProgress: RoutineProgress | null) => {
      setPillarRoutines((prevR) => {
        let nextRoutines = prevR;
        setPillarRoutineProgress((prevP) => {
          const restored = restorePillarRoutine(prevR, prevP, routine, savedProgress);
          nextRoutines = restored.routines;
          persist({
            pillarRoutines: restored.routines,
            pillarRoutineProgress: restored.progress,
          });
          return restored.progress;
        });
        return nextRoutines;
      });
    },
    [persist],
  );

  const completeRoutine = useCallback(
    (
      pillar: PillarKey,
      results: { stepId: string; status: RoutineStepStatus; value?: number }[],
    ) => {
      const routine = pillarRoutines[pillar];
      if (!routine) return;
      const date = baseHistory[baseHistory.length - 1].date;
      // Pure, tested helper enforces the per-day loggedStepIds idempotency
      // contract; logger effects run through the existing context loggers.
      const nextForPillar = applyRoutineCompletion(
        routine,
        pillarRoutineProgress[pillar],
        date,
        results,
        { logWeight, addFuelIntake, addFoodLog, completeProtocol },
      );
      setPillarRoutineProgress((prevP) => {
        const nextProgress = { ...prevP, [pillar]: nextForPillar };
        persist({ pillarRoutineProgress: nextProgress });
        return nextProgress;
      });
    },
    [pillarRoutines, pillarRoutineProgress, baseHistory, logWeight, addFuelIntake, addFoodLog, completeProtocol, persist],
  );

  const removeProtocolCompletion = useCallback(
    (id: string) => {
      setProtocolCompletions((prev) => {
        const next = prev.filter((x) => x.id !== id);
        persist({ protocolCompletions: next });
        return next;
      });
    },
    [persist],
  );

  const startRehabCase = useCallback(
    (c: Omit<RehabCase, "id" | "createdAt" | "active">) => {
      const next: RehabCase = {
        ...c,
        id: uid(),
        createdAt: Date.now(),
        active: true,
      };
      setRehabCase(next);
      persist({ rehabCase: next });
    },
    [persist],
  );

  const endRehabCase = useCallback(() => {
    setRehabCase(null);
    setRehabEntries([]);
    persist({ rehabCase: null, rehabEntries: [] });
  }, [persist]);

  const markRehabPhaseSeen = useCallback((caseId: string, phaseLabel: string) => {
    setRehabLastSeenPhaseState((prev) => {
      if (prev[caseId] === phaseLabel) return prev;
      const next = { ...prev, [caseId]: phaseLabel };
      AsyncStorage.setItem(REHAB_PHASE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const addRehabEntry = useCallback(
    (e: Omit<RehabEntry, "id" | "at" | "date">) => {
      const date = baseHistory[baseHistory.length - 1].date;
      setRehabEntries((prev) => {
        // One entry per day: replace any existing entry for today.
        const next: RehabEntry[] = [
          ...prev.filter((x) => x.date !== date),
          { ...e, id: uid(), date, at: Date.now() },
        ];
        persist({ rehabEntries: next });
        return next;
      });
    },
    [persist, baseHistory],
  );

  const removeRehabEntry = useCallback(
    (id: string) => {
      setRehabEntries((prev) => {
        const next = prev.filter((x) => x.id !== id);
        persist({ rehabEntries: next });
        return next;
      });
    },
    [persist],
  );

  const togglePlanAction = useCallback(
    (id: string) => {
      setPlan((prev) => {
        const next = prev.map((a) =>
          a.id === id ? { ...a, done: !a.done } : a,
        );
        persist({ completedPlan: next.filter((a) => a.done).map((a) => a.id) });
        return next;
      });
    },
    [persist],
  );

  const toggleConsent = useCallback(
    (id: string) => {
      setConsents((prev) => {
        const next = toggleConsentBlock(prev, id);
        const changed = next.find((c) => c.id === id);
        persist({ consents: next });
        showToast({
          message: "Einwilligung aktualisiert",
          detail: changed
            ? changed.enabled
              ? "Zustimmung erteilt"
              : "Zustimmung widerrufen"
            : undefined,
          icon: "shield",
        });
        return next;
      });
    },
    [persist],
  );

  const toggleSource = useCallback(
    (id: string) => {
      setSources((prev) => {
        const target = prev.find((s) => s.id === id);
        // Only a connect (off → on) is a "source connected" product event.
        if (target && !target.connected) {
          track("health_source_connected", { source: target.name });
        }
        const next = prev.map((s) =>
          s.id === id
            ? {
                ...s,
                connected: !s.connected,
                lastSync: !s.connected ? "gerade eben" : s.lastSync,
              }
            : s,
        );
        persist({ sources: next });
        return next;
      });
    },
    [persist],
  );

  const requestShopItem = useCallback(
    (productId: string, productName: string) => {
      const alreadyPending = shopRequests.some(
        (r) => r.productId === productId && r.status === "pending",
      );
      if (alreadyPending) return;
      const req: ShopRequest = {
        id: `req_${Date.now()}_${productId}`,
        productId,
        productName,
        requestedAt: Date.now(),
        status: "pending",
      };
      const next = [req, ...shopRequests];
      setShopRequests(next);
      persist({ shopRequests: next });
    },
    [shopRequests, persist],
  );

  const withdrawShopRequest = useCallback(
    (id: string) => {
      const next = shopRequests.filter((r) => r.id !== id);
      setShopRequests(next);
      persist({ shopRequests: next });
    },
    [shopRequests, persist],
  );

  const addCoachMessage = useCallback((m: CoachMessage) => {
    setCoachMessages((prev) => [...prev, m]);
  }, []);

  const updateCoachMessage = useCallback(
    (id: string, patch: Partial<CoachMessage>) => {
      setCoachMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      );
    },
    [],
  );

  const clearCoach = useCallback(() => setCoachMessages([]), []);

  // Switching the Coach persona clears the conversation so the proactive entry
  // re-renders in the new role's tone/focus.
  const setCoachRole = useCallback(
    (role: CoachRoleId) => {
      setCoachRoleState(role);
      setCoachMessages([]);
      persist({ coachRole: role });
    },
    [persist],
  );

  /**
   * Merge a partial update into the durable CoachMemory and persist it.
   * Called after each conversation turn where preferences are detected.
   */
  const updateCoachMemory = useCallback(
    (patch: Partial<CoachMemory>) => {
      setCoachMemory((prev) => {
        const next: CoachMemory = { ...prev, ...patch, updatedAt: new Date().toISOString().slice(0, 10) };
        persist({ coachMemory: next });
        return next;
      });
    },
    [persist],
  );

  /**
   * Increment the Coach message counter for the given ISO week key (e.g. "2026-W27").
   * Automatically resets when the week key changes so the limit is strictly per
   * calendar week (Monday–Sunday, ISO 8601).
   */
  const incrementCoachUsage = useCallback(
    (weekKey: string) => {
      setCoachDailyUsage((prev) => {
        const next: CoachDailyUsage = {
          date: weekKey,
          count: prev.date === weekKey ? prev.count + 1 : 1,
        };
        persist({ coachDailyUsage: next });
        return next;
      });
    },
    [persist],
  );

  const addToCart = useCallback(
    (id: string, qty = 1) => {
      setCart((prev) => {
        const next = cartAdd(prev, id, qty);
        persist({ cart: next });
        return next;
      });
    },
    [persist],
  );

  const setCartQty = useCallback(
    (id: string, qty: number) => {
      setCart((prev) => {
        const next = cartSetQty(prev, id, qty);
        persist({ cart: next });
        return next;
      });
    },
    [persist],
  );

  const removeFromCart = useCallback(
    (id: string) => {
      setCart((prev) => {
        const next = cartRemove(prev, id);
        persist({ cart: next });
        return next;
      });
    },
    [persist],
  );

  const clearCart = useCallback(() => {
    setCart([]);
    persist({ cart: [] });
  }, [persist]);

  const checkout = useCallback(
    (useCredit: boolean, pointsCents?: number) => {
      const date = baseHistory[baseHistory.length - 1].date;
      const result = walletCheckout({
        cart,
        walletEntries,
        useCredit,
        date,
      });
      const nextPurchases = [...purchases, ...result.purchases];
      const nextWallet = result.walletEntry
        ? [...walletEntries, result.walletEntry]
        : walletEntries;
      setPurchases(nextPurchases);
      setWalletEntries(nextWallet);
      setCart([]);

      // Deduct reward points from ledger when used as a cart discount.
      // 1 point = 1 cent. Cap against current balance to prevent negative balances.
      const requestedPts = pointsCents && pointsCents > 0 ? Math.round(pointsCents) : 0;
      const pts = Math.min(requestedPts, rewardsPoints);
      let nextRedemptions = rewardRedemptions;
      if (pts > 0) {
        const at = Date.now();
        const redemption: RewardRedemption = {
          id: `red_cart_${at}`,
          itemId: "cart_discount",
          title: "Warenkorb-Punkte-Rabatt",
          pointsCost: pts,
          creditCents: 0,
          date,
          at,
        };
        nextRedemptions = [...rewardRedemptions, redemption];
        setRewardRedemptions(nextRedemptions);
      }

      persist({
        purchases: nextPurchases,
        walletEntries: nextWallet,
        cart: [],
        ...(pts > 0 ? { rewardRedemptions: nextRedemptions } : {}),
      });
      track("purchase_completed", {
        items: result.purchases.length,
        usedCredit: useCredit,
      });
      return result.purchases;
    },
    [baseHistory, cart, walletEntries, purchases, rewardRedemptions, persist],
  );

  const redeemReward = useCallback(
    (itemId: string) => {
      const item = rewardCatalogItem(itemId);
      if (!item) return false;
      if (!canRedeem(item, rewardsPoints)) return false;
      const date = baseHistory[baseHistory.length - 1].date;
      const { redemption, walletEntry } = buildRedemption(item, date);
      const nextRedemptions = [...rewardRedemptions, redemption];
      const nextWallet = walletEntry
        ? [...walletEntries, walletEntry]
        : walletEntries;
      setRewardRedemptions(nextRedemptions);
      if (walletEntry) setWalletEntries(nextWallet);
      persist({
        rewardRedemptions: nextRedemptions,
        walletEntries: nextWallet,
      });
      return true;
    },
    [rewardsPoints, rewardRedemptions, walletEntries, baseHistory, persist],
  );

  const markRoutineAdded = useCallback(
    (purchaseId: string) => {
      setPurchases((prev) => {
        const next = prev.map((p) =>
          p.id === purchaseId ? { ...p, routineAdded: true } : p,
        );
        persist({ purchases: next });
        return next;
      });
    },
    [persist],
  );

  const logProductUsage = useCallback(
    (args: Omit<Parameters<typeof buildUsageEvent>[0], "date">) => {
      const date = baseHistory[baseHistory.length - 1].date;
      const event = buildUsageEvent({ ...args, date });
      setProductUsage((prev) => {
        const next = [
          ...prev.filter((u) => u.purchaseId !== event.purchaseId),
          event,
        ];
        persist({ productUsage: next });
        return next;
      });
    },
    [baseHistory, persist],
  );

  const dismissProduct = useCallback(
    (productId: string) => {
      setProductDismissals((prev) => {
        const next = { ...prev, [productId]: (prev[productId] ?? 0) + 1 };
        persist({ productDismissals: next });
        return next;
      });
    },
    [persist],
  );

  const addBooking = useCallback(
    (b: Omit<Booking, "id" | "createdAt" | "rated">) => {
      const id = uid();
      setBookings((prev) => {
        const next = [
          ...prev,
          { ...b, id, createdAt: Date.now(), rated: false },
        ];
        persist({ bookings: next });
        return next;
      });
      track("connect_booking_created", { category: b.category });
      showToast({ message: "Buchung bestätigt", icon: "calendar" });
      return id;
    },
    [persist],
  );

  const cancelBooking = useCallback(
    (id: string) => {
      setBookings((prev) => {
        const next = prev.filter((b) => b.id !== id);
        persist({ bookings: next });
        return next;
      });
    },
    [persist],
  );

  const rateSession = useCallback(
    (r: Omit<SessionRating, "createdAt">) => {
      const rating: SessionRating = { ...r, createdAt: Date.now() };
      const nextRatings = [
        ...sessionRatings.filter((x) => x.bookingId !== r.bookingId),
        rating,
      ];
      const nextBookings = bookings.map((b) =>
        b.id === r.bookingId ? { ...b, rated: true } : b,
      );
      setSessionRatings(nextRatings);
      setBookings(nextBookings);
      persist({ sessionRatings: nextRatings, bookings: nextBookings });
    },
    [persist, sessionRatings, bookings],
  );

  const suggestPartner = useCallback(
    (s: Omit<PartnerSuggestion, "id" | "createdAt">) => {
      setPartnerSuggestions((prev) => {
        const next = [
          ...prev,
          { ...s, id: uid(), createdAt: Date.now() },
        ];
        persist({ partnerSuggestions: next });
        return next;
      });
    },
    [persist],
  );

  const sendMatchFeedback = useCallback(
    (f: Omit<MatchFeedback, "id" | "createdAt">) => {
      setMatchFeedback((prev) => {
        const next = [
          ...prev,
          { ...f, id: uid(), createdAt: Date.now() },
        ];
        persist({ matchFeedback: next });
        return next;
      });
    },
    [persist],
  );

  const updateProfile = useCallback(
    (p: Partial<UserProfile>) => {
      setProfile((prev) => {
        const next = { ...prev, ...p };
        persist({ profile: next });
        return next;
      });
    },
    [persist],
  );

  // Bridge the authenticated backend user (/api/me) into local state. The
  // demo's rich UserProfile (goals, training level, etc.) is preserved, but the
  // displayed identity is driven by the real signed-in account, replacing the
  // former hardcoded "Anna". Derived in-memory each session — never persisted —
  // so a different signed-in user always sees their own name.
  const setAccount = useCallback((a: Account | null) => {
    setAccountState(a);
    if (a) {
      const derived = (a.name?.trim() || a.email.split("@")[0] || "").trim();
      if (derived) {
        setProfile((prev) =>
          prev.displayName === derived
            ? prev
            : { ...prev, displayName: derived },
        );
      }
    }
  }, []);

  const updateHealthProfile = useCallback(
    (hp: HealthProfile) => {
      setHealthProfile(hp);
      persist({ healthProfile: hp });
    },
    [persist],
  );

  const completeOnboarding = useCallback(
    (p: Partial<UserProfile>, hp?: HealthProfile) => {
      setOnboarded(true);
      if (hp) setHealthProfile(hp);
      setProfile((prev) => {
        const next = { ...prev, ...p };
        persist(
          hp
            ? { profile: next, healthProfile: hp, onboarded: true }
            : { profile: next, onboarded: true },
        );
        return next;
      });
      track("onboarding_completed", {
        goal: p.primaryGoal,
        trainingLevel: p.trainingLevel,
      });
    },
    [persist],
  );

  const resetOnboarding = useCallback(() => {
    setOnboarded(false);
    persist({ onboarded: false });
  }, [persist]);

  const toggleChallenge = useCallback(
    (id: string) => {
      setJoinedChallenges((prev) => {
        const joining = !prev.includes(id);
        const next = joining
          ? [...prev, id]
          : prev.filter((x) => x !== id);
        if (joining) track("challenge_joined", { challengeId: id });
        persist({ joinedChallenges: next });
        return next;
      });
    },
    [persist],
  );

  const checkInChallenge = useCallback(
    (challengeId: string) => {
      const date = today.date;
      setChallengeCheckins((prev) => {
        if (prev.some((c) => c.challengeId === challengeId && c.date === date)) {
          return prev; // already checked in today — idempotent
        }
        const next = [...prev, { id: uid(), challengeId, date }];
        persist({ challengeCheckins: next });
        return next;
      });
    },
    [persist, today.date],
  );

  const reportPost = useCallback(
    (id: string) => {
      setReportedPosts((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev, id];
        persist({ reportedPosts: next });
        return next;
      });
    },
    [persist],
  );

  const setLeaderboardOptIn = useCallback(
    (v: boolean) => {
      setLeaderboardOptInState(v);
      persist({ leaderboardOptIn: v });
    },
    [persist],
  );

  const setBreathworkHapticsEnabled = useCallback(
    (v: boolean) => {
      setBreathworkHapticsEnabledState(v);
      persist({ breathworkHapticsEnabled: v });
    },
    [persist],
  );

  const setBreathworkAudioEnabled = useCallback(
    (v: boolean) => {
      setBreathworkAudioEnabledState(v);
      persist({ breathworkAudioEnabled: v });
    },
    [persist],
  );

  const toggleLike = useCallback(
    (id: string) => {
      setLikedPosts((prev) => {
        const next = prev.includes(id)
          ? prev.filter((x) => x !== id)
          : [...prev, id];
        persist({ likedPosts: next });
        return next;
      });
    },
    [persist],
  );

  const toggleReaction = useCallback(
    (postId: string, reaction: FeedReactionId) => {
      setPostReactions((prev) => {
        const current = prev[postId] ?? [];
        const nextForPost = current.includes(reaction)
          ? current.filter((r) => r !== reaction)
          : [...current, reaction];
        const next = { ...prev };
        if (nextForPost.length === 0) delete next[postId];
        else next[postId] = nextForPost;
        // Keep likedPosts in sync (id present iff ≥1 reaction) so the Life Score
        // participation signal (lifeSignals.likedPosts) keeps working.
        setLikedPosts((prevLiked) => {
          const has = nextForPost.length > 0;
          const already = prevLiked.includes(postId);
          let nextLiked = prevLiked;
          if (has && !already) nextLiked = [...prevLiked, postId];
          else if (!has && already)
            nextLiked = prevLiked.filter((x) => x !== postId);
          if (nextLiked !== prevLiked) persist({ likedPosts: nextLiked });
          return nextLiked;
        });
        persist({ postReactions: next });
        return next;
      });
    },
    [persist],
  );

  const createPost = useCallback(
    (input: {
      text: string;
      pillar: PillarKey;
      metric?: string;
      imageUri?: string;
    }) => {
      const id = `up${Date.now()}`;
      const name = profile.displayName?.trim() || "Du";
      const post: FeedPost = {
        id,
        kind: "user",
        author: name,
        initial: name.charAt(0).toUpperCase() || "D",
        pillar: input.pillar,
        timeAgo: "gerade eben",
        text: input.text.trim(),
        metric: input.metric?.trim() || undefined,
        imageUri: input.imageUri,
        createdAt: Date.now(),
      };
      setFeedPosts((prev) => {
        const next = [post, ...prev];
        persist({ feedPosts: next });
        return next;
      });
      track("feed_post_created", { topic: input.pillar });
      return id;
    },
    [persist, profile.displayName],
  );

  const toggleGroup = useCallback(
    (id: string) => {
      setJoinedGroups((prev) => {
        const next = prev.includes(id)
          ? prev.filter((x) => x !== id)
          : [...prev, id];
        persist({ joinedGroups: next });
        return next;
      });
    },
    [persist],
  );

  const toggleEventRSVP = useCallback(
    (id: string) => {
      setEventRSVPs((prev) => {
        const next = prev.includes(id)
          ? prev.filter((x) => x !== id)
          : [...prev, id];
        persist({ eventRSVPs: next });
        return next;
      });
    },
    [persist],
  );

  const requestBuddy = useCallback(
    (id: string) => {
      setBuddyConnections((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev, id];
        persist({ buddyConnections: next });
        return next;
      });
    },
    [persist],
  );

  const connectBuddy = useCallback(
    (code: string, name: string): "ok" | "invalid_code" | "already_connected" => {
      const normalized = normalizeCode(code);
      if (!isValidCode(normalized)) return "invalid_code";
      const existing = realBuddies.find(
        (b) => normalizeCode(b.inviteCode) === normalized,
      );
      if (existing) return "already_connected";
      const trimmed = name.trim();
      const displayName = trimmed.length ? trimmed : "Buddy";
      const newBuddy: RealBuddy = {
        id: uid(),
        name: displayName,
        initial: displayName.charAt(0).toUpperCase(),
        inviteCode: normalized,
        connectedAt: new Date().toISOString().slice(0, 10),
        checkinDates: [],
      };
      setRealBuddies((prev) => {
        const next = [...prev, newBuddy];
        persistBuddy({ realBuddies: next });
        return next;
      });
      return "ok";
    },
    [realBuddies, persistBuddy],
  );

  const disconnectBuddy = useCallback(
    (id: string) => {
      setRealBuddies((prev) => {
        const next = prev.filter((b) => b.id !== id);
        persistBuddy({ realBuddies: next });
        return next;
      });
    },
    [persistBuddy],
  );

  const confirmBuddyCheckin = useCallback(
    (buddyId: string): boolean => {
      const todayISO = baseHistory[baseHistory.length - 1].date;
      let alreadyDone = false;
      setRealBuddies((prev) => {
        const next = prev.map((b) => {
          if (b.id !== buddyId) return b;
          if (b.checkinDates.includes(todayISO)) {
            alreadyDone = true;
            return b;
          }
          return { ...b, checkinDates: [...b.checkinDates, todayISO] };
        });
        persistBuddy({ realBuddies: next });
        return next;
      });
      return !alreadyDone;
    },
    [baseHistory, persistBuddy],
  );

  const sendEventFeedback = useCallback(
    (f: Omit<EventFeedback, "id" | "createdAt">) => {
      setEventFeedback((prev) => {
        const next = [
          ...prev.filter((x) => x.refId !== f.refId),
          { ...f, id: uid(), createdAt: Date.now() },
        ];
        persist({ eventFeedback: next });
        return next;
      });
    },
    [persist],
  );

  // ---- Digital Recovery Mode -------------------------------------------------
  const setRecoveryEnabled = useCallback(
    (enabled: boolean) => {
      setRecoveryConfig((prev) => {
        const next = { ...prev, enabled };
        if (enabled && !prev.enabled) {
          track("recovery_mode_activated", { mode: next.mode });
        }
        persist({ recoveryConfig: next });
        return next;
      });
    },
    [persist],
  );

  const setRecoveryMode = useCallback(
    (mode: RecoveryMode) => {
      setRecoveryConfig((prev) => {
        const next = { ...prev, mode };
        persist({ recoveryConfig: next });
        return next;
      });
    },
    [persist],
  );

  const setRecoveryWindow = useCallback(
    (startMinute: number, endMinute: number) => {
      setRecoveryConfig((prev) => {
        const norm = (v: number) => ((Math.round(v) % 1440) + 1440) % 1440;
        const next = { ...prev, startMinute: norm(startMinute), endMinute: norm(endMinute) };
        persist({ recoveryConfig: next });
        return next;
      });
    },
    [persist],
  );

  // One decision per evening: keeping the window REPLACES any prior decision for
  // today (idempotent on the date), so the score effect can't be double-counted.
  const keepRecoveryWindow = useCallback(() => {
    const date = baseHistory[baseHistory.length - 1].date;
    setRecoveryLogs((prev) => {
      const next: RecoveryWindowLog[] = [
        ...prev.filter((l) => l.date !== date),
        { id: uid(), date, outcome: "kept", mode: recoveryConfig.mode, at: Date.now() },
      ];
      persist({ recoveryLogs: next });
      return next;
    });
  }, [persist, baseHistory, recoveryConfig.mode]);

  const overrideRecoveryWindow = useCallback(
    (reason: RecoveryOverrideReason, reflection?: string) => {
      const date = baseHistory[baseHistory.length - 1].date;
      setRecoveryLogs((prev) => {
        const next: RecoveryWindowLog[] = [
          ...prev.filter((l) => l.date !== date),
          {
            id: uid(),
            date,
            outcome: "override",
            mode: recoveryConfig.mode,
            reason,
            reflection,
            at: Date.now(),
          },
        ];
        persist({ recoveryLogs: next });
        return next;
      });
    },
    [persist, baseHistory, recoveryConfig.mode],
  );

  const clearTodayRecoveryLog = useCallback(() => {
    const date = baseHistory[baseHistory.length - 1].date;
    setRecoveryLogs((prev) => {
      const next = prev.filter((l) => l.date !== date);
      persist({ recoveryLogs: next });
      return next;
    });
  }, [persist, baseHistory]);

  const seedRehabDemo = useCallback(() => {
    const todayISO = baseHistory[baseHistory.length - 1].date;
    const { rehabCase: demoCase, rehabEntries: demoEntries } = seedDemoRehabCase(todayISO);
    setRehabCase(demoCase);
    setRehabEntries(demoEntries);
    persist({ rehabCase: demoCase, rehabEntries: demoEntries });
  }, [persist, baseHistory]);

  const setDemoMode = useCallback(
    (on: boolean) => {
      setDemoModeState(on);
      persist({ demoMode: on });
    },
    [persist],
  );

  const setDemoExpiresAt = useCallback(
    (v: string | null) => {
      setDemoExpiresAtState(v);
      persist({ demoExpiresAt: v });
    },
    [persist],
  );

  const setSelectedTier = useCallback(
    (tier: EntitlementTier) => {
      const status: SubscriptionStatus = tier === "free" || tier === "demo" ? "none" : "active";
      setSelectedTierState(tier);
      setSubscriptionStatusState(status);
      setIsTestPlanState(false);
      persist({ selectedTier: tier, subscriptionStatus: status, isTestPlan: false });
    },
    [persist],
  );

  const enableAllConsents = useCallback(() => {
    setConsents((prev) => {
      const next = prev.map((c) => ({ ...c, enabled: true }));
      persist({ consents: next });
      return next;
    });
  }, [persist]);

  const reseed = useCallback(() => {
    setPlan(buildDailyPlan(score));
    setCoachMessages([]);
    setCoachRoleState("balanced");
    setCart([]);
    setPurchases([]);
    setProductUsage([]);
    setProductDismissals({});
    setWalletEntries(demoWallet);
    setRewardRedemptions([]);
    setBookings([]);
    setSessionRatings([]);
    setPartnerSuggestions([]);
    setMatchFeedback([]);
    setShopRequests([]);
    setLikedPosts([]);
    setFeedPosts([]);
    setPostReactions({});
    setJoinedGroups([]);
    setEventRSVPs([]);
    setBuddyConnections([]);
    setEventFeedback([]);
    setChallengeCheckins([]);
    setReportedPosts([]);
    setLeaderboardOptInState(false);
    setCheckin(null);
    setCheckinHistory([]);
    setLoggedMeals([]);
    setFoodLogs([]);
    setMealPlanLogs([]);
    setMealFavorites([]);
    setStandardMeals(demoStandardMeals);
    setFuelIntakes([]);
    setUserSupplements([]);
    setPillarRoutines({});
    setPillarRoutineProgress({});
    setWeightLogs([]);
    setSleepLogs([]);
    setWorkoutSessions([]);
    setRunSessions([]);
    setProtocolCompletions([]);
    setTripState(null);
    setTravelActive(false);
    // Seed the demo ACL rehab case so it's immediately visible after a demo
    // reset. The seeder is deterministic so repeated reseeds yield the same case.
    const todayISO = baseHistory[baseHistory.length - 1].date;
    const { rehabCase: demoCase, rehabEntries: demoEntries } = seedDemoRehabCase(todayISO);
    setRehabCase(demoCase);
    setRehabEntries(demoEntries);
    setRecoveryConfig(DEFAULT_RECOVERY_CONFIG);
    setRecoveryLogs([]);
    setAutopilotEnabledState(false);
    setAutopilotDecisions([]);
    persist({
      completedPlan: [],
      cart: [],
      purchases: [],
      productUsage: [],
      productDismissals: {},
      walletEntries: demoWallet,
      rewardRedemptions: [],
      bookings: [],
      sessionRatings: [],
      partnerSuggestions: [],
      matchFeedback: [],
      likedPosts: [],
      feedPosts: [],
      postReactions: {},
      joinedGroups: [],
      eventRSVPs: [],
      buddyConnections: [],
      eventFeedback: [],
      challengeCheckins: [],
      reportedPosts: [],
      leaderboardOptIn: false,
      checkin: null,
      checkinHistory: [],
      loggedMeals: [],
      foodLogs: [],
      mealPlanLogs: [],
      mealFavorites: [],
      standardMeals: demoStandardMeals,
      fuelIntakes: [],
      userSupplements: [],
      pillarRoutines: {},
      pillarRoutineProgress: {},
      weightLogs: [],
      sleepLogs: [],
      workoutSessions: [],
      runSessions: [],
      protocolCompletions: [],
      trip: null,
      travelActive: false,
      rehabCase: demoCase,
      rehabEntries: demoEntries,
      recoveryConfig: DEFAULT_RECOVERY_CONFIG,
      recoveryLogs: [],
      coachRole: "balanced",
      autopilotEnabled: false,
      autopilotDecisions: [],
    });
  }, [score, persist, baseHistory]);

  // ---- Cloud Sync: apply a server-downloaded snapshot ----------------------
  // Called by AppStateSyncManager when the server holds a newer version of the
  // state (by clientUpdatedAt). Mirrors the hydration logic in the startup
  // useEffect but is callable at any time. The Biological Score is NOT stored —
  // it is always recomputed deterministically from the restored inputs.
  const applyServerSnapshot = useCallback((payload: unknown) => {
    if (!payload || typeof payload !== "object") return;
    // Re-use the same Persisted type the hydration effect uses.
    const parsed = payload as Partial<{
      profile: typeof profile;
      healthProfile: typeof healthProfile;
      consents: typeof consents;
      sources: typeof sources;
      completedPlan: string[];
      cart: typeof cart;
      rewardRedemptions: typeof rewardRedemptions;
      purchases: typeof purchases;
      productUsage: typeof productUsage;
      productDismissals: typeof productDismissals;
      walletEntries: typeof walletEntries;
      bookings: typeof bookings;
      sessionRatings: typeof sessionRatings;
      partnerSuggestions: typeof partnerSuggestions;
      matchFeedback: typeof matchFeedback;
      onboarded: boolean;
      joinedChallenges: string[];
      likedPosts: string[];
      feedPosts: typeof feedPosts;
      postReactions: typeof postReactions;
      joinedGroups: string[];
      eventRSVPs: string[];
      buddyConnections: string[];
      eventFeedback: typeof eventFeedback;
      challengeCheckins: typeof challengeCheckins;
      reportedPosts: string[];
      leaderboardOptIn: boolean;
      breathworkHapticsEnabled: boolean;
      breathworkAudioEnabled: boolean;
      checkin: typeof checkin;
      checkinHistory: typeof checkinHistory;
      loggedMeals: typeof loggedMeals;
      foodLogs: typeof foodLogs;
      mealPlanLogs: typeof mealPlanLogs;
      mealFavorites: typeof mealFavorites;
      standardMeals: typeof standardMeals;
      fuelIntakes: typeof fuelIntakes;
      userSupplements: typeof userSupplements;
      pillarRoutines: typeof pillarRoutines;
      pillarRoutineProgress: typeof pillarRoutineProgress;
      /** Legacy single-Fuel keys from old snapshots — migrated on read. */
      fuelRoutine: LegacyFuelRoutine | null;
      fuelRoutineProgress: RoutineProgress | null;
      gutHealthQuickSources: typeof gutHealthQuickSources;
      gutSourceTombstones: Record<string, number>;
      supplementTombstones: Record<string, number>;
      fuelIntakeTombstones: Record<string, number>;
      mealFavoriteTombstones: Record<string, number>;
      standardMealTombstones: Record<string, number>;
      workoutTemplateTombstones: Record<string, number>;
      weightLogs: typeof weightLogs;
      sleepLogs: typeof sleepLogs;
      workoutSessions: typeof workoutSessions;
      runSessions: typeof runSessions;
      savedWorkoutTemplates: typeof savedWorkoutTemplates;
      labEntries: typeof labEntries;
      runActivities: typeof runActivities;
      runningPlan: typeof runningPlan;
      runningGoal: typeof runningGoal;
      moveGoal: typeof moveGoal;
      periodizedPlan: typeof periodizedPlan;
      protocolCompletions: typeof protocolCompletions;
      trip: typeof trip;
      travelActive: boolean;
      rehabCase: typeof rehabCase;
      rehabEntries: typeof rehabEntries;
      recoveryConfig: typeof recoveryConfig;
      recoveryLogs: typeof recoveryLogs;
      coachRole: CoachRoleId;
      coachMemory: typeof coachMemory;
      coachDailyUsage: typeof coachDailyUsage;
      autopilotEnabled: boolean;
      autopilotDecisions: typeof autopilotDecisions;
      autopilotNotifications: Record<string, string>;
      demoMode: boolean;
      demoExpiresAt: string | null;
      selectedTier: EntitlementTier;
      subscriptionStatus: SubscriptionStatus;
      isTestPlan: boolean;
      resilienzStartDate: string | null;
    }>;

    // Helper: checks key presence rather than truthiness so that falsey values
    // (empty arrays, null, false) in the server snapshot correctly overwrite
    // non-empty local state. This is the core fix for deletion replication.
    const has = (key: string) => key in (payload as object);

    try {
      if (has("profile") && parsed.profile) setProfile(parsed.profile);
      if (has("healthProfile") && parsed.healthProfile)
        setHealthProfile(mergeHealthProfile(parsed.healthProfile));
      if (has("consents") && parsed.consents) {
        const byId = new Map(parsed.consents.map((b) => [b.id, b]));
        setConsents(defaultConsents.map((d) => byId.get(d.id) ?? d));
      }
      if (has("sources")) setSources(parsed.sources ?? []);
      if (has("cart")) setCart(parsed.cart ?? []);
      if (has("purchases")) setPurchases(parsed.purchases ?? []);
      if (has("productUsage")) setProductUsage(parsed.productUsage ?? []);
      if (has("productDismissals")) setProductDismissals(parsed.productDismissals ?? {});
      if (has("walletEntries")) setWalletEntries(parsed.walletEntries ?? []);
      if (has("rewardRedemptions")) setRewardRedemptions(parsed.rewardRedemptions ?? []);
      if (has("bookings")) setBookings(parsed.bookings ?? []);
      if (has("sessionRatings")) setSessionRatings(parsed.sessionRatings ?? []);
      if (has("partnerSuggestions")) setPartnerSuggestions(parsed.partnerSuggestions ?? []);
      if (has("matchFeedback")) setMatchFeedback(parsed.matchFeedback ?? []);
      if (has("onboarded")) setOnboarded(Boolean(parsed.onboarded));
      if (has("joinedChallenges")) setJoinedChallenges(parsed.joinedChallenges ?? []);
      if (has("likedPosts")) setLikedPosts(parsed.likedPosts ?? []);
      if (has("feedPosts")) setFeedPosts(parsed.feedPosts ?? []);
      if (has("postReactions")) setPostReactions(parsed.postReactions ?? {});
      if (has("joinedGroups")) setJoinedGroups(parsed.joinedGroups ?? []);
      if (has("eventRSVPs")) setEventRSVPs(parsed.eventRSVPs ?? []);
      if (has("buddyConnections")) setBuddyConnections(parsed.buddyConnections ?? []);
      if (has("eventFeedback")) setEventFeedback(parsed.eventFeedback ?? []);
      if (has("challengeCheckins")) setChallengeCheckins(parsed.challengeCheckins ?? []);
      if (has("reportedPosts")) setReportedPosts(parsed.reportedPosts ?? []);
      if (has("leaderboardOptIn")) setLeaderboardOptInState(Boolean(parsed.leaderboardOptIn));
      if (has("checkin")) {
        // Only apply if it matches today (checkin is date-scoped). A stale
        // check-in from a previous day is archived into checkinHistory below
        // instead of silently discarded.
        const todayDate = baseHistory[baseHistory.length - 1].date;
        const incomingHistory = has("checkinHistory") ? parsed.checkinHistory ?? [] : checkinHistory;
        if (parsed.checkin && parsed.checkin.date === todayDate) {
          setCheckin(parsed.checkin);
          setCheckinHistory(incomingHistory);
        } else if (parsed.checkin) {
          setCheckin(null);
          setCheckinHistory(
            incomingHistory.some((c) => c.date === parsed.checkin!.date)
              ? incomingHistory
              : [...incomingHistory, parsed.checkin],
          );
        } else {
          setCheckin(null);
          setCheckinHistory(incomingHistory);
        }
      } else if (has("checkinHistory")) {
        setCheckinHistory(parsed.checkinHistory ?? []);
      }
      if (has("loggedMeals")) {
        const todayISO = baseHistory[baseHistory.length - 1].date;
        setLoggedMeals(
          (parsed.loggedMeals ?? []).filter((m) => m.date === todayISO),
        );
      }
      if (has("foodLogs")) setFoodLogs(parsed.foodLogs ?? []);
      if (has("mealPlanLogs")) setMealPlanLogs(parsed.mealPlanLogs ?? []);
      // Defensive tombstone filters (like gutHealthQuickSources below): the
      // merge path pre-filters, but a raw server snapshot may still carry
      // both an entry and its newer removal tombstone — the tombstone wins
      // unless the entry was (re-)added afterwards.
      const notTombstoned =
        (tombstones: Record<string, number>, addedAtOf: (e: never) => number | undefined) =>
        (e: { id: string }) => {
          const removedAt = tombstones[e.id];
          if (typeof removedAt !== "number") return true;
          const addedAt = addedAtOf(e as never);
          return typeof addedAt === "number" && addedAt > removedAt;
        };
      if (has("mealFavorites"))
        setMealFavorites(
          (parsed.mealFavorites ?? []).filter(
            notTombstoned(parsed.mealFavoriteTombstones ?? {}, (f: MealFavorite) => f.addedAt ?? f.createdAt),
          ),
        );
      // Key-presence rule extracted to lib/standardMealMigration.ts (shared
      // with the hydrate path); defensive tombstone filter on top, like the
      // other tombstoned arrays above.
      {
        const resolvedStandardMeals = resolveStandardMeals(parsed, demoStandardMeals);
        if (resolvedStandardMeals !== undefined)
          setStandardMeals(
            resolvedStandardMeals.filter(
              notTombstoned(parsed.standardMealTombstones ?? {}, (m: StandardMeal) => m.addedAt ?? m.createdAt),
            ),
          );
      }
      if (has("fuelIntakes"))
        setFuelIntakes(
          (parsed.fuelIntakes ?? []).filter(
            notTombstoned(parsed.fuelIntakeTombstones ?? {}, (i: FuelIntake) => i.at),
          ),
        );
      if (has("userSupplements"))
        setUserSupplements(
          (parsed.userSupplements ?? []).filter(
            notTombstoned(parsed.supplementTombstones ?? {}, (s: CustomSupplement) => s.addedAt),
          ),
        );
      // Legacy snapshot: migrate single-Fuel keys into the keyed records.
      // (Pure logic in lib/routineMigration.ts, shared with the hydrate path.)
      {
        const migratedRoutines = migratePillarRoutines(parsed);
        if (migratedRoutines !== undefined) setPillarRoutines(migratedRoutines);
        const migratedProgress = migratePillarRoutineProgress(parsed);
        if (migratedProgress !== undefined) setPillarRoutineProgress(migratedProgress);
      }
      // Defensive tombstone filter: the merge path pre-filters, but a raw
      // server snapshot may still carry both a custom entry and its newer
      // removal tombstone — the tombstone wins unless re-added afterwards.
      // (Pure logic in lib/gutSourceMerge.ts, shared with the hydrate path.)
      if (has("gutHealthQuickSources")) {
        setGutHealthQuickSources(
          mergeGutHealthQuickSources(
            DEFAULT_GUT_HEALTH_SOURCES,
            parsed.gutHealthQuickSources,
            parsed.gutSourceTombstones ?? {},
          ),
        );
      }
      if (has("gutSourceTombstones"))
        setGutSourceTombstones(parsed.gutSourceTombstones ?? {});
      if (has("supplementTombstones"))
        setSupplementTombstones(parsed.supplementTombstones ?? {});
      if (has("fuelIntakeTombstones"))
        setFuelIntakeTombstones(parsed.fuelIntakeTombstones ?? {});
      if (has("mealFavoriteTombstones"))
        setMealFavoriteTombstones(parsed.mealFavoriteTombstones ?? {});
      if (has("standardMealTombstones"))
        setStandardMealTombstones(parsed.standardMealTombstones ?? {});
      if (has("workoutTemplateTombstones"))
        setWorkoutTemplateTombstones(parsed.workoutTemplateTombstones ?? {});
      if (has("weightLogs")) setWeightLogs(parsed.weightLogs ?? []);
      if (has("sleepLogs")) setSleepLogs(parsed.sleepLogs ?? []);
      if (has("workoutSessions")) setWorkoutSessions(parsed.workoutSessions ?? []);
      if (has("runSessions")) setRunSessions(parsed.runSessions ?? []);
      if (has("savedWorkoutTemplates"))
        setSavedWorkoutTemplates(
          (parsed.savedWorkoutTemplates ?? []).filter(
            notTombstoned(parsed.workoutTemplateTombstones ?? {}, (t: WorkoutTemplate) => t.addedAt ?? t.createdAt),
          ),
        );
      if (has("labEntries")) setLabEntries(parsed.labEntries ?? []);
      if (has("runActivities"))
        setRunActivitiesState(parsed.runActivities ?? demoRunActivities);
      if (has("runningPlan"))
        setRunningPlanState(parsed.runningPlan ?? null);
      if (has("runningGoal"))
        setRunningGoalState(parsed.runningGoal ?? null);
      if (has("moveGoal"))
        setMoveGoalState(parsed.moveGoal ?? null);
      if (has("periodizedPlan"))
        setPeriodizedPlanState(parsed.periodizedPlan ?? null);
      if (has("protocolCompletions")) setProtocolCompletions(parsed.protocolCompletions ?? []);
      if (has("trip")) setTripState(parsed.trip ?? null);
      if (has("travelActive")) setTravelActive(Boolean(parsed.travelActive));
      if (has("rehabCase")) setRehabCase(parsed.rehabCase ?? null);
      if (has("rehabEntries")) setRehabEntries(parsed.rehabEntries ?? []);
      if (has("recoveryConfig"))
        setRecoveryConfig({ ...DEFAULT_RECOVERY_CONFIG, ...(parsed.recoveryConfig ?? {}) });
      if (has("recoveryLogs")) setRecoveryLogs(parsed.recoveryLogs ?? []);
      if (has("coachRole") && parsed.coachRole) setCoachRoleState(parsed.coachRole);
      if (has("coachMemory")) setCoachMemory((parsed.coachMemory ?? {}) as typeof coachMemory);
      if (has("coachDailyUsage")) setCoachDailyUsage((parsed.coachDailyUsage ?? {}) as CoachDailyUsage);
      if (has("demoMode")) setDemoModeState(Boolean(parsed.demoMode));
      if (has("demoExpiresAt")) setDemoExpiresAtState((parsed.demoExpiresAt as string | null) ?? null);
      if (has("autopilotEnabled")) setAutopilotEnabledState(Boolean(parsed.autopilotEnabled));
      if (has("autopilotDecisions")) setAutopilotDecisions(parsed.autopilotDecisions ?? []);
      if (has("autopilotNotifications")) setAutopilotNotifications(parsed.autopilotNotifications ?? {});
      if (has("selectedTier") && parsed.selectedTier) setSelectedTierState(parsed.selectedTier);
      if (has("subscriptionStatus") && parsed.subscriptionStatus)
        setSubscriptionStatusState(parsed.subscriptionStatus);
      if (has("isTestPlan")) setIsTestPlanState(Boolean(parsed.isTestPlan));
      if (has("resilienzStartDate")) setResilienzStartDate(parsed.resilienzStartDate ?? null);
      if (has("breathworkHapticsEnabled"))
        setBreathworkHapticsEnabledState(Boolean(parsed.breathworkHapticsEnabled));
      if (has("breathworkAudioEnabled"))
        setBreathworkAudioEnabledState(Boolean(parsed.breathworkAudioEnabled));
      if (has("completedPlan")) {
        const ids = parsed.completedPlan ?? [];
        setPlan((prev) => prev.map((a) => ({ ...a, done: ids.includes(a.id) })));
      }
      // Write the restored state back to AsyncStorage so it survives the next
      // cold start even without a re-upload.
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload)).catch(() => {});
    } catch {
      // Corrupt remote payload — ignore, keep local state.
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseHistory, defaultConsents, demoRunActivities, mergeHealthProfile]);

  // ---- Autopilot ------------------------------------------------------------
  // Proposals + week are DERIVED purely from existing engines and state — never
  // persisted, so reloads can never double-award. Only user decisions persist.
  const autopilotProposals = useMemo<AutopilotProposal[]>(
    () =>
      autopilotEnabled
        ? buildAutopilotProposals(
            today,
            history,
            score,
            profile.primaryGoal,
            profile.dietaryStyle,
          )
        : [],
    [autopilotEnabled, today, history, score, profile.primaryGoal, profile.dietaryStyle],
  );

  const autopilotWeek = useMemo<AutopilotWeekDay[]>(
    () =>
      autopilotEnabled
        ? buildAutopilotWeek(today, history, score, profile.primaryGoal)
        : [],
    [autopilotEnabled, today, history, score, profile.primaryGoal],
  );

  // A proposal is pending until the user decides on it. Check-in / wind-down
  // proposals are also resolved by the user actually completing those flows
  // (a check-in for today), so they drop out of the pending count too.
  const autopilotImpact = useMemo<AutopilotImpact>(
    () => computeAutopilotImpact(autopilotDecisions, history),
    [autopilotDecisions, history],
  );

  // Day-rollover guard: expire stale pending proposals from previous days.
  const prevProposalsRef = useRef<AutopilotProposal[]>([]);
  const prevDateRef = useRef<string>(today.date);
  useEffect(() => {
    if (prevDateRef.current !== today.date) {
      if (autopilotEnabled && prevProposalsRef.current.length > 0) {
        const next = expireStaleProposals(
          autopilotDecisions,
          prevProposalsRef.current,
          today.date,
        );
        if (next !== autopilotDecisions) {
          setAutopilotDecisions(next);
          persist({ autopilotDecisions: next });
        }
      }
      prevDateRef.current = today.date;
    }
    prevProposalsRef.current = autopilotProposals;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today.date]);

  const autopilotPendingCount = useMemo(() => {
    const decidedIds = new Set(
      autopilotDecisions
        .filter((d) => d.date === today.date)
        .map((d) => d.proposalId),
    );
    return autopilotProposals.filter((p) => {
      if (decidedIds.has(p.id)) return false;
      if (p.kind === "checkin" && checkin && checkin.date === today.date)
        return false;
      return true;
    }).length;
  }, [autopilotProposals, autopilotDecisions, today.date, checkin]);

  const autopilotProposalStatus = useCallback(
    (proposalId: string): AutopilotStatus =>
      proposalStatus({ id: proposalId }, autopilotDecisions),
    [autopilotDecisions],
  );

  const setAutopilotEnabled = useCallback(
    (on: boolean) => {
      setAutopilotEnabledState(on);
      persist({ autopilotEnabled: on });
    },
    [persist],
  );

  const recordAutopilotDecision = useCallback(
    (p: AutopilotProposal, status: Exclude<AutopilotStatus, "pending">) => {
      setAutopilotDecisions((prev) => {
        // One decision per proposal id — re-deciding replaces the prior record.
        const next: AutopilotDecision[] = [
          ...prev.filter((d) => d.proposalId !== p.id),
          {
            id: uid(),
            proposalId: p.id,
            date: p.date,
            kind: p.kind,
            title: p.title,
            reason: p.reason,
            pillar: p.pillar,
            status,
            at: Date.now(),
          },
        ];
        persist({ autopilotDecisions: next });
        return next;
      });
    },
    [persist],
  );

  // Confirming a proposal routes it through the SAME context logger a manual
  // action uses, so the deterministic score + rewards react identically.
  // "navigate" proposals are reminders — confirming only records the decision;
  // the screen handles opening the linked flow.
  const confirmAutopilotProposal = useCallback(
    (p: AutopilotProposal) => {
      const exec = p.exec;
      switch (exec.mode) {
        case "workout":
          logWorkoutSession(exec.payload);
          break;
        case "meal":
          logMeal(exec.payload);
          break;
        case "protocol":
          completeProtocol(exec.payload);
          break;
        case "fuel":
          addFuelIntake(exec.payload);
          break;
        case "navigate":
          break;
      }
      recordAutopilotDecision(p, "confirmed");
      // Schedule a daily local reminder for this confirmed proposal (best-effort, no-op on web).
      if (Platform.OS !== "web") {
        void (async () => {
          try {
            if (Platform.OS === "android") {
              await Notifications.setNotificationChannelAsync("autopilot", {
                name: "Autopilot",
                importance: Notifications.AndroidImportance.DEFAULT,
              });
            }
            const notifId = await Notifications.scheduleNotificationAsync({
              content: {
                title: "FoodLoop Autopilot",
                body: p.title,
                data: { screen: "autopilot" },
                ...(Platform.OS === "android" ? { channelId: "autopilot" } : {}),
              },
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
                hour: p.notificationTime.hour,
                minute: p.notificationTime.minute,
                repeats: true,
              },
            });
            setAutopilotNotifications((prev) => {
              const next = { ...prev, [p.id]: notifId };
              persist({ autopilotNotifications: next });
              return next;
            });
          } catch {
            // Notification permission not granted, simulator, or web — silently skip.
          }
        })();
      }
    },
    [logWorkoutSession, logMeal, completeProtocol, addFuelIntake, recordAutopilotDecision, persist],
  );

  const cancelAutopilotReminder = useCallback(
    async (proposalId: string) => {
      const notifId = autopilotNotifications[proposalId];
      if (!notifId) return;
      try {
        await Notifications.cancelScheduledNotificationAsync(notifId);
      } catch {
        // Best-effort — ignore errors (notification may have already fired).
      }
      setAutopilotNotifications((prev) => {
        const next = { ...prev };
        delete next[proposalId];
        persist({ autopilotNotifications: next });
        return next;
      });
    },
    [autopilotNotifications, persist],
  );

  const rejectAutopilotProposal = useCallback(
    (p: AutopilotProposal) => recordAutopilotDecision(p, "rejected"),
    [recordAutopilotDecision],
  );

  // Adjust = the user wants to tweak it manually on the linked screen; we record
  // the decision (so it leaves the pending list) and the screen routes there.
  const adjustAutopilotProposal = useCallback(
    (p: AutopilotProposal) => recordAutopilotDecision(p, "adjusted"),
    [recordAutopilotDecision],
  );

  const clearAutopilotDecisions = useCallback(() => {
    setAutopilotDecisions([]);
    persist({ autopilotDecisions: [] });
  }, [persist]);

  const startResilienzProgram = useCallback(() => {
    const date = baseHistory[baseHistory.length - 1].date;
    setResilienzStartDate(date);
    persist({ resilienzStartDate: date });
  }, [persist, baseHistory]);

  const resetResilienzProgram = useCallback(() => {
    setResilienzStartDate(null);
    persist({ resilienzStartDate: null });
  }, [persist]);

  // ---- Guidance System actions ------------------------------------------------

  const markGuidanceSeen = useCallback(
    (id: string) => {
      setSeenGuidance((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev, id];
        persist({ seenGuidance: next });
        return next;
      });
    },
    [persist],
  );

  const resetGuidance = useCallback(() => {
    setSeenGuidance([]);
    persist({ seenGuidance: [] });
  }, [persist]);

  const setReminderTime = useCallback(
    (t: string) => {
      setReminderTimeState(t);
      persist({ reminderTime: t });
    },
    [persist],
  );

  const setRoutineReminder = useCallback(
    (pillar: PillarKey, patch: Partial<RoutineReminderSetting>) => {
      setRoutineRemindersState((prev) => {
        const current = prev[pillar] ?? { enabled: false, time: null };
        const next = { ...prev, [pillar]: { ...current, ...patch } };
        persist({ routineReminders: next });
        return next;
      });
    },
    [persist],
  );

  // ---- Widget Board actions ---------------------------------------------------

  const reorderWidgets = useCallback((ids: WidgetId[]) => {
    setWidgetConfig((prev) => {
      const next: WidgetConfig = { ...prev, ids };
      AsyncStorage.setItem(WIDGET_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleWidget = useCallback((id: WidgetId) => {
    setWidgetConfig((prev) => {
      const isHidden = prev.hidden.includes(id);
      const nextHidden = isHidden
        ? prev.hidden.filter((h) => h !== id)
        : [...prev.hidden, id];
      const next: WidgetConfig = { ...prev, hidden: nextHidden };
      AsyncStorage.setItem(WIDGET_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value: FoodLoopState = {
    account,
    profile,
    history,
    today,
    score,
    lifeScore,
    lifeScoreSeries,
    subScoreSeries,
    recommendations,
    plan,
    consents,
    sources,
    audit,
    coachMessages,
    coachRole,
    cart,
    purchases,
    productUsage,
    productDismissals,
    walletEntries,
    walletAvailableCents: walletAvail,
    rewardEarnEntries,
    rewardRedemptions,
    rewardsPoints,
    rewardsEarnedTotal,
    scoreImpact,
    shopRecommendations,
    topShopRec,
    feedbackReminder,
    bookings,
    sessionRatings,
    partnerSuggestions,
    matchFeedback,
    shopRequests,
    hydrated,
    onboarded,
    joinedChallenges,
    likedPosts,
    feedPosts,
    postReactions,
    joinedGroups,
    eventRSVPs,
    buddyConnections,
    eventFeedback,
    challengeCheckins,
    checkInChallenge,
    reportedPosts,
    reportPost,
    leaderboardOptIn,
    setLeaderboardOptIn,
    breathworkHapticsEnabled,
    setBreathworkHapticsEnabled,
    breathworkAudioEnabled,
    setBreathworkAudioEnabled,
    rpi,
    checkin,
    checkinHistory,
    watchCheckin,
    clearWatchCheckin,
    loggedMeals,
    foodLogs,
    mealPlanLogs,
    mealFavorites,
    standardMeals,
    fuelIntakes,
    gutHealthQuickSources,
    addCustomGutHealthSource,
    addGutHealthSourceFromProduct,
    removeGutHealthQuickSource,
    weightLogs,
    sleepLogs,
    workoutSessions,
    runSessions,
    runActivities,
    runningPlan,
    runningGoal,
    moveGoal,
    periodizedPlan,
    addRunActivity,
    setRunningPlan,
    setRunningGoal,
    setMoveGoal,
    setPeriodizedPlan,
    protocolCompletions,
    rehabCase,
    rehabEntries,
    rehabDaily,
    recoveryConfig,
    recoveryLogs,
    loopyBadgeCount,
    clearLoopyBadge,
    autopilotEnabled,
    autopilotProposals,
    autopilotWeek,
    autopilotDecisions,
    autopilotPendingCount,
    autopilotProposalStatus,
    setAutopilotEnabled,
    autopilotImpact,
    autopilotNotifications,
    confirmAutopilotProposal,
    rejectAutopilotProposal,
    adjustAutopilotProposal,
    cancelAutopilotReminder,
    clearAutopilotDecisions,
    widgetConfig,
    reorderWidgets,
    toggleWidget,
    togglePlanAction,
    submitCheckin,
    clearCheckin,
    logMeal,
    removeMeal,
    addFoodLog,
    removeFoodLog,
    updateFoodLog,
    addMealPlanLog,
    removeMealPlanLog,
    saveMealFavorite,
    removeMealFavorite,
    restoreMealFavorite,
    logMealFavorite,
    addStandardMeal,
    removeStandardMeal,
    restoreStandardMeal,
    updateStandardMeal,
    logStandardMeal,
    addFuelIntake,
    removeFuelIntake,
    userSupplements,
    addUserSupplement,
    updateUserSupplement,
    removeUserSupplement,
    restoreUserSupplement,
    pillarRoutines,
    pillarRoutineProgress,
    saveRoutine,
    deleteRoutine,
    restoreRoutine,
    completeRoutine,
    logWeight,
    removeWeightLog,
    logSleep,
    removeSleepLog,
    logWorkoutSession,
    removeWorkoutSession,
    logRunSession,
    removeRunSession,
    savedWorkoutTemplates,
    saveWorkoutTemplate,
    removeWorkoutTemplate,
    updateWorkoutTemplate,
    labEntries,
    addLabEntry,
    removeLabEntry,
    completeProtocol,
    removeProtocolCompletion,
    startRehabCase,
    endRehabCase,
    addRehabEntry,
    removeRehabEntry,
    setRecoveryEnabled,
    setRecoveryMode,
    setRecoveryWindow,
    keepRecoveryWindow,
    overrideRecoveryWindow,
    clearTodayRecoveryLog,
    toggleConsent,
    toggleSource,
    addCoachMessage,
    updateCoachMessage,
    clearCoach,
    setCoachRole,
    coachMemory,
    coachDailyUsage,
    updateCoachMemory,
    incrementCoachUsage,
    addToCart,
    setCartQty,
    removeFromCart,
    clearCart,
    checkout,
    redeemReward,
    markRoutineAdded,
    logProductUsage,
    dismissProduct,
    addBooking,
    cancelBooking,
    rateSession,
    suggestPartner,
    sendMatchFeedback,
    requestShopItem,
    withdrawShopRequest,
    updateProfile,
    healthProfile,
    updateHealthProfile,
    setAccount,
    completeOnboarding,
    resetOnboarding,
    toggleChallenge,
    toggleLike,
    toggleReaction,
    createPost,
    toggleGroup,
    toggleEventRSVP,
    requestBuddy,
    myInviteCode,
    realBuddies,
    connectBuddy,
    disconnectBuddy,
    confirmBuddyCheckin,
    sendEventFeedback,
    trip,
    travelActive,
    activeTravelPlan,
    setTrip,
    clearTrip,
    toggleTravelActive,
    rehabLastSeenPhase,
    markRehabPhaseSeen,
    reseed,
    seedRehabDemo,
    demoMode,
    setDemoMode,
    demoExpiresAt,
    setDemoExpiresAt,
    enableAllConsents,
    resilienzStartDate,
    startResilienzProgram,
    resetResilienzProgram,
    seenGuidance,
    markGuidanceSeen,
    resetGuidance,
    reminderTime,
    setReminderTime,
    routineReminders,
    setRoutineReminder,
    selectedTier,
    subscriptionStatus,
    isTestPlan,
    setSelectedTier,
    weather,
    userLocation: userLocationState,
    requestWeatherLocation: userLocationState.useDeviceLocation,
    lastPersistAt,
    applyServerSnapshot,
    loopSuggestions,
    addLoopSuggestion,
    activateLoopSuggestion,
    dismissLoopSuggestion,
  };

  return (
    <FoodLoopContext.Provider value={value}>
      {children}
    </FoodLoopContext.Provider>
  );
}

export function useFoodLoop() {
  const ctx = useContext(FoodLoopContext);
  if (!ctx) throw new Error("useFoodLoop must be used within FoodLoopProvider");
  return ctx;
}

export {
  demoBuddies,
  demoChallenges,
  demoEvents,
  demoFeed,
  demoFeedPosts,
  demoGroups,
  demoPartners,
  demoProducts,
  shopBundles,
};
