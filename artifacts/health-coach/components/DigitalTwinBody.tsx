// FoodLoop — Digital Twin Body (Zwilling tab centerpiece).
//
// A premium, realistic, translucent-blue human body on a light Apple-style
// stage (white). The body matches the user's reference — a real human form,
// NOT a primitive/cartoon figure. It only VISUALIZES the Biological Score; it
// never recomputes it.
//
// Adapts to state: a score-driven aura, a calm breathing motion, a medical
// scan-line sweep, four tappable anatomical zones (Mind = head, Recover =
// chest, Fuel = abdomen, Move = legs) each with a glowing node, the limiting
// pillar accented in orange, and an overload warning pulse. Tapping a zone
// reveals a callout (state + influence + recommended action deep-link).
//
// SCOPED COLOR OVERRIDE: the rest of FoodLoop is strictly monochrome. The blue
// medical-hologram look is approved for THIS twin screen only — the accent
// tokens live locally in this file and must NEVER be added to colors.ts.
//
// Motion is Reanimated + react-native-svg + gradient only (no GL/Three.js), so
// it renders reliably on web, Expo Go, and device builds. Reduced-motion snaps
// ambient animation static. SVG Defs IDs are instance-unique via useId.

import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useEffect, useId, useMemo, useState } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import type { PillarKey } from "@/lib/types";
import { tapFeedback } from "./ui";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const FRONT_IMG = require("../assets/images/twin/body-front.png");

// ──────────────────────────────────────────────────────────────────────────
// Scoped color tokens (approved blue medical look — keep OUT of colors.ts).
// ──────────────────────────────────────────────────────────────────────────
const TWIN = {
  blue: "#2E78C8",
  blueText: "#1F5C9E",
  aura: "rgba(64,150,240,1)",
  // FoodLoop-orange — limiting-pillar accent (used sparingly).
  orange: "#FF7A30",
  // Deeper warm red — overload warning only (matches the reference's hot zones).
  warn: "#E5484D",
};

// Body image is 768×1408. These fractions place each zone node over the
// matching anatomy of the front-facing figure.
const ZONE_POS: Record<PillarKey, { x: number; y: number }> = {
  mind: { x: 0.5, y: 0.09 }, // head
  recover: { x: 0.5, y: 0.24 }, // chest / heart
  fuel: { x: 0.5, y: 0.37 }, // abdomen / gut
  move: { x: 0.5, y: 0.63 }, // thighs / legs
};

const ZONE_ICON: Record<PillarKey, keyof typeof Feather.glyphMap> = {
  mind: "zap",
  recover: "moon",
  fuel: "coffee",
  move: "activity",
};

const ORDERED: PillarKey[] = ["recover", "move", "fuel", "mind"];

export interface TwinZoneDetail {
  pillar: PillarKey;
  label: string;
  score: number;
  state: string;
  influence: string;
  action: string;
  route: string;
}

export interface DigitalTwinBodyProps {
  score: number;
  pillarScores: Record<PillarKey, number>;
  limitingPillar: PillarKey;
  warning: boolean;
  zones: Record<PillarKey, TwinZoneDetail>;
}

