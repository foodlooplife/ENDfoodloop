// FoodLoop — Digital Twin Body.
//
// A REALISTIC translucent-blue human body shown 1:1 from the reference render
// (assets/images/twin/body-real.jpg) inside a dark "scan-chamber" panel — the
// deep-navy glow is part of the body image itself, so the figure reads exactly
// like a real medical hologram. It only VISUALIZES the Biological Score; it
// NEVER recomputes it.
//
// This is also the lightweight FALLBACK for <DigitalTwinBody3D> (the WebGL mesh).
// When GL is unavailable it renders this figure instead, so the screen never
// breaks. The four pillar readouts live in <PillarInfluenceCards> BELOW the
// body — they are NOT part of this component.
//
// MOTION: the body breathes gently and a medical scan line sweeps over it. Drag
// horizontally to TILT it (clamped parallax that springs back) — there is no
// mirrored "back" frame because the figure has a real front (face / chest), so a
// mirror would read wrong. A "drehen" hint fades on the first gesture.
//
// SCOPED COLOR OVERRIDE: the rest of FoodLoop is strictly monochrome. The blue
// medical-hologram look + the dark scan-chamber navy are approved for THIS twin
// body only — the accent tokens live locally in this file and must NEVER reach
// constants/colors.ts. The chrome around the panel (cards/labels) stays
// monochrome via useColors.
//
// Motion is Reanimated + react-native-svg + gradient only (no GL/Three.js), so
// it renders reliably on web, Expo Go, and device builds. Reduced-motion snaps
// ambient animation static. SVG Defs IDs are instance-unique via useId.

