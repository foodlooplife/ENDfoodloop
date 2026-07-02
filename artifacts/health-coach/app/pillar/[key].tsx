import { Feather } from "@expo/vector-icons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { UpgradeGate } from "@/components/UpgradeGate";
import { LockedFeatureCard } from "@/components/LockedFeatureCard";
import { CreatePostSheet } from "@/components/connect/CreatePostSheet";
import { buildPillarSharePayload } from "@/lib/shareStats";
import { useConnectStoreContext } from "@/context/ConnectStoreContext";
import { donateSiriActivity } from "@/lib/siriIntents";

import {
  BulletList,
  Callout,
  CurveChart,
  FeatureSection,
  RangeMeter,
  SegmentedTabs,
  Sparkline,
  StackedBar,
  StatGrid,
  StatusPill,
} from "@/components/pillars/parts";
import { MetricCorridor, TargetBand, ZoneScale } from "@/components/viz";
import { ErrorState, ProgressBar, shadow, Skeleton, tapFeedback, withAlpha } from "@/components/ui";
import { InfoIcon } from "@/components/GlossarySheet";
import { ProtocolPlayer } from "@/components/ProtocolPlayer";
import { BarcodeScanner } from "@/components/BarcodeScanner";
import { PhotoFoodLogger } from "@/components/PhotoFoodLogger";
import { useAuth } from "@clerk/expo";
import { externalToFoodLog, photoToFoodLog, scaleExternalFood } from "@/lib/barcodeLog";
import {
  lookupBarcode,
  searchExternalFoods,
  sourceLabel,
  type ExternalFood,
  type PhotoFood,
} from "@/lib/nutrition";
import {
  exerciseProvider,
  foodProvider,
  protocolProvider,
} from "@/lib/providers";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  biohackingLibrary,
  burnoutRisk,
  caffeineModel,
  chronoNutrition,
  clamp,
  cognitiveForecast,
  dopamineState,
  FERMENTED_SOURCES,
  fitnessEstimate,
  GUT_RELEVANT_TAGS,
  gutBrainInsight,
  gutHealthDeepDive,
  hrvFingerprint,
  hrZones,
  injuryRisk,
  loadStatus,
  macroSplit,
  MEAL_LIBRARY,
  meditationRec,
  metabolismFingerprint,
  MentalAction,
  mentalNextAction,
  mentalTracking,
  interventionsMatcher,
  moodCorrelation,
  buildResilienzProgram,
  suggestTodayProtocol,
  micronutrients,
  mobilityRoutine,
  periWorkout,
  PREBIOTIC_SOURCES,
  protocolEffectEstimate,
  recoveryConnections,
  recoveryReadiness,
  sleepArchitecture,
  sleepRootCause,
  supplementIntelligence,
  trainingCalibration,
  computeWakeWindow,
  windDownPlan,
} from "@/lib/pillarEngines";
import {
  AdaptiveFuelFrame,
  adaptiveFuelFrame,
  buildDayMealPlan,
  buildShoppingList,
  buildWeekMealPlan,
  dietTagFromStyle,
  foodToRecovery,
  macroTargets,
  MealPlanOptions,
  PlannedMeal,
} from "@/lib/fuelPlanner";
import { buildFuelExplanation, fuelIntakeBadge } from "@/lib/fuelExplanations";
import { checkSafety, MEDICAL_RESPONSE, RED_FLAG_RESPONSE } from "@/lib/coach";
import {
  RUN_KIND_META,
  RUN_PLANS,
  RunPlanId,
  estimate1RM,
  fmtClock,
  fmtDuration,
  fmtPace,
  getRunPlan,
  nextRunSession,
  personalRecords,
  runStats,
  volumeByMuscle,
  runningContextForMove,
} from "@/lib/moveEngine";
import {
  buildRunDashboard,
  computeRunningInjuryRisk,
  adaptDailyWorkout,
  buildRunPlan,
} from "@/lib/runningEngine";
import {
  buildPeriodizedPlan,
  currentPeriodizedWeek,
  currentPlanWeekNumber,
  daysToEvent,
  macroCycleProgress,
  phaseLabel,
  planStatusLine,
  sportLabel,
  sportPerformanceModel,
  volumeIndex,
  weeksRemaining,
  adaptPeriodizedSessions,
  plannedTrainingForDate,
  SPORT_GOALS,
} from "@/lib/periodizationEngine";
import type { PlannedTrainingDay } from "@/lib/periodizationEngine";
import type { MoveGoal, PeriodizedPlan, SportType, CyclePhase } from "@/lib/types";
import { pillarProtocol } from "@/lib/protocols";
import { PROTOCOL_LIBRARY } from "@/lib/data/protocols";
import { DailyArticleCard } from "@/components/DailyArticleCard";
import { StandardMealsSection } from "@/components/StandardMealsSection";
import { showToast } from "@/components/StatusToast";
import { computeScore, PILLAR_META } from "@/lib/scoreEngine";
import {
  DayMetrics,
  Exercise,
  FoodLog,
  HealthProfile,
  MealFavorite,
  MetricBreakdown,
  PillarKey,
  Protocol,
  RunActivity,
  RunSession,
  RunningGoalType,
  RunningWorkout,
  ScoreResult,
  WeatherContext,
  WorkoutSession,
} from "@/lib/types";
import { toWeatherContext } from "@/lib/weatherUtils";
import { computeActiveLoops, pillarLabel } from "@/lib/loopEngine";

const VALID: PillarKey[] = ["recover", "move", "fuel", "mind"];

type PillarView = "plan" | "track" | "insights";

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export default function PillarDetailScreen() {
  const c = useColors();
  const { key, tab: tabParam } = useLocalSearchParams<{ key: string; tab?: string }>();
  const { score, history, today, profile, standardMeals, logStandardMeal, removeFoodLog } = useFoodLoop();

  const pk = (VALID.includes(key as PillarKey) ? key : "recover") as PillarKey;
  const pillar = score.pillars[pk];
  const meta = PILLAR_META[pk];
  const color = c[pk];
  const displayName = profile.displayName ?? "Anna";

  const TABS = [
    { key: "uebersicht", label: "Übersicht" },
    { key: "plan", label: "Plan" },
    // Dedicated Einblicke (Insights) tab between Plan and Messen for all pillars —
    // all explanatory/analytical content (see Feature Assignment Notes at each *Features component).
    { key: "insights", label: "Einblicke" },
    { key: "track", label: "Messen" },
    { key: "library", label: "Bibliothek" },
    { key: "history", label: "Verlauf" },
  ];
  const initialTab = TABS.some((t) => t.key === tabParam) ? (tabParam as string) : "uebersicht";
  const { addUserPost } = useConnectStoreContext();
  const [tab, setTab] = useState(initialTab);
  const [showAllDetails, setShowAllDetails] = useState(true);

  // Donate the "Mahlzeit loggen" Siri activity when the user opens Fuel→Track,
  // so iOS can proactively suggest the shortcut at meal times.
  useEffect(() => {
    if (pk === "fuel" && tab === "track") {
      donateSiriActivity("LogFood");
    }
  }, [pk, tab]);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareToastMsg, setShareToastMsg] = useState<string | null>(null);
  const shareToastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const showShareToast = useCallback((msg: string) => {
    setShareToastMsg(msg);
    if (shareToastTimer.current !== undefined) clearTimeout(shareToastTimer.current);
    shareToastTimer.current = setTimeout(() => setShareToastMsg(null), 2400);
  }, []);
  const sharePayload = buildPillarSharePayload(pk, score, today);

  const proto = pillarProtocol(pk, score, today);

  // Fuel got a dedicated redesigned screen (premium hero card + Track/Plan/
  // Insights/Verlauf tabs). All hooks above still run unconditionally so the
  // hook order stays stable; `pk` never changes for a mounted screen instance.
  if (pk === "fuel") {
    return <FuelDetailScreen tabParam={tabParam} />;
  }

  return (
    <>
      <Stack.Screen options={{ title: meta.label }} />
      <ScrollView
        style={{ backgroundColor: c.background }}
        contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Simplified overview header (always visible) ── */}
        <View style={[styles.overviewHero, { backgroundColor: c.ink }]}>
          <View style={styles.overviewHead}>
            <View style={[styles.icon, { backgroundColor: "rgba(255,255,255,0.14)" }]}>
              <Feather name={meta.icon as any} size={22} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: "#fff", letterSpacing: -0.3 }}>
                {meta.label}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: "rgba(255,255,255,0.55)", marginTop: 2 }}>
                {meta.tagline}
              </Text>
            </View>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 36, color: "#fff", letterSpacing: -1 }}>
              {Math.round(pillar.score)}
            </Text>
          </View>

          <View style={{ marginTop: 14 }}>
            <ProgressBar value={pillar.score} color="rgba(255,255,255,0.9)" track="rgba(255,255,255,0.2)" height={4} />
          </View>

          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 15, color: "rgba(255,255,255,0.82)", lineHeight: 22, marginTop: 14 }}>
            {proto.headline}
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: "rgba(255,255,255,0.6)", lineHeight: 19, marginTop: 6 }}>
            {proto.rationale}
          </Text>

          <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
            <Pressable
              onPress={() => {
                tapFeedback();
                router.push(proto.cta.href as any);
              }}
              style={({ pressed }) => [
                styles.primaryAction,
                { flex: 1 },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink, letterSpacing: -0.2 }}>
                {proto.cta.label}
              </Text>
              <Feather name="arrow-right" size={14} color={c.ink} />
            </Pressable>
            <Pressable
              onPress={() => {
                tapFeedback();
                const PILLAR_COACH_QUESTIONS: Record<string, string> = {
                  recover: "Warum ist mein Schlaf und HRV heute so?",
                  move: "Wie plane ich heute mein Training und Load?",
                  fuel: "Wie erreiche ich heute mein Protein- und Ernährungsziel?",
                  mind: "Wie senke ich heute Stress und verbessere meinen Fokus?",
                };
                const q = PILLAR_COACH_QUESTIONS[pk] ?? "Erkläre mir diese Säule.";
                router.push({ pathname: "/(tabs)/coach", params: { intent: "ask", q } } as any);
              }}
              style={({ pressed }) => [
                {
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  paddingVertical: 11,
                  paddingHorizontal: 14,
                  borderRadius: 10,
                  backgroundColor: "rgba(255,255,255,0.14)",
                },
                pressed && { opacity: 0.75 },
              ]}
            >
              <Feather name="message-circle" size={14} color="#fff" />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>
                Coach fragen
              </Text>
            </Pressable>
          </View>

        </View>

        {/* ── Share button ── */}
        <Pressable
          onPress={() => { tapFeedback(); setShareOpen(true); }}
          style={({ pressed }) => [
            styles.shareBtn,
            { borderColor: c.border, backgroundColor: c.surface, marginTop: 12 },
            pressed && { opacity: 0.7 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`${meta.label} teilen`}
        >
          <Feather name="share-2" size={14} color={c.secondary} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>
            {meta.label} teilen
          </Text>
        </Pressable>

        {/* ── Alle Details toggle ── */}
        <Pressable
          onPress={() => {
            tapFeedback();
            setShowAllDetails((v) => !v);
          }}
          style={({ pressed }) => [
            styles.detailToggle,
            { backgroundColor: c.surface, borderColor: c.border },
            pressed && { opacity: 0.75 },
          ]}
        >
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
            {showAllDetails ? "Einfache Ansicht" : "Alle Details anzeigen"}
          </Text>
          <Feather name={showAllDetails ? "chevron-up" : "chevron-down"} size={16} color={c.secondary} />
        </Pressable>

        {showAllDetails && (
          <>
            <View style={{ marginTop: 14, marginBottom: 4 }}>
              <SegmentedTabs tabs={TABS} active={tab} onChange={setTab} />
            </View>

            {tab === "uebersicht" && (
              <OverviewTab pk={pk} pillar={pillar} score={score} today={today} history={history} color={color} />
            )}

            {tab === "plan" && (
              <View style={{ gap: 12, marginTop: 16 }}>
                {/* MOVED from Messen (all pillars): loop suggestions propose future shop/booking actions → Plan */}
                <LoopSuggestionCards pillarKey={pk} />
                <GuidedProtocols pk={pk} />
                {pk === "recover" && <RecoverFeatures view="plan" today={today} history={history} recoverScore={pillar.score} />}
                {pk === "move" && <MoveFeatures view="plan" today={today} history={history} recoverScore={score.pillars.recover.score} />}
                {pk === "mind" && <MindFeatures view="plan" today={today} history={history} recoverScore={score.pillars.recover.score} />}
                {pk === "mind" && (
                  <View>
                    <SectionTitle text="Tagesartikel" />
                    <DailyArticleCard />
                  </View>
                )}
                <SectionTitle text="Protokoll heute" />
                <ProtocolCard pk={pk} score={score} today={today} />
              </View>
            )}

            {tab === "insights" && (
              <View style={{ gap: 12, marginTop: 16 }}>
                {pk === "recover" && <RecoverFeatures view="insights" today={today} history={history} recoverScore={pillar.score} />}
                {pk === "move" && <MoveFeatures view="insights" today={today} history={history} recoverScore={score.pillars.recover.score} />}
                {pk === "mind" && <MindFeatures view="insights" today={today} history={history} recoverScore={score.pillars.recover.score} />}
              </View>
            )}

            {tab === "track" && (
              <View style={{ gap: 12, marginTop: 16 }}>
                {/* LoopSuggestionCards MOVED to Plan for all pillars (they propose future actions, not recording) */}
                {pk === "recover" && <RecoverFeatures view="track" today={today} history={history} recoverScore={pillar.score} />}
                {pk === "move" && <MoveFeatures view="track" today={today} history={history} recoverScore={score.pillars.recover.score} />}
                {pk === "mind" && <MindFeatures view="track" today={today} history={history} recoverScore={score.pillars.recover.score} />}
                <SectionTitle text="Metriken" />
                <View style={{ gap: 12 }}>
                  {[...pillar.metrics]
                    .sort((a, b) => a.score - b.score)
                    .map((m) => (
                      <MetricRow key={m.key} metric={m} color={color} />
                    ))}
                </View>
              </View>
            )}

            {tab === "library" && <LibraryTab pk={pk} />}

            {tab === "history" && <HistoryTab pk={pk} />}
          </>
        )}
      </ScrollView>

      {/* ── Share sheet ── */}
      <CreatePostSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        onCreatePost={addUserPost}
        displayName={displayName}
        contextSuggestion={sharePayload.contextSuggestion}
        showToast={showShareToast}
        prefilledType={sharePayload.type}
        prefilledStats={sharePayload.stats}
        prefilledCaption={sharePayload.caption}
      />

      {/* ── Toast ── */}
      {shareToastMsg ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            alignSelf: "center",
            bottom: 36,
            backgroundColor: c.ink,
            paddingHorizontal: 18,
            paddingVertical: 10,
            borderRadius: 20,
          }}
        >
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.primaryForeground }}>
            {shareToastMsg}
          </Text>
        </View>
      ) : null}
    </>
  );
}

// ============================================================
// FUEL REDESIGN — dedicated premium screen (hero card + Track/Plan/
// Insights/Verlauf underline tabs). Strictly monochrome; every animation
// respects useReducedMotion.
// ============================================================

const FUEL_TABS = [
  { key: "track", label: "Track" },
  { key: "plan", label: "Plan" },
  { key: "insights", label: "Insights" },
  { key: "history", label: "Verlauf" },
] as const;
type FuelTabKey = (typeof FUEL_TABS)[number]["key"];

const FUEL_EASE = Easing.bezier(0.25, 0.1, 0.25, 1);

type FuelMetric = ScoreResult["pillars"]["fuel"]["metrics"][number];

/** Map legacy ?tab= params (uebersicht/plan/track/library/history) onto the new tab set. */
function mapLegacyFuelTab(t?: string): FuelTabKey {
  if (t === "plan") return "plan";
  if (t === "history") return "history";
  if (t === "uebersicht") return "insights";
  return "track";
}

const FUEL_POTENTIAL_TEXT: Record<string, string> = {
  protein: "Zu wenig Protein bremst heute Sättigung und Regeneration.",
  fiber: "Wenig Ballaststoffe — dein Mikrobiom braucht Nachschub.",
  hydration: "Zu wenig Flüssigkeit drückt heute Fokus und Score.",
  calorie_consistency: "Deine Kalorien schwanken stark um das Tagesziel.",
  meal_timing: "Unregelmäßige Essenszeiten senken heute deinen Score.",
  micro_supplement: "Mikronährstoff-Lücken kosten heute stille Punkte.",
};

/** Staggered card entrance (40 ms per index). Static when reduced motion is on. */
function StaggerIn({ index, children }: { index: number; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const v = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) {
      v.value = 1;
      return;
    }
    v.value = 0;
    v.value = withDelay(index * 40, withTiming(1, { duration: 300, easing: FUEL_EASE }));
  }, [reduce, index, v]);
  const st = useAnimatedStyle(() => ({
    opacity: v.value,
    transform: [{ translateY: (1 - v.value) * 8 }],
  }));
  return <Animated.View style={st}>{children}</Animated.View>;
}

function FuelDetailScreen({ tabParam }: { tabParam?: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const { score, history, today, profile } = useFoodLoop();
  const { addUserPost } = useConnectStoreContext();
  const pillar = score.pillars.fuel;
  const displayName = profile.displayName ?? "Anna";

  const [tab, setTab] = useState<FuelTabKey>(mapLegacyFuelTab(tabParam));
  const [displayedTab, setDisplayedTab] = useState<FuelTabKey>(mapLegacyFuelTab(tabParam));

  // ── share sheet + toast (same wiring as the generic pillar screen) ──
  const [shareOpen, setShareOpen] = useState(false);
  const [shareToastMsg, setShareToastMsg] = useState<string | null>(null);
  const shareToastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const showShareToast = useCallback((msg: string) => {
    setShareToastMsg(msg);
    if (shareToastTimer.current !== undefined) clearTimeout(shareToastTimer.current);
    shareToastTimer.current = setTimeout(() => setShareToastMsg(null), 2400);
  }, []);
  const sharePayload = buildPillarSharePayload("fuel", score, today);

  // Donate the "Mahlzeit loggen" Siri activity when the Track tab is shown.
  useEffect(() => {
    if (displayedTab === "track") donateSiriActivity("LogFood");
  }, [displayedTab]);

  // Per-day fuel scores for the Insights trend + Verlauf rows. `history` ends
  // WITH today, so the last entry is today's live fuel score.
  const fuelSeries = useMemo(() => {
    const last = history.slice(-7);
    const start = history.length - last.length;
    return last.map((d, i) => ({
      date: d.date,
      score: Math.round(computeScore(d, history.slice(0, start + i)).pillars.fuel.score),
    }));
  }, [history]);

  // ── animated pane transition: fade out + lift, swap, fade in ──
  const paneOpacity = useSharedValue(1);
  const paneShift = useSharedValue(0);
  const isFirstPane = useRef(true);
  useEffect(() => {
    if (tab === displayedTab) return;
    if (reduce) {
      setDisplayedTab(tab);
      return;
    }
    paneShift.value = withTiming(-8, { duration: 140, easing: FUEL_EASE });
    paneOpacity.value = withTiming(0, { duration: 140, easing: FUEL_EASE }, (finished) => {
      if (finished) runOnJS(setDisplayedTab)(tab);
    });
  }, [tab, displayedTab, reduce, paneOpacity, paneShift]);
  useEffect(() => {
    if (isFirstPane.current) {
      isFirstPane.current = false;
      return;
    }
    if (reduce) {
      paneOpacity.value = 1;
      paneShift.value = 0;
      return;
    }
    paneOpacity.value = 0;
    paneShift.value = 8;
    paneOpacity.value = withTiming(1, { duration: 300, easing: FUEL_EASE });
    paneShift.value = withTiming(0, { duration: 300, easing: FUEL_EASE });
  }, [displayedTab, reduce, paneOpacity, paneShift]);
  const paneStyle = useAnimatedStyle(() => ({
    opacity: paneOpacity.value,
    transform: [{ translateY: paneShift.value }],
  }));

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flex: 1, backgroundColor: c.background }}>
        {/* ── custom header: back pill · centered title · share ── */}
        <View style={[fuelStyles.headerRow, { paddingTop: insets.top + 8 }]}>
          <Text style={[fuelStyles.headerTitle, { color: c.ink }]} pointerEvents="none">
            Fuel
          </Text>
          <Pressable
            onPress={() => {
              tapFeedback();
              router.back();
            }}
            accessibilityRole="button"
            accessibilityLabel="Zurück"
            style={({ pressed }) => [
              fuelStyles.backPill,
              shadow.sm,
              { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Feather name="chevron-left" size={16} color={c.ink} />
            <Text style={[fuelStyles.backText, { color: c.ink }]}>Zurück</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              tapFeedback();
              setShareOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Fuel-Score teilen"
            style={({ pressed }) => [
              fuelStyles.shareBtn,
              shadow.sm,
              { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Feather name="share-2" size={15} color={c.ink} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={{ padding: 20, paddingTop: 12, paddingBottom: 60 }}
          showsVerticalScrollIndicator={false}
        >
          <FuelHeroCard
            pillar={pillar}
            today={today}
            profileGoal={profile.primaryGoal}
            onPrioritize={() => setTab("track")}
            onPotential={() => setTab("insights")}
          />

          <View style={{ marginTop: 20 }}>
            <FuelTabBar active={tab} onChange={setTab} />
          </View>

          <Animated.View key={displayedTab} style={[paneStyle, { marginTop: 16 }]}>
            {displayedTab === "track" && <FuelTrackTab today={today} score={score} />}
            {displayedTab === "plan" && (
              <FuelPlanTab today={today} history={history} score={score} />
            )}
            {displayedTab === "insights" && (
              <FuelInsightsTab pillar={pillar} series={fuelSeries} today={today} history={history} score={score} />
            )}
            {displayedTab === "history" && <FuelVerlaufTab series={fuelSeries} />}
          </Animated.View>
        </ScrollView>
      </View>

      {/* ── Share sheet ── */}
      <CreatePostSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        onCreatePost={addUserPost}
        displayName={displayName}
        contextSuggestion={sharePayload.contextSuggestion}
        showToast={showShareToast}
        prefilledType={sharePayload.type}
        prefilledStats={sharePayload.stats}
        prefilledCaption={sharePayload.caption}
      />

      {/* ── Toast ── */}
      {shareToastMsg ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            alignSelf: "center",
            bottom: 36,
            backgroundColor: c.ink,
            paddingHorizontal: 18,
            paddingVertical: 10,
            borderRadius: 20,
          }}
        >
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.primaryForeground }}>
            {shareToastMsg}
          </Text>
        </View>
      ) : null}
    </>
  );
}

// ── Hero: black card with animated count-up, progress bar, status + 2 insight cards ──
function FuelHeroCard({
  pillar,
  today,
  profileGoal,
  onPrioritize,
  onPotential,
}: {
  pillar: ScoreResult["pillars"]["fuel"];
  today: DayMetrics;
  profileGoal: string;
  onPrioritize: () => void;
  onPotential: () => void;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const { standardMeals, logStandardMeal, removeFoodLog } = useFoodLoop();
  const fuelScore = Math.round(pillar.score);

  // Count-up + progress bar share one animated value.
  const progress = useSharedValue(reduce ? fuelScore : 0);
  const [displayScore, setDisplayScore] = useState(reduce ? fuelScore : 0);
  useEffect(() => {
    if (reduce) {
      progress.value = fuelScore;
      setDisplayScore(fuelScore);
      return;
    }
    progress.value = withTiming(fuelScore, { duration: 900, easing: FUEL_EASE });
  }, [fuelScore, reduce, progress]);
  useAnimatedReaction(
    () => Math.round(progress.value),
    (v, prev) => {
      if (v !== prev) runOnJS(setDisplayScore)(v);
    },
  );
  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, progress.value))}%` as `${number}%`,
  }));

  const status =
    fuelScore >= 70
      ? { title: "Fuel im Ziel", body: "Deine Ernährung stützt den Score — Kurs halten." }
      : fuelScore >= 50
        ? { title: "Fuel stabil", body: "Solide Basis — zwei gezielte Hebel bringen dich heute über 70." }
        : { title: "Fuel unter Ziel", body: "Heute zählt jede Mahlzeit — starte mit Protein und Wasser." };

  // Priorisieren: offenes Protein + offenes Wasser (Ziel 2,5 L, wie im Score).
  const targets = macroTargets(today, profileGoal);
  const waterLeft = Math.max(0, 2.5 - today.hydration);
  const prioParts: string[] = [];
  if (targets.remainingProtein > 0) prioParts.push(`${targets.remainingProtein} g Protein offen`);
  if (waterLeft > 0.05) prioParts.push(`${de1(waterLeft)} L Wasser bis Ziel`);
  const prioTitle =
    targets.remainingProtein > 0 && waterLeft > 0.05
      ? "Protein & Hydration"
      : targets.remainingProtein > 0
        ? "Protein"
        : waterLeft > 0.05
          ? "Hydration"
          : "Ziele erreicht";
  const prioSub = prioParts.length
    ? prioParts.join(" · ")
    : "Protein- und Wasserziel erreicht — stark!";

  // Größtes Potenzial: schwächste Fuel-Metrik.
  const lowest = [...pillar.metrics].sort((a, b) => a.score - b.score)[0];
  const lowestScore = lowest ? Math.round(lowest.score) : 0;

  return (
    <View style={[fuelStyles.hero, shadow.lg, { backgroundColor: c.ink, borderRadius: c.radiusLg }]}>
      <View style={fuelStyles.heroTopRow}>
        <View style={fuelStyles.heroIconBox}>
          <Feather name="coffee" size={18} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={fuelStyles.heroTitle}>Fuel</Text>
          <Text style={fuelStyles.heroTagline}>Protein, Timing, Hydration</Text>
        </View>
        <Text style={fuelStyles.heroScore}>{displayScore}</Text>
      </View>

      <View style={fuelStyles.heroBarTrack}>
        <Animated.View style={[fuelStyles.heroBarFill, barStyle]} />
      </View>

      <Text style={fuelStyles.heroStatusLabel}>STATUS HEUTE</Text>
      <Text style={fuelStyles.heroStatusTitle}>{status.title}</Text>
      <Text style={fuelStyles.heroStatusBody}>{status.body}</Text>

      <Pressable
        onPress={() => {
          tapFeedback();
          onPrioritize();
        }}
        accessibilityRole="button"
        accessibilityLabel="Heute priorisieren — zum Track-Tab"
        style={({ pressed }) => [fuelStyles.heroInsightCard, { opacity: pressed ? 0.8 : 1 }]}
      >
        <Text style={fuelStyles.heroInsightLabel}>HEUTE PRIORISIEREN</Text>
        <View style={fuelStyles.heroInsightTitleRow}>
          <Text style={fuelStyles.heroInsightTitle}>{prioTitle}</Text>
          <Feather name="arrow-right" size={16} color="rgba(255,255,255,0.7)" />
        </View>
        <Text style={fuelStyles.heroInsightSub}>{prioSub}</Text>
      </Pressable>

      {lowest ? (
        <Pressable
          onPress={() => {
            tapFeedback();
            onPotential();
          }}
          accessibilityRole="button"
          accessibilityLabel="Größtes Potenzial — zu den Insights"
          style={({ pressed }) => [fuelStyles.heroInsightCard, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Text style={fuelStyles.heroInsightLabel}>GRÖSSTES POTENZIAL</Text>
          <View style={fuelStyles.heroInsightTitleRow}>
            <Text style={fuelStyles.heroInsightTitle}>{lowest.label}</Text>
            <Text style={fuelStyles.heroInsightScore}>{lowestScore}</Text>
          </View>
          <View style={fuelStyles.heroMiniTrack}>
            <View style={[fuelStyles.heroMiniFill, { width: `${Math.max(0, Math.min(100, lowestScore))}%` }]} />
          </View>
          <Text style={fuelStyles.heroInsightSub}>
            {FUEL_POTENTIAL_TEXT[lowest.key] ?? lowest.explanation}
          </Text>
        </Pressable>
      ) : null}

      {/* ── HEUTE PASSEND — Standardmahlzeit suggestion ── */}
      {(() => {
        if (targets.remainingProtein <= 20) return null;
        const candidates = standardMeals
          .filter((m) => m.estimatedProtein >= 30)
          .sort((a, b) => b.estimatedProtein - a.estimatedProtein);
        const suggestion = candidates[0];
        if (!suggestion) return null;
        return (
          <View style={styles.heroSuggestCard}>
            <Text style={styles.heroSuggestKicker}>HEUTE PASSEND</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroSuggestName} numberOfLines={1}>
                  {suggestion.name}
                </Text>
                <Text style={styles.heroSuggestMacros}>
                  {suggestion.estimatedKcal} kcal · {suggestion.estimatedProtein} g Protein — dir fehlen noch {targets.remainingProtein} g
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  tapFeedback();
                  const logId = logStandardMeal(suggestion.id);
                  if (!logId) return;
                  showToast({
                    message: `${suggestion.name} wurde getrackt`,
                    detail: `${suggestion.estimatedKcal} kcal · ${suggestion.estimatedProtein} g Protein`,
                    icon: "check",
                    action: { label: "Rückgängig", onPress: () => removeFoodLog(logId) },
                  });
                }}
                style={({ pressed }) => [styles.heroSuggestBtn, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityLabel={`${suggestion.name} schnell loggen`}
              >
                <Feather name="zap" size={13} color={c.ink} />
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 12.5, color: c.ink }}>
                  Loggen
                </Text>
              </Pressable>
            </View>
            <Text style={styles.heroSuggestFoot}>
              Basierend auf deinen Standardmahlzeiten und offenen Makros.
            </Text>
          </View>
        );
      })()}
    </View>
  );
}

// ── Underline tab bar with sliding indicator ──
function FuelTabBar({ active, onChange }: { active: FuelTabKey; onChange: (k: FuelTabKey) => void }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const ux = useSharedValue(0);
  const uw = useSharedValue(0);
  useEffect(() => {
    const l = layouts[active];
    if (!l) return;
    if (reduce || uw.value === 0) {
      ux.value = l.x;
      uw.value = l.width;
    } else {
      ux.value = withTiming(l.x, { duration: 260, easing: FUEL_EASE });
      uw.value = withTiming(l.width, { duration: 260, easing: FUEL_EASE });
    }
  }, [active, layouts, reduce, ux, uw]);
  const underline = useAnimatedStyle(() => ({
    transform: [{ translateX: ux.value }],
    width: uw.value,
  }));

  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: c.border }}>
      <View style={{ flexDirection: "row" }}>
        {FUEL_TABS.map((t) => {
          const activeTab = active === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => {
                tapFeedback();
                onChange(t.key);
              }}
              onLayout={(e) => {
                const { x, width } = e.nativeEvent.layout;
                setLayouts((p) => ({ ...p, [t.key]: { x, width } }));
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab }}
              style={fuelStyles.tabItem}
            >
              <Text
                style={{
                  fontFamily: activeTab ? "Inter_700Bold" : "Inter_500Medium",
                  fontSize: 15,
                  color: activeTab ? c.ink : c.g4,
                }}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Animated.View
        style={[
          { position: "absolute", bottom: -1, left: 0, height: 2.5, borderRadius: 2, backgroundColor: c.ink },
          underline,
        ]}
      />
    </View>
  );
}

// ── Track tab ──
function LogActionButton({
  icon,
  label,
  onPress,
  primary,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  onPress: () => void;
  primary?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        fuelStyles.logAction,
        primary
          ? { backgroundColor: c.ink }
          : { backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderStrong },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Feather name={icon} size={18} color={primary ? "#fff" : c.ink} />
      <Text style={[fuelStyles.logActionText, { color: primary ? "#fff" : c.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** One macro row: label, value vs. target, bar with a goal tick at the target. */
function MacroGoalRow({
  label,
  unit,
  current,
  target,
}: {
  label: string;
  unit: string;
  current: number;
  target: number;
}) {
  const c = useColors();
  const scaleMax = Math.max(target * 1.25, current, 1);
  const fillPct = Math.min(100, (current / scaleMax) * 100);
  const tickPct = Math.min(100, (target / scaleMax) * 100);
  const tickCovered = fillPct >= tickPct;
  return (
    <View>
      <View style={fuelStyles.macroRowHead}>
        <Text style={[fuelStyles.macroLabel, { color: c.secondary }]}>{label}</Text>
        <Text style={[fuelStyles.macroValue, { color: c.ink }]}>
          {Math.round(current)} / {Math.round(target)} {unit}
        </Text>
      </View>
      <View style={[fuelStyles.macroTrack, { backgroundColor: c.surfaceSunken }]}>
        <View style={[fuelStyles.macroFill, { backgroundColor: c.ink, width: `${fillPct}%` }]} />
        <View
          style={[
            fuelStyles.macroTick,
            { left: `${tickPct}%`, backgroundColor: tickCovered ? "rgba(255,255,255,0.8)" : c.g5 },
          ]}
        />
      </View>
    </View>
  );
}

function MacroSummaryCard({ today }: { today: DayMetrics }) {
  const c = useColors();
  const { profile, healthProfile, updateHealthProfile } = useFoodLoop();
  const [goalsOpen, setGoalsOpen] = useState(false);
  const targets = macroTargets(today, profile.primaryGoal);
  return (
    <View style={[fuelStyles.card, shadow.sm, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <View style={fuelStyles.cardHeadRow}>
        <Text style={[fuelStyles.cardTitle, { color: c.ink }]}>Makros heute</Text>
        <Text style={[fuelStyles.cardHeadMeta, { color: c.tertiary }]}>{targets.goalLabel}</Text>
      </View>
      <View style={{ gap: 14, marginTop: 14 }}>
        <MacroGoalRow label="Kalorien" unit="kcal" current={targets.calories} target={targets.calorieTarget} />
        <MacroGoalRow label="Protein" unit="g" current={targets.protein} target={targets.proteinTarget} />
        <MacroGoalRow label="Kohlenhydrate" unit="g" current={targets.carbs} target={targets.carbsTarget} />
        <MacroGoalRow label="Fett" unit="g" current={targets.fat} target={targets.fatTarget} />
      </View>
      <Pressable
        onPress={() => {
          tapFeedback();
          setGoalsOpen(true);
        }}
        style={({ pressed }) => [fuelStyles.ghostBtn, { borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}
      >
        <Feather name="sliders" size={14} color={c.secondary} />
        <Text style={[fuelStyles.ghostBtnText, { color: c.secondary }]}>Ziele anpassen</Text>
      </Pressable>
      <NutritionGoalsSheet
        visible={goalsOpen}
        healthProfile={healthProfile}
        onSave={(patch) => {
          updateHealthProfile({ ...healthProfile, nutrition: { ...healthProfile.nutrition, ...patch } });
          setGoalsOpen(false);
        }}
        onClose={() => setGoalsOpen(false)}
      />
    </View>
  );
}

/** Micronutrient coverage section (shared look with the old Fuel track view). */
function MicronutrientSection({ micro }: { micro: ReturnType<typeof micronutrients> }) {
  const c = useColors();
  return (
    <FeatureSection icon="grid" title="Mikronährstoffe" tag={`${micro.items.length}`} summary={micro.summary}>
      <View style={{ gap: 14 }}>
        {micro.items
          .slice()
          .sort((a, b) => a.pctRda - b.pctRda)
          .slice(0, 14)
          .map((m) => (
            <View key={m.name}>
              <TargetBand label={m.name} valueText={`${m.pctRda}%`} pct={m.pctRda} goodFrom={90} goodTo={150} scaleMax={150} />
              {m.linkedTo ? <Text style={[styles.microLink, { color: c.tertiary }]}>gekoppelt an {m.linkedTo}</Text> : null}
            </View>
          ))}
      </View>
      <Text style={[styles.captionText, { color: c.tertiary }]}>
        Markierung bei 100 % Tagesbedarf. Zeigt die 14 niedrigsten von {micro.items.length}.
      </Text>
    </FeatureSection>
  );
}

/** Manual meal entry: demo library chips + custom form + today's logged meals. */
function ManualMealSection() {
  const c = useColors();
  const { loggedMeals, logMeal, removeMeal, today, mealFavorites, saveMealFavorite, removeMealFavorite } = useFoodLoop();
  const todaysMeals = loggedMeals.filter((m) => m.date === today.date);
  return (
    <FeatureSection
      icon="edit-3"
      title="Mahlzeit manuell eintragen"
      summary="Aus der Bibliothek wählen oder eigene Mahlzeit eingeben — Makros fließen live in deinen Score."
    >
      <View style={styles.mealChips}>
        {MEAL_LIBRARY.map((m) => (
          <Pressable
            key={m.id}
            onPress={() => {
              tapFeedback();
              logMeal({ name: m.name, protein: m.protein, fiber: m.fiber, calories: m.calories });
            }}
            style={({ pressed }) => [styles.mealChip, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 }]}
          >
            <Feather name="plus" size={13} color={c.ink} />
            <Text style={[styles.mealChipText, { color: c.ink }]}>{m.name}</Text>
          </Pressable>
        ))}
      </View>

      <CustomMealForm onAdd={logMeal} />

      {todaysMeals.length ? (
        <View style={{ gap: 8, marginTop: 4 }}>
          {todaysMeals.map((m) => {
            const alreadyFav = mealFavorites.some(
              (fav) => fav.foods.length === 1 && fav.foods[0].name === m.name,
            );
            return (
              <View key={m.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.loggedName, { color: c.ink }]}>{m.name}</Text>
                  <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
                    {m.protein}g Protein · {m.fiber}g Ballast. · {m.calories} kcal
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    tapFeedback();
                    if (alreadyFav) {
                      const saved = mealFavorites.find(
                        (fav) => fav.foods.length === 1 && fav.foods[0].name === m.name,
                      );
                      if (saved) removeMealFavorite(saved.id);
                    } else {
                      saveMealFavorite({
                        name: m.name,
                        mealType: "Snack",
                        foods: [{
                          name: m.name,
                          servings: 1,
                          protein: m.protein,
                          carbs: 0,
                          fat: 0,
                          fiber: m.fiber,
                          calories: m.calories,
                        }],
                      });
                    }
                  }}
                  hitSlop={8}
                  style={{ paddingHorizontal: 6 }}
                  accessibilityLabel={alreadyFav ? "Aus Favoriten entfernen" : "Als Favorit speichern"}
                >
                  <Feather name="star" size={16} color={alreadyFav ? c.ink : c.tertiary} />
                </Pressable>
                <Pressable onPress={() => { tapFeedback(); removeMeal(m.id); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${m.name} entfernen`}>
                  <Feather name="x" size={18} color={c.tertiary} />
                </Pressable>
              </View>
            );
          })}
          <Callout icon="zap" text={`Heute geloggt: +${todaysMeals.reduce((s, m) => s + m.protein, 0)}g Protein · +${todaysMeals.reduce((s, m) => s + m.fiber, 0)}g Ballaststoffe — bereits im Score verrechnet.`} />
        </View>
      ) : null}
    </FeatureSection>
  );
}