export function DigitalTwinBody({
  score,
  pillarScores,
  limitingPillar,
  warning,
  zones,
}: DigitalTwinBodyProps) {
  const c = useColors();
  const reduce = useReducedMotion();
  const { height } = useWindowDimensions();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const auraId = `twinBodyAura-${uid}`;

  // ~50% smaller than before (was height*0.4, 300–430) so the whole figure
  // stays well within the card with nothing cut off.
  const FIG_H = Math.max(150, Math.min(Math.round(height * 0.2), 215));
  const FIG_W = Math.round((FIG_H * 768) / 1408);
  // Keep the aura proportional to the (now smaller) body so its glow never
  // overflows the rounded card and gets clipped.
  const AURA_W = Math.round(FIG_W * 1.8);
  const AURA_H = Math.round(FIG_H * 1.12);

  const [selected, setSelected] = useState<PillarKey | null>(null);

  // Score → aura strength (calm vitality glow; higher score = brighter).
  const clamped = Math.max(0, Math.min(100, score));
  const auraOpacity = 0.12 + (clamped / 100) * 0.22; // 0.12 → 0.34

  // ── Ambient breathing (whole figure scale) ───────────────────────────────
  const breathe = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      breathe.value = 0;
      return;
    }
    breathe.value = withRepeat(
      withTiming(1, { duration: 3800, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(breathe);
  }, [reduce, breathe]);
  const figureStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: reduce ? 1 : interpolate(breathe.value, [0, 1], [1, 1.014]) },
    ],
  }));

  // ── Aura pulse (gentle breathing of the glow) ─────────────────────────────
  const auraPulse = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      auraPulse.value = 0.6;
      return;
    }
    auraPulse.value = withRepeat(
      withTiming(1, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(auraPulse);
  }, [reduce, auraPulse]);
  const auraProps = useAnimatedProps(() => ({
    opacity: interpolate(auraPulse.value, [0, 1], [auraOpacity * 0.7, auraOpacity]),
  }));

  // ── Scan-line sweep (medical scan over the body) ──────────────────────────
  const scanTop = FIG_H * 0.05;
  const scanBottom = FIG_H * 0.95;
  const scan = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      scan.value = 0.4;
      return;
    }
    scan.value = withRepeat(
      withTiming(1, { duration: 3600, easing: Easing.inOut(Easing.quad) }),
      -1,
      false,
    );
    return () => cancelAnimation(scan);
  }, [reduce, scan]);
  const scanStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(scan.value, [0, 1], [scanTop, scanBottom]) }],
    opacity: reduce
      ? 0.35
      : interpolate(scan.value, [0, 0.06, 0.94, 1], [0, 0.7, 0.7, 0]),
  }));

  // ── Zone node pulse (drives limiting + warning attention) ─────────────────
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      pulse.value = 0;
      return;
    }
    pulse.value = withRepeat(
      withTiming(1, { duration: 1700, easing: Easing.out(Easing.quad) }),
      -1,
      false,
    );
    return () => cancelAnimation(pulse);
  }, [reduce, pulse]);

  const selectedZone = selected ? zones[selected] : null;

  // Default interpretation line (when no zone is open) — matches the live state.
  const defaultLine = useMemo(() => {
    const z = zones[limitingPillar];
    return `${z.label} ist gerade dein schwächstes Glied (${Math.round(
      z.score,
    )}/100). Tippe auf eine Körperzone für Details.`;
  }, [zones, limitingPillar]);

  return (
    <View style={styles.wrap}>
      {/* ── Stage: aura · body · scan · zones ── */}
      <View style={{ width: FIG_W, height: FIG_H, alignSelf: "center" }}>
        {/* Aura behind the body */}
        <Svg
          width={AURA_W}
          height={AURA_H}
          style={{ position: "absolute", left: (FIG_W - AURA_W) / 2, top: (FIG_H - AURA_H) / 2 }}
          pointerEvents="none"
        >
          <Defs>
            <RadialGradient id={auraId} cx="50%" cy="44%" r="60%">
              <Stop offset="0%" stopColor={TWIN.aura} stopOpacity={1} />
              <Stop offset="62%" stopColor={TWIN.aura} stopOpacity={0.35} />
              <Stop offset="100%" stopColor={TWIN.aura} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <AnimatedCircle
            cx={AURA_W / 2}
            cy={AURA_H * 0.44}
            r={AURA_W / 2}
            fill={`url(#${auraId})`}
            animatedProps={auraProps}
          />
        </Svg>

        {/* Ground shadow under the feet (Apple scan-stage grounding) */}
        <Svg
          width={FIG_W}
          height={28}
          style={{ position: "absolute", left: 0, bottom: -6 }}
          pointerEvents="none"
        >
          <Ellipse cx={FIG_W / 2} cy={14} rx={FIG_W * 0.32} ry={7} fill="#9FB3C8" opacity={0.22} />
        </Svg>

        {/* The realistic translucent body (breathing) */}
        <Animated.View style={[StyleSheet.absoluteFill, figureStyle]} pointerEvents="none">
          <Image
            source={FRONT_IMG}
            style={StyleSheet.absoluteFill}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
        </Animated.View>

        {/* Scan line sweep */}
        <Animated.View
          pointerEvents="none"
          style={[{ position: "absolute", left: FIG_W * 0.1, width: FIG_W * 0.8, height: 2 }, scanStyle]}
        >
          <LinearGradient
            colors={["transparent", "rgba(120,190,255,0.9)", "transparent"]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{ flex: 1, borderRadius: 2 }}
          />
        </Animated.View>

        {/* Tappable anatomical zones */}
        {ORDERED.map((pk) => {
          const pos = ZONE_POS[pk];
          const isLimiting = limitingPillar === pk;
          const isWarn = warning && isLimiting;
          const isSelected = selected === pk;
          const nodeColor = isWarn ? TWIN.warn : isLimiting ? TWIN.orange : TWIN.blue;
          const attention = isLimiting || isWarn;
          // Per-zone vitality — stronger pillar = brighter, larger healthy glow.
          const vitality = Math.max(0, Math.min(1, (pillarScores[pk] ?? 0) / 100));
          return (
            <ZoneNode
              key={pk}
              left={pos.x * FIG_W}
              top={pos.y * FIG_H}
              color={nodeColor}
              vitality={vitality}
              attention={attention}
              selected={isSelected}
              pulse={pulse}
              reduce={reduce}
              label={zones[pk].label}
              onPress={() => {
                tapFeedback();
                setSelected((cur) => (cur === pk ? null : pk));
              }}
            />
          );
        })}
      </View>

      {/* ── Callout / interpretation ── */}
      {selectedZone ? (
        <Animated.View
          entering={reduce ? undefined : FadeIn.duration(220)}
          style={[styles.callout, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}
        >
          <View style={styles.calloutHead}>
            <View style={styles.calloutTitle}>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor:
                      warning && selected === limitingPillar
                        ? TWIN.warn
                        : selected === limitingPillar
                          ? TWIN.orange
                          : TWIN.blue,
                  },
                ]}
              />
              <Text style={[styles.calloutLabel, { color: c.ink }]}>{selectedZone.label}</Text>
              <View style={[styles.statePill, { backgroundColor: c.surface, borderColor: c.border }]}>
                <Text style={[styles.stateText, { color: c.secondary }]}>{selectedZone.state}</Text>
              </View>
              <Text style={[styles.calloutScore, { color: c.tertiary }]}>
                {Math.round(selectedZone.score)}/100
              </Text>
            </View>
            <Pressable
              hitSlop={10}
              onPress={() => {
                tapFeedback();
                setSelected(null);
              }}
              accessibilityRole="button"
              accessibilityLabel="Schließen"
            >
              <Feather name="x" size={16} color={c.tertiary} />
            </Pressable>
          </View>

          <Text style={[styles.calloutBody, { color: c.secondary }]}>{selectedZone.influence}</Text>

          <Pressable
            onPress={() => {
              tapFeedback();
              router.push(selectedZone.route as never);
            }}
            onPressIn={tapFeedback}
            style={({ pressed }) => [
              styles.actionBtn,
              { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 },
            ]}
            accessibilityRole="button"
          >
            <Feather name={ZONE_ICON[selectedZone.pillar]} size={14} color={c.surface} />
            <Text style={[styles.actionText, { color: c.surface }]}>{selectedZone.action}</Text>
            <Feather name="chevron-right" size={14} color={c.surface} />
          </Pressable>
        </Animated.View>
      ) : (
        <Text style={[styles.hint, { color: c.tertiary }]}>{defaultLine}</Text>
      )}
    </View>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Zone node — a glowing tappable marker over the body.
