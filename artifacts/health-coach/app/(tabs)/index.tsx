import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CreatePostSheet } from "@/components/connect/CreatePostSheet";
import { ScoreOrb3D } from "@/components/ScoreOrb3D";
import { WidgetBoard } from "@/components/WidgetBoard";
import { CoachWidget } from "@/components/widgets/CoachWidget";
import { DailyPlanWidget } from "@/components/widgets/DailyPlanWidget";
import { HealthGraphWidget } from "@/components/widgets/HealthGraphWidget";
import { NBAWidget } from "@/components/widgets/NBAWidget";
import { PillarsWidget } from "@/components/widgets/PillarsWidget";
import { RewardsWidget } from "@/components/widgets/RewardsWidget";
import { TimelineWidget } from "@/components/widgets/TimelineWidget";
import { TrendWidget } from "@/components/widgets/TrendWidget";
import { LogoMark } from "@/components/Logo";
import { DemoBanner } from "@/components/DemoBanner";
import { QuickLoopButton, QuickLoopSheet } from "@/components/QuickLoopSheet";
import { SectionHeader, tapFeedback, withAlpha } from "@/components/ui";
import { BandedBar } from "@/components/viz";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { useServerScore } from "@/hooks/useServerScore";
import { serverScoreToScoreResult } from "@/lib/serverScoreAdapter";
import { buildDailyOperatingPlan } from "@/lib/dailyPlan";
import { demoPartners } from "@/lib/demoData";
import { buildScoreSharePayload } from "@/lib/shareStats";
import { useConnectStoreContext } from "@/context/ConnectStoreContext";
import { topLoopMatch } from "@/lib/loopMatch";
import { buildScoreSeries, PILLAR_META } from "@/lib/scoreEngine";
import { getProduct } from "@/lib/shopServices";
import {
  currentPhase,
  latestEntry as rehabLatestEntry,
  loadClearance,
} from "@/lib/rehabEngine";
import { useWeather } from "@/hooks/useWeather";
import { cityToCoords } from "@/lib/geo";
import { weatherIcon } from "@/lib/weatherHints";
import {
  buildGreetingSubline,
  buildMainInsight,
  buildOneAction,
  buildProfileTimeline,
  coachQuickQuestions,
} from "@/lib/todayCenter";
import type { PillarKey, WidgetId } from "@/lib/types";

// ── helpers ────────────────────────────────────────────────────────────────

function eyebrowLabel() {
  return new Date()
    .toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })
    .toUpperCase();
}

function greetingLabel() {
  const h = new Date().getHours();
  if (h < 11) return "Guten Morgen";
  if (h < 17) return "Guten Tag";
  return "Guten Abend";
}

