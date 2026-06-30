// FoodLoop — Digital Twin Hero (Home centerpiece).
//
// A premium, anonymized "Digital Twin": a realistic, faceless human-body
// hologram (a generated, faceless medical body-scan image) standing on a light
// Apple-style scan stage. The figure stands on the LEFT; the deterministic
// Biological Score and the four pillar readouts sit in a column on the RIGHT.
// A glowing chest core collects animated data-streams, a soft scan line sweeps
// the body, the figure breathes, and a Twin-Genauigkeit footer frames it.
// Tapping the body opens the Twin detail screen; the score opens score-detail;
// each pillar readout opens its pillar.
//
// HORIZONTAL LAYOUT: the body and the score/readouts sit side-by-side instead
// of stacked, so the whole hero stays short (the body height is the limiting
// dimension) and the full silhouette always clears the iPhone viewport fold.
//
// ROTATION: drag the body horizontally to turn it a full 360° — no visible
// hint is shown, the gesture is discovered by touch. Only two frames are ever
// rendered — a faceless FRONT and a faceless BACK (a true side profile reliably
// renders a face, which violates the no-face rule). The two frames crossfade at
// the edge-on moment (~90°/270°) so no face is ever visible. The front-anchored
// HUD (streams + core) fades out while rotating.
//
// SCOPED COLOR OVERRIDE: the rest of FoodLoop is strictly monochrome. The user
// approved a blue medical-hologram look for THIS Home hero only — but ONLY the
// BODY (and its own faint aura / scan HUD lines / pillar bars) carries blue;
// the stage and chrome stay light/monochrome. The accent tokens live locally in
// this file — they are NOT added to constants/colors.ts and must never leak.
//
// Motion is Reanimated + react-native-svg + gradient only (no Skia/Three.js).
// Reduced-motion: ambient animations snap static.
// SVG Defs IDs are instance-unique via useId. The score is only VISUALIZED
// here — it is never recomputed.

import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useId, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  Path,
  RadialGradient,
  Stop,
} from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import type { DigitalTwinStatus, TwinAccuracy } from "@/lib/digitalTwin";
import type { PillarKey } from "@/lib/types";
import { tapFeedback } from "./ui";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

const FRONT_IMG = require("../assets/images/twin/body-front.png");
const BACK_IMG = require("../assets/images/twin/body-back.png");

// ──────────────────────────────────────────────────────────────────────────
// Home-only color tokens (approved scoped override — keep out of colors.ts).
// Only the body + its own aura/HUD lines + pillar bars are blue; stage stays light.
// ──────────────────────────────────────────────────────────────────────────
const TWIN = {
  stageTop: "#FFFFFF",
  stageBottom: "#E9EEF5",
  aura: "rgba(64,150,240,0.20)",
  blue: "#2E78C8",
  blueRing: "rgba(46,120,200,0.55)",
  blueRingSoft: "rgba(46,120,200,0.22)",
  stream: "rgba(56,134,222,0.6)",
  streamSoft: "rgba(56,134,222,0.16)",
  scan: "rgba(120,190,255,0.9)",
  // FoodLoop-orange — used VERY sparingly (live dot + limiting-pillar accent).
  orange: "#FF7A30",
  orangeRing: "rgba(255,138,74,0.95)",
  orangeSoft: "rgba(255,122,48,0.12)",
};

// ──────────────────────────────────────────────────────────────────────────
// Geometry — horizontal hero: the faceless body stands on the LEFT; the
// Biological Score + four pillar readouts sit in a column on the RIGHT. This
// keeps the whole hero short (the body height is the limiting dimension, not a
// stack of score-above-body) so the full silhouette always clears the fold.
// The figure box matches the body asset aspect (768×1408). FIG_H drives all
// HUD proportions — change only this value to resize the body.
// ──────────────────────────────────────────────────────────────────────────
const FIG_H = 224;
const FIG_W = Math.round((FIG_H * 768) / 1408); // ≈ 122

// Anatomical core (chest / sternum) — a glowing node where the data streams
// converge (the score itself lives in the right-hand column).
const CORE = { x: FIG_W * 0.5, y: FIG_H * 0.3 };

