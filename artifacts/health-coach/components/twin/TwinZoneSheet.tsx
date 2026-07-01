// FoodLoop — Twin Zone Bottom Sheet.
//
// Opens when the user taps a body zone on the Digital Twin. Shows 3 compact
// metric cards for the tapped region + a one-line Loopy insight at the bottom.
//
// Strictly monochrome (g1–g7). The scoped blue stays inside DigitalTwinBody.
// Reanimated slide-in/out, respects useReducedMotion. Backdrop tap dismisses.

import { Feather } from "@expo/vector-icons";
import { BottomTabBarHeightContext } from "@react-navigation/bottom-tabs";
import React, { useEffect } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback } from "@/components/ui";
import { COACH_NAME } from "@/constants/coach";
import { useColors } from "@/hooks/useColors";
import type { ZoneData, MetricTrend } from "@/lib/twinZones";

// ─────────────────────────────────────────────────────────────────────────────
// Trend arrow
// ─────────────────────────────────────────────────────────────────────────────
function TrendArrow({ trend }: { trend?: MetricTrend }) {
  const c = useColors();
  if (!trend || trend === "stable") return null;
  return (
    <Feather
      name={trend === "up" ? "arrow-up-right" : "arrow-down-right"}
      size={11}
      color={c.g4}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Metric card
// ─────────────────────────────────────────────────────────────────────────────
function MetricCard({
  label,
  value,
  unit,
  sub,
  trend,
}: {
  label: string;
  value: string;
  unit: string;
  sub?: string;
  trend?: MetricTrend;
}) {
  const c = useColors();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.surfaceSunken,
        borderRadius: 16,
        padding: 13,
        gap: 4,
      }}
    >
      <Text
        style={{
          fontFamily: "Inter_400Regular",
          fontSize: 10,
          letterSpacing: 0.5,
          color: c.tertiary,
        }}
        numberOfLines={1}
      >
        {label.toUpperCase()}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 3 }}>
        <Text
          style={{
            fontFamily: "Inter_700Bold",
            fontSize: 22,
            color: c.ink,
            letterSpacing: -0.5,
          }}
        >
          {value}
        </Text>
        {unit ? (
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 11,
              color: c.secondary,
            }}
          >
            {unit}
          </Text>
        ) : null}
        <TrendArrow trend={trend} />
      </View>
      {sub ? (
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 10.5,
            color: c.secondary,
            lineHeight: 14,
          }}
          numberOfLines={2}
        >
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sheet
// ─────────────────────────────────────────────────────────────────────────────
export interface TwinZoneSheetProps {
  data: ZoneData | null;
  onClose: () => void;
}

const SHEET_H = 340;
const ANIM_MS = 340;

export function TwinZoneSheet({ data, onClose }: TwinZoneSheetProps) {
  const c = useColors();
  const { height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tabBarH = React.useContext(BottomTabBarHeightContext) ?? 49;
  const reducedMotion = useReducedMotion();

  const ty = useSharedValue(SHEET_H + insets.bottom + tabBarH);
  const backdropOpacity = useSharedValue(0);

  const isOpen = data !== null;

  useEffect(() => {
    if (isOpen) {
      backdropOpacity.value = withTiming(1, {
        duration: reducedMotion ? 0 : ANIM_MS,
        easing: Easing.out(Easing.cubic),
      });
      ty.value = withTiming(0, {
        duration: reducedMotion ? 0 : ANIM_MS,
        easing: Easing.out(Easing.cubic),
      });
    } else {
      backdropOpacity.value = withTiming(0, {
        duration: reducedMotion ? 0 : 220,
        easing: Easing.in(Easing.cubic),
      });
      ty.value = withTiming(SHEET_H + insets.bottom + tabBarH, {
        duration: reducedMotion ? 0 : 260,
        easing: Easing.in(Easing.cubic),
      });
    }
  }, [isOpen, reducedMotion, ty, backdropOpacity, insets.bottom, tabBarH]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: ty.value }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
    pointerEvents: backdropOpacity.value > 0 ? "auto" : "none",
  } as any));

  if (!isOpen && ty.value >= SHEET_H + insets.bottom + tabBarH - 1) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Backdrop */}
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.28)" }, backdropStyle]}
        pointerEvents={isOpen ? "auto" : "none"}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      {/* Sheet */}
      <Animated.View
        style={[
          styles.sheet,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
            paddingBottom: insets.bottom + tabBarH + 10,
            bottom: 0,
          },
          sheetStyle,
        ]}
      >
        {/* Handle */}
        <View style={{ alignItems: "center", paddingTop: 10, paddingBottom: 6 }}>
          <View
            style={{
              width: 36,
              height: 4,
              borderRadius: 2,
              backgroundColor: c.border,
            }}
          />
        </View>

        {/* Header */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 20,
            paddingBottom: 14,
            gap: 12,
          }}
        >
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 13,
              backgroundColor: c.surfaceSunken,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Feather name={(data?.icon ?? "activity") as any} size={18} color={c.ink} />
          </View>
          <Text
            style={{
              fontFamily: "Inter_700Bold",
              fontSize: 18,
              color: c.ink,
              letterSpacing: -0.3,
              flex: 1,
            }}
          >
            {data?.title ?? ""}
          </Text>
          <Pressable
            onPress={() => { tapFeedback(); onClose(); }}
            hitSlop={12}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
          >
            <Feather name="x" size={20} color={c.tertiary} />
          </Pressable>
        </View>

        {/* Metric cards row */}
        {data ? (
          <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingBottom: 14 }}>
            {data.metrics.map((m, i) => (
              <MetricCard
                key={i}
                label={m.label}
                value={m.value}
                unit={m.unit}
                sub={m.sub}
                trend={m.trend}
              />
            ))}
          </View>
        ) : null}

        {/* Loopy line */}
        {data ? (
          <View
            style={{
              marginHorizontal: 16,
              backgroundColor: c.surfaceSunken,
              borderRadius: 14,
              paddingHorizontal: 14,
              paddingVertical: 12,
              flexDirection: "row",
              alignItems: "flex-start",
              gap: 10,
            }}
          >
            <Text
              style={{
                fontFamily: "Inter_600SemiBold",
                fontSize: 11,
                color: c.ink,
                lineHeight: 15,
                marginTop: 1,
              }}
            >
              {COACH_NAME}
            </Text>
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 12.5,
                color: c.secondary,
                lineHeight: 18,
                flex: 1,
              }}
            >
              {data.loopyLine}
            </Text>
          </View>
        ) : null}

        {/* Disclaimer */}
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 10,
            color: c.g6,
            textAlign: "center",
            marginTop: 12,
            paddingHorizontal: 20,
          }}
        >
          Deterministisch aus lokalen Daten — kein medizinischer Rat.
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  },
});