function initialsFrom(displayName: string) {
  return displayName.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

// ── Today screen ─────────────────────────────────────────────────────────

export default function TodayScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useColors();

  const ctx = useFoodLoop();
  const {
    today,
    history,
    score: localScore,
    lifeScoreSeries,
    profile,
    healthProfile,
    rewardsPoints,
    checkin,
    rehabCase,
    rehabEntries,
    autopilotEnabled,
    autopilotPendingCount,
    widgetConfig,
    reorderWidgets,
    toggleWidget,
  } = ctx;

  // ── server score (with local fallback) ─────────────────────────────────
  const serverScoreRaw = useServerScore();
  const score = useMemo(
    () =>
      serverScoreRaw &&
      typeof serverScoreRaw === "object" &&
      "total" in serverScoreRaw &&
      serverScoreRaw.total > 0
        ? serverScoreToScoreResult(serverScoreRaw as Parameters<typeof serverScoreToScoreResult>[0])
        : localScore,
    [serverScoreRaw, localScore],
  );

  // ── derived state ────────────────────────────────────────────────────────
  const plan = useMemo(
    () => buildDailyOperatingPlan(today, history, score, profile.primaryGoal ?? "balanced"),
    [today, history, score, profile.primaryGoal],
  );

  const scoreSeries = useMemo(() => buildScoreSeries(history, 90), [history]);
  const sparkData = useMemo(() => scoreSeries.map((p) => p.total), [scoreSeries]);

  const pillarScores = useMemo(
    () =>
      Object.fromEntries(
        (Object.keys(score.pillars) as PillarKey[]).map((k) => [k, score.pillars[k].score]),
      ) as Record<PillarKey, number>,
    [score.pillars],
  );

  const limitingPillar = useMemo<PillarKey | null>(() => {
    const entries = Object.entries(pillarScores) as [PillarKey, number][];
    if (!entries.length) return null;
    return entries.reduce((a, b) => (b[1] < a[1] ? b : a))[0];
  }, [pillarScores]);

  const now = useMemo(() => new Date(), []);

  // Weather
  const coords = useMemo(() => cityToCoords(profile.city ?? ""), [profile.city]);
  const weatherState = useWeather(coords);
  const weather = weatherState.data ?? null;
  const weatherLabel = useMemo(
    () =>
      weather
        ? `${Math.round(weather.temperature)}°C · ${weatherIcon(weather.weatherCode)}`
        : null,
    [weather],
  );

  // Greeting sub-line
  const greetingSubLine = useMemo(
    () =>
      buildGreetingSubline({
        now,
        day: today,
        hist: history,
        score,
        hp: healthProfile,
        weather: weather ?? null,
      }),
    [now, today, history, score, healthProfile, weather],
  );

  // Main insight
  const mainInsight = useMemo(
    () => buildMainInsight({ day: today, hist: history, score }),
    [today, history, score],
  );

  // One Action
  const loadDir = plan.load ?? "maintain";
  const oneAction = useMemo(
    () =>
      buildOneAction({
        day: today,
        score,
        load: loadDir,
        hp: healthProfile,
      }),
    [today, score, loadDir, healthProfile],
  );

  // Quick questions
  const quickQuestions = useMemo(
    () => coachQuickQuestions({ score, now, weather: weather ?? null }),
    [score, now, weather],
  );

  // Timeline
  const timelineRows = useMemo(
    () =>
      buildProfileTimeline({
        hp: healthProfile,
        day: today,
        recoverScore: score.pillars.recover.score,
        now,
      }),
    [healthProfile, today, score, now],
  );

  // Rehab state — clearance comes from the pre-computed rehabDaily in context
  const rehabClearance = useMemo(
    () => (ctx.rehabCase?.active && ctx.rehabDaily ? loadClearance(ctx.rehabDaily) : null),
    [ctx.rehabCase, ctx.rehabDaily],
  );

  // Top loop-match partner
  const topPartner = useMemo(
    () => topLoopMatch(demoPartners, score),
    [score],
  );

  // Shop recommendation
  const topShopProduct = useMemo(
    () => (ctx.topShopRec ? getProduct(ctx.topShopRec.product.id) : null),
    [ctx.topShopRec],
  );

  // ── navigation helper ────────────────────────────────────────────────────
  const navigate = useCallback(
    (route: string) => {
      router.push(route as Parameters<typeof router.push>[0]);
    },
    [router],
  );

  // ── edit mode for widget board ────────────────────────────────────────────
  const [editMode, setEditMode] = useState(false);

  // ── QuickLoop sheet ───────────────────────────────────────────────────────
  const [quickLoopOpen, setQuickLoopOpen] = useState(false);

  // ── Share sheet ───────────────────────────────────────────────────────────
  const { addUserPost } = useConnectStoreContext();
  const [shareOpen, setShareOpen] = useState(false);
  const [shareToastMsg, setShareToastMsg] = useState<string | null>(null);
  const shareToastTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const showShareToast = React.useCallback((msg: string) => {
    setShareToastMsg(msg);
    if (shareToastTimer.current !== undefined) clearTimeout(shareToastTimer.current);
    shareToastTimer.current = setTimeout(() => setShareToastMsg(null), 2400);
  }, []);
  const sharePayload = useMemo(() => buildScoreSharePayload(score, today), [score, today]);

  // ── widget renderer ────────────────────────────────────────────────────────
  const renderWidget = useCallback(
    (id: WidgetId) => {
      switch (id) {
        case "nba":
          return oneAction ? (
            <NBAWidget action={oneAction} onNavigate={navigate} />
          ) : null;

        case "pillars":
          return (
            <PillarsWidget
              scores={pillarScores}
              sparkData={sparkData}
              onNavigate={(k) => navigate(`/pillar/${k}`)}
              onAction={navigate}
            />
          );

        case "coach":
          return (
            <CoachWidget
              limitingPillar={limitingPillar}
              quickQuestions={quickQuestions}
              onNavigate={navigate}
            />
          );

        case "timeline":
          return timelineRows.length > 0 ? (
            <TimelineWidget rows={timelineRows} onNavigate={navigate} />
          ) : null;

        case "trend":
          return (
            <TrendWidget life={lifeScoreSeries} bio={scoreSeries} />
          );

        case "dailyplan":
          return <DailyPlanWidget plan={plan} onNavigate={navigate} />;

        case "rewards":
          return <RewardsWidget points={rewardsPoints} onNavigate={navigate} />;

        case "healthgraph":
          return (
            <HealthGraphWidget
              scoreText={String(Math.round(score.total))}
            />
          );

        default:
          return null;
      }
    },
    [
      oneAction,
      navigate,
      pillarScores,
      sparkData,
      limitingPillar,
      quickQuestions,
      timelineRows,
      lifeScoreSeries,
      scoreSeries,
      plan,
      rewardsPoints,
      score.total,
    ],
  );

  const visibleIds = widgetConfig.ids.filter((id) => !widgetConfig.hidden.includes(id));
  const displayName = profile.displayName ?? "Anna";

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <DemoBanner />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 40,
          paddingHorizontal: 16,
        }}
      >
        {/* ── Header ── */}
        <View style={[s.header, { marginBottom: 8 }]}>
          <View style={s.headerLeft}>
            <LogoMark size={26} color={c.ink} />
            <View>
              <Text style={[s.eyebrow, { color: c.tertiary }]}>{eyebrowLabel()}</Text>
              {weatherLabel ? (
                <Text style={[s.weather, { color: c.g5 }]}>{weatherLabel}</Text>
              ) : null}
            </View>
          </View>
          <View style={s.headerActions}>
            {autopilotEnabled && autopilotPendingCount > 0 ? (
              <Pressable
                onPress={() => navigate("/autopilot")}
                onPressIn={tapFeedback}
                style={[s.badge, { backgroundColor: c.ink }]}
              >
                <Text style={[s.badgeText, { color: c.primaryForeground }]}>
                  {autopilotPendingCount} Auto
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => {
                tapFeedback();
                setEditMode((v) => !v);
              }}
              style={({ pressed }) => [
                s.iconBtn,
                {
                  borderColor: editMode ? c.ink : c.border,
                  backgroundColor: editMode ? withAlpha(c.ink, 0.06) : c.surface,
                },
                pressed && { opacity: 0.7 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Widgets anpassen"
            >
              <Feather name={editMode ? "check" : "sliders"} size={16} color={c.ink} />
            </Pressable>
            <QuickLoopButton onPress={() => setQuickLoopOpen(true)} />
            <Pressable
              onPress={() => navigate("/checkin")}
              onPressIn={tapFeedback}
              style={[s.avatar, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}
              accessibilityRole="button"
              accessibilityLabel="Profil und Check-in"
            >
              <Text style={[s.avatarText, { color: c.ink }]}>
                {initialsFrom(displayName)}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* ── Cinematic Hero: 3D Score Orb ── */}
        <View style={s.hero}>
          {/* Eyebrow with LIVE badge */}
          <View style={s.heroEyebrowRow}>
            <Text style={[s.heroEyebrow, { color: c.tertiary }]}>
              {greetingLabel()}, {displayName.split(" ")[0]}
            </Text>
            <View style={[s.liveBadge, { borderColor: c.border }]}>
              <View style={[s.liveDot, { backgroundColor: c.ink }]} />
              <Text style={[s.liveBadgeText, { color: c.ink }]}>LIVE</Text>
            </View>
          </View>

          {/* 3D Score Orb */}
          <ScoreOrb3D
            value={Math.round(score.total)}
            category={score.category}
            size={220}
          />

          {/* Verdict */}
          <View style={s.verdict}>
            <Text style={[s.verdictTitle, { color: c.ink }]}>
              {mainInsight.headline}
            </Text>
            <Text style={[s.verdictBody, { color: c.secondary }]}>
              {greetingSubLine}
            </Text>
          </View>

          {/* 4-pillar micro-readout */}
          <View style={s.readout}>
            {(["recover", "move", "fuel", "mind"] as PillarKey[]).map((k) => {
              const ps = Math.round(score.pillars[k].score);
              return (
                <Pressable
                  key={k}
                  onPress={() => navigate(`/pillar/${k}`)}
                  onPressIn={tapFeedback}
                  style={s.readoutCol}
                >
                  <Text style={[s.readoutLabel, { color: c.tertiary }]}>
                    {PILLAR_META[k].label.toUpperCase().slice(0, 7)}
                  </Text>
                  <Text style={[s.readoutValue, { color: c.ink }]}>{ps}</Text>
                  <View style={s.readoutBarWrap}>
                    <BandedBar value={ps / 100} height={3} />
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* Hero footer */}
          <View style={[s.heroFooter, { borderTopColor: c.border }]}>
            <View style={s.confidence}>
              <Feather name="shield" size={12} color={c.tertiary} />
              <Text style={[s.metaCaption, { color: c.tertiary }]}>
                Konfidenz {Math.round(score.confidence * 100)} %
              </Text>
            </View>
            <View style={s.heroFooterRight}>
              <Pressable
                onPress={() => { tapFeedback(); setShareOpen(true); }}
                style={({ pressed }) => [
                  s.shareBtn,
                  { borderColor: c.border, backgroundColor: c.surface },
                  pressed && { opacity: 0.7 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Score teilen"
              >
                <Feather name="share-2" size={13} color={c.secondary} />
                <Text style={[s.metaCaption, { color: c.secondary }]}>Teilen</Text>
              </Pressable>
              <Pressable
                onPress={() => navigate("/score-detail")}
                onPressIn={tapFeedback}
                style={s.detailLink}
              >
                <Text style={[s.metaCaption, { color: c.secondary }]}>Details</Text>
                <Feather name="arrow-right" size={13} color={c.secondary} />
              </Pressable>
            </View>
          </View>
        </View>

        {/* ── Conditional: Rehab banner ── */}
        {rehabCase?.active && rehabClearance ? (
          <View
            style={[
              s.banner,
              { backgroundColor: c.surface, borderColor: c.border, marginTop: 18 },
            ]}
          >
            <Feather name="activity" size={16} color={c.ink} />
            <Text style={[s.bannerText, { color: c.ink, flex: 1 }]}>
              Rehab aktiv · {rehabClearance.label}
            </Text>
            <Pressable onPress={() => navigate("/rehab")} onPressIn={tapFeedback}>
              <Text style={[s.bannerLink, { color: c.secondary }]}>Details</Text>
            </Pressable>
          </View>
        ) : null}

        {/* ── Conditional: Travel banner ── */}
        {ctx.travelActive && ctx.trip ? (
          <View
            style={[
              s.banner,
              { backgroundColor: c.surface, borderColor: c.border, marginTop: 12 },
            ]}
          >
            <Feather name="navigation" size={16} color={c.ink} />
            <Text style={[s.bannerText, { color: c.ink, flex: 1 }]}>
              Reisemodus aktiv · {ctx.trip.destination}
            </Text>
            <Pressable onPress={() => navigate("/travel")} onPressIn={tapFeedback}>
              <Text style={[s.bannerLink, { color: c.secondary }]}>Anpassen</Text>
            </Pressable>
          </View>
        ) : null}

        {/* ── Daily Check-in CTA ── */}
        {!checkin ? (
          <Pressable
            onPress={() => navigate("/checkin")}
            onPressIn={tapFeedback}
            style={({ pressed }) => [
              s.checkinCta,
              { backgroundColor: c.ink, marginTop: 20 },
              pressed && { opacity: 0.88, transform: [{ scale: 0.98 }] },
            ]}
          >
            <View style={[s.checkinIcon, { backgroundColor: withAlpha("#fff", 0.12) }]}>
              <Feather name="sun" size={18} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.checkinTitle, { color: "#fff" }]}>Täglicher Check-in</Text>
              <Text style={[s.checkinSub, { color: withAlpha("#fff", 0.7) }]}>
                15 Sekunden · Bewegt deinen Score live
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={withAlpha("#fff", 0.6)} />
          </Pressable>
        ) : (
          <Pressable
            onPress={() => navigate("/checkin")}
            onPressIn={tapFeedback}
            style={({ pressed }) => [
              s.checkinDone,
              { backgroundColor: c.surface, borderColor: c.border, marginTop: 16 },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Feather name="check-circle" size={16} color={c.ink} />
            <Text style={[s.checkinDoneText, { color: c.secondary }]}>
              Check-in erledigt · Score aktualisiert
            </Text>
          </Pressable>
        )}

        {/* ── Widget Board header ── */}
        <View style={{ marginTop: 28, marginBottom: editMode ? 8 : 16 }}>
          <View style={s.widgetHeaderRow}>
            <Text style={[s.widgetHeaderTitle, { color: c.tertiary }]}>
              {editMode ? "WIDGETS ANPASSEN" : "DEIN HEUTIGER ÜBERBLICK"}
            </Text>
            {editMode ? (
              <Pressable
                onPress={() => setEditMode(false)}
                style={[s.doneBtn, { backgroundColor: c.ink }]}
              >
                <Text style={[s.doneBtnText, { color: c.primaryForeground }]}>Fertig</Text>
              </Pressable>
            ) : null}
          </View>
          {editMode ? (
            <Text style={[s.editHint, { color: c.tertiary }]}>
              Reihenfolge ändern · Widgets ein-/ausblenden
            </Text>
          ) : null}
        </View>

        {/* ── Widget Board ── */}
        <WidgetBoard
          visibleIds={visibleIds}
          allIds={widgetConfig.ids}
          hiddenIds={widgetConfig.hidden}
          editMode={editMode}
          renderWidget={renderWidget}
          onReorder={reorderWidgets}
          onToggle={toggleWidget}
        />

        {/* ── Footer: Partner teaser ── */}
        {topPartner && !editMode ? (
          <Pressable
            onPress={() => navigate(`/partner/${topPartner.id}`)}
            onPressIn={tapFeedback}
            style={({ pressed }) => [
              s.teaserCard,
              { borderColor: c.border, backgroundColor: c.surface, marginTop: 22 },
              pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
            ]}
          >
            <View style={[s.teaserIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
              <Feather name="users" size={18} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.teaserLabel, { color: c.ink }]}>Empfohlener Partner</Text>
              <Text style={[s.teaserSub, { color: c.secondary }]} numberOfLines={1}>
                {topPartner.name} · Loop-Match basiert auf deinem Score
              </Text>
            </View>
            <Feather name="arrow-right" size={15} color={c.secondary} />
          </Pressable>
        ) : null}

        {/* ── Footer: Shop recommendation ── */}
        {topShopProduct && !editMode ? (
          <Pressable
            onPress={() => navigate("/shop")}
            onPressIn={tapFeedback}
            style={({ pressed }) => [
              s.teaserCard,
              { borderColor: c.border, backgroundColor: c.surface, marginTop: 12 },
              pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
            ]}
          >
            <View style={[s.teaserIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
              <Feather name="shopping-bag" size={18} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.teaserLabel, { color: c.ink }]}>Für dich empfohlen</Text>
              <Text style={[s.teaserSub, { color: c.secondary }]} numberOfLines={1}>
                {topShopProduct.name}
              </Text>
            </View>
            <Feather name="arrow-right" size={15} color={c.secondary} />
          </Pressable>
        ) : null}
      </ScrollView>

      <QuickLoopSheet
        visible={quickLoopOpen}
        onClose={() => setQuickLoopOpen(false)}
        onNavigate={navigate}
      />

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
          style={[
            s.toast,
            { backgroundColor: c.ink, bottom: insets.bottom + 80 },
          ]}
        >
          <Text style={[s.toastTxt, { color: c.primaryForeground }]}>{shareToastMsg}</Text>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  // ── header ─────────────────────────────────────────────────────────────
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  eyebrow: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.4 },
  weather: { fontFamily: "Inter_400Regular", fontSize: 11, marginTop: 1 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  badgeText: { fontFamily: "Inter_700Bold", fontSize: 11 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  avatarText: { fontFamily: "Inter_700Bold", fontSize: 13 },

  // ── hero ────────────────────────────────────────────────────────────────
  hero: { alignItems: "center", paddingTop: 8, paddingBottom: 4 },
  heroEyebrowRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 },
  heroEyebrow: { fontFamily: "Inter_600SemiBold", fontSize: 14, letterSpacing: 0.2 },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  liveDot: { width: 5, height: 5, borderRadius: 999 },
  liveBadgeText: { fontFamily: "Inter_700Bold", fontSize: 9, letterSpacing: 1.2 },
  verdict: { marginTop: 18, paddingHorizontal: 8, alignItems: "center" },
  verdictTitle: { fontFamily: "Inter_700Bold", fontSize: 21, textAlign: "center", letterSpacing: -0.4 },
  verdictBody: { fontFamily: "Inter_400Regular", fontSize: 14, textAlign: "center", marginTop: 6, lineHeight: 20 },
  readout: { flexDirection: "row", gap: 10, marginTop: 24, width: "100%" },
  readoutCol: { flex: 1, alignItems: "center", gap: 6 },
  readoutLabel: { fontFamily: "Inter_600SemiBold", fontSize: 9.5, letterSpacing: 0.8 },
  readoutValue: { fontFamily: "Inter_700Bold", fontSize: 19, letterSpacing: -0.3 },
  readoutBarWrap: { width: "100%", marginTop: 2 },
  heroFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    marginTop: 22,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  confidence: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaCaption: { fontFamily: "Inter_500Medium", fontSize: 12 },
  detailLink: { flexDirection: "row", alignItems: "center", gap: 4 },
  heroFooterRight: { flexDirection: "row", alignItems: "center", gap: 12 },
  shareBtn: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  toast: { position: "absolute", alignSelf: "center", paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20 },
  toastTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },

  // ── banners ─────────────────────────────────────────────────────────────
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bannerText: { fontFamily: "Inter_500Medium", fontSize: 13 },
  bannerLink: { fontFamily: "Inter_600SemiBold", fontSize: 13 },

  // ── check-in CTA ─────────────────────────────────────────────────────────
  checkinCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  checkinIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  checkinTitle: { fontFamily: "Inter_700Bold", fontSize: 16, letterSpacing: -0.2 },
  checkinSub: { fontFamily: "Inter_400Regular", fontSize: 13, marginTop: 2 },
  checkinDone: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  checkinDoneText: { fontFamily: "Inter_500Medium", fontSize: 13 },

  // ── widget board header ───────────────────────────────────────────────────
  widgetHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  widgetHeaderTitle: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.3 },
  doneBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 10 },
  doneBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  editHint: { fontFamily: "Inter_400Regular", fontSize: 12.5, marginTop: 4 },

  // ── footer teaser cards ───────────────────────────────────────────────────
  teaserCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  teaserIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  teaserLabel: { fontFamily: "Inter_600SemiBold", fontSize: 14, letterSpacing: -0.2 },
  teaserSub: { fontFamily: "Inter_400Regular", fontSize: 12.5, marginTop: 2 },
});
