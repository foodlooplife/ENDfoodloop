// FoodLoop — Digital Twin Body (Zwilling tab centerpiece).
//
// A premium, REALISTIC translucent-blue human body rendered as a medical
// hologram. The body sits cleanly on the app's light surface (no dark stage),
// DATA-DRIVEN (height / weight / body-fat / gender), with a calm breathing
// motion. It only VISUALIZES the Biological Score; it NEVER recomputes it.
//
// ROTATION: drag the body horizontally to turn it a full 360°. Only ONE holo
// frame exists per gender, so the figure renders the SAME image twice — a
// normal FRONT and a mirrored BACK (the body is faceless / symmetric, so the
// mirror reads convincingly as the back). The two crossfade at the edge-on
// moment (~90°/270°) so the flat plane is never seen edge-on. The front-anchored
// scan HUD fades out while rotating. A "drehen" hint fades on the first gesture.
//
// PILLARS OFF THE BODY: the four pillar readouts no longer sit ON the anatomy.
// They live in small influence cards BESIDE the body, each explaining what is
// currently influencing the body and deep-linking into its pillar.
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
import React, { useEffect, useId, useMemo } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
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
  withDecay,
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
  const { width } = useWindowDimensions();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const coreId = `twinCore-${uid}`;
  const feetId = `twinFeet-${uid}`;

  // Side-by-side layout: the rotatable body sits on the LEFT, the pillar
  // influence cards in a column on the RIGHT. Size the body off the available
  // row width so the cards always have room beside it.
  const rowW = Math.min(width - 32, 520);
  const FIG_W = Math.round(clamp(rowW * 0.42, 116, 168));
  const FIG_H = Math.round(FIG_W / IMG_ASPECT);
  const STAGE_H = FIG_H + 30;

  const bodyImg = pickBodyImage(body?.gender);
  const { sx, sy } = useMemo(() => computeBodyScale(body), [body]);

  // Score → core-glow strength (calm vitality; higher score = brighter core).
  const clamped = clamp(score, 0, 100);
  const coreOpacity = 0.22 + (clamped / 100) * 0.34; // 0.22 → 0.56

  // ── Rotation (drag to turn — free momentum, hint fades on first drag) ──────
  const yaw = useSharedValue(0);
  const startYaw = useSharedValue(0);
  const hintOpacity = useSharedValue(1);

  const pan = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-14, 14])
    .onStart(() => {
      "worklet";
      startYaw.value = yaw.value;
      hintOpacity.value = withTiming(0, { duration: 180 });
    })
    .onUpdate((e) => {
      "worklet";
      yaw.value = startYaw.value + e.translationX * 0.55;
    })
    .onEnd((e) => {
      "worklet";
      yaw.value = withDecay({
        velocity: e.velocityX * 0.55,
        deceleration: 0.994,
      });
    });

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

  // ── Figure transform: rotation (user yaw) + breathing + data proportions ──
  const figureStyle = useAnimatedStyle(() => {
    const b = reduce ? 1 : interpolate(breathe.value, [0, 1], [1, 1.015]);
    return {
      transform: [
        { perspective: 1000 },
        { rotateY: `${yaw.value}deg` },
        { scaleX: sx * b },
        { scaleY: sy * b },
      ],
    };
  });

  // Crossfade the front / mirrored-back frames so the edge-on plane is masked.
  const frontImgStyle = useAnimatedStyle(() => {
    const a = ((yaw.value % 360) + 360) % 360;
    return {
      opacity: interpolate(a, [0, 70, 110, 250, 290, 360], [1, 1, 0, 0, 1, 1], Extrapolation.CLAMP),
    };
  });
  const backImgStyle = useAnimatedStyle(() => {
    const a = ((yaw.value % 360) + 360) % 360;
    return {
      opacity: interpolate(a, [0, 70, 110, 250, 290, 360], [0, 0, 1, 1, 0, 0], Extrapolation.CLAMP),
    };
  });

  // Front-anchored scan HUD fades out the moment the body turns away.
  const scanStyle = useAnimatedStyle(() => {
    const a = ((yaw.value % 360) + 360) % 360;
    const facing = interpolate(a, [0, 24, 336, 360], [1, 0, 0, 1], Extrapolation.CLAMP);
    return {
      transform: [{ translateY: interpolate(scan.value, [0, 1], [scanTop, scanBottom]) }],
      opacity:
        facing *
        (reduce ? 0.28 : interpolate(scan.value, [0, 0.06, 0.94, 1], [0, 0.5, 0.5, 0])),
    };
  });

  const hintStyle = useAnimatedStyle(() => ({ opacity: hintOpacity.value }));

  const warmFeet = warning;

  return (
    <View style={styles.wrap}>
      <View style={styles.heroRow}>
        {/* ── LEFT: rotatable holo body ── */}
        <GestureDetector gesture={pan}>
          <View style={[styles.stage, { width: FIG_W, height: STAGE_H }]}>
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

              {/* Rotating body — front + mirrored back, crossfaded at edges */}
              <Animated.View style={[StyleSheet.absoluteFill, figureStyle]} pointerEvents="none">
                <Animated.Image
                  source={bodyImg}
                  style={[
                    StyleSheet.absoluteFill,
                    { width: FIG_W, height: FIG_H, transform: [{ scaleX: -1 }] },
                    backImgStyle,
                  ]}
                  resizeMode="contain"
                  accessibilityIgnoresInvertColors
                />
                <Animated.Image
                  source={bodyImg}
                  style={[StyleSheet.absoluteFill, { width: FIG_W, height: FIG_H }, frontImgStyle]}
                  resizeMode="contain"
                  accessibilityIgnoresInvertColors
                />
              </Animated.View>

              {/* Scan line sweep (front-anchored, fades while rotating) */}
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
            </View>

            {/* Top-corner live tag (medical-HUD touch) */}
            <View
              style={[styles.liveTag, { backgroundColor: c.surface, borderColor: c.border }]}
              pointerEvents="none"
            >
              <View style={styles.liveDot} />
              <Text style={[styles.liveText, { color: c.secondary }]}>LIVE</Text>
            </View>

            {/* Drag-to-rotate hint — fades on first gesture */}
            <Animated.View style={[styles.rotateHint, hintStyle]} pointerEvents="none">
              <Feather name="chevron-left" size={11} color={TWIN.blue} />
              <Text style={styles.rotateHintText}>drehen</Text>
              <Feather name="chevron-right" size={11} color={TWIN.blue} />
            </Animated.View>
          </View>
        </GestureDetector>

        {/* ── RIGHT: pillar influence cards (what's affecting the body now) ── */}
        <View style={styles.cardsCol}>
          <Text style={[styles.cardsEyebrow, { color: c.tertiary }]}>WAS WIRKT GERADE</Text>
          {ORDERED.map((pk, i) => (
            <InfluenceCard
              key={pk}
              zone={zones[pk]}
              score={pillarScores[pk] ?? 0}
              isLimiting={limitingPillar === pk}
              isWarn={warning && limitingPillar === pk}
              reduce={reduce}
              index={i}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Influence card — a small field beside the body explaining one pillar's
// current influence. Monochrome by default; the limiting / overload pillar
// carries a single scoped accent dot + hairline.
// ──────────────────────────────────────────────────────────────────────────
function InfluenceCard({
  zone,
  score,
  isLimiting,
  isWarn,
  reduce,
  index,
}: {
  zone: TwinZoneDetail;
  score: number;
  isLimiting: boolean;
  isWarn: boolean;
  reduce: boolean;
  index: number;
}) {
  const c = useColors();
  const accent = isWarn ? TWIN.warn : isLimiting ? TWIN.orange : null;

  return (
    <Animated.View entering={reduce ? undefined : FadeIn.duration(360).delay(index * 60)}>
      <Pressable
        onPress={() => {
          tapFeedback();
          router.push(zone.route as never);
        }}
        onPressIn={tapFeedback}
        accessibilityRole="button"
        accessibilityLabel={`${zone.label} — ${Math.round(score)} von 100, öffnen`}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: c.surface,
            borderColor: accent ? `${accent}66` : c.border,
            opacity: pressed ? 0.82 : 1,
          },
        ]}
      >
        <View style={styles.cardHead}>
          <View style={[styles.cardIcon, { backgroundColor: c.surfaceSunken }]}>
            <Feather
              name={ZONE_ICON[zone.pillar]}
              size={12}
              color={accent ?? c.secondary}
            />
          </View>
          <Text style={[styles.cardLabel, { color: c.ink }]} numberOfLines={1}>
            {zone.label}
          </Text>
          <Text style={[styles.cardScore, { color: accent ?? c.tertiary }]}>
            {Math.round(score)}
          </Text>
        </View>

        <View style={styles.cardStateRow}>
          {accent ? <View style={[styles.cardDot, { backgroundColor: accent }]} /> : null}
          <Text
            style={[styles.cardState, { color: accent ?? c.secondary }]}
            numberOfLines={1}
          >
            {zone.state}
          </Text>
        </View>

        <Text style={[styles.cardInfluence, { color: c.tertiary }]} numberOfLines={2}>
          {zone.influence}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  // Clean transparent stage — body on the left, drag to rotate.
  stage: {
    alignItems: "center",
    justifyContent: "flex-start",
  },
  liveTag: {
    position: "absolute",
    top: 0,
    left: 0,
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
  rotateHint: {
    position: "absolute",
    bottom: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  rotateHintText: {
    fontFamily: "Inter_500Medium",
    fontSize: 10,
    letterSpacing: 0.6,
    color: TWIN.blue,
  },
  // ── Influence cards column ──
  cardsCol: {
    flex: 1,
    gap: 8,
  },
  cardsEyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 9.5,
    letterSpacing: 1.3,
    marginBottom: 2,
  },
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 5,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  cardIcon: {
    width: 22,
    height: 22,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  cardLabel: {
    flex: 1,
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
  },
  cardScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 14,
  },
  cardStateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  cardDot: { width: 6, height: 6, borderRadius: 3 },
  cardState: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
  },
  cardInfluence: {
    fontFamily: "Inter_400Regular",
    fontSize: 11.5,
    lineHeight: 16,
  },
});