// ──────────────────────────────────────────────────────────────────────────
function ZoneNode({
  left,
  top,
  color,
  vitality,
  attention,
  selected,
  pulse,
  reduce,
  label,
  onPress,
}: {
  left: number;
  top: number;
  color: string;
  vitality: number;
  attention: boolean;
  selected: boolean;
  pulse: ReturnType<typeof useSharedValue<number>>;
  reduce: boolean;
  label: string;
  onPress: () => void;
}) {
  const haloSize = 16 + vitality * 16;
  const ringStyle = useAnimatedStyle(() => {
    if (reduce || !attention) {
      return { transform: [{ scale: 1 }], opacity: attention ? 0.4 : 0 };
    }
    return {
      transform: [{ scale: interpolate(pulse.value, [0, 1], [0.9, 2.1]) }],
      opacity: interpolate(pulse.value, [0, 1], [0.5, 0]),
    };
  });

  return (
    <Pressable
      onPress={onPress}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={`${label} — Zone öffnen`}
      style={{
        position: "absolute",
        left: left - 22,
        top: top - 22,
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* Pulsing attention ring */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            width: 20,
            height: 20,
            borderRadius: 10,
            borderWidth: 2,
            borderColor: color,
          },
          ringStyle,
        ]}
      />
      {/* Selection ring */}
      {selected ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            width: 26,
            height: 26,
            borderRadius: 13,
            borderWidth: 1.5,
            borderColor: color,
            opacity: 0.9,
          }}
        />
      ) : null}
      {/* Vitality halo — size + opacity scale with this pillar's score */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          width: haloSize,
          height: haloSize,
          borderRadius: haloSize / 2,
          backgroundColor: color,
          opacity: 0.1 + vitality * 0.18,
        }}
      />
      {/* Core dot + halo */}
      <View
        pointerEvents="none"
        style={{
          width: 14,
          height: 14,
          borderRadius: 7,
          backgroundColor: "rgba(255,255,255,0.55)",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: 9,
            height: 9,
            borderRadius: 4.5,
            backgroundColor: color,
          }}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    alignItems: "center",
  },
  callout: {
    width: "100%",
    marginTop: 18,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
  },
  calloutHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  calloutTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  calloutLabel: { fontFamily: "Inter_700Bold", fontSize: 15 },
  statePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stateText: { fontFamily: "Inter_500Medium", fontSize: 10 },
  calloutScore: { fontFamily: "Inter_600SemiBold", fontSize: 12, marginLeft: "auto" },
  calloutBody: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19 },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    paddingVertical: 11,
  },
  actionText: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  hint: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 16,
    paddingHorizontal: 12,
  },
});
