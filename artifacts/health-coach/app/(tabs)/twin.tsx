// FoodLoop — Digital Twin screen.
//
// Sub-tabs (query param ?tab=):
//   home        — Body figure + status + top recs
//   system      — Cross-pillar intelligence links
//   timeline    — Multi-metric 7/30/90 line chart
//   changes     — What changed (7/14-day delta insights)
//   simulations — 6 "What if" scenarios
//   memory      — Loopy's learned patterns & memory
//
// Consent gate: if block L (digital_twin) is off → opt-in card.
// Strictly monochrome (g1–g7). Reanimated + react-native-svg only.
// Loopy (COACH_NAME) is used only within this screen and its components.

import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Line, Path, Polyline } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FutureSelfPanel } from "@/components/twin/FutureSelfPanel";
import { BiologicalAgeCard } from "@/components/twin/BiologicalAgeCard";
import { FACE_MESH_STORAGE_KEY } from "@/app/face-scan";
import { checkFaceScanSupport } from "@/modules/ARFaceScan";
import { TwinCoachBottomSheet } from "@/components/twin/TwinCoachBottomSheet";
import { TwinZoneSheet } from "@/components/twin/TwinZoneSheet";
import { CoachMark } from "@/components/CoachMark";
import { DigitalTwinBody3D } from "@/components/DigitalTwinBody3D";
import { ScreenBackground, tapFeedback, withAlpha } from "@/components/ui";
import { CoreNavBar } from "@/components/CoreNavBar";
import { showToast } from "@/components/StatusToast";
import { COACH_NAME } from "@/constants/coach";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { digitalTwinConsentGranted } from "@/lib/consentGates";
import {
  ALL_SCENARIOS,
  computeCrossPillarLinks,
  computeDigitalTwinStatus,
  computeSimulation,
  computeTwinRecommendations,
  computeWhatChanged,
  CrossPillarLink,
  SimulationResult,
  SimulationScenario,
} from "@/lib/digitalTwin";
import { PillarKey } from "@/lib/types";
import { getZoneData, type ZoneKey } from "@/lib/twinZones";
import {
  computeTrajectory,
  type TrajectoryResult,
} from "@/lib/trajectory";
import {
  computeBiologicalAge,
  type BiologicalAgeResult,
} from "@/lib/biologicalAge";
import {
  computeTwinAccuracy,
  TWIN_STAGES,
  type TwinAccuracy,
  type TwinStage,
} from "@/lib/twinAccuracy";
import {
  computeTwinPatterns,
  type TwinPattern,
} from "@/lib/twinPatterns";
import {
  loadFeedback,
  patternsToMemoryItems,
  buildFeedbackSummary,
  loadPatternNegativeCounts,
  incrementPatternNegative,
  loadPatternPositiveCounts,
  incrementPatternPositive,
  type TwinMemoryItem,
  type LoopyFeedback,
  type PatternNegativeMap,
  type PatternPositiveMap,
} from "@/lib/twinMemory";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────
type Tab = "home" | "system" | "timeline" | "zukunft" | "changes" | "simulations" | "memory";
const TABS: { id: Tab; label: string }[] = [
  { id: "home",      label: "Übersicht" },
  { id: "system",    label: "System" },
  { id: "timeline",  label: "Timeline" },
  { id: "zukunft",   label: "Prognose" },
];

type Span = "7" | "30" | "90";
type MetricKey = "score" | "sleep" | "hrv" | "load" | "stress";
const METRICS: { key: MetricKey; label: string; strokeWidth: number }[] = [
  { key: "score", label: "Score", strokeWidth: 2.5 },
  { key: "sleep", label: "Schlaf", strokeWidth: 1.5 },
  { key: "hrv", label: "HRV", strokeWidth: 1.5 },
  { key: "load", label: "Last", strokeWidth: 1 },
  { key: "stress", label: "Stress", strokeWidth: 1 },
];
const METRIC_DASH: Record<MetricKey, string | undefined> = {
  score: undefined,
  sleep: undefined,
  hrv: "4 3",
  load: "2 3",
  stress: "1 4",
};
const METRIC_GRAY: Record<MetricKey, string> = {
  score: "g1",
  sleep: "g2",
  hrv: "g3",
  load: "g5",
  stress: "g6",
};

const WHAT_CHANGED_STORAGE_KEY = "dt_what_changed_feedback";
type FeedbackMap = Record<string, "helpful" | "wrong" | "hidden">;

const STATUS_ICON: Record<string, string> = {
  Balanced: "check-circle",
  Building: "trending-up",
  Recovering: "refresh-cw",
  Overloaded: "alert-triangle",
};

const CONFIDENCE_COLOR = {
  Hoch: "g1",
  Mittel: "g3",
  Niedrig: "g5",
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// Confidence Dots — 3-step monochrome visual signal.
// Low = 1 filled dot, Medium = 2, High = 3. Strictly monochrome.
// ─────────────────────────────────────────────────────────────────────────────
function ConfidenceDots({
  level,
  label,
}: {
  level: "Low" | "Medium" | "High" | "Hoch" | "Mittel" | "Niedrig";
  label?: string;
}) {
  const c = useColors();
  const filled =
    level === "High" || level === "Hoch" ? 3
    : level === "Medium" || level === "Mittel" ? 2
    : 1;
  const displayLabel =
    label ??
    (level === "High" || level === "Hoch"
      ? "Hoch"
      : level === "Medium" || level === "Mittel"
        ? "Mittel"
        : "Niedrig");
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      {[1, 2, 3].map((i) => (
        <View
          key={i}
          style={{
            width: 5,
            height: 5,
            borderRadius: 2.5,
            backgroundColor: i <= filled ? c.g1 : c.border,
          }}
        />
      ))}
      <Text
        style={{
          fontFamily: "Inter_400Regular",
          fontSize: 10,
          color: c.tertiary,
          marginLeft: 2,
        }}
        accessibilityLabel={`Konfidenz: ${displayLabel}`}
      >
        {displayLabel}
      </Text>
    </View>
  );
}

const PILLAR_LABEL: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

