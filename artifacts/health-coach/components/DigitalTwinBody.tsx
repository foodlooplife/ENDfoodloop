// FoodLoop — Digital Twin Body (Zwilling tab centerpiece).
//
// A premium, REALISTIC translucent-blue human body rendered as a medical
// hologram. The body sits cleanly on the app's light surface (no dark stage),
// front-facing, DATA-DRIVEN (height / weight / body-fat / gender), with a calm
// breathing motion and a subtle sway. It only VISUALIZES the Biological Score;
// it NEVER recomputes it.
//
// Adapts to state: a score-driven core glow, per-pillar vitality halos, four
// tappable anatomical zones (Mind = head, Recover = chest, Fuel = abdomen,
// Move = legs), the limiting pillar accented in orange, and an overload warning
// glow. Tapping a zone reveals a callout (state + influence + deep-link).
//
// SCOPED COLOR OVERRIDE: the rest of FoodLoop is strictly monochrome. The blue
// medical-hologram look is approved for THIS twin body only — the accent tokens
// live locally in this file and must NEVER reach colors.ts.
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
import type { Gender, PillarKey } from "@/lib/types";
import { tapFeedback } from "./ui";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// Realistic translucent-blue hologram bodies (transparent background) — the
// twin adapts to the user's gender.
const MALE_IMG = require("../assets/images/twin/body-holo-male.png");
const FEMALE_IMG = require("../assets/images/twin/body-holo-female.png");

// Matches the generated PNGs (896×1280) — the body fills the frame head-to-toe.
const IMG_ASPECT = 896 / 1280;

// ──────────────────────────────────────────────────────────────────────────
// Scoped color tokens (approved blue medical look — keep OUT of colors.ts).
// ──────────────────────────────────────────────────────────────────────────
const TWIN = {
  blue: "#5BA8FF",
  core: "#BFE2FF",
  // FoodLoop-orange — limiting-pillar accent (used sparingly).
  orange: "#FF7A30",
  // Hot warm tone — overload warning only.
  warn: "#FF5A4D",
} as const;

// Zone node anchors as a fraction of the figure box (the generated body fills
// the frame at 3:4, so these map directly onto the front-facing anatomy).
const ZONE_POS: Record<PillarKey, { x: number; y: number }> = {
  mind: { x: 0.5, y: 0.1 }, // head
  recover: { x: 0.5, y: 0.27 }, // chest / heart
  fuel: { x: 0.5, y: 0.4 }, // abdomen / gut
  move: { x: 0.5, y: 0.63 }, // thighs / legs
};

const ZONE_ICON: Record<PillarKey, keyof typeof Feather.glyphMap> = {
  mind: "zap",
  recover: "moon",
  fuel: "coffee",
  move: "activity",
};

const ORDERED: PillarKey[] = ["recover", "move", "fuel", "mind"];

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export interface TwinBodyParams {
  heightCm: number | null;
  weightKg: number | null;
  bodyFatPct: number | null;
  gender: Gender;
}

// Honest, subtle data-driven proportions: height drives the vertical scale,
// BMI + body-fat drive the horizontal width. Clamped so the figure always
// reads as a believable body (never grotesque). Missing data → neutral (1.0).
function computeBodyScale(body?: TwinBodyParams): { sx: number; sy: number } {
  if (!body) return { sx: 1, sy: 1 };
  const { heightCm, weightKg, bodyFatPct } = body;

  let sy = 1;
  if (heightCm && heightCm > 120 && heightCm < 230) {
    sy = clamp(1 + ((heightCm - 172) / 172) * 0.85, 0.94, 1.08);
  }

  let widthAcc = 0;
  let n = 0;
  if (heightCm && weightKg && heightCm > 120) {
    const m = heightCm / 100;
    const bmi = weightKg / (m * m);
    widthAcc += (bmi - 22) / 22;
    n++;
  }
  if (bodyFatPct != null && bodyFatPct > 3 && bodyFatPct < 60) {
    widthAcc += (bodyFatPct - 20) / 40;
    n++;
  }
  const sx = n > 0 ? clamp(1 + (widthAcc / n) * 0.55, 0.92, 1.15) : 1;

  return { sx, sy };
}

function pickBodyImage(gender?: Gender) {
  return gender === "weiblich" ? FEMALE_IMG : MALE_IMG;
}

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
  /** User body data — drives the silhouette proportions + gender. */
  body?: TwinBodyParams;
}

