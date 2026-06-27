import React, { useEffect } from "react";
import { Text, View } from "react-native";
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withTiming,
  Easing,
} from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import { categoryInterpretation, categoryLabelDE } from "@/lib/scoreEngine";
import { ScoreCategory } from "@/lib/types";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function colorForCategory(cat: ScoreCategory, c: ReturnType<typeof useColors>) {
  switch (cat) {
    case "Low":
      return c.red;
    case "Caution":
      return c.orange;
    case "Balanced":
      return c.blue;
    case "Strong":
      return c.green;
    case "Peak":
      return c.indigo;
  }
}

export function ScoreRing({
  value,
  category,
  size = 220,
  stroke = 16,
  showInterpretation = true,
}: {
  value: number;
  category: ScoreCategory;
  size?: number;
  stroke?: number;
  showInterpretation?: boolean;
}) {
  const c = useColors();
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(value / 100, {
      duration: 1100,
      easing: Easing.out(Easing.cubic),
    });
  }, [value, progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  const [shown, setShown] = React.useState(0);
  useEffect(() => {
    // simple JS counter to avoid reanimated text bridging complexity
    let raf: number;
    const start = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / 1100);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(value * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [value]);

  const accent = colorForCategory(category, c);

  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={accent} stopOpacity={0.65} />
            <Stop offset="1" stopColor={accent} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={c.surfaceSunken}
          strokeWidth={stroke}
          fill="none"
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="url(#ringGrad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          animatedProps={animatedProps}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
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
    </View>
  );
}
