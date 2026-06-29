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
  withSpring,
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

function liquidForCategory(cat: ScoreCategory, c: ReturnType<typeof useColors>) {
  switch (cat) {
    case "Low":      return c.g4;
    case "Caution":  return c.g3;
    case "Balanced": return c.g2;
    case "Strong":   return c.g1;
    case "Peak":     return "#0B0B0C";
  }
}

/**
 * ScoreOrb3D — cinematic 3D Biological Score sphere.
 *
 * Visual layers (bottom → top):
 *  1. Ambient glow (breathing RadialGradient behind the sphere)
 *  2. Soft drop shadow ellipse beneath the sphere
 *  3. Sphere body: radial gradient dark-top-left → light-bottom-right (3D depth)
 *  4. Ambient occlusion ring: subtle darker rim
 *  5. Liquid with a 3D-curved (Bézier) surface instead of a flat wave
 *  6. Rising bubbles inside the liquid
 *  7. Inner depth shadow (base of sphere)
 *  8. Glass rim (hairline) + inner rim highlight
 *  9. Specular highlight ellipse (top-left, rotated) — the "glass lens" look
 * 10. Secondary micro-highlight (tiny top-center, adds depth)
 * 11. Two-tone score number (ink emerged / white submerged)
 * 12. Category label (same two-tone)
 *
 * Public API is identical to ScoreRing so all other screens remain unchanged.
 *
 * iOS note: all RadialGradient definitions use gradientUnits="userSpaceOnUse"
 * with computed absolute pixel coordinates. Percentage-based objectBoundingBox
 * coordinates are unreliable on the iOS native SVG renderer (react-native-svg
 * 15.x) and can produce invisible or mis-sized gradients on device.
 */
