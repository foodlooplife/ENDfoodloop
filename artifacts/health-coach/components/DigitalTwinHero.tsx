// FoodLoop — Digital Twin Hero (Home centerpiece).
//
// A premium 2.5D "Digital Twin": an animated human-body silhouette rendered on a
// dark glass panel, with the deterministic Biological Score integrated into the
// body core, four tappable pillar "orbit" nodes, animated data-streams flowing
// to the core, a breathing animation and a Twin-Genauigkeit (data-completeness)
// footer.
//
// SCOPED COLOR OVERRIDE: the rest of FoodLoop is strictly monochrome. The user
// explicitly approved a bluish-white glow + VERY sparse FoodLoop-orange accents
// for THIS Home hero only. The accent tokens live locally in this file — they
// are NOT added to constants/colors.ts and must never leak into other screens.
//
// Motion is Reanimated + react-native-svg + gradient only (no Skia/Three.js).
// Reduced-motion: animations snap static. SVG Defs IDs are instance-unique via
// useId. The score is only VISUALIZED here — it is never recomputed.

import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useId, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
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
  Path,
  RadialGradient,
  Rect,
  Stop,
  LinearGradient as SvgLinearGradient,
} from "react-native-svg";

import type { DigitalTwinStatus, TwinAccuracy } from "@/lib/digitalTwin";
import type { PillarKey } from "@/lib/types";
import { tapFeedback } from "./ui";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

// ──────────────────────────────────────────────────────────────────────────
// Home-only color tokens (approved scoped override — keep out of colors.ts)
// ──────────────────────────────────────────────────────────────────────────
const TWIN = {
  bgTop: "#0B0C0E",
  bgBottom: "#16181D",
  panelBorder: "rgba(255,255,255,0.08)",
  iceGlow: "rgba(198,224,255,0.9)",
  iceLine: "rgba(232,244,255,0.85)",
  iceLineSoft: "rgba(208,226,250,0.28)",
  iceFillTop: "rgba(150,182,224,0.20)",
  iceFillBottom: "rgba(118,150,196,0.05)",
  nodeBg: "rgba(20,26,36,0.82)",
  nodeRing: "rgba(216,232,255,0.55)",
  textHi: "#FFFFFF",
  textMid: "rgba(255,255,255,0.66)",
  textLo: "rgba(255,255,255,0.42)",
  trackBg: "rgba(255,255,255,0.12)",
  // FoodLoop-orange — used VERY sparingly (live dot + limiting-pillar accent).
  orange: "#FF7A30",
  orangeSoft: "rgba(255,122,48,0.16)",
  orangeRing: "rgba(255,122,48,0.85)",
};

// ──────────────────────────────────────────────────────────────────────────
// Geometry (160×300 viewBox) — uniform scale k so overlay math stays trivial
// ──────────────────────────────────────────────────────────────────────────
const VW = 160;
const VH = 300;
const K = 1.12;
const FW = VW * K; // figure box width
const FH = VH * K; // figure box height

const HEAD = { cx: 80, cy: 32, r: 23 };
const TORSO = { x: 30, y: 70, w: 100, h: 110, rx: 26 };
const LEFT_ARM = { x: 8, y: 76, w: 22, h: 84, rx: 11 };
const RIGHT_ARM = { x: 130, y: 76, w: 22, h: 84, rx: 11 };
const LEFT_LEG = { x: 34, y: 178, w: 38, h: 108, rx: 16 };
const RIGHT_LEG = { x: 88, y: 178, w: 38, h: 108, rx: 16 };

const CORE = { cx: 80, cy: 124 };

const NODES: Record<PillarKey, { cx: number; cy: number }> = {
  mind: { cx: 80, cy: 26 }, // head
  recover: { cx: 50, cy: 96 }, // upper-left (heart / recovery)
  fuel: { cx: 110, cy: 152 }, // right abdomen
  move: { cx: 80, cy: 250 }, // legs
};

const PILLAR_LABEL: Record<PillarKey, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

const ORDERED: PillarKey[] = ["mind", "recover", "fuel", "move"];

function linePath(node: { cx: number; cy: number }): string {
  return `M ${node.cx} ${node.cy} L ${CORE.cx} ${CORE.cy}`;
}

const px = (cx: number) => cx * K;
const py = (cy: number) => cy * K;

