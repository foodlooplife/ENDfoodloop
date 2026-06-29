import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const CYCLE = 10000;
const MIN_OPACITY = 0.04;
const MAX_OPACITY = 0.12;

function BreathingArc({
  cx,
  cy,
  r,
  delay,
  strokeWidth,
}: {
  cx: number;
  cy: number;
  r: number;
  delay: number;
  strokeWidth: number;
}) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, {
        duration: CYCLE,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true,
    );
  }, [progress]);

  const animatedProps = useAnimatedProps(() => {
    const opacity = MIN_OPACITY + (MAX_OPACITY - MIN_OPACITY) * progress.value;
    return { opacity };
  });

  return (
    <AnimatedCircle
      cx={cx}
      cy={cy}
      r={r}
      stroke="#FFFFFF"
      strokeWidth={strokeWidth}
      fill="none"
      animatedProps={animatedProps}
    />
  );
}

function StaticArc({
  cx,
  cy,
  r,
  strokeWidth,
}: {
  cx: number;
  cy: number;
  r: number;
  strokeWidth: number;
}) {
  return (
    <Circle
      cx={cx}
      cy={cy}
      r={r}
      stroke="#FFFFFF"
      strokeWidth={strokeWidth}
      fill="none"
      opacity={0.06}
    />
  );
}

export function LoginLoopBg({ width, height }: { width: number; height: number }) {
  const reduced = useReducedMotion();
  const cx = width / 2;
  const cy = height * 0.42;

  const arcs = [
    { r: width * 0.32, delay: 0, sw: 0.6 },
    { r: width * 0.44, delay: 1200, sw: 0.5 },
    { r: width * 0.56, delay: 2800, sw: 0.4 },
    { r: width * 0.70, delay: 4200, sw: 0.3 },
  ];

  return (
    <View style={[StyleSheet.absoluteFill, styles.container]} pointerEvents="none">
      <Svg width={width} height={height}>
        {arcs.map((a, i) =>
          reduced ? (
            <StaticArc key={i} cx={cx} cy={cy} r={a.r} strokeWidth={a.sw} />
          ) : (
            <BreathingArc key={i} cx={cx} cy={cy} r={a.r} delay={a.delay} strokeWidth={a.sw} />
          ),
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    zIndex: 0,
  },
});
