import { Feather } from "@expo/vector-icons";
import { router, Stack } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CreatePostSheet } from "@/components/connect/CreatePostSheet";
import { CoreNavBar } from "@/components/CoreNavBar";
import { useConnectStoreContext } from "@/context/ConnectStoreContext";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { buildPillarSharePayload } from "@/lib/shareStats";
import { computeScore, PILLAR_META } from "@/lib/scoreEngine";
import { pillarProtocol } from "@/lib/protocols";
import type { DayMetrics, ScoreResult, UserConnectPost } from "@/lib/types";
import { RoutineQuickRun } from "@/components/RoutineQuickRun";
import { PillarCoachSlot } from "./PillarCoachSlot";
import { PillarScoreExplainer } from "./ScoreExplainer";
import { RecoverFeatures } from "./RecoverFeatures";
import {
  PILLAR_EASE,
  PillarDriverCard,
  PillarHeroCard,
  PillarScreenHeader,
  PillarTrendChart,
  PillarUnderlineTabBar,
  StaggerIn,
  heroStyles,
} from "./PillarHeroShell";
import { GuidedProtocols, LibraryTab, MetricRow, ProtocolCard, SectionTitle, sparkValue } from "./PillarSharedParts";
import { LoopSuggestionCards, HistoryTab } from "./HistoryComponents";
import { MetricCorridor } from "@/components/viz";

const RECOVER_TABS = [
  { key: "plan", label: "Plan" },
  { key: "insights", label: "Insights" },
  { key: "track", label: "Messen" },
  { key: "library", label: "Bibliothek" },
  { key: "history", label: "Verlauf" },
] as const;
type RecoverTabKey = (typeof RECOVER_TABS)[number]["key"];

function mapLegacyRecoverTab(t?: string): RecoverTabKey {
  if (t === "plan") return "plan";
  if (t === "uebersicht" || t === "insights") return "insights";
  if (t === "library") return "library";
  if (t === "history") return "history";
  return "track";
}

