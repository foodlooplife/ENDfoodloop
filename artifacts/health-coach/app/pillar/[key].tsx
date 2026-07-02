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
import { PillarCoachSlot } from "@/components/pillar/PillarCoachSlot";
import { RoutineQuickRun } from "@/components/RoutineQuickRun";
import { buildPillarSharePayload } from "@/lib/shareStats";
import { useConnectStoreContext } from "@/context/ConnectStoreContext";
import { donateSiriActivity } from "@/lib/siriIntents";

import {
  BulletList,
  Callout,
  FeatureSection,
  RangeMeter,
  SegmentedTabs,
  StackedBar,
  StatGrid,
  StatusPill,
} from "@/components/pillars/parts";
import { MetricCorridor, TargetBand, ZoneScale } from "@/components/viz";
import { ErrorState, ProgressBar, shadow, Skeleton, tapFeedback, withAlpha } from "@/components/ui";
import { CoreNavBar } from "@/components/CoreNavBar";
import { InfoIcon } from "@/components/GlossarySheet";
import { ProtocolPlayer } from "@/components/ProtocolPlayer";
import {
  exerciseProvider,
  foodProvider,
  protocolProvider,
} from "@/lib/providers";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  clamp,
  mentalTracking,
  suggestTodayProtocol,
} from "@/lib/pillarEngines";
import { buildFuelExplanation, fuelIntakeBadge } from "@/lib/fuelExplanations";
import { macroTargets } from "@/lib/fuelPlanner";
import { pillarProtocol } from "@/lib/protocols";
import { PROTOCOL_LIBRARY } from "@/lib/data/protocols";
import { DailyArticleCard } from "@/components/DailyArticleCard";
import { showToast } from "@/components/StatusToast";
import { computeScore, PILLAR_META } from "@/lib/scoreEngine";
import {
  DayMetrics,
  FoodLog,
  MetricBreakdown,
  PillarKey,
  Protocol,
  RunSession,
  ScoreResult,
  UserConnectPost,
  WorkoutSession,
} from "@/lib/types";
import { computeActiveLoops, pillarLabel } from "@/lib/loopEngine";

import { RecoverFeatures } from "@/components/pillar/RecoverFeatures";
import { MoveFeatures } from "@/components/pillar/MoveFeatures";
import { FuelFeatures } from "@/components/pillar/FuelFeatures";
import { MindFeatures } from "@/components/pillar/MindFeatures";
import { FuelDetailScreen } from "@/components/pillar/FuelDetailScreen";
import { PillarScoreExplainer } from "@/components/pillar/ScoreExplainer";
import { styles } from "@/components/pillar/pillarStyles";
import { addDaysIso } from "@/components/pillar/pillarUtils";

const VALID: PillarKey[] = ["recover", "move", "fuel", "mind"];