const FUEL_QUICK_ADD_DEFAULTS = [
  { name: "Hähnchenbrust", protein: 31, carbs: 0, fat: 4, fiber: 0, calories: 165 },
  { name: "Skyr mit Beeren", protein: 18, carbs: 14, fat: 1, fiber: 2, calories: 150 },
  { name: "Kaffee", protein: 0, carbs: 0, fat: 0, fiber: 0, calories: 5 },
];

function FuelTrackTab({ today, score }: { today: DayMetrics; score: ScoreResult }) {
  const c = useColors();
  const { addFoodLog, foodLogs } = useFoodLoop();
  const [searchVisible, setSearchVisible] = useState(false);
  const micro = micronutrients(today);
  const supps = supplementIntelligence(today, micro);

  const quickAdds = useMemo(() => {
    const seen = new Set<string>();
    const items: typeof FUEL_QUICK_ADD_DEFAULTS = [];
    for (const f of [...foodLogs].sort((a, b) => b.at - a.at)) {
      if (seen.has(f.name)) continue;
      seen.add(f.name);
      items.push({ name: f.name, protein: f.protein, carbs: f.carbs, fat: f.fat, fiber: f.fiber, calories: f.calories });
      if (items.length >= 6) break;
    }
    return items.length ? items : FUEL_QUICK_ADD_DEFAULTS;
  }, [foodLogs]);

  return (
    <View style={{ gap: 12 }}>
      <LoopSuggestionCards pillarKey="fuel" />

      <StaggerIn index={0}>
        <PhotoBarcodeLogger
          renderTriggers={({ openPhoto, openBarcode }) => (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <LogActionButton icon="camera" label="Foto" primary onPress={openPhoto} />
              <LogActionButton icon="maximize" label="Barcode" onPress={openBarcode} />
              <LogActionButton
                icon="search"
                label="Suche"
                onPress={() => {
                  tapFeedback();
                  setSearchVisible((v) => !v);
                }}
              />
            </View>
          )}
        />
      </StaggerIn>

      {searchVisible ? <FoodSearchAdd defaultOpen /> : null}

      <StaggerIn index={1}>
        <MacroSummaryCard today={today} />
      </StaggerIn>

      <StaggerIn index={2}>
        <View>
          <Text style={[fuelStyles.blockLabel, { color: c.tertiary }]}>ZULETZT VERWENDET</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 20 }}>
            {quickAdds.map((q) => (
              <Pressable
                key={q.name}
                onPress={() => {
                  tapFeedback();
                  addFoodLog({
                    name: q.name,
                    mealType: "Snack",
                    servings: 1,
                    protein: q.protein,
                    carbs: q.carbs,
                    fat: q.fat,
                    fiber: q.fiber,
                    calories: q.calories,
                    source: "search",
                  });
                }}
                accessibilityRole="button"
                accessibilityLabel={`${q.name} erneut loggen`}
                style={({ pressed }) => [
                  fuelStyles.quickPill,
                  { backgroundColor: c.surface, borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 },
                ]}
              >
                <Feather name="plus" size={13} color={c.ink} />
                <Text style={[fuelStyles.quickPillText, { color: c.ink }]}>{q.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </StaggerIn>

      <StaggerIn index={3}>
        <MicronutrientSection micro={micro} />
      </StaggerIn>

      <StandardMealsSection />

      <HydrationTracker today={today} />
      <CaffeineTracker today={today} recoverScore={score.pillars.recover.score} />
      <SupplementTracker today={today} supps={supps} />
      <GutHealthTracker today={today} />
      <WeightTracker today={today} />
      <ManualMealSection />
    </View>
  );
}

// ── Plan tab ──
function FuelTimeBlockCard({
  icon,
  title,
  headline,
  tip,
  index,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  headline: string;
  tip: string;
  index: number;
}) {
  const c = useColors();
  return (
    <StaggerIn index={index}>
      <View style={[fuelStyles.card, shadow.sm, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
        <View style={fuelStyles.timeBlockRow}>
          <View style={[fuelStyles.timeBlockIcon, { backgroundColor: c.surfaceSunken }]}>
            <Feather name={icon} size={16} color={c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[fuelStyles.timeBlockKicker, { color: c.tertiary }]}>{title.toUpperCase()}</Text>
            <Text style={[fuelStyles.timeBlockTitle, { color: c.ink }]}>{headline}</Text>
          </View>
        </View>
        <Text style={[fuelStyles.timeBlockTip, { color: c.secondary }]}>{tip}</Text>
      </View>
    </StaggerIn>
  );
}

function FuelPlanTab({
  today,
  history,
  score,
}: {
  today: DayMetrics;
  history: DayMetrics[];
  score: ScoreResult;
}) {
  const c = useColors();
  const { profile } = useFoodLoop();
  const [showPlanner, setShowPlanner] = useState(false);
  const targets = macroTargets(today, profile.primaryGoal);
  const pillar = score.pillars.fuel;
  const lowest = [...pillar.metrics].sort((a, b) => a.score - b.score)[0];

  return (
    <View style={{ gap: 12 }}>
      <StaggerIn index={0}>
        <View>
          <Text style={[fuelStyles.paneTitle, { color: c.ink }]}>Dein Fuel-Plan für heute</Text>
          <Text style={[fuelStyles.paneSub, { color: c.secondary }]}>
            Drei Zeitblöcke, abgestimmt auf {targets.goalLabel} und deinen aktuellen Score.
          </Text>
        </View>
      </StaggerIn>

      <FuelTimeBlockCard
        index={1}
        icon="sunrise"
        title="Morgen"
        headline="Protein-Start"
        tip={`${Math.round(targets.proteinTarget * 0.3)} g Protein zum Start — z. B. Skyr, Quark oder Eier. Das nimmt Druck vom restlichen Tag.`}
      />
      <FuelTimeBlockCard
        index={2}
        icon="sun"
        title="Mittag"
        headline="Ausgewogen & sättigend"
        tip={`Komplexe Kohlenhydrate plus Gemüse — dein KH-Ziel liegt heute bei ${targets.carbsTarget} g. Wasser dazu zählt aufs 2,5-L-Ziel.`}
      />
      <FuelTimeBlockCard
        index={3}
        icon="moon"
        title="Abend"
        headline="Früh & leicht"
        tip={`Leicht essen und spätestens 3 h vor dem Schlafen — das stützt dein Meal Timing (${Math.round(today.mealTimingScore)}/100).`}
      />

      <StaggerIn index={4}>
        <View style={[fuelStyles.card, shadow.sm, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <Text style={[fuelStyles.blockLabel, { color: c.tertiary, marginBottom: 6 }]}>WARUM DIESER PLAN?</Text>
          <Text style={[fuelStyles.timeBlockTip, { color: c.secondary, marginTop: 0 }]}>
            {lowest
              ? `Der Plan setzt heute auf ${lowest.label} (${Math.round(lowest.score)}/100) — aktuell dein schwächster Fuel-Hebel. Die Blöcke verteilen Protein und Energie so, dass ${targets.goalLabel} und dein Biological Score profitieren.`
              : `Die Blöcke verteilen Protein und Energie gleichmäßig über den Tag — abgestimmt auf ${targets.goalLabel}.`}
          </Text>
        </View>
      </StaggerIn>

      <StaggerIn index={5}>
        <Pressable
          onPress={() => {
            tapFeedback();
            setShowPlanner((v) => !v);
          }}
          accessibilityRole="button"
          style={({ pressed }) => [fuelStyles.ghostBtn, { borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}
        >
          <Feather name={showPlanner ? "chevron-up" : "sliders"} size={14} color={c.secondary} />
          <Text style={[fuelStyles.ghostBtnText, { color: c.secondary }]}>
            {showPlanner ? "Detailplaner ausblenden" : "Plan anpassen"}
          </Text>
        </Pressable>
      </StaggerIn>

      {showPlanner ? (
        <View style={{ gap: 12 }}>
          <FuelFeatures view="plan" today={today} history={history} score={score} />
        </View>
      ) : null}
    </View>
  );
}

// ── Insights tab ──
function FuelDriverCard({ metric, delta, index }: { metric: FuelMetric; delta: number; index: number }) {
  const c = useColors();
  const positive = delta >= 0;
  const badgeText = `${positive ? "+" : "−"}${Math.abs(delta)}`;
  return (
    <StaggerIn index={index}>
      <View style={[fuelStyles.card, shadow.sm, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
        <View style={fuelStyles.driverRow}>
          <View style={{ flex: 1 }}>
            <Text style={[fuelStyles.driverTitle, { color: c.ink }]}>{metric.label}</Text>
            <Text style={[fuelStyles.driverSub, { color: c.secondary }]}>{metric.explanation}</Text>
          </View>
          <View
            style={[
              fuelStyles.driverBadge,
              positive
                ? { backgroundColor: c.ink }
                : { borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.surface },
            ]}
          >
            <Text style={[fuelStyles.driverBadgeText, { color: positive ? "#fff" : c.ink }]}>{badgeText}</Text>
          </View>
        </View>
      </View>
    </StaggerIn>
  );
}

function FuelTrendChart({ series }: { series: { date: string; score: number }[] }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const h = 120;
  const pad = 12;
  if (series.length === 0) return null;
  const scores = series.map((s) => s.score);
  const lo = Math.max(0, Math.min(...scores) - 6);
  const hi = Math.min(100, Math.max(...scores) + 6);
  const x = (i: number) => pad + (i / Math.max(1, series.length - 1)) * (w - pad * 2);
  const y = (v: number) => pad + (1 - (v - lo) / Math.max(1, hi - lo)) * (h - pad * 2);
  const points = series.map((s, i) => `${x(i)},${y(s.score)}`).join(" ");
  const last = series[series.length - 1];
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: h }}>
      {w > 0 ? (
        <Svg width={w} height={h}>
          {[0.25, 0.5, 0.75].map((f) => (
            <Line
              key={f}
              x1={pad}
              x2={w - pad}
              y1={pad + f * (h - pad * 2)}
              y2={pad + f * (h - pad * 2)}
              stroke={c.g7}
              strokeWidth={1}
            />
          ))}
          <Polyline points={points} fill="none" stroke={c.ink} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={x(series.length - 1)} cy={y(last.score)} r={4} fill={c.ink} />
        </Svg>
      ) : null}
    </View>
  );
}

function FuelInsightsTab({
  pillar,
  series,
  today,
  history,
  score,
}: {
  pillar: ScoreResult["pillars"]["fuel"];
  series: { date: string; score: number }[];
  today: DayMetrics;
  history: DayMetrics[];
  score: ScoreResult;
}) {
  const c = useColors();
  // Weighted deviation from the pillar score: which metrics push the score up
  // or drag it down today. Derived, never recomputed — the engine stays the
  // single source of truth.
  const drivers = [...pillar.metrics]
    .map((m) => ({ m, delta: Math.round((m.score - pillar.score) * m.weight) }))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 3)
    .sort((a, b) => b.delta - a.delta);
  const first = series[0];
  const last = series[series.length - 1];
  const trendDelta = first && last ? last.score - first.score : 0;

  return (
    <View style={{ gap: 12 }}>
      <StaggerIn index={0}>
        <View>
          <Text style={[fuelStyles.paneTitle, { color: c.ink }]}>Was deinen Score heute bewegt</Text>
          <Text style={[fuelStyles.paneSub, { color: c.secondary }]}>
            Gewichteter Einfluss der Fuel-Metriken auf deinen heutigen Score.
          </Text>
        </View>
      </StaggerIn>

      {drivers.map((d, i) => (
        <FuelDriverCard key={d.m.key} metric={d.m} delta={d.delta} index={i + 1} />
      ))}

      <StaggerIn index={4}>
        <View style={[fuelStyles.card, shadow.sm, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <View style={fuelStyles.cardHeadRow}>
            <Text style={[fuelStyles.cardTitle, { color: c.ink }]}>7-Tage-Trend</Text>
            <Text style={[fuelStyles.cardHeadMeta, { color: c.tertiary }]}>
              {trendDelta >= 0 ? `+${trendDelta}` : `${trendDelta}`} Punkte
            </Text>
          </View>
          <FuelTrendChart series={series} />
        </View>
      </StaggerIn>

      {/* Deep analytics (Score-Treiber, Stoffwechsel-Fingerprint, Gut-Brain,
          Food→Recovery, Makro-/Mikro-Trends) — shared with the classic screen. */}
      <StaggerIn index={5}>
        <View style={{ gap: 12 }}>
          <FuelFeatures view="insights" today={today} history={history} score={score} />
        </View>
      </StaggerIn>
    </View>
  );
}

// ── Verlauf tab ──
const FUEL_WEEKDAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

function FuelVerlaufTab({ series }: { series: { date: string; score: number }[] }) {
  const c = useColors();
  const rows = [...series].reverse();
  const label = (date: string, i: number) => {
    if (i === 0) return "Heute";
    if (i === 1) return "Gestern";
    const d = new Date(`${date}T00:00:00Z`);
    return FUEL_WEEKDAYS[d.getUTCDay()];
  };
  return (
    <View style={{ gap: 12 }}>
      <StaggerIn index={0}>
        <View>
          <Text style={[fuelStyles.paneTitle, { color: c.ink }]}>Fuel-Verlauf</Text>
          <Text style={[fuelStyles.paneSub, { color: c.secondary }]}>
            Dein Fuel-Score der letzten {rows.length} Tage.
          </Text>
        </View>
      </StaggerIn>

      <StaggerIn index={1}>
        <View style={[fuelStyles.card, shadow.sm, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <View style={{ gap: 14 }}>
            {rows.map((r, i) => (
              <View key={r.date} style={fuelStyles.historyRow}>
                <Text style={[fuelStyles.historyDay, { color: i === 0 ? c.ink : c.secondary }]}>
                  {label(r.date, i)}
                </Text>
                <View style={[fuelStyles.historyTrack, { backgroundColor: c.surfaceSunken }]}>
                  <View
                    style={[
                      fuelStyles.historyFill,
                      { backgroundColor: i === 0 ? c.ink : c.g4, width: `${Math.max(0, Math.min(100, r.score))}%` },
                    ]}
                  />
                </View>
                <Text style={[fuelStyles.historyScore, { color: c.ink }]}>{r.score}</Text>
              </View>
            ))}
          </View>
        </View>
      </StaggerIn>

      <HistoryTab pk="fuel" />
    </View>
  );
}

const fuelStyles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  headerTitle: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 12,
    textAlign: "center",
    fontFamily: "Inter_700Bold",
    fontSize: 17,
  },
  backPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingLeft: 8,
    paddingRight: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  backText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
  },
  shareBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  hero: {
    padding: 22,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  heroIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 17,
    color: "#fff",
  },
  heroTagline: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "rgba(255,255,255,0.55)",
    marginTop: 1,
  },
  heroScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 44,
    color: "#fff",
    fontVariant: ["tabular-nums"],
  },
  heroBarTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.22)",
    overflow: "hidden",
    marginTop: 16,
  },
  heroBarFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "#fff",
  },
  heroStatusLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 1.4,
    color: "rgba(255,255,255,0.5)",
    marginTop: 20,
  },
  heroStatusTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    color: "#fff",
    marginTop: 6,
  },
  heroStatusBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
    color: "rgba(255,255,255,0.65)",
    marginTop: 4,
  },
  heroInsightCard: {
    marginTop: 12,
    borderRadius: 16,
    padding: 14,
    backgroundColor: "rgba(255,255,255,0.09)",
  },
  heroInsightLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 1.4,
    color: "rgba(255,255,255,0.5)",
  },
  heroInsightTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
  },
  heroInsightTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: "#fff",
  },
  heroInsightScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: "#fff",
    fontVariant: ["tabular-nums"],
  },
  heroInsightSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 18,
    color: "rgba(255,255,255,0.65)",
    marginTop: 4,
  },
  heroMiniTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.18)",
    overflow: "hidden",
    marginTop: 8,
    marginBottom: 2,
  },
  heroMiniFill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.9)",
  },
  tabItem: {
    paddingVertical: 12,
    marginRight: 26,
  },
  card: {
    borderWidth: 1,
    padding: 16,
  },
  cardHeadRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
  },
  cardHeadMeta: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
  blockLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 1.4,
    marginBottom: 8,
  },
  paneTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
  },
  paneSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  logAction: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 14,
    borderRadius: 14,
  },
  logActionText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
  },
  macroRowHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  macroLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
  },
  macroValue: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
  macroTrack: {
    height: 8,
    borderRadius: 4,
  },
  macroFill: {
    height: 8,
    borderRadius: 4,
  },
  macroTick: {
    position: "absolute",
    top: 0,
    width: 2,
    height: 8,
    borderRadius: 1,
  },
  ghostBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  ghostBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
  },
  quickPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  quickPillText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
  },
  timeBlockRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  timeBlockIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  timeBlockKicker: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 1.4,
  },
  timeBlockTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    marginTop: 1,
  },
  timeBlockTip: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 10,
  },
  driverRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  driverTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
  },
  driverSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  driverBadge: {
    minWidth: 44,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  driverBadgeText: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  historyDay: {
    width: 86,
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
  },
  historyTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  historyFill: {
    height: 6,
    borderRadius: 3,
  },
  historyScore: {
    width: 30,
    textAlign: "right",
    fontFamily: "Inter_700Bold",
    fontSize: 14,
    fontVariant: ["tabular-nums"],
  },
});

