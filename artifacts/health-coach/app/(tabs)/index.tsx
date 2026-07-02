import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ShareSheetModal } from "@/components/ShareSheetModal";
import { buildScoreSharePayload } from "@/lib/shareStats";

import { LogoMark } from "@/components/Logo";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { tapFeedback } from "@/components/ui";
import { CoreNavBar } from "@/components/CoreNavBar";
import { CoachMark } from "@/components/CoachMark";
import { WatchCheckinBanner } from "@/components/WatchCheckinBanner";
import { RoutineQuickRun } from "@/components/RoutineQuickRun";
import { ROUTINE_CONFIG } from "@/lib/pillarRoutine";
import { InfoIcon } from "@/components/GlossarySheet";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { getGlossaryEntry } from "@/lib/glossary";
import { useColors } from "@/hooks/useColors";
import { useServerScore } from "@/hooks/useServerScore";
import { useFeedbackNudge } from "@/hooks/useFeedbackNudge";
import { buildDailyOperatingPlan } from "@/lib/dailyPlan";
import { computeBiologicalAge } from "@/lib/biologicalAge";
import { coachRole as resolveCoachRole, COACH_ROLE_ORDER, COACH_ROLES } from "@/lib/coach";
import { rehabDailyRecommendation, latestEntry as rehabLatestEntry, shouldShowRehabCard } from "@/lib/rehabEngine";
import {
  computeDigitalTwinStatus,
  computeWhatChanged,
} from "@/lib/digitalTwin";
import { PILLAR_META } from "@/lib/scoreEngine";
import { serverScoreToScoreResult } from "@/lib/serverScoreAdapter";
import { buildPreventionMatches } from "@/lib/preventionHub";
import { demoPreventionOffers, demoChallenges } from "@/lib/demoData";
import { ActionMetricEffect, PillarKey } from "@/lib/types";
import { toWeatherContext } from "@/lib/weatherUtils";

// Minimal deterministic metric effect for each pillar when a plan item is checked off.
// Keeps the feedback loop consistent (same pillar always moves the same metric family).
const PLAN_ITEM_EFFECTS: Record<PillarKey, ActionMetricEffect> = {
  recover: { breathworkDone: true },
  move: { activeMinutes: 20, trainingLoad: 2 },
  fuel: { protein: 8 },
  mind: { breathworkDone: true },
};

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
function greetingLabel(name: string): string {
  const h = new Date().getHours();
  const first = name.split(" ")[0];
  if (h < 11) return `Guten Morgen, ${first}`;
  if (h < 17) return `Guten Tag, ${first}`;
  return `Guten Abend, ${first}`;
}

function initialsFrom(displayName: string) {
  return displayName
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function eyebrowLabel() {
  return new Date()
    .toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })
    .toUpperCase();
}

interface QuickAction {
  id: string;
  icon: keyof typeof Feather.glyphMap;
  label: string;
  route: string;
}

const QUICK_LOOP_ACTIONS: QuickAction[] = [
  { id: "coach", icon: "message-circle", label: "Coach", route: "/(tabs)/coach?intent=ask" },
  { id: "food", icon: "coffee", label: "Essen", route: "/pillar/fuel?tab=track" },
  { id: "run", icon: "activity", label: "Lauf", route: "/move/run" },
  { id: "checkin", icon: "sun", label: "Check-in", route: "/checkin" },
  { id: "workout", icon: "zap", label: "Workout", route: "/move/workout" },
  { id: "breath", icon: "wind", label: "Atemübung", route: "/breathwork" },
  { id: "sleep", icon: "moon", label: "Schlaf", route: "/checkin" },
  { id: "water", icon: "droplet", label: "Wasser", route: "/pillar/fuel?tab=track" },
  { id: "weight", icon: "bar-chart-2", label: "Gewicht", route: "/pillar/fuel?tab=track" },
  { id: "supps", icon: "plus-circle", label: "Supplement", route: "/pillar/fuel?tab=library" },
  { id: "community", icon: "users", label: "Community", route: "/(tabs)/discover" },
  { id: "goals", icon: "target", label: "Ziele", route: "/profile" },
];

// ─────────────────────────────────────────────────────────────────────────────
// MiniRecap — shown exactly once after onboarding completes at first score
// ─────────────────────────────────────────────────────────────────────────────
function MiniRecap() {
  const c = useColors();
  const { seenGuidance, markGuidanceSeen, onboarded } = useFoodLoop();
  const RECAP_ID = "recap:first_score";
  const seen = seenGuidance.includes(RECAP_ID);
  if (!onboarded || seen) return null;
  const entry = getGlossaryEntry(RECAP_ID);
  if (!entry) return null;
  return (
    <View
      style={{
        borderRadius: 14,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: c.border,
        backgroundColor: c.ink,
        padding: 16,
        gap: 6,
        marginBottom: 12,
      }}
    >
      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: c.background, letterSpacing: 0.2 }}>
        {entry.title}
      </Text>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: "rgba(255,255,255,0.72)", lineHeight: 19 }}>
        {entry.body}
      </Text>
      <Pressable
        onPress={() => markGuidanceSeen(RECAP_ID)}
        style={({ pressed }) => ({ alignSelf: "flex-start", marginTop: 4, opacity: pressed ? 0.6 : 1 })}
      >
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: "rgba(255,255,255,0.55)", letterSpacing: 0.3 }}>
          Verstanden ✕
        </Text>
      </Pressable>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PlanItemRow — single checkable plan action
