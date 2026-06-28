import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
} from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import { categoryInterpretation, categoryLabelDE } from "@/lib/scoreEngine";
import { ScoreCategory } from "@/lib/types";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type OrbPillar = { color: string; value: number };

function colorForCategory(cat: ScoreCategory, c: ReturnType<typeof useColors>) {
  switch (cat) {
    case "Low":      return c.g6;
    case "Caution":  return c.g5;
    case "Balanced": return c.g4;
    case "Strong":   return c.g2;
    case "Peak":     return c.g1;
  }
}

// ─── Ring config ────────────────────────────────────────────────────────────
const RINGS = [
  // outermost: thin dashed halo, clockwise slow, tilted (scaleY depth)
  { offsetFactor: 0.08, stroke: 1.5, dashes: 28, duration: 58000, dir: 1,  opacity: 0.35, scaleY: 0.82 },
  // second ring: medium dashes, counter-clockwise
  { offsetFactor: 0.04, stroke: 2.5, dashes: 18, duration: 34000, dir: -1, opacity: 0.50, scaleY: 1 },
  // main progress arc ring: handled separately
  // inner spinning ring: fast, thin
  { offsetFactor: -0.12, stroke: 1.5, dashes: 10, duration: 12000, dir: 1, opacity: 0.40, scaleY: 1 },
];