// ============================================================
// Score-Feedback-Kreislauf: loop suggestion cards.
// Rendered at the top of the Plan tab for all pillars (they propose future
// shop/booking actions — see Feature Assignment Notes at FuelFeatures).
// ============================================================
function LoopSuggestionCards({ pillarKey }: { pillarKey: PillarKey }) {
  const c = useColors();
  const {
    loopSuggestions,
    activateLoopSuggestion,
    dismissLoopSuggestion,
    addFuelIntake,
    fuelIntakes,
    today,
  } = useFoodLoop();

  const pending = loopSuggestions.filter(
    (s) => s.pillar === pillarKey && s.activatedAt === undefined,
  );
  const activeLoops = computeActiveLoops(
    loopSuggestions.filter((s) => s.pillar === pillarKey),
    fuelIntakes,
    today.date,
  );

  if (pending.length === 0 && activeLoops.length === 0) return null;

  return (
    <View style={{ gap: 8 }}>
      {activeLoops.map((loop) => (
        <View
          key={loop.suggestion.id}
          style={[styles.loopActiveCard, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}
        >
          <Feather name="zap" size={14} color={c.ink} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.loopActiveTitle, { color: c.ink }]}>
              Loop aktiv: {loop.suggestion.label}
            </Text>
            <Text style={[styles.loopActiveSub, { color: c.secondary }]}>
              {loop.streak} Tag{loop.streak === 1 ? "" : "e"} in Folge — weiter so!
            </Text>
          </View>
        </View>
      ))}
      {pending.map((s) => (
        <View
          key={s.id}
          style={[styles.loopCard, { backgroundColor: c.surface, borderColor: c.border }]}
        >
          <View style={styles.loopCardHeader}>
            <View style={styles.loopCardLeft}>
              <Feather name="activity" size={14} color={c.secondary} />
              <View>
                <Text style={[styles.loopCardTitle, { color: c.ink }]}>{s.label}</Text>
                <Text style={[styles.loopCardSub, { color: c.tertiary }]}>
                  {pillarLabel(s.pillar)} · {s.source === "shop" ? "Aus deiner Bestellung" : "Aus deiner Buchung"}
                </Text>
              </View>
            </View>
            <Pressable onPress={() => dismissLoopSuggestion(s.id)} hitSlop={10}>
              <Feather name="x" size={16} color={c.tertiary} />
            </Pressable>
          </View>
          <Pressable
            onPress={() => {
              tapFeedback();
              activateLoopSuggestion(s.id);
              if (s.trackingType === "supplement") {
                addFuelIntake({ kind: "supplement", label: s.label, amount: 1 });
              }
            }}
            style={[styles.loopCardCta, { backgroundColor: c.ink }]}
          >
            <Text style={styles.loopCardCtaTxt}>
              {s.trackingType === "supplement" ? "Heute geloggt — Loop starten" : "Session erfassen"}
            </Text>
            <Feather name="check" size={14} color="#fff" />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

// ============================================================
// Übersicht (minimal): score state, next action, top driver
// ============================================================
function OverviewTab({
  pk,
  pillar,
  score,
  today,
  history,
  color,
}: {
  pk: PillarKey;
  pillar: ScoreResult["pillars"][PillarKey];
  score: ScoreResult;
  today: DayMetrics;
  history: DayMetrics[];
  color: string;
}) {
  const c = useColors();
  const recent = history.slice(-14);
  const weakest = [...pillar.metrics].sort((a, b) => a.score - b.score)[0];
  const proto = pillarProtocol(pk, score, today);

  return (
    <View style={{ marginTop: 16, gap: 12 }}>
      <View style={[styles.miniCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
        <Text style={[styles.miniLabel, { color: c.tertiary }]}>Status heute</Text>
        <Text style={[styles.miniHeadline, { color: c.ink }]}>{proto.headline}</Text>
        <Text style={[styles.miniBody, { color: c.secondary }]}>{proto.rationale}</Text>
      </View>

      <Pressable
        onPress={() => {
          tapFeedback();
          router.push(proto.cta.href as any);
        }}
        style={({ pressed }) => [styles.nextAction, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.nextLabel, { color: withAlpha("#ffffff", 0.6) }]}>Nächste Aktion</Text>
          <Text style={[styles.nextText, { color: "#fff" }]}>{proto.cta.label}</Text>
        </View>
        <Feather name="arrow-right" size={18} color="#fff" />
      </Pressable>

      {weakest ? (
        <View style={[styles.miniCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <Text style={[styles.miniLabel, { color: c.tertiary }]}>Schwächster Treiber</Text>
          <View style={styles.rowBetween}>
            <Text style={[styles.miniHeadline, { color: c.ink }]}>{weakest.label}</Text>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink }}>{weakest.displayValue}</Text>
          </View>
          <View style={{ marginTop: 10 }}>
            <ProgressBar value={weakest.score} color={color} />
          </View>
        </View>
      ) : null}

      <View style={[styles.spark, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary, marginBottom: 14 }}>
          14-Tage-Verlauf
        </Text>
        <MetricCorridor data={recent.map((d) => sparkValue(pk, d))} domain={[0, 100]} caption="Korridor = dein Normalbereich (normalisiert 0–100)" />
      </View>
    </View>
  );
}

// ============================================================
// RECOVER features
// ============================================================
// Feature Assignment Notes — strict tab responsibility for the Recover pillar:
//
// Plan (future-oriented content only):
//   - Protokoll-Player-CTA — starts the recommended recovery protocol.
//   - Abend-Wind-Down — tonight's routine steps up to bedtime.
//   - Smart-Alarm — tomorrow's recommended wake window.
//   - Schlafroutine — consistency recommendation for upcoming nights.
//   - Recovery mit Begleitung — future Connect sessions/partners.
//   - Koffein-Timing — today's caffeine cutoff recommendation.
//   - Biohacking-Bibliothek — recommended protocols to do next.
//
// Einblicke (explanatory & analytical content only, derived from existing data):
//   - Schlaf & Readiness — MOVED from Messen: explains readiness from measured
//     data (why, what's different, 14-day RHR corridor); analysis, not recording.
//   - Feedback-Schleife — MOVED from Messen: explains the effect of the last
//     completed protocol on tomorrow's score.
//   - Schlafphasen-Analyse — MOVED from Messen: sleep-stage breakdown analysis.
//   - Schlaf-Ursachenanalyse — MOVED from Messen: root-cause factor analysis.
//   - HRV-Fingerabdruck — MOVED from Messen: HRV baseline-deviation analysis.
//   - Verbindungen zu anderen Pillars — MOVED from Plan: explains cross-pillar
//     correlations (sleep ↔ fuel/move); pure analysis.
//
// Messen / Track (recording actions only):
//   - Recover has no manual recording actions in this component; the parent tab
//     keeps the measured Metriken list.
//
// Bibliothek & Verlauf: unchanged.
function RecoverFeatures({
  view,
  today,
  history,
  recoverScore,
}: {
  view: PillarView;
  today: DayMetrics;
  history: DayMetrics[];
  recoverScore: number;
}) {
  const c = useColors();
  const { protocolCompletions } = useFoodLoop();
  const arch = sleepArchitecture(today);
  const cause = sleepRootCause(today, history);
  const hrv = hrvFingerprint(today, history);
  const caf = caffeineModel(today, recoverScore);
  const hacks = biohackingLibrary(recoverScore);
  const readiness = recoveryReadiness(today, history, recoverScore);
  const wind = windDownPlan(today, recoverScore, history);
  const wakeWindow = computeWakeWindow(history);
  const links = recoveryConnections(today, history);
  const recoProtoId = recoverScore < 55 ? "pr-nsdr-reset" : "pr-wind-down";

  const lastDone = [...protocolCompletions]
    .filter((p) => p.pillar === "recover")
    .sort((a, b) => b.at - a.at)[0];
  const lastProto = lastDone ? protocolProvider.get(lastDone.protocolId) : undefined;
  const lastEffect = lastProto ? protocolEffectEstimate(lastProto) : undefined;

  const shades = { deep: c.g1, rem: c.g4, light: c.g6, awake: c.g7 };
  const plan = view === "plan";
  const insights = view === "insights";

  return (
    <>
      {insights && (
      <>
      <FeatureSection
        icon="sunrise"
        title="Schlaf & Readiness"
        summary={`Readiness ${readiness.band} · Recover ${readiness.recoverScore}`}
        defaultOpen
      >
        <StatGrid
          items={[
            { label: "Schlaf gestern", value: fmtH(readiness.lastNightMin) },
            { label: "Schlafschuld (7T)", value: fmtH(readiness.sleepDebtMin) },
            { label: "Ruhepuls", value: `${readiness.rhrToday} bpm` },
            { label: "Ø Ruhepuls", value: `${readiness.rhrBaseline} bpm` },
            { label: "Δ Ruhepuls", value: `${readiness.rhrDelta > 0 ? "+" : ""}${readiness.rhrDelta} bpm` },
            { label: "Konsistenz", value: `${readiness.consistency}/100` },
          ]}
        />
        <Callout emphasis icon="info" text={readiness.why} />
        <Text style={[styles.captionText, { color: c.tertiary, marginTop: 10 }]}>Was heute anders ist</Text>
        <Text style={[styles.bodyText, { color: c.secondary }]}>{readiness.different}</Text>
        <Text style={[styles.captionText, { color: c.tertiary, marginTop: 10 }]}>Was du morgen früh misst</Text>
        <Text style={[styles.bodyText, { color: c.secondary }]}>{readiness.measureTomorrow}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 14 }}>
          <Text style={[styles.captionText, { color: c.tertiary }]}>Ruhepuls · 14 Tage</Text>
          <InfoIcon glossaryId="resting_hr" size={11} />
        </View>
        <MetricCorridor data={history.slice(-14).map((d) => d.restingHR)} unit="bpm" />
      </FeatureSection>

      {lastDone && lastProto && lastEffect ? (
        <FeatureSection
          icon="repeat"
          title="Feedback-Schleife"
          summary={lastDone.date === today.date ? "Heute abgeschlossen" : "Aus den letzten Tagen"}
          defaultOpen
        >
          <Callout
            icon="check"
            text={`${lastProto.title} ${lastDone.date === today.date ? "heute" : `am ${lastDone.date}`} abgeschlossen.`}
          />
          <Text style={[styles.bodyText, { color: c.secondary, marginTop: 8 }]}>
            {lastDone.date === today.date
              ? `${lastEffect.note} Recovery wirkt über Nacht — der Effekt erscheint morgen früh in HRV, Ruhepuls und Recover-Score.`
              : `${lastEffect.note} Dieser Effekt fließt bereits in deinen heutigen Recover-Score ein.`}
          </Text>
          {lastDone.feeling ? (
            <Text style={[styles.captionText, { color: c.tertiary, marginTop: 8 }]}>
              Dein Feedback danach: {lastDone.feeling}.
            </Text>
          ) : null}
        </FeatureSection>
      ) : null}

      <FeatureSection icon="bar-chart-2" title="Schlafphasen-Analyse" tag="DEMO" summary={arch.note} defaultOpen>
        <StackedBar
          segments={arch.stages.map((s) => ({
            label: s.label,
            value: s.minutes,
            shade: shades[s.key],
            sub: fmtH(s.minutes),
          }))}
        />
        <StatGrid
          items={[
            { label: "Gesamt", value: fmtH(arch.totalMin) },
            { label: `Tief (Ziel ${arch.deepTargetMin}m)`, value: `${arch.deepMin}m` },
            { label: `REM (Ziel ${arch.remTargetMin}m)`, value: `${arch.remMin}m` },
          ]}
        />
      </FeatureSection>

      <FeatureSection
        icon="git-branch"
        title="Schlaf-Ursachenanalyse"
        featureKey="recover_sleep_root_cause"
        summary={cause.hasIssue ? cause.topCause!.detail : "Keine wesentlichen Störfaktoren erkannt."}
      >
        {cause.hasIssue ? (
          <>
            <Callout emphasis text={`Wahrscheinlichste Ursache: ${cause.topCause!.label} (${cause.confidence} % der Faktoren).`} />
            <View style={{ gap: 12 }}>
              {cause.factors.map((f) => (
                <View key={f.id}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.factorLabel, { color: c.ink }]}>{f.label}</Text>
                    <Text style={[styles.factorPct, { color: c.tertiary }]}>{Math.round(f.severity * 100)}%</Text>
                  </View>
                  <RangeMeter value={f.severity * 100} invert />
                  <Text style={[styles.factorDetail, { color: c.secondary }]}>{f.detail}</Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <Callout icon="check" text="Schlafqualität ohne erkennbare Störfaktoren — weiter so." />
        )}
      </FeatureSection>

      <FeatureSection icon="activity" title="HRV-Fingerabdruck" summary={hrv.note} featureKey="recover_hrv_fingerprint">
        <LockedFeatureCard featureKey="recover_hrv_fingerprint" minHeight={160}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 6 }}>
            <Text style={[styles.captionText, { color: c.tertiary }]}>HRV (Herzratenvariabilität)</Text>
            <InfoIcon glossaryId="hrv" size={11} />
          </View>
          <MetricCorridor data={hrv.series} unit="ms" />
          <StatGrid
            items={[
              { label: "Heute", value: `${hrv.today} ms` },
              { label: "Baseline", value: `${hrv.baseline} ms` },
              { label: "Abweichung", value: `${hrv.deltaPct > 0 ? "+" : ""}${hrv.deltaPct}%` },
            ]}
          />
          <View style={{ flexDirection: "row" }}>
            <StatusPill label={`${hrv.band === "im" ? "im Normbereich" : hrv.band + " Baseline"}`} tone={hrv.band === "unter" ? "warn" : hrv.band === "über" ? "good" : "neutral"} />
          </View>
        </LockedFeatureCard>
      </FeatureSection>

      {/* MOVED from Plan: explains cross-pillar correlations — analysis, not planning */}
      <FeatureSection icon="link" title="Verbindungen zu anderen Pillars" summary="Schlaf hängt an Ernährung & Belastung.">
        <View style={{ gap: 10 }}>
          {links.map((l) => (
            <Pressable
              key={l.id}
              onPress={() => {
                tapFeedback();
                router.push(l.route as any);
              }}
              style={({ pressed }) => [styles.linkRow, { borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={{ flex: 1 }}>
                <View style={styles.rowStart}>
                  <Text style={[styles.zoneLabel, { color: c.ink }]}>{l.title}</Text>
                  <StatusPill label={l.pillar === "fuel" ? "Fuel" : "Move"} tone={l.tone} />
                </View>
                <Text style={[styles.protoDetail, { color: c.secondary }]}>{l.detail}</Text>
              </View>
              <Feather name="chevron-right" size={18} color={c.tertiary} />
            </Pressable>
          ))}
        </View>
      </FeatureSection>
      </>
      )}

      {plan && (
      <>
      <Pressable
        onPress={() => {
          tapFeedback();
          router.push(`/protocol/${recoProtoId}` as any);
        }}
        style={({ pressed }) => [styles.nextAction, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.nextLabel, { color: withAlpha("#ffffff", 0.6) }]}>Protokoll-Player</Text>
          <Text style={[styles.nextText, { color: "#fff" }]}>Recovery-Protokoll starten</Text>
        </View>
        <Feather name="play" size={18} color="#fff" />
      </Pressable>

      <FeatureSection
        icon="moon"
        title="Abend-Wind-Down"
        summary={`Routine ab ${wind.steps[0].time} Uhr bis Schlafenszeit ${wind.bedtime}.`}
        defaultOpen
      >
        <View style={{ gap: 12 }}>
          {wind.steps.map((s) => (
            <View key={s.offsetMin} style={styles.rowStart}>
              <Text style={[styles.windTime, { color: c.ink }]}>{s.time}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.zoneLabel, { color: c.ink }]}>{s.title}</Text>
                <Text style={[styles.protoDetail, { color: c.secondary }]}>{s.detail}</Text>
              </View>
            </View>
          ))}
        </View>
      </FeatureSection>

      <FeatureSection
        icon="bell"
        title="Smart-Alarm"
        summary={`Weckfenster ${wakeWindow.windowStart}–${wakeWindow.windowEnd} Uhr.`}
      >
        <StatGrid
          items={[
            { label: "Zielzeit Bett", value: wind.bedtime },
            { label: "Empfohlene Aufwachzeit", value: wakeWindow.recommendedWake },
            { label: "Weckfenster", value: `${wakeWindow.windowStart}–${wakeWindow.windowEnd}` },
            {
              label: "HRV-Trend",
              value:
                wakeWindow.hrvTrend === "rising"
                  ? "Steigend"
                  : wakeWindow.hrvTrend === "falling"
                    ? "Fallend"
                    : "Stabil",
            },
          ]}
        />
        <Callout icon="info" text={wakeWindow.note} />
      </FeatureSection>

      <FeatureSection icon="repeat" title="Schlafroutine" summary="Konsistente Zeiten stabilisieren den Rhythmus.">
        <Callout emphasis icon="target" text={wind.routineNote} />
      </FeatureSection>

      <FeatureSection icon="users" title="Recovery mit Begleitung" summary="Passende Recovery-Sessions & Partner in Connect.">
        <Pressable
          onPress={() => {
            tapFeedback();
            router.push("/discover" as any);
          }}
          style={({ pressed }) => [styles.connectCta, { borderColor: c.borderStrong, opacity: pressed ? 0.7 : 1 }]}
        >
          <Feather name="compass" size={16} color={c.ink} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink, flex: 1 }}>
            Recovery-Partner in Connect finden
          </Text>
          <Feather name="arrow-right" size={16} color={c.tertiary} />
        </Pressable>
      </FeatureSection>

      <FeatureSection icon="clock" title="Koffein-Timing" summary={caf.note} defaultOpen>
        <StatGrid
          items={[
            { label: "Koffein-Stopp", value: `${caf.cutoff}` },
            { label: "Halbwertszeit", value: `${caf.halfLifeH} h` },
            { label: "Vor Schlaf", value: `${caf.hoursBefore} h` },
          ]}
        />
        <Callout icon="coffee" text={`Geplante Schlafenszeit ${caf.bedtime} Uhr — Koffein bis spätestens ${caf.cutoff} Uhr.`} />
      </FeatureSection>

      <FeatureSection icon="zap" title="Biohacking-Bibliothek" summary={`${hacks.length} Recovery-Protokolle, nach erwartetem HRV-Effekt sortiert.`}>
        <View style={{ gap: 12 }}>
          {hacks.map((h) => (
            <View key={h.id} style={[styles.protoRow, { borderColor: c.border }]}>
              <View style={{ flex: 1 }}>
                <View style={styles.rowStart}>
                  <Text style={[styles.protoName, { color: c.ink }]}>{h.name}</Text>
                  {h.recommended ? <StatusPill label="Empfohlen" tone="good" /> : null}
                </View>
                <Text style={[styles.protoDetail, { color: c.secondary }]}>{h.detail}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={[styles.protoDelta, { color: c.ink }]}>+{h.expectedHrvDelta}</Text>
                <Text style={[styles.protoUnit, { color: c.tertiary }]}>ms HRV · {h.durationMin}m</Text>
              </View>
            </View>
          ))}
        </View>
      </FeatureSection>
      </>
      )}
    </>
  );
}

// ============================================================
// MOVE features
// ============================================================
// ---- goal-type metadata used in MoveFeatures --------------------------------
const GOAL_META: Record<RunningGoalType, { label: string; subtitle: string; icon: string }> = {
  "5k":           { label: "5 km",                  subtitle: "8 Wochen · bis zu 28 km/Woche",  icon: "zap" },
  "10k":          { label: "10 km",                 subtitle: "10 Wochen · bis zu 42 km/Woche", icon: "trending-up" },
  halbmarathon:   { label: "Halbmarathon",          subtitle: "16 Wochen · bis zu 58 km/Woche", icon: "flag" },
  marathon:       { label: "Marathon",              subtitle: "16 Wochen · bis zu 65 km/Woche", icon: "award" },
  ausdauer:       { label: "Allgemeine Ausdauer",   subtitle: "8 Wochen · Basis aufbauen",       icon: "activity" },
  fettverbrennung:{ label: "Fettverbrennung",       subtitle: "8 Wochen · Zone-2-Fokus",         icon: "sun" },
};

const DAY_LABELS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

function currentPlanWeek(startDate: string, todayIso: string): number {
  const ms = Date.parse(`${startDate}T00:00:00Z`);
  const now = Date.parse(`${todayIso}T00:00:00Z`);
  if (Number.isNaN(ms) || Number.isNaN(now)) return 1;
  return Math.max(1, Math.floor((now - ms) / (7 * 86_400_000)) + 1);
}

/** Add `n` days to a YYYY-MM-DD date (UTC-stable), returning YYYY-MM-DD. */
function addDaysIso(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Feature Assignment Notes — strict tab responsibility for the Move pillar:
//
// Plan (future-oriented content only):
//   - Lauf-Dashboard — today's/upcoming adapted workout + goal setup CTA.
//   - Wochenplan — this week's planned running sessions.
//   - Trainingsarten — pick & start a session type.
//   - Periodisierung — upcoming training phases.
//   - Krafttraining — workout builder / templates to start.
//   - Trainings-Kalibrierung — today's recommended load cap.
//   - Herzfrequenz-Zonen — target zones for upcoming sessions.
//   - Mobility-Routine — recommended routine to do next.
//
// Einblicke (explanatory & analytical content only, derived from existing data):
//   - Leistungsmodell — MOVED from Plan: explains modelled fitness (VDOT/FTP/
//     1RM zones) from logged history; analysis, not planning.
//   - Pillar-Verbindungen — MOVED from Plan: explains cross-pillar effects.
//   - Lauf-Statistik — MOVED from Messen: PBs, streaks, pace trends, HF zones —
//     analysis of already-logged runs.
//   - Lauf-Verletzungsrisiko — MOVED from Messen: risk analysis.
//   - Kraft-Fortschritt — MOVED from Messen: PR/1RM & volume analysis.
//   - Belastungssteuerung (ACWR) — MOVED from Messen: load-ratio analysis.
//   - Allgemeines Verletzungsrisiko — MOVED from Messen: risk analysis.
//   - VO₂max & Fitnessalter — MOVED from Messen: derived fitness analysis.
//
// Messen / Track (recording actions only):
//   - Runs & strength sets are recorded in the Workout-Player screens; the
//     parent tab keeps the measured Metriken list.
//
// Bibliothek & Verlauf: unchanged.
function MoveFeatures({
  view,
  today,
  history,
  recoverScore,
}: {
  view: PillarView;
  today: DayMetrics;
  history: DayMetrics[];
  recoverScore: number;
}) {
  const c = useColors();
  const {
    runSessions,
    workoutSessions,
    runActivities,
    runningPlan,
    runningGoal,
    moveGoal,
    periodizedPlan,
    setRunningPlan,
    setRunningGoal,
    setMoveGoal,
    setPeriodizedPlan,
    logRunSession,
    addRunActivity,
    score,
    weather: weatherState,
  } = useFoodLoop();

  // Thread weather into running/move engines — same guard as Today screen.
  const weatherCtx: WeatherContext | undefined =
    weatherState.status === "ready" ? toWeatherContext(weatherState.data) : undefined;

  const load = loadStatus(today, history);
  const cal = trainingCalibration(today, history, recoverScore);
  const risk = injuryRisk(today, history);
  const zones = hrZones(today, recoverScore);
  const fit = fitnessEstimate(today, history);
  const mob = mobilityRoutine(today);
  const plan = view === "plan";
  const insights = view === "insights";

  // --- Running goal sheet state ---
  const [showGoalSheet, setShowGoalSheet] = useState(false);
  const [selectedGoalType, setSelectedGoalType] = useState<RunningGoalType>(
    runningGoal?.type ?? "10k",
  );
  const [selectedLevel, setSelectedLevel] = useState<"Einsteiger" | "Fortgeschritten" | "Athlet">("Fortgeschritten");
  const [daysPerWeek, setDaysPerWeek] = useState(3);

  // --- Move Periodization goal sheet state ---
  const [showPeriodSheet, setPeriodSheet] = useState(false);
  const [periodSport, setPeriodSport] = useState<SportType>(moveGoal?.sport ?? "laufen");
  const [periodGoalId, setPeriodGoalId] = useState<string>(
    moveGoal ? (SPORT_GOALS[moveGoal.sport][0]?.id ?? "") : "10k",
  );
  const [periodLevel, setPeriodLevel] = useState<MoveGoal["level"]>(moveGoal?.level ?? "Fortgeschritten");
  const [periodDays, setPeriodDays] = useState<number>(moveGoal?.daysPerWeek ?? 3);
  const [periodTargetDate, setPeriodTargetDate] = useState<string>(moveGoal?.targetDate ?? "");

  const SPORT_LIST: SportType[] = ["laufen", "radfahren", "kraft", "schwimmen", "hiit"];
  const SPORT_ICONS: Record<SportType, keyof typeof Feather.glyphMap> = {
    laufen:    "navigation",
    radfahren: "wind",
    kraft:     "layers",
    schwimmen: "droplet",
    hiit:      "zap",
  };

  // When sport changes, reset goal selection to first available
  const handlePeriodSportChange = (s: SportType) => {
    setPeriodSport(s);
    setPeriodGoalId(SPORT_GOALS[s][0]?.id ?? "");
  };

  const handleSavePeriodGoal = () => {
    tapFeedback();
    const goalDef = SPORT_GOALS[periodSport].find((g) => g.id === periodGoalId)
      ?? SPORT_GOALS[periodSport][0];
    const newGoal: MoveGoal = {
      id: `mg-${Date.now()}`,
      sport: periodSport,
      goalLabel: goalDef?.label ?? periodGoalId,
      targetDate: periodTargetDate || undefined,
      daysPerWeek: periodDays,
      level: periodLevel,
      createdAt: Date.now(),
    };
    const newPlan = buildPeriodizedPlan(
      periodSport,
      newGoal.goalLabel,
      today.date,
      history,
      { level: periodLevel, daysPerWeek: periodDays },
      periodTargetDate || undefined,
    );
    newGoal.planId = newPlan.id;
    setMoveGoal(newGoal);
    setPeriodizedPlan(newPlan);
    setPeriodSheet(false);
  };

  // Derived periodization data
  const activePeriodWeek = periodizedPlan
    ? currentPeriodizedWeek(periodizedPlan, today.date)
    : null;
  const periodProgress = periodizedPlan
    ? macroCycleProgress(periodizedPlan, today.date)
    : 0;
  const periodWeeksLeft = periodizedPlan
    ? weeksRemaining(periodizedPlan, today.date)
    : 0;
  const periodDaysToEvent = (periodizedPlan && moveGoal?.targetDate)
    ? daysToEvent(periodizedPlan, today.date)
    : 0;

  // --- Legacy quick-plan selector (kept for the "free run" chips) ---
  const [planId, setPlanId] = useState<RunPlanId>("10k");
  const runsDone = runSessions.filter((r) => r.completed).length;
  const activePlan = getRunPlan(planId);
  const nextRun = nextRunSession(activePlan, runsDone, today, history, recoverScore);

  // --- Running Dashboard (uses richer RunActivity data) ---
  const adaptResult = runningPlan
    ? adaptDailyWorkout(runningPlan, today, history, score, weatherCtx)
    : null;
  const adaptedWorkout: RunningWorkout | null = adaptResult?.workout ?? null;
  const dashboard = buildRunDashboard(history, runActivities, adaptedWorkout);

  // --- Running-specific injury risk ---
  const runInjuryRisk = computeRunningInjuryRisk(history, runActivities);

  const prs = personalRecords(workoutSessions);
  const volume = volumeByMuscle(workoutSessions, today.date);
  const maxVol = Math.max(1, ...volume.map((v) => v.sets));

  // --- Weekly plan: workouts for the current week ---
  const planWeek = runningPlan ? currentPlanWeek(runningPlan.startDate, today.date) : 1;
  const weekWorkouts = runningPlan
    ? runningPlan.workouts.filter((w) => w.week === planWeek)
    : [];

  // Helper: mark a workout as done.
  // 1. Updates runningPlan workout status → "completed" (persisted via setRunningPlan)
  // 2. Writes runSession for rewards engine (workout rule, 25 pts)
  // 3. Writes runActivity for dashboard/track read-path
  const handleCompleteWorkout = (w: RunningWorkout) => {
    if (w.status === "completed") return; // guard: prevent double-completion
    tapFeedback();
    const durationMin = w.durationMin ?? Math.round(w.distanceKm * 6);
    const avgPace = w.targetPaceSecPerKm ?? 360;
    const load = Math.round(durationMin * 1.0);
    const activityId = `ra-complete-${w.id}-${Date.now()}`;

    // 1. Persist plan workout status
    if (runningPlan) {
      const updatedPlan = {
        ...runningPlan,
        workouts: runningPlan.workouts.map((pw) =>
          pw.id === w.id ? { ...pw, status: "completed" as const, completedActivityId: activityId } : pw,
        ),
      };
      setRunningPlan(updatedPlan);
    }

    // 2. Feed rewards engine via logRunSession (completed: true → "workout" rule)
    logRunSession({
      kind: w.kind,
      distanceKm: w.distanceKm,
      durationMin,
      avgPaceSecPerKm: avgPace,
      load,
      completed: true,
    });

    // 3. Feed dashboard/track read-path via addRunActivity
    const activity: RunActivity = {
      id: activityId,
      date: today.date,
      kind: w.kind,
      distanceKm: w.distanceKm,
      durationSec: durationMin * 60,
      avgPaceSecPerKm: avgPace,
      load,
      planId: runningPlan?.id,
      workoutId: w.id,
      at: Date.now(),
    };
    addRunActivity(activity);
  };

  // Helper: save running goal + generate plan.
  // Uses selectedLevel + daysPerWeek to post-process the plan:
  //  - Level "Einsteiger" → keeps only the first daysPerWeek workouts/week (lower volume)
  //  - Level "Athlet"     → keeps all workouts up to daysPerWeek (higher volume)
  //  - Level "Fortgeschritten" → default plan output, capped to daysPerWeek
  const handleSaveGoal = () => {
    tapFeedback();
    const levelPaceAdj =
      selectedLevel === "Einsteiger" ? 30 : selectedLevel === "Athlet" ? -15 : 0; // sec/km offset vs baseline
    const currentPace = Math.max(240,
      (dashboard.avgPaceSecPerKm > 0 ? dashboard.avgPaceSecPerKm : 360) + levelPaceAdj,
    );
    const rawPlan = buildRunPlan(selectedGoalType, {
      startDate: today.date,
      currentPaceSecPerKm: currentPace,
      vo2max: fit.vo2max,
    });
    // Post-process: cap workouts per week to daysPerWeek.
    // Sort by volume priority (long run first, then tempo, then rest) within each week.
    const PRIORITY: Record<string, number> = {
      long: 1, tempo: 2, intervall: 2, zone2: 3, easy: 4, recovery: 5,
    };
    const workoutsByWeek: Record<number, typeof rawPlan.workouts> = {};
    rawPlan.workouts.forEach((w) => {
      if (!workoutsByWeek[w.week]) workoutsByWeek[w.week] = [];
      workoutsByWeek[w.week].push(w);
    });
    const filteredWorkouts = Object.values(workoutsByWeek).flatMap((ws) => {
      const sorted = [...ws].sort((a, b) => (PRIORITY[a.kind] ?? 9) - (PRIORITY[b.kind] ?? 9));
      return sorted.slice(0, daysPerWeek);
    });
    const newPlan = { ...rawPlan, workouts: filteredWorkouts };
    setRunningPlan(newPlan);
    setRunningGoal({
      id: `rg-${Date.now()}`,
      type: selectedGoalType,
      label: `${GOAL_META[selectedGoalType].label} (${selectedLevel})`,
      currentPaceSecPerKm: currentPace,
      planId: newPlan.id,
      createdAt: Date.now(),
    });
    setShowGoalSheet(false);
  };

  return (
    <>
      {/* ================================================================
          PLAN TAB
          ================================================================ */}

      {/* ---- Running Dashboard Hero ---- */}
      {plan && (
      <FeatureSection icon="navigation" title="Lauf-Dashboard" tag="LAUFEN" summary={`${dashboard.weekKm} km diese Woche · Ø ${dashboard.avgPaceSecPerKm > 0 ? fmtPace(dashboard.avgPaceSecPerKm) : "–"}/km`} defaultOpen>
        {/* KM-Trio */}
        <StatGrid
          items={[
            { label: "Diese Woche", value: `${dashboard.weekKm} km` },
            { label: "Dieser Monat", value: `${dashboard.monthKm} km` },
            { label: "Gesamt", value: `${dashboard.totalKm} km` },
            { label: "Streak", value: dashboard.currentStreakDays > 0 ? `${dashboard.currentStreakDays}T` : "–" },
            { label: "Ø Tempo", value: dashboard.avgPaceSecPerKm > 0 ? `${fmtPace(dashboard.avgPaceSecPerKm)}/km` : "–" },
            { label: "Ø Woche", value: `${dashboard.avgWeeklyKm} km` },
          ]}
        />

        {/* Adapted Next Workout card (from real plan) or fallback next run */}
        {adaptedWorkout ? (
          <>
            <Text style={[styles.subLabel, { color: c.ink }]}>Heutige Einheit</Text>
            <View style={[styles.nextRunCard, { borderColor: c.borderStrong, borderRadius: c.radius }]}>
              <View style={styles.rowBetween}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink }}>
                  {RUN_KIND_META[adaptedWorkout.kind].label}
                </Text>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>
                  {adaptedWorkout.distanceKm} km · ~{fmtDuration(adaptedWorkout.durationMin ?? Math.round(adaptedWorkout.distanceKm * 6))}
                </Text>
              </View>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 4, lineHeight: 18 }}>
                {adaptedWorkout.description}
              </Text>
              {/* Ziel-HRZ + Pace-Bereich */}
              <View style={[styles.rowBetween, { marginTop: 8 }]}>
                <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                  <Feather name="heart" size={13} color={c.secondary} />
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
                    {RUN_KIND_META[adaptedWorkout.kind].zone}
                  </Text>
                </View>
                {adaptedWorkout.targetPaceSecPerKm ? (
                  <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                    <Feather name="zap" size={13} color={c.secondary} />
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
                      Ziel: {fmtPace(adaptedWorkout.targetPaceSecPerKm)}/km
                    </Text>
                  </View>
                ) : null}
              </View>
              {/* Warmup / Hauptteil / Cooldown */}
              <View style={{ gap: 4, marginTop: 8 }}>
                {(["Aufwärmen", "Hauptteil", "Abkühlen"] as const).map((phase, i) => {
                  const mins = i === 0
                    ? (adaptedWorkout.warmupMin ?? 8)
                    : i === 2
                    ? (adaptedWorkout.cooldownMin ?? 5)
                    : (adaptedWorkout.durationMin ?? Math.round(adaptedWorkout.distanceKm * 6))
                      - (adaptedWorkout.warmupMin ?? 8)
                      - (adaptedWorkout.cooldownMin ?? 5);
                  const desc = i === 0
                    ? "Lockeres Joggen, Gelenke aktivieren"
                    : i === 2
                    ? "Auslaufen, Dehnen"
                    : `${RUN_KIND_META[adaptedWorkout.kind].purpose}`;
                  return (
                    <View key={phase} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                      <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: i === 1 ? c.ink : c.surfaceSunken, alignItems: "center", justifyContent: "center" }}>
                        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 10, color: i === 1 ? "#fff" : c.secondary }}>{i + 1}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{phase} · {Math.max(1, mins)} Min</Text>
                        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, lineHeight: 16 }}>{desc}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
              {adaptResult?.adapted ? (
                <View style={[styles.gateInline, { borderColor: c.borderStrong }]}>
                  <Feather name="shield" size={13} color={c.ink} />
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.ink, flex: 1, lineHeight: 16 }}>
                    Einheit angepasst — {adaptResult.reason}
                  </Text>
                </View>
              ) : null}
              <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                <Pressable
                  onPress={() => handleCompleteWorkout(adaptedWorkout)}
                  style={[styles.inlineCta, { backgroundColor: c.ink, flex: 1, marginTop: 0 }]}
                >
                  <Feather name="check" size={15} color="#fff" />
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>Absolviert</Text>
                </Pressable>
                <Pressable
                  onPress={() => { tapFeedback(); router.push(`/move/run?kind=${adaptedWorkout.kind}`); }}
                  style={[styles.inlineCta, { backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderStrong, flex: 1, marginTop: 0 }]}
                >
                  <Feather name="play" size={15} color={c.ink} />
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Starten</Text>
                </Pressable>
              </View>
            </View>
          </>
        ) : (
          <>
            <Text style={[styles.subLabel, { color: c.ink }]}>Nächste Einheit (Schnellplan)</Text>
            <View style={[styles.nextRunCard, { borderColor: c.borderStrong, borderRadius: c.radius }]}>
              <View style={styles.rowBetween}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink }}>{RUN_KIND_META[nextRun.type].label}</Text>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>{nextRun.km} km · ~{fmtDuration(nextRun.estMinutes)}</Text>
              </View>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 4, lineHeight: 18 }}>{nextRun.note}</Text>
              {nextRun.gated && nextRun.gateNote ? (
                <View style={[styles.gateInline, { borderColor: c.borderStrong }]}>
                  <Feather name="shield" size={13} color={c.ink} />
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.ink, flex: 1, lineHeight: 16 }}>{nextRun.gateNote}</Text>
                </View>
              ) : null}
              <Pressable onPress={() => { tapFeedback(); router.push(`/move/run?kind=${nextRun.type}`); }} style={[styles.inlineCta, { backgroundColor: c.ink }]}>
                <Feather name="play" size={15} color="#fff" />
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>Diese Einheit starten</Text>
              </Pressable>
            </View>
          </>
        )}

        {/* Persönliche Bestzeiten */}
        {dashboard.pbs.length > 0 && (
          <>
            <Text style={[styles.subLabel, { color: c.ink }]}>Persönliche Bestzeiten</Text>
            <View style={{ gap: 8 }}>
              {dashboard.pbs.map((pb) => (
                <View key={pb.label} style={[styles.zoneRow, { borderColor: c.border }]}>
                  <Text style={[styles.zoneLabel, { color: c.ink }]}>{pb.label}</Text>
                  <Text style={[styles.zoneBpm, { color: c.ink }]}>
                    {fmtPace(pb.paceSecPerKm)}/km · {pb.date}
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* Goal CTA */}
        <Pressable
          onPress={() => { tapFeedback(); setShowGoalSheet(true); }}
          style={[styles.inlineCta, { backgroundColor: runningGoal ? c.surface : c.ink, borderWidth: runningGoal ? 1 : 0, borderColor: c.borderStrong }]}
        >
          <Feather name="target" size={15} color={runningGoal ? c.ink : "#fff"} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: runningGoal ? c.ink : "#fff" }}>
            {runningGoal ? `Ziel: ${runningGoal.label} — ändern` : "Laufziel setzen"}
          </Text>
        </Pressable>
      </FeatureSection>
      )}

      {/* ---- Trainingsplan Wochenansicht ---- */}
      {plan && runningPlan && (
      <FeatureSection icon="calendar" title="Wochenplan" tag={`WOCHE ${planWeek}/${runningPlan.totalWeeks}`} summary={`${runningPlan.title} · ${weekWorkouts.length} Einheiten diese Woche`} defaultOpen>
        <Callout icon="info" text={runningPlan.rationale} />

        {/* 7-day compact grid: Mo – So */}
        {(() => {
          const todayDate = today.date; // YYYY-MM-DD
          const todayDow = new Date(todayDate).getDay(); // 0=Sun
          // Compute Monday of current week
          const mondayOffset = (todayDow === 0 ? -6 : 1 - todayDow);
          const mondayMs = new Date(todayDate).getTime() + mondayOffset * 86400_000;
          const DAYS_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
          // Map weekWorkouts by their .day (1=Mo..7=So)
          const byDay: Record<number, RunningWorkout[]> = {};
          weekWorkouts.forEach((w) => { const d = ((w.day - 1) % 7) + 1; if (!byDay[d]) byDay[d] = []; byDay[d].push(w); });
          return (
            <View style={{ flexDirection: "row", gap: 4, marginBottom: 4 }}>
              {DAYS_SHORT.map((dayShort, idx) => {
                const dayNum = idx + 1; // 1=Mo..7=So
                const cellDateMs = mondayMs + idx * 86400_000;
                const cellDate = new Date(cellDateMs).toISOString().slice(0, 10);
                const isToday = cellDate === todayDate;
                const isPast = cellDate < todayDate;
                const workoutsForDay = byDay[dayNum] ?? [];
                const hasWorkout = workoutsForDay.length > 0;
                const allDone = hasWorkout && workoutsForDay.every((w) => w.status === "completed");
                const isRest = !hasWorkout;

                const cellBg = allDone
                  ? c.ink
                  : isToday && hasWorkout
                  ? c.ink
                  : isToday
                  ? c.surfaceSunken
                  : c.surface;
                const cellBorder = isToday ? c.ink : allDone ? c.ink : c.border;
                const labelColor = (allDone || (isToday && hasWorkout)) ? "#fff" : isToday ? c.ink : c.secondary;

                return (
                  <View
                    key={dayShort}
                    style={{
                      flex: 1,
                      alignItems: "center",
                      paddingVertical: 10,
                      paddingHorizontal: 2,
                      borderRadius: c.radius,
                      borderWidth: isToday ? 1.5 : 1,
                      borderColor: cellBorder,
                      backgroundColor: cellBg,
                      gap: 4,
                      opacity: isPast && isRest ? 0.5 : 1,
                    }}
                  >
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 10, color: labelColor }}>{dayShort}</Text>
                    {allDone ? (
                      <Feather name="check" size={12} color="#fff" />
                    ) : hasWorkout ? (
                      <>
                        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: (isToday ? "#fff" : c.ink) }} />
                        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 9, color: isToday ? "rgba(255,255,255,0.8)" : c.tertiary, textAlign: "center" }}>
                          {workoutsForDay[0].distanceKm}km
                        </Text>
                      </>
                    ) : (
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: "transparent", borderWidth: 1, borderColor: c.border }} />
                    )}
                  </View>
                );
              })}
            </View>
          );
        })()}

        {/* Detail list for workouts this week */}
        {weekWorkouts.length > 0 ? (
          <View style={{ gap: 8, marginTop: 8 }}>
            {weekWorkouts.map((w) => {
              const dayLabel = DAY_LABELS[(w.day - 1) % 7];
              const isDone = w.status === "completed";
              const isAdapted = w.id === adaptedWorkout?.id && adaptResult?.adapted;
              const todayDate = today.date;
              const todayDow = new Date(todayDate).getDay();
              const mondayOffset = (todayDow === 0 ? -6 : 1 - todayDow);
              const mondayMs = new Date(todayDate).getTime() + mondayOffset * 86400_000;
              const workoutDateMs = mondayMs + (((w.day - 1) % 7)) * 86400_000;
              const workoutDate = new Date(workoutDateMs).toISOString().slice(0, 10);
              const isToday = workoutDate === todayDate;
              const rowBg = isDone ? c.surfaceSunken : isToday ? c.ink : c.surface;
              const rowBorderColor = isDone ? c.borderStrong : isToday ? c.ink : c.border;
              const titleColor = isDone ? c.tertiary : isToday ? "#fff" : c.ink;
              const subColor = isDone ? c.tertiary : isToday ? "rgba(255,255,255,0.7)" : c.secondary;
              return (
                <View
                  key={w.id}
                  style={[
                    styles.weekWorkoutRow,
                    { borderColor: rowBorderColor, backgroundColor: rowBg },
                  ]}
                >
                  <View style={[styles.weekDayBadge, { backgroundColor: isDone ? c.ink : isToday ? "rgba(255,255,255,0.15)" : c.surfaceSunken }]}>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 11, color: isDone ? "#fff" : isToday ? "#fff" : c.secondary }}>{dayLabel}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.rowBetween}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: titleColor }}>
                        {w.title}
                      </Text>
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: subColor }}>
                        {w.distanceKm} km
                      </Text>
                    </View>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: subColor, lineHeight: 16 }} numberOfLines={1}>
                      {RUN_KIND_META[w.kind].zone}
                      {isAdapted ? " · Angepasst" : ""}
                      {isDone ? " · ✓ Absolviert" : isToday ? " · Heute" : ""}
                    </Text>
                  </View>
                  {!isDone && (
                    <Pressable
                      onPress={() => handleCompleteWorkout(w)}
                      style={{ paddingHorizontal: 8, paddingVertical: 4 }}
                    >
                      <Feather name="check-circle" size={18} color={isToday ? "#fff" : c.ink} />
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
        ) : (
          <Callout icon="coffee" text="Diese Woche keine geplanten Läufe — Erholungswoche oder Taper." />
        )}

        {/* Plan progress bar */}
        <View style={{ marginTop: 14 }}>
          <View style={styles.rowBetween}>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>Planfortschritt</Text>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>
              {planWeek > runningPlan.totalWeeks ? runningPlan.totalWeeks : planWeek - 1}/{runningPlan.totalWeeks} Wochen
            </Text>
          </View>
          <View style={[styles.volTrack, { backgroundColor: c.surfaceSunken, marginTop: 6 }]}>
            <View style={[styles.volFill, { backgroundColor: c.ink, width: `${Math.min(100, ((planWeek - 1) / runningPlan.totalWeeks) * 100)}%` }]} />
          </View>
        </View>
      </FeatureSection>
      )}

      {/* ---- Trainingsarten-Bibliothek ---- */}
      {plan && (
      <FeatureSection icon="play-circle" title="Trainingsarten" tag="BIBLIOTHEK" summary="Alle 7 Einheitstypen — wähle oder starte frei." defaultOpen>
        <View style={{ gap: 8 }}>
          {(["recovery", "easy", "zone2", "long", "tempo", "intervall"] as const).map((k) => (
            <Pressable
              key={k}
              onPress={() => { tapFeedback(); router.push(`/move/run?kind=${k}`); }}
              style={[styles.kindCard, { borderColor: c.border, backgroundColor: c.surface }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                  {RUN_KIND_META[k].label}
                </Text>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, marginTop: 2 }}>
                  {RUN_KIND_META[k].zone} · {RUN_KIND_META[k].purpose}
                </Text>
              </View>
              <Feather name="chevron-right" size={16} color={c.tertiary} />
            </Pressable>
          ))}
          {/* Progression — UI-only advanced type (combo easy→tempo) */}
          <Pressable
            onPress={() => { tapFeedback(); router.push(`/move/run?kind=easy`); }}
            style={[styles.kindCard, { borderColor: c.border, backgroundColor: c.surface }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                Progressionslauf
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, marginTop: 2 }}>
                Zone 2 → Zone 3 · Tempo in letzten 15–20 Min steigern
              </Text>
            </View>
            <Feather name="chevron-right" size={16} color={c.tertiary} />
          </Pressable>
        </View>
      </FeatureSection>
      )}

      {/* ================================================================
          PERIODISIERUNG (new multi-sport periodization section)
          ================================================================ */}

      {plan && (
      <FeatureSection
        icon="repeat"
        title="Periodisierung"
        tag="MAKROZYKLUS"
        summary={
          moveGoal
            ? `${sportLabel(moveGoal.sport)} · ${moveGoal.goalLabel} · ${periodWeeksLeft} Wo. verbleibend`
            : "Makro- / Meso- / Mikrozyklen planen"
        }
        defaultOpen
      >
        {!moveGoal ? (
          <>
            <Text style={[styles.bodyText, { color: c.secondary, marginBottom: 12 }]}>
              Plane einen strukturierten Trainingszyklus mit automatischen Deload-Wochen, Taper und sportartspezifischen Leistungsmodellen.
            </Text>
            <Pressable
              onPress={() => { tapFeedback(); setPeriodSheet(true); }}
              style={[styles.inlineCta, { backgroundColor: c.ink }]}
            >
              <Feather name="plus" size={15} color="#fff" />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>Periodisierungsziel setzen</Text>
            </Pressable>
          </>
        ) : (
          <>
            {/* Macro cycle progress header */}
            <View style={{ gap: 8 }}>
              <View style={styles.rowBetween}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink }}>
                  {sportLabel(moveGoal.sport)} — {moveGoal.goalLabel}
                </Text>
                <Pressable onPress={() => { tapFeedback(); setPeriodSheet(true); }}>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>Ändern</Text>
                </Pressable>
              </View>

              {/* Progress bar */}
              <View style={{ gap: 4 }}>
                <View style={styles.rowBetween}>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.secondary }}>
                    Makrozyklus-Fortschritt
                  </Text>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: c.ink }}>
                    {periodProgress} %
                  </Text>
                </View>
                <View style={{ height: 6, backgroundColor: c.surfaceSunken, borderRadius: 3 }}>
                  <View style={{ width: `${periodProgress}%`, height: 6, backgroundColor: c.ink, borderRadius: 3 }} />
                </View>
              </View>

              {/* Stats row */}
              <StatGrid items={[
                { label: "Wochen ges.", value: `${periodizedPlan?.totalWeeks ?? "–"} Wo.` },
                { label: "Verbleibend", value: `${periodWeeksLeft} Wo.` },
                { label: "Tage/Woche",  value: `${moveGoal.daysPerWeek}×` },
                ...(moveGoal.targetDate && periodDaysToEvent > 0
                  ? [{ label: "Event in", value: `${periodDaysToEvent} T.` }]
                  : []),
              ]} />
            </View>

            {/* Current meso/micro card */}
            {activePeriodWeek ? (
              <View style={[styles.nextRunCard, { borderColor: c.borderStrong, borderRadius: c.radius, marginTop: 4 }]}>
                <View style={styles.rowBetween}>
                  <View style={{ gap: 2 }}>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink }}>
                      Woche {activePeriodWeek.week}/{periodizedPlan?.totalWeeks} · {phaseLabel(activePeriodWeek.phase)}
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>
                      Meso {activePeriodWeek.meso} · Volumen {activePeriodWeek.targetVolumePct} %
                      {activePeriodWeek.deload ? "  · 🔄 Deload-Woche" : ""}
                      {activePeriodWeek.taper ? "  · Taper" : ""}
                    </Text>
                  </View>
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surfaceSunken, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: c.ink }}>{activePeriodWeek.targetVolumePct}%</Text>
                  </View>
                </View>

                {/* Volume bar visual */}
                <View style={{ height: 4, backgroundColor: c.surfaceSunken, borderRadius: 2, marginTop: 10 }}>
                  <View style={{ width: `${activePeriodWeek.targetVolumePct}%`, height: 4, backgroundColor: activePeriodWeek.deload ? c.tertiary : c.ink, borderRadius: 2 }} />
                </View>

                {/* This week's sessions */}
                {activePeriodWeek.sessions.length > 0 && (() => {
                  const capStr: "reduce" | "maintain" | "build" =
                    cal.capLevel === 1 ? "reduce" : cal.capLevel === 3 ? "build" : "maintain";
                  const calibratedSessions = adaptPeriodizedSessions(
                    activePeriodWeek.sessions,
                    capStr,
                    recoverScore,
                  );
                  const hasDowngrade = calibratedSessions.some((s) => s.note.startsWith("⚠"));
                  return (
                  <View style={{ gap: 6, marginTop: 10 }}>
                    <View style={styles.rowBetween}>
                      <Text style={[styles.subLabel, { color: c.ink }]}>Einheiten diese Woche</Text>
                      {hasDowngrade && (
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                          <Feather name="alert-triangle" size={11} color={c.secondary} />
                          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 10, color: c.secondary }}>Erholung reduziert Intensität</Text>
                        </View>
                      )}
                    </View>
                    {calibratedSessions.map((s, i) => {
                      const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
                      const dayLabel = DAYS[(s.day - 1) % 7] ?? `T${s.day}`;
                      return (
                        <View key={i} style={[styles.zoneRow, { borderColor: c.border, paddingVertical: 8 }]}>
                          <View style={[styles.weekDayBadge, { backgroundColor: c.surfaceSunken }]}>
                            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 10, color: c.secondary }}>{dayLabel}</Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{s.title}</Text>
                            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, lineHeight: 15 }}>
                              {s.intensityLabel} · {s.durationMin} Min
                            </Text>
                          </View>
                          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 10, color: c.tertiary }}>{s.targetVolumePct}%</Text>
                        </View>
                      );
                    })}
                  </View>
                  );
                })()}
              </View>
            ) : (
              <Callout icon="check-circle" text="Makrozyklus abgeschlossen. Neues Ziel setzen um einen frischen Zyklus zu starten." />
            )}

            {/* Meso overview — all weeks in current meso */}
            {periodizedPlan && activePeriodWeek && (() => {
              const mesoWeeks = periodizedPlan.weeks.filter((w) => w.meso === activePeriodWeek.meso);
              const PHASE_COLORS: Record<CyclePhase, string> = {
                aufbau: c.g4, entwicklung: c.g3, peak: c.ink, deload: c.g6, taper: c.g5,
              };
              return (
                <View style={{ gap: 4 }}>
                  <Text style={[styles.subLabel, { color: c.ink }]}>Meso {activePeriodWeek.meso} Übersicht</Text>
                  <View style={{ flexDirection: "row", gap: 4 }}>
                    {mesoWeeks.map((mw) => {
                      const isActive = mw.week === activePeriodWeek.week;
                      const barH = Math.max(4, Math.round(mw.targetVolumePct / 100 * 32));
                      return (
                        <View key={mw.week} style={{ flex: 1, alignItems: "center", gap: 4 }}>
                          <View style={{ height: 32, justifyContent: "flex-end" }}>
                            <View style={{
                              width: "100%",
                              height: barH,
                              backgroundColor: isActive ? c.ink : PHASE_COLORS[mw.phase],
                              borderRadius: 2,
                            }} />
                          </View>
                          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 9, color: isActive ? c.ink : c.tertiary }}>W{mw.week}</Text>
                          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 8, color: c.tertiary, textAlign: "center" }}>{phaseLabel(mw.phase)}</Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              );
            })()}
          </>
        )}
      </FeatureSection>
      )}

      {/* ================================================================
          SPORT-SPECIFIC PERFORMANCE MODEL
          ================================================================ */}

      {/* MOVED from Plan: modelled fitness analysis → Einblicke */}
      {insights && moveGoal && periodizedPlan && (() => {
        const perf = periodizedPlan.performanceModel;
        return (
          <FeatureSection
            icon={SPORT_ICONS[moveGoal.sport]}
            title="Leistungsmodell"
            tag={sportLabel(moveGoal.sport).toUpperCase()}
            summary={perf.note.slice(0, 80) + (perf.note.length > 80 ? "…" : "")}
          >
            <Callout icon="info" text={perf.note} />

            {perf.sport === "laufen" && (
              <View style={{ gap: 6 }}>
                <StatGrid items={[
                  { label: "VDOT", value: String(perf.vdot) },
                  { label: "Schwellentempo", value: `${Math.floor(perf.thresholdPaceSecPerKm / 60)}:${String(perf.thresholdPaceSecPerKm % 60).padStart(2, "0")} /km` },
                ]} />
                <Text style={[styles.subLabel, { color: c.ink }]}>Pace-Zonen (Jack Daniels)</Text>
                {perf.paceZones.map((z) => (
                  <View key={z.zone} style={[styles.zoneRow, { borderColor: c.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{z.label}</Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>{z.purpose}</Text>
                    </View>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{z.paceRangeLabel}</Text>
                  </View>
                ))}
              </View>
            )}

            {perf.sport === "radfahren" && (
              <View style={{ gap: 6 }}>
                <StatGrid items={[
                  { label: "FTP", value: `${perf.ftp} W` },
                  { label: "W/kg", value: `${perf.ftpWkg}` },
                  { label: "Gewicht", value: `${perf.weightKg} kg` },
                ]} />
                <Text style={[styles.subLabel, { color: c.ink }]}>Power-Zonen (Coggan)</Text>
                {perf.powerZones.slice(0, 5).map((z) => (
                  <View key={z.zone} style={[styles.zoneRow, { borderColor: c.border }]}>
                    <View style={{ height: 3, width: 3, borderRadius: 2, backgroundColor: c.ink, marginTop: 6, marginRight: 6 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{z.label}</Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>{z.purpose}</Text>
                    </View>
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.ink }}>{z.minWatt}–{z.maxWatt} W</Text>
                  </View>
                ))}
              </View>
            )}

            {perf.sport === "kraft" && (
              <View style={{ gap: 6 }}>
                <Text style={[styles.subLabel, { color: c.ink }]}>Last-Intensitätszonen (% 1RM)</Text>
                {perf.strengthZones.map((z, i) => (
                  <View key={i} style={[styles.zoneRow, { borderColor: c.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{z.label}</Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>{z.purpose}</Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 12, color: c.ink }}>{z.pct1RM}% 1RM</Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 10, color: c.tertiary }}>{z.reps} Wdh · {z.sets} Sätze</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {perf.sport === "schwimmen" && (
              <View style={{ gap: 6 }}>
                <StatGrid items={[
                  { label: "CSS", value: `${Math.floor(perf.cssSecPer100m / 60)}:${String(perf.cssSecPer100m % 60).padStart(2, "0")} /100m` },
                  { label: "SWOLF-Ziel", value: `≤${perf.swolfTarget}` },
                ]} />
                <Text style={[styles.subLabel, { color: c.ink }]}>Schwimm-Pace-Zonen (CSS-Modell)</Text>
                {perf.paceZones.map((z) => (
                  <View key={z.zone} style={[styles.zoneRow, { borderColor: c.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{z.label}</Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>{z.purpose}</Text>
                    </View>
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.ink }}>{z.paceLabel}</Text>
                  </View>
                ))}
              </View>
            )}

            {perf.sport === "hiit" && (
              <View style={{ gap: 6 }}>
                <StatGrid items={[
                  { label: "Arbeit", value: `${perf.workSec} s` },
                  { label: "Pause", value: `${perf.restSec} s` },
                  { label: "Runden", value: String(perf.roundsPerSession) },
                  { label: "HF-Zone", value: String(perf.targetHRZone) },
                ]} />
                <Callout icon="zap" text={`Arbeit:Pause = ${perf.workSec}s:${perf.restSec}s · ${perf.roundsPerSession} Runden · HF-Zone ${perf.targetHRZone}. Angepasst an dein Level und heutige Erholung.`} />
              </View>
            )}
          </FeatureSection>
        );
      })()}

      {/* ---- Periodisierungs-Ziel setzen / ändern (Modal Sheet) ---- */}
      {showPeriodSheet && (
        <Modal visible transparent animationType="slide" onRequestClose={() => setPeriodSheet(false)}>
          <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.35)" }}>
            <View style={{ backgroundColor: "#fff", borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 40, gap: 20 }}>
              <View style={styles.rowBetween}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink }}>Periodisierungsziel</Text>
                <Pressable onPress={() => { tapFeedback(); setPeriodSheet(false); }}>
                  <Feather name="x" size={22} color={c.ink} />
                </Pressable>
              </View>

              {/* Sport picker */}
              <View style={{ gap: 8 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Sportart</Text>
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                  {SPORT_LIST.map((s) => (
                    <Pressable
                      key={s}
                      onPress={() => { tapFeedback(); handlePeriodSportChange(s); }}
                      style={{
                        flexDirection: "row", alignItems: "center", gap: 5,
                        paddingVertical: 7, paddingHorizontal: 12,
                        borderRadius: 20, borderWidth: 1,
                        backgroundColor: periodSport === s ? c.ink : c.surface,
                        borderColor: periodSport === s ? c.ink : c.border,
                      }}
                    >
                      <Feather name={SPORT_ICONS[s]} size={12} color={periodSport === s ? "#fff" : c.secondary} />
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: periodSport === s ? "#fff" : c.ink }}>
                        {sportLabel(s)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* Goal picker */}
              <View style={{ gap: 8 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Ziel</Text>
                <View style={{ gap: 6 }}>
                  {SPORT_GOALS[periodSport].map((g) => (
                    <Pressable
                      key={g.id}
                      onPress={() => { tapFeedback(); setPeriodGoalId(g.id); }}
                      style={{
                        paddingVertical: 10, paddingHorizontal: 14,
                        borderRadius: 10, borderWidth: 1,
                        backgroundColor: periodGoalId === g.id ? c.ink : c.surface,
                        borderColor: periodGoalId === g.id ? c.ink : c.border,
                      }}
                    >
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: periodGoalId === g.id ? "#fff" : c.ink }}>
                        {g.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* Level + days/week */}
              <View style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ flex: 1, gap: 8 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Level</Text>
                  {(["Einsteiger", "Fortgeschritten", "Athlet"] as const).map((lv) => (
                    <Pressable
                      key={lv}
                      onPress={() => { tapFeedback(); setPeriodLevel(lv); }}
                      style={{
                        paddingVertical: 8, paddingHorizontal: 12,
                        borderRadius: 8, borderWidth: 1,
                        backgroundColor: periodLevel === lv ? c.ink : c.surface,
                        borderColor: periodLevel === lv ? c.ink : c.border,
                      }}
                    >
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: periodLevel === lv ? "#fff" : c.ink }}>
                        {lv}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <View style={{ flex: 1, gap: 8 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Trainingstage/Woche</Text>
                  {[2, 3, 4, 5].map((d) => (
                    <Pressable
                      key={d}
                      onPress={() => { tapFeedback(); setPeriodDays(d); }}
                      style={{
                        paddingVertical: 8, paddingHorizontal: 12,
                        borderRadius: 8, borderWidth: 1,
                        backgroundColor: periodDays === d ? c.ink : c.surface,
                        borderColor: periodDays === d ? c.ink : c.border,
                      }}
                    >
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: periodDays === d ? "#fff" : c.ink }}>
                        {d}× pro Woche
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* Optional event date */}
              <View style={{ gap: 8 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                  Event-Datum (optional) — für Taper-Planung
                </Text>
                <TextInput
                  value={periodTargetDate}
                  onChangeText={setPeriodTargetDate}
                  placeholder="JJJJ-MM-TT (z. B. 2026-10-15)"
                  placeholderTextColor={c.tertiary}
                  style={{
                    borderWidth: 1, borderColor: c.border, borderRadius: 8,
                    paddingVertical: 10, paddingHorizontal: 14,
                    fontFamily: "Inter_400Regular", fontSize: 13, color: c.ink,
                  }}
                />
              </View>

              {/* Save button */}
              <Pressable
                onPress={handleSavePeriodGoal}
                style={[styles.inlineCta, { backgroundColor: c.ink, marginTop: 4 }]}
              >
                <Feather name="check" size={15} color="#fff" />
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>Plan generieren</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}

      {/* ---- Krafttraining ---- */}
      {plan && (
      <FeatureSection icon="layers" title="Krafttraining" tag="BUILDER" summary="Workout zusammenstellen oder Vorlage starten — Score-gesteuert." defaultOpen>
        <Text style={[styles.bodyText, { color: c.secondary }]}>
          Der Builder wählt Übungen, Sätze und RPE passend zu Ziel, Equipment und deiner heutigen Erholung.
        </Text>
        <Pressable onPress={() => { tapFeedback(); router.push("/move/builder"); }} style={[styles.inlineCta, { backgroundColor: c.ink, marginTop: 12 }]}>
          <Feather name="plus" size={15} color="#fff" />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>Workout bauen</Text>
        </Pressable>
        <Pressable onPress={() => { tapFeedback(); router.push("/move/builder"); }} style={[styles.inlineCta, { backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderStrong, marginTop: 8 }]}>
          <Feather name="grid" size={15} color={c.ink} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Vorlagen ansehen</Text>
        </Pressable>
      </FeatureSection>
      )}

      {/* ---- Cross-Pillar-Links (Laufen) ---- */}
      {/* MOVED from Plan: cross-pillar effect analysis → Einblicke */}
      {insights && (
      <FeatureSection icon="link" title="Pillar-Verbindungen" tag="LAUFEN" summary="Wie Laufen auf Recover, Fuel und Mind wirkt">
        <Text style={[styles.bodyText, { color: c.secondary, marginBottom: 10 }]}>
          Laufen ist der stärkste Hebel für deinen gesamten Biological Score — hier siehst du die direkten Wirkpfade.
        </Text>
        <Pressable onPress={() => { tapFeedback(); router.push("/pillar/recover"); }} style={[styles.crossPillarRow, { borderColor: c.border }]}>
          <View style={[styles.crossPillarIcon, { backgroundColor: c.surfaceSunken }]}>
            <Feather name="moon" size={16} color={c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Recover</Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>
              Moderates Laufen verbessert HRV & Schlafqualität — vermeide Intensivläufe &lt; 3h vor dem Schlafen.
            </Text>
          </View>
          <Feather name="chevron-right" size={15} color={c.tertiary} />
        </Pressable>
        <Pressable onPress={() => { tapFeedback(); router.push("/pillar/fuel"); }} style={[styles.crossPillarRow, { borderColor: c.border }]}>
          <View style={[styles.crossPillarIcon, { backgroundColor: c.surfaceSunken }]}>
            <Feather name="zap" size={16} color={c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Fuel</Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>
              Kohlenhydrate 2–3 h vor dem Lauf, Protein innerhalb von 30 min danach — Chrono-Ernährung optimiert den Effekt.
            </Text>
          </View>
          <Feather name="chevron-right" size={15} color={c.tertiary} />
        </Pressable>
        <Pressable onPress={() => { tapFeedback(); router.push("/pillar/mind"); }} style={[styles.crossPillarRow, { borderColor: c.border }]}>
          <View style={[styles.crossPillarIcon, { backgroundColor: c.surfaceSunken }]}>
            <Feather name="wind" size={16} color={c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Mind</Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>
              Zone-2-Läufe reduzieren Cortisol und steigern BDNF — ein 30-Min-Lauf wirkt wie Meditation.
            </Text>
          </View>
          <Feather name="chevron-right" size={15} color={c.tertiary} />
        </Pressable>
      </FeatureSection>
      )}

      {/* ---- Trainings-Kalibrierung ---- */}
      {plan && (
      <FeatureSection icon="sliders" title="Trainings-Kalibrierung" summary={`Heute: ${cal.cap}`} defaultOpen>
        <Callout emphasis icon="target" text={cal.reason} />
        <View style={styles.capRow}>
          {[1, 2, 3].map((lvl) => (
            <View
              key={lvl}
              style={[
                styles.capPip,
                { backgroundColor: lvl <= cal.capLevel ? c.ink : c.surfaceSunken },
              ]}
            />
          ))}
        </View>
        <Text style={[styles.bodyText, { color: c.secondary }]}>{cal.recommendation}</Text>
      </FeatureSection>
      )}

      {/* ---- Herzfrequenz-Zonen ---- */}
      {plan && (
      <FeatureSection icon="heart" title="Herzfrequenz-Zonen" summary={zones.note}>
        <ZoneScale
          min={zones.restingHr}
          max={zones.maxHr}
          rows={zones.zones.map((z) => ({
            label: z.label,
            lo: z.lowBpm,
            hi: z.highBpm,
            valueText: `${z.lowBpm}–${z.highBpm} bpm`,
          }))}
        />
        <Text style={[styles.captionText, { color: c.tertiary, marginTop: 12 }]}>Max. HF {zones.maxHr} · Ruhe {zones.restingHr} bpm</Text>
      </FeatureSection>
      )}

      {/* ---- Mobility-Routine ---- */}
      {plan && (
      <FeatureSection icon="refresh-cw" title="Mobility-Routine" summary={`${mob.focus} · ${mob.totalMin} Min`}>
        <View style={{ gap: 8 }}>
          {mob.moves.map((m, i) => (
            <View key={i} style={[styles.zoneRow, { borderColor: c.border }]}>
              <Text style={[styles.zoneLabel, { color: c.ink }]}>{m.name}</Text>
              <Text style={[styles.zoneBpm, { color: c.secondary }]}>{m.durationSec}s · {m.area}</Text>
            </View>
          ))}
        </View>
      </FeatureSection>
      )}

      {/* ================================================================
          TRACK TAB
          ================================================================ */}

      {/* ---- Lauf-Statistik (erweitert mit RunActivity-Daten) ---- */}
      {/* MOVED from Messen: analysis of logged runs → Einblicke */}
      {insights && (
      <FeatureSection icon="activity" title="Lauf-Statistik" tag="LÄUFE" summary={`${dashboard.weekKm} km diese Woche · ${dashboard.totalKm} km gesamt`} defaultOpen>
        <StatGrid
          items={[
            { label: "Diese Woche", value: `${dashboard.weekKm} km` },
            { label: "Dieser Monat", value: `${dashboard.monthKm} km` },
            { label: "Gesamt", value: `${dashboard.totalKm} km` },
            { label: "Ø Tempo (4W)", value: dashboard.avgPaceSecPerKm > 0 ? `${fmtPace(dashboard.avgPaceSecPerKm)}/km` : "–" },
            { label: "Aktuell. Streak", value: dashboard.currentStreakDays > 0 ? `${dashboard.currentStreakDays} Tage` : "–" },
            { label: "Längster Streak", value: dashboard.longestStreakDays > 0 ? `${dashboard.longestStreakDays} Tage` : "–" },
          ]}
        />

        {/* PBs from RunActivities */}
        {dashboard.pbs.length > 0 && (
          <>
            <Text style={[styles.subLabel, { color: c.ink }]}>Persönliche Bestzeiten</Text>
            <View style={{ gap: 8 }}>
              {dashboard.pbs.map((pb) => (
                <View key={pb.label} style={[styles.zoneRow, { borderColor: c.border }]}>
                  <Text style={[styles.zoneLabel, { color: c.ink }]}>{pb.label}</Text>
                  <Text style={[styles.zoneBpm, { color: c.ink }]}>
                    {fmtPace(pb.paceSecPerKm)}/km · {pb.date}
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* 30-day pace trend sparkline */}
        {(() => {
          const thirtyDaysAgo = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
          const paceData = runActivities
            .filter((a) => a.date >= thirtyDaysAgo && a.avgPaceSecPerKm > 0)
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((a) => a.avgPaceSecPerKm);
          if (paceData.length < 2) return null;
          // Invert so "better pace" (lower sec) = visually higher on chart
          const invertedForChart = paceData.map((p) => 1 / p);
          return (
            <>
              <Text style={[styles.subLabel, { color: c.ink }]}>Tempo-Trend (30 Tage)</Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, marginBottom: 4 }}>
                Chartlinie steigt = schneller. Ø {fmtPace(Math.round(paceData.reduce((s, v) => s + v, 0) / paceData.length))}/km
              </Text>
              <Sparkline data={invertedForChart} height={64} />
              <View style={[styles.rowBetween, { marginTop: 4 }]}>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 10, color: c.tertiary }}>
                  Langsam: {fmtPace(Math.max(...paceData))}/km
                </Text>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 10, color: c.tertiary }}>
                  Schnell: {fmtPace(Math.min(...paceData))}/km
                </Text>
              </View>
            </>
          );
        })()}

        {/* HRZ-Verteilung (aggregiert aus runActivities) */}
        {(() => {
          const zones = [
            { label: "Z1 Regen.", shade: "#e8e8e8" },
            { label: "Z2 Aerob", shade: "#c8c8c8" },
            { label: "Z3 Aerob+", shade: "#a0a0a0" },
            { label: "Z4 Schwelle", shade: "#686868" },
            { label: "Z5 Max", shade: "#1a1a1a" },
          ];
          let z = [0, 0, 0, 0, 0];
          let hasData = false;
          runActivities.forEach((a) => {
            if (a.hrZoneDistribution && a.hrZoneDistribution.length === 5) {
              a.hrZoneDistribution.forEach((d, i) => { z[i] += d.pct; });
              hasData = true;
            }
          });
          if (!hasData) {
            // Estimate from kind distribution
            runActivities.forEach((a) => {
              const map: Record<string, number[]> = {
                recovery: [50, 40, 8, 2, 0],
                easy: [20, 60, 15, 4, 1],
                zone2: [5, 75, 15, 4, 1],
                long: [10, 65, 20, 4, 1],
                tempo: [5, 15, 30, 45, 5],
                intervall: [3, 10, 15, 30, 42],
              };
              const dist = map[a.kind] ?? [20, 40, 20, 15, 5];
              dist.forEach((v, i) => { z[i] += v; });
              hasData = true;
            });
          }
          if (!hasData) return null;
          const total = z.reduce((s, v) => s + v, 0) || 1;
          const segments = zones.map((zone, i) => ({
            label: zone.label,
            value: z[i],
            shade: zone.shade,
            sub: `${Math.round((z[i] / total) * 100)} %`,
          }));
          return (
            <>
              <Text style={[styles.subLabel, { color: c.ink }]}>HF-Zonenverteilung</Text>
              <StackedBar segments={segments} />
            </>
          );
        })()}

        {/* Recent activities */}
        {dashboard.recentActivities.length > 0 && (
          <>
            <Text style={[styles.subLabel, { color: c.ink }]}>Letzte Läufe</Text>
            <View style={{ gap: 8 }}>
              {dashboard.recentActivities.slice(0, 5).map((a) => (
                <View key={a.id} style={[styles.weekWorkoutRow, { borderColor: c.border, backgroundColor: c.surface }]}>
                  <View style={[styles.weekDayBadge, { backgroundColor: c.surfaceSunken }]}>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 10, color: c.secondary }}>
                      {a.date.slice(5).replace("-", ".")}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                      {RUN_KIND_META[a.kind]?.label ?? a.kind} · {a.distanceKm} km
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
                      {fmtClock(a.durationSec)} · {fmtPace(a.avgPaceSecPerKm)}/km
                      {a.avgHeartRateBpm ? ` · Ø ${a.avgHeartRateBpm} bpm` : ""}
                    </Text>
                  </View>
                  {a.feeling ? (
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>
                      {"★".repeat(a.feeling)}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          </>
        )}
      </FeatureSection>
      )}

      {/* ---- Lauf-Verletzungsrisiko (Running-specific) ---- */}
      {insights && (
      <FeatureSection icon="alert-triangle" title="Lauf-Verletzungsrisiko" tag="LAUFEN" summary={runInjuryRisk.note} featureKey="move_injury_risk">
        <LockedFeatureCard featureKey="move_injury_risk" minHeight={120}>
          <View style={styles.rowBetween}>
            <Text style={[styles.bigPct, { color: c.ink }]}>{runInjuryRisk.pct}%</Text>
            <StatusPill label={runInjuryRisk.level} tone={runInjuryRisk.level === "niedrig" ? "good" : "warn"} />
          </View>
          <RangeMeter value={runInjuryRisk.pct} invert />
          {runInjuryRisk.drivers.length > 0 ? <BulletList items={runInjuryRisk.drivers} /> : null}
        </LockedFeatureCard>
      </FeatureSection>
      )}

      {/* ---- Kraft-Fortschritt ---- */}
      {insights && (
      <FeatureSection icon="bar-chart" title="Kraft-Fortschritt" tag="PR · 1RM" summary={prs.length ? `${prs.length} Übungen mit Bestwerten` : "Noch keine Kraftwerte geloggt"}>
        {prs.length ? (
          <>
            <Text style={[styles.subLabel, { color: c.ink, marginTop: 0 }]}>Rekorde & geschätztes 1RM</Text>
            <View style={{ gap: 8 }}>
              {prs.slice(0, 6).map((pr) => (
                <View key={pr.exerciseId} style={[styles.zoneRow, { borderColor: c.border }]}>
                  <Text style={[styles.zoneLabel, { color: c.ink }]} numberOfLines={1}>{pr.name}</Text>
                  <Text style={[styles.zoneBpm, { color: c.secondary }]}>{pr.bestWeightKg}kg×{pr.bestReps} · 1RM {pr.best1RM}kg</Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <Callout icon="info" text="Logge Sätze mit Gewicht & Wiederholungen im Workout-Player — Bestwerte und 1RM erscheinen automatisch." />
        )}
        {volume.length ? (
          <>
            <Text style={[styles.subLabel, { color: c.ink }]}>Volumen pro Muskelgruppe (7 Tage)</Text>
            <View style={{ gap: 8 }}>
              {volume.slice(0, 8).map((v) => (
                <View key={v.muscle}>
                  <View style={styles.rowBetween}>
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>{v.muscle}</Text>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{v.sets} Sätze</Text>
                  </View>
                  <View style={[styles.volTrack, { backgroundColor: c.surfaceSunken }]}>
                    <View style={[styles.volFill, { backgroundColor: c.ink, width: `${(v.sets / maxVol) * 100}%` }]} />
                  </View>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </FeatureSection>
      )}

      {/* ---- Belastungssteuerung ACWR ---- */}
      {insights && (
      <FeatureSection icon="trending-up" title="Belastungssteuerung" tag="ACWR" summary={load.note} defaultOpen>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 6 }}>
          <Text style={[styles.captionText, { color: c.tertiary }]}>ACWR (Akut-/Chronik-Belastungsverhältnis)</Text>
          <InfoIcon glossaryId="acwr" size={11} />
        </View>
        <MetricCorridor data={load.series} caption="Last · 14 Tage (Korridor = Normalbereich)" />
        <StatGrid
          items={[
            { label: "Akut (7T)", value: `${load.acute}` },
            { label: "Chronisch (28T)", value: `${load.chronic}` },
            { label: "ACWR", value: load.acwr.toFixed(2) },
          ]}
        />
        <View style={{ flexDirection: "row" }}>
          <StatusPill label={`Zone: ${load.zone}`} tone={load.zone === "optimal" ? "good" : "warn"} />
        </View>
      </FeatureSection>
      )}

      {/* ---- Allgemeines Verletzungsrisiko ---- */}
      {insights && (
      <FeatureSection icon="shield" title="Allgemeines Verletzungsrisiko" summary={risk.note} featureKey="move_injury_risk">
        <LockedFeatureCard featureKey="move_injury_risk" minHeight={120}>
          <View style={styles.rowBetween}>
            <Text style={[styles.bigPct, { color: c.ink }]}>{risk.pct}%</Text>
            <StatusPill label={risk.level} tone={risk.level === "niedrig" ? "good" : "warn"} />
          </View>
          <RangeMeter value={risk.pct} invert />
          {risk.drivers.length ? <BulletList items={risk.drivers} /> : null}
        </LockedFeatureCard>
      </FeatureSection>
      )}

      {/* ---- VO₂max & Fitnessalter ---- */}
      {insights && (
      <FeatureSection icon="award" title="VO₂max & Fitnessalter" summary={fit.note}>
        <StatGrid
          items={[
            { label: "VO₂max (geschätzt)", value: `${fit.vo2max}` },
            { label: "Fitnessalter", value: `${fit.fitnessAge}` },
            { label: "Bewertung", value: fit.rating },
          ]}
        />
        <Callout icon="user" text={`Kalendarisch ${fit.chronoAge} · biologisch-fit ${fit.fitnessAge} (${fit.delta >= 0 ? "−" : "+"}${Math.abs(fit.delta)} Jahre).`} />
      </FeatureSection>
      )}

      {/* ================================================================
          ZIEL-SETZEN SHEET (Modal)
          ================================================================ */}
      <Modal visible={showGoalSheet} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowGoalSheet(false)}>
        <View style={[styles.sheetContainer, { backgroundColor: c.background }]}>
          <View style={[styles.sheetHandle, { backgroundColor: c.border }]} />
          <View style={[styles.sheetHeader, { borderBottomColor: c.border }]}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink }}>Laufziel setzen</Text>
            <Pressable onPress={() => setShowGoalSheet(false)} hitSlop={12}>
              <Feather name="x" size={22} color={c.ink} />
            </Pressable>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 12 }}>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, lineHeight: 20, marginBottom: 4 }}>
              Wähle dein Laufziel — FoodLoop generiert einen persönlichen Trainingsplan, angepasst an deine aktuelle Erholung und deinen Score.
            </Text>
            {(Object.keys(GOAL_META) as RunningGoalType[]).map((gt) => {
              const meta = GOAL_META[gt];
              const active = selectedGoalType === gt;
              return (
                <Pressable
                  key={gt}
                  onPress={() => { tapFeedback(); setSelectedGoalType(gt); }}
                  style={[
                    styles.goalCard,
                    {
                      borderColor: active ? c.ink : c.border,
                      backgroundColor: active ? c.ink : c.surface,
                    },
                  ]}
                >
                  <Feather name={meta.icon as any} size={20} color={active ? "#fff" : c.ink} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: active ? "#fff" : c.ink }}>{meta.label}</Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: active ? "rgba(255,255,255,0.7)" : c.secondary }}>{meta.subtitle}</Text>
                  </View>
                  {active && <Feather name="check" size={18} color="#fff" />}
                </Pressable>
              );
            })}

            {/* Level-Einschätzung */}
            <Text style={[styles.subLabel, { color: c.ink, marginTop: 8, marginBottom: 0 }]}>Dein Niveau</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {(["Einsteiger", "Fortgeschritten", "Athlet"] as const).map((lvl) => {
                const active = selectedLevel === lvl;
                return (
                  <Pressable
                    key={lvl}
                    onPress={() => { tapFeedback(); setSelectedLevel(lvl); }}
                    style={{
                      flex: 1,
                      paddingVertical: 10,
                      paddingHorizontal: 6,
                      borderRadius: c.radius,
                      borderWidth: 1,
                      borderColor: active ? c.ink : c.border,
                      backgroundColor: active ? c.ink : c.surface,
                      alignItems: "center",
                    }}
                  >
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: active ? "#fff" : c.ink, textAlign: "center" }}>{lvl}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Tage pro Woche */}
            <Text style={[styles.subLabel, { color: c.ink, marginTop: 8, marginBottom: 0 }]}>Trainingstage / Woche</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {[2, 3, 4, 5].map((d) => {
                const active = daysPerWeek === d;
                return (
                  <Pressable
                    key={d}
                    onPress={() => { tapFeedback(); setDaysPerWeek(d); }}
                    style={{
                      flex: 1,
                      paddingVertical: 10,
                      borderRadius: c.radius,
                      borderWidth: 1,
                      borderColor: active ? c.ink : c.border,
                      backgroundColor: active ? c.ink : c.surface,
                      alignItems: "center",
                    }}
                  >
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: active ? "#fff" : c.ink }}>{d}</Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 10, color: active ? "rgba(255,255,255,0.7)" : c.tertiary }}>Tage</Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
          <View style={[styles.sheetFooter, { borderTopColor: c.border, backgroundColor: c.background }]}>
            <Callout icon="cpu" text={`${GOAL_META[selectedGoalType].label} · ${selectedLevel} · ${daysPerWeek} Tage/Woche — Plan wird Score-gesteuert generiert.`} />
            <Pressable onPress={handleSaveGoal} style={[styles.inlineCta, { backgroundColor: c.ink, marginTop: 12 }]}>
              <Feather name="check" size={15} color="#fff" />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>Ziel speichern & Plan generieren</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

// ============================================================
// FUEL features
// ============================================================
// Feature Assignment Notes — strict tab responsibility for the Fuel pillar:
//
// Plan (future-oriented content only):
//   - LoopSuggestionCards (rendered by the parent tab, Fuel only) — MOVED from Messen:
//     proposes future shop/booking actions, not a recording action.
//   - PredictiveMealFrame — forward-looking 7-day adaptive fuel frame.
//   - MealPlanner — plans upcoming meals (day/week plans, shopping list).
//   - Supplement-Intelligenz — recommendations for what to take next.
//   - Chrono-Ernährung — recommended meal timing windows for today/tomorrow.
//   - Peri-Workout-Nutrition — what to eat around the next training session.
//
// Einblicke (explanatory & analytical content only, derived from existing data):
//   - Stoffwechsel-Fingerprint — MOVED from Plan: explains measured TDEE/energy
//     balance from logged history; analysis, not planning.
//   - Gut-Brain-Analyse (GutBrainInsightSection) — MOVED from Plan: correlates
//     fiber history with mood/focus; pure analysis.
//   - Food-to-Recovery — MOVED from Plan: explains how today's fuel signals
//     link to recovery; explanatory, not actionable planning.
//   - Score-Treiber — weakest Fuel metrics from the existing score breakdown.
//   - Makro- & Mikronährstoff-Trends — 14-day patterns from already-logged data.
//
// Messen / Track (recording actions + today's intake summaries only):
//   - Makro-Tracker, Foto/Barcode/Search-Logging, Standardmahlzeiten (favorites),
//     HydrationTracker, CaffeineTracker, SupplementTracker, GutHealthTracker,
//     WeightTracker — all log/record actions.
//   - Makro-Aufschlüsselung & Mikronährstoffe — today's intake summaries
//     (immediate feedback on what was just recorded).
//
// Bibliothek & Verlauf: unchanged. Verlauf keeps per-entry buildFuelExplanation
// context (historical context is allowed there).
function FuelFeatures({
  view,
  today,
  history,
  score,
}: {
  view: PillarView | "insights";
  today: DayMetrics;
  history: DayMetrics[];
  score: ScoreResult;
}) {
  const c = useColors();
  const { profile, periodizedPlan } = useFoodLoop();
  const metabolism = metabolismFingerprint(history, profile.primaryGoal);
  const fuelFrame = adaptiveFuelFrame(history, profile.primaryGoal);

  // --- forward-looking: 7-day fuel strip ---
  const [selectedOffset, setSelectedOffset] = useState(0);
  const DE_SHORT_DAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const weekFuelDays = Array.from({ length: 7 }, (_, offset) => {
    const isoDate = addDaysIso(today.date, offset);
    const shortLabel =
      offset === 0
        ? "Heute"
        : offset === 1
          ? "Morgen"
          : DE_SHORT_DAYS[new Date(`${isoDate}T00:00:00Z`).getUTCDay()];
    const planned = periodizedPlan ? plannedTrainingForDate(periodizedPlan, isoDate) : null;
    const frame =
      planned && planned.hasSession
        ? adaptiveFuelFrame(history, profile.primaryGoal, { plannedLoad: planned.load })
        : adaptiveFuelFrame(history, profile.primaryGoal);
    return { offset, isoDate, shortLabel, planned, frame };
  });
  const activeDay = weekFuelDays[selectedOffset] ?? weekFuelDays[0];
  const activeFrame = activeDay.frame;
  const activePlanDate = activeDay.isoDate;
  const micro = micronutrients(today);
  const supps = supplementIntelligence(today, micro);
  const chrono = chronoNutrition(today);
  const peri = periWorkout(today);
  const f2r = foodToRecovery(today);
  const plan = view === "plan";
  const insights = view === "insights";

  const weakPillar = (Object.keys(score.pillars) as PillarKey[]).sort(
    (a, b) => score.pillars[a].score - score.pillars[b].score,
  )[0];

  // Einblicke: score drivers + 14-day macro/micro trends — everything derived
  // from the existing score breakdown and already-logged history (no new data).
  const fuelMetricsByScore = [...score.pillars.fuel.metrics].sort((a, b) => a.score - b.score);
  const hist14 = history.slice(-14);
  const proteinSeries = hist14.map((d) => macroSplit(d).proteinG);
  const fiberSeries = hist14.map((d) => Math.round(d.fiber));
  const microLowSeries = hist14.map((d) => micronutrients(d).lowCount);

  return (
    <>
      {plan && (
      <>
      <PredictiveMealFrame
        frame={activeFrame}
        weekDays={weekFuelDays}
        selectedOffset={selectedOffset}
        onSelectOffset={setSelectedOffset}
      />

      <MealPlanner today={today} profile={profile} weakPillar={weakPillar} frame={activeFrame} planDate={activePlanDate} planDayLabel={activeDay.shortLabel} />

      <FeatureSection icon="package" title="Supplement-Intelligenz" summary={supps.length ? `${supps.length} priorisierte Empfehlungen.` : "Keine Lücken — keine Supplemente nötig."}>
        {supps.length ? (
          <View style={{ gap: 12 }}>
            {supps.map((s) => (
              <View key={s.name} style={[styles.protoRow, { borderColor: c.border }]}>
                <View style={{ flex: 1 }}>
                  <View style={styles.rowStart}>
                    <Text style={[styles.protoName, { color: c.ink }]}>{s.name}</Text>
                    <StatusPill label={s.evidence} tone={s.evidence === "Stark" ? "good" : "neutral"} />
                  </View>
                  <Text style={[styles.protoDetail, { color: c.secondary }]}>{s.reason}</Text>
                  <Text style={[styles.microLink, { color: c.tertiary }]}>{s.timing}</Text>
                </View>
              </View>
            ))}
            <Pressable
              onPress={() => { tapFeedback(); router.push("/(tabs)/shop" as any); }}
              style={({ pressed }) => [styles.scoreToCart, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.nextLabel, { color: withAlpha("#ffffff", 0.6) }]}>Score-to-Cart</Text>
                <Text style={[styles.nextText, { color: "#fff" }]}>Passende Produkte im Shop ansehen</Text>
              </View>
              <Feather name="shopping-bag" size={17} color="#fff" />
            </Pressable>
          </View>
        ) : (
          <Callout icon="check" text="Deine Nährstoffabdeckung ist solide — Supplemente aktuell nicht erforderlich." />
        )}
      </FeatureSection>

      <FeatureSection icon="clock" title="Chrono-Ernährung" summary={chrono.note}>
        <View style={{ gap: 8 }}>
          {chrono.meals.map((m) => (
            <View key={m.label} style={[styles.mealSlot, { borderColor: c.border }]}>
              <View style={{ flex: 1 }}>
                <View style={styles.rowStart}>
                  <Text style={[styles.zoneLabel, { color: c.ink }]}>{m.label}</Text>
                  <StatusPill label={m.status} tone={m.status === "optimal" ? "good" : m.status === "spät" ? "warn" : "neutral"} />
                </View>
                <Text style={[styles.protoDetail, { color: c.secondary }]}>{m.note}</Text>
              </View>
              <Text style={[styles.mealTime, { color: c.ink }]}>{m.time}</Text>
            </View>
          ))}
        </View>
      </FeatureSection>

      <FeatureSection icon="zap" title="Peri-Workout-Nutrition" summary={`Angepasst an ${peri.intensityLabel.toLowerCase()}.`}>
        <View style={{ gap: 10 }}>
          {peri.items.map((it) => (
            <View key={it.phase} style={[styles.zoneRow, { borderColor: c.border, alignItems: "flex-start" }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.zoneLabel, { color: c.ink }]}>{it.title}</Text>
                <Text style={[styles.protoDetail, { color: c.secondary }]}>{it.detail}</Text>
              </View>
            </View>
          ))}
        </View>
      </FeatureSection>
      </>
      )}

      {insights && (
      <>
      {/* Score-Treiber: weakest Fuel metrics straight from the existing score breakdown */}
      <FeatureSection
        icon="bar-chart-2"
        title="Score-Treiber"
        tag="ANALYSE"
        summary={
          fuelMetricsByScore.length
            ? `Größter Hebel aktuell: ${fuelMetricsByScore[0].label}.`
            : "Keine Fuel-Metriken verfügbar."
        }
        defaultOpen
      >
        <Text style={[styles.bodyText, { color: c.secondary }]}>
          Diese Metriken bestimmen deinen Fuel-Score heute — sortiert vom schwächsten zum stärksten Treiber. Der Score selbst wird hier nur erklärt, nie neu berechnet.
        </Text>
        <View style={{ gap: 12, marginTop: 4 }}>
          {fuelMetricsByScore.map((m) => (
            <View key={m.key}>
              <View style={styles.rowBetween}>
                <Text style={[styles.zoneLabel, { color: c.ink }]}>{m.label}</Text>
                <Text style={[styles.mealTime, { color: c.ink }]}>{m.displayValue}</Text>
              </View>
              <View style={{ marginTop: 6 }}>
                <ProgressBar value={m.score} color={c.ink} />
              </View>
              <Text style={[styles.captionText, { color: c.tertiary, marginTop: 4 }]}>{m.explanation}</Text>
            </View>
          ))}
        </View>
      </FeatureSection>

      {/* MOVED from Plan: analysis of measured TDEE/energy balance, not planning */}
      <FeatureSection
        icon="trending-down"
        title="Stoffwechsel-Fingerprint"
        tag={metabolism.status === "ok" ? metabolism.confidence.toUpperCase() : "SAMMELT"}
        summary={metabolism.note}
        featureKey="fuel_metabolism_fingerprint"
        defaultOpen
      >
        {metabolism.status === "ok" ? (
          <View style={{ gap: 14 }}>
            <Text style={[styles.bodyText, { color: c.secondary }]}>{metabolism.detail}</Text>
            <StatGrid
              items={[
                { label: "Tagesverbrauch (TDEE)", value: `${metabolism.tdee} kcal` },
                { label: "Ø Zufuhr", value: `${metabolism.avgIntake} kcal` },
                {
                  label: "Energiebilanz",
                  value: `${metabolism.dailyBalance > 0 ? "+" : ""}${metabolism.dailyBalance} kcal`,
                },
                {
                  label: "Gewichtstrend",
                  value: `${metabolism.weeklyRateKg > 0 ? "+" : ""}${metabolism.weeklyRateKg.toString().replace(".", ",")} kg/Wo`,
                },
              ]}
            />
            <View>
              <View style={styles.rowBetween}>
                <Text style={[styles.captionText, { color: c.tertiary }]}>
                  Gewicht · letzte {metabolism.windowDays} Tage
                </Text>
                <StatusPill
                  label={metabolism.trend}
                  tone={metabolism.trend === "stabil" ? "neutral" : "good"}
                />
              </View>
              <MetricCorridor data={metabolism.weightSeries} unit="kg" precision={1} />
            </View>
            <View style={[styles.protoRow, { borderColor: c.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.nextLabel, { color: c.tertiary }]}>
                  Empfohlene Zufuhr · {metabolism.goalLabel}
                </Text>
                <Text style={[styles.nextText, { color: c.ink }]}>
                  {metabolism.recommendedIntake} kcal / Tag
                </Text>
              </View>
            </View>
            {metabolism.adapted ? (
              <Callout
                icon="alert-triangle"
                text={`Metabolische Anpassung: dein Verbrauch ist im Defizit um ${Math.abs(metabolism.adaptationPct).toString().replace(".", ",")} % gesunken. Eine Diätpause oder ein Refeed-Tag kann ihn wieder anheben.`}
              />
            ) : (
              <Callout
                icon="check"
                text="Gemessen aus deiner echten Energiebilanz (Zufuhr − Gewichtstrend), nicht über eine Formel geschätzt."
              />
            )}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={[styles.bodyText, { color: c.secondary }]}>{metabolism.detail}</Text>
            <Callout
              icon="clock"
              text={`Noch ${Math.max(0, 14 - metabolism.daysAvailable)} Tage Gewichts- & Kalorienverlauf bis zur ersten Messung.`}
            />
          </View>
        )}
      </FeatureSection>

      {/* MOVED from Plan: fiber ↔ mood/focus correlation is pure analysis */}
      <GutBrainInsightSection history={history} />

      {/* MOVED from Plan: explains today's fuel→recovery link, not actionable planning */}
      <FeatureSection icon="moon" title="Food-to-Recovery" tag="VERKNÜPFT" summary={f2r.headline} defaultOpen>
        <Text style={[styles.bodyText, { color: c.secondary }]}>{f2r.detail}</Text>
        <View style={[styles.f2rRow, { borderColor: c.border }]}>
          {f2r.signals.map((s) => (
            <View key={s.label} style={styles.f2rSignal}>
              <StatusPill label={s.status === "gut" ? "gut" : s.status === "ok" ? "ok" : "achten"} tone={s.status === "gut" ? "good" : s.status === "ok" ? "neutral" : "warn"} />
              <Text style={[styles.f2rLabel, { color: c.secondary }]}>{s.label}</Text>
            </View>
          ))}
        </View>
      </FeatureSection>

      {/* Makro- & Mikronährstoff-Trends: 14-day patterns from already-logged data */}
      <FeatureSection
        icon="trending-up"
        title="Makro- & Mikronährstoff-Trends"
        tag="14 TAGE"
        summary={`Ø Protein ${Math.round(proteinSeries.reduce((s, v) => s + v, 0) / Math.max(1, proteinSeries.length))} g · Ø Ballaststoffe ${Math.round(fiberSeries.reduce((s, v) => s + v, 0) / Math.max(1, fiberSeries.length))} g pro Tag.`}
      >
        <Text style={[styles.bodyText, { color: c.secondary }]}>
          Muster aus deinen bereits geloggten Daten der letzten {hist14.length} Tage — keine neuen Messungen, nur dein Verlauf.
        </Text>
        <View style={{ gap: 14, marginTop: 4 }}>
          <View>
            <Text style={[styles.captionText, { color: c.tertiary }]}>Protein pro Tag</Text>
            <MetricCorridor data={proteinSeries} unit="g" />
          </View>
          <View>
            <Text style={[styles.captionText, { color: c.tertiary }]}>Ballaststoffe pro Tag</Text>
            <MetricCorridor data={fiberSeries} unit="g" />
          </View>
        </View>
        <Callout
          icon={microLowSeries[microLowSeries.length - 1] <= Math.min(...microLowSeries) ? "check" : "alert-triangle"}
          text={`Mikronährstoffe: heute ${micro.lowCount} niedrig abgedeckt (14-Tage-Spanne: ${Math.min(...microLowSeries)}–${Math.max(...microLowSeries)}). Details siehst du unter Messen → Mikronährstoffe.`}
        />
      </FeatureSection>
      </>
      )}
    </>
  );
}

// Photo-AI + barcode logging entry. Lives in the Fuel → Track "Foto-Logging"
// section and opens the existing PhotoFoodLogger (photo AI + integrated barcode
// toggle) and the standalone BarcodeScanner. Recognized items go through
// addFoodLog — exactly like FoodSearchAdd — so they flow into the Fuel log and
// the Biological Score. Degrades cleanly on web via the components' own
// fallbacks (no live viewfinder, manual entry / file picker instead).
function PhotoBarcodeLogger({
  renderTriggers,
}: {
  /**
   * Optional custom trigger UI (used by the redesigned Fuel Track tab). Gets
   * the photo/barcode openers so the modals + scan flow stay in one place.
   */
  renderTriggers?: (open: { openPhoto: () => void; openBarcode: () => void }) => React.ReactNode;
} = {}) {
  const c = useColors();
  const { addFoodLog, mealFavorites, saveMealFavorite, removeMealFavorite } = useFoodLoop();
  const { getToken } = useAuth();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoToken, setPhotoToken] = useState<string | null>(null);
  const [scanState, setScanState] = useState<"idle" | "looking" | "notfound" | "error">("idle");
  const [scanned, setScanned] = useState<ExternalFood | null>(null);

  const openPhotoLogger = useCallback(async () => {
    tapFeedback();
    const token = await getToken();
    setPhotoToken(token);
    setPhotoOpen(true);
  }, [getToken]);

  const handlePhotoLog = useCallback(
    (food: PhotoFood, photoUris: string[]) => {
      tapFeedback();
      addFoodLog({
        ...photoToFoodLog(food),
        photoUris: photoUris.length ? photoUris : undefined,
      });
    },
    [addFoodLog],
  );

  const logExternal = useCallback(
    (f: ExternalFood, source: "barcode" | "search" = "barcode", grams?: number) => {
      tapFeedback();
      addFoodLog(externalToFoodLog(f, source, grams));
    },
    [addFoodLog],
  );

  const handleScanned = useCallback(async (code: string) => {
    setScannerOpen(false);
    setScanState("looking");
    setScanned(null);
    const res = await lookupBarcode(code);
    if (res.status === "found") {
      setScanned(res.food);
      setScanState("idle");
    } else {
      setScanState(res.status === "not_found" ? "notfound" : "error");
    }
  }, []);

  const openBarcode = useCallback(() => {
    tapFeedback();
    setScanState("idle");
    setScannerOpen(true);
  }, []);

  return (
    <View style={{ gap: 10 }}>
      {renderTriggers ? (
        renderTriggers({ openPhoto: () => void openPhotoLogger(), openBarcode })
      ) : (
        <>
          <Pressable
            onPress={() => void openPhotoLogger()}
            style={({ pressed }) => [styles.photoCta, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
          >
            <View style={styles.photoCtaIcon}>
              <Feather name="camera" size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.photoCtaTitle}>Mahlzeit fotografieren</Text>
              <Text style={styles.photoCtaSub}>KI-Nährstoffschätzung aus mehreren Fotos</Text>
            </View>
            <Feather name="chevron-right" size={18} color="rgba(255,255,255,0.6)" />
          </Pressable>

          <Pressable
            onPress={openBarcode}
            style={({ pressed }) => [styles.placeholderBtn, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1, alignSelf: "flex-start" }]}
          >
            <Feather name="maximize" size={14} color={c.ink} />
            <Text style={[styles.placeholderText, { color: c.ink }]}>Barcode scannen</Text>
          </Pressable>
        </>
      )}

      {scanState === "looking" ? <Callout icon="search" text="Produkt wird gesucht…" /> : null}
      {scanState === "notfound" ? <Callout icon="info" text="Produkt nicht in der Datenbank gefunden. Versuche die Textsuche unter „Lebensmittel suchen“." /> : null}
      {scanState === "error" ? (
        <ErrorState
          compact
          title="Barcode-Suche fehlgeschlagen"
          message="Server nicht erreichbar. Bitte Verbindung prüfen."
          retryLabel="Erneut scannen"
          onRetry={() => {
            setScanState("idle");
            setScannerOpen(true);
          }}
        />
      ) : null}

      {scanned ? (
        <View style={{ marginTop: 2, gap: 6 }}>
          <Text style={[styles.scanLabel, { color: c.tertiary }]}>GESCANNTES PRODUKT</Text>
          <ExternalFoodRow
            food={scanned}
            onAdd={() => { logExternal(scanned, "barcode"); setScanned(null); }}
            starred={mealFavorites.some(
              (fav) => fav.foods.length === 1 && fav.foods[0].name === scanned.name,
            )}
            onStar={() => {
              tapFeedback();
              const alreadySaved = mealFavorites.find(
                (fav) => fav.foods.length === 1 && fav.foods[0].name === scanned.name,
              );
              if (alreadySaved) {
                removeMealFavorite(alreadySaved.id);
              } else {
                saveMealFavorite({
                  name: scanned.name,
                  mealType: "Snack",
                  foods: [{
                    name: scanned.name,
                    servings: 1,
                    protein: scanned.protein,
                    carbs: scanned.carbs,
                    fat: scanned.fat,
                    fiber: scanned.fiber,
                    calories: scanned.calories,
                  }],
                });
              }
            }}
          />
        </View>
      ) : null}

      <Modal
        visible={scannerOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setScannerOpen(false)}
      >
        <BarcodeScanner
          onClose={() => setScannerOpen(false)}
          onScanned={(code) => { void handleScanned(code); }}
        />
      </Modal>

      <Modal
        visible={photoOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setPhotoOpen(false)}
      >
        <PhotoFoodLogger
          onClose={() => setPhotoOpen(false)}
          onLog={handlePhotoLog}
          onLogBarcode={(food, grams) => logExternal(food, "barcode", grams)}
          authToken={photoToken}
        />
      </Modal>
    </View>
  );
}

// Text search of the internal FOOD_LIBRARY (foodProvider) plus real external
// foods (Open Food Facts + USDA) via the server proxy. Camera & barcode entry
// live in the "Foto-Logging" section (PhotoBarcodeLogger) — not here — so there
// is exactly one obvious camera entry point.
function FoodSearchAdd({ defaultOpen = false }: { defaultOpen?: boolean } = {}) {
  const c = useColors();
  const { addFoodLog, foodLogs, today, mealFavorites, saveMealFavorite, removeMealFavorite } = useFoodLoop();
  const [search, setSearch] = useState("");
  const [external, setExternal] = useState<ExternalFood[]>([]);
  const [extLoading, setExtLoading] = useState(false);
  const [extError, setExtError] = useState(false);
  const [lastSearch, setLastSearch] = useState("");
  const [tweakFav, setTweakFav] = useState<MealFavorite | null>(null);

  const internalResults = search.trim().length
    ? foodProvider.list({ search }).slice(0, 6)
    : foodProvider.list({}).slice(0, 6);
  const loggedToday = foodLogs.filter((f) => f.date === today.date);

  // Debounced external search through the server proxy.
  const runExternalSearch = useCallback((q: string) => {
    setExtLoading(true);
    setExtError(false);
    const ctrl = new AbortController();
    const handle = setTimeout(() => {
      searchExternalFoods(q, ctrl.signal).then((items) => {
        setExternal(items);
        setExtLoading(false);
      }).catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setExtLoading(false);
        setExtError(true);
      });
    }, 450);
    return () => {
      clearTimeout(handle);
      ctrl.abort();
    };
  }, []);

  useEffect(() => {
    const q = search.trim();
    setLastSearch(q);
    if (q.length < 2) {
      setExternal([]);
      setExtLoading(false);
      setExtError(false);
      return;
    }
    return runExternalSearch(q);
  }, [search, runExternalSearch]);

  const logExternal = useCallback(
    (f: ExternalFood, source: "barcode" | "search" = "search") => {
      tapFeedback();
      addFoodLog(externalToFoodLog(f, source));
    },
    [addFoodLog],
  );

  return (
    <>
    <FeatureSection
      icon="search"
      title="Lebensmittel suchen"
      tag="LIVE-DATENBANK"
      summary="Echte Produkte & Lebensmittel per Textsuche finden — mit korrekten Makros."
      defaultOpen={defaultOpen}
    >
      {/* ── Meine Favoriten ── */}
      {mealFavorites.length > 0 && (
        <View style={{ marginBottom: 12 }}>
          <Text style={[styles.scanLabel, { color: c.tertiary, marginBottom: 8 }]}>MEINE FAVORITEN</Text>
          <View style={{ gap: 6 }}>
            {mealFavorites.map((fav) => {
              const totals = fav.foods.reduce(
                (s, f) => ({ protein: s.protein + f.protein * f.servings, calories: s.calories + f.calories * f.servings }),
                { protein: 0, calories: 0 },
              );
              return (
                <View key={fav.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
                  <Pressable
                    onPress={() => { tapFeedback(); setTweakFav(fav); }}
                    style={{ flex: 1 }}
                    hitSlop={4}
                  >
                    <Text style={[styles.loggedName, { color: c.ink }]}>{fav.name}</Text>
                    <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
                      {fav.mealType} · {Math.round(totals.protein)}g P · {Math.round(totals.calories)} kcal
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => { tapFeedback(); removeMealFavorite(fav.id); }}
                    hitSlop={8}
                    accessibilityLabel={`${fav.name} aus Favoriten entfernen`}
                  >
                    <Feather name="star" size={18} color={c.ink} />
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
      )}

      <Text style={[styles.bodyText, { color: c.secondary }]}>
        Tippe ein Lebensmittel ein, um es in der Live-Datenbank zu finden. Kamera & Barcode-Scan findest du oben unter „Foto-Logging“.
      </Text>

      <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Feather name="search" size={16} color={c.tertiary} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="z. B. Skyr, Haferflocken, Lachs…"
          placeholderTextColor={c.tertiary}
          style={[styles.searchInput, { color: c.ink }]}
        />
      </View>

      {extError ? (
        <ErrorState
          compact
          title="Lebensmittel-Datenbank nicht erreichbar"
          message="Server nicht erreichbar. Bitte Verbindung prüfen."
          retryLabel="Erneut suchen"
          onRetry={() => {
            if (lastSearch.length >= 2) runExternalSearch(lastSearch);
          }}
        />
      ) : null}

      <View style={{ gap: 8, marginTop: 8 }}>
        {internalResults.map((f) => {
          const isGutFood = f.goalTags.some((t) => GUT_RELEVANT_TAGS.includes(t));
          return (
          <View key={f.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={[styles.loggedName, { color: c.ink }]}>{f.name}</Text>
                {isGutFood && (
                  <View style={{ backgroundColor: c.ink, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 }}>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 9, color: "#fff" }}>DARM</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
                {f.servingLabel} · {f.protein}g P · {f.fiber}g Ballast. · {f.calories} kcal
              </Text>
            </View>
            <Pressable
              onPress={() => {
                tapFeedback();
                const alreadySaved = mealFavorites.some(
                  (fav) => fav.foods.length === 1 && fav.foods[0].foodItemId === f.id,
                );
                if (alreadySaved) {
                  const saved = mealFavorites.find(
                    (fav) => fav.foods.length === 1 && fav.foods[0].foodItemId === f.id,
                  );
                  if (saved) removeMealFavorite(saved.id);
                } else {
                  saveMealFavorite({
                    name: f.name,
                    mealType: "Snack",
                    foods: [{ foodItemId: f.id, name: f.name, servings: 1,
                      protein: f.protein, carbs: f.carbs, fat: f.fat,
                      fiber: f.fiber, calories: f.calories }],
                  });
                }
              }}
              hitSlop={8}
              style={{ paddingHorizontal: 6 }}
              accessibilityLabel="Favorit speichern / entfernen"
            >
              <Feather
                name="star"
                size={15}
                color={mealFavorites.some(
                  (fav) => fav.foods.length === 1 && fav.foods[0].foodItemId === f.id,
                ) ? c.ink : c.tertiary}
              />
            </Pressable>
            <Pressable
              onPress={() => {
                tapFeedback();
                addFoodLog({
                  foodItemId: f.id,
                  name: f.name,
                  mealType: "Snack",
                  servings: 1,
                  protein: f.protein,
                  carbs: f.carbs,
                  fat: f.fat,
                  fiber: f.fiber,
                  calories: f.calories,
                  source: "library",
                });
              }}
              hitSlop={8}
              style={({ pressed }) => [styles.addPill, { backgroundColor: c.ink, opacity: pressed ? 0.8 : 1 }]}
            >
              <Feather name="plus" size={13} color="#fff" />
            </Pressable>
          </View>
        );
        })}
      </View>

      {extLoading ? (
        <View style={{ gap: 8, marginTop: 12 }}>
          <Skeleton width="55%" height={11} />
          {Array.from({ length: 3 }).map((_, i) => (
            <View
              key={i}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingVertical: 6,
              }}
            >
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton width="65%" height={13} />
                <Skeleton width="45%" height={10} />
              </View>
              <Skeleton width={48} height={28} radius={8} />
            </View>
          ))}
        </View>
      ) : external.length ? (
        <View style={{ gap: 8, marginTop: 12 }}>
          <Text style={[styles.scanLabel, { color: c.tertiary }]}>AUS LEBENSMITTEL-DATENBANK</Text>
          {external.map((f) => (
            <ExternalFoodRow
              key={f.id}
              food={f}
              withPortionControls
              onAddScaled={(scaledFood, g) => {
                tapFeedback();
                addFoodLog(externalToFoodLog(scaledFood, "search", g));
              }}
              starred={mealFavorites.some(
                (fav) => fav.foods.length === 1 && fav.foods[0].name === f.name,
              )}
              onStar={() => {
                tapFeedback();
                const alreadySaved = mealFavorites.find(
                  (fav) => fav.foods.length === 1 && fav.foods[0].name === f.name,
                );
                if (alreadySaved) {
                  removeMealFavorite(alreadySaved.id);
                } else {
                  saveMealFavorite({
                    name: f.name,
                    mealType: "Snack",
                    foods: [{
                      name: f.name,
                      servings: 1,
                      protein: f.protein,
                      carbs: f.carbs,
                      fat: f.fat,
                      fiber: f.fiber,
                      calories: f.calories,
                    }],
                  });
                }
              }}
            />
          ))}
        </View>
      ) : null}

      {loggedToday.length > 0 && (
        <View style={{ marginTop: 8, gap: 6 }}>
          <Text style={[styles.scanLabel, { color: c.tertiary, marginBottom: 2 }]}>HEUTE GELOGGT</Text>
          {loggedToday.map((f) => {
            const isSingleFavSaved = mealFavorites.some(
              (fav) => fav.foods.length === 1 && fav.foods[0].foodItemId === f.foodItemId && fav.foods[0].name === f.name,
            );
            return (
              <View key={f.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.loggedName, { color: c.ink }]} numberOfLines={1}>{f.name}</Text>
                  <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
                    {f.mealType} · {f.protein}g P · {f.calories} kcal
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    tapFeedback();
                    if (isSingleFavSaved) {
                      const saved = mealFavorites.find(
                        (fav) => fav.foods.length === 1 && fav.foods[0].foodItemId === f.foodItemId && fav.foods[0].name === f.name,
                      );
                      if (saved) removeMealFavorite(saved.id);
                    } else {
                      saveMealFavorite({
                        name: f.name,
                        mealType: f.mealType,
                        foods: [{
                          foodItemId: f.foodItemId,
                          name: f.name,
                          servings: f.servings,
                          protein: f.protein,
                          carbs: f.carbs,
                          fat: f.fat,
                          fiber: f.fiber,
                          calories: f.calories,
                        }],
                      });
                    }
                  }}
                  hitSlop={8}
                  accessibilityLabel={isSingleFavSaved ? "Aus Favoriten entfernen" : "Als Favorit speichern"}
                  style={{ paddingHorizontal: 6 }}
                >
                  <Feather name="star" size={16} color={isSingleFavSaved ? c.ink : c.tertiary} />
                </Pressable>
              </View>
            );
          })}
          <Callout icon="zap" text={`${loggedToday.length} Lebensmittel heute geloggt · +${loggedToday.reduce((s, f) => s + f.protein, 0)}g Protein — im Score verrechnet.`} />
        </View>
      )}
    </FeatureSection>
    <FavoriteTweakSheet
      visible={tweakFav !== null}
      favorite={tweakFav}
      onClose={() => setTweakFav(null)}
    />
    </>
  );
}

// Gram bounds for search-result portion controls (mirrors the barcode flow).
const SEARCH_MIN_G = 1;
const SEARCH_MAX_G = 2000;

/**
 * A single real food/product result row (external source).
 *
 * Simple variant (default): compact row with source + Nutri-Score badge and
 * an add button — used for barcode scan results.
 *
 * Full variant (withPortionControls=true): shows the product photo, a permanent
 * "Werte pro 100 g" badge, gram-scaled macros, and the same three-way
 * Portion / Gramm / Stück controls as the barcode review card. Logging always
 * stores absolute grams + computed macros — never a raw multiplier.
 */
function ExternalFoodRow({
  food,
  onAdd,
  onAddScaled,
  starred = false,
  onStar,
  withPortionControls = false,
}: {
  food: ExternalFood;
  onAdd?: () => void;
  /** Called instead of onAdd when withPortionControls=true. */
  onAddScaled?: (food: ExternalFood, grams: number) => void;
  starred?: boolean;
  onStar?: () => void;
  withPortionControls?: boolean;
}) {
  const c = useColors();

  // Portion-control state — only active when withPortionControls is true.
  const [grams, setGramsRaw] = useState(100);
  const [portionMode, setPortionMode] = useState<"multiplier" | "gram" | "quickselect">("multiplier");
  const [gramInput, setGramInput] = useState("100");
  const [imageError, setImageError] = useState(false);
  const [logged, setLogged] = useState(false);

  const commitGrams = (g: number) => {
    const clamped = Math.min(SEARCH_MAX_G, Math.max(SEARCH_MIN_G, Math.round(g)));
    setGramsRaw(clamped);
    setGramInput(String(clamped));
  };

  const units = food.servingUnits ?? [];
  const hasUnits = units.length > 0;
  const showImage = withPortionControls && !!food.imageUrl && !imageError;
  const scaled = scaleExternalFood(food, grams / 100);

  if (withPortionControls) {
    const tabs: { key: "multiplier" | "gram" | "quickselect"; label: string }[] = [
      { key: "multiplier", label: "Portion" },
      { key: "gram", label: "Gramm" },
      ...(hasUnits ? [{ key: "quickselect" as const, label: "Stück" }] : []),
    ];

    return (
      <View style={[styles.extCard, { backgroundColor: c.surfaceSunken, borderColor: c.border, opacity: logged ? 0.6 : 1 }]}>
        {/* Top row: image + info + log button */}
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
          {showImage ? (
            <Image
              source={{ uri: food.imageUrl }}
              onError={() => setImageError(true)}
              style={[styles.extThumb, { borderColor: c.border, backgroundColor: c.surface }]}
              resizeMode="cover"
            />
          ) : null}
          <View style={{ flex: 1 }}>
            <Text style={[styles.loggedName, { color: c.ink }]} numberOfLines={2}>
              {food.name}{food.brand ? ` · ${food.brand}` : ""}
            </Text>
            <View style={[styles.extBadgeRow, { marginTop: 4 }]}>
              <View style={[styles.extBadge, { borderColor: c.border }]}>
                <Text style={[styles.extBadgeText, { color: c.tertiary }]}>Werte pro 100 g</Text>
              </View>
              {food.nutriScore ? (
                <View style={[styles.extBadge, { borderColor: c.border }]}>
                  <Text style={[styles.extBadgeText, { color: c.tertiary }]}>
                    Nutri-Score {food.nutriScore.toUpperCase()}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.loggedMacros, { color: c.tertiary, marginTop: 4 }]}>
              {scaled.calories} kcal · {scaled.protein}g P · {scaled.carbs}g K · {scaled.fat}g F
              {scaled.fiber > 0 ? ` · ${scaled.fiber}g Ballast.` : ""}
            </Text>
            <Text style={[styles.loggedMacros, { color: c.secondary, marginTop: 1 }]}>
              für {grams} g
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {onStar && !logged ? (
              <Pressable
                onPress={() => { tapFeedback(); onStar(); }}
                hitSlop={8}
                accessibilityLabel={starred ? "Aus Favoriten entfernen" : "Als Favorit speichern"}
              >
                <Feather name="star" size={16} color={starred ? c.ink : c.tertiary} />
              </Pressable>
            ) : null}
            {logged ? (
              <View style={[styles.addPill, { backgroundColor: c.ink }]}>
                <Feather name="check" size={13} color="#fff" />
              </View>
            ) : (
              <Pressable
                onPress={() => {
                  tapFeedback();
                  onAddScaled?.(scaled, grams);
                  setLogged(true);
                }}
                hitSlop={8}
                style={({ pressed }) => [styles.addPill, { backgroundColor: c.ink, opacity: pressed ? 0.8 : 1 }]}
                accessibilityRole="button"
                accessibilityLabel="Lebensmittel hinzufügen"
              >
                <Feather name="plus" size={13} color="#fff" />
              </Pressable>
            )}
          </View>
        </View>

        {/* Portion controls (hidden once logged) */}
        {!logged && (
          <View style={[styles.extPortionWrap, { borderTopColor: c.border }]}>
            {/* Mode tabs */}
            <View style={[styles.extSegRow, { borderColor: c.border }]}>
              {tabs.map((t) => {
                const active = portionMode === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => { tapFeedback(); setPortionMode(t.key); }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.extSeg, active && { backgroundColor: c.ink }]}
                  >
                    <Text style={[styles.extSegText, { color: active ? "#fff" : c.secondary }]}>
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Quick-select chips (Stück) */}
            {portionMode === "quickselect" && hasUnits ? (
              <View style={styles.extChipRow}>
                {units.map((u) => {
                  const active = grams === u.grams;
                  return (
                    <Pressable
                      key={u.label}
                      onPress={() => { tapFeedback(); commitGrams(u.grams); }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.extChip,
                        {
                          borderColor: active ? c.ink : c.border,
                          backgroundColor: active ? c.ink : "transparent",
                        },
                      ]}
                    >
                      <Text style={[styles.extChipText, { color: active ? "#fff" : c.ink }]}>{u.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : portionMode === "gram" ? (
              /* Gram input stepper */
              <View style={styles.extStepper}>
                <Pressable
                  onPress={() => { tapFeedback(); commitGrams(grams - 10); }}
                  disabled={grams <= SEARCH_MIN_G}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.extStepBtn,
                    { borderColor: c.border, opacity: grams <= SEARCH_MIN_G ? 0.35 : pressed ? 0.6 : 1 },
                  ]}
                >
                  <Feather name="minus" size={16} color={c.ink} />
                </Pressable>
                <View style={[styles.extGramBox, { borderColor: c.border }]}>
                  <TextInput
                    value={gramInput}
                    onChangeText={(t) => {
                      const cleaned = t.replace(/[^\d]/g, "").slice(0, 4);
                      setGramInput(cleaned);
                      const n = parseInt(cleaned, 10);
                      if (Number.isFinite(n) && n >= SEARCH_MIN_G) setGramsRaw(Math.min(SEARCH_MAX_G, n));
                    }}
                    onBlur={() => {
                      const n = parseInt(gramInput, 10);
                      if (!Number.isFinite(n) || n < SEARCH_MIN_G) setGramInput(String(grams));
                      else commitGrams(n);
                    }}
                    keyboardType="number-pad"
                    style={[styles.extGramInput, { color: c.ink }]}
                    returnKeyType="done"
                    maxLength={4}
                    accessibilityLabel="Gramm eingeben"
                  />
                  <Text style={[styles.extGramUnit, { color: c.tertiary }]}>g</Text>
                </View>
                <Pressable
                  onPress={() => { tapFeedback(); commitGrams(grams + 10); }}
                  disabled={grams >= SEARCH_MAX_G}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.extStepBtn,
                    { borderColor: c.border, opacity: grams >= SEARCH_MAX_G ? 0.35 : pressed ? 0.6 : 1 },
                  ]}
                >
                  <Feather name="plus" size={16} color={c.ink} />
                </Pressable>
              </View>
            ) : (
              /* Multiplier stepper (default) */
              <View style={styles.extStepper}>
                <Pressable
                  onPress={() => {
                    tapFeedback();
                    const next = Math.max(0.25, Math.round((grams / 100 - 0.25) * 100) / 100);
                    commitGrams(next * 100);
                  }}
                  disabled={grams <= 25}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.extStepBtn,
                    { borderColor: c.border, opacity: grams <= 25 ? 0.35 : pressed ? 0.6 : 1 },
                  ]}
                >
                  <Feather name="minus" size={16} color={c.ink} />
                </Pressable>
                <Text style={[styles.extStepValue, { color: c.ink }]}>
                  {(grams / 100).toFixed(2).replace(/\.?0+$/, "")}×
                </Text>
                <Pressable
                  onPress={() => {
                    tapFeedback();
                    const next = Math.min(10, Math.round((grams / 100 + 0.25) * 100) / 100);
                    commitGrams(next * 100);
                  }}
                  disabled={grams >= 1000}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.extStepBtn,
                    { borderColor: c.border, opacity: grams >= 1000 ? 0.35 : pressed ? 0.6 : 1 },
                  ]}
                >
                  <Feather name="plus" size={16} color={c.ink} />
                </Pressable>
              </View>
            )}
          </View>
        )}
      </View>
    );
  }

  // ── Simple row variant (barcode scan result, etc.) ────────────────────────
  return (
    <View style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.loggedName, { color: c.ink }]} numberOfLines={1}>
          {food.name}{food.brand ? ` · ${food.brand}` : ""}
        </Text>
        <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
          {food.servingLabel} · {food.protein}g P · {food.fiber}g Ballast. · {food.calories} kcal
        </Text>
        <View style={styles.extBadgeRow}>
          <View style={[styles.extBadge, { borderColor: c.border }]}>
            <Text style={[styles.extBadgeText, { color: c.tertiary }]}>{sourceLabel(food.source)}</Text>
          </View>
          {food.nutriScore ? (
            <View style={[styles.extBadge, { borderColor: c.border }]}>
              <Text style={[styles.extBadgeText, { color: c.tertiary }]}>
                Nutri-Score {food.nutriScore.toUpperCase()}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      {onStar ? (
        <Pressable
          onPress={() => { tapFeedback(); onStar(); }}
          hitSlop={8}
          style={{ paddingHorizontal: 6 }}
          accessibilityLabel={starred ? "Aus Favoriten entfernen" : "Als Favorit speichern"}
        >
          <Feather name="star" size={16} color={starred ? c.ink : c.tertiary} />
        </Pressable>
      ) : null}
      <Pressable
        onPress={() => { tapFeedback(); onAdd?.(); }}
        hitSlop={8}
        style={({ pressed }) => [styles.addPill, { backgroundColor: c.ink, opacity: pressed ? 0.8 : 1 }]}
        accessibilityRole="button"
        accessibilityLabel="Lebensmittel hinzufügen"
      >
        <Feather name="plus" size={13} color="#fff" />
      </Pressable>
    </View>
  );
}

const HYDRATION_STEPS = [
  { label: "Glas (0,25 L)", amount: 0.25 },
  { label: "Flasche (0,5 L)", amount: 0.5 },
];

function WeightTracker({ today }: { today: DayMetrics }) {
  const c = useColors();
  const { weightLogs, logWeight, removeWeightLog } = useFoodLoop();
  const [input, setInput] = useState("");
  const todayLog = weightLogs.find((w) => w.date === today.date);
  const recentLogs = weightLogs
    .filter((w) => w.date !== today.date)
    .sort((a, b) => b.at - a.at)
    .slice(0, 5);

  const displayKg = todayLog?.kg ?? today.weightKg;
  const summary = displayKg != null
    ? `${displayKg.toFixed(1)} kg heute` + (todayLog ? " · eingetragen" : " · aus Messung")
    : "Noch kein Wert für heute";

  const handleSave = () => {
    const val = parseFloat(input.replace(",", "."));
    if (!isNaN(val) && val > 20 && val < 300) {
      tapFeedback();
      logWeight(Math.round(val * 10) / 10);
      setInput("");
    }
  };

  return (
    <FeatureSection
      icon="trending-up"
      title="Körpergewicht"
      tag="STOFFWECHSEL"
      summary={summary}
      defaultOpen
    >
      <Text style={[styles.bodyText, { color: c.secondary }]}>
        Tägliches Gewicht fließt in den Stoffwechsel-Fingerprint (TDEE aus Energiebilanz). Mindestens 14 Einträge aktivieren die vollständige Analyse.
      </Text>

      {todayLog ? (
        <View style={[styles.loggedRow, { backgroundColor: c.surfaceSunken, marginBottom: 8 }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.loggedName, { color: c.ink }]}>{todayLog.kg.toFixed(1)} kg</Text>
            <Text style={[styles.loggedMacros, { color: c.tertiary }]}>Heute eingetragen</Text>
          </View>
          <Pressable
            onPress={() => { tapFeedback(); removeWeightLog(todayLog.id); }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Gewichtseintrag entfernen"
          >
            <Feather name="x" size={17} color={c.tertiary} />
          </Pressable>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", gap: 8, alignItems: "center", marginTop: 4 }}>
        <TextInput
          style={[
            styles.weightInput,
            { borderColor: c.borderStrong, color: c.ink, backgroundColor: c.surface, flex: 1 },
          ]}
          placeholder={displayKg != null ? `${displayKg.toFixed(1)}` : "z.B. 72,5"}
          placeholderTextColor={c.tertiary}
          keyboardType="decimal-pad"
          value={input}
          onChangeText={setInput}
          onSubmitEditing={handleSave}
          returnKeyType="done"
          accessibilityLabel="Gewicht in Kilogramm eingeben"
        />
        <Text style={[styles.bodyText, { color: c.secondary }]}>kg</Text>
        <Pressable
          onPress={handleSave}
          style={({ pressed }) => [
            styles.weightSaveBtn,
            { backgroundColor: c.ink, opacity: pressed ? 0.7 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Gewicht speichern"
        >
          <Text style={[styles.mealChipText, { color: c.surface }]}>Speichern</Text>
        </Pressable>
      </View>

      {recentLogs.length > 0 && (
        <View style={{ marginTop: 10, gap: 4 }}>
          <Text style={[styles.captionText, { color: c.tertiary, marginBottom: 2 }]}>Letzte Einträge</Text>
          {recentLogs.map((w) => (
            <View key={w.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
              <Text style={[styles.loggedName, { color: c.secondary, flex: 1 }]}>{w.date}</Text>
              <Text style={[styles.loggedName, { color: c.ink }]}>{w.kg.toFixed(1)} kg</Text>
              <Pressable onPress={() => { tapFeedback(); removeWeightLog(w.id); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="Eintrag entfernen">
                <Feather name="x" size={15} color={c.tertiary} style={{ marginLeft: 10 }} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </FeatureSection>
  );
}

function HydrationTracker({ today }: { today: DayMetrics }) {
  const c = useColors();
  const { fuelIntakes, addFuelIntake, removeFuelIntake, healthProfile } = useFoodLoop();
  const todays = fuelIntakes.filter((i) => i.date === today.date && i.kind === "hydration");
  const waterGoalL = healthProfile.nutrition.waterGoalL > 0 ? healthProfile.nutrition.waterGoalL : 2.5;
  const pct = Math.min(100, Math.round((today.hydration / waterGoalL) * 100));

  return (
    <FeatureSection
      icon="droplet"
      title="Hydration"
      tag="LIVE"
      summary={`${today.hydration.toFixed(1)} / ${waterGoalL.toFixed(1).replace(".", ",")} L · ${pct}%`}
    >
      <View style={{ marginBottom: 12 }}>
        <ProgressBar value={pct} color={c.g1} />
      </View>
      <View style={styles.mealChips}>
        {HYDRATION_STEPS.map((s) => (
          <Pressable
            key={s.label}
            onPress={() => { tapFeedback(); addFuelIntake({ kind: "hydration", label: s.label, amount: s.amount }); }}
            style={({ pressed }) => [styles.mealChip, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 }]}
          >
            <Feather name="plus" size={13} color={c.ink} />
            <Text style={[styles.mealChipText, { color: c.ink }]}>{s.label}</Text>
          </Pressable>
        ))}
      </View>
      {todays.length ? (
        <View style={{ gap: 6, marginTop: 4 }}>
          {todays.map((i) => (
            <View key={i.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
              <Text style={[styles.loggedName, { color: c.ink, flex: 1 }]}>{i.label}</Text>
              <Pressable onPress={() => { tapFeedback(); removeFuelIntake(i.id); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${i.label} entfernen`}>
                <Feather name="x" size={17} color={c.tertiary} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </FeatureSection>
  );
}

const CAFFEINE_SOURCES = [
  { label: "Kaffee", mg: 95 },
  { label: "Espresso", mg: 63 },
  { label: "Grüntee", mg: 30 },
];

function CaffeineTracker({ today, recoverScore }: { today: DayMetrics; recoverScore: number }) {
  const c = useColors();
  const { fuelIntakes, addFuelIntake, removeFuelIntake } = useFoodLoop();
  const todays = fuelIntakes.filter((i) => i.date === today.date && i.kind === "caffeine");
  const totalMg = todays.reduce((s, i) => s + i.amount, 0);
  const caf = caffeineModel(today, recoverScore);

  return (
    <FeatureSection
      icon="coffee"
      title="Koffein"
      tag="RECOVER-LINK"
      summary={`${totalMg} mg heute · Cutoff ${caf.cutoff} Uhr`}
    >
      <Text style={[styles.bodyText, { color: c.secondary }]}>{caf.note}</Text>
      <View style={styles.mealChips}>
        {CAFFEINE_SOURCES.map((s) => (
          <Pressable
            key={s.label}
            onPress={() => { tapFeedback(); addFuelIntake({ kind: "caffeine", label: s.label, amount: s.mg }); }}
            style={({ pressed }) => [styles.mealChip, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 }]}
          >
            <Feather name="plus" size={13} color={c.ink} />
            <Text style={[styles.mealChipText, { color: c.ink }]}>{s.label} · {s.mg} mg</Text>
          </Pressable>
        ))}
      </View>
      {todays.length ? (
        <View style={{ gap: 6, marginTop: 4 }}>
          {todays.map((i) => (
            <View key={i.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
              <Text style={[styles.loggedName, { color: c.ink, flex: 1 }]}>{i.label} · {i.amount} mg</Text>
              <Pressable onPress={() => { tapFeedback(); removeFuelIntake(i.id); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${i.label} entfernen`}>
                <Feather name="x" size={17} color={c.tertiary} />
              </Pressable>
            </View>
          ))}
          <Callout icon="moon" text={`Koffein wirkt auf Recover, nicht direkt auf den Fuel-Score. Letzte Tasse bis ${caf.cutoff} Uhr für ungestörten Tiefschlaf.`} />
        </View>
      ) : null}
    </FeatureSection>
  );
}

function SupplementTracker({
  today,
  supps,
}: {
  today: DayMetrics;
  supps: { name: string; timing: string }[];
}) {
  const c = useColors();
  const { fuelIntakes, addFuelIntake, removeFuelIntake } = useFoodLoop();
  const todays = fuelIntakes.filter((i) => i.date === today.date && i.kind === "supplement");
  const stack = supps.length
    ? supps.map((s) => s.name)
    : ["Vitamin D3 + K2", "Omega-3", "Magnesium"];
  const perItem = Math.round((1 / stack.length) * 100) / 100;
  const takenNames = new Set(todays.map((i) => i.label));
  const pct = Math.min(100, Math.round(today.supplementAdherence * 100));

  return (
    <FeatureSection
      icon="check-circle"
      title="Supplement-Protokoll"
      tag="LIVE"
      summary={`${takenNames.size}/${stack.length} genommen · Adhärenz ${pct}%`}
    >
      <View style={{ marginBottom: 12 }}>
        <ProgressBar value={pct} color={c.g1} />
      </View>
      <View style={{ gap: 8 }}>
        {stack.map((name) => {
          const taken = takenNames.has(name);
          const entry = todays.find((i) => i.label === name);
          return (
            <Pressable
              key={name}
              onPress={() => {
                tapFeedback();
                if (taken && entry) removeFuelIntake(entry.id);
                else addFuelIntake({ kind: "supplement", label: name, amount: perItem });
              }}
              style={({ pressed }) => [styles.suppRow, { borderColor: taken ? c.ink : c.border, backgroundColor: taken ? c.surfaceSunken : "transparent", opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={[styles.checkbox, { borderColor: taken ? c.ink : c.borderStrong, backgroundColor: taken ? c.ink : "transparent" }]}>
                {taken ? <Feather name="check" size={12} color="#fff" /> : null}
              </View>
              <Text style={[styles.suppName, { color: c.ink }]}>{name}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.captionText, { color: c.tertiary }]}>Abhaken erhöht die Supplement-Adhärenz und damit den Fuel-Score live.</Text>
    </FeatureSection>
  );
}

function GutHealthTracker({ today }: { today: DayMetrics }) {
  const c = useColors();
  const { fuelIntakes, addFuelIntake, removeFuelIntake } = useFoodLoop();
  const todayIntakes = fuelIntakes.filter(
    (i) => i.date === today.date && (i.kind === "fermented" || i.kind === "prebiotic"),
  );
  const gut = gutHealthDeepDive(today, fuelIntakes.filter((i) => i.date === today.date));

  return (
    <FeatureSection
      icon="activity"
      title="Darmgesundheit"
      tag="GUT-BRAIN"
      summary={gut.summary}
      defaultOpen
    >
      <Text style={[styles.bodyText, { color: c.secondary }]}>
        Ballaststoffe, fermentierte Lebensmittel und Präbiotika fördern die Gut-Brain-Achse.
        Geloggte Einträge erhöhen deinen Ballaststoff-Score live.
      </Text>

      {/* Coverage indicators */}
      <View style={{ gap: 10, marginTop: 4 }}>
        <View>
          <View style={styles.rowBetween}>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
              Ballaststoffe
            </Text>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>
              {gut.fiberG} / 30 g
            </Text>
          </View>
          <View style={{ marginTop: 4 }}>
            <ProgressBar value={Math.min(gut.fiberPct, 100)} color={c.g1} />
          </View>
        </View>

        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={[styles.gutPill, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, textAlign: "center" }}>
              {gut.fermentedCount}
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, textAlign: "center" }}>
              Fermentiert
            </Text>
            <StatusPill
              label={gut.fermentedStatus === "aktiv" ? "aktiv" : gut.fermentedStatus === "ein" ? "ein" : "keine"}
              tone={gut.fermentedStatus === "keine" ? "warn" : "good"}
            />
          </View>
          <View style={[styles.gutPill, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, textAlign: "center" }}>
              {gut.prebioticCount}
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, textAlign: "center" }}>
              Präbiotika
            </Text>
            <StatusPill
              label={gut.prebioticCount > 0 ? "erfasst" : "keine"}
              tone={gut.prebioticCount > 0 ? "good" : "warn"}
            />
          </View>
          <View style={[styles.gutPill, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, textAlign: "center" }}>
              {gut.gutScore}
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, textAlign: "center" }}>
              Gut-Score
            </Text>
            <StatusPill
              label={gut.gutBand}
              tone={gut.gutBand === "optimal" || gut.gutBand === "aktiv" ? "good" : "warn"}
            />
          </View>
        </View>
      </View>

      {/* Quick-add: fermented */}
      <Text style={[styles.subLabel, { color: c.ink, marginTop: 12 }]}>Fermentierte Lebensmittel</Text>
      <View style={styles.mealChips}>
        {FERMENTED_SOURCES.map((s) => (
          <Pressable
            key={s.label}
            onPress={() => {
              tapFeedback();
              addFuelIntake({ kind: s.kind, label: s.label, amount: 1 });
            }}
            style={({ pressed }) => [styles.mealChip, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 }]}
          >
            <Feather name="plus" size={13} color={c.ink} />
            <Text style={[styles.mealChipText, { color: c.ink }]}>{s.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* Quick-add: prebiotic */}
      <Text style={[styles.subLabel, { color: c.ink, marginTop: 8 }]}>Präbiotika</Text>
      <View style={styles.mealChips}>
        {PREBIOTIC_SOURCES.map((s) => (
          <Pressable
            key={s.label}
            onPress={() => {
              tapFeedback();
              addFuelIntake({ kind: s.kind, label: s.label, amount: 1 });
            }}
            style={({ pressed }) => [styles.mealChip, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 }]}
          >
            <Feather name="plus" size={13} color={c.ink} />
            <Text style={[styles.mealChipText, { color: c.ink }]}>{s.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* Logged entries */}
      {todayIntakes.length > 0 && (
        <View style={{ gap: 6, marginTop: 4 }}>
          {todayIntakes.map((i) => (
            <View key={i.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
              <Text style={[styles.loggedName, { color: c.ink, flex: 1 }]}>
                {i.label}
                <Text style={{ color: c.tertiary, fontFamily: "Inter_400Regular", fontSize: 11 }}>
                  {" "}·{" "}{i.kind === "fermented" ? "+2 g Ballast." : "+5 g Ballast."}
                </Text>
              </Text>
              <Pressable
                onPress={() => { tapFeedback(); removeFuelIntake(i.id); }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`${i.label} entfernen`}
              >
                <Feather name="x" size={17} color={c.tertiary} />
              </Pressable>
            </View>
          ))}
          <Callout icon="zap" text={gut.tip} />
        </View>
      )}

      {todayIntakes.length === 0 && (
        <Callout icon="info" text={gut.tip} />
      )}
    </FeatureSection>
  );
}

function GutBrainInsightSection({ history }: { history: DayMetrics[] }) {
  const c = useColors();
  const insight = gutBrainInsight(history);

  if (insight.status === "insufficient") {
    return (
      <FeatureSection
        icon="cpu"
        title="Gut-Brain-Analyse"
        tag="ACHSE"
        summary={insight.insight}
      >
        <Text style={[styles.bodyText, { color: c.secondary }]}>
          Die Gut-Brain-Achse verknüpft deine Darmgesundheit mit Stimmung, Fokus und kognitiver Leistung.
          FoodLoop analysiert deine Verlaufsdaten deterministisch — keine Schätzung, nur deine eigenen Werte.
        </Text>
        <Callout icon="clock" text={insight.insight} />
      </FeatureSection>
    );
  }

  const moodDelta = insight.moodHighFiber && insight.moodLowFiber
    ? insight.moodHighFiber - insight.moodLowFiber
    : 0;
  const focusDelta = insight.focusHighFiber && insight.focusLowFiber
    ? insight.focusHighFiber - insight.focusLowFiber
    : 0;

  return (
    <FeatureSection
      icon="cpu"
      title="Gut-Brain-Analyse"
      tag={`${insight.daysAnalyzed} TAGE`}
      summary={insight.insight}
      defaultOpen
    >
      <Text style={[styles.bodyText, { color: c.secondary }]}>
        Deterministische Korrelation deiner Ballaststoff-Zufuhr mit Stimmung & Fokus — aus deinen eigenen Verlaufsdaten.
      </Text>

      <StatGrid
        items={[
          { label: "Tage analysiert", value: `${insight.daysAnalyzed}` },
          { label: "Ballaststoff-reich", value: `${insight.highFiberDays}` },
          { label: "Konfidenz", value: insight.confidence },
        ]}
      />

      {insight.highFiberDays >= 3 && insight.lowFiberDays >= 3 && (
        <View style={{ gap: 10, marginTop: 4 }}>
          <Text style={[styles.subLabel, { color: c.ink }]}>Stimmung an Tagen mit viel vs. wenig Ballaststoffen</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={[styles.gutCompareBox, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, textAlign: "center" }}>
                {insight.moodHighFiber.toString().replace(".", ",")}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center" }}>
                viel Ballast. (≥ 25 g)
              </Text>
            </View>
            <View style={{ justifyContent: "center", alignItems: "center" }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: moodDelta >= 0 ? c.ink : c.secondary }}>
                {moodDelta >= 0 ? "+" : ""}{moodDelta.toFixed(1).replace(".", ",")}
              </Text>
            </View>
            <View style={[styles.gutCompareBox, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.secondary, textAlign: "center" }}>
                {insight.moodLowFiber.toString().replace(".", ",")}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center" }}>
                wenig Ballast. ({"<"} 15 g)
              </Text>
            </View>
          </View>

          <Text style={[styles.subLabel, { color: c.ink }]}>Fokus an Tagen mit viel vs. wenig Ballaststoffen</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={[styles.gutCompareBox, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, textAlign: "center" }}>
                {insight.focusHighFiber.toString().replace(".", ",")}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center" }}>
                viel Ballast.
              </Text>
            </View>
            <View style={{ justifyContent: "center", alignItems: "center" }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: focusDelta >= 0 ? c.ink : c.secondary }}>
                {focusDelta >= 0 ? "+" : ""}{focusDelta.toFixed(1).replace(".", ",")}
              </Text>
            </View>
            <View style={[styles.gutCompareBox, { backgroundColor: c.surfaceSunken, flex: 1 }]}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.secondary, textAlign: "center" }}>
                {insight.focusLowFiber.toString().replace(".", ",")}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center" }}>
                wenig Ballast.
              </Text>
            </View>
          </View>
        </View>
      )}

      <Callout icon="zap" text={insight.mindLink} />

      <Pressable
        onPress={() => { tapFeedback(); router.push("/(tabs)/pillars" as any); }}
        style={({ pressed }) => [styles.inlineCta, { backgroundColor: c.surfaceSunken, borderColor: c.border, borderWidth: 1, marginTop: 4, opacity: pressed ? 0.7 : 1 }]}
      >
        <Feather name="cpu" size={14} color={c.ink} />
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
          Mind-Säule anzeigen
        </Text>
        <Feather name="arrow-right" size={13} color={c.secondary} />
      </Pressable>
    </FeatureSection>
  );
}

function PredictiveMealFrame({
  frame,
  weekDays,
  selectedOffset,
  onSelectOffset,
}: {
  frame: AdaptiveFuelFrame;
  weekDays: { offset: number; shortLabel: string; planned: PlannedTrainingDay | null; frame: AdaptiveFuelFrame }[];
  selectedOffset: number;
  onSelectOffset: (offset: number) => void;
}) {
  const c = useColors();
  const delta = (v: number, unit: string) =>
    v === 0 ? "" : ` (${v > 0 ? "+" : ""}${v}${unit})`;
  const activeDay = weekDays[selectedOffset] ?? weekDays[0];
  const planned = activeDay?.planned ?? null;
  return (
    <FeatureSection
      icon="calendar"
      title="Vorausschauende Mahlzeitenplanung"
      tag="ADAPTIV"
      summary={frame.summary}
      defaultOpen
    >
      <View style={{ gap: 14 }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
        >
          {weekDays.map((d) => {
            const isSelected = d.offset === selectedOffset;
            const hasSession = d.planned?.hasSession ?? false;
            return (
              <Pressable
                key={d.offset}
                onPress={() => { tapFeedback(); onSelectOffset(d.offset); }}
                style={({ pressed }) => [
                  styles.dayChip,
                  {
                    backgroundColor: isSelected ? c.ink : c.surfaceSunken,
                    borderColor: isSelected ? c.ink : c.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text style={[styles.dayChipLabel, { color: isSelected ? "#fff" : c.secondary }]}>
                  {d.shortLabel}
                </Text>
                <Feather
                  name={hasSession ? "activity" : "moon"}
                  size={11}
                  color={isSelected ? "#fff" : c.tertiary}
                />
              </Pressable>
            );
          })}
        </ScrollView>

        {planned ? (
          <View style={[styles.protoRow, { borderColor: c.border }]}>
            <Feather
              name={planned.hasSession ? "activity" : "moon"}
              size={16}
              color={c.ink}
              style={{ marginRight: 10, marginTop: 1 }}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.protoName, { color: c.ink }]}>
                {activeDay.shortLabel} geplant: {planned.title}
              </Text>
              <Text style={[styles.protoDetail, { color: c.secondary }]}>
                {planned.hasSession
                  ? `${planned.intensityLabel} · geschätzte Last ${planned.load} — der Tagesrahmen unten ist darauf ausgerichtet.`
                  : "Kein Training im Plan — leichterer Tagesrahmen unten."}
              </Text>
            </View>
          </View>
        ) : null}

        <Text style={[styles.bodyText, { color: c.secondary }]}>{frame.headline}</Text>

        <View style={styles.f2rRow}>
          <View style={styles.f2rSignal}>
            <StatusPill label={frame.intensityLabel} tone={frame.plannedLoad >= 70 ? "good" : "neutral"} />
            <Text style={[styles.f2rLabel, { color: c.secondary }]}>Last {frame.plannedLoad}</Text>
          </View>
          <View style={styles.f2rSignal}>
            <StatusPill
              label={`Erholung ${frame.recoveryBand}`}
              tone={frame.recoveryBand === "gut" ? "good" : frame.recoveryBand === "niedrig" ? "warn" : "neutral"}
            />
            <Text style={[styles.f2rLabel, { color: c.secondary }]}>{frame.goalLabel}</Text>
          </View>
        </View>

        <Text style={[styles.captionText, { color: c.tertiary }]}>
          Adaptiver Tagesrahmen (Soll) · abgeleitet, verändert den Score nicht
        </Text>
        <StatGrid
          items={[
            { label: "Kalorien", value: `${frame.calorieTarget} kcal${delta(frame.calorieDelta, "")}` },
            { label: "Protein", value: `${frame.proteinTarget} g${delta(frame.proteinDelta, "")}` },
            { label: "Kohlenhydrate", value: `${frame.carbsTarget} g${delta(frame.carbsDelta, "")}` },
            { label: "Fett", value: `${frame.fatTarget} g${delta(frame.fatDelta, "")}` },
          ]}
        />

        {frame.factors.length ? (
          <View>
            <Text style={[styles.captionText, { color: c.tertiary, marginBottom: 4 }]}>
              Warum dieser Rahmen
            </Text>
            <View style={{ gap: 12 }}>
              {frame.factors.map((f) => (
                <View key={f.signal} style={[styles.protoRow, { borderColor: c.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.protoName, { color: c.ink }]}>{f.signal}</Text>
                    <Text style={[styles.protoDetail, { color: c.ink, fontWeight: "600" }]}>
                      → {f.effect}
                    </Text>
                    <Text style={[styles.protoDetail, { color: c.secondary }]}>{f.reason}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <Callout icon="clock" text={frame.timingNote} />
      </View>
    </FeatureSection>
  );
}

function MealPlanner({
  today,
  profile,
  weakPillar,
  frame,
  planDate,
  planDayLabel = "heute",
}: {
  today: DayMetrics;
  profile: { dietaryStyle: string; primaryGoal: string };
  weakPillar: PillarKey;
  frame?: AdaptiveFuelFrame;
  planDate?: string;
  planDayLabel?: string;
}) {
  const c = useColors();
  const { logMeal, addMealPlanLog, mealFavorites, removeMealFavorite } = useFoodLoop();
  const [mode, setMode] = useState("tag");
  const [tweakFav, setTweakFav] = React.useState<MealFavorite | null>(null);
  const dayDate = planDate ?? today.date;
  // Adopting a plan meal: keep the existing logMeal (score input) AND record a
  // MealPlanLog so the Fuel Verlauf can explain it came from the plan. The
  // MealPlanLog never feeds the score, so there is no double-count.
  const logPlanMeal = (m: PlannedMeal) => {
    addMealPlanLog({
      mealType: m.template.slot,
      name: m.template.name,
      protein: m.protein,
      carbs: m.carbs,
      fat: m.fat,
      fiber: m.fiber,
      calories: m.calories,
      planSource: "daily",
    });
  };
  const opts: MealPlanOptions = {
    diet: dietTagFromStyle(profile.dietaryStyle),
    weakPillar,
    goal: profile.primaryGoal,
    proteinBias: frame?.proteinBias,
    carbBias: frame?.carbBias,
  };
  const dayPlan = buildDayMealPlan(dayDate, opts);
  const week = buildWeekMealPlan(today.date, opts);
  const shopping = buildShoppingList(week.map((w) => w.plan));
  const normalizedLabel = (planDayLabel ?? "heute").toLowerCase();
  const dayPrefix = normalizedLabel === "heute" ? "" : `${planDayLabel} · `;

  return (
    <>
    <FeatureSection
      icon="calendar"
      title="Mahlzeitenplanung"
      tag="GENERIERT"
      summary={
        frame
          ? `${dayPrefix}${opts.diet} · auf den adaptiven Rahmen (${frame.intensityLabel.toLowerCase()}, Erholung ${frame.recoveryBand}) & ${dayPlan.protein} g Protein/Tag abgestimmt.`
          : `${dayPrefix}${opts.diet} · auf ${weakPillar} & ${dayPlan.protein} g Protein/Tag abgestimmt.`
      }
      defaultOpen
    >
      <View style={{ marginBottom: 12 }}>
        <SegmentedTabs
          tabs={[
            { key: "tag", label: "Tag" },
            { key: "woche", label: "Woche" },
            { key: "einkauf", label: "Einkauf" },
          ]}
          active={mode}
          onChange={setMode}
        />
      </View>

      {mode === "tag" && (
        <View style={{ gap: 10 }}>
          {dayPlan.meals.map((m) => (
            <PlannedMealCard key={m.template.id} meal={m} onLog={logMeal} onLogPlan={logPlanMeal} />
          ))}
          <Callout icon="zap" text={`Tagessumme: ${dayPlan.calories} kcal · ${dayPlan.protein} g Protein · ${dayPlan.fiber} g Ballaststoffe.`} />
        </View>
      )}

      {mode === "woche" && (
        <View style={{ gap: 10 }}>
          {week.map((w) => (
            <View key={w.offset} style={[styles.weekRow, { borderColor: c.border }]}>
              <View style={[styles.weekDay, { backgroundColor: c.surfaceSunken }]}>
                <Text style={[styles.weekDayText, { color: c.ink }]}>{w.dayLabel}</Text>
              </View>
              <View style={{ flex: 1 }}>
                {w.plan.meals.map((m) => (
                  <Text key={m.template.id} style={[styles.weekMeal, { color: c.secondary }]} numberOfLines={1}>
                    {m.template.slot}: {m.template.name}
                  </Text>
                ))}
                <Text style={[styles.weekTotals, { color: c.tertiary }]}>{w.plan.calories} kcal · {w.plan.protein} g P</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {mode === "einkauf" && (
        <View style={{ gap: 8 }}>
          <Text style={[styles.bodyText, { color: c.secondary }]}>
            Aus dem Wochenplan zusammengefasst — {shopping.length} Positionen.
          </Text>
          {shopping.map((s) => (
            <View key={s.food.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.loggedName, { color: c.ink }]}>{s.food.name}</Text>
                <Text style={[styles.loggedMacros, { color: c.tertiary }]}>{s.category} · {s.food.servingLabel}</Text>
              </View>
              <View style={[styles.countPill, { borderColor: c.borderStrong }]}>
                <Text style={[styles.countPillText, { color: c.ink }]}>×{s.count}</Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </FeatureSection>

    <FeatureSection
      icon="star"
      title="Favoriten"
      tag="GESPEICHERT"
      summary="Eigene Mahlzeiten als Favorit speichern und mit einem Tap erneut loggen."
      defaultOpen={mealFavorites.length > 0}
    >
      {mealFavorites.length ? (
        <View style={{ gap: 8 }}>
          {mealFavorites.map((fav) => {
            const p = fav.foods.reduce((s, x) => s + x.protein, 0);
            const fi = fav.foods.reduce((s, x) => s + x.fiber, 0);
            const cal = fav.foods.reduce((s, x) => s + x.calories, 0);
            return (
              <View key={fav.id} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.loggedName, { color: c.ink }]}>{fav.name}</Text>
                  <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
                    {fav.mealType} · {fav.foods.length} Lebensmittel · {p}g P · {fi}g Ballast. · {cal} kcal
                  </Text>
                </View>
                <View style={styles.favActions}>
                  <Pressable
                    onPress={() => { tapFeedback(); setTweakFav(fav); }}
                    style={({ pressed }) => [styles.libBtn, { backgroundColor: c.ink, borderColor: c.ink, opacity: pressed ? 0.8 : 1 }]}
                  >
                    <Feather name="plus" size={13} color="#fff" />
                    <Text style={[styles.libBtnText, { color: "#fff" }]}>Loggen</Text>
                  </Pressable>
                  <Pressable onPress={() => { tapFeedback(); removeMealFavorite(fav.id); }} hitSlop={8}>
                    <Feather name="trash-2" size={16} color={c.tertiary} />
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={[styles.captionText, { color: c.tertiary }]}>
          Noch keine Favoriten. Logge eine Mahlzeit und tippe „Als Favorit“, um sie hier zu speichern.
        </Text>
      )}
    </FeatureSection>
    <FavoriteTweakSheet
      visible={tweakFav !== null}
      favorite={tweakFav}
      onClose={() => setTweakFav(null)}
    />
    </>
  );
}

function PlannedMealCard({
  meal,
  onLog,
  onLogPlan,
}: {
  meal: PlannedMeal;
  onLog: (m: { name: string; protein: number; fiber: number; calories: number }) => void;
  onLogPlan: (m: PlannedMeal) => void;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.plannedCard, { borderColor: c.border, backgroundColor: c.surface }]}>
      <Pressable onPress={() => { tapFeedback(); setOpen((o) => !o); }} style={styles.plannedHead}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.plannedSlot, { color: c.tertiary }]}>{meal.template.slot.toUpperCase()}</Text>
          <Text style={[styles.plannedName, { color: c.ink }]}>{meal.template.name}</Text>
          <Text style={[styles.loggedMacros, { color: c.secondary }]}>
            {meal.protein}g P · {meal.carbs}g KH · {meal.fat}g F · {meal.calories} kcal
          </Text>
        </View>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={18} color={c.tertiary} />
      </Pressable>
      {open ? (
        <View style={{ marginTop: 10, gap: 10 }}>
          <View style={[styles.prepBox, { backgroundColor: c.surfaceSunken }]}>
            <Text style={[styles.prepLabel, { color: c.tertiary }]}>MEAL-PREP</Text>
            <Text style={[styles.protoDetail, { color: c.secondary }]}>{meal.template.prep}</Text>
          </View>
          <BulletList items={meal.template.steps} />
          <Pressable
            onPress={() => { tapFeedback(); onLog({ name: meal.template.name, protein: meal.protein, fiber: meal.fiber, calories: meal.calories }); onLogPlan(meal); }}
            style={({ pressed }) => [styles.logMealBtn, { borderColor: c.ink, opacity: pressed ? 0.7 : 1 }]}
          >
            <Feather name="plus" size={14} color={c.ink} />
            <Text style={[styles.mealChipText, { color: c.ink }]}>Als Mahlzeit loggen</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function CustomMealForm({
  onAdd,
}: {
  onAdd: (m: { name: string; protein: number; fiber: number; calories: number }) => void;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [protein, setProtein] = useState("");
  const [fiber, setFiber] = useState("");
  const [calories, setCalories] = useState("");

  const parseNum = (s: string) => {
    const n = Math.round(Number(s.replace(",", ".")));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const p = parseNum(protein);
  const f = parseNum(fiber);
  const cal = parseNum(calories);
  const valid = name.trim().length > 1 && (p > 0 || f > 0 || cal > 0);

  const reset = () => {
    setName("");
    setProtein("");
    setFiber("");
    setCalories("");
    setOpen(false);
  };

  const submit = () => {
    if (!valid) return;
    tapFeedback();
    onAdd({ name: name.trim(), protein: p, fiber: f, calories: cal });
    reset();
  };

  if (!open) {
    return (
      <Pressable
        onPress={() => {
          tapFeedback();
          setOpen(true);
        }}
        style={({ pressed }) => [styles.customAdd, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 }]}
      >
        <Feather name="edit-3" size={14} color={c.ink} />
        <Text style={[styles.mealChipText, { color: c.ink }]}>Eigene Mahlzeit eingeben</Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.customForm, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="Name der Mahlzeit"
        placeholderTextColor={c.tertiary}
        style={[styles.customInput, { backgroundColor: c.surface, borderColor: c.border, color: c.ink }]}
      />
      <View style={styles.customMacroRow}>
        <View style={styles.customMacroField}>
          <Text style={[styles.customMacroLabel, { color: c.secondary }]}>Protein (g)</Text>
          <TextInput
            value={protein}
            onChangeText={setProtein}
            placeholder="0"
            placeholderTextColor={c.tertiary}
            keyboardType="number-pad"
            style={[styles.customInput, { backgroundColor: c.surface, borderColor: c.border, color: c.ink }]}
          />
        </View>
        <View style={styles.customMacroField}>
          <Text style={[styles.customMacroLabel, { color: c.secondary }]}>Ballast. (g)</Text>
          <TextInput
            value={fiber}
            onChangeText={setFiber}
            placeholder="0"
            placeholderTextColor={c.tertiary}
            keyboardType="number-pad"
            style={[styles.customInput, { backgroundColor: c.surface, borderColor: c.border, color: c.ink }]}
          />
        </View>
        <View style={styles.customMacroField}>
          <Text style={[styles.customMacroLabel, { color: c.secondary }]}>kcal</Text>
          <TextInput
            value={calories}
            onChangeText={setCalories}
            placeholder="0"
            placeholderTextColor={c.tertiary}
            keyboardType="number-pad"
            style={[styles.customInput, { backgroundColor: c.surface, borderColor: c.border, color: c.ink }]}
          />
        </View>
      </View>
      <View style={styles.customActions}>
        <Pressable onPress={reset} style={[styles.customCancel, { borderColor: c.borderStrong }]}>
          <Text style={[styles.mealChipText, { color: c.secondary }]}>Abbrechen</Text>
        </Pressable>
        <Pressable
          onPress={submit}
          disabled={!valid}
          style={[styles.customSubmit, { backgroundColor: valid ? c.ink : c.surface, borderColor: valid ? c.ink : c.border }]}
        >
          <Feather name="plus" size={14} color={valid ? "#fff" : c.tertiary} />
          <Text style={[styles.mealChipText, { color: valid ? "#fff" : c.tertiary }]}>Hinzufügen</Text>
        </Pressable>
      </View>
    </View>
  );
}

// ============================================================
// MIND features
// ============================================================
// Feature Assignment Notes — strict tab responsibility for the Mind pillar:
//
// Plan (future-oriented content only):
//   - MindNextActionCard — the next recommended mental action.
//   - Interventions-Matcher — ranked protocols to do next.
//   - Resilienz-Aufbauprogramm — 12-week program (start/continue).
//   - Atem-Player — breathing sessions to start.
//   - Fokus & Planung — deep-work / walk / NSDR tools to start.
//   - JournalPrompt — guided reflection to do now.
//
// Einblicke (explanatory & analytical content only, derived from existing data):
//   - Überlastungs-Trend — MOVED from Messen: 14-day mental-load analysis.
//   - Kognitive Tagesprognose — MOVED from Messen: modelled focus curve.
//   - Burnout-Früherkennung — MOVED from Messen: risk-driver analysis.
//   - Stimmungs-Biomarker-Korrelation — MOVED from Messen: correlation analysis
//     (the duplicate "Stimmungs-Korrelation" summary card in Plan was removed —
//     the full analysis lives here).
//   - Dopamin-Balance — MOVED from Plan: state analysis from today's signals.
//
// Messen / Track (recording actions + today's check-in feedback only):
//   - Mentales Tracking — today's check-in values (stress/mood/focus/energy)
//     with a pointer to the daily check-in as the recording surface.
//
// Bibliothek & Verlauf: unchanged.
function MindFeatures({
  view,
  today,
  history,
  recoverScore,
}: {
  view: PillarView;
  today: DayMetrics;
  history: DayMetrics[];
  recoverScore: number;
}) {
  const c = useColors();
  const fc = cognitiveForecast(today, history);
  const burn = burnoutRisk(today, history);
  const med = meditationRec(today, recoverScore);
  const dop = dopamineState(today);
  const mt = mentalTracking(today, history);
  const next = mentalNextAction(today, history, recoverScore);
  const interventions = React.useMemo(
    () => interventionsMatcher(today, history, recoverScore, PROTOCOL_LIBRARY, 5),
    [today, history, recoverScore],
  );
  const moodCorr = React.useMemo(() => moodCorrelation(history), [history]);
  const { resilienzStartDate, startResilienzProgram, resetResilienzProgram } = useFoodLoop();
  const resilienz = React.useMemo(
    () => (resilienzStartDate ? buildResilienzProgram(resilienzStartDate, history) : null),
    [resilienzStartDate, history],
  );
  const track = view === "track";
  const plan = view === "plan";
  const insights = view === "insights";

  return (
    <>
      {/* ── TRACK ── */}
      {track && (
      <>
      <FeatureSection
        icon="sliders"
        title="Mentales Tracking"
        summary={`Energie ${mt.energy}/100 · ${mt.energyLabel}`}
        defaultOpen
      >
        <StatGrid
          items={[
            { label: "Stress", value: `${mt.stress.toFixed(1)}/5` },
            { label: "Stimmung", value: `${mt.mood.toFixed(1)}/5` },
            { label: "Fokus", value: `${mt.focus.toFixed(1)}/5` },
            { label: "Energie", value: `${mt.energy}/100` },
          ]}
        />
        <View style={{ gap: 14, marginTop: 14 }}>
          <View>
            <Text style={[styles.captionText, { color: c.tertiary }]}>Stimmung · 14 Tage (1–5)</Text>
            <MetricCorridor data={history.slice(-14).map((d) => d.mood)} domain={[1, 5]} precision={1} height={92} />
          </View>
          <View>
            <Text style={[styles.captionText, { color: c.tertiary }]}>Stress · 14 Tage (1–5)</Text>
            <MetricCorridor data={history.slice(-14).map((d) => d.stress)} domain={[1, 5]} precision={1} height={92} />
          </View>
          <View>
            <Text style={[styles.captionText, { color: c.tertiary }]}>Fokus · 14 Tage (1–5)</Text>
            <MetricCorridor data={history.slice(-14).map((d) => d.focus)} domain={[1, 5]} precision={1} height={92} />
          </View>
        </View>
        <Callout
          icon="edit-3"
          text="Werte stammen aus deinem täglichen Check-in — aktualisiere sie dort, um den Score live zu bewegen."
        />
      </FeatureSection>
      </>
      )}

      {/* ── EINBLICKE (analytical content MOVED from Messen/Plan) ── */}
      {insights && (
      <>
      <FeatureSection icon="activity" title="Überlastungs-Trend" summary={mt.note} defaultOpen>
        <View style={styles.rowBetween}>
          <Text style={[styles.bigPct, { color: c.ink }]}>{mt.overloadToday}%</Text>
          <StatusPill
            label={`Trend ${mt.trend}`}
            tone={mt.trend === "sinkend" ? "good" : mt.trend === "steigend" ? "warn" : "neutral"}
          />
        </View>
        <MetricCorridor data={mt.overloadSeries} domain={[0, 100]} caption="Mentale Last · Korridor = Normalbereich" />
        <Text style={[styles.captionText, { color: c.tertiary, marginTop: 6 }]}>
          14-Tage mentale Last (höher = mehr Belastung)
        </Text>
      </FeatureSection>

      <FeatureSection icon="trending-up" title="Kognitive Tagesprognose" summary={fc.note} featureKey="mind_cognitive_forecast">
        <LockedFeatureCard featureKey="mind_cognitive_forecast" minHeight={120}>
          <CurveChart points={fc.hours} peakHour={fc.peakHour} dipHour={fc.dipHour} />
          <StatGrid
            items={[
              { label: "Peak (Deep Work)", value: fc.peakWindow },
              { label: "Tief (Routine)", value: fc.dipWindow },
            ]}
          />
        </LockedFeatureCard>
      </FeatureSection>

      <FeatureSection icon="alert-octagon" title="Burnout-Früherkennung" summary={burn.note} featureKey="mind_burnout_risk">
        <LockedFeatureCard featureKey="mind_burnout_risk" minHeight={120}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 8 }}>
            <Text style={[styles.captionText, { color: c.tertiary }]}>Burnout-Risiko</Text>
            <InfoIcon glossaryId="burnout_risk" size={11} />
          </View>
          <View style={styles.rowBetween}>
            <Text style={[styles.bigPct, { color: c.ink }]}>{burn.pct}%</Text>
            <StatusPill label={burn.level} tone={burn.level === "niedrig" ? "good" : "warn"} />
          </View>
          <RangeMeter value={burn.pct} invert />
          {burn.drivers.length ? <BulletList items={burn.drivers} /> : null}
        </LockedFeatureCard>
      </FeatureSection>

      {/* Mood-Biomarker-Korrelation — Einblicke */}
      <FeatureSection
        icon="bar-chart-2"
        title="Stimmungs-Biomarker-Korrelation"
        summary={moodCorr.status === "ok" ? moodCorr.summary : `Noch ${moodCorr.minDaysRequired - moodCorr.daysAnalyzed} Tage bis zur Auswertung`}
        featureKey="mind_mood_correlation"
      >
        <LockedFeatureCard featureKey="mind_mood_correlation" minHeight={120}>
          {moodCorr.status === "insufficient" ? (
            <>
              <Callout
                icon="info"
                text={`${moodCorr.daysAnalyzed}/${moodCorr.minDaysRequired} Tage Check-in-Daten vorhanden. Führe täglich deinen Check-in durch — ab ${moodCorr.minDaysRequired} Tagen erkennt FoodLoop automatisch, welche Biomarker deine Stimmung am stärksten beeinflussen.`}
              />
              <ProgressBar
                value={Math.round((moodCorr.daysAnalyzed / moodCorr.minDaysRequired) * 100)}
                color={c.ink}
              />
            </>
          ) : (
            <>
              <Text style={[styles.captionText, { color: c.secondary, marginBottom: 10 }]}>{moodCorr.summary}</Text>
              {moodCorr.factors.slice(0, 4).map((f) => (
                <View key={f.key} style={[styles.correlRow, { borderBottomColor: c.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.correlLabel, { color: c.ink }]}>{f.label}</Text>
                    <Text style={[styles.correlInsight, { color: c.secondary }]} numberOfLines={2}>{f.insight}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 4 }}>
                    <Text style={[styles.correlR, { color: c.ink }]}>
                      {f.direction === "positive" ? "↑" : "↓"} {(f.strength * 100).toFixed(0)}%
                    </Text>
                    <StatusPill
                      label={f.confidence}
                      tone={f.confidence === "hoch" ? "good" : f.confidence === "mittel" ? "neutral" : "neutral"}
                    />
                  </View>
                </View>
              ))}
              {moodCorr.factors.length === 0 && (
                <Callout icon="info" text={`${moodCorr.daysAnalyzed} Tage analysiert — noch kein eindeutiger Zusammenhang. Mehr Daten erhöhen die Aussagekraft.`} />
              )}
            </>
          )}
        </LockedFeatureCard>
      </FeatureSection>

      {/* MOVED from Plan: dopamine state analysis from today's signals */}
      <FeatureSection icon="battery" title="Dopamin-Balance" summary={`Zustand: ${dop.level}`} featureKey="mind_dopamine_state">
        <LockedFeatureCard featureKey="mind_dopamine_state" minHeight={140}>
          <View style={styles.rowBetween}>
            <Text style={[styles.bigPct, { color: c.ink }]}>{dop.pct}</Text>
            <StatusPill label={dop.level} tone={dop.level === "ausgeglichen" ? "good" : "warn"} />
          </View>
          <RangeMeter value={dop.pct} />
          <BulletList items={dop.signals} />
          <Text style={[styles.captionText, { color: c.secondary, marginTop: 4 }]}>Protokoll:</Text>
          <BulletList items={dop.protocol} ordered />
        </LockedFeatureCard>
      </FeatureSection>
      </>
      )}

      {/* ── PLAN ── */}
      {plan && (
      <>
      <MindNextActionCard action={next} />

      {/* Interventions-Matcher */}
      <FeatureSection
        icon="list"
        title="Interventions-Matcher"
        summary={`Top-Match: ${interventions[0]?.protocol.title ?? "—"}`}
        defaultOpen
      >
        {interventions.map((m, i) => (
          <InterventionRow key={m.protocol.id} match={m} isFirst={i === 0} />
        ))}
        <Callout
          icon="info"
          text="Ranking basiert auf deinem heutigen Stress, Stimmung, Fokus und Erholungsstand — aktualisiert sich täglich."
        />
      </FeatureSection>

      {/* Resilienz-Aufbauprogramm */}
      <FeatureSection
        icon="shield"
        title="Resilienz-Aufbauprogramm"
        summary={resilienz ? `Woche ${resilienz.currentWeek} · ${resilienz.phaseLabel}` : "12-Wochen Hormese-Programm"}
        featureKey="mind_resilience_program"
      >
        <LockedFeatureCard featureKey="mind_resilience_program" minHeight={140}>
          {resilienz ? (
            <ResilienzProgramCard program={resilienz} onReset={resetResilienzProgram} />
          ) : (
            <ResilienzStartCard onStart={startResilienzProgram} />
          )}
        </LockedFeatureCard>
      </FeatureSection>

      {/* "Stimmungs-Korrelation" summary REMOVED from Plan — the full
          Stimmungs-Biomarker-Korrelation analysis lives in Einblicke. */}

      <FeatureSection
        icon="wind"
        title="Atem-Player"
        summary="Geführte Atemübungen mit Live-Animation."
      >
        <ToolRow
          icon="square"
          title="Box Breathing"
          detail="4 · 4 · 4 · 4 — beruhigt und fokussiert."
          onPress={() => {
            tapFeedback();
            router.push("/breathwork?pattern=box");
          }}
        />
        <ToolRow
          icon="moon"
          title="4-7-8 Atmung"
          detail="Lange Ausatmung — ideal zum Herunterfahren."
          onPress={() => {
            tapFeedback();
            router.push("/breathwork?pattern=478");
          }}
        />
      </FeatureSection>

      <FeatureSection icon="target" title="Fokus & Planung" summary="Deep-Work, Bewegung und mentale Resets.">
        <ToolRow
          icon="clock"
          title="Fokus-Timer"
          detail="Ablenkungsfreier Deep-Work-Block."
          onPress={() => {
            tapFeedback();
            router.push("/focus");
          }}
        />
        <ToolRow
          icon="navigation"
          title="Walk & Talk"
          detail="Bewegtes Denken — Klarheit und Stimmung."
          onPress={() => {
            tapFeedback();
            router.push("/focus?mode=walk");
          }}
        />
        <ToolRow
          icon="moon"
          title="NSDR-Mentalreset"
          detail="Nicht-Schlaf-Tiefenruhe, 4-7-8 geführt."
          onPress={() => {
            tapFeedback();
            router.push("/breathwork?pattern=478");
          }}
        />
      </FeatureSection>

      <JournalPrompt today={today} />
      </>
      )}
    </>
  );
}

// ---------- Mind plan helpers ----------

function InterventionRow({ match, isFirst }: { match: import("@/lib/pillarEngines").InterventionMatch; isFirst: boolean }) {
  const c = useColors();
  const proto = match.protocol;
  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        router.push(`/protocol/${proto.id}` as any);
      }}
      style={({ pressed }) => [
        styles.interventionRow,
        { borderColor: isFirst ? c.ink : c.border, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <View style={styles.interventionRank}>
        <Text style={[styles.interventionRankText, { color: isFirst ? c.surface : c.secondary }]}>
          {match.rank}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={[styles.interventionTitle, { color: c.ink }]}>{proto.title}</Text>
          {isFirst && (
            <View style={[styles.topMatchBadge, { backgroundColor: c.ink }]}>
              <Text style={[styles.topMatchText, { color: c.surface }]}>TOP</Text>
            </View>
          )}
        </View>
        <Text style={[styles.interventionReason, { color: c.secondary }]} numberOfLines={2}>
          {match.reason}
        </Text>
        <Text style={[styles.interventionMeta, { color: c.tertiary }]}>
          {proto.durationMin} Min · {proto.goalTags.slice(0, 2).join(", ")}
        </Text>
      </View>
      <Feather name="play-circle" size={20} color={isFirst ? c.ink : c.tertiary} />
    </Pressable>
  );
}

function ResilienzStartCard({ onStart }: { onStart: () => void }) {
  const c = useColors();
  return (
    <View style={{ gap: 14 }}>
      <Text style={[styles.miniHeadline, { color: c.ink }]}>12 Wochen Resilienz-Aufbau</Text>
      <Text style={[styles.miniBody, { color: c.secondary }]}>
        Progressives Hormese-Programm: wöchentlich steigende Kälte-, Wärme- und Atemreize trainieren dein Nervensystem für echte Stresstoleranz — messbar über deine HRV-Adaptation.
      </Text>
      <BulletList
        items={[
          "Phase 1 (Wo 1–3): Grundlage — sanfte Kältereize + Box-Breathing",
          "Phase 2 (Wo 4–6): Adaptation — Dosierung steigern, Wim-Hof einführen",
          "Phase 3 (Wo 7–9): Intensivierung — Sauna, Kaltbad, maximale Atemarbeit",
          "Phase 4 (Wo 10–12): Integration — Routine festigen, Adaptation messen",
        ]}
      />
      <Pressable
        onPress={() => { tapFeedback(); onStart(); }}
        style={({ pressed }) => [styles.nextAction, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.nextLabel, { color: withAlpha("#ffffff", 0.6) }]}>12 Wochen · täglich ~10 Min</Text>
          <Text style={[styles.nextText, { color: "#fff" }]}>Programm starten</Text>
        </View>
        <Feather name="arrow-right" size={18} color="#fff" />
      </Pressable>
    </View>
  );
}

function ResilienzProgramCard({
  program,
  onReset,
}: {
  program: import("@/lib/pillarEngines").ResilienzProgramState;
  onReset: () => void;
}) {
  const c = useColors();
  const { weekAssignment: wa, adaptation: ad } = program;
  return (
    <View style={{ gap: 14 }}>
      {/* Progress header */}
      <View style={styles.rowBetween}>
        <View>
          <Text style={[styles.miniLabel, { color: c.tertiary }]}>
            Phase {Math.ceil(program.currentWeek / 3)} · {program.phaseLabel}
          </Text>
          <Text style={[styles.miniHeadline, { color: c.ink }]}>
            Woche {program.currentWeek} / 12
          </Text>
        </View>
        <StatusPill
          label={program.programComplete ? "Abgeschlossen" : `${program.progressPct}%`}
          tone={program.programComplete ? "good" : "neutral"}
        />
      </View>
      <ProgressBar value={program.progressPct} color={c.ink} />

      {/* Week assignment */}
      <View style={[styles.resilienzBlock, { backgroundColor: c.surfaceSunken }]}>
        <Text style={[styles.miniLabel, { color: c.tertiary }]}>Wochenaufgabe</Text>
        <StatGrid
          items={[
            { label: "Stressor", value: `${wa.stressor} · ${wa.stressorDuration}` },
            { label: "Atemarbeit", value: wa.breathwork },
            { label: "Mental", value: wa.mindPractice },
          ]}
        />
        <Text style={[styles.captionText, { color: c.secondary, marginTop: 6 }]}>Ziel: {wa.goal}</Text>
      </View>

      {/* HRV Adaptation */}
      <View>
        <Text style={[styles.miniLabel, { color: c.tertiary, marginBottom: 6 }]}>HRV-Adaptation</Text>
        <StatGrid
          items={[
            { label: "Baseline", value: `${ad.hrvBaseline} ms` },
            { label: "Aktuell", value: `${ad.hrvNow} ms` },
            { label: "Delta", value: `${ad.delta >= 0 ? "+" : ""}${ad.delta} ms` },
            { label: "Trend", value: ad.trend },
          ]}
        />
        {ad.weeklySeries.length >= 2 && (
          <View style={{ marginTop: 8 }}>
            <Text style={[styles.captionText, { color: c.tertiary }]}>Wöchentliche HRV-Kurve</Text>
            <MetricCorridor
              data={ad.weeklySeries}
              domain={[Math.min(...ad.weeklySeries) - 5, Math.max(...ad.weeklySeries) + 5]}
              height={70}
            />
          </View>
        )}
      </View>

      {/* Milestone */}
      {program.nextMilestone ? (
        <Callout icon="flag" text={program.nextMilestone} />
      ) : null}

      {/* Protocol deep-link */}
      <Pressable
        onPress={() => {
          tapFeedback();
          router.push(`/protocol/${wa.protocolId}` as any);
        }}
        style={({ pressed }) => [styles.nextAction, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.nextLabel, { color: withAlpha("#ffffff", 0.6) }]}>Heute starten</Text>
          <Text style={[styles.nextText, { color: "#fff" }]}>{wa.stressor} · {wa.stressorDuration}</Text>
        </View>
        <Feather name="play-circle" size={18} color="#fff" />
      </Pressable>

      <Pressable
        onPress={() => { tapFeedback(); onReset(); }}
        style={{ alignSelf: "center", padding: 4 }}
      >
        <Text style={[styles.captionText, { color: c.tertiary }]}>Programm zurücksetzen</Text>
      </Pressable>
    </View>
  );
}

function MindNextActionCard({ action }: { action: MentalAction }) {
  const c = useColors();
  return (
    <View style={[styles.miniCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <Text style={[styles.miniLabel, { color: c.tertiary }]}>Mental-Performance · nächste Aktion</Text>
      <Text style={[styles.miniHeadline, { color: c.ink }]}>{action.title}</Text>
      <Text style={[styles.miniBody, { color: c.secondary }]}>{action.reason}</Text>
      <Pressable
        onPress={() => {
          tapFeedback();
          router.push(action.href as any);
        }}
        style={({ pressed }) => [styles.nextAction, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1, marginTop: 14 }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.nextLabel, { color: withAlpha("#ffffff", 0.6) }]}>{action.durationMin} Min</Text>
          <Text style={[styles.nextText, { color: "#fff" }]}>{action.ctaLabel}</Text>
        </View>
        <Feather name="arrow-right" size={18} color="#fff" />
      </Pressable>
    </View>
  );
}

function ToolRow({
  icon,
  title,
  detail,
  onPress,
  disabled,
}: {
  icon: any;
  title: string;
  detail: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.toolRow, { borderColor: c.border, opacity: disabled ? 0.5 : 1 }]}
    >
      <View style={[styles.toolIcon, { backgroundColor: c.surfaceSunken }]}>
        <Feather name={icon} size={16} color={c.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.toolTitle, { color: c.ink }]}>{title}</Text>
        <Text style={[styles.toolDetail, { color: c.secondary }]}>{detail}</Text>
      </View>
      {disabled ? (
        <View style={[styles.soonTag, { borderColor: c.borderStrong }]}>
          <Text style={[styles.soonText, { color: c.tertiary }]}>BALD</Text>
        </View>
      ) : (
        <Feather name="arrow-right" size={18} color={c.tertiary} />
      )}
    </Pressable>
  );
}

function JournalPrompt({ today }: { today: DayMetrics }) {
  const c = useColors();
  const { completeProtocol } = useFoodLoop();
  const [text, setText] = useState("");
  const [status, setStatus] = useState<null | { type: "ok" | "safety"; msg: string }>(null);

  const prompt =
    today.mood <= 2.5
      ? "Was hat dich heute belastet — und was war ein kleiner Lichtblick?"
      : today.stress >= 3.5
        ? "Was kostet dich gerade Energie, das du heute loslassen kannst?"
        : "Wofür bist du heute dankbar, und was ist dein nächster kleiner Schritt?";

  const submit = () => {
    const t = text.trim();
    if (!t) return;
    tapFeedback();
    const safety = checkSafety(t);
    if (safety === "red") {
      setStatus({ type: "safety", msg: RED_FLAG_RESPONSE });
      return;
    }
    if (safety === "medical") {
      setStatus({ type: "safety", msg: MEDICAL_RESPONSE });
      return;
    }
    completeProtocol({
      protocolId: "pr-journaling",
      pillar: "mind",
      title: "Reflexions-Journal",
      effect: {},
    });
    setStatus({ type: "ok", msg: "Gespeichert — notiert in deinem Verlauf." });
    setText("");
  };

  return (
    <FeatureSection icon="edit-3" title="Journaling" summary="Kurze geführte Reflexion mit Sicherheits-Check.">
      <Callout icon="help-circle" text={prompt} />
      <TextInput
        value={text}
        onChangeText={(v) => {
          setText(v);
          if (status) setStatus(null);
        }}
        placeholder="Schreib ein paar Zeilen…"
        placeholderTextColor={c.tertiary}
        multiline
        style={[styles.journalInput, { color: c.ink, borderColor: c.border, backgroundColor: c.surfaceSunken }]}
      />
      {status ? (
        <View
          style={[
            styles.journalNote,
            {
              borderColor: status.type === "safety" ? c.borderStrong : c.border,
              backgroundColor: c.surfaceSunken,
            },
          ]}
        >
          <Feather name={status.type === "safety" ? "alert-triangle" : "check"} size={15} color={c.ink} />
          <Text style={[styles.journalNoteText, { color: c.secondary }]}>{status.msg}</Text>
        </View>
      ) : null}
      <Pressable onPress={submit} style={[styles.journalBtn, { backgroundColor: c.ink }]}>
        <Text style={[styles.journalBtnText, { color: c.primaryForeground }]}>Eintrag speichern</Text>
      </Pressable>
    </FeatureSection>
  );
}

// ============================================================
// shared sub-components
// ============================================================
function SectionTitle({ text }: { text: string }) {
  const c = useColors();
  return (
    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3, marginTop: 28, marginBottom: 12 }}>
      {text}
    </Text>
  );
}

function ProtocolCard({ pk, score, today }: { pk: PillarKey; score: ScoreResult; today: DayMetrics }) {
  const c = useColors();
  const p = pillarProtocol(pk, score, today);

  const header = (
    <View style={[styles.protocol, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <Feather name="check-circle" size={16} color={c.ink} />
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink, letterSpacing: -0.2 }}>
          Protokoll heute
        </Text>
      </View>
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink, marginTop: 8 }}>
        {p.headline}
      </Text>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19, marginTop: 4 }}>
        {p.rationale}
      </Text>
    </View>
  );

  const steps = (
    <View style={[styles.protocol, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <View style={{ gap: 12 }}>
        {p.steps.map((step, i) => (
          <View key={i} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
            <View style={[styles.stepNum, { borderColor: c.borderStrong }]}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 12, color: c.ink }}>{i + 1}</Text>
            </View>
            <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 14, color: c.ink, lineHeight: 20 }}>
              {step}
            </Text>
          </View>
        ))}
      </View>

      {p.avoid ? (
        <View style={[styles.avoid, { backgroundColor: withAlpha(c.ink, 0.05) }]}>
          <Feather name="slash" size={14} color={c.ink} style={{ marginTop: 1 }} />
          <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary, lineHeight: 18 }}>
            {p.avoid}
          </Text>
        </View>
      ) : null}

      <Pressable
        onPress={() => {
          tapFeedback();
          router.push(p.cta.href as any);
        }}
        style={({ pressed }) => [
          styles.protocolCta,
          { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>
          {p.cta.label}
        </Text>
        <Feather name="arrow-right" size={16} color="#fff" />
      </Pressable>
    </View>
  );

  return (
    <View style={{ gap: 8 }}>
      {header}
      <UpgradeGate featureKey="pillar_protocol_steps">
        {steps}
      </UpgradeGate>
    </View>
  );
}

function MetricRow({ metric, color }: { metric: MetricBreakdown; color: string }) {
  const c = useColors();
  return (
    <View style={[styles.metricCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
          {metric.label}
        </Text>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink }}>
          {metric.displayValue}
        </Text>
      </View>
      <View style={{ marginTop: 10, marginBottom: 8 }}>
        <ProgressBar value={metric.score} color={color} />
      </View>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, lineHeight: 18 }}>
        {metric.explanation}
      </Text>
    </View>
  );
}

// ============================================================
// Geführte Protokolle (Plan): runnable protocolProvider playbooks.
// Starting one opens the ProtocolPlayer; finishing it → completeProtocol,
// whose effect the deterministic feedback loop folds into today's score.
// A smart suggestion card is pinned at the top — deterministic ranking by
// today's weakest driver; no LLM involved.
// ============================================================
function GuidedProtocols({ pk }: { pk: PillarKey }) {
  const c = useColors();
  const { today, history, score, completeProtocol, protocolCompletions } = useFoodLoop();
  const [active, setActive] = useState<Protocol | null>(null);

  const protocols = protocolProvider.list({ pillar: pk });
  const doneToday = (id: string) =>
    protocolCompletions.some((x) => x.date === today.date && x.protocolId === id);
  const isBreath = (p: Protocol) =>
    !!p.effect.breathworkDone || p.goalTags.includes("atmung");

  const recoverScore = score.pillars.recover.score;
  const suggestion = React.useMemo(
    () => suggestTodayProtocol(today, history, recoverScore, pk, protocols),
    [today, history, recoverScore, pk, protocols],
  );

  const startProtocol = (p: Protocol) => {
    tapFeedback();
    setActive(p);
  };

  return (
    <>
      <SectionTitle text="Geführte Protokolle" />
      <Text style={[styles.captionText, { color: c.secondary, marginTop: -4 }]}>
        Starte eine geführte Sitzung — sie schließt das Protokoll ab und der Effekt
        fließt in den heutigen Score.
      </Text>

      {/* ── Smart Suggestion — pinned top card ── */}
      {suggestion && (
        <Pressable
          onPress={() => startProtocol(suggestion.protocol)}
          style={({ pressed }) => [
            {
              backgroundColor: c.ink,
              borderRadius: c.radiusLg,
              padding: 16,
              marginTop: 8,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
            <View style={{
              backgroundColor: "rgba(255,255,255,0.15)",
              borderRadius: 6,
              paddingHorizontal: 8,
              paddingVertical: 3,
            }}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 10, color: "#fff", letterSpacing: 1.2 }}>
                EMPFOHLEN FÜR HEUTE
              </Text>
            </View>
            {doneToday(suggestion.protocol.id) && (
              <View style={{ backgroundColor: "rgba(255,255,255,0.15)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 10, color: "rgba(255,255,255,0.8)", letterSpacing: 0.5 }}>
                  Heute erledigt
                </Text>
              </View>
            )}
          </View>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: "#fff", letterSpacing: -0.3, marginBottom: 4 }}>
            {suggestion.protocol.title}
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: "rgba(255,255,255,0.72)", lineHeight: 19, marginBottom: 10 }}>
            {suggestion.reason}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: "rgba(255,255,255,0.5)" }}>
              {suggestion.protocol.durationMin} Min
              {isBreath(suggestion.protocol) ? " · Atem-Sitzung" : ""}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Feather name={doneToday(suggestion.protocol.id) ? "rotate-ccw" : "play"} size={13} color="#fff" />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>
                {doneToday(suggestion.protocol.id) ? "Erneut starten" : "Jetzt starten"}
              </Text>
            </View>
          </View>
        </Pressable>
      )}

      {/* ── All protocols list ── */}
      <View style={{ gap: 10, marginTop: suggestion ? 12 : 4 }}>
        {protocols.map((p) => {
          const done = doneToday(p.id);
          const isSuggested = suggestion?.protocol.id === p.id;
          return (
            <View
              key={p.id}
              style={[
                styles.libRow,
                {
                  backgroundColor: c.surface,
                  borderColor: isSuggested ? c.ink : c.border,
                  borderRadius: c.radius,
                  borderWidth: isSuggested ? 1.5 : StyleSheet.hairlineWidth,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text style={[styles.libTitle, { color: c.ink }]}>{p.title}</Text>
                  {done && (
                    <View style={{ backgroundColor: c.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 9, color: c.tertiary, letterSpacing: 0.5 }}>
                        Heute
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.libDetail, { color: c.secondary }]} numberOfLines={2}>
                  {p.summary}
                </Text>
                <Text style={[styles.libMeta, { color: c.tertiary }]}>
                  {p.durationMin} Min · {p.goalTags.join(", ")}
                  {isBreath(p) ? " · Atem-Sitzung" : ""}
                </Text>
              </View>
              <Pressable
                onPress={() => startProtocol(p)}
                style={({ pressed }) => [
                  styles.libBtn,
                  { backgroundColor: c.ink, borderColor: c.ink, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Feather name={done ? "rotate-ccw" : "play"} size={13} color="#fff" />
                <Text style={[styles.libBtnText, { color: "#fff" }]}>
                  {done ? "Erneut" : "Starten"}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>

      <ProtocolPlayer
        protocol={active}
        onClose={() => setActive(null)}
        onComplete={(p) =>
          completeProtocol({
            protocolId: p.id,
            pillar: p.pillar,
            title: p.title,
            effect: p.effect,
          })
        }
      />
    </>
  );
}

function LibraryTab({ pk }: { pk: PillarKey }) {
  const c = useColors();
  const {
    today,
    logWorkoutSession,
    addFoodLog,
    completeProtocol,
    workoutSessions,
    foodLogs,
    protocolCompletions,
  } = useFoodLoop();
  const [search, setSearch] = useState("");

  const exercises =
    pk === "move" ? exerciseProvider.list({ pillar: "move", search }) : [];
  const foods = pk === "fuel" ? foodProvider.list({ search }) : [];
  const protocols = protocolProvider.list({ pillar: pk, search });

  const doneToday = (ids: { protocolId?: string }[], id: string) =>
    ids.some((x) => x.protocolId === id);

  return (
    <View style={{ marginTop: 16, gap: 12 }}>
      <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Feather name="search" size={16} color={c.tertiary} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Bibliothek durchsuchen…"
          placeholderTextColor={c.tertiary}
          style={[styles.searchInput, { color: c.ink }]}
        />
      </View>

      {pk === "move" && (
        <>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable onPress={() => { tapFeedback(); router.push("/run/active?type=easy"); }} style={[styles.libCta, { backgroundColor: c.ink }]}>
              <Feather name="play" size={15} color="#fff" />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>Lauf starten</Text>
            </Pressable>
            <Pressable onPress={() => { tapFeedback(); router.push("/move/builder"); }} style={[styles.libCta, { backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderStrong }]}>
              <Feather name="plus" size={15} color={c.ink} />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Workout bauen</Text>
            </Pressable>
          </View>
          <SectionTitle text={`Übungen (${exercises.length})`} />
          <View style={{ gap: 10 }}>
            {exercises.slice(0, 16).map((e) => (
              <LibraryItem
                key={e.id}
                title={e.name}
                detail={`${e.category} · ${e.difficulty} · Last ${e.loadPerSet}/Satz`}
                meta={e.equipment.length ? e.equipment.join(", ") : "Körpergewicht"}
                actionLabel="Loggen"
                onOpen={() => { tapFeedback(); router.push(`/exercise/${e.id}`); }}
                onAction={() => {
                  tapFeedback();
                  logWorkoutSession({
                    title: e.name,
                    category: e.category,
                    sets: [
                      { id: uid(), exerciseId: e.id, reps: 10, rpe: 7, done: true },
                      { id: uid(), exerciseId: e.id, reps: 10, rpe: 7, done: true },
                      { id: uid(), exerciseId: e.id, reps: 10, rpe: 8, done: true },
                    ],
                    durationMin: 15,
                    load: Math.round(e.loadPerSet * 3),
                    completed: true,
                  });
                }}
              />
            ))}
          </View>
        </>
      )}

      {pk === "fuel" && (
        <>
          <SectionTitle text={`Lebensmittel (${foods.length})`} />
          <View style={{ gap: 10 }}>
            {foods.slice(0, 16).map((f) => (
              <LibraryItem
                key={f.id}
                title={f.name}
                detail={`${f.category} · ${f.servingLabel}`}
                meta={`${f.protein} g P · ${f.fiber} g Ballast · ${f.calories} kcal`}
                actionLabel="Loggen"
                onAction={() => {
                  tapFeedback();
                  addFoodLog({
                    foodItemId: f.id,
                    name: f.name,
                    mealType: "Snack",
                    servings: 1,
                    protein: f.protein,
                    carbs: f.carbs,
                    fat: f.fat,
                    fiber: f.fiber,
                    calories: f.calories,
                    source: "library",
                  });
                }}
              />
            ))}
          </View>
        </>
      )}

      <SectionTitle text={`Protokolle (${protocols.length})`} />
      <View style={{ gap: 10 }}>
        {protocols.map((p) => {
          const done = doneToday(protocolCompletions.filter((x) => x.date === today.date), p.id);
          return (
            <LibraryItem
              key={p.id}
              title={p.title}
              detail={`${p.summary}`}
              meta={`${p.durationMin} Min · ${p.goalTags.join(", ")}`}
              actionLabel={done ? "Erledigt" : pk === "recover" ? "Starten" : "Abschließen"}
              done={done}
              onAction={() => {
                if (done) return;
                tapFeedback();
                if (pk === "recover") {
                  router.push(`/protocol/${p.id}` as any);
                  return;
                }
                completeProtocol({
                  protocolId: p.id,
                  pillar: p.pillar,
                  title: p.title,
                  effect: p.effect,
                });
              }}
            />
          );
        })}
      </View>

      <Text style={[styles.captionText, { color: c.tertiary, marginTop: 4 }]}>
        Heute geloggt: {workoutSessions.filter((s) => s.date === today.date).length} Workouts ·{" "}
        {foodLogs.filter((f) => f.date === today.date).length} Mahlzeiten ·{" "}
        {protocolCompletions.filter((x) => x.date === today.date).length} Protokolle.
        Abgeschlossene Aktionen fließen in den heutigen Score.
      </Text>
    </View>
  );
}

function LibraryItem({
  title,
  detail,
  meta,
  actionLabel,
  onAction,
  onOpen,
  done,
}: {
  title: string;
  detail: string;
  meta: string;
  actionLabel: string;
  onAction: () => void;
  onOpen?: () => void;
  done?: boolean;
}) {
  const c = useColors();
  return (
    <View style={[styles.libRow, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
      <Pressable disabled={!onOpen} onPress={onOpen} style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={[styles.libTitle, { color: c.ink }]}>{title}</Text>
          {onOpen ? <Feather name="chevron-right" size={14} color={c.tertiary} /> : null}
        </View>
        <Text style={[styles.libDetail, { color: c.secondary }]} numberOfLines={2}>{detail}</Text>
        <Text style={[styles.libMeta, { color: c.tertiary }]}>{meta}</Text>
      </Pressable>
      <Pressable
        onPress={onAction}
        style={({ pressed }) => [
          styles.libBtn,
          {
            backgroundColor: done ? "transparent" : c.ink,
            borderColor: done ? c.border : c.ink,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        {done ? <Feather name="check" size={13} color={c.tertiary} /> : null}
        <Text style={[styles.libBtnText, { color: done ? c.tertiary : "#fff" }]}>{actionLabel}</Text>
      </Pressable>
    </View>
  );
}

// Maps a FoodLog source to its Verlauf badge (label + icon). Photo-logged
// items get a camera icon so users can spot AI-analyzed meals at a glance.
function foodLogSourceBadge(
  source: FoodLog["source"],
): { label: string; icon: keyof typeof Feather.glyphMap } | undefined {
  switch (source) {
    case "photo":
      return { label: "Foto-KI", icon: "camera" };
    case "barcode":
      return { label: "Barcode", icon: "maximize" };
    case "search":
      return { label: "Datenbank", icon: "search" };
    case "favorite":
      return { label: "Favorit", icon: "star" };
    case "library":
      return { label: "Bibliothek", icon: "book-open" };
    default:
      return undefined;
  }
}

// ============================================================
// History: logged sessions / meals / protocols per pillar
// ============================================================
// HH:mm clock label from a timestamp.
function clockHM(at: number): string {
  const d = new Date(at);
  return `${d.getHours().toString().padStart(2, "0")}:${d
    .getMinutes()
    .toString()
    .padStart(2, "0")}`;
}

const de1 = (v: number) => v.toFixed(1).replace(".", ",");

type HistoryEntry = {
  id: string;
  at: number;
  date: string;
  title: string;
  meta: string;
  badge?: { label: string; icon: keyof typeof Feather.glyphMap };
  /** HH:mm — present on Fuel entries; gives the chronicle its timeline. */
  time?: string;
  /** Deterministic German explanation — present makes the row expandable. */
  explanation?: string;
  /** Captured Foto-KI thumbnails (data URIs). */
  photoUris?: string[];
  /** Macro totals for the day-header summary (Fuel only). */
  protein?: number;
  calories?: number;
  /** Original FoodLog — present enables the edit sheet on this entry. */
  foodLog?: FoodLog;
  onRemove: () => void;
};

// ── Day label helper (Heute / Gestern / "12. Juli") ──────────────────────────
function histDayLabel(date: string, todayDate: string): string {
  const yesterday = addDaysIso(todayDate, -1);
  if (date === todayDate) return "Heute";
  if (date === yesterday) return "Gestern";
  const d = new Date(`${date}T00:00:00Z`);
  return d.toLocaleDateString("de-DE", { day: "numeric", month: "long", timeZone: "UTC" });
}

// ── Collapsible day section ───────────────────────────────────────────────────
function DaySection({
  date,
  todayDate,
  entries,
  pk,
}: {
  date: string;
  todayDate: string;
  entries: HistoryEntry[];
  pk: PillarKey;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(true);
  const anim = useSharedValue(1);

  const toggle = () => {
    tapFeedback();
    const next = !open;
    setOpen(next);
    if (!reduce) anim.value = withTiming(next ? 1 : 0, { duration: 220 });
    else anim.value = next ? 1 : 0;
  };

  const contentStyle = useAnimatedStyle(() => ({
    maxHeight: interpolate(anim.value, [0, 1], [0, 4000]),
    overflow: "hidden",
    opacity: anim.value,
  }));

  const dayLabel = histDayLabel(date, todayDate);
  const totalProtein = entries.reduce((s, e) => s + (e.protein ?? 0), 0);
  const totalCalories = entries.reduce((s, e) => s + (e.calories ?? 0), 0);
  const hasMacros = pk === "fuel" && totalCalories > 0;

  return (
    <View style={{ gap: 8 }}>
      <Pressable
        onPress={toggle}
        style={[styles.dayHeader, { borderColor: c.border }]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${dayLabel} ${open ? "einklappen" : "ausklappen"}`}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.dayHeaderLabel, { color: c.ink }]}>{dayLabel}</Text>
          {hasMacros ? (
            <Text style={[styles.dayHeaderMeta, { color: c.tertiary }]}>
              {totalProtein} g P · {totalCalories} kcal
            </Text>
          ) : null}
        </View>
        <Feather
          name={open ? "chevron-up" : "chevron-down"}
          size={15}
          color={c.tertiary}
        />
      </Pressable>

      <Animated.View style={contentStyle}>
        <View style={{ gap: 8 }}>
          {entries.map((e) =>
            e.explanation ? (
              <FuelHistoryRow key={e.id} entry={e} />
            ) : (
              <View
                key={e.id}
                style={[styles.libRow, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.histTitleRow}>
                    <Text style={[styles.libTitle, { color: c.ink }]}>{e.title}</Text>
                    {e.badge ? (
                      <View style={[styles.sourceBadge, { borderColor: c.borderStrong }]}>
                        <Feather name={e.badge.icon} size={10} color={c.secondary} />
                        <Text style={[styles.sourceBadgeText, { color: c.secondary }]}>{e.badge.label}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[styles.libMeta, { color: c.tertiary }]}>{e.meta}</Text>
                  <Text style={[styles.libMeta, { color: c.tertiary }]}>{e.time ? `${e.time} Uhr` : e.date}</Text>
                </View>
                <Pressable
                  onPress={() => { tapFeedback(); e.onRemove(); }}
                  hitSlop={8}
                  style={({ pressed }) => [styles.histDel, { opacity: pressed ? 0.6 : 1 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Eintrag entfernen"
                >
                  <Feather name="x" size={16} color={c.tertiary} />
                </Pressable>
              </View>
            ),
          )}
        </View>
      </Animated.View>
    </View>
  );
}

function HistoryTab({ pk }: { pk: PillarKey }) {
  const c = useColors();
  const {
    today: todayMetrics,
    workoutSessions,
    runSessions,
    foodLogs,
    mealPlanLogs,
    fuelIntakes,
    protocolCompletions,
    removeWorkoutSession,
    removeRunSession,
    removeFoodLog,
    removeMealPlanLog,
    removeFuelIntake,
    removeProtocolCompletion,
  } = useFoodLoop();

  const todayDate = todayMetrics.date;
  const entries: HistoryEntry[] = [];

  if (pk === "move") {
    for (const s of workoutSessions) {
      entries.push({
        id: s.id,
        at: s.at,
        date: s.date,
        title: s.title,
        meta: `${s.category} · ${s.durationMin} Min · Last ${s.load}`,
        onRemove: () => removeWorkoutSession(s.id),
      });
    }
    for (const r of runSessions) {
      entries.push({
        id: r.id,
        at: r.at,
        date: r.date,
        title: `Lauf · ${r.kind}`,
        meta: `${r.distanceKm.toFixed(1)} km · ${r.durationMin} Min · Last ${r.load}`,
        onRemove: () => removeRunSession(r.id),
      });
    }
  }
  if (pk === "fuel") {
    // Foto/Barcode/Suche food logs.
    for (const f of foodLogs) {
      entries.push({
        id: f.id,
        at: f.at,
        date: f.date,
        title: f.name,
        meta: `${f.mealType} · ${f.protein} g P · ${f.fiber} g Ballast · ${f.calories} kcal`,
        badge: foodLogSourceBadge(f.source),
        time: clockHM(f.at),
        explanation: buildFuelExplanation({ type: "food", log: f }),
        photoUris: f.photoUris,
        protein: f.protein,
        calories: f.calories,
        foodLog: f,
        onRemove: () => removeFoodLog(f.id),
      });
    }
    // Meals adopted from the Ernährungsplan.
    for (const m of mealPlanLogs) {
      entries.push({
        id: m.id,
        at: m.at,
        date: m.date,
        title: m.name,
        meta: `${m.mealType} · ${m.protein} g P · ${m.carbs} g KH · ${m.calories} kcal`,
        badge: { label: "Plan", icon: "calendar" },
        time: clockHM(m.at),
        explanation: buildFuelExplanation({ type: "mealPlan", log: m }),
        protein: m.protein,
        calories: m.calories,
        onRemove: () => removeMealPlanLog(m.id),
      });
    }
    // Hydration / caffeine / supplement / fermented / prebiotic intakes.
    // Per-day cumulative liters for hydration, so each row can show the running
    // fill level at the moment it was logged.
    const hydrationCumulative = new Map<string, number>();
    const hydrationByDay = new Map<string, number>();
    for (const i of [...fuelIntakes]
      .filter((x) => x.kind === "hydration")
      .sort((a, b) => a.at - b.at)) {
      const prior = hydrationByDay.get(i.date) ?? 0;
      const running = prior + i.amount;
      hydrationByDay.set(i.date, running);
      hydrationCumulative.set(i.id, running);
    }
    for (const i of fuelIntakes) {
      const badge = fuelIntakeBadge(i.kind);
      let meta: string;
      if (i.kind === "hydration") meta = `${de1(i.amount)} L Wasser`;
      else if (i.kind === "caffeine") meta = `${Math.round(i.amount)} mg Koffein`;
      else if (i.kind === "supplement") meta = `${i.label} · Supplement`;
      else if (i.kind === "fermented") meta = `${i.label} · fermentiert`;
      else meta = `${i.label} · präbiotisch`;
      entries.push({
        id: i.id,
        at: i.at,
        date: i.date,
        title: i.label,
        meta,
        badge,
        time: clockHM(i.at),
        explanation: buildFuelExplanation({
          type: "intake",
          intake: i,
          context: { dayTotalLiters: hydrationCumulative.get(i.id) },
        }),
        onRemove: () => removeFuelIntake(i.id),
      });
    }
  }
  for (const p of protocolCompletions.filter((x) => x.pillar === pk)) {
    entries.push({
      id: p.id,
      at: p.at,
      date: p.date,
      title: p.title,
      meta: `Protokoll abgeschlossen`,
      onRemove: () => removeProtocolCompletion(p.id),
    });
  }

  entries.sort((a, b) => b.at - a.at);

  if (!entries.length) {
    return (
      <View style={{ marginTop: 16 }}>
        <View style={[styles.emptyCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <Feather name="clock" size={22} color={c.tertiary} />
          <Text style={[styles.emptyTitle, { color: c.ink }]}>Noch kein Verlauf</Text>
          <Text style={[styles.emptyBody, { color: c.secondary }]}>
            {pk === "fuel"
              ? "Logge Lebensmittel per Suche, Barcode oder Foto-KI, übernimm Mahlzeiten aus dem Plan oder tracke Hydration & Supplemente — alles erscheint hier mit Uhrzeit und Erklärung."
              : "Schließe in der Library Aktionen ab — sie erscheinen hier und fließen in den heutigen Score."}
          </Text>
        </View>
      </View>
    );
  }

  // Group entries by date, newest date first. Within each date entries are
  // already sorted by `at` descending (from the sort above).
  const grouped = entries.reduce<Record<string, HistoryEntry[]>>((acc, e) => {
    (acc[e.date] ??= []).push(e);
    return acc;
  }, {});
  const dates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  return (
    <View style={{ marginTop: 16, gap: 16 }}>
      {dates.map((d) => (
        <DaySection
          key={d}
          date={d}
          todayDate={todayDate}
          entries={grouped[d]!}
          pk={pk}
        />
      ))}
    </View>
  );
}

// ── Edit sheet for FoodLog entries (#269) ────────────────────────────────────
const MEAL_TYPE_OPTIONS: FoodLog["mealType"][] = ["Frühstück", "Mittag", "Abend", "Snack"];

function EditFoodLogSheet({
  visible,
  foodLog,
  onSave,
  onClose,
}: {
  visible: boolean;
  foodLog: FoodLog | null;
  onSave: (
    id: string,
    patch: Partial<Pick<FoodLog, "mealType" | "servings" | "grams" | "protein" | "carbs" | "fat" | "fiber" | "calories">>,
  ) => void;
  onClose: () => void;
}) {
  const c = useColors();
  const [mealType, setMealType] = useState<FoodLog["mealType"]>("Mittag");
  const [quantityText, setQuantityText] = useState("");

  React.useEffect(() => {
    if (visible && foodLog) {
      setMealType(foodLog.mealType);
      setQuantityText(
        foodLog.grams != null ? String(foodLog.grams) : String(foodLog.servings),
      );
    }
  }, [visible, foodLog]);

  const isGramBased = foodLog?.grams != null;

  // Compute preview macros from the entered quantity.
  const computedMacros = React.useMemo(() => {
    if (!foodLog) return null;
    if (isGramBased) {
      const newG = Math.max(1, Math.min(2000, parseInt(quantityText, 10) || foodLog.grams!));
      const ratio = newG / foodLog.grams!;
      return {
        grams: newG,
        servings: foodLog.servings,
        protein: Math.round(foodLog.protein * ratio),
        carbs: Math.round(foodLog.carbs * ratio),
        fat: Math.round(foodLog.fat * ratio),
        fiber: Math.round(foodLog.fiber * ratio),
        calories: Math.round(foodLog.calories * ratio),
      };
    } else {
      const newS = Math.max(0.25, Math.min(20, parseFloat(quantityText) || foodLog.servings));
      const ratio = newS / foodLog.servings;
      return {
        grams: undefined as undefined,
        servings: newS,
        protein: Math.round(foodLog.protein * ratio),
        carbs: Math.round(foodLog.carbs * ratio),
        fat: Math.round(foodLog.fat * ratio),
        fiber: Math.round(foodLog.fiber * ratio),
        calories: Math.round(foodLog.calories * ratio),
      };
    }
  }, [foodLog, isGramBased, quantityText]);

  const handleSave = () => {
    if (!foodLog || !computedMacros) return;
    const patch: Partial<Pick<FoodLog, "mealType" | "servings" | "grams" | "protein" | "carbs" | "fat" | "fiber" | "calories">> = {
      mealType,
      servings: computedMacros.servings,
      protein: computedMacros.protein,
      carbs: computedMacros.carbs,
      fat: computedMacros.fat,
      fiber: computedMacros.fiber,
      calories: computedMacros.calories,
    };
    if (isGramBased) patch.grams = computedMacros.grams;
    onSave(foodLog.id, patch);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={styles.editSheetOverlay} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.editSheetKAV}
      >
        <View style={[styles.editSheet, { backgroundColor: c.background }]}>
          <View style={[styles.sheetHandle, { backgroundColor: c.border }]} />

          <View style={[styles.editSheetHeader, { borderBottomColor: c.border }]}>
            <Text style={[styles.editSheetTitle, { color: c.ink }]} numberOfLines={1}>
              {foodLog?.name ?? "Eintrag bearbeiten"}
            </Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Schließen">
              <Feather name="x" size={20} color={c.secondary} />
            </Pressable>
          </View>

          {/* Mahlzeittyp */}
          <Text style={[styles.editSheetLabel, { color: c.secondary }]}>Mahlzeit</Text>
          <View style={styles.mealTypeRow}>
            {MEAL_TYPE_OPTIONS.map((mt) => (
              <Pressable
                key={mt}
                onPress={() => { tapFeedback(); setMealType(mt); }}
                style={[
                  styles.mealTypeChip,
                  { borderColor: mealType === mt ? c.ink : c.border, backgroundColor: mealType === mt ? c.ink : c.surface },
                ]}
              >
                <Text style={[styles.mealTypeChipText, { color: mealType === mt ? c.primaryForeground : c.secondary }]}>
                  {mt}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Menge */}
          <Text style={[styles.editSheetLabel, { color: c.secondary, marginTop: 16 }]}>
            {isGramBased ? "Menge (g)" : "Portionen"}
          </Text>
          <View style={[styles.editSheetInput, { borderColor: c.border, backgroundColor: c.surface }]}>
            <TextInput
              value={quantityText}
              onChangeText={setQuantityText}
              keyboardType="decimal-pad"
              style={[styles.editSheetInputText, { color: c.ink }]}
              placeholder={isGramBased ? "100" : "1"}
              placeholderTextColor={c.tertiary}
            />
            <Text style={[styles.editSheetUnit, { color: c.tertiary }]}>
              {isGramBased ? "g" : "×"}
            </Text>
          </View>

          {/* Makro-Vorschau */}
          {computedMacros ? (
            <View style={[styles.editMacroRow, { borderColor: c.border }]}>
              <Text style={[styles.editMacroItem, { color: c.ink }]}>{computedMacros.calories} kcal</Text>
              <Text style={[styles.editMacroSep, { color: c.border }]}>·</Text>
              <Text style={[styles.editMacroItem, { color: c.ink }]}>{computedMacros.protein} g P</Text>
              <Text style={[styles.editMacroSep, { color: c.border }]}>·</Text>
              <Text style={[styles.editMacroItem, { color: c.ink }]}>{computedMacros.carbs} g K</Text>
              <Text style={[styles.editMacroSep, { color: c.border }]}>·</Text>
              <Text style={[styles.editMacroItem, { color: c.ink }]}>{computedMacros.fat} g F</Text>
            </View>
          ) : null}

          <Pressable
            onPress={handleSave}
            style={({ pressed }) => [
              styles.editSaveBtn,
              { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1, marginTop: 20 },
            ]}
          >
            <Feather name="check" size={16} color="#fff" />
            <Text style={styles.editSaveBtnText}>Speichern</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// One expandable Fuel-Verlauf row: tap the chevron to reveal a deterministic
// German explanation, optional Foto-KI thumbnails, and the delete / edit actions.
function FuelHistoryRow({ entry }: { entry: HistoryEntry }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const { updateFoodLog } = useFoodLoop();
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const rot = useSharedValue(0);
  const chevStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rot.value}deg` }],
  }));
  const toggle = () => {
    tapFeedback();
    const next = !open;
    setOpen(next);
    // Reduced motion: no chevron spin, just show/hide the panel.
    if (!reduce) rot.value = withTiming(next ? 90 : 0, { duration: 180 });
  };

  return (
    <View style={[styles.fuelHistCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
      <Pressable
        onPress={toggle}
        style={styles.fuelHistHead}
        accessibilityRole="button"
        accessibilityLabel={open ? `${entry.title} – Details ausblenden` : `${entry.title} – Details anzeigen`}
        accessibilityState={{ expanded: open }}
      >
        <View style={{ flex: 1 }}>
          <View style={styles.histTitleRow}>
            <Text style={[styles.libTitle, { color: c.ink }]}>{entry.title}</Text>
            {entry.badge ? (
              <View style={[styles.sourceBadge, { borderColor: c.borderStrong }]}>
                <Feather name={entry.badge.icon} size={10} color={c.secondary} />
                <Text style={[styles.sourceBadgeText, { color: c.secondary }]}>{entry.badge.label}</Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.libMeta, { color: c.tertiary }]}>{entry.meta}</Text>
          <Text style={[styles.libMeta, { color: c.tertiary }]}>
            {entry.time ? `${entry.time} Uhr · ${entry.date}` : entry.date}
          </Text>
        </View>
        {reduce ? (
          <Feather name={open ? "chevron-down" : "chevron-right"} size={18} color={c.tertiary} />
        ) : (
          <Animated.View style={chevStyle}>
            <Feather name="chevron-right" size={18} color={c.tertiary} />
          </Animated.View>
        )}
      </Pressable>

      {open ? (
        <View style={styles.fuelHistDetail}>
          <Text style={[styles.fuelExplText, { color: c.secondary }]}>{entry.explanation}</Text>
          {entry.photoUris && entry.photoUris.length ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {entry.photoUris.map((uri, idx) => (
                <Image
                  key={idx}
                  source={{ uri }}
                  style={[styles.fuelPhotoThumb, { borderColor: c.border }]}
                  resizeMode="cover"
                />
              ))}
            </ScrollView>
          ) : null}
          <View style={styles.fuelHistActions}>
            {entry.foodLog ? (
              <Pressable
                onPress={() => { tapFeedback(); setEditOpen(true); }}
                hitSlop={8}
                style={({ pressed }) => [styles.fuelDeleteBtn, { opacity: pressed ? 0.6 : 1 }]}
                accessibilityRole="button"
                accessibilityLabel="Eintrag bearbeiten"
              >
                <Feather name="edit-2" size={14} color={c.secondary} />
                <Text style={[styles.fuelDeleteText, { color: c.secondary }]}>Bearbeiten</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => { tapFeedback(); entry.onRemove(); }}
              hitSlop={8}
              style={({ pressed }) => [styles.fuelDeleteBtn, { opacity: pressed ? 0.6 : 1 }]}
              accessibilityRole="button"
              accessibilityLabel="Eintrag entfernen"
            >
              <Feather name="trash-2" size={14} color={c.tertiary} />
              <Text style={[styles.fuelDeleteText, { color: c.tertiary }]}>Entfernen</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {entry.foodLog ? (
        <EditFoodLogSheet
          visible={editOpen}
          foodLog={entry.foodLog}
          onSave={(id, patch) => updateFoodLog(id, patch)}
          onClose={() => setEditOpen(false)}
        />
      ) : null}
    </View>
  );
}

function fmtH(min: number) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${h}h ${m.toString().padStart(2, "0")}m`;
}

function sparkValue(pk: PillarKey, d: DayMetrics): number {
  switch (pk) {
    case "recover":
      return clamp((d.hrv / 80) * 100);
    case "move":
      return clamp((d.steps / 12000) * 100);
    case "fuel":
      return clamp((d.protein / 140) * 100);
    case "mind":
      return clamp(((5 - d.stress) / 4) * 100);
  }
}

// ============================================================
// NutritionGoalsSheet — "Ziele anpassen" modal for Fuel pillar
// ============================================================
function NutritionGoalsSheet({
  visible,
  healthProfile,
  onSave,
  onClose,
}: {
  visible: boolean;
  healthProfile: HealthProfile;
  onSave: (patch: { proteinTarget: number; calorieTarget: number; waterGoalL: number }) => void;
  onClose: () => void;
}) {
  const c = useColors();
  const [protein, setProtein] = React.useState(String(healthProfile.nutrition.proteinTarget));
  const [calories, setCalories] = React.useState(String(healthProfile.nutrition.calorieTarget));
  const [water, setWater] = React.useState(String(healthProfile.nutrition.waterGoalL));

  // Sync inputs when the profile changes externally.
  React.useEffect(() => {
    if (visible) {
      setProtein(String(healthProfile.nutrition.proteinTarget));
      setCalories(String(healthProfile.nutrition.calorieTarget));
      setWater(String(healthProfile.nutrition.waterGoalL));
    }
  }, [visible, healthProfile.nutrition.proteinTarget, healthProfile.nutrition.calorieTarget, healthProfile.nutrition.waterGoalL]);

  const handleSave = () => {
    const p = Math.max(0, Math.round(parseFloat(protein) || healthProfile.nutrition.proteinTarget));
    const cal = Math.max(0, Math.round(parseFloat(calories) || healthProfile.nutrition.calorieTarget));
    const w = Math.max(0, parseFloat(water) || healthProfile.nutrition.waterGoalL);
    onSave({ proteinTarget: p, calorieTarget: cal, waterGoalL: Math.round(w * 10) / 10 });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)" }} onPress={onClose} />
      <View style={{ backgroundColor: c.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 40 }}>
        <View style={[styles.sheetHandle, { backgroundColor: c.border }]} />
        <View style={[styles.sheetHeader, { borderBottomColor: c.border, paddingHorizontal: 0, marginBottom: 20 }]}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3 }}>Ziele anpassen</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Feather name="x" size={20} color={c.secondary} />
          </Pressable>
        </View>

        <View style={{ gap: 16 }}>
          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>Protein-Ziel (g / Tag)</Text>
            <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
              <TextInput
                value={protein}
                onChangeText={setProtein}
                keyboardType="numeric"
                placeholder="130"
                placeholderTextColor={c.tertiary}
                style={[styles.searchInput, { color: c.ink }]}
              />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>g</Text>
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>Kalorien-Ziel (kcal / Tag)</Text>
            <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
              <TextInput
                value={calories}
                onChangeText={setCalories}
                keyboardType="numeric"
                placeholder="2250"
                placeholderTextColor={c.tertiary}
                style={[styles.searchInput, { color: c.ink }]}
              />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>kcal</Text>
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>Hydrationsziel (L / Tag)</Text>
            <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
              <TextInput
                value={water}
                onChangeText={setWater}
                keyboardType="decimal-pad"
                placeholder="2.5"
                placeholderTextColor={c.tertiary}
                style={[styles.searchInput, { color: c.ink }]}
              />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>L</Text>
            </View>
          </View>
        </View>

        <Pressable
          onPress={() => { tapFeedback(); handleSave(); }}
          style={({ pressed }) => ({
            backgroundColor: c.ink,
            borderRadius: 14,
            paddingVertical: 15,
            alignItems: "center" as const,
            marginTop: 24,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.primaryForeground }}>Speichern</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

// ============================================================
// FavoriteTweakSheet — pre-filled edit sheet for re-logging a favourite.
// The original favourite is never mutated. On confirm a new FoodLog per food
// item is created (with a fresh id and today's date) via addFoodLog.
// ============================================================
const MEAL_TYPES: MealFavorite["mealType"][] = ["Frühstück", "Mittag", "Abend", "Snack"];

function FavoriteTweakSheet({
  visible,
  favorite,
  onClose,
}: {
  visible: boolean;
  favorite: MealFavorite | null;
  onClose: () => void;
}) {
  const c = useColors();
  const { addFoodLog } = useFoodLoop();

  const [mealType, setMealType] = React.useState<MealFavorite["mealType"]>("Snack");
  const [servingsMap, setServingsMap] = React.useState<Record<number, number>>({});
  // macroOverride: per-food, per-key string overrides; undefined = use scaled value
  const [macroOverride, setMacroOverride] = React.useState<
    Record<number, { protein?: string; calories?: string; carbs?: string; fat?: string; fiber?: string }>
  >({});

  React.useEffect(() => {
    if (favorite) {
      setMealType(favorite.mealType);
      const map: Record<number, number> = {};
      favorite.foods.forEach((_, i) => { map[i] = 1; });
      setServingsMap(map);
      setMacroOverride({});
    }
  }, [favorite]);

  if (!favorite) return null;

  const scaledFoods = favorite.foods.map((food, i) => {
    const s = servingsMap[i] ?? 1;
    const base = {
      scaledServings: s,
      scaledProtein: Math.round(food.protein * food.servings * s),
      scaledCalories: Math.round(food.calories * food.servings * s),
      scaledFiber: Math.round(food.fiber * food.servings * s * 10) / 10,
      scaledCarbs: Math.round(food.carbs * food.servings * s),
      scaledFat: Math.round(food.fat * food.servings * s),
    };
    const ov = macroOverride[i] ?? {};
    return {
      ...food,
      ...base,
      scaledProtein: ov.protein !== undefined ? (parseFloat(ov.protein) || base.scaledProtein) : base.scaledProtein,
      scaledCalories: ov.calories !== undefined ? (parseFloat(ov.calories) || base.scaledCalories) : base.scaledCalories,
      scaledCarbs: ov.carbs !== undefined ? (parseFloat(ov.carbs) || base.scaledCarbs) : base.scaledCarbs,
      scaledFat: ov.fat !== undefined ? (parseFloat(ov.fat) || base.scaledFat) : base.scaledFat,
      scaledFiber: ov.fiber !== undefined ? (parseFloat(ov.fiber) || base.scaledFiber) : base.scaledFiber,
      // Keep raw string for TextInput controlled state
      ovProtein: ov.protein ?? String(base.scaledProtein),
      ovCalories: ov.calories ?? String(base.scaledCalories),
      ovCarbs: ov.carbs ?? String(base.scaledCarbs),
      ovFat: ov.fat ?? String(base.scaledFat),
      ovFiber: ov.fiber ?? String(base.scaledFiber),
    };
  });
  const totalProtein = scaledFoods.reduce((s, f) => s + Math.round(f.scaledProtein), 0);
  const totalCalories = scaledFoods.reduce((s, f) => s + Math.round(f.scaledCalories), 0);

  const setOverride = (i: number, key: "protein"|"calories"|"carbs"|"fat"|"fiber", val: string) => {
    setMacroOverride((m) => ({ ...m, [i]: { ...(m[i] ?? {}), [key]: val } }));
  };

  const handleLog = () => {
    tapFeedback();
    const now = Date.now();
    scaledFoods.forEach((food, i) => {
      addFoodLog({
        foodItemId: food.foodItemId,
        name: food.name,
        mealType,
        servings: food.scaledServings * food.servings,
        protein: Math.round(food.scaledProtein),
        carbs: Math.round(food.scaledCarbs),
        fat: Math.round(food.scaledFat),
        fiber: Math.round(food.scaledFiber * 10) / 10,
        calories: Math.round(food.scaledCalories),
        source: "favorite",
      });
      void i; void now;
    });
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)" }} onPress={onClose} />
      <View style={{ backgroundColor: c.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 40, maxHeight: "75%" }}>
        <View style={[styles.sheetHandle, { backgroundColor: c.border }]} />
        <View style={[styles.sheetHeader, { borderBottomColor: c.border, paddingHorizontal: 0, marginBottom: 16 }]}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3 }} numberOfLines={1}>
            {favorite.name}
          </Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Feather name="x" size={20} color={c.secondary} />
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 320 }}>
          {/* Meal type selector */}
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.tertiary, marginBottom: 8, letterSpacing: 0.4 }}>MAHLZEIT-TYP</Text>
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
            {MEAL_TYPES.map((mt) => (
              <Pressable
                key={mt}
                onPress={() => { tapFeedback(); setMealType(mt); }}
                style={({ pressed }) => ({
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: mealType === mt ? c.ink : c.border,
                  backgroundColor: mealType === mt ? c.ink : c.surface,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: mealType === mt ? c.primaryForeground : c.secondary }}>
                  {mt}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Per-food servings adjuster + direct macro edit */}
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.tertiary, marginBottom: 8, letterSpacing: 0.4 }}>PORTIONEN & MAKROS</Text>
          {scaledFoods.map((food, i) => (
            <View key={i} style={{ marginBottom: 10, backgroundColor: c.surfaceSunken, borderRadius: 12, overflow: "hidden" }}>
              {/* Serving row */}
              <View style={[styles.loggedRow, { backgroundColor: "transparent" }]}>
                <Text style={[styles.loggedName, { color: c.ink, flex: 1 }]} numberOfLines={1}>{food.name}</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Pressable
                    onPress={() => {
                      tapFeedback();
                      setServingsMap((m) => ({ ...m, [i]: Math.max(0.5, (m[i] ?? 1) - 0.5) }));
                      setMacroOverride((m) => { const n = { ...m }; delete n[i]; return n; });
                    }}
                    hitSlop={8}
                    style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" }}
                  >
                    <Feather name="minus" size={12} color={c.ink} />
                  </Pressable>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink, minWidth: 24, textAlign: "center" }}>
                    {(servingsMap[i] ?? 1).toString().replace(".", ",")}x
                  </Text>
                  <Pressable
                    onPress={() => {
                      tapFeedback();
                      setServingsMap((m) => ({ ...m, [i]: (m[i] ?? 1) + 0.5 }));
                      setMacroOverride((m) => { const n = { ...m }; delete n[i]; return n; });
                    }}
                    hitSlop={8}
                    style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" }}
                  >
                    <Feather name="plus" size={12} color={c.ink} />
                  </Pressable>
                </View>
              </View>
              {/* Macro edit row */}
              <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: 12, paddingBottom: 10 }}>
                {([ ["P", "protein", food.ovProtein], ["kcal", "calories", food.ovCalories],
                    ["K", "carbs", food.ovCarbs], ["F", "fat", food.ovFat], ["Bal", "fiber", food.ovFiber],
                ] as const).map(([label, key, val]) => (
                  <View key={key} style={{ flex: 1, alignItems: "center", gap: 2 }}>
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 9, color: c.tertiary }}>{label}</Text>
                    <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: 8, paddingHorizontal: 4, paddingVertical: 3, width: "100%", alignItems: "center" }}>
                      <TextInput
                        value={val}
                        onChangeText={(t) => setOverride(i, key as "protein"|"calories"|"carbs"|"fat"|"fiber", t)}
                        keyboardType="decimal-pad"
                        style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink, width: "100%", textAlign: "center", padding: 0 }}
                        selectTextOnFocus
                      />
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>

        {/* Totals + confirm */}
        <View style={{ marginTop: 16, gap: 12 }}>
          <View style={{ flexDirection: "row", justifyContent: "center", gap: 20 }}>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
              <Text style={{ fontFamily: "Inter_700Bold", color: c.ink }}>{totalProtein}g</Text> Protein
            </Text>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
              <Text style={{ fontFamily: "Inter_700Bold", color: c.ink }}>{totalCalories}</Text> kcal
            </Text>
          </View>
          <Pressable
            onPress={handleLog}
            style={({ pressed }) => ({
              backgroundColor: c.ink,
              borderRadius: 14,
              paddingVertical: 15,
              alignItems: "center" as const,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.primaryForeground }}>
              Jetzt loggen
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}


const styles = StyleSheet.create({
  loopActiveCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  loopActiveTitle: { fontFamily: "Inter_600SemiBold", fontSize: 13.5 },
  loopActiveSub: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 1 },
  loopCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 12,
  },
  loopCardHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  loopCardLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  loopCardTitle: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  loopCardSub: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 1 },
  loopCardCta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
  },
  loopCardCtaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13.5, color: "#fff" },
  overviewHero: {
    borderRadius: 24,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  overviewHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  primaryAction: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 18,
    backgroundColor: "#fff",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 14,
  },
  heroSuggestCard: {
    marginTop: 14,
    borderRadius: 16,
    padding: 14,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.18)",
  },
  heroSuggestKicker: {
    fontFamily: "Inter_700Bold",
    fontSize: 10.5,
    letterSpacing: 1.2,
    color: "rgba(255,255,255,0.65)",
  },
  heroSuggestName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    letterSpacing: -0.2,
    color: "#fff",
  },
  heroSuggestMacros: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 17,
    color: "rgba(255,255,255,0.65)",
    marginTop: 2,
  },
  heroSuggestBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#fff",
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
  },
  heroSuggestFoot: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: "rgba(255,255,255,0.5)",
    marginTop: 10,
  },
  detailToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  hero: {
    alignItems: "center",
    padding: 24,
    borderWidth: StyleSheet.hairlineWidth,
  },
  shareBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  spark: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
  },
  bars: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 5,
    height: 90,
  },
  barCol: { flex: 1, height: "100%", justifyContent: "flex-end" },
  metricCard: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  protocol: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  avoid: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    borderRadius: 14,
    marginTop: 16,
  },
  protocolCta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    marginTop: 16,
  },

  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowStart: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  bodyText: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19 },
  captionText: { fontFamily: "Inter_400Regular", fontSize: 11, lineHeight: 16 },

  factorLabel: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  factorPct: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  factorDetail: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17, marginTop: 5 },

  protoRow: {
    flexDirection: "row",
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 12,
  },
  protoName: { fontFamily: "Inter_700Bold", fontSize: 14 },
  protoDetail: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17, marginTop: 4 },
  protoDelta: { fontFamily: "Inter_700Bold", fontSize: 16 },
  protoUnit: { fontFamily: "Inter_500Medium", fontSize: 10, marginTop: 2 },

  bigPct: { fontFamily: "Inter_700Bold", fontSize: 30, letterSpacing: -1 },
  capRow: { flexDirection: "row", gap: 6 },
  capPip: { flex: 1, height: 6, borderRadius: 999 },

  zoneRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    gap: 10,
  },
  zoneLabel: { fontFamily: "Inter_600SemiBold", fontSize: 13, flexShrink: 1 },
  windTime: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    width: 52,
    fontVariant: ["tabular-nums"],
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  connectCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  zoneBpm: { fontFamily: "Inter_500Medium", fontSize: 12 },

  subLabel: { fontFamily: "Inter_600SemiBold", fontSize: 13, marginTop: 16, marginBottom: 10 },
  runKindRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  runChip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 12 },
  nextRunCard: { borderWidth: 1, padding: 14, marginTop: 12 },
  gateInline: { flexDirection: "row", gap: 8, alignItems: "flex-start", borderWidth: 1, borderRadius: 10, padding: 10, marginTop: 10 },
  inlineCta: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 13, borderRadius: 12, marginTop: 12 },

  gutPill: { borderRadius: 12, padding: 10, alignItems: "center", gap: 4 },
  gutCompareBox: { borderRadius: 10, padding: 10, alignItems: "center", gap: 4 },
  volTrack: { height: 6, borderRadius: 3, marginTop: 5, overflow: "hidden" },
  volFill: { height: 6, borderRadius: 3 },

  dayChip: {
    flexDirection: "column",
    alignItems: "center",
    gap: 3,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
    minWidth: 54,
  },
  dayChipLabel: { fontFamily: "Inter_600SemiBold", fontSize: 12 },

  mealChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  mealChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 11,
  },
  mealChipText: { fontFamily: "Inter_500Medium", fontSize: 12 },
  customAdd: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  customForm: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  customInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
  },
  customMacroRow: { flexDirection: "row", gap: 8 },
  customMacroField: { flex: 1, gap: 6 },
  customMacroLabel: { fontFamily: "Inter_500Medium", fontSize: 11 },
  customActions: { flexDirection: "row", gap: 8, marginTop: 2 },
  customCancel: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingVertical: 11,
  },
  customSubmit: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingVertical: 11,
  },
  loggedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    padding: 12,
  },
  loggedName: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  loggedMacros: { fontFamily: "Inter_400Regular", fontSize: 11, marginTop: 2 },
  weightInput: {
    fontFamily: "Inter_400Regular",
    fontSize: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  weightSaveBtn: {
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },

  planTotals: { flexDirection: "row", gap: 8 },
  planTotal: {
    flex: 1,
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 10,
  },
  planTotalLabel: { fontFamily: "Inter_500Medium", fontSize: 10, textTransform: "uppercase", letterSpacing: 0.4 },
  planTotalValue: { fontFamily: "Inter_700Bold", fontSize: 20, letterSpacing: -0.5, marginTop: 2 },
  planTotalTarget: { fontFamily: "Inter_400Regular", fontSize: 10, marginTop: 1 },
  planMeal: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 14,
  },
  planMealTitle: { fontFamily: "Inter_700Bold", fontSize: 15 },
  planMealMacros: { fontFamily: "Inter_500Medium", fontSize: 11 },
  planFood: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 13 },
  planFoodServing: { fontFamily: "Inter_400Regular", fontSize: 11, marginLeft: 8 },
  planRationale: { fontFamily: "Inter_400Regular", fontSize: 11, lineHeight: 16, marginTop: 10 },
  planLogBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 9,
    marginTop: 12,
  },

  goalCard: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 12 },
  goalTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  goalRow: { gap: 6 },
  goalRowHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  goalLabel: { fontFamily: "Inter_500Medium", fontSize: 13 },
  goalValue: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  trackerChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  trackerChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  servingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  servingLabel: { fontFamily: "Inter_500Medium", fontSize: 13 },
  servingStepper: { flexDirection: "row", alignItems: "center", gap: 14 },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  servingValue: { fontFamily: "Inter_700Bold", fontSize: 16, minWidth: 18, textAlign: "center" },
  trackerGroupLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  trackerGroupHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  favSaveLink: { flexDirection: "row", alignItems: "center", gap: 4 },
  favSaveLinkText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  favSaveRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  favNameInput: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    padding: 0,
  },
  favActions: { flexDirection: "row", alignItems: "center", gap: 12 },

  microName: { fontFamily: "Inter_500Medium", fontSize: 13 },
  microPct: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  microLink: { fontFamily: "Inter_400Regular", fontSize: 10, marginTop: 3 },

  mealSlot: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  mealTime: { fontFamily: "Inter_700Bold", fontSize: 14 },

  miniCard: { padding: 16, borderWidth: StyleSheet.hairlineWidth },
  miniLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  miniHeadline: { fontFamily: "Inter_700Bold", fontSize: 16, letterSpacing: -0.2 },
  miniBody: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19, marginTop: 4 },
  nextAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  nextLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 3,
  },
  nextText: { fontFamily: "Inter_700Bold", fontSize: 15 },

  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  searchInput: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 14, padding: 0 },

  libRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
  },
  libTitle: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  libDetail: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17, marginTop: 3 },
  libMeta: { fontFamily: "Inter_400Regular", fontSize: 11, marginTop: 3 },
  libBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  libBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  libCta: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 13, borderRadius: 12 },
  histDel: { padding: 4 },
  fuelHistCard: { borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  fuelHistHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  fuelHistDetail: { marginTop: 12, gap: 10 },
  fuelExplText: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19 },
  fuelPhotoThumb: { width: 80, height: 80, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  fuelDeleteBtn: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 2 },
  fuelDeleteText: { fontFamily: "Inter_500Medium", fontSize: 12 },
  fuelHistActions: { flexDirection: "row", alignItems: "center", gap: 16, flexWrap: "wrap" },
  histTitleRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  // Day-grouped history sections
  dayHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dayHeaderLabel: { fontFamily: "Inter_700Bold", fontSize: 14 },
  dayHeaderMeta: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 1 },
  // EditFoodLog sheet
  editSheetOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.40)" },
  editSheetKAV: { position: "absolute", left: 0, right: 0, bottom: 0 },
  editSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingBottom: 36,
    paddingTop: 12,
  },
  editSheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 16,
    marginBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  editSheetTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16, flex: 1, marginRight: 12 },
  editSheetLabel: { fontFamily: "Inter_500Medium", fontSize: 12, marginBottom: 8 },
  editSheetInput: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
  },
  editSheetInputText: { fontFamily: "Inter_500Medium", fontSize: 16, flex: 1 },
  editSheetUnit: { fontFamily: "Inter_400Regular", fontSize: 14 },
  editMacroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginTop: 12,
    flexWrap: "wrap",
  },
  editMacroItem: { fontFamily: "Inter_500Medium", fontSize: 12 },
  editMacroSep: { fontFamily: "Inter_400Regular", fontSize: 12 },
  editSaveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
  },
  editSaveBtnText: { fontFamily: "Inter_700Bold", fontSize: 14, color: "#fff" },
  mealTypeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  mealTypeChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  mealTypeChipText: { fontFamily: "Inter_500Medium", fontSize: 13 },
  sourceBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingVertical: 2,
    paddingHorizontal: 7,
  },
  sourceBadgeText: { fontFamily: "Inter_600SemiBold", fontSize: 10 },

  emptyCard: {
    alignItems: "center",
    gap: 8,
    padding: 28,
    borderWidth: StyleSheet.hairlineWidth,
  },
  emptyTitle: { fontFamily: "Inter_700Bold", fontSize: 16 },
  emptyBody: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19, textAlign: "center" },

  toolRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 12,
  },
  toolIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  toolTitle: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  toolDetail: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17, marginTop: 2 },
  soonTag: { borderWidth: 1, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 8 },
  soonText: { fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 0.6 },

  journalInput: {
    minHeight: 88,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
    textAlignVertical: "top",
  },
  journalNote: {
    flexDirection: "row",
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
  },
  journalNoteText: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19 },
  journalBtn: {
    alignItems: "center",
    borderRadius: 14,
    paddingVertical: 14,
  },
  journalBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },

  interventionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  interventionRank: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  interventionRankText: { fontFamily: "Inter_700Bold", fontSize: 13 },
  interventionTitle: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  interventionReason: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17 },
  interventionMeta: { fontFamily: "Inter_400Regular", fontSize: 11, marginTop: 2 },
  topMatchBadge: { borderRadius: 4, paddingHorizontal: 5, paddingVertical: 2 },
  topMatchText: { fontFamily: "Inter_700Bold", fontSize: 9, letterSpacing: 0.5 },

  resilienzBlock: { borderRadius: 12, padding: 12 },

  correlRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  correlLabel: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  correlInsight: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17, marginTop: 2 },
  correlR: { fontFamily: "Inter_700Bold", fontSize: 14 },

  // Fuel u2014 macro tracker
  macroTargetLabel: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  macroTargetVal: { fontFamily: "Inter_500Medium", fontSize: 12 },

  // Fuel u2014 food search / placeholders
  photoCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    marginBottom: 12,
  },
  photoCtaIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  photoCtaTitle: { fontFamily: "Inter_700Bold", fontSize: 15.5, color: "#fff", letterSpacing: -0.2 },
  photoCtaSub: { fontFamily: "Inter_400Regular", fontSize: 12, color: "rgba(255,255,255,0.7)", marginTop: 2 },
  placeholderRow: { flexDirection: "row", gap: 8, marginTop: 10, marginBottom: 4 },
  placeholderBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  placeholderText: { fontFamily: "Inter_500Medium", fontSize: 11, flex: 1 },
  demoTag: { borderRadius: 4, paddingHorizontal: 4, paddingVertical: 2 },
  demoTagText: { fontFamily: "Inter_700Bold", fontSize: 8, letterSpacing: 0.5 },
  scanLabel: { fontFamily: "Inter_700Bold", fontSize: 9, letterSpacing: 0.8 },
  extBadgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  extBadge: { borderWidth: 1, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 },
  extBadgeText: { fontFamily: "Inter_600SemiBold", fontSize: 9, letterSpacing: 0.3 },
  addPill: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },

  // ExternalFoodRow — full portion-controls variant (search results)
  extCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
  },
  extThumb: {
    width: 56,
    height: 56,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  extPortionWrap: {
    marginTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 8,
  },
  extSegRow: {
    flexDirection: "row",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    overflow: "hidden",
  },
  extSeg: {
    flex: 1,
    paddingVertical: 6,
    alignItems: "center",
  },
  extSegText: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  extChipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  extChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  extChipText: { fontFamily: "Inter_500Medium", fontSize: 12 },
  extStepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    justifyContent: "center",
  },
  extStepBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  extStepValue: { fontFamily: "Inter_600SemiBold", fontSize: 16, minWidth: 52, textAlign: "center" },
  extGramBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 4,
    minWidth: 80,
  },
  extGramInput: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    minWidth: 36,
    textAlign: "center",
    padding: 0,
  },
  extGramUnit: { fontFamily: "Inter_400Regular", fontSize: 14 },

  // Fuel u2014 supplement checklist
  suppRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  suppName: { fontFamily: "Inter_600SemiBold", fontSize: 13, flex: 1 },

  // Fuel u2014 meal planner
  plannedCard: { borderWidth: 1, borderRadius: 14, padding: 14 },
  plannedHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  plannedSlot: { fontFamily: "Inter_700Bold", fontSize: 9, letterSpacing: 1 },
  plannedName: { fontFamily: "Inter_700Bold", fontSize: 15, marginTop: 2, marginBottom: 3 },
  prepBox: { borderRadius: 10, padding: 12 },
  prepLabel: { fontFamily: "Inter_700Bold", fontSize: 9, letterSpacing: 1, marginBottom: 4 },
  logMealBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 9,
  },
  weekRow: { flexDirection: "row", gap: 12, borderWidth: 1, borderRadius: 12, padding: 12 },
  weekDay: { width: 40, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  weekDayText: { fontFamily: "Inter_700Bold", fontSize: 13 },
  weekMeal: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 18 },
  weekTotals: { fontFamily: "Inter_500Medium", fontSize: 11, marginTop: 4 },
  countPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  countPillText: { fontFamily: "Inter_700Bold", fontSize: 12 },

  // Fuel — score-to-cart / food-to-recovery
  scoreToCart: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  f2rRow: { flexDirection: "row", gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14, marginTop: 4 },
  f2rSignal: { flex: 1, alignItems: "flex-start", gap: 6 },
  f2rLabel: { fontFamily: "Inter_500Medium", fontSize: 11, lineHeight: 15 },

  // Move — Running Dashboard & Plan UI
  weekWorkoutRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
  },
  weekDayBadge: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  kindCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  crossPillarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  crossPillarIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },

  // Goal sheet (Running goal modal)
  sheetContainer: { flex: 1, borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: "hidden" },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, alignSelf: "center", marginTop: 12, marginBottom: 4 },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sheetFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
});