// Fixed stream source points around the body (no interactive chips now — the
// pillar readouts moved to the right column). Streams flow from these to core.
const STREAM_ANCHORS: { x: number; y: number }[] = [
  { x: FIG_W * 0.16, y: FIG_H * 0.12 },
  { x: FIG_W * 0.16, y: FIG_H * 0.46 },
  { x: FIG_W * 0.84, y: FIG_H * 0.4 },
  { x: FIG_W * 0.84, y: FIG_H * 0.64 },
];

const PILLAR_LABEL: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

const ORDERED: PillarKey[] = ["recover", "move", "fuel", "mind"];

function streamPath(anchor: { x: number; y: number }): string {
  return `M ${anchor.x} ${anchor.y} L ${CORE.x} ${CORE.y}`;
}

// ──────────────────────────────────────────────────────────────────────────
// Animated stream line (data points flowing from an anchor to the core)
// ──────────────────────────────────────────────────────────────────────────
function StreamLine({
  anchor,
  flow,
  phaseOffset = 0,
}: {
  anchor: { x: number; y: number };
  flow: SharedValue<number>;
  phaseOffset?: number;
}) {
  const dashLen = 2.5;
  const gapLen = 14;
  const period = dashLen + gapLen;
  const props = useAnimatedProps(() => ({
    strokeDashoffset: period - ((flow.value + phaseOffset) % 1) * period,
  }));
  return (
    <AnimatedPath
      d={streamPath(anchor)}
      stroke={TWIN.stream}
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeDasharray={`${dashLen} ${gapLen}`}
      fill="none"
      animatedProps={props}
    />
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Props
// ──────────────────────────────────────────────────────────────────────────
export interface DigitalTwinHeroProps {
  score: number;
  pillarScores: Record<PillarKey, number>;
  status: DigitalTwinStatus;
  limitingPillar: PillarKey | null;
  mainDriverLabel: string;
  accuracy: TwinAccuracy;
  onCorePress: () => void;
  onPillarPress: (pk: PillarKey) => void;
  onBodyPress: () => void;
}

const STATUS_ICON: Record<string, keyof typeof Feather.glyphMap> = {
  Balanced: "check-circle",
  Building: "trending-up",
  Recovering: "refresh-cw",
  Overloaded: "alert-circle",
};

// ──────────────────────────────────────────────────────────────────────────
// Component
// ──────────────────────────────────────────────────────────────────────────
export function DigitalTwinHero({
  score,
  pillarScores,
  status,
  limitingPillar,
  mainDriverLabel,
  accuracy,
  onCorePress,
  onPillarPress,
  onBodyPress,
}: DigitalTwinHeroProps) {
  const c = useColors();
  const reduce = useReducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const auraId = `twinAura-${uid}`;
  const glowId = `twinGlow-${uid}`;

  const target = Math.round(Math.max(0, Math.min(100, score)));

  // Score count-up (JS-driven so it can render in RN Text).
  const [shown, setShown] = useState(reduce ? target : 0);
  useEffect(() => {
    if (reduce) {
      setShown(target);
      return;
    }
    let raf = 0;
    const start = Date.now();
    const dur = 900;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / dur);
      const e = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(e * target));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduce]);

  // ── Rotation (drag to turn — free momentum, visible hint fades on first drag) ─
  const yaw = useSharedValue(0);
  const startYaw = useSharedValue(0);
  const [frontActive, setFrontActive] = useState(true);
  // Drag-hint opacity: 1 on mount, fades to 0 on first gesture.
  const hintOpacity = useSharedValue(1);

  const pan = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-14, 14])
    .onStart(() => {
      "worklet";
      startYaw.value = yaw.value;
      runOnJS(setFrontActive)(false);
      hintOpacity.value = withTiming(0, { duration: 180 });
    })
    .onUpdate((e) => {
      "worklet";
      yaw.value = startYaw.value + e.translationX * 0.55;
    })
    .onEnd((e) => {
      "worklet";
      yaw.value = withDecay(
        { velocity: e.velocityX * 0.55, deceleration: 0.994 },
        (finished) => {
          "worklet";
          if (finished) {
            const a = ((yaw.value % 360) + 360) % 360;
            runOnJS(setFrontActive)(a < 70 || a > 290);
          }
        },
      );
    });

  // Data streams.
  const flow = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      cancelAnimation(flow);
      flow.value = 0;
      return;
    }
    flow.value = withRepeat(
      withTiming(1, { duration: 1700, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(flow);
  }, [reduce, flow]);

  // Breathing (figure scale).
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

  // Core glow pulse.
  const glow = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      glow.value = 0.7;
      return;
    }
    glow.value = withRepeat(
      withTiming(1, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(glow);
  }, [reduce, glow]);
  const glowProps = useAnimatedProps(() => ({
    opacity: interpolate(glow.value, [0, 1], [0.4, 0.78]),
  }));

  // Scan line sweep (top → bottom of the body), not rotated with the figure.
  const scanTop = FIG_H * 0.06;
  const scanBottom = FIG_H * 0.96;
  const scan = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      scan.value = 0.4;
      return;
    }
    scan.value = withRepeat(
      withTiming(1, { duration: 3400, easing: Easing.inOut(Easing.quad) }),
      -1,
      false,
    );
    return () => cancelAnimation(scan);
  }, [reduce, scan]);
  const scanStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(scan.value, [0, 1], [scanTop, scanBottom]) },
    ],
    opacity: reduce
      ? 0.45
      : interpolate(scan.value, [0, 0.06, 0.94, 1], [0, 0.85, 0.85, 0]),
  }));

  // Live indicator pulse (subtle orange).
  const live = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      live.value = 1;
      return;
    }
    live.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(live);
  }, [reduce, live]);
  const liveStyle = useAnimatedStyle(() => ({
    opacity: interpolate(live.value, [0, 1], [0.35, 1]),
  }));

  const figureStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateY: `${yaw.value}deg` },
      { scale: reduce ? 1 : interpolate(breathe.value, [0, 1], [1, 1.012]) },
    ],
  }));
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
  const hudStyle = useAnimatedStyle(() => {
    const a = ((yaw.value % 360) + 360) % 360;
    return {
      opacity: interpolate(a, [0, 20, 340, 360], [1, 0, 0, 1], Extrapolation.CLAMP),
    };
  });
  const hintStyle = useAnimatedStyle(() => ({ opacity: hintOpacity.value }));
  const accuracyPct = Math.round(Math.max(0, Math.min(100, accuracy.score)));

  return (
    <View style={[styles.panel, { borderColor: c.border }]}>
      <LinearGradient
        colors={[TWIN.stageTop, TWIN.stageBottom]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Eyebrow + live indicator */}
      <View style={styles.topRow}>
        <Text style={[styles.eyebrow, { color: c.tertiary }]}>DIGITAL TWIN</Text>
        <View style={styles.liveWrap}>
          <Animated.View style={[styles.liveDot, liveStyle]} />
          <Text style={[styles.liveText, { color: c.secondary }]}>Live-Scan</Text>
        </View>
      </View>

      {/* Hero row: body LEFT · score + pillar readouts RIGHT */}
      <View style={styles.heroRow}>
        {/* LEFT — rotating body stage (drag to turn) */}
        <GestureDetector gesture={pan}>
          <View style={styles.stage}>
            <View style={styles.figureFrame}>
              {/* Aura (behind the body) */}
              <Svg
                width={FIG_W + 120}
                height={FIG_H + 60}
                viewBox={`0 0 ${FIG_W + 120} ${FIG_H + 60}`}
                style={styles.auraSvg}
                pointerEvents="none"
              >
                <Defs>
                  <RadialGradient id={auraId} cx="50%" cy="42%" r="64%">
                    <Stop offset="0%" stopColor={TWIN.aura} stopOpacity={1} />
                    <Stop offset="68%" stopColor={TWIN.aura} stopOpacity={0.34} />
                    <Stop offset="100%" stopColor={TWIN.aura} stopOpacity={0} />
                  </RadialGradient>
                </Defs>
                <Circle
                  cx={(FIG_W + 120) / 2}
                  cy={(FIG_H + 60) * 0.42}
                  r={(FIG_W + 120) / 2}
                  fill={`url(#${auraId})`}
                />
              </Svg>

              {/* Rotating body (two faceless frames crossfaded at the edges) */}
              <Animated.View style={[styles.figureBox, figureStyle]}>
                <Pressable
                  style={StyleSheet.absoluteFill}
                  accessibilityRole="button"
                  accessibilityLabel="Digital Twin öffnen"
                  onPress={() => {
                    tapFeedback();
                    onBodyPress();
                  }}
                >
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
                </Pressable>
              </Animated.View>

              {/* Scan line sweep (over the body, not rotated) */}
              <Animated.View pointerEvents="none" style={[styles.scanWrap, scanStyle]}>
                <LinearGradient
                  colors={["transparent", TWIN.scan, "transparent"]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.scanLine}
                />
              </Animated.View>

              {/* Front-anchored HUD: streams + core (fades out on rotate) */}
              <Animated.View
                style={[styles.figureBox, styles.hudLayer, hudStyle]}
                pointerEvents={frontActive ? "box-none" : "none"}
              >
                <Svg
                  width={FIG_W}
                  height={FIG_H}
                  viewBox={`0 0 ${FIG_W} ${FIG_H}`}
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none"
                >
                  <Defs>
                    <RadialGradient id={glowId} cx="50%" cy="50%" r="50%">
                      <Stop offset="0%" stopColor={TWIN.blue} stopOpacity={0.6} />
                      <Stop offset="60%" stopColor={TWIN.blue} stopOpacity={0.16} />
                      <Stop offset="100%" stopColor={TWIN.blue} stopOpacity={0} />
                    </RadialGradient>
                  </Defs>

                  {/* Core halo */}
                  <AnimatedCircle
                    cx={CORE.x}
                    cy={CORE.y}
                    r={26}
                    fill={`url(#${glowId})`}
                    animatedProps={glowProps}
                  />

                  {/* Static base lines (anchor → core) */}
                  {STREAM_ANCHORS.map((a, i) => (
                    <Path
                      key={`base-${i}`}
                      d={streamPath(a)}
                      stroke={TWIN.streamSoft}
                      strokeWidth={1}
                      fill="none"
                    />
                  ))}

                  {/* Animated data streams to core */}
                  {STREAM_ANCHORS.map((a, i) => (
                    <StreamLine
                      key={`stream-${i}`}
                      anchor={a}
                      flow={flow}
                      phaseOffset={i * 0.25}
                    />
                  ))}

                  {/* Core ring + solid node */}
                  <Circle
                    cx={CORE.x}
                    cy={CORE.y}
                    r={14}
                    fill="none"
                    stroke={TWIN.blueRingSoft}
                    strokeWidth={1}
                  />
                  <Circle
                    cx={CORE.x}
                    cy={CORE.y}
                    r={4.5}
                    fill={TWIN.blue}
                    opacity={0.85}
                  />
                </Svg>
              </Animated.View>
            </View>

            {/* Drag-to-rotate hint — two chevrons, fades on first gesture */}
            <Animated.View
              style={[styles.rotateHint, hintStyle]}
              pointerEvents="none"
            >
              <Feather name="chevron-left" size={11} color={TWIN.stream} />
              <Text style={styles.rotateHintText}>drehen</Text>
              <Feather name="chevron-right" size={11} color={TWIN.stream} />
            </Animated.View>
          </View>
        </GestureDetector>

        {/* RIGHT — Biological Score + tappable pillar readouts */}
        <View style={styles.infoCol}>
          <Pressable
            style={styles.scoreBlock}
            accessibilityRole="button"
            accessibilityLabel={`Biological Score ${target}, Details öffnen`}
            onPress={() => {
              tapFeedback();
              onCorePress();
            }}
          >
            <Text style={[styles.scoreEyebrow, { color: c.tertiary }]}>
              BIOLOGICAL SCORE
            </Text>
            <View style={styles.scoreNumRow}>
              <Text style={[styles.scoreNumber, { color: c.ink }]}>{shown}</Text>
              <Text style={[styles.scoreMax, { color: c.tertiary }]}>/100</Text>
            </View>
            <View style={styles.scoreStatusRow}>
              <Feather
                name={STATUS_ICON[status.key] ?? "activity"}
                size={13}
                color={c.secondary}
              />
              <Text style={[styles.scoreStatusText, { color: c.secondary }]}>
                {status.label}
              </Text>
            </View>
          </Pressable>

          <View style={styles.pillarList}>
            {ORDERED.map((pk) => {
              const val = Math.round(pillarScores[pk] ?? 0);
              const isLimiting = limitingPillar === pk;
              return (
                <Pressable
                  key={pk}
                  style={({ pressed }) => [styles.pillarRow, pressed && { opacity: 0.6 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${PILLAR_LABEL[pk]} ${val}, öffnen`}
                  onPress={() => {
                    tapFeedback();
                    onPillarPress(pk);
                  }}
                >
                  <Text
                    style={[
                      styles.pillarLabel,
                      { color: c.secondary },
                      isLimiting && { color: TWIN.orange },
                    ]}
                  >
                    {PILLAR_LABEL[pk]}
                  </Text>
                  <View style={[styles.pillarTrack, { backgroundColor: c.surfaceSunken }]}>
                    <View
                      style={[
                        styles.pillarFill,
                        {
                          width: `${val}%`,
                          backgroundColor: isLimiting ? TWIN.orange : TWIN.blue,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.pillarVal, { color: c.ink }]}>{val}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* Footer: twin accuracy + main driver */}
      <View style={styles.footer}>
        <View style={styles.accHeader}>
          <Text style={[styles.accLabel, { color: c.tertiary }]}>
            Twin-Genauigkeit
          </Text>
          <Text style={[styles.accValue, { color: c.secondary }]}>
            {accuracyPct}% · {accuracy.label}
          </Text>
        </View>
        <View style={[styles.accTrack, { backgroundColor: c.surfaceSunken }]}>
          <View
            style={[styles.accFill, { width: `${accuracyPct}%`, backgroundColor: c.ink }]}
          />
        </View>
        <Text style={[styles.driverLine, { color: c.tertiary }]} numberOfLines={1}>
          Hauptfaktor heute: {mainDriverLabel}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: 34,
    overflow: "hidden",
    paddingTop: 16,
    paddingHorizontal: 18,
    paddingBottom: 18,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#0A1A33",
    shadowOpacity: 0.06,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 16 },
    elevation: 3,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 2,
  },
  liveWrap: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: TWIN.orange,
  },
  liveText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1,
  },

  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },

  stage: {
    width: FIG_W + 8,
    height: FIG_H + 16,
    alignItems: "center",
    justifyContent: "center",
  },
  figureFrame: {
    width: FIG_W,
    height: FIG_H,
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  auraSvg: {
    position: "absolute",
    top: -6,
    left: -60,
  },
  figureBox: {
    position: "absolute",
    width: FIG_W,
    height: FIG_H,
  },
  hudLayer: {
    top: 0,
    left: 0,
  },

  rotateHint: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    marginTop: 4,
  },
  rotateHintText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 1.2,
    color: TWIN.stream,
  },

  scanWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 3,
  },
  scanLine: {
    height: 3,
    width: "100%",
  },

  infoCol: {
    flex: 1,
    paddingLeft: 18,
  },
  scoreBlock: {
    marginBottom: 16,
  },
  scoreEyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10.5,
    letterSpacing: 1.6,
  },
  scoreNumRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginTop: 2,
  },
  scoreNumber: {
    fontFamily: "Inter_700Bold",
    fontSize: 52,
    lineHeight: 56,
    letterSpacing: -1.5,
  },
  scoreMax: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    marginBottom: 9,
    marginLeft: 2,
  },
  scoreStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 3,
  },
  scoreStatusText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
  },

  pillarList: {
    gap: 11,
  },
  pillarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  pillarLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    width: 58,
  },
  pillarTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  pillarFill: {
    height: 6,
    borderRadius: 3,
  },
  pillarVal: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    width: 24,
    textAlign: "right",
  },

  footer: { marginTop: 16 },
  accHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 7,
  },
  accLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 11.5,
    letterSpacing: 0.3,
  },
  accValue: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11.5,
  },
  accTrack: {
    height: 5,
    borderRadius: 3,
    overflow: "hidden",
  },
  accFill: {
    height: 5,
    borderRadius: 3,
  },
  driverLine: {
    fontFamily: "Inter_500Medium",
    fontSize: 11.5,
    marginTop: 10,
  },
});