export function ScoreRing({
  value,
  category,
  size = 220,
  stroke = 16,
  showInterpretation = true,
  pillars,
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
  const accent = colorForCategory(category, c);

  const mainRadius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * mainRadius;
  const center = size / 2;

  // ── Entry ────────────────────────────────────────────────────────────────
  const entry = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) { entry.value = 1; return; }
    entry.value = withTiming(1, { duration: 800, easing: Easing.out(Easing.cubic) });
  }, [reduce, entry]);
  const entryStyle = useAnimatedStyle(() => ({
    opacity: entry.value,
    transform: [{ scale: interpolate(entry.value, [0, 1], [0.88, 1]) }],
  }));

  // ── Main progress arc sweep ──────────────────────────────────────────────
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = reduce
      ? v / 100
      : withTiming(v / 100, { duration: 1200, easing: Easing.out(Easing.cubic) });
  }, [v, progress, reduce]);
  const arcProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  // ── Reactive breathing glow ──────────────────────────────────────────────
  const pulse = useSharedValue(0);
  const baseOpacity = 0.28 + (v / 100) * 0.22;
  const pulseDuration = 3200 - (v / 100) * 1200;
  useEffect(() => {
    if (reduce) return;
    pulse.value = withRepeat(
      withTiming(1, { duration: pulseDuration, easing: Easing.inOut(Easing.sin) }),
      -1, true,
    );
  }, [pulse, pulseDuration, reduce]);
  const glowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [baseOpacity, baseOpacity + 0.14]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.93, 1.07]) }],
  }));

  // ── Inner radial energy pulse ─────────────────────────────────────────────
  const innerPulse = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    innerPulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 1800, easing: Easing.in(Easing.quad) }),
      ),
      -1, false,
    );
  }, [innerPulse, reduce]);
  const innerGlowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(innerPulse.value, [0, 1], [0.06, 0.22]),
    transform: [{ scale: interpolate(innerPulse.value, [0, 1], [0.6, 0.95]) }],
  }));

  // ── Rotating decorator rings ─────────────────────────────────────────────
  const spins = [
    useSharedValue(0),
    useSharedValue(0),
    useSharedValue(0),
  ];
  useEffect(() => {
    if (reduce) return;
    RINGS.forEach((ring, i) => {
      spins[i].value = withRepeat(
        withTiming(ring.dir * 360, {
          duration: ring.duration,
          easing: Easing.linear,
        }),
        -1, false,
      );
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);

  const ringStyles = [
    useAnimatedStyle(() => ({ transform: [{ rotate: `${spins[0].value}deg` }, { scaleY: RINGS[0].scaleY }] })),
    useAnimatedStyle(() => ({ transform: [{ rotate: `${spins[1].value}deg` }] })),
    useAnimatedStyle(() => ({ transform: [{ rotate: `${spins[2].value}deg` }] })),
  ];

  // ── Pillar orbital dots – slow rotation ──────────────────────────────────
  const orbSpin = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    orbSpin.value = withRepeat(
      withTiming(360, { duration: 32000, easing: Easing.linear }),
      -1, false,
    );
  }, [orbSpin, reduce]);
  const orbitStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${orbSpin.value}deg` }] }));

  // ── Count-up number ──────────────────────────────────────────────────────
  const [shown, setShown] = React.useState(reduce ? v : 0);
  useEffect(() => {
    if (reduce) { setShown(v); return; }
    let raf: number;
    const start = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / 1200);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(v * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [v, reduce]);

  // ── Pillar dots config ────────────────────────────────────────────────────
  const defaultPillars: OrbPillar[] = [
    { color: c.g3, value: 60 },
    { color: c.g3, value: 60 },
    { color: c.g3, value: 60 },
    { color: c.g3, value: 60 },
  ];
  const orbPillars = pillars?.length ? pillars : defaultPillars;
  const orbitR = mainRadius + stroke / 2 + 10;
  const innerR = mainRadius - stroke / 2 - 3;

  return (
    <Animated.View
      style={[
        { width: size, height: size, alignItems: "center", justifyContent: "center" },
        entryStyle,
      ]}
    >
      {/* ── Outer breathing volumetric glow ── */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }, glowStyle]}
      >
        <Svg width={size * 1.15} height={size * 1.15}>
          <Defs>
            <RadialGradient id="outerGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0"   stopColor={accent} stopOpacity={0.45} />
              <Stop offset="0.5" stopColor={accent} stopOpacity={0.14} />
              <Stop offset="1"   stopColor={accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={size * 1.15 / 2} cy={size * 1.15 / 2} r={size * 1.15 / 2} fill="url(#outerGlow)" />
        </Svg>
      </Animated.View>

      {/* ── Inner radial energy burst ── */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }, innerGlowStyle]}
      >
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id="innerBurst" cx="50%" cy="50%" r="50%">
              <Stop offset="0"   stopColor={accent} stopOpacity={1} />
              <Stop offset="0.4" stopColor={accent} stopOpacity={0.5} />
              <Stop offset="1"   stopColor={accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={center} cy={center} r={innerR * 0.8} fill="url(#innerBurst)" />
        </Svg>
      </Animated.View>

      {/* ── Decorator ring 0: outermost dashed halo (tilted) ── */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }, ringStyles[0]]}
      >
        <Svg width={size} height={size}>
          {Array.from({ length: RINGS[0].dashes }).map((_, i) => {
            const r = mainRadius + stroke * RINGS[0].offsetFactor * (size / 8) + 14;
            const totalArc = 2 * Math.PI * r;
            const dashLen = totalArc / RINGS[0].dashes * 0.5;
            const gapLen  = totalArc / RINGS[0].dashes * 0.5;
            return i === 0 ? (
              <Circle
                key={i}
                cx={center} cy={center} r={r}
                stroke={accent}
                strokeWidth={RINGS[0].stroke}
                strokeDasharray={`${dashLen} ${gapLen}`}
                strokeOpacity={RINGS[0].opacity}
                fill="none"
              />
            ) : null;
          })}
          {(() => {
            const r = mainRadius + 14;
            const totalArc = 2 * Math.PI * r;
            const dashLen = totalArc / RINGS[0].dashes * 0.45;
            const gapLen  = totalArc / RINGS[0].dashes * 0.55;
            return (
              <Circle
                cx={center} cy={center} r={r}
                stroke={accent}
                strokeWidth={RINGS[0].stroke}
                strokeDasharray={`${dashLen} ${gapLen}`}
                strokeOpacity={RINGS[0].opacity}
                fill="none"
              />
            );
          })()}
        </Svg>
      </Animated.View>

      {/* ── Decorator ring 1: medium counter-clockwise ── */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }, ringStyles[1]]}
      >
        <Svg width={size} height={size}>
          {(() => {
            const r = mainRadius - stroke - 8;
            const totalArc = 2 * Math.PI * r;
            const dashLen = totalArc / RINGS[1].dashes * 0.4;
            const gapLen  = totalArc / RINGS[1].dashes * 0.6;
            return (
              <Circle
                cx={center} cy={center} r={r}
                stroke={accent}
                strokeWidth={RINGS[1].stroke}
                strokeDasharray={`${dashLen} ${gapLen}`}
                strokeOpacity={RINGS[1].opacity}
                fill="none"
              />
            );
          })()}
        </Svg>
      </Animated.View>

      {/* ── Main SVG: dome fill + track + progress arc + contour ── */}
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="arcGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={accent} stopOpacity={0.6} />
            <Stop offset="1" stopColor={accent} stopOpacity={1} />
          </LinearGradient>
          <RadialGradient id="dome" cx="50%" cy="36%" r="64%">
            <Stop offset="0"    stopColor="#FFFFFF" stopOpacity={0.9} />
            <Stop offset="0.5"  stopColor="#FFFFFF" stopOpacity={0.1} />
            <Stop offset="1"    stopColor="#000000" stopOpacity={0.04} />
          </RadialGradient>
        </Defs>
        {/* Domed glass fill */}
        <Circle cx={center} cy={center} r={innerR}        fill="url(#dome)" />
        {/* Track */}
        <Circle cx={center} cy={center} r={mainRadius}    stroke={c.surfaceSunken} strokeWidth={stroke} fill="none" />
        {/* Progress arc */}
        <AnimatedCircle
          cx={center} cy={center} r={mainRadius}
          stroke="url(#arcGrad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          animatedProps={arcProps}
          transform={`rotate(-90 ${center} ${center})`}
        />
        {/* Inner contour ring */}
        <Circle cx={center} cy={center} r={innerR}        stroke={c.border} strokeWidth={0.75} fill="none" />
        {/* Outer contour ring */}
        <Circle cx={center} cy={center} r={mainRadius + stroke / 2 + 1} stroke={c.border} strokeWidth={0.5} fill="none" />
      </Svg>

      {/* ── Decorator ring 2: inner fast spinner ── */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }, ringStyles[2]]}
      >
        <Svg width={size} height={size}>
          {(() => {
            const r = innerR * 0.72;
            const totalArc = 2 * Math.PI * r;
            const dashLen = totalArc / RINGS[2].dashes * 0.35;
            const gapLen  = totalArc / RINGS[2].dashes * 0.65;
            return (
              <Circle
                cx={center} cy={center} r={r}
                stroke={accent}
                strokeWidth={RINGS[2].stroke}
                strokeDasharray={`${dashLen} ${gapLen}`}
                strokeOpacity={RINGS[2].opacity}
                fill="none"
              />
            );
          })()}
        </Svg>
      </Animated.View>

      {/* ── Orbiting pillar dots ── */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, orbitStyle]}>
        {orbPillars.map((p, i) => {
          const angle = (i / orbPillars.length) * Math.PI * 2 - Math.PI / 2;
          const dotR  = 3.5 + (Math.max(0, Math.min(100, p.value)) / 100) * 3;
          const x = center + orbitR * Math.cos(angle);
          const y = center + orbitR * Math.sin(angle);
          return (
            <View
              key={i}
              style={{
                position: "absolute",
                left: x - dotR,
                top:  y - dotR,
                width:  dotR * 2,
                height: dotR * 2,
                borderRadius: dotR,
                backgroundColor: p.color,
                borderWidth: 1.5,
                borderColor: "#fff",
                shadowColor: p.color,
                shadowOpacity: 0.6,
                shadowRadius: 5,
                shadowOffset: { width: 0, height: 0 },
                elevation: 3,
              }}
            />
          );
        })}
      </Animated.View>

      {/* ── Center headline ── */}
      <View style={{ position: "absolute", alignItems: "center", pointerEvents: "none" }}>
        <Text
          style={{
            fontFamily: "Inter_700Bold",
            fontSize: size * 0.3,
            color: c.ink,
            letterSpacing: -1.5,
            lineHeight: size * 0.32,
          }}
        >
          {shown}
        </Text>
        <Text
          style={{
            fontFamily: "Inter_600SemiBold",
            fontSize: 14,
            color: accent,
            marginTop: -2,
            letterSpacing: 0.3,
          }}
        >
          {categoryLabelDE(category)}
        </Text>
        {showInterpretation ? (
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 11,
              color: c.tertiary,
              marginTop: 5,
              maxWidth: size * 0.64,
              textAlign: "center",
              lineHeight: 15,
            }}
          >
            {categoryInterpretation(category)}
          </Text>
        ) : null}
      </View>
    </Animated.View>
  );
}
