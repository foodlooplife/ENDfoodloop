import { Feather } from "@expo/vector-icons";
import { router, Stack } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  findNodeHandle,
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
import { useAuth } from "@clerk/expo";
import { CreatePostSheet } from "@/components/connect/CreatePostSheet";
import { CoreNavBar } from "@/components/CoreNavBar";
import { BarcodeScanner } from "@/components/BarcodeScanner";
import { PhotoFoodLogger } from "@/components/PhotoFoodLogger";
import { StandardMealsSection } from "@/components/StandardMealsSection";
import {
  BulletList,
  Callout,
  FeatureSection,
  SegmentedTabs,
  StackedBar,
  StatGrid,
  StatusPill,
} from "@/components/pillars/parts";
import { MetricCorridor, TargetBand, ZoneScale } from "@/components/viz";
import { EmptyState, ErrorState, ProgressBar, shadow, Skeleton, tapFeedback, withAlpha } from "@/components/ui";
import { FUEL_ACCENT } from "@/constants/fuelAccent";
import { LockedFeatureCard } from "@/components/LockedFeatureCard";
import { PillarScoreExplainer } from "@/components/pillar/ScoreExplainer";
import { showToast } from "@/components/StatusToast";
import { useConnectStoreContext } from "@/context/ConnectStoreContext";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { buildPillarSharePayload } from "@/lib/shareStats";
import { QUICK_LOG_DEBOUNCE_MS } from "@/lib/standardMealUtils";
import { donateSiriActivity } from "@/lib/siriIntents";
import { externalToFoodLog, photoToFoodLog, scaleExternalFood } from "@/lib/barcodeLog";
import {
  formatPortionMult,
  parsePortionGrams,
  resolvePortionInput,
  scaleMealPortion,
  scalePortionMacros,
  stepPortionMult,
} from "@/lib/fuelPortionUtils";
import {
  lookupBarcode,
  searchExternalFoods,
  sourceLabel,
  type ExternalFood,
  type PhotoFood,
} from "@/lib/nutrition";
import {
  caffeineModel,
  chronoNutrition,
  macroSplit,
  MEAL_LIBRARY,
  metabolismFingerprint,
  microFoodSuggestions,
  micronutrients,
  type Micronutrient,
  type MicroFoodSuggestion,
  perSupplementAdherence,
  periWorkout,
  supplementIntelligence,
} from "@/lib/pillarEngines";
import { GutHealthTracker } from "./GutHealth";
import {
  adaptiveFuelFrame,
  buildDayMealPlan,
  buildShoppingList,
  buildWeekMealPlan,
  dietTagFromStyle,
  foodToRecovery,
  macroTargets,
  type AdaptiveFuelFrame,
  type FoodToRecovery,
  type MealPlanOptions,
  type PlannedMeal,
} from "@/lib/fuelPlanner";
import { buildFuelExplanation, fuelIntakeBadge } from "@/lib/fuelExplanations";
import { plannedTrainingForDate } from "@/lib/periodizationEngine";
import type { PlannedTrainingDay } from "@/lib/periodizationEngine";
import { foodProvider } from "@/lib/providers";
import { computeScore, PILLAR_META } from "@/lib/scoreEngine";
import type {
  CustomSupplement,
  DayMetrics,
  FoodLog,
  FuelIntake,
  HealthProfile,
  MealFavorite,
  PillarKey,
  ScoreResult,
  UserConnectPost,
} from "@/lib/types";
import { styles } from "./pillarStyles";
import { addDaysIso } from "./pillarUtils";
import { LoopSuggestionCards, HistoryTab } from "./HistoryComponents";
import { PillarCoachSlot } from "./PillarCoachSlot";
import { RoutineQuickRun } from "@/components/RoutineQuickRun";
import { FuelFeatures, PhotoBarcodeLogger, FoodSearchAdd, NutritionGoalsSheet, FavoriteTweakSheet, SupplementTracker } from "./FuelFeatures";

type PillarView = "plan" | "track" | "insights";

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