// ─────────────────────────────────────────────────────────────────────────────
// Consent Gate
// ─────────────────────────────────────────────────────────────────────────────
function ConsentGate({ onEnable }: { onEnable: () => void }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32 }}>
      <View
        style={{
          backgroundColor: c.surface,
          borderRadius: 24,
          padding: 28,
          alignItems: "center",
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
          shadowColor: "#000",
          shadowOpacity: 0.06,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 6 },
          elevation: 3,
        }}
      >
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 18,
            backgroundColor: c.surfaceSunken,
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 18,
          }}
        >
          <Feather name="user" size={24} color={c.ink} />
        </View>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 19, color: c.ink, textAlign: "center", letterSpacing: -0.3, marginBottom: 10 }}>
          Digitaler Zwilling
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, textAlign: "center", lineHeight: 20, marginBottom: 22 }}>
          Dein Digitaler Zwilling analysiert pillarübergreifende Muster,
          berechnet Szenarien und erklärt, was sich in deinen Gesundheitsdaten
          verändert hat.{"\n\n"}
          Alles wird ausschließlich lokal auf deinem Gerät verarbeitet.
        </Text>
        <Pressable
          onPress={onEnable}
          onPressIn={tapFeedback}
          style={({ pressed }) => ({
            backgroundColor: c.ink,
            borderRadius: 14,
            paddingVertical: 14,
            paddingHorizontal: 28,
            alignSelf: "stretch",
            alignItems: "center",
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: "#fff" }}>
            Aktivieren
          </Text>
        </Pressable>
        <Pressable onPress={() => router.push("/")} style={{ marginTop: 14, padding: 8 }}>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary }}>
            Nicht jetzt
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-tab bar
// ─────────────────────────────────────────────────────────────────────────────
function SubTabBar({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  const c = useColors();
  return (
    <View
      style={{
        flexDirection: "row",
        marginHorizontal: 16,
        marginTop: 6,
        marginBottom: 4,
        backgroundColor: c.surfaceSunken,
        borderRadius: 13,
        padding: 3,
      }}
    >
      {TABS.map((t) => {
        const isActive = t.id === active;
        return (
          <Pressable
            key={t.id}
            onPress={() => { tapFeedback(); onChange(t.id); }}
            style={{
              flex: 1,
              paddingVertical: 8,
              borderRadius: 10,
              alignItems: "center",
              backgroundColor: isActive ? "#fff" : "transparent",
              shadowColor: "#000",
              shadowOpacity: isActive ? 0.08 : 0,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 2 },
              elevation: isActive ? 2 : 0,
            }}
          >
            <Text
              style={{
                fontFamily: isActive ? "Inter_600SemiBold" : "Inter_400Regular",
                fontSize: 12.5,
                color: isActive ? c.ink : c.tertiary,
                letterSpacing: -0.1,
              }}
            >
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Twin Accuracy Section (shown in HomeTab below AskYourTwinCard)
// ─────────────────────────────────────────────────────────────────────────────
function TwinAccuracySection({
  accuracy,
  onAsk,
}: {
  accuracy: TwinAccuracy;
  onAsk: (q: string) => void;
}) {
  const c = useColors();
  const [showCaps, setShowCaps] = React.useState(false);
  const STAGE_ORDER: TwinStage[] = ["Initial", "Pattern", "Adaptive", "Predictive"];
  const currentIdx = STAGE_ORDER.indexOf(accuracy.stage);

  const COMPLETENESS_ITEMS: { key: keyof typeof accuracy.completeness; label: string; icon: string }[] = [
    { key: "checkin", label: "Check-in", icon: "check-square" },
    { key: "nutrition", label: "Ernährung", icon: "feather" },
    { key: "sleep", label: "Schlaf", icon: "moon" },
    { key: "hrv", label: "HRV", icon: "activity" },
    { key: "wearable", label: "Wearable", icon: "watch" },
  ];

  return (
    <View
      style={{
        backgroundColor: c.surface,
        borderRadius: 20,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: c.border,
        padding: 18,
        gap: 14,
      }}
    >
      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Feather name="cpu" size={14} color={c.ink} />
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink, flex: 1 }}>
          {COACH_NAME} lernt dich kennen
        </Text>
        <Pressable
          onPress={() => onAsk("Wie genau ist mein Twin?")}
          onPressIn={tapFeedback}
          accessibilityRole="button"
        >
          <Feather name="info" size={14} color={c.tertiary} />
        </Pressable>
      </View>

      {/* Score + Stage */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        {/* Circular score */}
        <View style={{ alignItems: "center", justifyContent: "center" }}>
          <Svg width={72} height={72}>
            <Path
              d="M 36 10 A 26 26 0 1 1 35.99 10"
              fill="none"
              stroke={c.border}
              strokeWidth={5}
              strokeLinecap="round"
            />
            <Path
              d={describeArc(36, 36, 26, -90, -90 + 360 * (accuracy.score / 100))}
              fill="none"
              stroke={c.ink}
              strokeWidth={5}
              strokeLinecap="round"
            />
          </Svg>
          <View style={{ position: "absolute", alignItems: "center" }}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink }}>
              {accuracy.score}
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 9, color: c.tertiary, marginTop: -2 }}>
              / 100
            </Text>
          </View>
        </View>

        {/* Stage info */}
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: c.ink }}>
            {accuracy.stageMeta.label}
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, lineHeight: 17 }}>
            {accuracy.stageMeta.description}
          </Text>
          {/* Stage progress bar */}
          <View style={{ height: 4, borderRadius: 2, backgroundColor: c.surfaceSunken, marginTop: 4 }}>
            <View
              style={{
                height: 4,
                borderRadius: 2,
                backgroundColor: c.g3,
                width: `${accuracy.stageProgress * 100}%`,
              }}
            />
          </View>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 10, color: c.tertiary }}>
            Stufe {currentIdx + 1} von {STAGE_ORDER.length}
          </Text>
        </View>
      </View>

      {/* Stage dots */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 0 }}>
        {STAGE_ORDER.map((s, i) => {
          const done = i < currentIdx;
          const active = i === currentIdx;
          return (
            <React.Fragment key={s}>
              <View
                style={{
                  width: active ? 10 : 8,
                  height: active ? 10 : 8,
                  borderRadius: 5,
                  backgroundColor: done || active ? c.ink : c.border,
                  borderWidth: active ? 2 : 0,
                  borderColor: c.background,
                }}
              />
              {i < STAGE_ORDER.length - 1 && (
                <View style={{ flex: 1, height: 1, backgroundColor: done ? c.ink : c.border }} />
              )}
            </React.Fragment>
          );
        })}
      </View>

      {/* Completeness chips */}
      <View>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 1, color: c.tertiary, marginBottom: 8 }}>
          DATENVOLLSTÄNDIGKEIT
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
          {COMPLETENESS_ITEMS.map(({ key, label, icon }) => {
            const ok = accuracy.completeness[key];
            return (
              <View
                key={key}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: ok ? c.surfaceSunken : c.background,
                  borderWidth: 1,
                  borderColor: ok ? c.g3 : c.border,
                }}
              >
                <Feather name={icon as any} size={10} color={ok ? c.ink : c.g5} />
                <Text
                  style={{
                    fontFamily: ok ? "Inter_500Medium" : "Inter_400Regular",
                    fontSize: 11,
                    color: ok ? c.ink : c.g5,
                  }}
                >
                  {label}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Patterns this week */}
      {accuracy.patternsThisWeek > 0 && (
        <Pressable
          onPress={() => onAsk("Was hast du über mich gelernt?")}
          onPressIn={tapFeedback}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            paddingHorizontal: 14,
            paddingVertical: 10,
            backgroundColor: c.surfaceSunken,
            borderRadius: 12,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Feather name="zap" size={13} color={c.ink} />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.ink, flex: 1 }}>
            {accuracy.patternsThisWeek} neue Muster diese Woche erkannt
          </Text>
          <Feather name="chevron-right" size={13} color={c.tertiary} />
        </Pressable>
      )}

      {/* Stage Capabilities — collapsible so the card stays compact */}
      <View style={{ gap: 6 }}>
        <Pressable
          onPress={() => {
            tapFeedback();
            setShowCaps((s) => !s);
          }}
          accessibilityRole="button"
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 1, color: c.tertiary, flex: 1 }}>
            FÄHIGKEITEN ({accuracy.unlockedCapabilities.length}/
            {accuracy.unlockedCapabilities.length + accuracy.lockedCapabilities.length})
          </Text>
          <Feather name={showCaps ? "chevron-up" : "chevron-down"} size={14} color={c.tertiary} />
        </Pressable>

        {showCaps && (
          <>
            {accuracy.unlockedCapabilities.map((cap) => (
              <View
                key={cap.id}
                style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}
              >
                <View style={{ marginTop: 2 }}>
                  <Feather name="check-circle" size={12} color={c.ink} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.ink }}>
                    {cap.label}
                  </Text>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, lineHeight: 16 }}>
                    {cap.description}
                  </Text>
                </View>
              </View>
            ))}
            {accuracy.lockedCapabilities.length > 0 && (
              <>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 1, color: c.g5, marginTop: 4, marginBottom: 2 }}>
                  NOCH GESPERRT
                </Text>
                {accuracy.lockedCapabilities.map((cap) => (
                  <View
                    key={cap.id}
                    style={{ flexDirection: "row", alignItems: "flex-start", gap: 8, opacity: 0.5 }}
                  >
                    <View style={{ marginTop: 2 }}>
                      <Feather name="lock" size={12} color={c.g5} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.g4 }}>
                        {cap.label}
                      </Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.g5, lineHeight: 16 }}>
                        {cap.description}
                      </Text>
                    </View>
                  </View>
                ))}
              </>
            )}
          </>
        )}
        {accuracy.stageMeta.nextStageHint && (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 10,
              paddingVertical: 8,
              backgroundColor: c.surfaceSunken,
              borderRadius: 10,
              marginTop: 4,
            }}
          >
            <Feather name="arrow-up-circle" size={11} color={c.g4} />
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, flex: 1, lineHeight: 16 }}>
              {accuracy.stageMeta.nextStageHint}
            </Text>
          </View>
        )}
      </View>

      {/* Medical disclaimer */}
      <Text
        style={{
          fontFamily: "Inter_400Regular",
          fontSize: 10,
          color: c.g6,
          textAlign: "center",
          lineHeight: 15,
        }}
      >
        Rein rechnerisch aus deinen lokalen Daten — kein medizinischer Anspruch.
      </Text>
    </View>
  );
}

