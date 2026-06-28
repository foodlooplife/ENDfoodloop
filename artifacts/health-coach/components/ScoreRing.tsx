import React, { useEffect } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  Easing,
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
  ClipPath,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import { categoryLabelDE } from "@/lib/scoreEngine";
import { ScoreCategory } from "@/lib/types";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type OrbPillar = { color: string; value: number };

// The liquid is always dark (a narrow grayscale band by category) so the
// submerged half of the number stays legible in white. Category is read from
// the FILL LEVEL (empty glass = low vitality, full = peak) + number + label.
function liquidForCategory(cat: ScoreCategory, c: ReturnType<typeof useColors>) {
  switch (cat) {
    case "Low":      return c.g4;
    case "Caution":  return c.g3;
    case "Balanced": return c.g2;
    case "Strong":   return c.g1;
    case "Peak":     return "#0B0B0C";
  }
}

export function ScoreRing({
  value,
  category,
  size = 220,
  showInterpretation: _showInterpretation = true,
  pillars: _pillars,
}: {
  value: number;
  category: ScoreCategory;
  size?: number;
  stroke?: number;
  showInterpretation?: boolean;
  pillars?: OrbPillar[];
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const v = Math.max(0, Math.min(100, value));
  const f = v / 100;
  const liquid = liquidForCategory(category, c);

  // Instance-unique SVG ids so concurrently-mounted orbs never collide on
  // clip/gradient defs (e.g. on web during screen transitions).
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = {
    glow: `orbGlow_${uid}`,
    clip: `orbClip_${uid}`,
    above: `above_${uid}`,
    below: `below_${uid}`,
    glass: `glass_${uid}`,
    liquid: `liquidGrad_${uid}`,
    depth: `depth_${uid}`,
  };

  // ── Geometry ──────────────────────────────────────────────────────────────
  const cx = size / 2;
  const cy = size / 2;
  const R = size / 2 - 5; // glass sphere radius (leave room for rim glow)
  const surfaceY = cy + R - f * 2 * R; // final mean liquid line (static per score)
  const amp = Math.min(7, R * 0.07); // wave amplitude
  const amp2 = amp * 0.5;

  const numSize = size * 0.3;
  const numBaseY = cy + numSize * 0.34;
  const labelSize = Math.max(12, size * 0.062);
  const labelY = cy + numSize * 0.58 + labelSize;

  // ── Entry (scale + fade) ──────────────────────────────────────────────────
  const entry = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) { entry.value = 1; return; }
    entry.value = withTiming(1, { duration: 760, easing: Easing.out(Easing.cubic) });
  }, [reduce, entry]);
  const entryStyle = useAnimatedStyle(() => ({
    opacity: entry.value,
    transform: [{ scale: interpolate(entry.value, [0, 1], [0.9, 1]) }],
  }));

  // ── Liquid rise ───────────────────────────────────────────────────────────
  const fill = useSharedValue(reduce ? f : 0);
  useEffect(() => {
    fill.value = reduce
      ? f
      : withTiming(f, { duration: 1500, easing: Easing.out(Easing.cubic) });
  }, [f, fill, reduce]);

  // ── Two wave phases (different speed → organic, non-repeating surface) ─────
  const phase = useSharedValue(0);
  const phase2 = useSharedValue(0);
  useEffect(() => {
    if (reduce) { phase.value = 0; phase2.value = 0; return; }
    phase.value = withRepeat(withTiming(Math.PI * 2, { duration: 4200, easing: Easing.linear }), -1, false);
    phase2.value = withRepeat(withTiming(Math.PI * 2, { duration: 6900, easing: Easing.linear }), -1, false);
  }, [phase, phase2, reduce]);

  const STEPS = 26;
  const waveProps = useAnimatedProps(() => {
    const sY = cy + R - fill.value * 2 * R;
    let d = "";
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS;
      const x = t * size;
      const y =
        sY +
        amp * Math.sin(phase.value + t * Math.PI * 4) +
        amp2 * Math.sin(phase2.value + t * Math.PI * 2);
      d += i === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`;
    }
    d += ` L ${size} ${size + 2} L 0 ${size + 2} Z`;
    return { d };
  });

  // ── Rising bubbles (life inside the liquid) ───────────────────────────────
  const bubbleT = useSharedValue(0);
  useEffect(() => {
    if (reduce) { bubbleT.value = 0; return; }
    bubbleT.value = withRepeat(withTiming(1, { duration: 5200, easing: Easing.linear }), -1, false);
  }, [bubbleT, reduce]);

  const BUBBLES = [
    { x: cx - R * 0.34, r: 2.6, off: 0.0, span: 0.62 },
    { x: cx + R * 0.18, r: 1.9, off: 0.45, span: 0.72 },
    { x: cx + R * 0.42, r: 2.2, off: 0.78, span: 0.55 },
  ];
  const bubble0 = useAnimatedProps(() => bubbleProps(BUBBLES[0], bubbleT.value, cy, R, f));
  const bubble1 = useAnimatedProps(() => bubbleProps(BUBBLES[1], bubbleT.value, cy, R, f));
  const bubble2 = useAnimatedProps(() => bubbleProps(BUBBLES[2], bubbleT.value, cy, R, f));

  // ── Breathing outer glow ──────────────────────────────────────────────────
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduce) { pulse.value = 0; return; }
    pulse.value = withRepeat(
      withTiming(1, { duration: 3600 - f * 1000, easing: Easing.inOut(Easing.sin) }),
      -1, true,
    );
  }, [pulse, f, reduce]);
  const glowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.16, 0.30]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.95, 1.05]) }],
  }));

  // ── Count-up number ───────────────────────────────────────────────────────
  const [shown, setShown] = React.useState(reduce ? v : 0);
  useEffect(() => {
    if (reduce) { setShown(v); return; }
    let raf: number;
    const start = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / 1500);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(v * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [v, reduce]);

  const label = categoryLabelDE(category);

  return (
    <Animated.View
      accessibilityLabel={`Score ${v}, ${label}`}
      style={[
        { width: size, height: size, alignItems: "center", justifyContent: "center" },
        entryStyle,
      ]}
    >
      {/* ── Breathing outer glow ── */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }, glowStyle]}
      >
        <Svg width={size * 1.2} height={size * 1.2}>
          <Defs>
            <RadialGradient id={id.glow} cx="50%" cy="50%" r="50%">
              <Stop offset="0"   stopColor={c.ink} stopOpacity={0.34} />
              <Stop offset="0.55" stopColor={c.ink} stopOpacity={0.10} />
              <Stop offset="1"   stopColor={c.ink} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={size * 0.6} cy={size * 0.6} r={size * 0.6} fill={`url(#${id.glow})`} />
        </Svg>
      </Animated.View>

      {/* ── The orb ── */}
      <Svg width={size} height={size}>
        <Defs>
          <ClipPath id={id.clip}>
            <Circle cx={cx} cy={cy} r={R} />
          </ClipPath>
          <ClipPath id={id.above}>
            <Rect x={0} y={0} width={size} height={surfaceY} />
          </ClipPath>
          <ClipPath id={id.below}>
            <Rect x={0} y={surfaceY} width={size} height={size - surfaceY} />
          </ClipPath>
          {/* Empty-glass volume: lighter at the top, sunken at the base */}
          <RadialGradient id={id.glass} cx="50%" cy="34%" r="72%">
            <Stop offset="0"    stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset="0.6"  stopColor="#FFFFFF" stopOpacity={0.9} />
            <Stop offset="1"    stopColor={c.surfaceSunken} stopOpacity={1} />
          </RadialGradient>
          {/* Liquid sheen: a touch lighter at its top edge */}
          <LinearGradient id={id.liquid} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0"   stopColor={liquid} stopOpacity={0.86} />
            <Stop offset="0.18" stopColor={liquid} stopOpacity={1} />
            <Stop offset="1"   stopColor={liquid} stopOpacity={1} />
          </LinearGradient>
          {/* Base inner shadow for spherical depth */}
          <RadialGradient id={id.depth} cx="50%" cy="92%" r="60%">
            <Stop offset="0"   stopColor="#000000" stopOpacity={0.22} />
            <Stop offset="1"   stopColor="#000000" stopOpacity={0} />
          </RadialGradient>
        </Defs>

        {/* Empty glass body */}
        <Circle cx={cx} cy={cy} r={R} fill={`url(#${id.glass})`} />

        {/* Liquid + bubbles + depth, clipped to the sphere */}
        <AnimatedPath animatedProps={waveProps} fill={`url(#${id.liquid})`} clipPath={`url(#${id.clip})`} />
        <AnimatedCircle animatedProps={bubble0} fill={c.surface} clipPath={`url(#${id.clip})`} />
        <AnimatedCircle animatedProps={bubble1} fill={c.surface} clipPath={`url(#${id.clip})`} />
        <AnimatedCircle animatedProps={bubble2} fill={c.surface} clipPath={`url(#${id.clip})`} />
        <Circle cx={cx} cy={cy} r={R} fill={`url(#${id.depth})`} clipPath={`url(#${id.clip})`} />

        {/* Glass specular highlight (top-left) */}
        <Ellipse
          cx={cx - R * 0.32}
          cy={cy - R * 0.46}
          rx={R * 0.34}
          ry={R * 0.2}
          fill="#FFFFFF"
          opacity={0.5}
          clipPath={`url(#${id.clip})`}
        />

        {/* Rim */}
        <Circle cx={cx} cy={cy} r={R} stroke={c.borderStrong} strokeWidth={1} fill="none" />
        <Circle cx={cx} cy={cy} r={R - 1.5} stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={1} fill="none" />

        {/* ── Number: water-fill two-tone (ink emerged / white submerged) ── */}
        <SvgText
          x={cx}
          y={numBaseY}
          fontFamily="Inter_700Bold"
          fontSize={numSize}
          fill={c.ink}
          textAnchor="middle"
          clipPath={`url(#${id.above})`}
        >
          {shown}
        </SvgText>
        <SvgText
          x={cx}
          y={numBaseY}
          fontFamily="Inter_700Bold"
          fontSize={numSize}
          fill={c.surface}
          textAnchor="middle"
          clipPath={`url(#${id.below})`}
        >
          {shown}
        </SvgText>

        {/* ── Category label: same two-tone treatment ── */}
        <SvgText
          x={cx}
          y={labelY}
          fontFamily="Inter_600SemiBold"
          fontSize={labelSize}
          fill={c.secondary}
          textAnchor="middle"
          letterSpacing={1.5}
          clipPath={`url(#${id.above})`}
        >
          {label.toUpperCase()}
        </SvgText>
        <SvgText
          x={cx}
          y={labelY}
          fontFamily="Inter_600SemiBold"
          fontSize={labelSize}
          fill={c.surface}
          textAnchor="middle"
          letterSpacing={1.5}
          clipPath={`url(#${id.below})`}
        >
          {label.toUpperCase()}
        </SvgText>
      </Svg>
    </Animated.View>
  );
}

/** Worklet-safe bubble position: rises from base to the liquid surface, fading. */
function bubbleProps(
  b: { x: number; r: number; off: number; span: number },
  t: number,
  cy: number,
  R: number,
  f: number,
) {
  "worklet";
  const surfaceY = cy + R - f * 2 * R;
  const baseY = cy + R - 4;
  const local = (t + b.off) % 1; // 0 → 1 cycle
  const within = local / b.span;
  if (within > 1 || f < 0.06) {
    return { cx: b.x, cy: baseY, r: 0, opacity: 0 };
  }
  const y = baseY + (surfaceY - baseY) * within;
  const fade = within < 0.85 ? 0.4 : 0.4 * (1 - (within - 0.85) / 0.15);
  return { cx: b.x, cy: y, r: b.r, opacity: fade };
}