export function DigitalTwinBody({
  score,
  pillarScores,
  limitingPillar,
  warning,
  zones,
  body,
}: DigitalTwinBodyProps) {
  const c = useColors();
  const reduce = useReducedMotion();
  const { height, width } = useWindowDimensions();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const coreId = `twinCore-${uid}`;
  const feetId = `twinFeet-${uid}`;

  const [selected, setSelected] = useState<PillarKey | null>(null);

  // Figure size: derive from height, then CLAMP to the available width so the
  // body is always fully visible and centered (no off-screen overflow).
  const availW = Math.min(width - 48, 340);
  let FIG_H = Math.round(clamp(height * 0.46, 320, 460));
  let FIG_W = Math.round(FIG_H * IMG_ASPECT);
  if (FIG_W > availW) {
    FIG_W = Math.round(availW);
    FIG_H = Math.round(FIG_W / IMG_ASPECT);
  }
  const STAGE_H = FIG_H + 48;

  // Orbit-node touch geometry scales with the figure.
  const NODE_BOX = Math.round(clamp(FIG_H * 0.15, 34, 44));
  const NODE_SLOP = 6;

  const bodyImg = pickBodyImage(body?.gender);
  const { sx, sy } = useMemo(() => computeBodyScale(body), [body]);

  // Score → core-glow strength (calm vitality; higher score = brighter core).
  const clamped = clamp(score, 0, 100);
  const coreOpacity = 0.22 + (clamped / 100) * 0.34; // 0.22 → 0.56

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

  // ── Subtle sway (a slow weight-shift → gentle 3-4 view) ───────────────────
  const sway = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      sway.value = 0.5;
      return;
    }
    sway.value = withRepeat(
      withTiming(1, { duration: 4600, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(sway);
  }, [reduce, sway]);

  // ── Core-glow pulse (gentle breathing of the inner light) ─────────────────
  const corePulse = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      corePulse.value = 0.7;
      return;
    }
    corePulse.value = withRepeat(
      withTiming(1, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(corePulse);
  }, [reduce, corePulse]);
  const coreProps = useAnimatedProps(() => ({
    opacity: interpolate(corePulse.value, [0, 1], [coreOpacity * 0.68, coreOpacity]),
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
      ? 0.28
      : interpolate(scan.value, [0, 0.06, 0.94, 1], [0, 0.5, 0.5, 0]),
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

  // Body + HUD share one transform (breathing + sway + data scale) so the
  // tappable zones stay glued to the anatomy as the figure moves.
  const bodyStyle = useAnimatedStyle(() => {
    const b = reduce ? 1 : interpolate(breathe.value, [0, 1], [1, 1.015]);
    const swayDeg = reduce ? 0 : interpolate(sway.value, [0, 1], [-3, 3]);
    return {
      transform: [
        { perspective: 1000 },
        { rotateY: `${swayDeg}deg` },
        { scaleX: sx * b },
        { scaleY: sy * b },
      ],
    };
  });

  const selectedZone = selected ? zones[selected] : null;

  const defaultLine = useMemo(() => {
    const z = zones[limitingPillar];
    return `${z.label} ist gerade dein schwächstes Glied (${Math.round(
      z.score,
    )}/100). Tippe auf eine Körperzone für Details.`;
  }, [zones, limitingPillar]);

  const warmFeet = warning;

  return (
    <View style={styles.wrap}>
      {/* ── Clean light stage: the body is the hero, centered ── */}
      <View style={[styles.stage, { height: STAGE_H }]}>
        <View style={{ width: FIG_W, height: FIG_H }}>
          {/* Soft glow behind the body (core + feet contact) */}
          <Svg
            width={FIG_W}
            height={FIG_H}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <RadialGradient id={coreId} cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor={TWIN.core} stopOpacity={0.85} />
                <Stop offset="45%" stopColor={TWIN.blue} stopOpacity={0.4} />
                <Stop offset="100%" stopColor={TWIN.blue} stopOpacity={0} />
              </RadialGradient>
              <RadialGradient id={feetId} cx="50%" cy="50%" r="50%">
                <Stop
                  offset="0%"
                  stopColor={warmFeet ? TWIN.warn : TWIN.blue}
                  stopOpacity={0.34}
                />
                <Stop
                  offset="100%"
                  stopColor={warmFeet ? TWIN.warn : TWIN.blue}
                  stopOpacity={0}
                />
              </RadialGradient>
            </Defs>

            {/* Core glow behind the chest — score-driven */}
            <AnimatedCircle
              cx={FIG_W / 2}
              cy={FIG_H * 0.33}
              r={FIG_W * 0.46}
              fill={`url(#${coreId})`}
              animatedProps={coreProps}
            />

            {/* Feet contact glow */}
            <Ellipse
              cx={FIG_W / 2}
              cy={FIG_H * 0.985}
              rx={FIG_W * 0.3}
              ry={FIG_H * 0.03}
              fill={`url(#${feetId})`}
            />
          </Svg>

          {/* Body + HUD (shared breathing + sway + data scale) */}
          <Animated.View style={[StyleSheet.absoluteFill, bodyStyle]} pointerEvents="box-none">
            <Image
              source={bodyImg}
              style={{ width: FIG_W, height: FIG_H }}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />

            {/* Scan line sweep */}
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: "absolute",
                  left: FIG_W * 0.14,
                  width: FIG_W * 0.72,
                  height: 2,
                },
                scanStyle,
              ]}
            >
              <LinearGradient
                colors={["transparent", "rgba(91,168,255,0.85)", "transparent"]}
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
              const vitality = clamp((pillarScores[pk] ?? 0) / 100, 0, 1);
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

        {/* Top-corner live tag (medical-HUD touch) */}
        <View
          style={[styles.liveTag, { backgroundColor: c.surface, borderColor: c.border }]}
          pointerEvents="none"
        >
          <View style={styles.liveDot} />
          <Text style={[styles.liveText, { color: c.secondary }]}>LIVE</Text>
        </View>
      </View>

      {/* ── Callout / interpretation (clearly under the body) ── */}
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
          opacity: 0.16 + vitality * 0.22,
        }}
      />
      {/* Core dot + halo */}
      <View
        pointerEvents="none"
        style={{
          width: 14,
          height: 14,
          borderRadius: 7,
          backgroundColor: "rgba(255,255,255,0.92)",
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
  // Clean transparent stage — body centered on the app's light surface.
  stage: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  liveTag: {
    position: "absolute",
    top: 4,
    right: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: TWIN.blue,
  },
  liveText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 9,
    letterSpacing: 1.2,
  },
  callout: {
    width: "100%",
    marginTop: 16,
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