/** SVG arc path helper for the accuracy circle. */
function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const clampedEnd = Math.min(endDeg, startDeg + 359.99);
  const x1 = cx + r * Math.cos(toRad(startDeg));
  const y1 = cy + r * Math.sin(toRad(startDeg));
  const x2 = cx + r * Math.cos(toRad(clampedEnd));
  const y2 = cy + r * Math.sin(toRad(clampedEnd));
  const largeArc = clampedEnd - startDeg > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab: Memory (Loopy's learned patterns)
// ─────────────────────────────────────────────────────────────────────────────
const MEMORY_DISMISSED_KEY = "@twinMemory/dismissed";

function MemoryTab({
  onAsk,
  patterns,
  patternNeg,
  setPatternNeg,
  patternPos,
  setPatternPos,
}: {
  onAsk: (q: string) => void;
  patterns: TwinPattern[];
  patternNeg: PatternNegativeMap;
  setPatternNeg: (m: PatternNegativeMap) => void;
  patternPos: PatternPositiveMap;
  setPatternPos: (m: PatternPositiveMap) => void;
}) {
  const c = useColors();
  const { history, sources, consents } = useFoodLoop();

  const today = history.length > 0 ? history[history.length - 1].date : new Date().toISOString().split("T")[0];
  const memoryItems = useMemo(
    () => patternsToMemoryItems(patterns, today, patternPos),
    [patterns, today, patternPos],
  );

  // Dismissed ids persist across sessions so users can delete items
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    AsyncStorage.getItem(MEMORY_DISMISSED_KEY)
      .then((raw) => {
        if (raw) setDismissedIds(new Set(JSON.parse(raw) as string[]));
      })
      .catch(() => {});
  }, []);

  const visibleItems = useMemo(
    () => memoryItems.filter((item) => !dismissedIds.has(item.id)),
    [memoryItems, dismissedIds],
  );

  async function dismissItem(id: string) {
    tapFeedback();
    const next = new Set([...dismissedIds, id]);
    setDismissedIds(next);
    await AsyncStorage.setItem(MEMORY_DISMISSED_KEY, JSON.stringify([...next])).catch(() => {});
  }

  async function handlePatternNegative(id: string) {
    tapFeedback();
    const next = await incrementPatternNegative(id, consents);
    setPatternNeg(next);
  }

  async function handlePatternPositive(id: string) {
    tapFeedback();
    const next = await incrementPatternPositive(id, consents);
    setPatternPos(next);
  }

  async function clearAll() {
    tapFeedback();
    const allIds = new Set(memoryItems.map((i) => i.id));
    setDismissedIds(allIds);
    await AsyncStorage.setItem(MEMORY_DISMISSED_KEY, JSON.stringify([...allIds])).catch(() => {});
  }

  const CONF_LABEL: Record<string, string> = { High: "Hoch", Medium: "Mittel", Low: "Niedrig" };
  const CAT_LABEL: Record<string, string> = {
    pattern: "Muster",
    preference: "Präferenz",
    insight: "Erkenntnis",
    goal: "Ziel",
  };

  const PILLAR_DISPLAY: Record<string, string> = {
    recover: "Recover",
    move: "Move",
    fuel: "Fuel",
    mind: "Mind",
  };

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 60, gap: 12 }}
    >
      {/* Intro */}
      <View
        style={{
          backgroundColor: c.surface,
          borderRadius: 18,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
          padding: 18,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Feather name="cpu" size={14} color={c.ink} />
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink, flex: 1 }}>
            Was {COACH_NAME} über dich weiß
          </Text>
          {visibleItems.length > 0 && (
            <Pressable
              onPress={clearAll}
              accessibilityRole="button"
              accessibilityLabel="Alle Einträge löschen"
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
                Alle löschen
              </Text>
            </Pressable>
          )}
        </View>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19 }}>
          {COACH_NAME} leitet Muster deterministisch aus deinen Daten ab — kein Cloud-Modell,
          alles lokal. Je mehr du trackst, desto präziser werden die Erkenntnisse.
        </Text>
        <Pressable
          onPress={() => onAsk("Was fehlt noch, damit du mich besser kennst?")}
          onPressIn={tapFeedback}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            alignSelf: "flex-start",
            opacity: pressed ? 0.7 : 1,
          })}
          accessibilityRole="button"
        >
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.ink }}>
            Was fehlt noch?
          </Text>
          <Feather name="arrow-right" size={12} color={c.ink} />
        </Pressable>
      </View>

      {/* Pattern list */}
      {visibleItems.length === 0 ? (
        <View
          style={{
            backgroundColor: c.surface,
            borderRadius: 18,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: c.border,
            padding: 28,
            alignItems: "center",
            gap: 10,
          }}
        >
          <Feather name="clock" size={26} color={c.tertiary} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink, textAlign: "center" }}>
            {memoryItems.length > 0 ? "Alle Einträge gelöscht" : "Noch keine Muster"}
          </Text>
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 13,
              color: c.secondary,
              textAlign: "center",
              lineHeight: 19,
            }}
          >
            {memoryItems.length > 0
              ? "Du hast alle Muster gelöscht. Loopy erkennt beim nächsten Daten-Update neue."
              : `${COACH_NAME} braucht mindestens 14 Tage Datenverlauf, um erste Muster zu erkennen. Täglich einchecken hilft.`}
          </Text>
        </View>
      ) : (
        visibleItems.map((item) => {
          const negCount = patternNeg[item.id] ?? 0;
          const isDisputed = negCount >= 3;
          return (
            <View
              key={item.id}
              style={{
                backgroundColor: c.surface,
                borderRadius: 18,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: isDisputed ? c.border : c.border,
                padding: 18,
                gap: 10,
                opacity: isDisputed ? 0.45 : 1,
              }}
            >
              {/* "Von dir bestätigt" badge when source is user_confirmed */}
              {item.source === "user_confirmed" && !isDisputed && (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 5,
                    paddingHorizontal: 9,
                    paddingVertical: 4,
                    borderRadius: 8,
                    backgroundColor: c.ink,
                    alignSelf: "flex-start",
                  }}
                >
                  <Feather name="check-circle" size={10} color="#fff" />
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 10, color: "#fff" }}>
                    Von dir bestätigt
                  </Text>
                </View>
              )}

              {/* "Loopy unsicher" badge when disputed */}
              {isDisputed && (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 5,
                    paddingHorizontal: 9,
                    paddingVertical: 4,
                    borderRadius: 8,
                    backgroundColor: c.surfaceSunken,
                    alignSelf: "flex-start",
                  }}
                >
                  <Feather name="alert-circle" size={10} color={c.g5} />
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 10, color: c.g5 }}>
                    Loopy ist unsicher — mehrfach als unzutreffend markiert
                  </Text>
                </View>
              )}

              {/* Header: category + confidence + delete */}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 6,
                    backgroundColor: c.surfaceSunken,
                  }}
                >
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 10, color: c.ink }}>
                    {CAT_LABEL[item.category] ?? item.category}
                  </Text>
                </View>
                <View style={{ flex: 1 }} />
                <ConfidenceDots
                  level={item.confidence as "High" | "Medium" | "Low"}
                  label={`Konfidenz: ${CONF_LABEL[item.confidence] ?? item.confidence}`}
                />
                <Pressable
                  onPress={() => dismissItem(item.id)}
                  accessibilityRole="button"
                  accessibilityLabel="Eintrag löschen"
                  style={({ pressed }) => ({ marginLeft: 6, opacity: pressed ? 0.5 : 1 })}
                >
                  <Feather name="x" size={14} color={c.g5} />
                </Pressable>
              </View>

              {/* Statement */}
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13.5, color: c.text, lineHeight: 20 }}>
                {item.statement}
              </Text>

              {/* Pillars + date */}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ flexDirection: "row", gap: 5, flex: 1 }}>
                  {item.pillars.map((p) => (
                    <View
                      key={p}
                      style={{
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        borderRadius: 4,
                        backgroundColor: c.surfaceSunken,
                      }}
                    >
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 10, color: c.secondary }}>
                        {PILLAR_DISPLAY[p] ?? p}
                      </Text>
                    </View>
                  ))}
                </View>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 10, color: c.g6 }}>
                  seit {item.createdAt}
                </Text>
              </View>

              {/* Bottom row: Ask Loopy + "Stimmt nicht" */}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Pressable
                  onPress={() => onAsk(`Erkläre mir dieses Muster genauer: ${item.statement.slice(0, 60)}`)}
                  onPressIn={tapFeedback}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 5,
                    flex: 1,
                    opacity: pressed ? 0.7 : 1,
                  })}
                  accessibilityRole="button"
                >
                  <Feather name="message-circle" size={11} color={c.tertiary} />
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
                    {COACH_NAME} fragen
                  </Text>
                </Pressable>

                {/* Stimmt / Stimmt nicht — positive and negative confirmation */}
                {(() => {
                  const posCount = patternPos[item.id] ?? 0;
                  const isConfirmed = posCount >= 1;
                  return (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      {/* "Stimmt" — positive confirmation */}
                      <Pressable
                        onPress={() => handlePatternPositive(item.id)}
                        style={({ pressed }) => ({
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 4,
                          paddingHorizontal: 9,
                          paddingVertical: 4,
                          borderRadius: 8,
                          backgroundColor: isConfirmed ? c.g1 : "transparent",
                          borderWidth: 1,
                          borderColor: isConfirmed ? c.g1 : c.border,
                          opacity: pressed ? 0.6 : 1,
                        })}
                        accessibilityRole="button"
                        accessibilityLabel="Muster bestätigen"
                      >
                        <Feather name="thumbs-up" size={10} color={isConfirmed ? "#fff" : c.g4} />
                        <Text
                          style={{
                            fontFamily: "Inter_400Regular",
                            fontSize: 11,
                            color: isConfirmed ? "#fff" : c.g4,
                          }}
                        >
                          Stimmt{posCount > 1 ? ` (${posCount})` : ""}
                        </Text>
                      </Pressable>

                      {/* "Stimmt nicht" — negative counter */}
                      <Pressable
                        onPress={() => handlePatternNegative(item.id)}
                        style={({ pressed }) => ({
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 4,
                          paddingHorizontal: 9,
                          paddingVertical: 4,
                          borderRadius: 8,
                          backgroundColor: isDisputed ? c.surfaceSunken : "transparent",
                          borderWidth: 1,
                          borderColor: c.border,
                          opacity: pressed ? 0.6 : 1,
                        })}
                        accessibilityRole="button"
                        accessibilityLabel="Muster als unzutreffend markieren"
                      >
                        <Feather name="thumbs-down" size={10} color={c.g5} />
                        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.g5 }}>
                          Stimmt nicht{negCount > 0 ? ` (${negCount})` : ""}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })()}
              </View>
            </View>
          );
        })
      )}

      {/* Disclaimer */}
      <Text
        style={{
          fontFamily: "Inter_400Regular",
          fontSize: 11,
          color: c.g6,
          textAlign: "center",
          lineHeight: 17,
          paddingHorizontal: 8,
        }}
      >
        Alle Erkenntnisse werden deterministisch aus deinen lokalen Metriken
        abgeleitet — kein Cloud-Modell, keine KI-Diagnose. Kein medizinischer Rat.
      </Text>
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab: Home — helpers
// ─────────────────────────────────────────────────────────────────────────────

// Y-offset (0..1 of body height) for the pulse ring per zone.
const ZONE_Y_FRAC: Record<string, number> = {
  head: 0.075,
  chest: 0.255,
  torso: 0.48,
  hips: 0.70,
  legs: 0.90,
};

