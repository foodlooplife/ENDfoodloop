// FoodLoop — Digital Twin screen.
//
// Sub-tabs (query param ?tab=):
//   home        — Body figure + status + top recs
//   system      — Cross-pillar intelligence links
//   timeline    — Multi-metric 7/30/90 line chart
//   changes     — What changed (7/14-day delta insights)
//   simulations — 6 "What if" scenarios
//
// Consent gate: if block L (digital_twin) is off → opt-in card.
// Strictly monochrome (g1–g7). Reanimated + react-native-svg only.

import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import Svg, { Line, Path, Polyline } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AskYourTwinCard } from "@/components/twin/AskYourTwinCard";
import { TwinCoachBottomSheet } from "@/components/twin/TwinCoachBottomSheet";
import { DigitalTwinBody } from "@/components/DigitalTwinBody";
import { tapFeedback, withAlpha } from "@/components/ui";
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

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────
type Tab = "home" | "system" | "timeline" | "changes" | "simulations";
const TABS: { id: Tab; label: string }[] = [
  { id: "home", label: "Übersicht" },
  { id: "system", label: "System" },
  { id: "timeline", label: "Timeline" },
  { id: "changes", label: "Änderungen" },
  { id: "simulations", label: "Szenarien" },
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
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: 16, gap: 6, paddingVertical: 10 }}
    >
      {TABS.map((t) => {
        const isActive = t.id === active;
        return (
          <Pressable
            key={t.id}
            onPress={() => onChange(t.id)}
            onPressIn={tapFeedback}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 7,
              borderRadius: 999,
              backgroundColor: isActive ? c.ink : c.surfaceSunken,
            }}
          >
            <Text
              style={{
                fontFamily: isActive ? "Inter_600SemiBold" : "Inter_400Regular",
                fontSize: 13,
                color: isActive ? "#fff" : c.secondary,
              }}
            >
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab: Home
// ─────────────────────────────────────────────────────────────────────────────
function HomeTab({ onAsk }: { onAsk: (q: string) => void }) {
  const c = useColors();
  const { today, history, score, healthProfile } = useFoodLoop();

  const status = useMemo(() => computeDigitalTwinStatus(score, today, history), [score, today, history]);
  const recs = useMemo(() => computeTwinRecommendations(score, today, history), [score, today, history]);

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

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 60, gap: 16 }}
    >
      {/* Body showcase — the centered hero; nothing overlaps it */}
      <View style={{ width: "100%" }}>
        <DigitalTwinBody
          score={score.total}
          pillarScores={pillarScores}
          limitingPillar={limitingPillar}
          warning={status.key === "Overloaded"}
          zones={twinZones}
          body={{
            heightCm: healthProfile.body.heightCm,
            weightKg: healthProfile.body.weightKg,
            bodyFatPct: healthProfile.body.bodyFatPct,
            gender: healthProfile.gender,
          }}
        />
      </View>

      {/* AI Coach card — visual bridge between the body and the chat */}
      <AskYourTwinCard
        limitingPillar={limitingPillar}
        statusKey={status.key}
        onAsk={onAsk}
      />

      {/* Status card — sits clearly below the body, never over it */}
      <View
        style={{
          backgroundColor: c.surface,
          borderRadius: 20,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
          padding: 18,
          alignItems: "center",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: 999,
            backgroundColor: c.surfaceSunken,
            alignSelf: "center",
          }}
        >
          <Feather name={STATUS_ICON[status.key] as any} size={14} color={c.ink} />
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink }}>
            {status.label}
          </Text>
        </View>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 13,
            color: c.secondary,
            textAlign: "center",
            lineHeight: 19,
            marginTop: 8,
          }}
        >
          {status.description}
        </Text>
      </View>

      {/* Pillar bars */}
      <View
        style={{
          backgroundColor: c.surface,
          borderRadius: 20,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
          padding: 18,
        }}
      >
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.2, color: c.tertiary, marginBottom: 14 }}>
          PILLAR-STATUS
        </Text>
        {(["recover", "move", "fuel", "mind"] as PillarKey[]).map((pk) => {
          const v = pillarScores[pk];
          return (
            <View key={pk} style={{ marginBottom: 12 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 5 }}>
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink }}>
                  {PILLAR_LABEL[pk]}
                </Text>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                  {Math.round(v)}
                </Text>
              </View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceSunken }}>
                <View
                  style={{
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: c.ink,
                    width: `${v}%`,
                  }}
                />
              </View>
            </View>
          );
        })}
      </View>

      {/* Top Recommendations */}
      <View>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.2, color: c.tertiary, marginBottom: 10 }}>
          DEINE HEBEL HEUTE
        </Text>
        {recs.map((rec) => (
          <Pressable
            key={rec.id}
            onPress={() => router.push(rec.route as any)}
            onPressIn={tapFeedback}
            style={({ pressed }) => ({
              backgroundColor: c.surface,
              borderRadius: 16,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: c.border,
              padding: 16,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginBottom: 10,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: c.surfaceSunken,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Feather name={rec.icon as any} size={16} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink, marginBottom: 2 }}>
                {rec.label}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary }}>
                {rec.reason}
              </Text>
            </View>
            <Feather name="chevron-right" size={14} color={c.tertiary} />
          </Pressable>
        ))}
      </View>
    </ScrollView>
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
  const { score } = useFoodLoop();
  const [selected, setSelected] = useState<SimulationScenario | null>(null);
  const [result, setResult] = useState<SimulationResult | null>(null);

  function pick(sc: SimulationScenario) {
    setSelected(sc);
    setResult(computeSimulation(sc, score));
  }

  const all = useMemo(() => ALL_SCENARIOS.map((sc) => computeSimulation(sc, score)), [score]);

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
                    marginBottom: 16,
                  }}
                >
                  {sim.description}
                </Text>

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

  const { consents, toggleConsent, score } = useFoodLoop();
  const hasConsent = useMemo(() => digitalTwinConsentGranted(consents), [consents]);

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

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {/* Header */}
      <View
        style={{
          paddingTop: insets.top + 6,
          paddingHorizontal: 16,
          paddingBottom: 4,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: c.border,
          backgroundColor: c.background,
        }}
      >
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, letterSpacing: -0.4, flex: 1 }}>
          Digitaler Zwilling
        </Text>
        <Pressable
          onPress={() => {
            tapFeedback();
            router.push("/(tabs)/coach" as any);
          }}
          accessibilityRole="button"
          accessibilityLabel="AI Coach öffnen"
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: 12,
            paddingVertical: 7,
            borderRadius: 999,
            backgroundColor: c.ink,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Feather name="message-circle" size={14} color={c.surface} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.surface }}>
            AI Coach
          </Text>
        </Pressable>
        {hasConsent && (
          <View
            style={{
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 999,
              backgroundColor: c.surfaceSunken,
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
            }}
          >
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.ink }} />
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.ink }}>
              Aktiv
            </Text>
          </View>
        )}
      </View>

      {!hasConsent ? (
        <ConsentGate onEnable={enableConsent} />
      ) : (
        <>
          <SubTabBar active={tab} onChange={setTab} />
          <View style={{ flex: 1 }}>
            {tab === "home" && <HomeTab onAsk={(q) => setCoachQuestion(q)} />}
            {tab === "system" && <SystemTab />}
            {tab === "timeline" && <TimelineTab />}
            {tab === "changes" && <ChangesTab />}
            {tab === "simulations" && <SimulationsTab />}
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
        />
      )}
    </View>
  );
}