type PillarView = "plan" | "track" | "insights";

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export default function PillarDetailScreen() {
  const c = useColors();
  const { key, tab: tabParam, gut: gutParam } = useLocalSearchParams<{ key: string; tab?: string; gut?: string }>();
  const { score, history, today, profile, standardMeals, logStandardMeal, removeFoodLog } = useFoodLoop();

  const pk = (VALID.includes(key as PillarKey) ? key : "recover") as PillarKey;
  const pillar = score.pillars[pk];
  const meta = PILLAR_META[pk];
  const color = c[pk];
  const displayName = profile.displayName ?? "Anna";

  // Mind IA-Redesign: 4 klare Bereiche — Übersicht (Status + nächste Aktion),
  // Track (alles Aktive inkl. Plan- & Bibliothek-Inhalte), Einblicke (Muster),
  // Verlauf (Chronik). Andere Säulen behalten vorerst die 6-Tab-Struktur.
  const TABS =
    pk === "mind"
      ? [
          { key: "uebersicht", label: "Übersicht" },
          { key: "track", label: "Track" },
          { key: "insights", label: "Einblicke" },
          { key: "history", label: "Verlauf" },
        ]
      : [
          { key: "uebersicht", label: "Übersicht" },
          { key: "plan", label: "Plan" },
          // Dedicated Einblicke (Insights) tab between Plan and Messen —
          // all explanatory/analytical content (see Feature Assignment Notes at each *Features component).
          { key: "insights", label: "Einblicke" },
          { key: "track", label: "Messen" },
          { key: "library", label: "Bibliothek" },
          { key: "history", label: "Verlauf" },
        ];
  // Legacy deep links: Mind kennt Plan/Bibliothek nicht mehr → beides landet in Track.
  const normalizedTabParam =
    pk === "mind" && (tabParam === "plan" || tabParam === "library") ? "track" : tabParam;
  const initialTab = TABS.some((t) => t.key === normalizedTabParam) ? (normalizedTabParam as string) : "uebersicht";
  const store = useConnectStoreContext();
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
  const [quickRunOpen, setQuickRunOpen] = useState(false);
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
    return <FuelDetailScreen tabParam={tabParam} gutParam={gutParam} />;
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: meta.label,
          headerRight: () => (
            <Pressable
              onPress={() => { tapFeedback(); setShareOpen(true); }}
              accessibilityRole="button"
              accessibilityLabel={`${meta.label} teilen`}
              hitSlop={8}
              style={({ pressed }) => [{ padding: 6, opacity: pressed ? 0.6 : 1 }]}
            >
              <Feather name="share-2" size={18} color={c.ink} />
            </Pressable>
          ),
        }}
      />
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

        {/* ── Score-Erklärer: warum der Säulen-Score seinen Wert hat ── */}
        <PillarScoreExplainer
          pillarKey={pk}
          metrics={pillar.metrics}
          pillarScore={Math.round(pillar.score)}
        />

        {/* ── KI-Coach slot: chips + free text + routine flow ── */}
        <PillarCoachSlot pillar={pk} onOpenQuickRun={() => setQuickRunOpen(true)} />

        {/* ── Alle Details toggle ── */}
        <Pressable
          onPress={() => {
            tapFeedback();
            setShowAllDetails((v) => !v);
          }}
          style={({ pressed }) => [
            styles.detailToggle,
            { backgroundColor: c.surface, borderColor: c.border, marginTop: 12 },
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

            {tab === "plan" && pk !== "mind" && (
              <View style={{ gap: 12, marginTop: 16 }}>
                {/* MOVED from Messen: loop suggestions propose future shop/booking actions → Plan */}
                <LoopSuggestionCards pillarKey={pk} />
                <GuidedProtocols pk={pk} />
                {pk === "recover" && <RecoverFeatures view="plan" today={today} history={history} recoverScore={pillar.score} />}
                {pk === "move" && <MoveFeatures view="plan" today={today} history={history} recoverScore={score.pillars.recover.score} />}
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

            {tab === "track" && pk !== "mind" && (
              <View style={{ gap: 12, marginTop: 16 }}>
                {/* LoopSuggestionCards MOVED to Plan (they propose future actions, not recording) */}
                {pk === "recover" && <RecoverFeatures view="track" today={today} history={history} recoverScore={pillar.score} />}
                {pk === "move" && <MoveFeatures view="track" today={today} history={history} recoverScore={score.pillars.recover.score} />}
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

            {tab === "track" && pk === "mind" && (
              <View style={{ gap: 12, marginTop: 16 }}>
                {/* ── Mind-Track: alles Aktive an einem Ort ──
                    Reihenfolge: Check-in zuerst, dann geführte Protokolle,
                    dann Tools (Atem, Fokus, Journal, Resilienz), dann Metriken.
                    Bibliothek als kollabierbare Suchsektion am Ende. */}
                <MindFeatures view="track" today={today} history={history} recoverScore={score.pillars.recover.score} />
                <LoopSuggestionCards pillarKey={pk} />
                <GuidedProtocols pk={pk} />
                <MindFeatures view="plan" today={today} history={history} recoverScore={score.pillars.recover.score} />
                <View>
                  <SectionTitle text="Tagesartikel" />
                  <DailyArticleCard />
                </View>
                <SectionTitle text="Protokoll heute" />
                <ProtocolCard pk={pk} score={score} today={today} />
                <SectionTitle text="Metriken" />
                <View style={{ gap: 12 }}>
                  {[...pillar.metrics]
                    .sort((a, b) => a.score - b.score)
                    .map((m) => (
                      <MetricRow key={m.key} metric={m} color={color} />
                    ))}
                </View>
                <CollapsibleLibrarySection pk={pk} />
              </View>
            )}

            {tab === "library" && pk !== "mind" && <LibraryTab pk={pk} />}

            {tab === "history" && <HistoryTab pk={pk} />}

            <View style={{ marginTop: 20 }}>
              <CoreNavBar variant="inline" />
            </View>
          </>
        )}
      </ScrollView>

      {/* ── Routine quick-run checklist ── */}
      <RoutineQuickRun pillar={pk} visible={quickRunOpen} onClose={() => setQuickRunOpen(false)} />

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

import { LoopSuggestionCards, HistoryTab } from "@/components/pillar/HistoryComponents";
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
  // Mind-Übersicht: mentale Statuskarte aus den heutigen Check-in-Werten
  // (ehemaliger Messen-Tab, kompakt zusammengefasst).
  const mt = pk === "mind" ? mentalTracking(today, history) : null;

  return (
    <View style={{ marginTop: 16, gap: 12 }}>
      <View style={[styles.miniCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
        <Text style={[styles.miniLabel, { color: c.tertiary }]}>Status heute</Text>
        <Text style={[styles.miniHeadline, { color: c.ink }]}>{proto.headline}</Text>
        <Text style={[styles.miniBody, { color: c.secondary }]}>{proto.rationale}</Text>
      </View>

      {mt ? (
        <View style={[styles.miniCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <Text style={[styles.miniLabel, { color: c.tertiary }]}>Mentaler Status heute</Text>
          <Text style={[styles.miniHeadline, { color: c.ink }]}>{mt.energyLabel}</Text>
          <View style={{ marginTop: 10 }}>
            <StatGrid
              items={[
                { label: "Stress", value: `${mt.stress.toFixed(1)}/5` },
                { label: "Stimmung", value: `${mt.mood.toFixed(1)}/5` },
                { label: "Fokus", value: `${mt.focus.toFixed(1)}/5` },
                { label: "Energie", value: `${mt.energy}/100` },
              ]}
            />
          </View>
          <Text style={[styles.miniBody, { color: c.secondary, marginTop: 10 }]}>{mt.note}</Text>
        </View>
      ) : null}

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

// Bibliothek als kollabierbare Such-/Filtersektion innerhalb von Track (Mind-IA):
// kein eigener Tab mehr, aber alle Inhalte bleiben durchsuchbar erreichbar.
function CollapsibleLibrarySection({ pk }: { pk: PillarKey }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginTop: 8 }}>
      <Pressable
        onPress={() => {
          tapFeedback();
          setOpen((v) => !v);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [
          styles.detailToggle,
          { backgroundColor: c.surface, borderColor: c.border },
          pressed && { opacity: 0.75 },
        ]}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Feather name="book-open" size={15} color={c.ink} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
            Bibliothek durchsuchen
          </Text>
        </View>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={16} color={c.secondary} />
      </Pressable>
      {open && <LibraryTab pk={pk} />}
    </View>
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
