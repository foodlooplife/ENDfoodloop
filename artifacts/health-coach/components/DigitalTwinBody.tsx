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
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  FadeIn,
  interpolate,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import type { PillarKey } from "@/lib/types";
import { tapFeedback } from "./ui";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const FRONT_IMG = require("../assets/images/twin/body-front.png");
const BACK_IMG = require("../assets/images/twin/body-back.png");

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

  // The body is the centered hero of this screen — sized to fill its own
  // showcase zone while staying fully visible (never cut off) on every iPhone.
  const FIG_H = Math.max(220, Math.min(Math.round(height * 0.3), 300));
  const FIG_W = Math.round((FIG_H * 768) / 1408);
  // Aura kept tight to the body so its glow never washes the figure out.
  const AURA_W = Math.round(FIG_W * 1.7);
  const AURA_H = Math.round(FIG_H * 1.06);
  // Dedicated, vertically-centered showcase height so nothing crowds the body.
  const SHOWCASE_H = Math.max(420, FIG_H + 120);
  // Orbit-node touch geometry scales with the figure so adjacent zones don't
  // overlap into ambiguous hit areas and the topmost node never spills out.
  const NODE_BOX = Math.round(Math.max(32, Math.min(FIG_H * 0.16, 40)));
  const NODE_SLOP = 6;

  const [selected, setSelected] = useState<PillarKey | null>(null);

  // Score → aura strength (calm vitality glow; higher score = brighter). Kept
  // soft so the realistic body always reads clearly over it.
  const clamped = Math.max(0, Math.min(100, score));
  const auraOpacity = 0.08 + (clamped / 100) * 0.16; // 0.08 → 0.24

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

  // ── Elegant drag-to-rotate turntable (front ⇄ back, snaps on release) ──────
  const yaw = useSharedValue(0);
  const startYaw = useSharedValue(0);
  const [frontActive, setFrontActive] = useState(true);

  const rotate = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-14, 14])
    .onStart(() => {
      "worklet";
      startYaw.value = yaw.value;
      runOnJS(setFrontActive)(false);
      runOnJS(setSelected)(null);
    })
    .onUpdate((e) => {
      "worklet";
      // Controlled, in-place gain — a small horizontal swipe is enough to turn
      // the body, but it never feels twitchy. The body pivots on its own axis.
      yaw.value = startYaw.value + e.translationX * 0.6;
    })
    .onEnd((e) => {
      "worklet";
      const projected = yaw.value + e.velocityX * 0.06;
      const snapped = Math.round(projected / 180) * 180;
      const isFront = (((snapped % 360) + 360) % 360) === 0;
      // Re-enable the (front-only) HUD hit areas ONLY once the snap settles, so
      // invisible nodes can't be tapped mid-return.
      yaw.value = withTiming(
        snapped,
        { duration: 380, easing: Easing.out(Easing.cubic) },
        (finished) => {
          "worklet";
          if (finished && isFront) {
            runOnJS(setFrontActive)(true);
          }
        },
      );
    });

  // Rotation transform (+ breathing) and a crossfade between the two faceless
  // frames so the turn reads as a real 3D body, not a flat flip.
  const rotateStyle = useAnimatedStyle(() => ({
    transform: [
      // Large perspective = a calm, in-place turntable (no wide orbit / camera
      // swing); the body rotates around its own centred vertical axis.
      { perspective: 1400 },
      { rotateY: `${yaw.value}deg` },
      { scale: reduce ? 1 : interpolate(breathe.value, [0, 1], [1, 1.014]) },
    ],
  }));
  const frontImgStyle = useAnimatedStyle(() => {
    const a = ((yaw.value % 360) + 360) % 360;
    return {
      opacity: interpolate(
        a,
        [0, 70, 110, 250, 290, 360],
        [1, 1, 0, 0, 1, 1],
        Extrapolation.CLAMP,
      ),
    };
  });
  const backImgStyle = useAnimatedStyle(() => {
    const a = ((yaw.value % 360) + 360) % 360;
    return {
      opacity: interpolate(
        a,
        [0, 70, 110, 250, 290, 360],
        [0, 0, 1, 1, 0, 0],
        Extrapolation.CLAMP,
      ),
    };
  });
  // The front-anchored HUD (scan + zone nodes) only makes sense facing front —
  // fade it out as soon as the body turns.
  const hudStyle = useAnimatedStyle(() => {
    const a = ((yaw.value % 360) + 360) % 360;
    return {
      opacity: interpolate(a, [0, 22, 338, 360], [1, 0, 0, 1], Extrapolation.CLAMP),
    };
  });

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
      {/* ── Body showcase zone: centered hero, own space, nothing overlaps ── */}
      <View style={[styles.showcase, { minHeight: SHOWCASE_H }]}>
      {/* Stage: aura · rotating body · scan · zones */}
      <GestureDetector gesture={rotate}>
        <View style={[styles.stage, { width: FIG_W, height: FIG_H }]}>
          {/* Aura behind the body (soft — never overlaps the figure) */}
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

          {/* Rotating body — two faceless frames crossfaded at the edges */}
          <Animated.View style={[StyleSheet.absoluteFill, rotateStyle]} pointerEvents="none">
            <Animated.Image
              source={BACK_IMG}
              style={[StyleSheet.absoluteFill, backImgStyle]}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
            <Animated.Image
              source={FRONT_IMG}
              style={[StyleSheet.absoluteFill, frontImgStyle]}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
          </Animated.View>

          {/* Front-anchored HUD: scan + tappable zones (fades out on rotate) */}
          <Animated.View
            style={[StyleSheet.absoluteFill, hudStyle]}
            pointerEvents={frontActive ? "box-none" : "none"}
          >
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
              // Per-zone vitality — stronger pillar = brighter, larger glow.
              const vitality = Math.max(0, Math.min(1, (pillarScores[pk] ?? 0) / 100));
              return (
                <ZoneNode
                  key={pk}
                  left={pos.x * FIG_W}
                  top={pos.y * FIG_H}
                  size={NODE_BOX}
                  slop={NODE_SLOP}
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
          </Animated.View>
        </View>
      </GestureDetector>

      {/* Subtle rotate affordance, directly under the centered body */}
      <Text style={[styles.rotateHint, { color: c.tertiary }]}>
        ↔  Wischen zum Drehen
      </Text>
      </View>

      {/* ── Callout / interpretation (extra space, clearly under the body) ── */}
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
  size,
  slop,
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
  size: number;
  slop: number;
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
      hitSlop={slop}
      accessibilityRole="button"
      accessibilityLabel={`${label} — Zone öffnen`}
      style={{
        position: "absolute",
        left: left - size / 2,
        top: top - size / 2,
        width: size,
        height: size,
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
  // Dedicated, vertically + horizontally centered zone so the figure is the
  // clear hero and nothing crowds or overlaps it.
  showcase: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  // Body stays centered on its own axis.
  stage: {
    alignSelf: "center",
  },
  rotateHint: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    letterSpacing: 0.2,
    marginTop: 16,
    textAlign: "center",
  },
  callout: {
    width: "100%",
    marginTop: 28,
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
    marginTop: 24,
    paddingHorizontal: 12,
  },
});