// ─────────────────────────────────────────────────────────────────────────────
function PlanItemRow({
  item,
  onToggle,
}: {
  item: { id: string; slot: string; title: string; detail: string; pillar: PillarKey; done: boolean };
  onToggle: (id: string) => void;
}) {
  const c = useColors();
  const scaleRef = useRef(new Animated.Value(1)).current;

  const handlePress = useCallback(() => {
    tapFeedback();
    Animated.sequence([
      Animated.timing(scaleRef, { toValue: 0.92, duration: 80, useNativeDriver: true }),
      Animated.spring(scaleRef, { toValue: 1, useNativeDriver: true }),
    ]).start();
    onToggle(item.id);
  }, [item.id, onToggle, scaleRef]);

  return (
    <Pressable onPress={handlePress} style={s.planItemRow} accessibilityRole="checkbox" accessibilityState={{ checked: item.done }}>
      <Animated.View
        style={[
          s.planCheckbox,
          {
            backgroundColor: item.done ? c.ink : "transparent",
            borderColor: item.done ? c.ink : c.border,
          },
          { transform: [{ scale: scaleRef }] },
        ]}
      >
        {item.done ? <Feather name="check" size={11} color={c.background} /> : null}
      </Animated.View>
      <View style={{ flex: 1 }}>
        <Text
          style={[
            s.planItemTitle,
            { color: item.done ? c.tertiary : c.ink },
            item.done && { textDecorationLine: "line-through" },
          ]}
          numberOfLines={1}
        >
          {item.title}
        </Text>
        <Text style={[s.planItemSlot, { color: c.tertiary }]}>{item.slot}</Text>
      </View>
      <View style={[s.planPillarTag, { backgroundColor: c.surfaceSunken }]}>
        <Feather
          name={PILLAR_META[item.pillar].icon as keyof typeof Feather.glyphMap}
          size={10}
          color={c.secondary}
        />
      </View>
    </Pressable>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// FeedbackNudgeBanner — dismissible App Store feedback nudge
// ─────────────────────────────────────────────────────────────────────────────
function FeedbackNudgeBanner({ onDismiss }: { onDismiss: () => void }) {
  const c = useColors();
  return (
    <View style={[s.nudgeBanner, { backgroundColor: c.surface, borderColor: c.border }]}>
      <View style={{ flex: 1 }}>
        <Text style={[s.nudgeTitle, { color: c.ink }]}>Gefällt dir FoodLoop?</Text>
        <Text style={[s.nudgeSub, { color: c.secondary }]}>
          Eine kurze Bewertung hilft uns sehr — dauert unter 30 Sekunden.
        </Text>
      </View>
      <View style={s.nudgeActions}>
        <Pressable
          onPress={() => {
            tapFeedback();
            const url =
              Platform.OS === "android"
                ? "market://details?id=life.foodloop.app"
                : "https://apps.apple.com/app/foodloop/id6740302059";
            Linking.openURL(url).catch(() => {
              Linking.openURL("https://foodloop.life");
            });
            onDismiss();
          }}
          style={({ pressed }) => [
            s.nudgeBtn,
            { backgroundColor: c.ink },
            pressed && { opacity: 0.75 },
          ]}
        >
          <Text style={[s.nudgeBtnTxt, { color: c.background }]}>Bewerten</Text>
        </Pressable>
        <Pressable
          onPress={onDismiss}
          onPressIn={tapFeedback}
          style={({ pressed }) => [s.nudgeDismiss, pressed && { opacity: 0.6 }]}
          accessibilityLabel="Hinweis schließen"
        >
          <Feather name="x" size={15} color={c.tertiary} />
        </Pressable>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Screen
// ─────────────────────────────────────────────────────────────────────────────
export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useColors();
  const { shouldShow: showNudge, dismiss: dismissNudge } = useFeedbackNudge();

  const {
    today,
    history,
    score: localScore,
    profile,
    healthProfile,
    weather: weatherState,
    coachRole: coachRoleId,
    setCoachRole,
    rehabCase,
    rehabEntries,
    addRehabEntry,
    joinedChallenges,
    checkin,
    plan: planActions,
    togglePlanAction,
    completeProtocol,
    removeProtocolCompletion,
    protocolCompletions,
    rewardsPoints,
    lifeScore,
    rpi,
    pillarRoutines,
    pillarRoutineProgress,
  } = useFoodLoop();

  // Which pillar's routine quick-run is open (null = closed).
  const [routineRunPillar, setRoutineRunPillar] = useState<PillarKey | null>(null);

  // Notification deep-link: "/?openRoutine=<pillar>" (routine reminder tap)
  // lands here and should open that pillar's quick-run popup directly.
  // "1" is the legacy Fuel-only payload from older scheduled notifications.
  const { openRoutine } = useLocalSearchParams<{ openRoutine?: string }>();
  useEffect(() => {
    if (!openRoutine) return;
    const pillar: PillarKey | null =
      openRoutine === "1"
        ? "fuel"
        : openRoutine === "recover" || openRoutine === "move" || openRoutine === "fuel" || openRoutine === "mind"
          ? openRoutine
          : null;
    if (pillar) {
      const routine = pillarRoutines[pillar];
      if (routine && routine.steps.length > 0) setRoutineRunPillar(pillar);
    }
    // Clear the param so back-navigation / re-focus doesn't reopen the popup.
    router.setParams({ openRoutine: undefined });
  }, [openRoutine, pillarRoutines, router]);

  const checkinToday = !!checkin && checkin.date === today.date;

  const serverScoreRaw = useServerScore();
  const score = useMemo(
    () =>
      serverScoreRaw &&
      typeof serverScoreRaw === "object" &&
      "total" in serverScoreRaw &&
      (serverScoreRaw as any).total > 0
        ? serverScoreToScoreResult(serverScoreRaw as Parameters<typeof serverScoreToScoreResult>[0])
        : localScore,
    [serverScoreRaw, localScore],
  );

  const weatherCtx = useMemo(
    () => (weatherState.status === "ready" ? toWeatherContext(weatherState.data) : undefined),
    [weatherState.status, weatherState.data],
  );

  const plan = useMemo(
    () =>
      buildDailyOperatingPlan(
        today,
        history,
        score,
        profile.primaryGoal ?? "balanced",
        weatherCtx,
        [],
      ),
    [today, history, score, profile.primaryGoal, weatherCtx],
  );

  const limitingPillar = plan.limitingPillar;
  const displayName = profile.displayName ?? "Anna";

  const pillarScores = useMemo<Record<PillarKey, number>>(
    () => ({
      recover: score.pillars.recover.score,
      move: score.pillars.move.score,
      fuel: score.pillars.fuel.score,
      mind: score.pillars.mind.score,
    }),
    [score.pillars],
  );

  const twinStatus = useMemo(
    () => computeDigitalTwinStatus(score, today, history),
    [score, today, history],
  );

  const whatChanged = useMemo(() => computeWhatChanged(history)[0] ?? null, [history]);

  const bestAction = useMemo(() => {
    const rows = plan.pillarRows;
    if (!rows.length) return null;
    return rows.find((r) => r.pillar === limitingPillar) ?? rows[0];
  }, [plan.pillarRows, limitingPillar]);

  const activeRole = useMemo(() => resolveCoachRole(coachRoleId ?? "balanced"), [coachRoleId]);

  const reduceMotion = useReducedMotion();

  // Score badge animation — springs when the Biological Score total changes.
  const scoreAnim = useRef(new Animated.Value(1)).current;
  const prevScoreRef = useRef(score.total);
  React.useEffect(() => {
    if (prevScoreRef.current !== score.total) {
      prevScoreRef.current = score.total;
      Animated.sequence([
        Animated.spring(scoreAnim, { toValue: 1.06, useNativeDriver: true }),
        Animated.spring(scoreAnim, { toValue: 1, useNativeDriver: true }),
      ]).start();
    }
  }, [score.total, scoreAnim]);

  // Shimmer animation — pulses opacity while the server score is loading.
  // Respects reduceMotion: stays at a static mid-opacity when true.
  const shimmerAnim = useRef(new Animated.Value(1)).current;
  const shimmerLoopRef = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => {
    if (serverScoreRaw.loading && !reduceMotion) {
      shimmerLoopRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(shimmerAnim, { toValue: 0.35, duration: 700, useNativeDriver: true }),
          Animated.timing(shimmerAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
        ]),
      );
      shimmerLoopRef.current.start();
    } else {
      shimmerLoopRef.current?.stop();
      shimmerLoopRef.current = null;
      shimmerAnim.setValue(serverScoreRaw.loading ? 0.5 : 1);
    }
    return () => {
      shimmerLoopRef.current?.stop();
    };
  }, [serverScoreRaw.loading, reduceMotion, shimmerAnim]);

  const [rolePickerOpen, setRolePickerOpen] = useState(false);
  const [quickLoopOpen, setQuickLoopOpen] = useState(false);
  const [expandedPillar, setExpandedPillar] = useState<PillarKey | null>(null);
  const [showScoreShare, setShowScoreShare] = useState(false);

  // Toggle plan item: marks done in plan state AND applies the deterministic
  // metric effect via completeProtocol so the Biological Score responds.
  //
  // Idempotent: uses a date-scoped stable protocolId so re-checking the same
  // item never stacks effects. Unchecking removes the completion (score reverts).
  const handleTogglePlanItem = useCallback(
    (id: string) => {
      const item = planActions.find((a) => a.id === id);
      if (!item) return;
      const stableProtocolId = `plan-${today.date}-${id}`;
      togglePlanAction(id);
      if (!item.done) {
        // Marking done → add completion only if none exists for this item today
        const alreadyDone = protocolCompletions.some(
          (c) => c.protocolId === stableProtocolId,
        );
        if (!alreadyDone) {
          completeProtocol({
            protocolId: stableProtocolId,
            pillar: item.pillar,
            title: item.title,
            effect: PLAN_ITEM_EFFECTS[item.pillar],
          });
        }
      } else {
        // Marking undone → remove the corresponding completion to revert score
        const existing = protocolCompletions.find(
          (c) => c.protocolId === stableProtocolId,
        );
        if (existing) removeProtocolCompletion(existing.id);
      }
    },
    [planActions, today.date, togglePlanAction, completeProtocol,
      removeProtocolCompletion, protocolCompletions],
  );

  const rehabSnap = useMemo(() => {
    if (!rehabCase?.active) return null;
    const entry = rehabLatestEntry(rehabEntries, score.date);
    return rehabDailyRecommendation({
      caseType: rehabCase.type,
      entry,
      recoverScore: score.pillars.recover.score,
    });
  }, [rehabCase, rehabEntries, score.date, score.pillars.recover.score]);

  const preventionMatches = useMemo(
    () => buildPreventionMatches(score, profile, demoPreventionOffers).slice(0, 3),
    [score, profile],
  );

  const bioAge = useMemo(
    () => computeBiologicalAge(score, history, healthProfile?.dateOfBirth ?? ""),
    [score, history, healthProfile?.dateOfBirth],
  );

  const navigate = useCallback(
    (route: string) => {
      router.push(route as any);
    },
    [router],
  );

  // ── Score share ────────────────────────────────────────────────────────────
  const scoreShareCard = useMemo(
    () => buildScoreSharePayload(score, today).card,
    [score, today],
  );

  const handleShareScore = useCallback(async () => {
    tapFeedback();
    setShowScoreShare(true);
  }, []);

  const donePlan = planActions.filter((a) => a.done).length;
  const totalPlan = planActions.length;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 170,
          paddingHorizontal: 20,
        }}
      >
        {/* ── Header ── */}
        <View style={s.header}>
          <View style={s.headerLeft}>
            <LogoMark size={26} color={c.ink} />
            <Text style={[s.eyebrow, { color: c.tertiary }]}>{eyebrowLabel()}</Text>
          </View>
          <View style={s.headerRight}>
            <Pressable
              onPress={() => navigate("/(tabs)/coach?intent=ask")}
              onPressIn={tapFeedback}
              accessibilityRole="button"
              accessibilityLabel="AI Coach öffnen"
              style={({ pressed }) => [
                s.iconBtn,
                { borderColor: c.border, backgroundColor: c.surface },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Feather name="message-circle" size={17} color={c.ink} />
            </Pressable>
            <Pressable
              onPress={() => navigate("/profile")}
              onPressIn={tapFeedback}
              accessibilityRole="button"
              accessibilityLabel="Profil öffnen"
            >
              <ProfileAvatar
                imageUri={healthProfile?.imageUri}
                initials={initialsFrom(displayName)}
                size={36}
              />
            </Pressable>
          </View>
        </View>

        {/* ── Greeting ── */}
        <Text style={[s.greeting, { color: c.ink }]}>{greetingLabel(displayName)}</Text>

        {/* ── Coach Mark ── */}
        <CoachMark guidanceId="tour:home" />

        {/* ── FoodLoop Score Card (unified, with pillar inline preview) ── */}
        <Pressable
          onPress={() => navigate("/score-detail")}
          onPressIn={tapFeedback}
          style={({ pressed }) => [
            s.card,
            { backgroundColor: c.surface, borderColor: c.border },
            pressed && { opacity: 0.85 },
          ]}
        >
          <View style={s.scoreTopRow}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={[s.cardEyebrow, { color: c.tertiary }]}>FOODLOOP SCORE</Text>
                <InfoIcon glossaryId="score" size={11} />
                {/* ── Score data-source badge ── */}
                {serverScoreRaw.loading ? (
                  <View style={[s.scoreBadge, { backgroundColor: c.surfaceSunken }]}>
                    <Text style={[s.scoreBadgeTxt, { color: c.tertiary }]}>WIRD GELADEN</Text>
                  </View>
                ) : serverScoreRaw.pendingProviderSwitch ? (
                  <View style={[s.scoreBadge, { backgroundColor: c.surfaceSunken }]}>
                    <Text style={[s.scoreBadgeTxt, { color: c.tertiary }]}>SYNC LÄUFT</Text>
                  </View>
                ) : serverScoreRaw.source === "server" ? (
                  <View style={[s.scoreBadge, { backgroundColor: c.ink }]}>
                    <Text style={[s.scoreBadgeTxt, { color: c.background }]}>ECHTE DATEN</Text>
                  </View>
                ) : null}
              </View>
              {serverScoreRaw.pendingProviderSwitch ? (
                // Score is transiently degraded during a provider migration gap —
                // show a neutral placeholder instead of a misleading low number.
                <View style={s.scoreNumRow}>
                  <Text style={[s.scoreNum, { color: c.border }]}>–</Text>
                  <Text style={[s.scoreMax, { color: c.tertiary }]}>/100</Text>
                </View>
              ) : (
                <Animated.View style={[s.scoreNumRow, { opacity: shimmerAnim }]}>
                  <Animated.Text
                    style={[s.scoreNum, { color: c.ink, transform: [{ scale: scoreAnim }] }]}
                  >
                    {Math.round(lifeScore.total)}
                  </Animated.Text>
                  <Text style={[s.scoreMax, { color: c.tertiary }]}>/100</Text>
                </Animated.View>
              )}
              {/* ── Error / status row ── */}
              {serverScoreRaw.error ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11.5, color: c.tertiary }}>
                    Score konnte nicht geladen werden.
                  </Text>
                  <Pressable
                    onPress={(e) => { e.stopPropagation(); serverScoreRaw.retry(); }}
                    hitSlop={8}
                    style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                    accessibilityRole="button"
                    accessibilityLabel="Score neu laden"
                  >
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11.5, color: c.ink }}>
                      Erneut versuchen
                    </Text>
                  </Pressable>
                </View>
              ) : serverScoreRaw.pendingProviderSwitch ? (
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11.5, color: c.tertiary, marginTop: 2 }}>
                  Neuer Datenimport läuft — Score wird aktualisiert.
                </Text>
              ) : (
                <Text style={[s.scoreStatus, { color: c.secondary }]}>{twinStatus.label}</Text>
              )}
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Pressable
                onPress={(e) => { e.stopPropagation(); handleShareScore(); }}
                hitSlop={10}
                accessibilityLabel="Score teilen"
              >
                <Feather name="share-2" size={16} color={c.tertiary} />
              </Pressable>
              <Feather name="chevron-right" size={18} color={c.tertiary} />
            </View>
          </View>

          {/* Pillar bars — tapping expands inline preview instead of navigating */}
          <View style={s.scorePillarsRow}>
            {(["recover", "move", "fuel", "mind"] as PillarKey[]).map((pk) => {
              const isExpanded = expandedPillar === pk;
              return (
                <Pressable
                  key={pk}
                  onPress={(e) => {
                    e.stopPropagation();
                    tapFeedback();
                    setExpandedPillar(isExpanded ? null : pk);
                  }}
                  style={s.scorePillarCol}
                >
                  <View style={[s.scorePillarTrack, { backgroundColor: c.surfaceSunken }]}>
                    <View
                      style={[
                        s.scorePillarFill,
                        {
                          backgroundColor: pk === limitingPillar ? c.ink : (isExpanded ? c.secondary : c.secondary),
                          width: `${Math.max(4, Math.min(100, pillarScores[pk]))}%`,
                          opacity: isExpanded ? 1 : 0.7,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[s.scorePillarLabel, { color: isExpanded ? c.ink : c.tertiary, fontFamily: isExpanded ? "Inter_600SemiBold" : "Inter_500Medium" }]}>
                    {PILLAR_META[pk].label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Inline pillar preview (accordion) */}
          {expandedPillar ? (
            <View style={[s.pillarPreview, { borderTopColor: c.border }]}>
              <View style={s.pillarPreviewTop}>
                <View style={[s.pillarPreviewIconWrap, { backgroundColor: c.surfaceSunken }]}>
                  <Feather
                    name={PILLAR_META[expandedPillar].icon as keyof typeof Feather.glyphMap}
                    size={16}
                    color={c.ink}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.pillarPreviewLabel, { color: c.tertiary }]}>
                    {PILLAR_META[expandedPillar].label.toUpperCase()}
                  </Text>
                  <Text style={[s.pillarPreviewScore, { color: c.ink }]}>
                    {Math.round(pillarScores[expandedPillar])}{" "}
                    <Text style={[s.pillarPreviewScoreMax, { color: c.tertiary }]}>/100</Text>
                  </Text>
                </View>
              </View>
              {(() => {
                const row = plan.pillarRows.find((r) => r.pillar === expandedPillar);
                return row ? (
                  <Text style={[s.pillarPreviewAction, { color: c.secondary }]} numberOfLines={2}>
                    {row.label}
                  </Text>
                ) : null;
              })()}
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  tapFeedback();
                  navigate(`/pillar/${expandedPillar}`);
                }}
                style={({ pressed }) => [s.pillarPreviewBtn, { borderColor: c.border }, pressed && { opacity: 0.7 }]}
              >
                <Text style={[s.pillarPreviewBtnTxt, { color: c.ink }]}>Mehr →</Text>
              </Pressable>
            </View>
          ) : null}
        </Pressable>

        {/* ── Biologisches Alter Teaser ── */}
        {bioAge.chronologicalAge != null && (
          <Pressable
            onPress={() => navigate("/(tabs)/twin")}
            onPressIn={tapFeedback}
            accessibilityRole="button"
            accessibilityLabel={`Biologisches Alter: ${bioAge.biologicalAge} Jahre. Zum Digitalen Zwilling.`}
            style={({ pressed }) => [
              s.card,
              { backgroundColor: c.surface, borderColor: c.border },
              pressed && { opacity: 0.85 },
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <View style={{ flex: 1 }}>
                <Text style={[s.cardEyebrow, { color: c.tertiary }]}>BIOLOGISCHES ALTER</Text>
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 4 }}>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.8 }}>
                    {bioAge.biologicalAge}
                  </Text>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 15, color: c.secondary }}>
                    Jahre
                  </Text>
                  {bioAge.delta < 0 && (
                    <View style={{ marginLeft: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, backgroundColor: c.surfaceSunken }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>
                        {bioAge.delta.toFixed(1)} Jahre
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 3 }} numberOfLines={1}>
                  {bioAge.dominantFactor.statement}
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color={c.tertiary} />
            </View>
          </Pressable>
        )}

        {/* ── Apple-Watch-Check-in-Bestätigung ── */}
        <WatchCheckinBanner />

        {/* ── Mini-Recap ── */}
        <MiniRecap />

        {/* ── Nächste Aktion: Mind Check-in ── */}
        {!checkinToday ? (
          <Pressable
            onPress={() => navigate("/checkin")}
            onPressIn={tapFeedback}
            accessibilityRole="button"
            accessibilityLabel="Mind Check-In ausfüllen"
            style={({ pressed }) => [
              s.card,
              { backgroundColor: c.surface, borderColor: c.border },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={[s.cardEyebrow, { color: c.tertiary }]}>NÄCHSTE AKTION</Text>
            <View style={s.actionRow}>
              <View style={[s.actionIconWrap, { backgroundColor: c.surfaceSunken }]}>
                <Feather name="moon" size={18} color={c.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.actionLabel, { color: c.ink }]}>Mind Check-In ausfüllen</Text>
                <Text style={[s.actionReason, { color: c.tertiary }]} numberOfLines={2}>
                  Dein heutiger Mind Check-in fehlt noch — dauert unter 30 Sekunden.
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color={c.tertiary} />
            </View>
          </Pressable>
        ) : null}

        {/* ── Beste Aktion heute ── */}
        {bestAction ? (
          <Pressable
            onPress={() => navigate(bestAction.route)}
            onPressIn={tapFeedback}
            style={({ pressed }) => [
              s.card,
              { backgroundColor: c.surface, borderColor: c.border },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={[s.cardEyebrow, { color: c.tertiary }]}>BESTE AKTION HEUTE</Text>
            <View style={s.actionRow}>
              <View style={[s.actionIconWrap, { backgroundColor: c.surfaceSunken }]}>
                <Feather
                  name={PILLAR_META[(bestAction.pillar ?? "recover") as PillarKey].icon as any}
                  size={18}
                  color={c.ink}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.actionLabel, { color: c.ink }]}>{bestAction.label}</Text>
                <Text style={[s.actionReason, { color: c.tertiary }]} numberOfLines={2}>
                  {bestAction.reason}
                </Text>
              </View>
              <Feather name="arrow-right" size={18} color={c.tertiary} />
            </View>
          </Pressable>
        ) : null}

        {/* ── Was hat sich geändert ── */}
        <Pressable
          onPress={() => navigate("/twin")}
          onPressIn={tapFeedback}
          style={({ pressed }) => [
            s.card,
            { backgroundColor: c.surface, borderColor: c.border },
            pressed && { opacity: 0.85 },
          ]}
        >
          <View style={s.cardHeader}>
            <Text style={[s.cardEyebrow, { color: c.tertiary }]}>WAS HAT SICH GEÄNDERT</Text>
            {whatChanged ? (
              <View style={[s.confChip, { backgroundColor: c.surfaceSunken }]}>
                <Text style={[s.confChipText, { color: c.secondary }]}>
                  Konfidenz {whatChanged.confidence}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={[s.cardBody, { color: c.ink }]}>
            {whatChanged
              ? whatChanged.headline
              : "Heute keine auffälligen Veränderungen — schöne Konstanz. Bleib bei deiner Routine."}
          </Text>
        </Pressable>

        {/* ── Tagesplan — checkable plan items ── */}
        {planActions.length > 0 ? (
          <View style={[s.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <View style={s.cardHeader}>
              <Text style={[s.cardEyebrow, { color: c.tertiary }]}>TAGESPLAN</Text>
              <Text style={[s.planProgress, { color: c.secondary }]}>
                {donePlan}/{totalPlan}
              </Text>
            </View>
            {planActions.map((item, idx) => (
              <View key={item.id}>
                {idx > 0 ? (
                  <View style={[s.planDivider, { backgroundColor: c.border }]} />
                ) : null}
                <PlanItemRow item={item} onToggle={handleTogglePlanItem} />
              </View>
            ))}
          </View>
        ) : null}

        {/* ── Pillar-Routinen — Nächste Aktionen quick-run cards ──
            One row per pillar with a saved routine that still has open
            (undecided) steps today; skipped steps count as handled. Reappears
            fresh the next day because the progress record is keyed to today's
            date. */}
        {(() => {
          const openRoutines = (Object.keys(ROUTINE_CONFIG) as PillarKey[]).filter((p) => {
            const routine = pillarRoutines[p];
            if (!routine) return false;
            const prog = pillarRoutineProgress[p];
            return routine.steps.some(
              (st) =>
                !(prog && prog.date === today.date && prog.steps[st.id] !== undefined),
            );
          });
          if (openRoutines.length === 0) return null;
          const decidedTotal = openRoutines.reduce((sum, p) => {
            const prog = pillarRoutineProgress[p];
            if (!prog || prog.date !== today.date) return sum;
            return (
              sum +
              pillarRoutines[p]!.steps.filter((st) => prog.steps[st.id] !== undefined).length
            );
          }, 0);
          const stepsTotal = openRoutines.reduce(
            (sum, p) => sum + pillarRoutines[p]!.steps.length,
            0,
          );
          return (
            <View style={[s.card, { backgroundColor: c.surface, borderColor: c.border }]}>
              <View style={s.cardHeader}>
                <Text style={[s.cardEyebrow, { color: c.tertiary }]}>NÄCHSTE AKTIONEN</Text>
                <Text style={[s.planProgress, { color: c.secondary }]}>
                  {decidedTotal}/{stepsTotal}
                </Text>
              </View>
              {openRoutines.map((p, idx) => {
                const routine = pillarRoutines[p]!;
                return (
                  <View key={p}>
                    {idx > 0 ? (
                      <View style={[s.planDivider, { backgroundColor: c.border }]} />
                    ) : null}
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                      <View
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 18,
                          backgroundColor: c.ink,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Feather
                          name={PILLAR_META[p].icon as keyof typeof Feather.glyphMap}
                          size={16}
                          color={c.primaryForeground}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}
                          numberOfLines={1}
                        >
                          {routine.name}
                        </Text>
                        <Text
                          style={{
                            fontFamily: "Inter_500Medium",
                            fontSize: 12,
                            color: c.secondary,
                            marginTop: 2,
                          }}
                        >
                          {routine.steps.length} Schritte · vom {PILLAR_META[p].label}-Coach
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => setRoutineRunPillar(p)}
                        onPressIn={tapFeedback}
                        accessibilityRole="button"
                        accessibilityLabel={`${PILLAR_META[p].label}-Routine durchgehen`}
                        style={({ pressed }) => [
                          {
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 6,
                            backgroundColor: c.ink,
                            paddingHorizontal: 12,
                            paddingVertical: 9,
                            borderRadius: 12,
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                      >
                        <Feather name="play" size={12} color={c.primaryForeground} />
                        <Text
                          style={{
                            fontFamily: "Inter_600SemiBold",
                            fontSize: 12,
                            color: c.primaryForeground,
                          }}
                        >
                          Durchgehen
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          );
        })()}

        {/* ── Quick Loop strip (horizontal scroll, visible actions) ── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.quickRow}
          style={{ marginHorizontal: -20, marginBottom: 6 }}
        >
          {QUICK_LOOP_ACTIONS.slice(0, 6).map((qa) => (
            <Pressable
              key={qa.id}
              onPress={() => navigate(qa.route)}
              onPressIn={tapFeedback}
              accessibilityRole="button"
              accessibilityLabel={qa.label}
              style={({ pressed }) => [s.quickItem, pressed && { opacity: 0.7 }]}
            >
              <View style={[s.quickCircle, { backgroundColor: c.surface, borderColor: c.border }]}>
                <Feather name={qa.icon} size={20} color={c.ink} />
              </View>
              <Text style={[s.quickLabel, { color: c.secondary }]}>{qa.label}</Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => setQuickLoopOpen(true)}
            onPressIn={tapFeedback}
            accessibilityRole="button"
            accessibilityLabel="Alle Quick-Loop-Aktionen"
            style={({ pressed }) => [s.quickItem, pressed && { opacity: 0.7 }]}
          >
            <View style={[s.quickCircle, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Feather name="grid" size={20} color={c.ink} />
            </View>
            <Text style={[s.quickLabel, { color: c.secondary }]}>Mehr</Text>
          </Pressable>
        </ScrollView>

        {/* ── Rehab Coach card — only when a case is active and persisted ── */}
        {shouldShowRehabCard(rehabCase, rehabSnap) ? (
          <View style={[s.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            {/* Tap to navigate to full rehab screen */}
            <Pressable
              onPress={() => navigate("/rehab" as any)}
              onPressIn={tapFeedback}
              accessibilityRole="button"
              accessibilityLabel="Reha-Übersicht öffnen"
              style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <Feather name="shield" size={14} color={c.secondary} />
                <Text style={[s.cardEyebrow, { color: c.tertiary }]}>REHA-COACH</Text>
                <View style={{ flex: 1 }} />
                <Feather name="chevron-right" size={13} color={c.tertiary} />
              </View>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15.5, color: c.ink, letterSpacing: -0.2 }}>
                {rehabSnap!.headline}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 5, lineHeight: 19 }} numberOfLines={2}>
                {rehabSnap!.rationale}
              </Text>
            </Pressable>

            {/* Inline quick-log row */}
            <RehabQuickLogRow
              todayISO={today.date}
              rehabEntries={rehabEntries}
              onLog={addRehabEntry}
              c={c}
              onNavigateDetail={() => navigate("/rehab-entry" as any)}
            />
          </View>
        ) : null}

        {/* ── Aktive Challenge card — pointer to community challenge tracking ── */}
        {(() => {
          const activeChallenge = joinedChallenges.length > 0
            ? demoChallenges.find((ch) => ch.id === joinedChallenges[joinedChallenges.length - 1])
            : undefined;
          if (!activeChallenge) return null;
          return (
            <Pressable
              onPress={() => navigate(`/challenge/${activeChallenge.id}` as any)}
              onPressIn={tapFeedback}
              accessibilityRole="button"
              accessibilityLabel="Aktive Challenge öffnen"
              style={({ pressed }) => [s.card, { backgroundColor: c.surface, borderColor: c.border }, pressed && { opacity: 0.8 }]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <Feather name="award" size={14} color={c.secondary} />
                <Text style={[s.cardEyebrow, { color: c.tertiary }]}>DEINE CHALLENGE</Text>
                <View style={{ flex: 1 }} />
                <Feather name="chevron-right" size={13} color={c.tertiary} />
              </View>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15.5, color: c.ink, letterSpacing: -0.2 }}>
                {activeChallenge.title}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 5, lineHeight: 19 }} numberOfLines={2}>
                Wirkt auf {PILLAR_META[activeChallenge.pillar].label} · weiter im Community-Tab verfolgen
              </Text>
            </Pressable>
          );
        })()}

        {/* ── Prävention für dich ── */}
        {preventionMatches.length > 0 ? (
          <View>
            <Text style={[s.sectionLabel, { color: c.tertiary }]}>PRÄVENTION FÜR DICH</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 12, paddingRight: 4 }}
              style={{ marginHorizontal: -20, paddingHorizontal: 20, marginBottom: 6 }}
            >
              {preventionMatches.map((m) => (
                <Pressable
                  key={m.offer.id}
                  onPress={() => navigate("/prevention")}
                  onPressIn={tapFeedback}
                  style={({ pressed }) => [
                    s.preventionCard,
                    { backgroundColor: c.surface, borderColor: c.border },
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <View style={[s.preventionIcon, { backgroundColor: c.surfaceSunken }]}>
                    <Feather name="shield" size={14} color={c.secondary} />
                  </View>
                  <Text style={[s.preventionTitle, { color: c.ink }]} numberOfLines={2}>
                    {m.offer.title}
                  </Text>
                  <Text style={[s.preventionProvider, { color: c.tertiary }]} numberOfLines={1}>
                    {m.offer.provider}
                  </Text>
                  {m.offer.subsidyCents > 0 ? (
                    <View style={[s.preventionBadge, { backgroundColor: c.surfaceSunken }]}>
                      <Text style={[s.preventionBadgeTxt, { color: c.secondary }]}>
                        {m.offer.subsidyLabel}
                      </Text>
                    </View>
                  ) : null}
                  <Text style={[s.preventionAction, { color: c.ink }]}>
                    {m.offer.actionLabel} →
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* ── Coach Card (with reward points mini-line) ── */}
        <Pressable
          onPress={() => navigate("/(tabs)/coach")}
          onPressIn={tapFeedback}
          style={({ pressed }) => [
            s.coachCard,
            { backgroundColor: c.ink },
            pressed && { opacity: 0.9 },
          ]}
        >
          <View style={s.coachAvatar}>
            <Feather name="message-circle" size={18} color={c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 2, flexWrap: "wrap" }}>
              <Text style={s.coachTitle}>AI Coach</Text>
              <Pressable
                onPress={(e) => { e.stopPropagation(); tapFeedback(); setRolePickerOpen(true); }}
                accessibilityRole="button"
                accessibilityLabel={`Aktiver Modus: ${activeRole.label}. Tippen zum Wechseln.`}
                style={({ pressed }) => [s.roleBadge, pressed && { opacity: 0.7 }]}
              >
                <Feather name={activeRole.icon as React.ComponentProps<typeof Feather>["name"]} size={10} color="rgba(255,255,255,0.7)" />
                <Text style={s.roleBadgeTxt}>{activeRole.label}</Text>
                <Feather name="chevron-down" size={9} color="rgba(255,255,255,0.5)" />
              </Pressable>
            </View>
            <Text style={s.coachSub} numberOfLines={2}>
              {limitingPillar
                ? `Warum limitiert ${PILLAR_META[limitingPillar].label} meinen Score heute?`
                : "Was soll ich heute als Erstes tun?"}
            </Text>
            {rewardsPoints > 0 ? (
              <Text style={s.coachPoints}>
                ✦ {rewardsPoints} Punkte gesammelt
              </Text>
            ) : null}
          </View>
          <Feather name="arrow-right" size={16} color="rgba(255,255,255,0.7)" />
        </Pressable>

        <View style={{ marginTop: 22 }}>
          <CoreNavBar variant="inline" />
        </View>
      </ScrollView>

      {/* ── FAB — Quick Loop (all 12 actions) ── */}
      <Pressable
        onPress={() => { tapFeedback(); setQuickLoopOpen(true); }}
        accessibilityRole="button"
        accessibilityLabel="Quick Loop öffnen"
        style={[
          s.fab,
          {
            backgroundColor: c.ink,
            bottom: insets.bottom + 80,
          },
        ]}
      >
        <Feather name="plus" size={22} color={c.background} />
      </Pressable>

      {/* ── Feedback nudge banner ── */}
      {showNudge ? (
        <View style={{ position: "absolute", bottom: insets.bottom + 136, left: 16, right: 16 }}>
          <FeedbackNudgeBanner onDismiss={dismissNudge} />
        </View>
      ) : null}

      {/* ── Pillar-Routine quick-run checklist ── */}
      {routineRunPillar ? (
        <RoutineQuickRun
          pillar={routineRunPillar}
          visible
          onClose={() => setRoutineRunPillar(null)}
        />
      ) : null}

      {/* ── Quick Loop Sheet ── */}
      <Modal
        visible={quickLoopOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setQuickLoopOpen(false)}
      >
        <Pressable style={s.pickerOverlay} onPress={() => setQuickLoopOpen(false)}>
          <Pressable style={[s.pickerSheet, { backgroundColor: c.surface }]} onPress={() => {}}>
            <View style={[s.pickerHandle, { backgroundColor: c.border }]} />
            <Text style={[s.pickerTitle, { color: c.ink }]}>Quick Loop</Text>
            <Text style={[s.pickerSub, { color: c.secondary }]}>
              Direkt zu einer Aktion springen.
            </Text>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              <View style={s.quickLoopGrid}>
                {QUICK_LOOP_ACTIONS.map((qa) => (
                  <Pressable
                    key={qa.id}
                    onPress={() => {
                      tapFeedback();
                      setQuickLoopOpen(false);
                      navigate(qa.route);
                    }}
                    style={({ pressed }) => [
                      s.quickLoopCell,
                      { backgroundColor: c.surfaceSunken, borderColor: c.border },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <View style={[s.quickLoopIcon, { backgroundColor: c.surface }]}>
                      <Feather name={qa.icon} size={20} color={c.ink} />
                    </View>
                    <Text style={[s.quickLoopLabel, { color: c.ink }]}>{qa.label}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── Coach Mode Picker Modal ── */}
      <Modal
        visible={rolePickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setRolePickerOpen(false)}
      >
        <Pressable style={s.pickerOverlay} onPress={() => setRolePickerOpen(false)}>
          <Pressable style={[s.pickerSheet, { backgroundColor: c.surface }]} onPress={() => {}}>
            <View style={[s.pickerHandle, { backgroundColor: c.border }]} />
            <Text style={[s.pickerTitle, { color: c.ink }]}>Coach-Modus wählen</Text>
            <Text style={[s.pickerSub, { color: c.secondary }]}>
              Der Modus beeinflusst, worauf dein Coach seinen Fokus legt.
            </Text>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 400 }}>
              {COACH_ROLE_ORDER.map((id) => {
                const r = COACH_ROLES[id];
                const active = id === (coachRoleId ?? "balanced");
                return (
                  <Pressable
                    key={id}
                    onPress={() => {
                      tapFeedback();
                      setCoachRole(id);
                      setRolePickerOpen(false);
                    }}
                    style={({ pressed }) => [
                      s.pickerRow,
                      { borderColor: c.border },
                      active && { backgroundColor: c.surfaceSunken },
                      pressed && { opacity: 0.75 },
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active }}
                  >
                    <View style={[s.pickerIconWrap, { backgroundColor: active ? c.ink : c.surfaceSunken }]}>
                      <Feather name={r.icon as React.ComponentProps<typeof Feather>["name"]} size={15} color={active ? "#fff" : c.secondary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.pickerRowLabel, { color: c.ink }]}>{r.label}</Text>
                      <Text style={[s.pickerRowSub, { color: c.secondary }]} numberOfLines={1}>{r.short}</Text>
                    </View>
                    {active ? <Feather name="check" size={15} color={c.ink} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── Score Share Modal ── */}
      <ShareSheetModal
        visible={showScoreShare}
        onClose={() => setShowScoreShare(false)}
        card={scoreShareCard}
        title="Score teilen"
      />
    </View>
  );
}

// ─── Rehab quick-log components (inline in Today card) ────────────────────────

type RehabLogEntry = { pain: number; swelling: number; mobility: number; symmetry: number; reps: number };

function StepperCell({
  label,
  value,
  min,
  max,
  step,
  onChange,
  c,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  c: ReturnType<typeof useColors>;
}) {
  return (
    <View style={{ flex: 1, backgroundColor: c.surfaceSunken, borderRadius: 10, padding: 8, alignItems: "center" }}>
      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 10, color: c.tertiary, letterSpacing: 0.3, textTransform: "uppercase" }}>
        {label}
      </Text>
      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, marginVertical: 4, fontVariant: ["tabular-nums"] as any }}>
        {value}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <Pressable
          onPress={() => onChange(Math.max(min, value - step))}
          accessibilityRole="button"
          accessibilityLabel={`${label} verringern`}
          hitSlop={8}
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
        >
          <Feather name="minus" size={16} color={c.secondary} />
        </Pressable>
        <Pressable
          onPress={() => onChange(Math.min(max, value + step))}
          accessibilityRole="button"
          accessibilityLabel={`${label} erhöhen`}
          hitSlop={8}
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
        >
          <Feather name="plus" size={16} color={c.secondary} />
        </Pressable>
      </View>
    </View>
  );
}

function RehabQuickLogRow({
  todayISO,
  rehabEntries,
  onLog,
  c,
  onNavigateDetail,
}: {
  todayISO: string;
  rehabEntries: Array<{ id: string; date: string; pain: number; mobility: number; symmetry: number; reps?: number }>;
  onLog: (e: RehabLogEntry) => void;
  c: ReturnType<typeof useColors>;
  onNavigateDetail: () => void;
}) {
  const todayEntry = rehabEntries.find((e) => e.date === todayISO) ?? null;
  const [pain, setPain] = useState(() => todayEntry?.pain ?? 3);
  const [mobility, setMobility] = useState(() => todayEntry?.mobility ?? 70);
  const [reps, setReps] = useState(() => todayEntry?.reps ?? 10);
  const [submitted, setSubmitted] = useState(false);

  const alreadyLogged = !!todayEntry;
  const showSummary = alreadyLogged || submitted;

  const handleSubmit = () => {
    onLog({ pain, swelling: pain >= 3 ? 1 : 0, mobility, symmetry: todayEntry?.symmetry ?? 65, reps });
    setSubmitted(true);
  };

  if (showSummary) {
    const displayEntry = submitted ? { pain, mobility, reps } : { pain: todayEntry!.pain, mobility: todayEntry!.mobility, reps: todayEntry!.reps ?? 0 };
    return (
      <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Feather name="check-circle" size={13} color={c.secondary} />
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12.5, color: c.secondary, flex: 1 }}>
          Schmerz {displayEntry.pain} · ROM {displayEntry.mobility}% · {displayEntry.reps} Wdh.
        </Text>
        <Pressable
          onPress={onNavigateDetail}
          accessibilityRole="button"
          accessibilityLabel="Werte aktualisieren"
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12.5, color: c.tertiary }}>Aktualisieren →</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ marginTop: 12 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <StepperCell label="Schmerz" value={pain} min={0} max={10} step={1} onChange={setPain} c={c} />
        <StepperCell label="ROM %" value={mobility} min={0} max={100} step={5} onChange={setMobility} c={c} />
        <StepperCell label="Wdh." value={reps} min={0} max={50} step={5} onChange={setReps} c={c} />
      </View>
      <Pressable
        onPress={handleSubmit}
        accessibilityRole="button"
        accessibilityLabel="Reha-Werte speichern"
        style={({ pressed }) => ({
          marginTop: 10,
          backgroundColor: c.ink,
          borderRadius: 10,
          paddingVertical: 10,
          alignItems: "center",
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13.5, color: "#fff" }}>
          Werte speichern
        </Text>
      </Pressable>
    </View>
  );
}

// ─── End rehab quick-log components ───────────────────────────────────────────

const s = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
  },
  greeting: {
    fontFamily: "Inter_700Bold",
    fontSize: 24,
    letterSpacing: -0.5,
    marginTop: 16,
    marginBottom: 12,
  },

  scoreTopRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  scoreNumRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginTop: 6,
  },
  scoreNum: {
    fontFamily: "Inter_700Bold",
    fontSize: 48,
    letterSpacing: -1.5,
    lineHeight: 52,
  },
  scoreMax: {
    fontFamily: "Inter_500Medium",
    fontSize: 16,
    marginBottom: 8,
    marginLeft: 2,
  },
  scoreStatus: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    marginTop: 2,
  },
  scoreBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  scoreBadgeTxt: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 9,
    letterSpacing: 0.6,
  },
  scorePillarsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  scorePillarCol: {
    flex: 1,
    gap: 6,
  },
  scorePillarTrack: {
    height: 5,
    borderRadius: 3,
    overflow: "hidden",
  },
  scorePillarFill: {
    height: 5,
    borderRadius: 3,
  },
  scorePillarLabel: {
    fontSize: 11,
  },

  pillarPreview: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  pillarPreviewTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  pillarPreviewIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  pillarPreviewLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 1,
  },
  pillarPreviewScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    letterSpacing: -0.5,
    marginTop: 1,
  },
  pillarPreviewScoreMax: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
  },
  pillarPreviewAction: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 18,
  },
  pillarPreviewBtn: {
    alignSelf: "flex-start",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 2,
  },
  pillarPreviewBtnTxt: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12.5,
  },

  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    marginTop: 14,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  cardEyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
  },
  cardBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 14.5,
    lineHeight: 21,
  },
  confChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  confChipText: {
    fontFamily: "Inter_500Medium",
    fontSize: 10.5,
    letterSpacing: 0.1,
  },

  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 12,
  },
  actionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  actionLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 15.5,
    letterSpacing: -0.2,
  },
  actionReason: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 3,
  },

  planProgress: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
  },
  planItemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  planCheckbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  planItemTitle: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    letterSpacing: -0.1,
  },
  planItemSlot: {
    fontFamily: "Inter_400Regular",
    fontSize: 11.5,
    marginTop: 2,
  },
  planPillarTag: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  planDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 34,
  },

  sectionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
    marginTop: 18,
    marginBottom: 10,
  },

  preventionCard: {
    width: 180,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 6,
  },
  preventionIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  preventionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13.5,
    letterSpacing: -0.1,
    lineHeight: 18,
  },
  preventionProvider: {
    fontFamily: "Inter_400Regular",
    fontSize: 11.5,
    lineHeight: 15,
  },
  preventionBadge: {
    alignSelf: "flex-start",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  preventionBadgeTxt: {
    fontFamily: "Inter_500Medium",
    fontSize: 10.5,
  },
  preventionAction: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    marginTop: 2,
  },

  quickRow: {
    flexDirection: "row",
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 4,
  },
  quickItem: { alignItems: "center", width: 64 },
  quickCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 7,
  },
  quickLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 11.5,
  },

  fab: {
    position: "absolute",
    right: 20,
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },

  quickLoopGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    paddingBottom: 12,
  },
  quickLoopCell: {
    width: "30%",
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    alignItems: "center",
    gap: 8,
  },
  quickLoopIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  quickLoopLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    textAlign: "center",
  },

  coachCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 20,
    padding: 16,
    marginTop: 16,
  },
  coachAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  coachTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: "#fff",
    letterSpacing: -0.2,
  },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  roleBadgeTxt: {
    fontFamily: "Inter_500Medium",
    fontSize: 10.5,
    color: "rgba(255,255,255,0.7)",
  },
  coachSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.7)",
    marginTop: 3,
    lineHeight: 18,
  },
  coachPoints: {
    fontFamily: "Inter_500Medium",
    fontSize: 11.5,
    color: "rgba(255,255,255,0.55)",
    marginTop: 4,
  },

  nudgeBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  nudgeTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13.5,
    letterSpacing: -0.1,
  },
  nudgeSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  nudgeActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  nudgeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  nudgeBtnTxt: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12.5,
  },
  nudgeDismiss: {
    padding: 4,
  },

  pickerOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  pickerSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 36,
  },
  pickerHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 20,
  },
  pickerTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 19,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  pickerSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13.5,
    lineHeight: 20,
    marginBottom: 16,
  },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 14,
    marginBottom: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pickerIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  pickerRowLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14.5,
    letterSpacing: -0.1,
  },
  pickerRowSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    marginTop: 1,
  },
});
