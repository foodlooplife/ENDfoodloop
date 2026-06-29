// FoodLoop Digital Twin — animated abstract human silhouette.
//
// An abstract front-facing human body outline (SVG) with four grayscale pillar
// nodes at anatomical zones, Reanimated strokeDashoffset data-stream dots
// flowing from each node toward a central Biological Score orb, and a pulsing
// orb. Follows the same pattern as HealthGraphConstellation.
//
// Reduced-motion: all animations snap to static, no repeat/spring.
// SVG Defs IDs are instance-unique via useId to avoid collisions.

import React, { useEffect, useId } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  Line,
  Path,
  Rect,
  Text as SvgText,
} from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import { PillarKey } from "@/lib/types";
import { withAlpha } from "./ui";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

// ──────────────────────────────────────────────────────────────────────────
// Geometry constants (for a 160×300 viewBox)
// ──────────────────────────────────────────────────────────────────────────
const VW = 160;
const VH = 300;

// Body silhouette pieces
const HEAD = { cx: 80, cy: 32, r: 24 };
const TORSO = { x: 28, y: 70, w: 104, h: 112, rx: 18 };
const LEFT_ARM = { x: 6, y: 74, w: 24, h: 86, rx: 12 };
const RIGHT_ARM = { x: 130, y: 74, w: 24, h: 86, rx: 12 };
const LEFT_LEG = { x: 32, y: 180, w: 40, h: 108, rx: 12 };
const RIGHT_LEG = { x: 88, y: 180, w: 40, h: 108, rx: 12 };

// Pillar node positions (anatomical zones)
const NODES: Record<PillarKey, { cx: number; cy: number }> = {
  mind: { cx: 80, cy: 32 },       // head
  recover: { cx: 64, cy: 104 },   // left chest (heart side)
  fuel: { cx: 96, cy: 152 },      // right abdomen
  move: { cx: 80, cy: 234 },      // mid-legs
};

// Central score orb
const ORB = { cx: 80, cy: 127 };

// Lines from each node to the central orb (as SVG path strings)
function linePath(node: { cx: number; cy: number }): string {
  return `M ${node.cx} ${node.cy} L ${ORB.cx} ${ORB.cy}`;
}

// ──────────────────────────────────────────────────────────────────────────
// Pillar metadata for the figure
// ──────────────────────────────────────────────────────────────────────────
const PILLAR_META_FIGURE: Record<
  PillarKey,
  { label: string; abbr: string }
> = {
  recover: { label: "Recover", abbr: "R" },
  move: { label: "Move", abbr: "M" },
  fuel: { label: "Fuel", abbr: "F" },
  mind: { label: "Mind", abbr: "Ψ" },
};