// ──────────────────────────────────────────────────────────────────────────
// Animated stream line (data points flowing to the core)
// ──────────────────────────────────────────────────────────────────────────
function StreamLine({
  node,
  flow,
  phaseOffset = 0,
}: {
  node: { cx: number; cy: number };
  flow: SharedValue<number>;
  phaseOffset?: number;
}) {
  const dashLen = 2.5;
  const gapLen = 15;
  const period = dashLen + gapLen;
  const props = useAnimatedProps(() => ({
    strokeDashoffset: period - ((flow.value + phaseOffset) % 1) * period,
  }));
  return (
    <AnimatedPath
      d={linePath(node)}
      stroke={TWIN.iceLine}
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
  const bodyId = `twinBody-${uid}`;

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

  // Streams.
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
      withTiming(1, { duration: 3400, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(breathe);
  }, [reduce, breathe]);
  const breatheStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(breathe.value, [0, 1], [1, 1.018]) }],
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
    opacity: interpolate(glow.value, [0, 1], [0.5, 0.85]),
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
          <Text style={styles.liveText}>Live</Text>
        </View>
      </View>

      {/* Stage */}
      <View style={styles.stage}>
        {/* Tap-through background → open Digital Twin detail */}
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Digital Twin öffnen"
          onPress={() => {
            tapFeedback();
            onBodyPress();
          }}
        />

        <Animated.View style={[styles.figureBox, breatheStyle]}>
          <Svg width={FW} height={FH} viewBox={`0 0 ${VW} ${VH}`}>
            <Defs>
              <RadialGradient id={glowId} cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor={TWIN.iceGlow} stopOpacity={1} />
                <Stop offset="55%" stopColor={TWIN.iceGlow} stopOpacity={0.35} />
                <Stop offset="100%" stopColor={TWIN.iceGlow} stopOpacity={0} />
              </RadialGradient>
              <SvgLinearGradient id={bodyId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={TWIN.iceFillTop} />
                <Stop offset="1" stopColor={TWIN.iceFillBottom} />
              </SvgLinearGradient>
            </Defs>

            {/* Soft core halo (behind the body) */}
            <AnimatedCircle
              cx={CORE.cx}
              cy={CORE.cy}
              r={92}
              fill={`url(#${glowId})`}
              animatedProps={glowProps}
            />

            {/* Body silhouette */}
            <Circle
              cx={HEAD.cx}
              cy={HEAD.cy}
              r={HEAD.r}
              fill={`url(#${bodyId})`}
              stroke={TWIN.iceLine}
              strokeWidth={1.2}
            />
            <Rect x={72} y={52} width={16} height={20} fill={`url(#${bodyId})`} />
            {[TORSO, LEFT_ARM, RIGHT_ARM, LEFT_LEG, RIGHT_LEG].map((s, i) => (
              <Rect
                key={`body-${i}`}
                x={s.x}
                y={s.y}
                width={s.w}
                height={s.h}
                rx={s.rx}
                fill={`url(#${bodyId})`}
                stroke={TWIN.iceLine}
                strokeWidth={1.2}
              />
            ))}

            {/* Faint static orbit lines */}
            {ORDERED.map((pk) => (
              <Path
                key={`base-${pk}`}
                d={linePath(NODES[pk])}
                stroke={TWIN.iceLineSoft}
                strokeWidth={1}
                fill="none"
              />
            ))}

            {/* Animated data streams to core */}
            {ORDERED.map((pk, i) => (
              <StreamLine
                key={`stream-${pk}`}
                node={NODES[pk]}
                flow={flow}
                phaseOffset={i * 0.25}
              />
            ))}

            {/* Core orb */}
            <Circle cx={CORE.cx} cy={CORE.cy} r={30} fill="rgba(8,10,14,0.55)" />
            <Circle
              cx={CORE.cx}
              cy={CORE.cy}
              r={30}
              fill="none"
              stroke={TWIN.iceLine}
              strokeWidth={1.4}
            />
          </Svg>

          {/* Core overlay (score) */}
          <Pressable
            style={[
              styles.coreOverlay,
              {
                left: px(CORE.cx) - 70,
                top: py(CORE.cy) - 44,
              },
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

          {/* Pillar orbit nodes */}
          {ORDERED.map((pk) => {
            const n = NODES[pk];
            const isLimiting = limitingPillar === pk;
            const val = Math.round(pillarScores[pk] ?? 0);
            return (
              <Pressable
                key={`node-${pk}`}
                style={[
                  styles.nodeWrap,
                  { left: px(n.cx) - 28, top: py(n.cy) - 21 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`${PILLAR_LABEL[pk]} ${val}, öffnen`}
                onPress={() => {
                  tapFeedback();
                  onPillarPress(pk);
                }}
              >
                <View
                  style={[
                    styles.nodeDot,
                    isLimiting && {
                      borderColor: TWIN.orangeRing,
                      backgroundColor: TWIN.orangeSoft,
                    },
                  ]}
                >
                  <Text style={styles.nodeVal}>{val}</Text>
                </View>
                <Text
                  style={[styles.nodeLabel, isLimiting && { color: TWIN.orange }]}
                >
                  {PILLAR_LABEL[pk]}
                </Text>
              </Pressable>
            );
          })}
        </Animated.View>
      </View>

      {/* Footer: status + main driver + twin accuracy */}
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
    marginTop: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  figureBox: {
    width: FW,
    height: FH,
    position: "relative",
  },
  coreOverlay: {
    position: "absolute",
    width: 140,
    alignItems: "center",
    justifyContent: "center",
  },
  coreEyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 8.5,
    letterSpacing: 1.5,
    color: TWIN.textLo,
    marginBottom: 1,
  },
  coreScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 52,
    lineHeight: 56,
    color: TWIN.textHi,
  },
  coreStatus: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: TWIN.textMid,
    marginTop: 1,
  },
  nodeWrap: {
    position: "absolute",
    width: 56,
    alignItems: "center",
  },
  nodeDot: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: TWIN.nodeBg,
    borderWidth: 1.4,
    borderColor: TWIN.nodeRing,
  },
  nodeVal: {
    fontFamily: "Inter_700Bold",
    fontSize: 14,
    color: TWIN.textHi,
  },
  nodeLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 10,
    color: TWIN.textMid,
    marginTop: 3,
  },
  footer: { marginTop: 4 },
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
    backgroundColor: TWIN.iceLine,
  },
  accHint: {
    fontFamily: "Inter_500Medium",
    fontSize: 10.5,
    color: TWIN.textLo,
    marginTop: 6,
  },
});
