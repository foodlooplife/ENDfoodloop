// FoodLoop — Digital Twin Hero (Home centerpiece).
//
// A premium "Digital Twin": a realistic, anonymized human-body HOLOGRAM (a
// generated medical body-scan image) rendered on a deep-navy scan chamber, with
// the deterministic Biological Score living inside the body core (chest), four
// tappable pillar "readout" chips whose data-streams converge on the core, a
// sweeping scan line, a soft breathing animation and a Twin-Genauigkeit
// (data-completeness) footer.
//
// The body is a REAL scanned-looking human figure (not a generic avatar): the
// asset assets/images/twin-body.png is a translucent glowing body scan.
//
// SCOPED COLOR OVERRIDE: the rest of FoodLoop is strictly monochrome. The user
// explicitly approved a blue medical-hologram look (bluish-cyan glow + VERY
// sparse FoodLoop-orange accents) for THIS Home hero only. The accent tokens
// live locally in this file — they are NOT added to constants/colors.ts and must
// never leak into other screens.
//
// Motion is Reanimated + react-native-svg + gradient only (no Skia/Three.js).
// Reduced-motion: animations snap static. SVG Defs IDs are instance-unique via
// useId. The score is only VISUALIZED here — it is never recomputed.

import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useId, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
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

import type { DigitalTwinStatus, TwinAccuracy } from "@/lib/digitalTwin";
import type { PillarKey } from "@/lib/types";
import { tapFeedback } from "./ui";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

const BODY_IMG = require("../assets/images/twin-body.png");

// ──────────────────────────────────────────────────────────────────────────
// Home-only color tokens (approved scoped override — keep out of colors.ts)
// ──────────────────────────────────────────────────────────────────────────
const TWIN = {
  bgTop: "#0A1626",
  bgBottom: "#04070F",
  panelBorder: "rgba(130,180,235,0.16)",
  cyan: "#A8DCFF",
  cyanLine: "rgba(160,210,255,0.80)",
  cyanLineSoft: "rgba(160,210,255,0.22)",
  glow: "rgba(120,200,255,0.9)",
  chipBg: "rgba(9,20,38,0.74)",
  chipRing: "rgba(160,210,255,0.42)",
  coreFill: "rgba(5,12,26,0.50)",
  scanLine: "rgba(180,225,255,0.9)",
  textHi: "#F2F8FF",
  textMid: "rgba(226,240,255,0.70)",
  textLo: "rgba(198,219,255,0.44)",
  trackBg: "rgba(160,210,255,0.14)",
  // FoodLoop-orange — used VERY sparingly (live dot + limiting-pillar accent).
  orange: "#FF7A30",
  orangeSoft: "rgba(255,122,48,0.16)",
  orangeRing: "rgba(255,138,74,0.9)",
};

// ──────────────────────────────────────────────────────────────────────────
// Geometry — figure box matches the body asset aspect (768×1408)
// ──────────────────────────────────────────────────────────────────────────
const FW = 212;
const FH = Math.round((FW * 1408) / 768); // ≈ 389

// Anatomical core (chest / sternum) where the Biological Score lives.
const CORE = { x: FW * 0.5, y: FH * 0.3 };