import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useId, useMemo, useRef } from "react";
import {
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from "react-native-svg";

import type { Gender } from "@/lib/types";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// The realistic translucent-blue body render (deep-navy scan-chamber baked in).
const BODY_IMG = require("../assets/images/twin/body-real.jpg");

// Matches the reference render (509×744) — the body sits centred in the frame.
const IMG_ASPECT = 509 / 744;

// ──────────────────────────────────────────────────────────────────────────
// Scoped color tokens (approved blue medical look — keep OUT of colors.ts).
// ──────────────────────────────────────────────────────────────────────────
const TWIN = {
  blue: "#5BA8FF",
  core: "#BFE2FF",
  // Deep navy that matches the body image's own corners — the panel blends
  // seamlessly into the render so there is no visible seam.
  stage: "#0A1733",
  // Hot warm tone — overload warning only.
  warn: "#FF5A4D",
} as const;

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export interface TwinBodyParams {
  heightCm: number | null;
  weightKg: number | null;
  bodyFatPct: number | null;
  muscleMassKg?: number | null;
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

export interface DigitalTwinBodyProps {
  score: number;
  warning: boolean;
  /** User body data — drives the silhouette proportions. */
  body?: TwinBodyParams;
  /**
   * Called when the user taps a body region (no drag). Receives a zone key:
   * "head" | "chest" | "torso" | "hips" | "legs"
   */
  onZoneTap?: (zone: string) => void;
}

export function DigitalTwinBody({ score, warning, body, onZoneTap }: DigitalTwinBodyProps) {
  const reduce = useReducedMotion();
  const { width } = useWindowDimensions();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const coreId = `twinCore-${uid}`;
  const feetId = `twinFeet-${uid}`;

  // Full-width scan-chamber panel; height follows the render's aspect so the
  // whole body shows with its natural margins (no crop, no seam).
  const PANEL_W = Math.round(clamp(Math.min(width - 32, 380), 280, 380));
  const PANEL_H = Math.round(PANEL_W / IMG_ASPECT);

  const { sx, sy } = useMemo(() => computeBodyScale(body), [body]);

  // Score → chest core-glow strength (calm vitality; higher score = brighter).
  const clamped = clamp(score, 0, 100);
  const coreOpacity = 0.18 + (clamped / 100) * 0.3; // 0.18 → 0.48

  // Keep onZoneTap stable across renders.
  const onZoneTapRef = useRef(onZoneTap);
  useEffect(() => { onZoneTapRef.current = onZoneTap; }, [onZoneTap]);

  // ── Tilt (drag to turn — clamped parallax, springs back on release) ────────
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
      const next = startYaw.value + e.translationX * 0.32;
      yaw.value = Math.max(-16, Math.min(16, next));
    })
    .onEnd(() => {
      "worklet";
      yaw.value = withTiming(0, {
        duration: 720,
        easing: Easing.out(Easing.cubic),
      });
    });

  // Tap gesture — classifies Y into a body zone and calls back.
  const tap = Gesture.Tap()
    .runOnJS(true)
    .maxDuration(300)
    .onEnd((e, success) => {
      if (!success || !onZoneTapRef.current) return;
      const relY = e.y / PANEL_H;
      const zone =
        relY < 0.15 ? "head" :
        relY < 0.36 ? "chest" :
        relY < 0.60 ? "torso" :
        relY < 0.80 ? "hips" : "legs";
      onZoneTapRef.current(zone);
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
  const scanTop = PANEL_H * 0.08;
  const scanBottom = PANEL_H * 0.92;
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

  // ── Figure transform: tilt (user yaw) + breathing + data proportions ──────
  // A small overscan (1.06) keeps the image covering the panel under tilt and
  // any sub-1.0 data scale. The effective scale is floored at 1.0 per axis so
  // that even the slimmest profile can never reveal a seam under tilt.
  const figureStyle = useAnimatedStyle(() => {
    const b = reduce ? 1 : interpolate(breathe.value, [0, 1], [1, 1.012]);
    return {
      transform: [
        { perspective: 1100 },
        { rotateY: `${yaw.value}deg` },
        { scaleX: Math.max(1.05, 1.06 * sx * b) },
        { scaleY: Math.max(1.0, 1.06 * sy * b) },
      ],
    };
  });

  const scanStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(scan.value, [0, 1], [scanTop, scanBottom]) }],
    opacity: reduce
      ? 0.32
      : interpolate(scan.value, [0, 0.06, 0.94, 1], [0, 0.55, 0.55, 0]),
  }));

  const hintStyle = useAnimatedStyle(() => ({ opacity: hintOpacity.value }));

  return (
    <View style={styles.wrap}>
      <GestureDetector gesture={Gesture.Exclusive(tap, pan)}>
        <View
          style={[
            styles.stage,
            { width: PANEL_W, height: PANEL_H, backgroundColor: TWIN.stage },
          ]}
        >
          {/* The realistic body render — tilts + breathes (overscan-covered) */}
          <Animated.View style={[StyleSheet.absoluteFill, figureStyle]} pointerEvents="none">
            <Animated.Image
              source={BODY_IMG}
              style={{ width: "100%", height: "100%" }}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
              accessibilityLabel="Digitaler Zwilling — dein Körper"
            />
          </Animated.View>

          {/* Score / warning glow overlays */}
          <Svg
            width={PANEL_W}
            height={PANEL_H}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <RadialGradient id={coreId} cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor={TWIN.core} stopOpacity={0.9} />
                <Stop offset="55%" stopColor={TWIN.blue} stopOpacity={0.35} />
                <Stop offset="100%" stopColor={TWIN.blue} stopOpacity={0} />
              </RadialGradient>
              <RadialGradient id={feetId} cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor={TWIN.warn} stopOpacity={0.5} />
                <Stop offset="100%" stopColor={TWIN.warn} stopOpacity={0} />
              </RadialGradient>
            </Defs>

            {/* Chest core glow — score-driven vitality */}
            <AnimatedCircle
              cx={PANEL_W / 2}
              cy={PANEL_H * 0.34}
              r={PANEL_W * 0.34}
              fill={`url(#${coreId})`}
              animatedProps={coreProps}
            />

            {/* Feet warn glow — only on overload */}
            {warning ? (
              <Ellipse
                cx={PANEL_W / 2}
                cy={PANEL_H * 0.95}
                rx={PANEL_W * 0.26}
                ry={PANEL_H * 0.03}
                fill={`url(#${feetId})`}
              />
            ) : null}
          </Svg>

          {/* Medical scan line sweep */}
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: "absolute",
                left: PANEL_W * 0.16,
                width: PANEL_W * 0.68,
                height: 2,
              },
              scanStyle,
            ]}
          >
            <LinearGradient
              colors={["transparent", "rgba(123,196,255,0.9)", "transparent"]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={{ flex: 1, borderRadius: 2 }}
            />
          </Animated.View>

          {/* Subtle bottom grounding gradient — blends the feet into the panel */}
          <LinearGradient
            colors={["transparent", "rgba(5,11,28,0.55)"]}
            start={{ x: 0.5, y: 0.62 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          {/* Top-corner live tag (medical-HUD touch) */}
          <View style={styles.liveTag} pointerEvents="none">
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>

          {/* Drag-to-rotate hint — fades on first gesture */}
          <Animated.View style={[styles.rotateHint, hintStyle]} pointerEvents="none">
            <Feather name="chevron-left" size={11} color={TWIN.blue} />
            <Text style={styles.rotateHintText}>drehen</Text>
            <Feather name="chevron-right" size={11} color={TWIN.blue} />
          </Animated.View>
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    alignItems: "center",
  },
  // Dark scan-chamber panel — the body render fills it edge to edge.
  stage: {
    alignItems: "center",
    justifyContent: "flex-start",
    borderRadius: 28,
    overflow: "hidden",
  },
  liveTag: {
    position: "absolute",
    top: 12,
    left: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.22)",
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
    color: "rgba(255,255,255,0.92)",
  },
  rotateHint: {
    position: "absolute",
    bottom: 12,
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
});
