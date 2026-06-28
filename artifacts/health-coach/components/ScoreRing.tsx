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
  Ellipse,
  G,
  LinearGradient,
  RadialGradient,
  Stop,
} from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import { categoryInterpretation, categoryLabelDE } from "@/lib/scoreEngine";
import { ScoreCategory } from "@/lib/types";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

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

// ─── 4D gyroscope rings ───────────────────────────────────────────────────────
// Three great-circle wireframe rings, each tilted on a different axis and
// "spinning" in 3D by collapsing their vertical radius through |cos(t)| — the
// exact projection of a circle rotating in space. Phase-offset + different
// speeds give a true gyroscope/atom feel; depth is sold by a solid core disc
// the rings pass behind, plus opacity that dims as each ring turns edge-on.
const GYRO = [
  { axis: 0,   duration: 9000  },
  { axis: 60,  duration: 12500 },
  { axis: 120, duration: 7200  },
];
const FLAT_MIN = 0.12; // never fully collapse — keeps a sliver visible edge-on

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
  const rCore  = mainRadius * 0.58;          // solid core the rings pass behind
  const rGyro  = mainRadius - stroke / 2 - 4; // wireframe sphere radius

  // ── Entry ────────────────────────────────────────────────────────────────
  const entry = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) { entry.value = 1; return; }
    entry.value = withTiming(1, { duration: 850, easing: Easing.out(Easing.cubic) });
  }, [reduce, entry]);
  const entryStyle = useAnimatedStyle(() => ({
    opacity: entry.value,
    transform: [{ scale: interpolate(entry.value, [0, 1], [0.86, 1]) }],
  }));

  // ── Main progress arc sweep (the equator / score boundary) ────────────────
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = reduce
      ? v / 100
      : withTiming(v / 100, { duration: 1300, easing: Easing.out(Easing.cubic) });
  }, [v, progress, reduce]);
  const arcProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  // ── Reactive breathing glow ──────────────────────────────────────────────
  const pulse = useSharedValue(0);
  const baseOpacity = 0.26 + (v / 100) * 0.22;
  const pulseDuration = 3400 - (v / 100) * 1300;
  useEffect(() => {
    if (reduce) { pulse.value = 0; return; } // assigning a value cancels any running loop
    pulse.value = withRepeat(
      withTiming(1, { duration: pulseDuration, easing: Easing.inOut(Easing.sin) }),
      -1, true,
    );
  }, [pulse, pulseDuration, reduce]);
  const glowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [baseOpacity, baseOpacity + 0.16]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.92, 1.08]) }],
  }));

  // ── Inner radial energy burst ─────────────────────────────────────────────
  const innerPulse = useSharedValue(0);
  useEffect(() => {
    if (reduce) { innerPulse.value = 0; return; }
    innerPulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1900, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 1900, easing: Easing.in(Easing.quad) }),
      ),
      -1, false,
    );
  }, [innerPulse, reduce]);
  const innerGlowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(innerPulse.value, [0, 1], [0.05, 0.20]),
    transform: [{ scale: interpolate(innerPulse.value, [0, 1], [0.55, 0.92]) }],
  }));

  // ── Gyroscope phases (one continuous clock per ring) ──────────────────────
  const g0 = useSharedValue(0);
  const g1 = useSharedValue(0);
  const g2 = useSharedValue(0);
  useEffect(() => {
    if (reduce) { g0.value = 0; g1.value = 0; g2.value = 0; return; }
    g0.value = withRepeat(withTiming(2 * Math.PI, { duration: GYRO[0].duration, easing: Easing.linear }), -1, false);
    g1.value = withRepeat(withTiming(2 * Math.PI, { duration: GYRO[1].duration, easing: Easing.linear }), -1, false);
    g2.value = withRepeat(withTiming(2 * Math.PI, { duration: GYRO[2].duration, easing: Easing.linear }), -1, false);
  }, [g0, g1, g2, reduce]);

  const gyro0 = useAnimatedProps(() => {
    const k = Math.abs(Math.cos(g0.value));
    return { ry: rGyro * (FLAT_MIN + (1 - FLAT_MIN) * k), strokeOpacity: 0.22 + 0.5 * k };
  });
  const gyro1 = useAnimatedProps(() => {
    const k = Math.abs(Math.cos(g1.value));
    return { ry: rGyro * (FLAT_MIN + (1 - FLAT_MIN) * k), strokeOpacity: 0.22 + 0.5 * k };
  });
  const gyro2 = useAnimatedProps(() => {
    const k = Math.abs(Math.cos(g2.value));
    return { ry: rGyro * (FLAT_MIN + (1 - FLAT_MIN) * k), strokeOpacity: 0.22 + 0.5 * k };
  });

  // A bright node truly orbiting the fastest ring: parametric point on the
  // ellipse (cx=cos, cy=sin·flattened-ry), dimming/shrinking as it goes "behind".
  const nodeProps = useAnimatedProps(() => {
    const a = g2.value;
    const k = Math.abs(Math.cos(a));
    const ry = rGyro * (FLAT_MIN + (1 - FLAT_MIN) * k);
    const front = Math.sin(a) > 0; // lower half reads as "in front" of the core
    return {
      cx: center + rGyro * Math.cos(a),
      cy: center + ry * Math.sin(a),
      r: 2.4 + 2.2 * k,
      fillOpacity: front ? 0.95 : 0.3,
    };
  });

  // ── Whole-gyro slow yaw for extra dimensionality ──────────────────────────
  const yaw = useSharedValue(0);
  useEffect(() => {
    if (reduce) { yaw.value = 0; return; }
    yaw.value = withRepeat(withTiming(360, { duration: 46000, easing: Easing.linear }), -1, false);
  }, [yaw, reduce]);
  const yawStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${yaw.value}deg` }] }));

  // ── Count-up number ──────────────────────────────────────────────────────
  const [shown, setShown] = React.useState(reduce ? v : 0);
  useEffect(() => {
    if (reduce) { setShown(v); return; }
    let raf: number;
    const start = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / 1300);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(v * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [v, reduce]);

  // ── Pillar ticks on the outer arc ─────────────────────────────────────────
  const defaultPillars: OrbPillar[] = [
    { color: c.g3, value: 60 },
    { color: c.g3, value: 60 },
    { color: c.g3, value: 60 },
    { color: c.g3, value: 60 },
  ];
  const orbPillars = pillars?.length ? pillars : defaultPillars;
  const tickR = mainRadius + stroke / 2 + 9;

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

      {/* ── Gyroscope wireframe sphere (behind the core) ── */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }, yawStyle]}
      >
        <Svg width={size} height={size}>
          <G rotation={GYRO[0].axis} origin={`${center}, ${center}`}>
            <AnimatedEllipse
              cx={center} cy={center} rx={rGyro}
              stroke={accent} strokeWidth={1.6} fill="none"
              animatedProps={gyro0}
            />
          </G>
          <G rotation={GYRO[1].axis} origin={`${center}, ${center}`}>
            <AnimatedEllipse
              cx={center} cy={center} rx={rGyro}
              stroke={accent} strokeWidth={1.6} fill="none"
              animatedProps={gyro1}
            />
          </G>
          <G rotation={GYRO[2].axis} origin={`${center}, ${center}`}>
            <AnimatedEllipse
              cx={center} cy={center} rx={rGyro}
              stroke={accent} strokeWidth={1.6} fill="none"
              animatedProps={gyro2}
            />
            {/* node riding ring 2 */}
            <AnimatedCircle
              cx={center + rGyro} cy={center} r={3}
              fill={accent}
              animatedProps={nodeProps}
            />
          </G>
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
          <Circle cx={center} cy={center} r={rCore * 0.9} fill="url(#innerBurst)" />
        </Svg>
      </Animated.View>

      {/* ── Solid domed core (occludes ring middles → depth) ── */}
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="core" cx="50%" cy="34%" r="68%">
            <Stop offset="0"    stopColor="#FFFFFF" stopOpacity={0.98} />
            <Stop offset="0.55" stopColor="#FFFFFF" stopOpacity={0.86} />
            <Stop offset="1"    stopColor={c.surfaceSunken} stopOpacity={0.96} />
          </RadialGradient>
        </Defs>
        <Circle cx={center} cy={center} r={rCore} fill="url(#core)" />
        <Circle cx={center} cy={center} r={rCore} stroke={c.border} strokeWidth={0.75} fill="none" />
      </Svg>

      {/* ── Main SVG: track + progress arc (the score equator) ── */}
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="arcGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={accent} stopOpacity={0.6} />
            <Stop offset="1" stopColor={accent} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        {/* Track */}
        <Circle cx={center} cy={center} r={mainRadius} stroke={c.surfaceSunken} strokeWidth={stroke} fill="none" />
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
        {/* Outer hairline contour */}
        <Circle cx={center} cy={center} r={mainRadius + stroke / 2 + 1} stroke={c.border} strokeWidth={0.5} fill="none" />
      </Svg>

      {/* ── Pillar ticks on the outer arc ── */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {orbPillars.map((p, i) => {
          const angle = (i / orbPillars.length) * Math.PI * 2 - Math.PI / 2;
          const dotR  = 2.5 + (Math.max(0, Math.min(100, p.value)) / 100) * 2.5;
          const x = center + tickR * Math.cos(angle);
          const y = center + tickR * Math.sin(angle);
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
                borderWidth: 1,
                borderColor: "#fff",
              }}
            />
          );
        })}
      </View>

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
              maxWidth: size * 0.58,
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