export function RecoverDetailScreen({ tabParam }: { tabParam?: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const { score, history, today, profile } = useFoodLoop();
  const store = useConnectStoreContext();
  const pillar = score.pillars.recover;
  const meta = PILLAR_META.recover;
  const displayName = profile.displayName ?? "Anna";

  const [tab, setTab] = useState<RecoverTabKey>(mapLegacyRecoverTab(tabParam));
  const [displayedTab, setDisplayedTab] = useState<RecoverTabKey>(mapLegacyRecoverTab(tabParam));
  const [quickRunOpen, setQuickRunOpen] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [shareToastMsg, setShareToastMsg] = useState<string | null>(null);
  const shareToastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const showShareToast = useCallback((msg: string) => {
    setShareToastMsg(msg);
    if (shareToastTimer.current !== undefined) clearTimeout(shareToastTimer.current);
    shareToastTimer.current = setTimeout(() => setShareToastMsg(null), 2400);
  }, []);
  const sharePayload = buildPillarSharePayload("recover", score, today);

  const proto = pillarProtocol("recover", score, today);
  const weakest = [...pillar.metrics].sort((a, b) => a.score - b.score)[0];

  const recoverSeries = useMemo(() => {
    const last = history.slice(-14);
    const start = history.length - last.length;
    return last.map((d, i) => ({
      date: d.date,
      score: Math.round(computeScore(d, history.slice(0, start + i)).pillars.recover.score),
    }));
  }, [history]);

  const drivers = useMemo(
    () =>
      [...pillar.metrics]
        .map((m) => ({ m, delta: Math.round((m.score - pillar.score) * m.weight) }))
        .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
        .slice(0, 3)
        .sort((a, b) => b.delta - a.delta),
    [pillar],
  );

  const paneOpacity = useSharedValue(1);
  const paneShift = useSharedValue(0);
  const isFirstPane = useRef(true);
  React.useEffect(() => {
    if (tab === displayedTab) return;
    if (reduce) {
      setDisplayedTab(tab);
      return;
    }
    paneShift.value = withTiming(-8, { duration: 140, easing: PILLAR_EASE });
    paneOpacity.value = withTiming(0, { duration: 140, easing: PILLAR_EASE }, (finished) => {
      if (finished) runOnJS(setDisplayedTab)(tab);
    });
  }, [tab, displayedTab, reduce, paneOpacity, paneShift]);
  React.useEffect(() => {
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
    paneOpacity.value = withTiming(1, { duration: 300, easing: PILLAR_EASE });
    paneShift.value = withTiming(0, { duration: 300, easing: PILLAR_EASE });
  }, [displayedTab, reduce, paneOpacity, paneShift]);
  const paneStyle = useAnimatedStyle(() => ({
    opacity: paneOpacity.value,
    transform: [{ translateY: paneShift.value }],
  }));

  const score0 = Math.round(pillar.score);
  const status =
    score0 >= 70
      ? { title: "Recover im Ziel", body: "Deine Erholung trägt heute den Score — Kurs halten." }
      : score0 >= 50
        ? { title: "Recover stabil", body: "Solide Basis — Schlaf und HRV haben noch Potenzial nach oben." }
        : { title: "Recover unter Ziel", body: "Erholung bremst heute deinen Score — priorisiere Schlaf und Ruhe." };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <PillarScreenHeader title="Recover" topInset={insets.top} onShare={() => setShareOpen(true)} />

        <Animated.ScrollView
          contentContainerStyle={{ padding: 20, paddingTop: 12, paddingBottom: 60 }}
          showsVerticalScrollIndicator={false}
        >
          <PillarHeroCard
            icon={meta.icon as any}
            title="Recover"
            tagline={meta.tagline}
            score={score0}
            statusTitle={status.title}
            statusBody={status.body}
            insights={[
              {
                kicker: "HEUTE PRIORISIEREN",
                title: proto.cta.label,
                sub: proto.headline,
                onPress: () => router.push(proto.cta.href as any),
                accessibilityLabel: "Heute priorisieren",
              },
              ...(weakest
                ? [
                    {
                      kicker: "GRÖSSTES POTENZIAL",
                      title: weakest.label,
                      sub: weakest.explanation,
                      meter: weakest.score,
                      onPress: () => setTab("insights"),
                      accessibilityLabel: "Größtes Potenzial — zu den Insights",
                    },
                  ]
                : []),
            ]}
          />

          <PillarScoreExplainer pillarKey="recover" metrics={pillar.metrics} pillarScore={score0} />

          <PillarCoachSlot pillar="recover" onOpenQuickRun={() => setQuickRunOpen(true)} />

          <View style={{ marginTop: 20 }}>
            <PillarUnderlineTabBar tabs={RECOVER_TABS} active={tab} onChange={setTab} />
          </View>

          <Animated.View key={displayedTab} style={[paneStyle, { marginTop: 16 }]}>
            {displayedTab === "plan" && (
              <View style={{ gap: 12 }}>
                <LoopSuggestionCards pillarKey="recover" />
                <GuidedProtocols pk="recover" />
                <RecoverFeatures view="plan" today={today} history={history} recoverScore={pillar.score} />
                <SectionTitle text="Protokoll heute" />
                <ProtocolCard pk="recover" score={score} today={today} />
              </View>
            )}

            {displayedTab === "insights" && (
              <View style={{ gap: 12 }}>
                <StaggerIn index={0}>
                  <View>
                    <Text style={[heroStyles.paneTitle, { color: c.ink }]}>Was deinen Score heute bewegt</Text>
                    <Text style={[heroStyles.paneSub, { color: c.secondary }]}>
                      Gewichteter Einfluss der Recover-Metriken auf deinen heutigen Score.
                    </Text>
                  </View>
                </StaggerIn>
                {drivers.map((d, i) => (
                  <PillarDriverCard key={d.m.key} label={d.m.label} explanation={d.m.explanation} delta={d.delta} index={i + 1} />
                ))}
                <StaggerIn index={4}>
                  <View style={[heroStyles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
                    <View style={heroStyles.cardHeadRow}>
                      <Text style={[heroStyles.cardTitle, { color: c.ink }]}>14-Tage-Trend</Text>
                    </View>
                    <PillarTrendChart series={recoverSeries} />
                  </View>
                </StaggerIn>
                <StaggerIn index={5}>
                  <View style={{ marginTop: 4 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary, marginBottom: 14 }}>
                      Korridor: dein Normalbereich
                    </Text>
                    <MetricCorridor
                      data={history.slice(-14).map((d) => sparkValue("recover", d))}
                      domain={[0, 100]}
                      caption="Korridor = dein Normalbereich (normalisiert 0–100)"
                    />
                  </View>
                </StaggerIn>
                <RecoverFeatures view="insights" today={today} history={history} recoverScore={pillar.score} />
              </View>
            )}

            {displayedTab === "track" && (
              <View style={{ gap: 12 }}>
                <RecoverFeatures view="track" today={today} history={history} recoverScore={pillar.score} />
                <SectionTitle text="Metriken" />
                <View style={{ gap: 12 }}>
                  {[...pillar.metrics]
                    .sort((a, b) => a.score - b.score)
                    .map((m) => (
                      <MetricRow key={m.key} metric={m} color={c.recover} />
                    ))}
                </View>
              </View>
            )}

            {displayedTab === "library" && <LibraryTab pk="recover" />}

            {displayedTab === "history" && <HistoryTab pk="recover" />}
          </Animated.View>

          <View style={{ marginTop: 20 }}>
            <CoreNavBar variant="inline" />
          </View>
        </Animated.ScrollView>
      </View>

      <RoutineQuickRun pillar="recover" visible={quickRunOpen} onClose={() => setQuickRunOpen(false)} />

      <CreatePostSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        onCreatePost={async (post) => {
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

