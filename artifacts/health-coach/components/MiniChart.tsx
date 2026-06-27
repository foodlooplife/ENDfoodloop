import React from "react";
import { View } from "react-native";
import Svg, { Polyline } from "react-native-svg";

interface MiniChartProps {
  data: number[];
  width: number;
  height: number;
  color: string;
}

export function MiniChart({ data, width, height, color }: MiniChartProps) {
  if (!data.length) return <View style={{ width, height }} />;

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const stepX = width / (data.length - 1);

  const points = data
    .map((v, i) => {
      const x = i * stepX;
      const y = height - ((v - min) / range) * height;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <Svg width={width} height={height}>
      <Polyline points={points} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