export function FuelDetailScreen({
  tabParam,
  gutParam,
  focusParam,
}: {
  tabParam?: string;
  gutParam?: string;
  focusParam?: string;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const { score, history, today, profile, userSupplements, fuelIntakes } = useFoodLoop();
  const store = useConnectStoreContext();
  const pillar = score.pillars.fuel;
  const displayName = profile.displayName ?? "Anna";
  const scrollRef = useRef<ScrollView>(null);

  const [tab, setTab] = useState<FuelTabKey>(mapLegacyFuelTab(tabParam));
  const [displayedTab, setDisplayedTab] = useState<FuelTabKey>(mapLegacyFuelTab(tabParam));
  const [quickRunOpen, setQuickRunOpen] = useState(false);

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
          ref={scrollRef}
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

          <PillarScoreExplainer
            pillarKey="fuel"
            metrics={pillar.metrics}
            pillarScore={Math.round(pillar.score)}
          />

          {/* ── KI-Coach slot: chips + free text + routine flow ── */}
          <PillarCoachSlot pillar="fuel" onOpenQuickRun={() => setQuickRunOpen(true)} />

          <View style={{ marginTop: 20 }}>
            <FuelTabBar active={tab} onChange={setTab} />
          </View>

          <Animated.View key={displayedTab} style={[paneStyle, { marginTop: 16 }]}>
            {displayedTab === "track" && (
              <FuelTrackTab
                today={today}
                score={score}
                openGut={gutParam === "1"}
                focusHydration={focusParam === "hydration"}
                scrollRef={scrollRef}
              />
            )}
            {displayedTab === "plan" && (
              <FuelPlanTab today={today} history={history} score={score} />
            )}
            {displayedTab === "insights" && (
              <FuelInsightsTab pillar={pillar} series={fuelSeries} today={today} history={history} score={score} />
            )}
            {displayedTab === "history" && (
              <FuelVerlaufTab
                series={fuelSeries}
                history={history}
                userSupplements={userSupplements}
                fuelIntakes={fuelIntakes}
              />
            )}
          </Animated.View>

          <View style={{ marginTop: 20 }}>
            <CoreNavBar variant="inline" />
          </View>
        </ScrollView>
      </View>

      {/* ── Routine quick-run checklist ── */}
      <RoutineQuickRun pillar="fuel" visible={quickRunOpen} onClose={() => setQuickRunOpen(false)} />

      {/* ── Share sheet ── */}
      <CreatePostSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        onCreatePost={async (post) => {
          // For non-user-created posts, just add locally
          if (post.type === "partner_post" || post.type === "event") {
            store.addUserPost(post);
            return;
          }
          const p = post as UserConnectPost;
          await store.createPost(
            {
              type: p.type,
              caption: p.caption,
              stats: p.stats,
              privacy: p.privacy,
              pillar: p.pillar,
              authorName: p.authorName,
              authorUsername: p.authorUsername,
            },
            p,
          );
        }}
        displayName={displayName}
        contextSuggestion={sharePayload.contextSuggestion}
        showToast={showShareToast}
        prefilledType={sharePayload.type}
        prefilledStats={sharePayload.stats}
        prefilledCaption={sharePayload.caption}
        prefilledCard={sharePayload.card}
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

  // Briefly disable the suggestion quick-log button after a tap so an
  // accidental double-tap can't log the meal twice (the context guard in
  // logStandardMeal is the source of truth; this is the visual feedback).
  const [suggestionLogged, setSuggestionLogged] = useState(false);
  const suggestionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (suggestionTimerRef.current) clearTimeout(suggestionTimerRef.current);
    },
    [],
  );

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
                  if (suggestionLogged) return;
                  tapFeedback();
                  const logId = logStandardMeal(suggestion.id);
                  if (!logId) return;
                  setSuggestionLogged(true);
                  if (suggestionTimerRef.current) clearTimeout(suggestionTimerRef.current);
                  suggestionTimerRef.current = setTimeout(
                    () => setSuggestionLogged(false),
                    QUICK_LOG_DEBOUNCE_MS,
                  );
                  showToast({
                    message: `${suggestion.name} wurde getrackt`,
                    detail: `${suggestion.estimatedKcal} kcal · ${suggestion.estimatedProtein} g Protein`,
                    icon: "check",
                    action: { label: "Rückgängig", onPress: () => removeFoodLog(logId) },
                  });
                }}
                disabled={suggestionLogged}
                style={({ pressed }) => [
                  styles.heroSuggestBtn,
                  (pressed || suggestionLogged) && { opacity: 0.8 },
                ]}
                accessibilityRole="button"
                accessibilityState={{ disabled: suggestionLogged }}
                accessibilityLabel={`${suggestion.name} schnell loggen`}
              >
                <Feather name={suggestionLogged ? "check" : "zap"} size={13} color={c.ink} />
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 12.5, color: c.ink }}>
                  {suggestionLogged ? "Geloggt" : "Loggen"}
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
          ? { backgroundColor: FUEL_ACCENT.orange }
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
  accentColor,
}: {
  label: string;
  unit: string;
  current: number;
  target: number;
  /** Scoped Fuel-accent color (see constants/fuelAccent.ts) — omit for the neutral calorie row. */
  accentColor?: string;
}) {
  const c = useColors();
  const scaleMax = Math.max(target * 1.25, current, 1);
  const fillPct = Math.min(100, (current / scaleMax) * 100);
  const tickPct = Math.min(100, (target / scaleMax) * 100);
  const tickCovered = fillPct >= tickPct;
  const fillColor = accentColor ?? c.ink;
  return (
    <View>
      <View style={fuelStyles.macroRowHead}>
        <Text style={[fuelStyles.macroLabel, { color: c.secondary }]}>{label}</Text>
        <Text style={[fuelStyles.macroValue, { color: c.ink }]}>
          {Math.round(current)} / {Math.round(target)} {unit}
        </Text>
      </View>
      <View style={[fuelStyles.macroTrack, { backgroundColor: c.surfaceSunken }]}>
        <View style={[fuelStyles.macroFill, { backgroundColor: fillColor, width: `${fillPct}%` }]} />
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
        <MacroGoalRow label="Protein" unit="g" current={targets.protein} target={targets.proteinTarget} accentColor={FUEL_ACCENT.green} />
        <MacroGoalRow label="Kohlenhydrate" unit="g" current={targets.carbs} target={targets.carbsTarget} accentColor={FUEL_ACCENT.orange} />
        <MacroGoalRow label="Fett" unit="g" current={targets.fat} target={targets.fatTarget} accentColor={FUEL_ACCENT.purple} />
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
  const [selected, setSelected] = useState<Micronutrient | null>(null);
  return (
    <FeatureSection icon="grid" title="Mikronährstoffe" tag={`${micro.items.length}`} summary={micro.summary}>
      {micro.items.length === 0 ? (
        <EmptyState
          icon="grid"
          title="Noch keine Mikronährstoff-Daten"
          message="Logge Mahlzeiten, damit FoodLoop deine Mikronährstoff-Versorgung abschätzen kann."
          compact
        />
      ) : (
      <>
      <View style={{ gap: 14 }}>
        {micro.items
          .slice()
          .sort((a, b) => a.pctRda - b.pctRda)
          .slice(0, 14)
          .map((m) => (
            <Pressable
              key={m.name}
              onPress={() => { tapFeedback(); setSelected(m); }}
              accessibilityRole="button"
              accessibilityLabel={`${m.name}: ${m.pctRda} % Tagesbedarf — Lebensmittel-Vorschläge anzeigen`}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <TargetBand label={m.name} valueText={`${m.pctRda}%`} pct={m.pctRda} goodFrom={90} goodTo={150} scaleMax={150} />
                </View>
                <Feather name="chevron-right" size={14} color={c.tertiary} />
              </View>
              {m.linkedTo ? <Text style={[styles.microLink, { color: c.tertiary }]}>gekoppelt an {m.linkedTo}</Text> : null}
            </Pressable>
          ))}
      </View>
      <Text style={[styles.captionText, { color: c.tertiary }]}>
        Markierung bei 100 % Tagesbedarf. Zeigt die 14 niedrigsten von {micro.items.length}. Tippe eine Zeile für passende Lebensmittel.
      </Text>
      </>
      )}
      <MicroFoodSheet nutrient={selected} onClose={() => setSelected(null)} />
    </FeatureSection>
  );
}

/** Sheet with static food suggestions that close a tapped micronutrient gap. */
function MicroFoodSheet({ nutrient, onClose }: { nutrient: Micronutrient | null; onClose: () => void }) {
  const c = useColors();
  const reducedMotion = useReducedMotion();
  const { addFoodLog } = useFoodLoop();
  const [loggedNames, setLoggedNames] = useState<string[]>([]);
  // Per-suggestion portion multiplier (0.5x steps, 0.5–2x), keyed by food name.
  const [servingsMap, setServingsMap] = useState<Record<string, number>>({});
  // Free-text portion input (grams when the base portion has a gram unit,
  // otherwise a direct multiplier), keyed by food name.
  const [gramInputMap, setGramInputMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (nutrient) {
      setLoggedNames([]);
      setServingsMap({});
      setGramInputMap({});
    }
  }, [nutrient]);

  const suggestions = nutrient ? microFoodSuggestions(nutrient.name) : [];

  const stepServings = (name: string, delta: number) => {
    tapFeedback();
    setServingsMap((m) => ({ ...m, [name]: stepPortionMult(m[name] ?? 1, delta) }));
    setGramInputMap((m) => ({ ...m, [name]: "" }));
  };

  const applyGramInput = (s: MicroFoodSuggestion) => {
    const raw = gramInputMap[s.name];
    if (raw === undefined) return;
    const baseGrams = parsePortionGrams(s.portion);
    const resolved = resolvePortionInput(raw, baseGrams);
    if (resolved === null) {
      setGramInputMap((m) => ({ ...m, [s.name]: "" }));
      return;
    }
    setServingsMap((m) => ({ ...m, [s.name]: resolved }));
  };

  const fmtMult = formatPortionMult;

  const handleLog = (s: MicroFoodSuggestion) => {
    tapFeedback();
    const mult = servingsMap[s.name] ?? 1;
    // The score pipeline consumes macros as-is (servings is metadata only),
    // so the logged values must already be scaled by the portion multiplier.
    addFoodLog({
      name: `${s.name} (${s.portion})`,
      mealType: "Snack",
      ...scalePortionMacros(s, mult),
      source: "library",
    });
    setLoggedNames((prev) => [...prev, s.name]);
    showToast({
      message: `${s.name} geloggt`,
      detail: mult === 1 ? "Fließt direkt in deinen Fuel-Score." : `${fmtMult(mult)} Portion — fließt direkt in deinen Fuel-Score.`,
    });
  };

  return (
    <Modal
      visible={nutrient !== null}
      animationType={reducedMotion ? "fade" : "slide"}
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)" }} onPress={onClose} accessibilityLabel="Schließen" />
      <View style={{ backgroundColor: c.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 40, maxHeight: "75%" }}>
        <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: c.border, marginBottom: 14 }} />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3, flex: 1 }} numberOfLines={1}>
            {nutrient?.name}
          </Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Schließen">
            <Feather name="x" size={20} color={c.secondary} />
          </Pressable>
        </View>
        <Text style={[styles.captionText, { color: c.secondary, marginBottom: 14 }]}>
          {nutrient ? `Heute bei ${nutrient.pctRda} % des Tagesbedarfs${nutrient.status !== "gut" ? " — diese Lebensmittel schließen die Lücke" : ""}.` : ""}
        </Text>

        {suggestions.length === 0 ? (
          <EmptyState
            icon="coffee"
            title="Keine Vorschläge verfügbar"
            message="Für diesen Nährstoff liegen gerade keine Lebensmittel-Vorschläge vor. Schau später noch einmal vorbei."
            compact
          />
        ) : (
        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 380 }}>
          <View style={{ gap: 8 }}>
            {suggestions.map((s) => {
              const logged = loggedNames.includes(s.name);
              const mult = servingsMap[s.name] ?? 1;
              return (
                <View key={s.name} style={[styles.loggedRow, { backgroundColor: c.surfaceSunken, flexWrap: "wrap" }]}>
                  <View style={{ flex: 1, minWidth: 150 }}>
                    <Text style={[styles.loggedName, { color: c.ink }]}>{s.name}</Text>
                    <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
                      {s.portion}{mult !== 1 ? ` · ${fmtMult(mult)}` : ""} · deckt ≈ {Math.round(s.coveragePct * mult)} % Tagesbedarf · {Math.round(s.protein * mult)}g P · {Math.round(s.calories * mult)} kcal
                    </Text>
                  </View>
                  {!logged ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Pressable
                        onPress={() => stepServings(s.name, -0.5)}
                        disabled={mult <= 0.5}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Portion von ${s.name} verkleinern`}
                        style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center", opacity: mult <= 0.5 ? 0.35 : 1 }}
                      >
                        <Feather name="minus" size={12} color={c.ink} />
                      </Pressable>
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: c.ink, minWidth: 30, textAlign: "center" }}>
                        {fmtMult(mult)}
                      </Text>
                      <Pressable
                        onPress={() => stepServings(s.name, 0.5)}
                        disabled={mult >= 2}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Portion von ${s.name} vergrößern`}
                        style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center", opacity: mult >= 2 ? 0.35 : 1 }}
                      >
                        <Feather name="plus" size={12} color={c.ink} />
                      </Pressable>
                      <TextInput
                        value={gramInputMap[s.name] ?? ""}
                        onChangeText={(t) => setGramInputMap((m) => ({ ...m, [s.name]: t }))}
                        onBlur={() => applyGramInput(s)}
                        onSubmitEditing={() => applyGramInput(s)}
                        keyboardType="decimal-pad"
                        placeholder={parsePortionGrams(s.portion) !== null ? "g" : "x"}
                        placeholderTextColor={c.tertiary}
                        accessibilityLabel={
                          parsePortionGrams(s.portion) !== null
                            ? `Portion von ${s.name} in Gramm eingeben`
                            : `Portion von ${s.name} als Multiplikator eingeben`
                        }
                        style={{ width: 40, height: 26, borderRadius: 8, borderWidth: 1, borderColor: c.border, paddingHorizontal: 4, fontSize: 12, color: c.ink, textAlign: "center" }}
                      />
                    </View>
                  ) : null}
                  <Pressable
                    onPress={() => { if (!logged) handleLog(s); }}
                    disabled={logged}
                    accessibilityRole="button"
                    accessibilityLabel={logged ? `${s.name} bereits geloggt` : `${s.name} loggen (${fmtMult(mult)} Portion)`}
                    style={({ pressed }) => [
                      styles.libBtn,
                      logged
                        ? { backgroundColor: c.surface, borderColor: c.border }
                        : { backgroundColor: c.ink, borderColor: c.ink, opacity: pressed ? 0.8 : 1 },
                    ]}
                  >
                    <Feather name={logged ? "check" : "plus"} size={13} color={logged ? c.tertiary : c.primaryForeground} />
                    <Text style={[styles.libBtnText, { color: logged ? c.tertiary : c.primaryForeground }]}>
                      {logged ? "Geloggt" : "Loggen"}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
          <Text style={[styles.captionText, { color: c.tertiary, marginTop: 12 }]}>
            Statische Empfehlungen aus der FoodLoop-Bibliothek — Portionsangaben sind Richtwerte, Makros fließen direkt in deinen Score.
          </Text>
        </ScrollView>
        )}
      </View>
    </Modal>
  );
}

