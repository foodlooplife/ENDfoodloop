// FoodLoop — Future Self Panel.
//
// Displays the 30-day trajectory side-by-side:
//   Left column  — "Bei aktueller Bahn" (baseline extrapolation)
//   Right column — "Mit Loopy-Plan" (optimized if Top-3 recs are followed)
//
// Strictly monochrome (g1-g7). No LLM calls. All values come from
// computeTrajectory() in lib/trajectory.ts.

import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { COACH_NAME } from "@/constants/coach";
import { useColors } from "@/hooks/useColors";
import { tapFeedback } from "@/components/ui";
import type { TrajectoryResult, TrajectorySnapshot } from "@/lib/trajectory";

// ─────────────────────────────────────────────────────────────────────────────
// Score bar visualizer — thin horizontal bar showing 0-100 value
// ─────────────────────────────────────────────────────────────────────────────
function ScoreBar({
  value,
  maxValue = 100,
  height = 4,
  bold = false,
}: {
  value: number;
  maxValue?: number;
  height?: number;
  bold?: boolean;
}) {
  const c = useColors();
  const pct = Math.min(100, Math.max(0, (value / maxValue) * 100));
  return (
    <View
      style={{
        height,
        borderRadius: height / 2,
        backgroundColor: c.surfaceSunken,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          height,
          borderRadius: height / 2,
          backgroundColor: bold ? c.g1 : c.g3,
          width: `${pct}%`,
        }}
      />
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Bio-age delta chip
// ─────────────────────────────────────────────────────────────────────────────
function BioAgeBadge({ delta }: { delta: number }) {
  const c = useColors();
  const isNegative = delta < 0; // younger = better
  const label =
    delta === 0
      ? "Kein Delta"
      : isNegative
        ? `${Math.abs(delta)} J. jünger`
        : `+${delta} J. älter`;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
        backgroundColor: isNegative ? c.g1 : c.surfaceSunken,
        alignSelf: "flex-start",
      }}
    >
      <Feather
        name={isNegative ? "trending-down" : "trending-up"}
        size={10}
        color={isNegative ? "#fff" : c.g4}
      />
      <Text
        style={{
          fontFamily: "Inter_600SemiBold",
          fontSize: 10,
          color: isNegative ? "#fff" : c.g4,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// A single metric row (sleep / HRV / energy) with before/after bar
// ─────────────────────────────────────────────────────────────────────────────
interface MetricRowProps {
  icon: string;
  label: string;
  baseValue: string;
  optValue: string;
  baseBar: number; // 0-100
  optBar: number; // 0-100
}
function MetricRow({
  icon,
  label,
  baseValue,
  optValue,
  baseBar,
  optBar,
}: MetricRowProps) {
  const c = useColors();
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Feather name={icon as any} size={11} color={c.g4} />
        <Text
          style={{
            fontFamily: "Inter_500Medium",
            fontSize: 11,
            color: c.secondary,
            flex: 1,
          }}
        >
          {label}
        </Text>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 11,
            color: c.g4,
            minWidth: 36,
            textAlign: "right",
          }}
        >
          {baseValue}
        </Text>
        <Feather name="arrow-right" size={10} color={c.g6} />
        <Text
          style={{
            fontFamily: "Inter_700Bold",
            fontSize: 11,
            color: c.g1,
            minWidth: 36,
            textAlign: "right",
          }}
        >
          {optValue}
        </Text>
      </View>
      {/* Dual progress bar (baseline vs optimized) */}
      <View style={{ gap: 2 }}>
        <ScoreBar value={baseBar} height={3} />
        <ScoreBar value={optBar} height={3} bold />
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Single trajectory card (baseline OR optimized)
// ─────────────────────────────────────────────────────────────────────────────
function TrajectoryCard({
  title,
  subtitle,
  snapshot,
  isOptimized,
}: {
  title: string;
  subtitle: string;
  snapshot: TrajectorySnapshot;
  isOptimized: boolean;
}) {
  const c = useColors();
  const bgColor = isOptimized ? c.ink : c.surface;
  const textPrimary = isOptimized ? "#fff" : c.ink;
  const textSecondary = isOptimized ? "rgba(255,255,255,0.65)" : c.secondary;
  const borderColor = isOptimized ? "transparent" : c.border;
  const barTrack = isOptimized ? "rgba(255,255,255,0.15)" : c.surfaceSunken;
  const barFill = isOptimized ? "rgba(255,255,255,0.9)" : c.g3;

  const bioLabel =
    snapshot.bioAgeDelta === 0
      ? "Kein Delta"
      : snapshot.bioAgeDelta < 0
        ? `${Math.abs(snapshot.bioAgeDelta)} J. jünger`
        : `+${snapshot.bioAgeDelta} J. älter`;
  const bioIcon =
    snapshot.bioAgeDelta < 0 ? "trending-down" : "trending-up";
  const bioBg = isOptimized
    ? "rgba(255,255,255,0.18)"
    : snapshot.bioAgeDelta < 0
      ? c.g1
      : c.surfaceSunken;
  const bioTextColor = isOptimized
    ? "#fff"
    : snapshot.bioAgeDelta < 0
      ? "#fff"
      : c.g4;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: bgColor,
        borderRadius: 18,
        borderWidth: isOptimized ? 0 : StyleSheet.hairlineWidth,
        borderColor,
        padding: 16,
        gap: 14,
        shadowColor: "#000",
        shadowOpacity: isOptimized ? 0.12 : 0.04,
        shadowRadius: isOptimized ? 12 : 6,
        shadowOffset: { width: 0, height: isOptimized ? 4 : 2 },
        elevation: isOptimized ? 3 : 1,
      }}
    >
      {/* Title */}
      <View style={{ gap: 2 }}>
        <Text
          style={{
            fontFamily: "Inter_700Bold",
            fontSize: 12,
            color: textPrimary,
            letterSpacing: -0.1,
          }}
        >
          {title}
        </Text>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 10,
            color: textSecondary,
          }}
        >
          {subtitle}
        </Text>
      </View>

      {/* Big score */}
      <View style={{ alignItems: "flex-start", gap: 6 }}>
        <Text
          style={{
            fontFamily: "Inter_800ExtraBold" as any,
            fontSize: 42,
            color: textPrimary,
            lineHeight: 46,
            letterSpacing: -1,
          }}
        >
          {snapshot.score}
        </Text>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 10,
            color: textSecondary,
            marginTop: -4,
          }}
        >
          Biological Score
        </Text>
        {/* Score bar */}
        <View
          style={{
            height: 4,
            borderRadius: 2,
            backgroundColor: barTrack,
            alignSelf: "stretch",
          }}
        >
          <View
            style={{
              height: 4,
              borderRadius: 2,
              backgroundColor: barFill,
              width: `${snapshot.score}%`,
            }}
          />
        </View>
      </View>

      {/* Bio-age delta */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 5,
          paddingHorizontal: 9,
          paddingVertical: 4,
          borderRadius: 8,
          backgroundColor: bioBg,
          alignSelf: "flex-start",
        }}
      >
        <Feather name={bioIcon} size={10} color={bioTextColor} />
        <Text
          style={{
            fontFamily: "Inter_600SemiBold",
            fontSize: 10,
            color: bioTextColor,
          }}
        >
          {bioLabel}
        </Text>
      </View>

      {/* Key metrics */}
      <View style={{ gap: 10 }}>
        <Text
          style={{
            fontFamily: "Inter_600SemiBold",
            fontSize: 9,
            letterSpacing: 0.8,
            color: textSecondary,
          }}
        >
          METRIKEN
        </Text>

        {/* Sleep */}
        <View style={{ gap: 3 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Feather name="moon" size={10} color={textSecondary} />
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 11,
                color: textSecondary,
                flex: 1,
              }}
            >
              Schlaf
            </Text>
            <Text
              style={{
                fontFamily: "Inter_600SemiBold",
                fontSize: 12,
                color: textPrimary,
              }}
            >
              {snapshot.sleepHours.toFixed(1)} h
            </Text>
          </View>
          <View
            style={{
              height: 3,
              borderRadius: 1.5,
              backgroundColor: barTrack,
            }}
          >
            <View
              style={{
                height: 3,
                borderRadius: 1.5,
                backgroundColor: barFill,
                width: `${Math.min(100, (snapshot.sleepHours / 10) * 100)}%`,
              }}
            />
          </View>
        </View>

        {/* HRV */}
        <View style={{ gap: 3 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Feather name="activity" size={10} color={textSecondary} />
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 11,
                color: textSecondary,
                flex: 1,
              }}
            >
              HRV
            </Text>
            <Text
              style={{
                fontFamily: "Inter_600SemiBold",
                fontSize: 12,
                color: textPrimary,
              }}
            >
              {snapshot.hrv} ms
            </Text>
          </View>
          <View
            style={{
              height: 3,
              borderRadius: 1.5,
              backgroundColor: barTrack,
            }}
          >
            <View
              style={{
                height: 3,
                borderRadius: 1.5,
                backgroundColor: barFill,
                width: `${Math.min(100, (snapshot.hrv / 100) * 100)}%`,
              }}
            />
          </View>
        </View>

        {/* Energy */}
        <View style={{ gap: 3 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Feather name="zap" size={10} color={textSecondary} />
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 11,
                color: textSecondary,
                flex: 1,
              }}
            >
              Energie
            </Text>
            <Text
              style={{
                fontFamily: "Inter_600SemiBold",
                fontSize: 12,
                color: textPrimary,
              }}
            >
              {snapshot.energy} %
            </Text>
          </View>
          <View
            style={{
              height: 3,
              borderRadius: 1.5,
              backgroundColor: barTrack,
            }}
          >
            <View
              style={{
                height: 3,
                borderRadius: 1.5,
                backgroundColor: barFill,
                width: `${snapshot.energy}%`,
              }}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Public: FutureSelfPanel