// Pillar readout chips float at the margins (two left, two right) at
// anatomical heights; their streams converge on the core.
const CHIPS: Record<PillarKey, { x: number; y: number }> = {
  mind: { x: FW * 0.16, y: FH * 0.135 }, // head / left-top
  recover: { x: FW * 0.16, y: FH * 0.36 }, // heart / left
  fuel: { x: FW * 0.84, y: FH * 0.36 }, // abdomen / right
  move: { x: FW * 0.84, y: FH * 0.6 }, // legs / right-lower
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
      stroke={TWIN.cyanLine}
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
  const reduce = useReducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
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

  // Breathing (whole figure + overlays scale together so taps stay aligned).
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
  const breatheStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(breathe.value, [0, 1], [1, 1.014]) }],
  }));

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
    opacity: interpolate(glow.value, [0, 1], [0.45, 0.8]),
  }));

  // Scan line sweep (top → bottom of the body).
  const scanTop = FH * 0.07;
  const scanBottom = FH * 0.95;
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
      ? 0.5
      : interpolate(scan.value, [0, 0.06, 0.94, 1], [0, 0.9, 0.9, 0]),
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

  const accuracyPct = Math.round(Math.max(0, Math.min(100, accuracy.score)));

  return (
    <View style={styles.panel}>
      <LinearGradient
        colors={[TWIN.bgTop, TWIN.bgBottom]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Eyebrow + live indicator */}
      <View style={styles.topRow}>
        <Text style={styles.eyebrow}>DIGITAL TWIN</Text>
        <View style={styles.liveWrap}>
          <Animated.View style={[styles.liveDot, liveStyle]} />
          <Text style={styles.liveText}>Live-Scan</Text>
        </View>
      </View>

      {/* Stage */}
      <View style={styles.stage}>
        <Animated.View style={[styles.figureBox, breatheStyle]}>
          {/* Body hologram (tap → open Digital Twin detail) */}
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="Digital Twin öffnen"
            onPress={() => {
              tapFeedback();
              onBodyPress();
            }}
          >
            <Image
              source={BODY_IMG}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
            />
          </Pressable>

          {/* Scan line sweep */}
          <Animated.View
            pointerEvents="none"
            style={[styles.scanWrap, scanStyle]}
          >
            <LinearGradient
              colors={["transparent", TWIN.scanLine, "transparent"]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.scanLine}
            />
          </Animated.View>

          {/* Glow + streams + core ring (non-interactive) */}
          <Svg
            width={FW}
            height={FH}
            viewBox={`0 0 ${FW} ${FH}`}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <RadialGradient id={glowId} cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor={TWIN.glow} stopOpacity={1} />
                <Stop offset="55%" stopColor={TWIN.glow} stopOpacity={0.3} />
                <Stop offset="100%" stopColor={TWIN.glow} stopOpacity={0} />
              </RadialGradient>
            </Defs>

            {/* Faint scan hairlines */}
            {[0.22, 0.46, 0.7].map((fy, i) => (
              <Line
                key={`hair-${i}`}
                x1={FW * 0.28}
                y1={FH * fy}
                x2={FW * 0.72}
                y2={FH * fy}
                stroke={TWIN.cyanLineSoft}
                strokeWidth={0.75}
              />
            ))}

            {/* Core halo */}
            <AnimatedCircle
              cx={CORE.x}
              cy={CORE.y}
              r={68}
              fill={`url(#${glowId})`}
              animatedProps={glowProps}
            />

            {/* Static base lines (chip → core) */}
            {ORDERED.map((pk) => (
              <Path
                key={`base-${pk}`}
                d={streamPath(CHIPS[pk])}
                stroke={TWIN.cyanLineSoft}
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

            {/* Core orb */}
            <Circle cx={CORE.x} cy={CORE.y} r={34} fill={TWIN.coreFill} />
            <Circle
              cx={CORE.x}
              cy={CORE.y}
              r={34}
              fill="none"
              stroke={TWIN.cyanLine}
              strokeWidth={1.4}
            />
          </Svg>

          {/* Core overlay (score) */}
          <Pressable
            style={[
              styles.coreOverlay,
              { left: CORE.x - 75, top: CORE.y - 44 },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Biological Score ${target}, Details öffnen`}
            onPress={() => {
              tapFeedback();
              onCorePress();
            }}
          >
            <Text style={styles.coreEyebrow}>BIOLOGICAL SCORE</Text>
            <Text style={styles.coreScore}>{shown}</Text>
            <Text style={styles.coreStatus}>{status.label}</Text>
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
                    isLimiting && {
                      borderColor: TWIN.orangeRing,
                      backgroundColor: TWIN.orangeSoft,
                    },
                  ]}
                >
                  <Text style={styles.chipVal}>{val}</Text>
                </View>
                <Text
                  style={[styles.chipLabel, isLimiting && { color: TWIN.orange }]}
                >
                  {PILLAR_LABEL[pk]}
                </Text>
              </Pressable>
            );
          })}
        </Animated.View>
      </View>

      {/* Footer: status + main driver + twin accuracy + model explainer */}
      <View style={styles.footer}>
        <View style={styles.statusRow}>
          <Feather
            name={STATUS_ICON[status.key] ?? "activity"}
            size={14}
            color={TWIN.textHi}
          />
          <Text style={styles.statusLabel}>{status.label}</Text>
          <View style={styles.dotSep} />
          <Text style={styles.driverText} numberOfLines={1}>
            Hauptfaktor heute: {mainDriverLabel}
          </Text>
        </View>

        <View style={styles.accWrap}>
          <View style={styles.accHeader}>
            <Text style={styles.accLabel}>Twin-Genauigkeit</Text>
            <Text style={styles.accValue}>
              {accuracyPct}% · {accuracy.label}
            </Text>
          </View>
          <View style={styles.accTrack}>
            <View style={[styles.accFill, { width: `${accuracyPct}%` }]} />
          </View>
          {accuracy.nextStep ? (
            <Text style={styles.accHint} numberOfLines={1}>
              {accuracy.nextStep}, um deinen Zwilling genauer zu machen
            </Text>
          ) : null}
        </View>

        <Text style={styles.explainer} numberOfLines={2}>
          Dein lebendiges Körpermodell — aufgebaut aus deinen Recovery-, Move-,
          Fuel- & Mind-Daten.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: 30,
    overflow: "hidden",
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 18,
    borderWidth: 1,
    borderColor: TWIN.panelBorder,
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
    color: TWIN.textLo,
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
    color: TWIN.textMid,
  },
  stage: {
    height: FH,
    marginTop: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  figureBox: {
    width: FW,
    height: FH,
    position: "relative",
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
    width: 150,
    alignItems: "center",
    justifyContent: "center",
  },
  coreEyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 8.5,
    letterSpacing: 1.5,
    color: TWIN.textMid,
    marginBottom: 1,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 6,
  },
  coreScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 50,
    lineHeight: 54,
    color: TWIN.textHi,
    textShadowColor: "rgba(8,20,40,0.8)",
    textShadowRadius: 10,
  },
  coreStatus: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: TWIN.textHi,
    marginTop: 1,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 6,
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
    backgroundColor: TWIN.chipBg,
    borderWidth: 1.4,
    borderColor: TWIN.chipRing,
  },
  chipVal: {
    fontFamily: "Inter_700Bold",
    fontSize: 14,
    color: TWIN.textHi,
  },
  chipLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 10,
    color: TWIN.textMid,
    marginTop: 3,
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowRadius: 5,
  },
  footer: { marginTop: 6 },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  statusLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 14,
    color: TWIN.textHi,
  },
  dotSep: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: TWIN.textLo,
  },
  driverText: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 12.5,
    color: TWIN.textMid,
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
    color: TWIN.textLo,
  },
  accValue: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11.5,
    color: TWIN.textMid,
  },
  accTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: TWIN.trackBg,
    overflow: "hidden",
  },
  accFill: {
    height: 5,
    borderRadius: 3,
    backgroundColor: TWIN.cyan,
  },
  accHint: {
    fontFamily: "Inter_500Medium",
    fontSize: 10.5,
    color: TWIN.textLo,
    marginTop: 6,
  },
  explainer: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    lineHeight: 15,
    color: TWIN.textLo,
    marginTop: 12,
  },
});