// ──────────────────────────────────────────────────────────────────────────
// Individual animated stream line
// ──────────────────────────────────────────────────────────────────────────
function StreamLine({
  node,
  flow,
  ink,
  dashLen = 3,
  gapLen = 14,
  duration = 1400,
  phaseOffset = 0,
}: {
  node: { cx: number; cy: number };
  flow: SharedValue<number>;
  ink: string;
  dashLen?: number;
  gapLen?: number;
  duration?: number;
  phaseOffset?: number;
}) {
  const period = dashLen + gapLen;
  const props = useAnimatedProps(() => ({
    strokeDashoffset: period - ((flow.value + phaseOffset) % 1) * period,
  }));
  return (
    <AnimatedPath
      d={linePath(node)}
      stroke={ink}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeDasharray={`${dashLen} ${gapLen}`}
      fill="none"
      animatedProps={props}
    />
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Central orb pulse animation
// ──────────────────────────────────────────────────────────────────────────
function OrbPulse({
  scoreText,
  reduce,
  ink,
  surface,
  uid,
}: {
  scoreText: string;
  reduce: boolean;
  ink: string;
  surface: string;
  uid: string;
}) {
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduce) { pulse.value = 0; return; }
    pulse.value = withRepeat(
      withTiming(1, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(pulse);
  }, [reduce, pulse]);

  const glowProps = useAnimatedProps(() => ({
    r: interpolate(pulse.value, [0, 1], [20, 24]),
    opacity: interpolate(pulse.value, [0, 1], [0.12, 0.22]),
  }));
  const orbProps = useAnimatedProps(() => ({
    r: interpolate(pulse.value, [0, 1], [14, 16]),
  }));

  return (
    <>
      <AnimatedCircle
        cx={ORB.cx}
        cy={ORB.cy}
        fill={ink}
        animatedProps={glowProps}
      />
      <AnimatedCircle
        cx={ORB.cx}
        cy={ORB.cy}
        fill={ink}
        animatedProps={orbProps}
      />
      <SvgText
        x={ORB.cx}
        y={ORB.cy + 5}
        fontFamily="Inter_700Bold"
        fontSize={12}
        fill={surface}
        textAnchor="middle"
      >
        {scoreText}
      </SvgText>
    </>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Props
// ──────────────────────────────────────────────────────────────────────────
export interface DigitalTwinFigureProps {
  /** 0-100 Biological Score shown on the central orb. */
  score: number;
  /** Per-pillar 0-100 scores; determines node fill intensity. */
  pillarScores: Record<PillarKey, number>;
  /** Compact variant (~140 px height) for the Today card. */
  compact?: boolean;
}

// ──────────────────────────────────────────────────────────────────────────
// Component
// ──────────────────────────────────────────────────────────────────────────
export function DigitalTwinFigure({
  score,
  pillarScores,
  compact = false,
}: DigitalTwinFigureProps) {
  const c = useColors();
  const reduce = useReducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");

  // One shared flow value drives all four streams; each stream uses a
  // different phaseOffset so the dots feel independently alive.
  const flow = useSharedValue(0);
  useEffect(() => {
    if (reduce) { cancelAnimation(flow); flow.value = 0; return; }
    flow.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(flow);
  }, [reduce, flow]);

  // Entry fade
  const entry = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) { entry.value = 1; return; }
    entry.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [reduce, entry]);
  const entryStyle = useAnimatedStyle(() => ({ opacity: entry.value }));

  // Node fill: higher pillar score → darker fill (more ink)
  function nodeShade(pk: PillarKey): string {
    const s = pillarScores[pk] ?? 50;
    if (s >= 75) return c.g1;
    if (s >= 60) return c.g2;
    if (s >= 45) return c.g4;
    return c.g6;
  }

  const displayScore = Math.round(Math.max(0, Math.min(100, score)));

  // Scale factor for compact variant
  const containerH = compact ? 140 : 280;
  const scale = containerH / VH;
  const containerW = VW * scale;

  const ORDERED_PILLARS: PillarKey[] = ["mind", "recover", "fuel", "move"];

  return (
    <Animated.View style={[{ width: containerW, height: containerH, alignItems: "center", justifyContent: "center" }, entryStyle]}>
      <Svg
        width={containerW}
        height={containerH}
        viewBox={`0 0 ${VW} ${VH}`}
      >
        {/* ── Body silhouette (background, very light) ── */}
        <Circle cx={HEAD.cx} cy={HEAD.cy} r={HEAD.r} fill={c.surfaceSunken} />
        {/* Neck */}
        <Rect x={72} y={55} width={16} height={16} fill={c.surfaceSunken} />
        <Rect
          x={TORSO.x} y={TORSO.y}
          width={TORSO.w} height={TORSO.h}
          rx={TORSO.rx}
          fill={c.surfaceSunken}
        />
        <Rect
          x={LEFT_ARM.x} y={LEFT_ARM.y}
          width={LEFT_ARM.w} height={LEFT_ARM.h}
          rx={LEFT_ARM.rx}
          fill={c.surfaceSunken}
        />
        <Rect
          x={RIGHT_ARM.x} y={RIGHT_ARM.y}
          width={RIGHT_ARM.w} height={RIGHT_ARM.h}
          rx={RIGHT_ARM.rx}
          fill={c.surfaceSunken}
        />
        <Rect
          x={LEFT_LEG.x} y={LEFT_LEG.y}
          width={LEFT_LEG.w} height={LEFT_LEG.h}
          rx={LEFT_LEG.rx}
          fill={c.surfaceSunken}
        />
        <Rect
          x={RIGHT_LEG.x} y={RIGHT_LEG.y}
          width={RIGHT_LEG.w} height={RIGHT_LEG.h}
          rx={RIGHT_LEG.rx}
          fill={c.surfaceSunken}
        />

        {/* ── Static base lines (faint) ── */}
        {ORDERED_PILLARS.map((pk) => (
          <Path
            key={`base-${pk}`}
            d={linePath(NODES[pk])}
            stroke={c.border}
            strokeWidth={1.5}
            fill="none"
          />
        ))}

        {/* ── Animated data-stream lines ── */}
        {ORDERED_PILLARS.map((pk, i) => (
          <StreamLine
            key={`stream-${pk}`}
            node={NODES[pk]}
            flow={flow}
            ink={nodeShade(pk)}
            phaseOffset={i * 0.25}
          />
        ))}

        {/* ── Central score orb ── */}
        <OrbPulse
          scoreText={String(displayScore)}
          reduce={!!reduce}
          ink={c.ink}
          surface={c.surface}
          uid={uid}
        />

        {/* ── Pillar nodes ── */}
        {ORDERED_PILLARS.map((pk) => {
          const node = NODES[pk];
          const shade = nodeShade(pk);
          const isHead = pk === "mind";
          const r = isHead ? 14 : 12;
          return (
            <React.Fragment key={`node-${pk}`}>
              {/* Node fill circle */}
              <Circle
                cx={node.cx}
                cy={node.cy}
                r={r}
                fill={shade}
                opacity={0.9}
              />
              {/* Node border */}
              <Circle
                cx={node.cx}
                cy={node.cy}
                r={r}
                fill="none"
                stroke={c.border}
                strokeWidth={1}
              />
              {/* Abbr label */}
              {!compact && (
                <SvgText
                  x={node.cx}
                  y={node.cy + 4}
                  fontFamily="Inter_700Bold"
                  fontSize={9}
                  fill={c.surface}
                  textAnchor="middle"
                >
                  {PILLAR_META_FIGURE[pk].abbr}
                </SvgText>
              )}
            </React.Fragment>
          );
        })}
      </Svg>
    </Animated.View>
  );
}
