// FoodLoop — Digital Twin Hero (Home centerpiece).
//
// A premium, ROTATABLE "Digital Twin": a realistic, anonymized human-body
// hologram (a generated, faceless medical body-scan image) standing on a light
// Apple-style scan stage. The deterministic Biological Score lives inside the
// body core (chest); four tappable pillar "readout" chips have data-streams
// that converge on the core; a soft scan line sweeps the body; the figure
// breathes; and a Twin-Genauigkeit (data-completeness) footer + a one-line
// explainer frame it.
//
// ROTATION: drag the body horizontally to turn it a full 360°. Only two frames
// are ever shown — a faceless FRONT and a faceless BACK (a true side profile
// reliably renders a face, which violates the no-face rule, so we never show
// one). A 3D rotateY turns the figure and the two frames crossfade exactly at
// the edge-on moment (≈90°/270°), so the turn reads naturally and no face is
// ever visible. The front-anchored HUD (core score + pillar chips + streams)
// fades out while rotating and a compact floating score pill takes over so the
// score is never lost.
//
// SCOPED COLOR OVERRIDE: the rest of FoodLoop is strictly monochrome. The user
// approved a blue medical-hologram look for THIS Home hero only — but ONLY the
// BODY (and its own faint aura / scan HUD lines) carries blue; the stage and
// chrome stay light/monochrome. The accent tokens live locally in this file —
// they are NOT added to constants/colors.ts and must never leak elsewhere.
//
// Motion is Reanimated + react-native-svg + gradient only (no Skia/Three.js).
// Reduced-motion: ambient animations snap static (drag-to-rotate still works).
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
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  Line,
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
// Only the body + its own aura/HUD lines are blue; the stage stays light.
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
// Geometry — the figure box matches the body asset aspect (768×1408).
// ──────────────────────────────────────────────────────────────────────────
// Smaller figure inside a much taller stage → generous head/feet margin so the
// whole body always reads, and the "window" feels bigger and airier.
const FIG_H = 404;
const FIG_W = Math.round((FIG_H * 768) / 1408); // ≈ 220
const STAGE_H = FIG_H + 184;

// Anatomical core (chest / sternum) where the Biological Score lives.
const CORE = { x: FIG_W * 0.5, y: FIG_H * 0.3 };

// Pillar readout chips at anatomical heights (two left, two right); their
// streams converge on the core.
const CHIPS: Record<PillarKey, { x: number; y: number }> = {
  mind: { x: FIG_W * 0.14, y: FIG_H * 0.12 }, // head / left-top
  recover: { x: FIG_W * 0.14, y: FIG_H * 0.37 }, // chest / left
  fuel: { x: FIG_W * 0.86, y: FIG_H * 0.4 }, // abdomen / right
  move: { x: FIG_W * 0.86, y: FIG_H * 0.66 }, // legs / right-lower
};

const PILLAR_LABEL: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

const ORDERED: PillarKey[] = ["mind", "recover", "fuel", "move"];

function streamPath(chip: { x: number; y: number }): string {
  return `M ${chip.x} ${chip.y} L ${CORE.x} ${CORE.y}`;
}