// Brief expanding pulse ring shown at the tapped zone (monochrome).
function ZonePulseRing({
  zone,
  bodyHeight,
  trigger,
}: {
  zone: string | null;
  bodyHeight: number;
  trigger: number;
}) {
  const c = useColors();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(0.4);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!zone || trigger === 0) return;
    scale.value = 0.4;
    opacity.value = 0;
    if (reducedMotion) {
      opacity.value = 0;
      return;
    }
    opacity.value = withSequence(
      withTiming(0.7, { duration: 80, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 420, easing: Easing.out(Easing.quad) }),
    );
    scale.value = withTiming(1.6, { duration: 500, easing: Easing.out(Easing.cubic) });
  }, [trigger, zone, reducedMotion]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  if (!zone) return null;
  const yFrac = ZONE_Y_FRAC[zone] ?? 0.5;
  const RING = 44;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        ringStyle,
        {
          position: "absolute",
          alignSelf: "center",
          top: bodyHeight * yFrac - RING / 2,
          width: RING,
          height: RING,
          borderRadius: RING / 2,
          borderWidth: 1.5,
          borderColor: c.g3,
        },
      ]}
    />
  );
}

function HomeTab({
  onAsk,
  onSimulate,
  accuracy,
  patternNeg,
  patterns,
  onScrollY,
  onIgnorePattern,
}: {
  onAsk: (q: string) => void;
  onSimulate: () => void;
  accuracy: TwinAccuracy;
  patternNeg: PatternNegativeMap;
  patterns: TwinPattern[];
  onScrollY: (y: number) => void;
  onIgnorePattern: (patternId: string | null) => void;
}) {
  const c = useColors();
  const { today, history, score, healthProfile } = useFoodLoop();
  const [loopyDismissed, setLoopyDismissed] = useState(false);

  // Zone sheet state
  const [activeZone, setActiveZone] = useState<ZoneKey | null>(null);
  const [zonePulseTrigger, setZonePulseTrigger] = useState(0);
  const [lastPulsedZone, setLastPulsedZone] = useState<string | null>(null);

  const handleZoneTap = useCallback((zone: string) => {
    tapFeedback();
    const zk = zone as ZoneKey;
    setActiveZone((z) => (z === zk ? null : zk));
    setLastPulsedZone(zone);
    setZonePulseTrigger((n) => n + 1);
  }, []);

  const bioAge = useMemo(
    () => computeBiologicalAge(score, history, healthProfile.dateOfBirth ?? ""),
    [score, history, healthProfile.dateOfBirth],
  );

  const bestSim = useMemo(() => {
    const sims = ALL_SCENARIOS.map((sc) => computeSimulation(sc, score, history));
    return sims.reduce((best, sim) => (sim.bioAgeDelta < best.bioAgeDelta ? sim : best), sims[0]);
  }, [score, history]);

  const status = useMemo(() => computeDigitalTwinStatus(score, today, history), [score, today, history]);
  const recs = useMemo(
    () => computeTwinRecommendations(score, today, history, patternNeg, patterns),
    [score, today, history, patternNeg, patterns],
  );

  const pillarScores = useMemo(
    () => ({
      recover: score.pillars.recover.score,
      move: score.pillars.move.score,
      fuel: score.pillars.fuel.score,
      mind: score.pillars.mind.score,
    }),
    [score],
  );

  const limitingPillar = useMemo<PillarKey>(() => {
    return (["recover", "move", "fuel", "mind"] as PillarKey[]).reduce((a, b) =>
      pillarScores[a] <= pillarScores[b] ? a : b,
    );
  }, [pillarScores]);

  const zoneState = (v: number): string =>
    v >= 75 ? "Stark" : v >= 60 ? "Stabil" : v >= 45 ? "Beobachten" : "Belastet";

  const twinZones = useMemo(() => {
    const byPillar = new Map(recs.map((r) => [r.pillar, r] as const));
    const build = (pk: PillarKey) => {
      const rec = byPillar.get(pk);
      const v = pillarScores[pk];
      return {
        pillar: pk,
        label: PILLAR_LABEL[pk],
        score: v,
        state: zoneState(v),
        influence: rec ? rec.reason : `${PILLAR_LABEL[pk]} bei ${Math.round(v)}/100 — im grünen Bereich.`,
        action: rec ? rec.label : `${PILLAR_LABEL[pk]}-Routine halten`,
        route: rec ? rec.route : `/pillar/${pk}`,
      };
    };
    return {
      recover: build("recover"),
      move: build("move"),
      fuel: build("fuel"),
      mind: build("mind"),
    };
  }, [recs, pillarScores]);

  // "Basierend auf …" — name the two weakest pillars so the status reads honest.
  const basisText = useMemo(() => {
    const low = (["recover", "move", "fuel", "mind"] as PillarKey[])
      .slice()
      .sort((a, b) => pillarScores[a] - pillarScores[b])
      .slice(0, 2)
      .map((pk) => PILLAR_LABEL[pk]);
    return `Basierend auf ${low[0]}, ${low[1]}, Schlaf und HRV-Trend.`;
  }, [pillarScores]);

  // ── Glow-pulse trigger: fires when score changes meaningfully after mount ──
  const [pulseTrigger, setPulseTrigger] = useState(0);
  const prevScore = useRef(score.total);
  const mountedPulse = useRef(false);
  useEffect(() => {
    if (!mountedPulse.current) { mountedPulse.current = true; prevScore.current = score.total; return; }
    if (Math.abs(score.total - prevScore.current) > 0.5) {
      prevScore.current = score.total;
      setPulseTrigger((p) => p + 1);
    }
  }, [score.total]);

  // ── Face scan state ──
  const [hasFaceMesh, setHasFaceMesh] = useState(false);
  const [faceMeshVersion, setFaceMeshVersion] = useState(0);
  const [faceSupported, setFaceSupported] = useState<boolean | null>(null);

  useFocusEffect(
    useCallback(() => {
      AsyncStorage.getItem(FACE_MESH_STORAGE_KEY)
        .then((v) => {
          const hasMesh = v != null;
          if (hasMesh !== hasFaceMesh) {
            setHasFaceMesh(hasMesh);
            if (hasMesh) setFaceMeshVersion((prev) => prev + 1);
          }
        })
        .catch(() => {});
    }, [hasFaceMesh])
  );

  // Check device / build support once on mount.
  useEffect(() => {
    checkFaceScanSupport().then(setFaceSupported).catch(() => setFaceSupported(false));
  }, []);

  // Re-check the stored mesh whenever this screen comes back into focus.
  // This propagates a newly captured or reset mesh to both the chip UI and
  // the GLView (via faceMeshVersion increment → GLView key change → full rebuild).
  useFocusEffect(
    useCallback(() => {
      AsyncStorage.getItem(FACE_MESH_STORAGE_KEY)
        .then((v) => {
          const nowHas = v != null;
          setHasFaceMesh((prev) => {
            if (prev !== nowHas) {
              // Mesh changed — bump version so DigitalTwinBody3D rebuilds GL context.
              setFaceMeshVersion((n) => n + 1);
            }
            return nowHas;
          });
        })
        .catch(() => {});
    }, []),
  );

  async function handleFaceScanPress() {
    tapFeedback();
    const ownership = Constants.appOwnership;
    if (ownership === "expo") {
      Alert.alert(
        "Nur im nativen Build",
        "Face Scan benötigt einen nativen EAS-Build. Erstelle einen Build mit 'pnpm run build:dev' und installiere ihn auf deinem iPhone.",
        [{ text: "OK" }],
      );
      return;
    }
    if (faceSupported === false) {
      Alert.alert(
        "TrueDepth nicht verfügbar",
        "Dein Gerät unterstützt ARKit Face Tracking nicht. Du benötigst ein iPhone mit TrueDepth-Kamera (Face ID).",
        [{ text: "Verstanden" }],
      );
      return;
    }
    router.push("/face-scan" as any);
  }

  async function handleFaceReset() {
    tapFeedback();
    Alert.alert(
      "Gesichtsscan zurücksetzen",
      "Dein gespeichertes Gesichtsnetz wird gelöscht. Der Zwilling verwendet dann wieder den Standard-Kopf.",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Zurücksetzen",
          style: "destructive",
          onPress: async () => {
            await AsyncStorage.removeItem(FACE_MESH_STORAGE_KEY).catch(() => {});
            setHasFaceMesh(false);
            // Bump version → GLView key changes → DigitalTwinBody3D rebuilds GL
            // context and calls loadStoredFaceMesh() which now returns null,
            // removing the personalised face from the hologram immediately.
            setFaceMeshVersion((n) => n + 1);
          },
        },
      ],
    );
  }

  // ── Body-zone hotspot state ──

  // Zone data for the sheet — derived from activeZone + live context
  const zoneData = useMemo(
    () => (activeZone ? getZoneData(activeZone, today, history, score) : null),
    [activeZone, today, history, score],
  );

  // Body height used by the pulse ring overlay
  const BODY_HEIGHT = 440;

  // HRV trend helper: compare today vs 7-day avg
  const todayHrv = today?.hrv ?? 0;
  const sevenDayAvgHrv = history.length > 7
    ? history.slice(-8, -1).reduce((s, d) => s + d.hrv, 0) / 7
    : todayHrv;
  const hrvTrending = todayHrv >= sevenDayAvgHrv ? "↑" : "↓";

  // Sleep debt helper (ideal 8h = 480 min)
  const sleepMins = today?.sleepDuration ?? 480;
  const sleepDebtH = Math.max(0, (480 - sleepMins) / 60);

  // Current stress from today
  const stressVal = today?.stress ?? 0;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={60}
        onScroll={(e) => onScrollY(e.nativeEvent.contentOffset.y)}
        contentContainerStyle={{ paddingBottom: 130 }}
      >

        {/* ── 1. HERO TWIN CARD ─────────────────────────────── */}
        <Animated.View entering={FadeIn.duration(400).delay(80)} style={{ marginHorizontal: 16, marginTop: 10 }}>
          <View
            style={{
              backgroundColor: c.surface,
              borderRadius: 28,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: c.border,
              overflow: "hidden",
              shadowColor: "#000",
              shadowOpacity: 0.07,
              shadowRadius: 24,
              shadowOffset: { width: 0, height: 8 },
              elevation: 4,
            }}
          >
            {/* Status row */}
            <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 0, gap: 8 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 999,
                  backgroundColor: c.surfaceSunken,
                }}
              >
                <View style={{ width: 5, height: 5, borderRadius: 999, backgroundColor: c.ink }} />
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.ink }}>
                  Live-Modell aktiv
                </Text>
              </View>
              <View style={{ flex: 1 }} />
              {/* Metric chips */}
              <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: c.surfaceSunken }}>
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.secondary }}>
                  HRV {hrvTrending}
                </Text>
              </View>
              {sleepDebtH > 0.25 && (
                <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: c.surfaceSunken }}>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.secondary }}>
                    Schlafschuld +{sleepDebtH.toFixed(1)}h
                  </Text>
                </View>
              )}
              {stressVal > 0 && (
                <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: c.surfaceSunken }}>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.secondary }}>
                    Stress {stressVal.toFixed(1)}
                  </Text>
                </View>
              )}
            </View>

            {/* 3D body — untouched, full size */}
            <View style={{ position: "relative" }}>
              <DigitalTwinBody3D
                score={score.total}
                warning={status.key === "Overloaded"}
                pulseTrigger={pulseTrigger}
                faceMeshVersion={faceMeshVersion}
                onZoneTap={handleZoneTap}
                body={{
                  heightCm: healthProfile.body.heightCm,
                  weightKg: healthProfile.body.weightKg,
                  bodyFatPct: healthProfile.body.bodyFatPct,
                  muscleMassKg: healthProfile.body.muscleMassKg,
                  gender: healthProfile.gender,
                }}
              />
              <ZonePulseRing zone={lastPulsedZone} bodyHeight={BODY_HEIGHT} trigger={zonePulseTrigger} />
            </View>

            {/* Status footer */}
            <View
              style={{
                paddingHorizontal: 18,
                paddingTop: 14,
                paddingBottom: 16,
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: c.border,
                gap: 6,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 10,
                    backgroundColor: c.surfaceSunken,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Feather name={STATUS_ICON[status.key] as any} size={14} color={c.ink} />
                </View>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.4, flex: 1 }}>
                  {status.label}
                </Text>
              </View>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19 }}>
                {status.description}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, marginTop: 2 }}>
                ← ziehen zum Drehen —&nbsp;Bereiche antippen für Details
              </Text>
            </View>
          </View>
        </Animated.View>

        {/* ── Face scan + profile chips (compact, below hero) ── */}
        <View style={{ marginHorizontal: 16, marginTop: 8, gap: 6 }}>
          {hasFaceMesh ? (
            <Pressable
              onPress={handleFaceReset}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 14,
                paddingVertical: 9,
                backgroundColor: c.surfaceSunken,
                borderRadius: 12,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: c.border,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <Feather name="smile" size={12} color={c.ink} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.ink, flex: 1 }}>
                Gesichtsscan aktiv
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
                Zurücksetzen
              </Text>
              <Feather name="x-circle" size={12} color={c.tertiary} />
            </Pressable>
          ) : (
            <Pressable
              onPress={handleFaceScanPress}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 14,
                paddingVertical: 9,
                backgroundColor: c.surfaceSunken,
                borderRadius: 12,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: c.border,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <Feather name="smile" size={12} color={c.tertiary} />
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, flex: 1 }}>
                Gesicht hinzufügen — personalisiert deinen Zwilling
              </Text>
              <Feather name="chevron-right" size={12} color={c.tertiary} />
            </Pressable>
          )}
          {(healthProfile.body.bodyFatPct == null || healthProfile.body.muscleMassKg == null) && (
            <Pressable
              onPress={() => { tapFeedback(); router.push("/profile"); }}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 14,
                paddingVertical: 9,
                backgroundColor: c.surfaceSunken,
                borderRadius: 12,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: c.border,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <Feather name="user" size={12} color={c.tertiary} />
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, flex: 1 }}>
                Körpermodell unvollständig — Profil ergänzen
              </Text>
              <Feather name="chevron-right" size={12} color={c.tertiary} />
            </Pressable>
          )}
        </View>

        {/* Zone sheet */}
        {activeZone != null && (
          <View style={{ marginHorizontal: 16, marginTop: 8 }}>
            <TwinZoneSheet data={zoneData} onClose={() => setActiveZone(null)} />
          </View>
        )}

        {/* ── 2. TOP INSIGHT CARD ───────────────────────────── */}
        {recs.length > 0 && (
          <Animated.View entering={FadeIn.duration(400).delay(160)} style={{ marginHorizontal: 16, marginTop: 12 }}>
            <Pressable
              onPress={() => router.push(recs[0].route as any)}
              onPressIn={tapFeedback}
              style={({ pressed }) => ({
                backgroundColor: c.ink,
                borderRadius: 24,
                padding: 20,
                opacity: pressed ? 0.9 : 1,
                shadowColor: "#000",
                shadowOpacity: 0.12,
                shadowRadius: 20,
                shadowOffset: { width: 0, height: 6 },
                elevation: 5,
              })}
            >
              <Text
                style={{
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 10,
                  letterSpacing: 1.2,
                  color: "rgba(255,255,255,0.5)",
                  textTransform: "uppercase",
                  marginBottom: 8,
                }}
              >
                Heute zählt nur eins
              </Text>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 19, color: "#fff", letterSpacing: -0.4, lineHeight: 24, marginBottom: 8 }}>
                {recs[0].label}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: "rgba(255,255,255,0.65)", lineHeight: 18, marginBottom: 16 }}>
                {recs[0].reason}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View
                  style={{
                    backgroundColor: "#fff",
                    borderRadius: 12,
                    paddingHorizontal: 18,
                    paddingVertical: 10,
                  }}
                >
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13.5, color: c.ink }}>
                    Einplanen
                  </Text>
                </View>
                <View style={{ flex: 1 }} />
                <View
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 8,
                    backgroundColor: "rgba(255,255,255,0.12)",
                  }}
                >
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11.5, color: "rgba(255,255,255,0.8)" }}>
                    {PILLAR_LABEL[recs[0].pillar]}
                  </Text>
                </View>
              </View>
            </Pressable>
          </Animated.View>
        )}

        {/* ── 3. SYSTEMSTATUS PANEL ────────────────────────── */}
        <Animated.View entering={FadeIn.duration(400).delay(230)} style={{ marginHorizontal: 16, marginTop: 12 }}>
          <View
            style={{
              backgroundColor: c.surface,
              borderRadius: 24,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: c.border,
              padding: 18,
              shadowColor: "#000",
              shadowOpacity: 0.04,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 3 },
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 16, gap: 8 }}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink, letterSpacing: -0.2, flex: 1 }}>
                Systemstatus
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
                {basisText.replace("Basierend auf ", "")}
              </Text>
            </View>

            {(["recover", "move", "fuel", "mind"] as PillarKey[]).map((pk, idx) => {
              const v = pillarScores[pk];
              const stLabel = zoneState(v);
              return (
                <View key={pk}>
                  {idx > 0 && (
                    <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginVertical: 11 }} />
                  )}
                  <Pressable
                    onPress={() => router.push(`/pillar/${pk}` as any)}
                    onPressIn={tapFeedback}
                    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.75 : 1 })}
                  >
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13.5, color: c.ink, width: 50 }}>
                      {PILLAR_LABEL[pk]}
                    </Text>
                    <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: c.surfaceSunken }}>
                      <View
                        style={{
                          width: `${Math.min(100, v)}%`,
                          height: 4,
                          borderRadius: 2,
                          backgroundColor: v >= 70 ? c.g1 : v >= 50 ? c.g3 : c.g4,
                        }}
                      />
                    </View>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink, width: 30, textAlign: "right" }}>
                      {Math.round(v)}
                    </Text>
                    <View
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: 7,
                        backgroundColor: c.surfaceSunken,
                        minWidth: 74,
                        alignItems: "center",
                      }}
                    >
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: v < 50 ? c.secondary : c.tertiary }}>
                        {stLabel}
                      </Text>
                    </View>
                  </Pressable>
                </View>
              );
            })}

            <Pressable
              onPress={() => router.push("/(tabs)/pillars" as any)}
              onPressIn={tapFeedback}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                marginTop: 16,
                gap: 4,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
                Details in Pillars
              </Text>
              <Feather name="arrow-right" size={11} color={c.tertiary} />
            </Pressable>
          </View>
        </Animated.View>

        {/* ── 4. LOOPY INTELLIGENCE CARD ───────────────────── */}
        {!loopyDismissed && (
        <Animated.View entering={FadeIn.duration(400).delay(290)} style={{ marginHorizontal: 16, marginTop: 12 }}>
          <View
            style={{
              backgroundColor: c.ink,
              borderRadius: 24,
              padding: 18,
              shadowColor: "#000",
              shadowOpacity: 0.12,
              shadowRadius: 20,
              shadowOffset: { width: 0, height: 6 },
              elevation: 5,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 14 }}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: "rgba(255,255,255,0.15)",
                  alignItems: "center",
                  justifyContent: "center",
                  marginTop: 2,
                }}
              >
                <Feather name="zap" size={15} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontFamily: "Inter_400Regular",
                    fontSize: 10,
                    letterSpacing: 1,
                    color: "rgba(255,255,255,0.45)",
                    textTransform: "uppercase",
                    marginBottom: 4,
                  }}
                >
                  {COACH_NAME} Intelligence
                </Text>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15.5, color: "#fff", letterSpacing: -0.3, lineHeight: 21 }}>
                  {accuracy.patternsThisWeek > 0
                    ? `${COACH_NAME} hat ${accuracy.patternsThisWeek} neue ${accuracy.patternsThisWeek === 1 ? "Muster" : "Muster"} erkannt`
                    : `${COACH_NAME} beobachtet dein Verhalten`}
                </Text>
              </View>
            </View>

            {patterns.length > 0 && (
              <Text
                style={{
                  fontFamily: "Inter_400Regular",
                  fontSize: 13.5,
                  color: "rgba(255,255,255,0.78)",
                  lineHeight: 20,
                  marginBottom: 16,
                }}
              >
                {patterns[0].description}
                {" "}
                <Text style={{ color: "rgba(255,255,255,0.5)" }}>
                  Soll ich deinen Plan anpassen?
                </Text>
              </Text>
            )}

            {patterns.length === 0 && (
              <Text
                style={{
                  fontFamily: "Inter_400Regular",
                  fontSize: 13.5,
                  color: "rgba(255,255,255,0.6)",
                  lineHeight: 20,
                  marginBottom: 16,
                }}
              >
                Noch zu wenig Daten für verlässliche Muster. Weiter so — {COACH_NAME} lernt mit jedem Check-in.
              </Text>
            )}

            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={() =>
                  onAsk(
                    patterns.length > 0
                      ? `Pass meinen Plan an: ${patterns[0].description}`
                      : "Pass meinen Plan an mein bisheriges Verhalten an."
                  )
                }
                onPressIn={tapFeedback}
                style={({ pressed }) => ({
                  flex: 1,
                  backgroundColor: "#fff",
                  borderRadius: 12,
                  paddingVertical: 11,
                  alignItems: "center",
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                  Plan anpassen
                </Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  onAsk(
                    patterns.length > 0
                      ? `Erkläre mir: ${patterns[0].description}`
                      : "Was hast du bisher über mein Verhalten gelernt?"
                  )
                }
                onPressIn={tapFeedback}
                style={({ pressed }) => ({
                  backgroundColor: "rgba(255,255,255,0.14)",
                  borderRadius: 12,
                  paddingVertical: 11,
                  paddingHorizontal: 16,
                  alignItems: "center",
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>
                  Warum?
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setLoopyDismissed(true);
                  onIgnorePattern(patterns.length > 0 ? patterns[0].id : null);
                  showToast({
                    message: "Hinweis ausgeblendet",
                    detail: patterns.length > 0 ? "Loopy gewichtet dieses Muster künftig geringer." : undefined,
                    icon: "eye-off",
                  });
                }}
                onPressIn={tapFeedback}
                style={({ pressed }) => ({
                  backgroundColor: "rgba(255,255,255,0.08)",
                  borderRadius: 12,
                  paddingVertical: 11,
                  paddingHorizontal: 14,
                  alignItems: "center",
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: "rgba(255,255,255,0.5)" }}>
                  Ignorieren
                </Text>
              </Pressable>
            </View>
          </View>
        </Animated.View>
        )}

        {/* ── 5. BIOLOGISCHES ALTER ────────────────────────── */}
        <Animated.View entering={FadeIn.duration(400).delay(340)} style={{ marginHorizontal: 16, marginTop: 12 }}>
          <BiologicalAgeCard result={bioAge} />
          {bestSim && bestSim.bioAgeDelta < 0 && (
            <Pressable
              onPress={() => { tapFeedback(); onSimulate(); }}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingHorizontal: 16,
                paddingVertical: 12,
                backgroundColor: c.surface,
                borderRadius: 16,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: c.border,
                marginTop: 8,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <Feather name="zap" size={13} color={c.ink} />
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, flex: 1, lineHeight: 18 }}>
                {bestSim.label}
                <Text style={{ fontFamily: "Inter_600SemiBold", color: c.ink }}>
                  {" "}→ {Math.abs(bestSim.bioAgeDelta).toFixed(1)} Jahre jünger
                </Text>
              </Text>
              <Feather name="chevron-right" size={13} color={c.tertiary} />
            </Pressable>
          )}
        </Animated.View>

        {/* ── 6. TWIN-GENAUIGKEIT ──────────────────────────── */}
        <Animated.View entering={FadeIn.duration(400).delay(390)} style={{ marginHorizontal: 16, marginTop: 12, marginBottom: 8 }}>
          <TwinAccuracySection accuracy={accuracy} onAsk={onAsk} />
        </Animated.View>

        {/* Disclaimer */}
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 10,
            color: c.g6,
            textAlign: "center",
            lineHeight: 15,
            marginHorizontal: 24,
            marginTop: 4,
            marginBottom: 8,
          }}
        >
          Rein rechnerisch aus deinen lokalen Daten — kein medizinischer Anspruch.
        </Text>

      </ScrollView>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab: System (cross-pillar links)
