import React, { useEffect } from "react";
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Rect } from "react-native-svg";

import { useColors } from "@/hooks/useColors";

const AnimatedRect = Animated.createAnimatedComponent(Rect);

/**
 * Monochrome, phone-battery-style gauge for the Biological Score.
 * Fill level == score (0–100 %). Purely a visualization — never
 * recomputes the score. `neutral` renders an empty/dashed placeholder
 * for the `pendingProviderSwitch` transient state.
 */
export function BatteryGauge({
  value,
  width = 76,
  height = 34,
  neutral = false,
}: {
  value: number;
  width?: number;
  height?: number;
  neutral?: boolean;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const v = Math.max(0, Math.min(100, value));
  const f = v / 100;

  const nubW = Math.max(4, height * 0.16);
  const nubH = height * 0.42;
  const bodyW = width - nubW;
  const pad = Math.max(2.5, height * 0.09);
  const bodyRadius = height * 0.22;
  const fillRadius = Math.max(0, bodyRadius - pad * 0.5);
  const innerW = bodyW - pad * 2;
  const innerH = height - pad * 2;

  const fill = useSharedValue(reduce || neutral ? (neutral ? 0 : f) : 0);
  useEffect(() => {
    const target = neutral ? 0 : f;
    fill.value = reduce ? target : withTiming(target, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [f, neutral, reduce, fill]);

  const fillProps = useAnimatedProps(() => ({
    width: Math.max(0, innerW * fill.value),
  }));

  const casingColor = neutral ? c.tertiary : c.ink;
  const fillColor = neutral ? c.tertiary : c.ink;

  return (
    <Svg
      width={width}
      height={height}
      accessibilityLabel={neutral ? "Score wird aktualisiert" : `Akkustand ${v} Prozent`}
    >
      {/* Casing */}
      <Rect
        x={0.5}
        y={0.5}
        width={bodyW - 1}
        height={height - 1}
        rx={bodyRadius}
        ry={bodyRadius}
        fill="none"
        stroke={casingColor}
        strokeOpacity={neutral ? 0.45 : 1}
        strokeWidth={2}
        strokeDasharray={neutral ? `${height * 0.28} ${height * 0.22}` : undefined}
      />
      {/* Positive terminal nub */}
      <Rect
        x={bodyW - 0.5}
        y={(height - nubH) / 2}
        width={nubW}
        height={nubH}
        rx={nubW * 0.4}
        ry={nubW * 0.4}
        fill={casingColor}
        opacity={neutral ? 0.45 : 1}
      />
      {/* Fill level */}
      {!neutral && (
        <AnimatedRect
          x={pad}
          y={pad}
          height={innerH}
          rx={fillRadius}
          ry={fillRadius}
          fill={fillColor}
          animatedProps={fillProps}
        />
      )}
    </Svg>
  );
}