// ──────────────────────────────────────────────────────────────────────────
// Animated stream line (data points flowing from a chip to the core)
// ──────────────────────────────────────────────────────────────────────────
function StreamLine({
  chip,
  flow,
  phaseOffset = 0,
}: {
  chip: { x: number; y: number };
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
      d={streamPath(chip)}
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

  // ── Rotation (drag-to-turn) ──────────────────────────────────────────────
  const yaw = useSharedValue(0); // degrees, can exceed 0..360 (wrapped in worklets)
  const startYaw = useSharedValue(0);
  const [frontActive, setFrontActive] = useState(true);

  const pan = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-14, 14])
    .onStart(() => {
      "worklet";
      startYaw.value = yaw.value;
      runOnJS(setFrontActive)(false);
    })
    .onUpdate((e) => {
      "worklet";
      yaw.value = startYaw.value + e.translationX * 0.7;
    })
    .onEnd((e) => {
      "worklet";
      // Light momentum, then snap to the nearest facing (front or back).
      const projected = yaw.value + e.velocityX * 0.04;
      const snapped = Math.round(projected / 180) * 180;
      yaw.value = withTiming(snapped, {
        duration: 360,
        easing: Easing.out(Easing.cubic),
      });
      const isFront = (((snapped % 360) + 360) % 360) === 0;
      runOnJS(setFrontActive)(isFront);
    });

  // Pan only. Body-open is a child Pressable so core/chip taps never also fire
  // the body tap (a stationary tap doesn't activate the pan, so the topmost
  // Pressable handles it; a horizontal drag activates the pan and cancels it).
  const gesture = pan;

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

  // ── Rotation-derived animated styles ─────────────────────────────────────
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
  const hudStyle = useAnimatedStyle(() => {
    const a = ((yaw.value % 360) + 360) % 360;
    return {
      opacity: interpolate(
        a,
        [0, 20, 340, 360],
        [1, 0, 0, 1],
        Extrapolation.CLAMP,
      ),
    };
  });
  const pillStyle = useAnimatedStyle(() => {
    const a = ((yaw.value % 360) + 360) % 360;
    return {
      opacity: interpolate(
        a,
        [0, 24, 336, 360],
        [0, 1, 1, 0],
        Extrapolation.CLAMP,
      ),
    };
  });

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

      {/* Stage (drag anywhere to rotate) */}
      <GestureDetector gesture={gesture}>
        <View style={styles.stage}>
          {/* Floating score pill — appears while the body is rotated */}
          <Animated.View
            pointerEvents="none"
            style={[styles.pill, { backgroundColor: c.surface, borderColor: c.border }, pillStyle]}
          >
            <Text style={[styles.pillScore, { color: c.ink }]}>{target}</Text>
            <View>
              <Text style={[styles.pillEyebrow, { color: c.tertiary }]}>SCORE</Text>
              <Text style={[styles.pillStatus, { color: c.secondary }]}>{status.label}</Text>
            </View>
          </Animated.View>

          <View style={styles.figureFrame}>
            {/* Aura + ground shadow (behind the body) */}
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
              {/* soft ground contact shadow */}
              <Circle
                cx={(FIG_W + 120) / 2}
                cy={FIG_H + 28}
                r={70}
                fill="rgba(20,40,70,0.10)"
                scale="1 0.16"
                originX={(FIG_W + 120) / 2}
                originY={FIG_H + 28}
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

            {/* Front-anchored HUD: streams + core + chips (fades out on rotate) */}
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
                  r={66}
                  fill={`url(#${glowId})`}
                  animatedProps={glowProps}
                />

                {/* Static base lines (chip → core) */}
                {ORDERED.map((pk) => (
                  <Path
                    key={`base-${pk}`}
                    d={streamPath(CHIPS[pk])}
                    stroke={TWIN.streamSoft}
                    strokeWidth={1}
                    fill="none"
                  />
                ))}

                {/* Animated data streams to core */}
                {ORDERED.map((pk, i) => (
                  <StreamLine
                    key={`stream-${pk}`}
                    chip={CHIPS[pk]}
                    flow={flow}
                    phaseOffset={i * 0.25}
                  />
                ))}

                {/* Core ring */}
                <Circle
                  cx={CORE.x}
                  cy={CORE.y}
                  r={46}
                  fill="none"
                  stroke={TWIN.blueRingSoft}
                  strokeWidth={1}
                />
              </Svg>

              {/* Core overlay (score) */}
              <Pressable
                style={[styles.coreOverlay, { left: CORE.x - 47, top: CORE.y - 47 }]}
                accessibilityRole="button"
                accessibilityLabel={`Biological Score ${target}, Details öffnen`}
                onPress={() => {
                  tapFeedback();
                  onCorePress();
                }}
              >
                <View style={styles.coreDisc}>
                  <Text style={[styles.coreEyebrow, { color: c.secondary }]}>
                    BIOLOGICAL
                  </Text>
                  <Text style={[styles.coreScore, { color: c.ink }]}>{shown}</Text>
                  <Text style={[styles.coreStatus, { color: c.secondary }]}>
                    {status.label}
                  </Text>
                </View>
              </Pressable>

              {/* Pillar readout chips */}
              {ORDERED.map((pk) => {
                const n = CHIPS[pk];
                const isLimiting = limitingPillar === pk;
                const val = Math.round(pillarScores[pk] ?? 0);
                return (
                  <Pressable
                    key={`chip-${pk}`}
                    style={[styles.chipWrap, { left: n.x - 31, top: n.y - 21 }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${PILLAR_LABEL[pk]} ${val}, öffnen`}
                    onPress={() => {
                      tapFeedback();
                      onPillarPress(pk);
                    }}
                  >
                    <View
                      style={[
                        styles.chipDot,
                        { backgroundColor: c.surface, borderColor: TWIN.blueRing },
                        isLimiting && {
                          borderColor: TWIN.orangeRing,
                          backgroundColor: TWIN.orangeSoft,
                        },
                      ]}
                    >
                      <Text style={[styles.chipVal, { color: c.ink }]}>{val}</Text>
                    </View>
                    <Text
                      style={[
                        styles.chipLabel,
                        { color: c.secondary },
                        isLimiting && { color: TWIN.orange },
                      ]}
                    >
                      {PILLAR_LABEL[pk]}
                    </Text>
                  </Pressable>
                );
              })}
            </Animated.View>
          </View>

          {/* Rotate hint */}
          <View style={styles.hintRow} pointerEvents="none">
            <Feather name="rotate-cw" size={12} color={c.tertiary} />
            <Text style={[styles.hintText, { color: c.tertiary }]}>
              Ziehen zum Drehen
            </Text>
          </View>
        </View>
      </GestureDetector>

      {/* Footer: status + main driver + twin accuracy + model explainer */}
      <View style={styles.footer}>
        <View style={styles.statusRow}>
          <Feather
            name={STATUS_ICON[status.key] ?? "activity"}
            size={14}
            color={c.ink}
          />
          <Text style={[styles.statusLabel, { color: c.ink }]}>{status.label}</Text>
          <View style={[styles.dotSep, { backgroundColor: c.tertiary }]} />
          <Text style={[styles.driverText, { color: c.secondary }]} numberOfLines={1}>
            Hauptfaktor heute: {mainDriverLabel}
          </Text>
        </View>

        <View style={styles.accWrap}>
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
          {accuracy.nextStep ? (
            <Text style={[styles.accHint, { color: c.tertiary }]} numberOfLines={1}>
              {accuracy.nextStep}, um deinen Zwilling genauer zu machen
            </Text>
          ) : null}
        </View>

        <Text style={[styles.explainer, { color: c.tertiary }]} numberOfLines={2}>
          Dein lebendiges Körpermodell — aufgebaut aus deinen Recovery-, Move-,
          Fuel- & Mind-Daten.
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

  stage: {
    height: STAGE_H,
    marginTop: 8,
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
    top: -10,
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

  coreOverlay: {
    position: "absolute",
    width: 94,
    height: 94,
    alignItems: "center",
    justifyContent: "center",
  },
  coreDisc: {
    width: 94,
    height: 94,
    borderRadius: 47,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.9)",
    borderWidth: 1,
    borderColor: TWIN.blueRing,
  },
  coreEyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 7.5,
    letterSpacing: 1.2,
    marginBottom: -2,
  },
  coreScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 40,
    lineHeight: 44,
  },
  coreStatus: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    marginTop: -1,
  },

  chipWrap: {
    position: "absolute",
    width: 62,
    alignItems: "center",
  },
  chipDot: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.4,
    shadowColor: "#0A1A33",
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  chipVal: {
    fontFamily: "Inter_700Bold",
    fontSize: 14,
  },
  chipLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    marginTop: 3,
  },

  pill: {
    position: "absolute",
    top: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    zIndex: 5,
    shadowColor: "#0A1A33",
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  pillScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 26,
  },
  pillEyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 8,
    letterSpacing: 1,
  },
  pillStatus: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
  },

  hintRow: {
    position: "absolute",
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  hintText: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    letterSpacing: 0.2,
  },

  footer: { marginTop: 8 },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  statusLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 14,
  },
  dotSep: {
    width: 3,
    height: 3,
    borderRadius: 2,
  },
  driverText: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 12.5,
  },
  accWrap: { marginTop: 14 },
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
  accHint: {
    fontFamily: "Inter_500Medium",
    fontSize: 10.5,
    marginTop: 6,
  },
  explainer: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    lineHeight: 15,
    marginTop: 12,
  },
});
