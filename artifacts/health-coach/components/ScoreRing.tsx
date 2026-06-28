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
  // Monochrome ramp: weaker score = lighter gray, stronger = closer to black.
  switch (cat) {
    case "Low":
      return c.g6;
    case "Caution":
      return c.g5;
    case "Balanced":
      return c.g4;
    case "Strong":
      return c.g2;
    case "Peak":
      return c.g1;
  }
}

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
  /** Optional pillar data; renders slowly-orbiting particles around the orb. */
  pillars?: OrbPillar[];
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const v = Math.max(0, Math.min(100, value));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const accent = colorForCategory(category, c);

  const defaultPillars: OrbPillar[] = [
    { color: c.recover, value: 60 },
    { color: c.move, value: 60 },
    { color: c.fuel, value: 60 },
    { color: c.mind, value: 60 },
  ];
  const orbPillars = pillars && pillars.length ? pillars : defaultPillars;

  // Whole-orb entry: scales up and fades in for an elegant build.
  const entry = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) {
      entry.value = 1;
      return;
    }
    entry.value = withTiming(1, { duration: 720, easing: Easing.out(Easing.cubic) });
  }, [reduce, entry]);
  const entryStyle = useAnimatedStyle(() => ({
    opacity: entry.value,
    transform: [{ scale: interpolate(entry.value, [0, 1], [0.9, 1]) }],
  }));

  // Ring sweep.
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = reduce
      ? v / 100
      : withTiming(v / 100, {
          duration: 1100,
          easing: Easing.out(Easing.cubic),
        });
  }, [v, progress, reduce]);
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  // Reactive breathing glow — lower score breathes slower & dimmer, higher
  // score is brighter & more stable (per the V2 "data-reactivity" spec).
  const pulse = useSharedValue(0);
  const baseOpacity = 0.3 + (v / 100) * 0.2;
  const pulseDuration = 2900 - (v / 100) * 1100;
  useEffect(() => {
    if (reduce) return;
    pulse.value = withRepeat(
      withTiming(1, { duration: pulseDuration, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
  }, [pulse, pulseDuration, reduce]);
  const glowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [baseOpacity, baseOpacity + 0.12]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.95, 1.06]) }],
  }));

  // Slow orbital rotation of the pillar particles.
  const spin = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    spin.value = withRepeat(
      withTiming(360, { duration: 30000, easing: Easing.linear }),
      -1,
      false,
    );
  }, [spin, reduce]);
  const orbitStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value}deg` }],
  }));

  // JS counter for the headline number (avoids reanimated text bridging).
  const [shown, setShown] = React.useState(0);
  useEffect(() => {
    if (reduce) {
      setShown(v);
      return;
    }
    let raf: number;
    const start = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / 1100);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(v * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [v, reduce]);

  const center = size / 2;
  const orbitRadius = radius;
  const innerR = radius - stroke / 2 - 3;

  return (
    <Animated.View
      style={[
        { width: size, height: size, alignItems: "center", justifyContent: "center" },
        entryStyle,
      ]}
    >
      {/* Volumetric glow */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }, glowStyle]}
      >
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id="orbGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={accent} stopOpacity={0.55} />
              <Stop offset="0.6" stopColor={accent} stopOpacity={0.18} />
              <Stop offset="1" stopColor={accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={center} cy={center} r={center} fill="url(#orbGlow)" />
        </Svg>
      </Animated.View>

      {/* Ring */}
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={accent} stopOpacity={0.65} />
            <Stop offset="1" stopColor={accent} stopOpacity={1} />
          </LinearGradient>
          {/* Soft inner light → shadow for a domed, dimensional disc. */}
          <RadialGradient id="orbDome" cx="50%" cy="38%" r="62%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.85} />
            <Stop offset="0.55" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0.05} />
          </RadialGradient>
        </Defs>
        {/* Inner dome fill for depth */}
        <Circle cx={center} cy={center} r={innerR} fill="url(#orbDome)" />
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={c.surfaceSunken}
          strokeWidth={stroke}
          fill="none"
        />
        <AnimatedCircle
          cx={center}
          cy={center}
          r={radius}
          stroke="url(#ringGrad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          animatedProps={animatedProps}
          transform={`rotate(-90 ${center} ${center})`}
        />
        {/* Thin inner contour ring adds a layered, spatial edge. */}
        <Circle
          cx={center}
          cy={center}
          r={innerR}
          stroke={c.border}
          strokeWidth={1}
          fill="none"
        />
      </Svg>

      {/* Orbiting pillar particles */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, orbitStyle]}>
        {orbPillars.map((p, i) => {
          const angle = (i / orbPillars.length) * Math.PI * 2 - Math.PI / 2;
          const dotR = 4 + (Math.max(0, Math.min(100, p.value)) / 100) * 3.5;
          const x = center + orbitRadius * Math.cos(angle);
          const y = center + orbitRadius * Math.sin(angle);
          return (
            <View
              key={i}
              style={{
                position: "absolute",
                left: x - dotR,
                top: y - dotR,
                width: dotR * 2,
                height: dotR * 2,
                borderRadius: dotR,
                backgroundColor: p.color,
                borderWidth: 2,
                borderColor: "#fff",
                shadowColor: p.color,
                shadowOpacity: 0.5,
                shadowRadius: 6,
                shadowOffset: { width: 0, height: 0 },
                elevation: 3,
              }}
            />
          );
        })}
      </Animated.View>

      {/* Headline */}
      <View style={{ position: "absolute", alignItems: "center" }}>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: size * 0.3, color: c.ink, letterSpacing: -1 }}>
          {shown}
        </Text>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: accent, marginTop: -4 }}>
          {categoryLabelDE(category)}
        </Text>
        {showInterpretation ? (
          <Text
            style={{
              fontFamily: "Inter_500Medium",
              fontSize: 12,
              color: c.tertiary,
              marginTop: 4,
              maxWidth: size * 0.7,
              textAlign: "center",
            }}
          >
            {categoryInterpretation(category)}
          </Text>
        ) : null}
      </View>
    </Animated.View>
  );
}
