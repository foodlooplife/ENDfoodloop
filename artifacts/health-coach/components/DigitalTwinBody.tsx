// FoodLoop — Digital Twin Body (Zwilling tab centerpiece).
//
// A premium, REALISTIC translucent-blue human body rendered as a medical
// hologram on a dark radial-blue stage — matching the user's reference image
// (photoreal anatomical body, glowing core, inner particle/star field, glowing
// feet, serene face). Front-facing, DATA-DRIVEN (height / weight / body-fat /
// gender), with a calm breathing motion and a subtle 3-4 sway. It only
// VISUALIZES the Biological Score; it NEVER recomputes it.
//
// Adapts to state: a score-driven core glow, per-pillar vitality halos, four
// tappable anatomical zones (Mind = head, Recover = chest, Fuel = abdomen,
// Move = legs), the limiting pillar accented in orange, and an overload warning
// pulse. Tapping a zone reveals a callout (state + influence + deep-link).
//
// SCOPED COLOR OVERRIDE: the rest of FoodLoop is strictly monochrome. The blue
// medical-hologram look + dark stage are approved for THIS twin screen only —
// the accent tokens live locally in this file and must NEVER reach colors.ts.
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
import Svg, {
  Circle,
  Defs,
  Ellipse,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import type { Gender, PillarKey } from "@/lib/types";
import { tapFeedback } from "./ui";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// Realistic translucent-blue hologram bodies (transparent background) — the
// twin adapts to the user's gender. Generated to match the reference look.
const MALE_IMG = require("../assets/images/twin/body-holo-male.png");
const FEMALE_IMG = require("../assets/images/twin/body-holo-female.png");

// Generated at 3:4 — the body fills the frame head-to-toe with even margins.
const IMG_ASPECT = 3 / 4;

// ──────────────────────────────────────────────────────────────────────────
// Scoped color tokens (approved blue medical look — keep OUT of colors.ts).
// ──────────────────────────────────────────────────────────────────────────
const TWIN = {
  // Dark radial stage (deep navy → blue → luminous core).
  deep: "#070F1F",
  mid: "#123056",
  glow: "#2A6AB0",
  // Hologram accents.
  blue: "#5BA8FF",
  core: "#BFE2FF",
  // FoodLoop-orange — limiting-pillar accent (used sparingly).
  orange: "#FF7A30",
  // Hot warm tone — overload warning only (matches reference's hot zones).
  warn: "#FF5A4D",
  // Cool foot scan-pad.
  feet: "#6FB6FF",
} as const;

// Particle / starfield tint (kept separate so the token map stays literal).
const PARTICLE_TINT = "rgba(180,216,255,1)";

// Zone node anchors as a fraction of the figure box (the generated body fills
// the frame, so these map directly onto the anatomy of the front-facing figure).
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

// Tiny seeded RNG so the starfield is stable across renders/reloads.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Particle {
  x: number;
  y: number;
  r: number;
  o: number;
}