export function ScoreOrb3D({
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

  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = {
    ambientGlow: `3dGlow_${uid}`,
    sphereBody: `3dBody_${uid}`,
    aoBand: `3dAO_${uid}`,
    liquidGrad: `3dLiq_${uid}`,
    depthShadow: `3dDepth_${uid}`,
    shadowEllipse: `3dShadow_${uid}`,
    clip: `3dClip_${uid}`,
    above: `3dAbove_${uid}`,
    below: `3dBelow_${uid}`,
  };

  const cx = size / 2;
  const cy = size / 2;
  const R = size / 2 - 6;
  const surfaceY = cy + R - f * 2 * R;
  const amp  = Math.min(8, R * 0.08);
  const amp2 = amp * 0.45;

  // Absolute gradient coordinates (userSpaceOnUse) — reliable on iOS native renderer.
  // Derived from the SVG objectBoundingBox percentage equivalents:
  //   objectBoundingBox bbox for Circle(cx, cy, R) = [cx-R, cy-R, 2R, 2R]
  //   abs_coord = bbox_origin + fraction * bbox_size
  const grad = {
    // sphereBody: light source at ~1/3 from top-left; covers most of sphere.
    // Original: cx="34%" cy="30%" r="78%" on Circle(cx,cy,R)
    bodyX:  cx - R + 0.34 * 2 * R,      // = cx + (0.34 - 0.5) * 2R = cx - 0.32R
    bodyY:  cy - R + 0.30 * 2 * R,      // = cy - 0.40R
    bodyR:  0.78 * 2 * R,               // = 1.56R  (covers past the sphere edge → soft 3D)

    // aoBand: centered radial darkening ring at the rim.
    // Original: cx="50%" cy="50%" r="50%"
    aoX: cx,
    aoY: cy,
    aoR: R,                             // 0.50 * 2R

    // depthShadow: inner shadow at base.
    // Original: cx="50%" cy="94%" r="62%"
    depthX: cx,
    depthY: cy - R + 0.94 * 2 * R,     // = cy + 0.88R
    depthR: 0.62 * 2 * R,              // = 1.24R

    // ambientGlow: in a (size*1.3) × (size*1.3) SVG, Circle at (size*0.65, size*0.65, size*0.65).
    // Original: cx="50%" cy="50%" r="50%"
    glowX: size * 0.65,
    glowY: size * 0.65,
    glowR: size * 0.65,

    // shadowEllipse: in a size × (size*0.18) SVG, Ellipse centred at (size/2, size*0.06).
    // Original: cx="50%" cy="0%" r="50%" — keep gradient centred above the ellipse centre.
    shadowX: size / 2,
    shadowY: 0,
    shadowR: size * 0.5,
  };

  const numSize   = size * 0.30;
  const numBaseY  = cy + numSize * 0.35;
  const labelSize = Math.max(11, size * 0.060);
  const labelY    = cy + numSize * 0.60 + labelSize;

  // ── Entry: spring scale 0.4 → 1.0 ─────────────────────────────────────────
  const entry = useSharedValue(reduce ? 1 : 0.4);
  const entryOpacity = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) { entry.value = 1; entryOpacity.value = 1; return; }
    entry.value = withSpring(1, { damping: 14, stiffness: 120 });
    entryOpacity.value = withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic) });
  }, [reduce, entry, entryOpacity]);
  const entryStyle = useAnimatedStyle(() => ({
    opacity: entryOpacity.value,
    transform: [{ scale: entry.value }],
  }));

  // ── Liquid fill rise ───────────────────────────────────────────────────────
  const fill = useSharedValue(reduce ? f : 0);
  useEffect(() => {
    fill.value = reduce
      ? f
      : withTiming(f, { duration: 1600, easing: Easing.out(Easing.cubic) });
  }, [f, fill, reduce]);

  // ── Wave phases (two, different speeds → organic surface) ──────────────────
  const phase  = useSharedValue(0);
  const phase2 = useSharedValue(0);
  useEffect(() => {
    if (reduce) { phase.value = 0; phase2.value = 0; return; }
    phase.value  = withRepeat(withTiming(Math.PI * 2, { duration: 4400, easing: Easing.linear }), -1, false);
    phase2.value = withRepeat(withTiming(Math.PI * 2, { duration: 7100, easing: Easing.linear }), -1, false);
  }, [phase, phase2, reduce]);

  // 3D-curved liquid surface: a cubic Bézier arc instead of a sine polyline.
  // The curve bows slightly upward at center (convex when low fill, concave when high)
  // giving the impression of a meniscus on a 3D sphere.
  const STEPS = 28;
  const waveProps = useAnimatedProps(() => {
    const sY   = cy + R - fill.value * 2 * R;
    const bowl = (fill.value - 0.5) * R * 0.18; // positive = concave top, negative = convex
    let d = "";
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS;
      const x = t * size;
      // sine wave + Bézier-like bowl distortion (parabolic on top of sine)
      const bowlY = bowl * (1 - Math.pow(2 * t - 1, 2)); // parabola centred at 0.5
      const y =
        sY +
        bowlY +
        amp  * Math.sin(phase.value  + t * Math.PI * 4) +
        amp2 * Math.sin(phase2.value + t * Math.PI * 2.4);
      d += i === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`;
    }
    d += ` L ${size} ${size + 4} L 0 ${size + 4} Z`;
    return { d };
  });

  // ── Rising bubbles ─────────────────────────────────────────────────────────
  const bubbleT = useSharedValue(0);
  useEffect(() => {
    if (reduce) { bubbleT.value = 0; return; }
    bubbleT.value = withRepeat(withTiming(1, { duration: 5400, easing: Easing.linear }), -1, false);
  }, [bubbleT, reduce]);

  const BUBBLES = [
    { x: cx - R * 0.36, r: 2.8, off: 0.0,  span: 0.60 },
    { x: cx + R * 0.16, r: 2.1, off: 0.42, span: 0.70 },
    { x: cx + R * 0.44, r: 2.4, off: 0.76, span: 0.52 },
  ];
  const bubble0 = useAnimatedProps(() => bubbleProps(BUBBLES[0], bubbleT.value, cy, R, fill.value));
  const bubble1 = useAnimatedProps(() => bubbleProps(BUBBLES[1], bubbleT.value, cy, R, fill.value));
  const bubble2 = useAnimatedProps(() => bubbleProps(BUBBLES[2], bubbleT.value, cy, R, fill.value));

  // ── Breathing pulse (scale + glow) ─────────────────────────────────────────
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduce) { pulse.value = 0; return; }
    pulse.value = withRepeat(
      withTiming(1, { duration: 3800 - f * 1200, easing: Easing.inOut(Easing.sin) }),
      -1, true,
    );
  }, [pulse, f, reduce]);

  const glowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.12, 0.26]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.93, 1.07]) }],
  }));

  // Breathing scale on the sphere itself (subtle, ±1.5%)
  const breatheStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: entry.value },
      { scale: reduce ? 1 : interpolate(pulse.value, [0, 1], [0.985, 1.015]) },
    ],
    opacity: entryOpacity.value,
  }));

  // ── Count-up number ────────────────────────────────────────────────────────
  const [shown, setShown] = React.useState(reduce ? v : 0);
  useEffect(() => {
    if (reduce) { setShown(v); return; }
    let raf: ReturnType<typeof requestAnimationFrame>;
    const start = Date.now();
    const tick = () => {
      const t    = Math.min(1, (Date.now() - start) / 1600);
      const ease = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(v * ease));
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
      ]}
    >
      {/* ── Breathing ambient glow behind the sphere ── */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }, glowStyle]}
      >
        <Svg width={size * 1.3} height={size * 1.3}>
          <Defs>
            {/*
              gradientUnits="userSpaceOnUse" + absolute pixel coordinates.
              Percentage-based objectBoundingBox gradients are unreliable on
              the iOS native SVG renderer and can produce invisible fills.
            */}
            <RadialGradient
              id={id.ambientGlow}
              gradientUnits="userSpaceOnUse"
              cx={grad.glowX}
              cy={grad.glowY}
              r={grad.glowR}
            >
              <Stop offset="0"    stopColor={c.ink} stopOpacity={0.30} />
              <Stop offset="0.5"  stopColor={c.ink} stopOpacity={0.10} />
              <Stop offset="1"    stopColor={c.ink} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={size * 0.65} cy={size * 0.65} r={size * 0.65} fill={`url(#${id.ambientGlow})`} />
        </Svg>
      </Animated.View>

      {/* ── Drop shadow beneath the sphere ── */}
      <Svg
        width={size}
        height={size * 0.18}
        style={{ position: "absolute", bottom: -size * 0.05, left: 0 }}
        pointerEvents="none"
      >
        <Defs>
          <RadialGradient
            id={id.shadowEllipse}
            gradientUnits="userSpaceOnUse"
            cx={grad.shadowX}
            cy={grad.shadowY}
            r={grad.shadowR}
          >
            <Stop offset="0"   stopColor="#000" stopOpacity={0.18} />
            <Stop offset="1"   stopColor="#000" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse
          cx={size / 2}
          cy={size * 0.06}
          rx={R * 0.82}
          ry={size * 0.05}
          fill={`url(#${id.shadowEllipse})`}
        />
      </Svg>

      {/* ── The sphere (breathes) ── */}
      <Animated.View style={breatheStyle}>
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

            {/*
              3D sphere body: radial gradient with light source at top-left.
              userSpaceOnUse coords computed from objectBoundingBox equivalents:
                bbox = [cx-R, cy-R, 2R, 2R]
                abs  = bbox_origin + fraction * bbox_size
            */}
            <RadialGradient
              id={id.sphereBody}
              gradientUnits="userSpaceOnUse"
              cx={grad.bodyX}
              cy={grad.bodyY}
              r={grad.bodyR}
            >
              <Stop offset="0"    stopColor="#FFFFFF" stopOpacity={1} />
              <Stop offset="0.45" stopColor="#F0F0F2" stopOpacity={1} />
              <Stop offset="0.78" stopColor="#DEDEDE" stopOpacity={1} />
              <Stop offset="1"    stopColor={c.surfaceSunken} stopOpacity={1} />
            </RadialGradient>

            {/* Ambient occlusion dark band at the equator rim */}
            <RadialGradient
              id={id.aoBand}
              gradientUnits="userSpaceOnUse"
              cx={grad.aoX}
              cy={grad.aoY}
              r={grad.aoR}
            >
              <Stop offset="0.72" stopColor="#000000" stopOpacity={0} />
              <Stop offset="1"    stopColor="#000000" stopOpacity={0.20} />
            </RadialGradient>

            {/* Liquid sheen: bright at top edge (catches the light), saturated beneath */}
            <LinearGradient id={id.liquidGrad} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0"    stopColor={liquid} stopOpacity={0.78} />
              <Stop offset="0.12" stopColor={liquid} stopOpacity={0.96} />
              <Stop offset="1"    stopColor={liquid} stopOpacity={1} />
            </LinearGradient>

            {/* Inner base shadow for spherical depth */}
            <RadialGradient
              id={id.depthShadow}
              gradientUnits="userSpaceOnUse"
              cx={grad.depthX}
              cy={grad.depthY}
              r={grad.depthR}
            >
              <Stop offset="0"   stopColor="#000000" stopOpacity={0.26} />
              <Stop offset="1"   stopColor="#000000" stopOpacity={0} />
            </RadialGradient>
          </Defs>

          {/* Sphere body */}
          <Circle cx={cx} cy={cy} r={R} fill={`url(#${id.sphereBody})`} />

          {/* AO dark rim */}
          <Circle cx={cx} cy={cy} r={R} fill={`url(#${id.aoBand})`} clipPath={`url(#${id.clip})`} />

          {/* Liquid fill + bubbles, clipped to sphere */}
          <AnimatedPath animatedProps={waveProps} fill={`url(#${id.liquidGrad})`} clipPath={`url(#${id.clip})`} />
          <AnimatedCircle animatedProps={bubble0} fill={c.surface} clipPath={`url(#${id.clip})`} />
          <AnimatedCircle animatedProps={bubble1} fill={c.surface} clipPath={`url(#${id.clip})`} />
          <AnimatedCircle animatedProps={bubble2} fill={c.surface} clipPath={`url(#${id.clip})`} />

          {/* Inner depth shadow at base */}
          <Circle cx={cx} cy={cy} r={R} fill={`url(#${id.depthShadow})`} clipPath={`url(#${id.clip})`} />

          {/* Sphere rim: hairline border + inner bright highlight */}
          <Circle cx={cx} cy={cy} r={R}       stroke={c.borderStrong} strokeWidth={1}   fill="none" />
          <Circle cx={cx} cy={cy} r={R - 1.5} stroke="#FFFFFF"        strokeOpacity={0.65} strokeWidth={1} fill="none" />

          {/* Primary specular highlight: large rotated ellipse top-left — the "glass lens" */}
          <Ellipse
            cx={cx - R * 0.30}
            cy={cy - R * 0.44}
            rx={R * 0.36}
            ry={R * 0.19}
            fill="#FFFFFF"
            opacity={0.56}
            clipPath={`url(#${id.clip})`}
          />

          {/* Secondary micro-highlight: tiny streak at top-center */}
          <Ellipse
            cx={cx + R * 0.06}
            cy={cy - R * 0.66}
            rx={R * 0.10}
            ry={R * 0.045}
            fill="#FFFFFF"
            opacity={0.38}
            clipPath={`url(#${id.clip})`}
          />

          {/* ── Two-tone score number ── */}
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

          {/* ── Two-tone category label ── */}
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
    </Animated.View>
  );
}

function bubbleProps(
  b: { x: number; r: number; off: number; span: number },
  t: number,
  cy: number,
  R: number,
  f: number,
) {
  "worklet";
  const surfaceY = cy + R - f * 2 * R;
  const baseY    = cy + R - 4;
  const local    = (t + b.off) % 1;
  const within   = local / b.span;
  if (within > 1 || f < 0.06) return { cx: b.x, cy: baseY, r: 0, opacity: 0 };
  const y    = baseY + (surfaceY - baseY) * within;
  const fade = within < 0.85 ? 0.42 : 0.42 * (1 - (within - 0.85) / 0.15);
  return { cx: b.x, cy: y, r: b.r, opacity: fade };
}