// ─────────────────────────────────────────────────────────────────────────────
function SystemTab() {
  const c = useColors();
  const { today, history, score } = useFoodLoop();
  const links = useMemo(() => computeCrossPillarLinks(today, history, score), [today, history, score]);

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 60, gap: 12 }}
    >
      <Text
        style={{
          fontFamily: "Inter_400Regular",
          fontSize: 13,
          color: c.secondary,
          lineHeight: 19,
          paddingTop: 4,
        }}
      >
        So beeinflussen sich deine vier Säulen gegenseitig — aus deinen letzten
        14 Tagen abgeleitet.
      </Text>

      {links.map((link) => (
        <Pressable
          key={link.id}
          onPress={() => router.push(link.deepLink as any)}
          onPressIn={tapFeedback}
          style={({ pressed }) => ({
            backgroundColor: c.surface,
            borderRadius: 18,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: c.border,
            padding: 18,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          {/* Header: from→to */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 6,
                backgroundColor: c.surfaceSunken,
              }}
            >
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: c.ink }}>
                {link.fromLabel}
              </Text>
            </View>
            <Feather name="arrow-right" size={12} color={c.tertiary} />
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 6,
                backgroundColor: c.ink,
              }}
            >
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#fff" }}>
                {link.toLabel}
              </Text>
            </View>
            <View style={{ flex: 1 }} />
            {/* Confidence badge */}
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 11,
                color: (c as any)[CONFIDENCE_COLOR[link.confidence]],
              }}
            >
              {link.confidence}
            </Text>
          </View>

          {/* Pattern text */}
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13.5, color: c.text, lineHeight: 20 }}>
            {link.pattern}
          </Text>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 10 }}>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
              Details in {PILLAR_LABEL[link.fromPillar]}
            </Text>
            <Feather name="arrow-right" size={10} color={c.tertiary} />
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab: Timeline (multi-metric SVG line chart)
// ─────────────────────────────────────────────────────────────────────────────
function TimelineTab() {
  const c = useColors();
  const { history } = useFoodLoop();
  const { width } = useWindowDimensions();
  const [span, setSpan] = useState<Span>("30");
  const [activeMetrics, setActiveMetrics] = useState<Set<MetricKey>>(
    new Set<MetricKey>(["score", "sleep", "hrv"]),
  );

  const CHART_W = width - 48;
  const CHART_H = 180;
  const PAD = { top: 12, right: 8, bottom: 30, left: 36 };
  const innerW = CHART_W - PAD.left - PAD.right;
  const innerH = CHART_H - PAD.top - PAD.bottom;

  const spanDays = parseInt(span, 10);
  const slice = history.slice(-spanDays);

  // Normalise each metric to 0-100 for plotting
  function getValues(mk: MetricKey): number[] {
    return slice.map((d) => {
      switch (mk) {
        case "score": return Math.min(100, ((d.hrv / 80) * 50 + (d.sleepDuration / 480) * 50));
        case "sleep": return Math.min(100, (d.sleepDuration / 480) * 100);
        case "hrv": return Math.min(100, (d.hrv / 80) * 100);
        case "load": return Math.min(100, (d.trainingLoad / 600) * 100);
        case "stress": return (d.stress / 5) * 100;
      }
    });
  }

  function toPolyline(values: number[]): string {
    if (values.length < 2) return "";
    return values
      .map((v, i) => {
        const x = PAD.left + (i / (values.length - 1)) * innerW;
        const y = PAD.top + (1 - v / 100) * innerH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }

  const SPAN_OPTS: Span[] = ["7", "30", "90"];
  const SPAN_LABEL: Record<Span, string> = { "7": "7T", "30": "30T", "90": "90T" };

  function toggleMetric(mk: MetricKey) {
    setActiveMetrics((prev) => {
      const next = new Set(prev);
      if (next.has(mk) && next.size === 1) return prev;
      if (next.has(mk)) next.delete(mk);
      else next.add(mk);
      return next;
    });
  }

  // Y-axis labels
  const Y_TICKS = [0, 25, 50, 75, 100];

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 60 }}
    >
      {/* Span selector */}
      <View style={{ flexDirection: "row", gap: 6, marginBottom: 14, marginTop: 4 }}>
        {SPAN_OPTS.map((s) => (
          <Pressable
            key={s}
            onPress={() => setSpan(s)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: span === s ? c.ink : c.surfaceSunken,
            }}
          >
            <Text
              style={{
                fontFamily: "Inter_600SemiBold",
                fontSize: 13,
                color: span === s ? "#fff" : c.secondary,
              }}
            >
              {SPAN_LABEL[s]}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Chart */}
      <View
        style={{
          backgroundColor: c.surface,
          borderRadius: 20,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
          padding: 12,
          marginBottom: 16,
        }}
      >
        <Svg width={CHART_W} height={CHART_H}>
          {/* Grid lines */}
          {Y_TICKS.map((t) => {
            const y = PAD.top + (1 - t / 100) * innerH;
            return (
              <Line
                key={t}
                x1={PAD.left}
                y1={y}
                x2={PAD.left + innerW}
                y2={y}
                stroke={c.border}
                strokeWidth={1}
              />
            );
          })}

          {/* Y-axis labels */}
          {Y_TICKS.map((t) => {
            const y = PAD.top + (1 - t / 100) * innerH;
            return (
              <Path
                key={`yl-${t}`}
                d={`M 0 0`}
                fill="transparent"
              />
            );
          })}

          {/* Metric lines */}
          {METRICS.filter((m) => activeMetrics.has(m.key)).map((m) => {
            const values = getValues(m.key);
            const pts = toPolyline(values);
            if (!pts) return null;
            const gray = (c as any)[METRIC_GRAY[m.key]] as string;
            return (
              <Polyline
                key={m.key}
                points={pts}
                fill="none"
                stroke={gray}
                strokeWidth={m.strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={METRIC_DASH[m.key]}
              />
            );
          })}
        </Svg>
      </View>

      {/* Metric toggles */}
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.2, color: c.tertiary, marginBottom: 10 }}>
        METRIKEN
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {METRICS.map((m) => {
          const on = activeMetrics.has(m.key);
          const gray = (c as any)[METRIC_GRAY[m.key]] as string;
          return (
            <Pressable
              key={m.key}
              onPress={() => toggleMetric(m.key)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 7,
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 999,
                borderWidth: 1.5,
                borderColor: on ? gray : c.border,
                backgroundColor: on ? withAlpha(gray, 0.08) : c.surface,
              }}
            >
              {/* Line sample */}
              <View style={{ width: 18, height: 2, backgroundColor: on ? gray : c.tertiary }} />
              <Text
                style={{
                  fontFamily: on ? "Inter_600SemiBold" : "Inter_400Regular",
                  fontSize: 12,
                  color: on ? gray : c.tertiary,
                }}
              >
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab: What Changed
// ─────────────────────────────────────────────────────────────────────────────
function ChangesTab() {
  const c = useColors();
  const { history } = useFoodLoop();
  const [feedback, setFeedback] = useState<FeedbackMap>({});

  useEffect(() => {
    AsyncStorage.getItem(WHAT_CHANGED_STORAGE_KEY)
      .then((raw) => { if (raw) setFeedback(JSON.parse(raw)); })
      .catch(() => {});
  }, []);

  const saveFeedback = useCallback((id: string, state: "helpful" | "wrong" | "hidden") => {
    setFeedback((prev) => {
      const next = { ...prev, [id]: state };
      AsyncStorage.setItem(WHAT_CHANGED_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const entries = useMemo(() => computeWhatChanged(history), [history]);
  const visible = entries.filter((e) => feedback[e.id] !== "hidden");

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 60, gap: 12 }}
    >
      <Text
        style={{
          fontFamily: "Inter_400Regular",
          fontSize: 13,
          color: c.secondary,
          lineHeight: 19,
          paddingTop: 4,
        }}
      >
        Was sich in den letzten 7–14 Tagen messbar verändert hat — abgeleitet
        aus deinen Metriken.
      </Text>

      {visible.length === 0 ? (
        <View
          style={{
            backgroundColor: c.surface,
            borderRadius: 18,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: c.border,
            padding: 28,
            alignItems: "center",
            gap: 10,
          }}
        >
          <Feather name="check-circle" size={28} color={c.tertiary} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
            Alles ausgeblendet
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, textAlign: "center" }}>
            Du hast alle Einträge ausgeblendet. Neue Änderungen erscheinen nach
            7 weiteren Tagen.
          </Text>
        </View>
      ) : (
        visible.map((entry) => {
          const fb = feedback[entry.id];
          return (
            <View
              key={entry.id}
              style={{
                backgroundColor: c.surface,
                borderRadius: 18,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: c.border,
                padding: 18,
              }}
            >
              {/* Pillar chip + confidence */}
              <View style={{ flexDirection: "row", gap: 6, marginBottom: 10 }}>
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 6,
                    backgroundColor: c.surfaceSunken,
                  }}
                >
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: c.ink }}>
                    {PILLAR_LABEL[entry.pillar]}
                  </Text>
                </View>
                <View style={{ flex: 1 }} />
                <Text
                  style={{
                    fontFamily: "Inter_400Regular",
                    fontSize: 11,
                    color: (c as any)[CONFIDENCE_COLOR[entry.confidence]],
                  }}
                >
                  Konfidenz: {entry.confidence}
                </Text>
              </View>

              <Text
                style={{
                  fontFamily: "Inter_400Regular",
                  fontSize: 13.5,
                  color: c.text,
                  lineHeight: 20,
                  marginBottom: 14,
                }}
              >
                {entry.headline}
              </Text>

              {/* Feedback chips */}
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  onPress={() => saveFeedback(entry.id, "helpful")}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 5,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: fb === "helpful" ? c.ink : c.surfaceSunken,
                  }}
                >
                  <Feather name="thumbs-up" size={11} color={fb === "helpful" ? "#fff" : c.secondary} />
                  <Text
                    style={{
                      fontFamily: "Inter_500Medium",
                      fontSize: 11,
                      color: fb === "helpful" ? "#fff" : c.secondary,
                    }}
                  >
                    Hilfreich
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => saveFeedback(entry.id, "wrong")}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 5,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: fb === "wrong" ? c.g4 : c.surfaceSunken,
                  }}
                >
                  <Feather name="thumbs-down" size={11} color={fb === "wrong" ? "#fff" : c.secondary} />
                  <Text
                    style={{
                      fontFamily: "Inter_500Medium",
                      fontSize: 11,
                      color: fb === "wrong" ? "#fff" : c.secondary,
                    }}
                  >
                    Stimmt nicht
                  </Text>
                </Pressable>

                <View style={{ flex: 1 }} />
                <Pressable
                  onPress={() => saveFeedback(entry.id, "hidden")}
                  style={{ padding: 5 }}
                >
                  <Feather name="x" size={13} color={c.tertiary} />
                </Pressable>
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab: Simulations
// ─────────────────────────────────────────────────────────────────────────────
function SimulationsTab() {
  const c = useColors();
  const { score, history } = useFoodLoop();
  const [selected, setSelected] = useState<SimulationScenario | null>(null);
  const [result, setResult] = useState<SimulationResult | null>(null);

  function pick(sc: SimulationScenario) {
    setSelected(sc);
    setResult(computeSimulation(sc, score, history));
  }

  const all = useMemo(
    () => ALL_SCENARIOS.map((sc) => computeSimulation(sc, score, history)),
    [score, history],
  );

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 60, gap: 12 }}
    >
      <Text
        style={{
          fontFamily: "Inter_400Regular",
          fontSize: 13,
          color: c.secondary,
          lineHeight: 19,
          paddingTop: 4,
        }}
      >
        Was würde sich ändern, wenn du eine Gewohnheit konsequent umsetzt?
        Basierend auf deinen aktuellen Daten.
      </Text>

      {all.map((sim) => {
        const isSelected = selected === sim.scenario;
        return (
          <Pressable
            key={sim.scenario}
            onPress={() => pick(sim.scenario)}
            onPressIn={tapFeedback}
            style={({ pressed }) => ({
              backgroundColor: isSelected ? c.ink : c.surface,
              borderRadius: 20,
              borderWidth: isSelected ? 0 : StyleSheet.hairlineWidth,
              borderColor: c.border,
              padding: 18,
              opacity: pressed ? 0.85 : 1,
              shadowColor: "#000",
              shadowOpacity: isSelected ? 0.1 : 0.04,
              shadowRadius: isSelected ? 18 : 8,
              shadowOffset: { width: 0, height: isSelected ? 6 : 2 },
              elevation: isSelected ? 4 : 1,
            })}
          >
            {/* Header */}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: isSelected ? 14 : 0 }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 13,
                  backgroundColor: isSelected ? "rgba(255,255,255,0.15)" : c.surfaceSunken,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Feather name={sim.icon as any} size={17} color={isSelected ? "#fff" : c.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontFamily: "Inter_700Bold",
                    fontSize: 14.5,
                    color: isSelected ? "#fff" : c.ink,
                    letterSpacing: -0.2,
                  }}
                >
                  {sim.label}
                </Text>
                {!isSelected && (
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 2 }}>
                    Tippen zum Berechnen
                  </Text>
                )}
              </View>
              {/* Score delta badge */}
              <View
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: isSelected ? "rgba(255,255,255,0.18)" : c.surfaceSunken,
                }}
              >
                <Text
                  style={{
                    fontFamily: "Inter_700Bold",
                    fontSize: 14,
                    color: isSelected ? "#fff" : c.ink,
                  }}
                >
                  +{sim.scoreDelta}
                </Text>
              </View>
            </View>

            {/* Expanded detail */}
            {isSelected && (
              <Animated.View entering={FadeIn.duration(200)}>
                {/* Description */}
                <Text
                  style={{
                    fontFamily: "Inter_400Regular",
                    fontSize: 13.5,
                    color: "rgba(255,255,255,0.85)",
                    lineHeight: 20,
                    marginBottom: 14,
                  }}
                >
                  {sim.description}
                </Text>

                {/* Biological age delta row */}
                {sim.bioAgeDelta < 0 && (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      backgroundColor: "rgba(255,255,255,0.10)",
                      borderRadius: 12,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      marginBottom: 14,
                      gap: 10,
                    }}
                  >
                    <Feather name="clock" size={14} color="rgba(255,255,255,0.75)" />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontFamily: "Inter_500Medium",
                          fontSize: 11,
                          color: "rgba(255,255,255,0.55)",
                          letterSpacing: 0.3,
                          textTransform: "uppercase",
                          marginBottom: 1,
                        }}
                      >
                        Biol. Alter (30 Tage)
                      </Text>
                      <Text
                        style={{
                          fontFamily: "Inter_700Bold",
                          fontSize: 13.5,
                          color: "#fff",
                        }}
                      >
                        {Math.abs(sim.bioAgeDelta).toFixed(1)} Jahre jünger
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontFamily: "Inter_700Bold",
                        fontSize: 15,
                        color: "#fff",
                      }}
                    >
                      −{Math.abs(sim.bioAgeDelta).toFixed(1)}
                    </Text>
                  </View>
                )}

                {/* Per-pillar deltas */}
                {(["recover", "move", "fuel", "mind"] as PillarKey[]).map((pk) => {
                  const d = sim.pillarDeltas[pk];
                  if (!d) return null;
                  return (
                    <View key={pk} style={{ marginBottom: 10 }}>
                      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: "rgba(255,255,255,0.7)" }}>
                          {PILLAR_LABEL[pk]}
                        </Text>
                        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: "rgba(255,255,255,0.9)" }}>
                          +{d}
                        </Text>
                      </View>
                      <View style={{ height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.15)" }}>
                        <View
                          style={{
                            height: 4,
                            borderRadius: 2,
                            backgroundColor: "rgba(255,255,255,0.7)",
                            width: `${Math.min(100, (d / 30) * 100)}%`,
                          }}
                        />
                      </View>
                    </View>
                  );
                })}

                {/* Disclaimer */}
                <Text
                  style={{
                    fontFamily: "Inter_400Regular",
                    fontSize: 11,
                    color: "rgba(255,255,255,0.45)",
                    marginTop: 10,
                    lineHeight: 16,
                  }}
                >
                  {sim.disclaimer}
                </Text>

                {/* Coach CTA */}
                <Pressable
                  onPress={() => router.push("/(tabs)/coach" as any)}
                  onPressIn={tapFeedback}
                  style={({ pressed }) => ({
                    marginTop: 14,
                    backgroundColor: "#fff",
                    borderRadius: 12,
                    paddingVertical: 11,
                    alignItems: "center",
                    opacity: pressed ? 0.85 : 1,
                  })}
                >
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink }}>
                    Mit Coach besprechen
                  </Text>
                </Pressable>
              </Animated.View>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main screen