function makeParticles(w: number, h: number, n = 46): Particle[] {
  const rng = mulberry32(0x9e3779b1);
  const out: Particle[] = [];
  for (let i = 0; i < n; i++) {
    out.push({
      x: rng() * w,
      y: rng() * h,
      r: 0.6 + rng() * 1.9,
      o: 0.1 + rng() * 0.4,
    });
  }
  return out;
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
    sy = clamp(1 + ((heightCm - 172) / 172) * 0.85, 0.92, 1.1);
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
  const sx = n > 0 ? clamp(1 + (widthAcc / n) * 0.6, 0.9, 1.18) : 1;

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
  const { height } = useWindowDimensions();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const bgId = `twinBg-${uid}`;
  const coreId = `twinCore-${uid}`;
  const feetId = `twinFeet-${uid}`;

  const [selected, setSelected] = useState<PillarKey | null>(null);
  const [stageW, setStageW] = useState(0);

  // Figure is the hero — tall and prominent, but always fully visible.
  const FIG_H = Math.round(clamp(height * 0.42, 300, 430));
  const FIG_W = Math.round(FIG_H * IMG_ASPECT);
  const STAGE_H = FIG_H + 64;
  const bodyTop = Math.round((STAGE_H - FIG_H) / 2);

  // Orbit-node touch geometry scales with the figure so adjacent zones don't
  // overlap into ambiguous hit areas.
  const NODE_BOX = Math.round(clamp(FIG_H * 0.15, 34, 44));
  const NODE_SLOP = 6;

  const bodyImg = pickBodyImage(body?.gender);
  const { sx, sy } = useMemo(() => computeBodyScale(body), [body]);

  const particles = useMemo(
    () => (stageW > 0 ? makeParticles(stageW, STAGE_H) : []),
    [stageW, STAGE_H],
  );

  // Score → core-glow strength (calm vitality; higher score = brighter core).
  const clamped = clamp(score, 0, 100);
  const coreOpacity = 0.28 + (clamped / 100) * 0.42; // 0.28 → 0.70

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
      ? 0.3
      : interpolate(scan.value, [0, 0.06, 0.94, 1], [0, 0.6, 0.6, 0]),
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
    const swayDeg = reduce ? 0 : interpolate(sway.value, [0, 1], [-4.5, 4.5]);
    return {
      transform: [
        { perspective: 1200 },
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
      {/* ── Dark hologram stage: bg · particles · body · HUD ── */}
      <View
        style={[styles.stage, { height: STAGE_H }]}
        onLayout={(e) => setStageW(Math.round(e.nativeEvent.layout.width))}
      >
        {stageW > 0 ? (
          <>
            {/* Background: radial-blue gradient · starfield · core glow · feet */}
            <Svg
              width={stageW}
              height={STAGE_H}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            >
              <Defs>
                <RadialGradient id={bgId} cx="50%" cy="38%" r="82%">
                  <Stop offset="0%" stopColor={TWIN.glow} stopOpacity={1} />
                  <Stop offset="46%" stopColor={TWIN.mid} stopOpacity={1} />
                  <Stop offset="100%" stopColor={TWIN.deep} stopOpacity={1} />
                </RadialGradient>
                <RadialGradient id={coreId} cx="50%" cy="50%" r="50%">
                  <Stop offset="0%" stopColor={TWIN.core} stopOpacity={0.95} />
                  <Stop offset="55%" stopColor={TWIN.blue} stopOpacity={0.3} />
                  <Stop offset="100%" stopColor={TWIN.blue} stopOpacity={0} />
                </RadialGradient>
                <RadialGradient id={feetId} cx="50%" cy="50%" r="50%">
                  <Stop
                    offset="0%"
                    stopColor={warmFeet ? TWIN.warn : TWIN.feet}
                    stopOpacity={0.6}
                  />
                  <Stop
                    offset="100%"
                    stopColor={warmFeet ? TWIN.warn : TWIN.feet}
                    stopOpacity={0}
                  />
                </RadialGradient>
              </Defs>

              <Rect x={0} y={0} width={stageW} height={STAGE_H} fill={`url(#${bgId})`} />

              {/* Starfield */}
              {particles.map((p, i) => (
                <Circle
                  key={i}
                  cx={p.x}
                  cy={p.y}
                  r={p.r}
                  fill={PARTICLE_TINT}
                  opacity={p.o}
                />
              ))}

              {/* Core glow behind the chest / abdomen — score-driven */}
              <AnimatedCircle
                cx={stageW / 2}
                cy={bodyTop + FIG_H * 0.33}
                r={FIG_W * 0.5}
                fill={`url(#${coreId})`}
                animatedProps={coreProps}
              />

              {/* Glowing feet scan-pad */}
              <Ellipse
                cx={stageW / 2}
                cy={bodyTop + FIG_H * 0.985}
                rx={FIG_W * 0.34}
                ry={FIG_H * 0.035}
                fill={`url(#${feetId})`}
              />
            </Svg>

            {/* Body + HUD (shared breathing + sway + data scale) */}
            <View
              style={{
                position: "absolute",
                width: FIG_W,
                height: FIG_H,
                left: (stageW - FIG_W) / 2,
                top: bodyTop,
              }}
            >
              <Animated.View style={[StyleSheet.absoluteFill, bodyStyle]} pointerEvents="box-none">
                <Image
                  source={bodyImg}
                  style={StyleSheet.absoluteFill}
                  resizeMode="contain"
                  accessibilityIgnoresInvertColors
                />

                {/* Scan line sweep */}
                <Animated.View
                  pointerEvents="none"
                  style={[
                    { position: "absolute", left: FIG_W * 0.12, width: FIG_W * 0.76, height: 2 },
                    scanStyle,
                  ]}
                >
                  <LinearGradient
                    colors={["transparent", "rgba(150,205,255,0.95)", "transparent"]}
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
            <View style={styles.liveTag} pointerEvents="none">
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          </>
        ) : null}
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
          opacity: 0.14 + vitality * 0.2,
        }}
      />
      {/* Core dot + halo */}
      <View
        pointerEvents="none"
        style={{
          width: 14,
          height: 14,
          borderRadius: 7,
          backgroundColor: "rgba(255,255,255,0.7)",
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
  // Full-width dark hologram panel — the body is the clear hero.
  stage: {
    width: "100%",
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: TWIN.deep,
    alignItems: "center",
    justifyContent: "center",
  },
  liveTag: {
    position: "absolute",
    top: 14,
    right: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(180,216,255,0.35)",
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#7FD0FF",
  },
  liveText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 9,
    letterSpacing: 1.2,
    color: "rgba(214,234,255,0.95)",
  },
  callout: {
    width: "100%",
    marginTop: 24,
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