/** Manual meal entry: demo library chips + custom form + today's logged meals. */
function ManualMealSection() {
  const c = useColors();
  const { loggedMeals, logMeal, removeMeal, today, mealFavorites, saveMealFavorite, removeMealFavorite } = useFoodLoop();
  const todaysMeals = loggedMeals.filter((m) => m.date === today.date);
  // Chip tap selects the meal and shows an inline portion stepper (0.5x–2x,
  // analog MicroFoodSheet) instead of logging 1 portion immediately.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mult, setMult] = useState(1);
  // Free-text multiplier input (MEAL_LIBRARY meals have no gram unit, so this
  // is always a direct multiplier, e.g. "1.3").
  const [multInput, setMultInput] = useState("");
  const selected = MEAL_LIBRARY.find((m) => m.id === selectedId) ?? null;
  const fmtMult = formatPortionMult;

  const stepMult = (delta: number) => {
    tapFeedback();
    setMult((prev) => stepPortionMult(prev, delta));
    setMultInput("");
  };

  const applyMultInput = () => {
    if (!multInput) return;
    const resolved = resolvePortionInput(multInput, null);
    if (resolved === null) {
      setMultInput("");
      return;
    }
    setMult(resolved);
  };

  const handleLogSelected = () => {
    if (!selected) return;
    tapFeedback();
    // The score pipeline consumes macros as-is, so the logged values must
    // already be scaled by the portion multiplier.
    logMeal({
      name: selected.name,
      ...scaleMealPortion(selected, mult),
    });
    showToast({
      message: `${selected.name} geloggt`,
      detail: mult === 1 ? "Fließt direkt in deinen Fuel-Score." : `${fmtMult(mult)} Portion — fließt direkt in deinen Fuel-Score.`,
    });
    setSelectedId(null);
    setMult(1);
    setMultInput("");
  };

  return (
    <FeatureSection
      icon="edit-3"
      title="Mahlzeit manuell eintragen"
      summary="Aus der Bibliothek wählen oder eigene Mahlzeit eingeben — Makros fließen live in deinen Score."
    >
      {MEAL_LIBRARY.length === 0 ? (
        <EmptyState
          icon="book-open"
          title="Bibliothek nicht verfügbar"
          message="Die Mahlzeiten-Bibliothek konnte nicht geladen werden. Du kannst unten trotzdem eine eigene Mahlzeit eingeben."
          compact
        />
      ) : (
      <View style={styles.mealChips}>
        {MEAL_LIBRARY.map((m) => {
          const isSelected = m.id === selectedId;
          return (
            <Pressable
              key={m.id}
              onPress={() => {
                tapFeedback();
                setSelectedId((prev) => (prev === m.id ? null : m.id));
                setMult(1);
                setMultInput("");
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={isSelected ? `${m.name} abwählen` : `${m.name} auswählen — Portion wählen und loggen`}
              style={({ pressed }) => [
                styles.mealChip,
                isSelected
                  ? { borderColor: c.ink, backgroundColor: c.ink, opacity: pressed ? 0.8 : 1 }
                  : { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Feather name={isSelected ? "check" : "plus"} size={13} color={isSelected ? c.primaryForeground : c.ink} />
              <Text style={[styles.mealChipText, { color: isSelected ? c.primaryForeground : c.ink }]}>{m.name}</Text>
            </Pressable>
          );
        })}
      </View>
      )}

      {selected ? (
        <View style={[styles.loggedRow, { backgroundColor: c.surfaceSunken, flexWrap: "wrap" }]}>
          <View style={{ flex: 1, minWidth: 150 }}>
            <Text style={[styles.loggedName, { color: c.ink }]}>{selected.name}</Text>
            <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
              {mult !== 1 ? `${fmtMult(mult)} Portion · ` : ""}{Math.round(selected.protein * mult)}g Protein · {Math.round(selected.fiber * mult * 10) / 10}g Ballast. · {Math.round(selected.calories * mult)} kcal
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Pressable
              onPress={() => stepMult(-0.5)}
              disabled={mult <= 0.5}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Portion von ${selected.name} verkleinern`}
              style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center", opacity: mult <= 0.5 ? 0.35 : 1 }}
            >
              <Feather name="minus" size={12} color={c.ink} />
            </Pressable>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: c.ink, minWidth: 30, textAlign: "center" }}>
              {fmtMult(mult)}
            </Text>
            <Pressable
              onPress={() => stepMult(0.5)}
              disabled={mult >= 2}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Portion von ${selected.name} vergrößern`}
              style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center", opacity: mult >= 2 ? 0.35 : 1 }}
            >
              <Feather name="plus" size={12} color={c.ink} />
            </Pressable>
            <TextInput
              value={multInput}
              onChangeText={setMultInput}
              onBlur={applyMultInput}
              onSubmitEditing={applyMultInput}
              keyboardType="decimal-pad"
              placeholder="x"
              placeholderTextColor={c.tertiary}
              accessibilityLabel={`Portion von ${selected.name} als Multiplikator eingeben`}
              style={{ width: 40, height: 26, borderRadius: 8, borderWidth: 1, borderColor: c.border, paddingHorizontal: 4, fontSize: 12, color: c.ink, textAlign: "center" }}
            />
          </View>
          <Pressable
            onPress={handleLogSelected}
            accessibilityRole="button"
            accessibilityLabel={`${selected.name} loggen (${fmtMult(mult)} Portion)`}
            style={({ pressed }) => [
              styles.libBtn,
              { backgroundColor: c.ink, borderColor: c.ink, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Feather name="plus" size={13} color={c.primaryForeground} />
            <Text style={[styles.libBtnText, { color: c.primaryForeground }]}>Loggen</Text>
          </Pressable>
        </View>
      ) : null}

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

function FuelTrackTab({
  today,
  score,
  openGut = false,
  focusHydration = false,
  scrollRef,
}: {
  today: DayMetrics;
  score: ScoreResult;
  openGut?: boolean;
  focusHydration?: boolean;
  scrollRef?: React.RefObject<ScrollView | null>;
}) {
  const c = useColors();
  const { addFoodLog, foodLogs } = useFoodLoop();
  const [searchVisible, setSearchVisible] = useState(false);
  // Quick-add chip tap selects the food and shows an inline portion stepper
  // (0.5x–2x, analog ManualMealSection) instead of logging 1 portion immediately.
  const [quickSelected, setQuickSelected] = useState<string | null>(null);
  const [quickMult, setQuickMult] = useState(1);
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

  const selectedQuick = quickAdds.find((q) => q.name === quickSelected) ?? null;
  const fmtQuickMult = (n: number) => `${n.toString().replace(".", ",")}x`;

  const stepQuickMult = (delta: number) => {
    tapFeedback();
    setQuickMult((prev) => Math.min(2, Math.max(0.5, prev + delta)));
  };

  const handleLogQuick = () => {
    if (!selectedQuick) return;
    tapFeedback();
    // The score pipeline consumes macros as-is (servings is metadata only),
    // so the logged values must already be scaled by the portion multiplier.
    addFoodLog({
      name: selectedQuick.name,
      mealType: "Snack",
      servings: quickMult,
      protein: Math.round(selectedQuick.protein * quickMult),
      carbs: Math.round(selectedQuick.carbs * quickMult),
      fat: Math.round(selectedQuick.fat * quickMult),
      fiber: Math.round(selectedQuick.fiber * quickMult * 10) / 10,
      calories: Math.round(selectedQuick.calories * quickMult),
      source: "search",
    });
    showToast({
      message: `${selectedQuick.name} geloggt`,
      detail: quickMult === 1 ? "Fließt direkt in deinen Fuel-Score." : `${fmtQuickMult(quickMult)} Portion — fließt direkt in deinen Fuel-Score.`,
    });
    setQuickSelected(null);
    setQuickMult(1);
  };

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

      {searchVisible ? <FoodSearchAdd /> : null}

      <StaggerIn index={1}>
        <MacroSummaryCard today={today} />
      </StaggerIn>

      <StaggerIn index={2}>
        <View>
          <Text style={[fuelStyles.blockLabel, { color: c.tertiary }]}>ZULETZT VERWENDET</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 20 }}>
            {quickAdds.map((q) => {
              const isSelected = q.name === quickSelected;
              return (
                <Pressable
                  key={q.name}
                  onPress={() => {
                    tapFeedback();
                    setQuickSelected((prev) => (prev === q.name ? null : q.name));
                    setQuickMult(1);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={isSelected ? `${q.name} abwählen` : `${q.name} auswählen — Portion wählen und loggen`}
                  style={({ pressed }) => [
                    fuelStyles.quickPill,
                    isSelected
                      ? { backgroundColor: c.ink, borderColor: c.ink, opacity: pressed ? 0.8 : 1 }
                      : { backgroundColor: c.surface, borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 },
                  ]}
                >
                  <Feather name={isSelected ? "check" : "plus"} size={13} color={isSelected ? c.primaryForeground : c.ink} />
                  <Text style={[fuelStyles.quickPillText, { color: isSelected ? c.primaryForeground : c.ink }]}>{q.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {selectedQuick ? (
            <View style={[styles.loggedRow, { backgroundColor: c.surfaceSunken, flexWrap: "wrap", marginTop: 10 }]}>
              <View style={{ flex: 1, minWidth: 150 }}>
                <Text style={[styles.loggedName, { color: c.ink }]}>{selectedQuick.name}</Text>
                <Text style={[styles.loggedMacros, { color: c.tertiary }]}>
                  {quickMult !== 1 ? `${fmtQuickMult(quickMult)} Portion · ` : ""}
                  {Math.round(selectedQuick.protein * quickMult)}g Protein · {Math.round(selectedQuick.fiber * quickMult * 10) / 10}g Ballast. · {Math.round(selectedQuick.calories * quickMult)} kcal
                </Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Pressable
                  onPress={() => stepQuickMult(-0.5)}
                  disabled={quickMult <= 0.5}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Portion von ${selectedQuick.name} verkleinern`}
                  style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center", opacity: quickMult <= 0.5 ? 0.35 : 1 }}
                >
                  <Feather name="minus" size={12} color={c.ink} />
                </Pressable>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: c.ink, minWidth: 30, textAlign: "center" }}>
                  {fmtQuickMult(quickMult)}
                </Text>
                <Pressable
                  onPress={() => stepQuickMult(0.5)}
                  disabled={quickMult >= 2}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Portion von ${selectedQuick.name} vergrößern`}
                  style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center", opacity: quickMult >= 2 ? 0.35 : 1 }}
                >
                  <Feather name="plus" size={12} color={c.ink} />
                </Pressable>
              </View>
              <Pressable
                onPress={handleLogQuick}
                accessibilityRole="button"
                accessibilityLabel={`${selectedQuick.name} loggen (${fmtQuickMult(quickMult)} Portion)`}
                style={({ pressed }) => [
                  styles.libBtn,
                  { backgroundColor: c.ink, borderColor: c.ink, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Feather name="plus" size={13} color={c.primaryForeground} />
                <Text style={[styles.libBtnText, { color: c.primaryForeground }]}>Loggen</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </StaggerIn>

      <StandardMealsSection />

      <HydrationTracker today={today} autoOpen={focusHydration} scrollRef={scrollRef} />
      <CaffeineTracker today={today} recoverScore={score.pillars.recover.score} />
      <SupplementTracker today={today} supps={supps} />
      <GutHealthTracker today={today} autoOpen={openGut} />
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
  const micro = micronutrients(today);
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

      {drivers.length === 0 ? (
        <EmptyState
          icon="bar-chart-2"
          title="Noch keine Score-Treiber"
          message="Sobald Fuel-Daten für heute vorliegen, siehst du hier, welche Metriken deinen Score bewegen."
          compact
        />
      ) : (
        drivers.map((d, i) => (
          <FuelDriverCard key={d.m.key} metric={d.m} delta={d.delta} index={i + 1} />
        ))
      )}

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

      <StaggerIn index={5}>
        <MicronutrientSection micro={micro} />
      </StaggerIn>

      {/* Deep analytics (Score-Treiber, Stoffwechsel-Fingerprint, Gut-Brain,
          Food→Recovery, Makro-/Mikro-Trends) — shared with the classic screen. */}
      <StaggerIn index={6}>
        <View style={{ gap: 12 }}>
          <FuelFeatures view="insights" today={today} history={history} score={score} />
        </View>
      </StaggerIn>
    </View>
  );
}

// ── Verlauf tab ──
const FUEL_WEEKDAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

function FuelVerlaufTab({
  series,
  history,
  userSupplements,
  fuelIntakes,
}: {
  series: { date: string; score: number }[];
  history: DayMetrics[];
  userSupplements: CustomSupplement[];
  fuelIntakes: FuelIntake[];
}) {
  const c = useColors();
  const { removeUserSupplement, restoreUserSupplement } = useFoodLoop();
  const rows = [...series].reverse();

  // Per-supplement intake ratio over the last 28 days — which individual
  // stack items are regularly skipped. Pure derivation from existing
  // FuelIntake + userSupplements data; score untouched.
  const supplementRows = useMemo(
    () => perSupplementAdherence(userSupplements, fuelIntakes, history),
    [userSupplements, fuelIntakes, history],
  );

  // Chronically-skipped stack item: rows are sorted worst-first, so the first
  // one is the least-adhered supplement. Only surface the retire affordance
  // when adherence is genuinely low (≤ 50 %) AND the item still exists in the
  // editable stack (so we can reuse the exact remove/tombstone + undo flow).
  const retireTarget = useMemo(() => {
    const worst = supplementRows[0];
    if (!worst || worst.pct > 50) return null;
    const index = userSupplements.findIndex((s) => s.id === worst.id);
    if (index === -1) return null;
    return { row: worst, supplement: userSupplements[index], index };
  }, [supplementRows, userSupplements]);

  const retireSkipped = useCallback(() => {
    if (!retireTarget) return;
    tapFeedback();
    const { supplement, index } = retireTarget;
    removeUserSupplement(supplement.id);
    // Undo restores the EXACT same entry (same id) at its original position;
    // restore is idempotent, so a double-tap on "Rückgängig" can't duplicate
    // it. Mirrors the Supplement-Protokoll remove flow in SupplementTracker.
    showToast({
      message: `${supplement.name} entfernt`,
      icon: "trash-2",
      action: { label: "Rückgängig", onPress: () => restoreUserSupplement(supplement, index) },
    });
  }, [retireTarget, removeUserSupplement, restoreUserSupplement]);

  // Supplement adherence over the last 28 days. `history` ends WITH today
  // (history contract) — no re-append, purely existing DayMetrics data.
  const suppData = useMemo(() => {
    const last = history.slice(-28);
    return last.map((d) => Math.round(Math.max(0, Math.min(1, d.supplementAdherence)) * 100));
  }, [history]);
  const suppStats = useMemo(() => {
    if (!suppData.length) return null;
    const avg = Math.round(suppData.reduce((s, v) => s + v, 0) / suppData.length);
    const solid = suppData.filter((v) => v >= 80).length;
    return { avg, solid, n: suppData.length };
  }, [suppData]);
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
          {rows.length === 0 ? (
            <EmptyState
              icon="calendar"
              title="Noch kein Verlauf"
              message="Sobald erste Tagesdaten vorliegen, erscheint hier dein Fuel-Score-Verlauf."
              compact
            />
          ) : (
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
          )}
        </View>
      </StaggerIn>

      <StaggerIn index={2}>
        <View style={[fuelStyles.card, shadow.sm, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <Text style={[fuelStyles.paneTitle, { color: c.ink }]}>Supplement-Adhärenz</Text>
          <Text style={[fuelStyles.paneSub, { color: c.secondary, marginBottom: 14 }]}>
            {suppStats
              ? `Wie konsequent du deinen Stack genommen hast — Ø ${suppStats.avg} %, an ${suppStats.solid} von ${suppStats.n} Tagen ≥ 80 %.`
              : "Noch keine Verlaufsdaten zu deinem Stack."}
          </Text>
          {suppData.length > 0 ? (
            <MetricCorridor data={suppData} unit="%" domain={[0, 100]} />
          ) : null}
        </View>
      </StaggerIn>

      {supplementRows.length > 0 && (
        <StaggerIn index={3}>
          <View style={[fuelStyles.card, shadow.sm, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
            <Text style={[fuelStyles.paneTitle, { color: c.ink }]}>Pro Supplement</Text>
            <Text style={[fuelStyles.paneSub, { color: c.secondary, marginBottom: 14 }]}>
              Einnahmequote je Stack-Eintrag über die letzten {supplementRows[0]?.daysTracked ?? 28} Tage.
            </Text>
            <ZoneScale
              min={0}
              max={100}
              rows={supplementRows.map((s) => ({
                label: s.name,
                lo: 0,
                hi: s.pct,
                valueText: `${s.pct} %`,
              }))}
            />
            {retireTarget ? (
              <View
                style={{
                  marginTop: 16,
                  paddingTop: 14,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: c.border,
                }}
              >
                <Text style={[fuelStyles.paneSub, { color: c.secondary, marginTop: 0 }]}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", color: c.ink }}>
                    {retireTarget.supplement.name}
                  </Text>{" "}
                  wird oft übersprungen (nur {retireTarget.row.pct} %). Aus dem Stack entfernen?
                </Text>
                <Pressable
                  onPress={retireSkipped}
                  style={({ pressed }) => [
                    fuelStyles.ghostBtn,
                    { borderColor: c.border, opacity: pressed ? 0.7 : 1 },
                  ]}
                >
                  <Feather name="trash-2" size={15} color={c.ink} />
                  <Text style={[fuelStyles.ghostBtnText, { color: c.ink }]}>Entfernen</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </StaggerIn>
      )}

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


const de1 = (v: number) => v.toFixed(1).replace(".", ",");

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

function HydrationTracker({
  today,
  autoOpen = false,
  scrollRef,
}: {
  today: DayMetrics;
  autoOpen?: boolean;
  scrollRef?: React.RefObject<ScrollView | null>;
}) {
  const c = useColors();
  const { fuelIntakes, addFuelIntake, removeFuelIntake, healthProfile } = useFoodLoop();
  const todays = fuelIntakes.filter((i) => i.date === today.date && i.kind === "hydration");
  const waterGoalL = healthProfile.nutrition.waterGoalL > 0 ? healthProfile.nutrition.waterGoalL : 2.5;
  const pct = Math.min(100, Math.round((today.hydration / waterGoalL) * 100));

  // Deep-link focus (`focus=hydration` from the Today quick actions): scroll the
  // section into view once, right after the first layout pass settles.
  const sectionRef = useRef<View>(null);
  useEffect(() => {
    if (!autoOpen) return;
    const timer = setTimeout(() => {
      const node = sectionRef.current;
      const scrollNode = scrollRef?.current;
      if (!node || !scrollNode) return;
      node.measureLayout(
        findNodeHandle(scrollNode) as number,
        (_x, y) => scrollNode.scrollTo({ y: Math.max(0, y - 16), animated: true }),
        () => {},
      );
    }, 260);
    return () => clearTimeout(timer);
  }, [autoOpen, scrollRef]);

  return (
    <View ref={sectionRef} collapsable={false}>
    <FeatureSection
      icon="droplet"
      title="Hydration"
      tag="LIVE"
      defaultOpen={autoOpen}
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
    </View>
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
  const { logMeal, addMealPlanLog, mealFavorites, removeMealFavorite, restoreMealFavorite } = useFoodLoop();

  // Delete with Undo: a stray tap on the trash icon must never silently
  // destroy a saved favorite. The toast's "Rückgängig" re-inserts the EXACT
  // same favorite (same id/createdAt); restore is idempotent.
  const deleteFavorite = (fav: MealFavorite) => {
    removeMealFavorite(fav.id);
    showToast({
      message: `${fav.name} entfernt`,
      detail: "Favorit gelöscht — Logs bleiben erhalten",
      icon: "trash-2",
      action: { label: "Rückgängig", onPress: () => restoreMealFavorite(fav) },
    });
  };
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
        dayPlan.meals.length === 0 ? (
          <EmptyState
            icon="calendar"
            title="Kein Tagesplan möglich"
            message="Für deinen Ernährungsstil liegen gerade keine passenden Rezept-Vorlagen vor. Passe deinen Stil im Profil an oder logge Mahlzeiten manuell."
            compact
          />
        ) : (
        <View style={{ gap: 10 }}>
          {dayPlan.meals.map((m) => (
            <PlannedMealCard key={m.template.id} meal={m} onLog={logMeal} onLogPlan={logPlanMeal} />
          ))}
          <Callout icon="zap" text={`Tagessumme: ${dayPlan.calories} kcal · ${dayPlan.protein} g Protein · ${dayPlan.fiber} g Ballaststoffe.`} />
        </View>
        )
      )}

      {mode === "woche" && (
        week.every((w) => w.plan.meals.length === 0) ? (
          <EmptyState
            icon="calendar"
            title="Kein Wochenplan möglich"
            message="Für deinen Ernährungsstil liegen gerade keine passenden Rezept-Vorlagen vor. Passe deinen Stil im Profil an oder logge Mahlzeiten manuell."
            compact
          />
        ) : (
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
        )
      )}

      {mode === "einkauf" && (
        shopping.length === 0 ? (
          <EmptyState
            icon="shopping-bag"
            title="Einkaufsliste ist leer"
            message="Sobald ein Wochenplan mit passenden Rezepten vorliegt, findest du hier die zusammengefasste Einkaufsliste."
            compact
          />
        ) : (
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
        )
      )}
    </FeatureSection>

    <FeatureSection
      icon="star"
      title="Favoriten"
      tag="GESPEICHERT"
      summary="Eigene Mahlzeiten als Favorit speichern und mit einem Tap erneut loggen."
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
                  <Pressable onPress={() => { tapFeedback(); deleteFavorite(fav); }} hitSlop={8}>
                    <Feather name="trash-2" size={16} color={c.tertiary} />
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <EmptyState
          icon="star"
          title="Noch keine Favoriten"
          message="Logge eine Mahlzeit und tippe „Als Favorit“, um sie hier zu speichern."
          compact
        />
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