// ─────────────────────────────────────────────────────────────────────────────
export default function DigitalTwinScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>((params.tab as Tab) || "home");
  const [headerCompact, setHeaderCompact] = useState(false);
  const compactRef = React.useRef(false);
  const handleScrollY = React.useCallback((y: number) => {
    const compact = y > 48;
    if (compact !== compactRef.current) {
      compactRef.current = compact;
      setHeaderCompact(compact);
    }
  }, []);

  const { consents, toggleConsent, score, history, sources, clearLoopyBadge } = useFoodLoop();
  const hasConsent = useMemo(() => digitalTwinConsentGranted(consents), [consents]);

  // Patterns — computed once at root, shared across HomeTab (for rec ranking) and MemoryTab (for display)
  const patterns = useMemo(() => computeTwinPatterns(history), [history]);

  // Per-pattern negative feedback counts ("Stimmt nicht" taps) — lifted to root so
  // HomeTab can use them to deprioritise disputed recommendations in real time.
  const [patternNeg, setPatternNeg] = useState<PatternNegativeMap>({});
  useEffect(() => {
    loadPatternNegativeCounts(consents).then(setPatternNeg).catch(() => {});
  }, [consents]);

  // Per-pattern positive feedback counts ("Stimmt" taps) — boosts confidence in MemoryTab
  const [patternPos, setPatternPos] = useState<PatternPositiveMap>({});
  useEffect(() => {
    loadPatternPositiveCounts(consents).then(setPatternPos).catch(() => {});
  }, [consents]);

  // Accuracy — computed once at root, passed to HomeTab and TwinCoachBottomSheet
  const [feedbackList, setFeedbackList] = useState<LoopyFeedback[]>([]);
  useEffect(() => {
    loadFeedback(consents).then(setFeedbackList).catch(() => {});
  }, [consents]);
  const accuracy = useMemo(
    () => computeTwinAccuracy(history, sources, feedbackList),
    [history, sources, feedbackList],
  );

  // Trajectory — computed once for the Zukunft tab; depends on score + history
  const trajectory = useMemo((): TrajectoryResult => {
    const today = history.length > 0 ? history[history.length - 1] : null;
    if (!score || !today) {
      return {
        baseline: { score: 65, bioAgeDelta: 0, sleepHours: 7.5, hrv: 60, energy: 60 },
        optimized: { score: 65, bioAgeDelta: 0, sleepHours: 7.5, hrv: 60, energy: 60 },
        topRec: null,
        loopyStatement: "Noch keine Daten vorhanden.",
        pillarRoute: "/pillar/recover",
      };
    }
    const recs = computeTwinRecommendations(score, today, history, patternNeg, patterns);
    return computeTrajectory(history, recs);
  }, [score, history, patternNeg, patterns]);

  // Twin Coach sheet state
  const [coachQuestion, setCoachQuestion] = useState<string | null>(null);

  function enableConsent() {
    // Only toggle if currently off; guard prevents double-toggle
    if (!hasConsent) toggleConsent("L");
  }

  // Sync tab from URL params
  useEffect(() => {
    if (params.tab && params.tab !== tab) setTab(params.tab as Tab);
  }, [params.tab]);

  // Clear the Loopy badge whenever the user opens the Memory tab
  useEffect(() => {
    if (tab === "memory") clearLoopyBadge();
  }, [tab]);

  return (
    <View style={{ flex: 1 }}>
      {/* Overflowing Apple-style monochrome backdrop */}
      <ScreenBackground />

      {/* ── Sticky morphing header ── */}
      <Animated.View
        style={[
          {
            paddingTop: insets.top + (headerCompact ? 4 : 8),
            paddingHorizontal: 16,
            paddingBottom: headerCompact ? 6 : 10,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: headerCompact ? c.border : "transparent",
            backgroundColor: "rgba(255,255,255,0.92)",
          },
          useAnimatedStyle(() => ({
            shadowOpacity: withTiming(headerCompact ? 0.06 : 0, { duration: 220 }),
            shadowRadius: withTiming(headerCompact ? 8 : 0, { duration: 220 }),
          })),
        ]}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Text
            style={{
              fontFamily: "Inter_700Bold",
              fontSize: headerCompact ? 17 : 22,
              color: c.ink,
              letterSpacing: headerCompact ? -0.2 : -0.5,
              flex: 1,
            }}
          >
            Digitaler Zwilling
          </Text>
          {hasConsent && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                paddingHorizontal: 9,
                paddingVertical: 3,
                borderRadius: 999,
                backgroundColor: c.surfaceSunken,
              }}
            >
              <View style={{ width: 5, height: 5, borderRadius: 999, backgroundColor: c.ink }} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.ink }}>
                Aktiv
              </Text>
            </View>
          )}
          <Pressable
            onPress={() => { tapFeedback(); setCoachQuestion(""); }}
            accessibilityRole="button"
            accessibilityLabel="Zwilling befragen"
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 999,
              backgroundColor: c.ink,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Feather name="message-circle" size={13} color={c.surface} />
            {!headerCompact && (
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.surface }}>
                Frag deinen Zwilling
              </Text>
            )}
          </Pressable>
        </View>
      </Animated.View>

      {!hasConsent ? (
        <ConsentGate onEnable={enableConsent} />
      ) : (
        <>
          <SubTabBar active={tab} onChange={setTab} />
          <CoachMark guidanceId="tour:twin" />
          <View style={{ flex: 1 }}>
            {tab === "home" && (
              <HomeTab
                onAsk={(q) => setCoachQuestion(q)}
                onSimulate={() => setTab("simulations")}
                accuracy={accuracy}
                patternNeg={patternNeg}
                patterns={patterns}
                onScrollY={handleScrollY}
                onIgnorePattern={(patternId) => {
                  if (!patternId) return;
                  incrementPatternNegative(patternId, consents)
                    .then(setPatternNeg)
                    .catch(() => {});
                }}
              />
            )}
            {tab === "system" && <SystemTab />}
            {tab === "timeline" && <TimelineTab />}
            {tab === "zukunft" && (
              <FutureSelfPanel
                result={trajectory}
                onAsk={(q) => setCoachQuestion(q)}
              />
            )}
            {tab === "changes" && <ChangesTab />}
            {tab === "simulations" && <SimulationsTab />}
            {tab === "memory" && (
              <MemoryTab
                onAsk={(q) => setCoachQuestion(q)}
                patterns={patterns}
                patternNeg={patternNeg}
                setPatternNeg={setPatternNeg}
                patternPos={patternPos}
                setPatternPos={setPatternPos}
              />
            )}
          </View>
          <View style={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 8, paddingTop: 4 }}>
            <CoreNavBar variant="inline" />
          </View>
        </>
      )}

      {/* Twin Coach bottom sheet — overlays the whole screen when a question is asked */}
      {coachQuestion !== null && (
        <TwinCoachBottomSheet
          initialQuestion={coachQuestion}
          onClose={() => setCoachQuestion(null)}
          score={score}
          consents={consents}
          history={history}
          accuracyScore={accuracy.score}
        />
      )}
    </View>
  );
}