// ─────────────────────────────────────────────────────────────────────────────

interface FutureSelfPanelProps {
  result: TrajectoryResult;
  onAsk: (question: string) => void;
}

export function FutureSelfPanel({ result, onAsk }: FutureSelfPanelProps) {
  const c = useColors();
  const { baseline, optimized, topRec, loopyStatement, pillarRoute } = result;

  const scoreDelta = optimized.score - baseline.score;
  const sleepDelta = +(optimized.sleepHours - baseline.sleepHours).toFixed(1);
  const hrvDelta = optimized.hrv - baseline.hrv;
  const energyDelta = optimized.energy - baseline.energy;

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        paddingHorizontal: 16,
        paddingBottom: 80,
        gap: 14,
      }}
    >
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <Animated.View entering={FadeIn.duration(300)}>
        <View style={{ gap: 4, paddingTop: 4 }}>
          <Text
            style={{
              fontFamily: "Inter_700Bold",
              fontSize: 17,
              color: c.ink,
              letterSpacing: -0.3,
            }}
          >
            Dein Future Self — in 30 Tagen
          </Text>
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 13,
              color: c.secondary,
              lineHeight: 19,
            }}
          >
            Deterministisch extrapoliert aus deinen letzten 14 Tagen.
            Kein KI-Prompt, rein lokal.
          </Text>
        </View>
      </Animated.View>

      {/* ── Trajectory cards (side-by-side) ──────────────────────────────── */}
      <Animated.View
        entering={FadeIn.duration(350).delay(60)}
        style={{ flexDirection: "row", gap: 10 }}
      >
        <TrajectoryCard
          title="Bei aktueller Bahn"
          subtitle="Bisherige Gewohnheiten"
          snapshot={baseline}
          isOptimized={false}
        />
        <TrajectoryCard
          title="Mit Loopy-Plan"
          subtitle="Top-3 Empfehlungen"
          snapshot={optimized}
          isOptimized
        />
      </Animated.View>

      {/* ── Delta summary strip ───────────────────────────────────────────── */}
      {scoreDelta > 0 && (
        <Animated.View
          entering={FadeIn.duration(350).delay(120)}
          style={{
            backgroundColor: c.surface,
            borderRadius: 16,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: c.border,
            padding: 14,
            gap: 10,
          }}
        >
          <Text
            style={{
              fontFamily: "Inter_600SemiBold",
              fontSize: 10,
              letterSpacing: 0.9,
              color: c.tertiary,
            }}
          >
            UNTERSCHIED IN 30 TAGEN
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {scoreDelta > 0 && (
              <DeltaChip icon="trending-up" label={`+${scoreDelta} Score`} />
            )}
            {sleepDelta > 0 && (
              <DeltaChip icon="moon" label={`+${sleepDelta} h Schlaf`} />
            )}
            {hrvDelta > 0 && (
              <DeltaChip icon="activity" label={`+${hrvDelta} ms HRV`} />
            )}
            {energyDelta > 0 && (
              <DeltaChip icon="zap" label={`+${energyDelta} % Energie`} />
            )}
          </View>
        </Animated.View>
      )}

      {/* ── Loopy statement ───────────────────────────────────────────────── */}
      <Animated.View
        entering={FadeIn.duration(350).delay(180)}
        style={{
          backgroundColor: c.surface,
          borderRadius: 16,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
          padding: 16,
          gap: 12,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              backgroundColor: c.ink,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Feather name="cpu" size={13} color="#fff" />
          </View>
          <Text
            style={{
              fontFamily: "Inter_600SemiBold",
              fontSize: 13,
              color: c.ink,
              flex: 1,
            }}
          >
            {COACH_NAME} erklärt
          </Text>
          <Pressable
            onPress={() => onAsk("Erkläre mir meine 30-Tage-Projektion.")}
            onPressIn={tapFeedback}
            accessibilityRole="button"
          >
            <Feather name="message-circle" size={15} color={c.tertiary} />
          </Pressable>
        </View>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 13,
            color: c.secondary,
            lineHeight: 20,
          }}
        >
          {loopyStatement}
        </Text>
      </Animated.View>

      {/* ── CTA ──────────────────────────────────────────────────────────── */}
      {topRec && (
        <Animated.View entering={FadeIn.duration(350).delay(240)}>
          <Pressable
            onPress={() => {
              tapFeedback();
              router.push(pillarRoute as any);
            }}
            style={({ pressed }) => ({
              backgroundColor: c.ink,
              borderRadius: 16,
              paddingVertical: 16,
              alignItems: "center",
              flexDirection: "row",
              justifyContent: "center",
              gap: 8,
              opacity: pressed ? 0.85 : 1,
            })}
            accessibilityRole="button"
            accessibilityLabel="Plan starten"
          >
            <Feather name={topRec.icon as any} size={15} color="#fff" />
            <Text
              style={{
                fontFamily: "Inter_700Bold",
                fontSize: 15,
                color: "#fff",
              }}
            >
              Plan starten — {topRec.label}
            </Text>
            <Feather name="arrow-right" size={14} color="rgba(255,255,255,0.7)" />
          </Pressable>
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 11,
              color: c.tertiary,
              textAlign: "center",
              marginTop: 8,
              lineHeight: 16,
            }}
          >
            Navigiert zum {topRec.pillar[0].toUpperCase() + topRec.pillar.slice(1)}-Pillar-Detailscreen
          </Text>
        </Animated.View>
      )}

      {/* ── Disclaimer ───────────────────────────────────────────────────── */}
      <Text
        style={{
          fontFamily: "Inter_400Regular",
          fontSize: 10,
          color: c.g6,
          textAlign: "center",
          lineHeight: 15,
          paddingHorizontal: 16,
        }}
      >
        Deterministisch extrapoliert aus deinen lokalen Daten (lineare Regression,
        14 Tage). Kein medizinischer Anspruch. Keine LLM-Calls.
      </Text>
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper: small delta chip
// ─────────────────────────────────────────────────────────────────────────────
function DeltaChip({ icon, label }: { icon: string; label: string }) {
  const c = useColors();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: c.surfaceSunken,
      }}
    >
      <Feather name={icon as any} size={11} color={c.ink} />
      <Text
        style={{
          fontFamily: "Inter_600SemiBold",
          fontSize: 11,
          color: c.ink,
        }}
      >
        {label}
      </Text>
    </View>
  );
}
