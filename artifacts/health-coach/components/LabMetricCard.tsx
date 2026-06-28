import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import {
  computeLabStats,
  formatLabDelta,
  formatLabValue,
  isImprovement,
  metricInfluence,
} from "@/lib/labTimeline";
import { LabMetric } from "@/lib/types";
import { Card, tapFeedback, withAlpha } from "./ui";

type Feat = React.ComponentProps<typeof Feather>["name"];

const WINDOWS = [
  { key: 30, label: "30 T" },
  { key: 90, label: "90 T" },
] as const;

const H = 116;
const PAD_TOP = 12;
const PAD_BOTTOM = 12;

/**
 * One Lab Timeline metric: monochrome SVG line chart with a per-metric time
 * window toggle (30/90 days) and a Min/Ø/Max + trend readout. Strictly
 * grayscale; hierarchy via shade + weight only.
 */
export function LabMetricCard({ metric }: { metric: LabMetric }) {
  const c = useColors();
  const [win, setWin] = useState<number>(90);
  const [width, setWidth] = useState(0);

  const data = useMemo(() => metric.series.slice(-win), [metric.series, win]);
  const stats = useMemo(() => computeLabStats(metric.series, win), [metric.series, win]);
  const improved = isImprovement(metric, stats);

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const geom = useMemo(() => {
    if (width <= 0 || data.length === 0) return null;
    const vals = data.map((d) => d.value);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const pad = (hi - lo) * 0.12 || 1;
    const min = lo - pad;
    const span = Math.max(1e-6, hi + pad - min);
    const innerH = H - PAD_TOP - PAD_BOTTOM;
    const x = (i: number) => (data.length === 1 ? width / 2 : (i / (data.length - 1)) * width);
    const y = (v: number) => PAD_TOP + (1 - (v - min) / span) * innerH;
    const pts = data.map((d, i) => ({ x: x(i), y: y(d.value) }));
    const line = pts
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");
    const area = `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${H - PAD_BOTTOM} L ${pts[0].x.toFixed(1)} ${H - PAD_BOTTOM} Z`;
    const avgY = y(stats.avg);
    return { line, area, avgY, last: pts[pts.length - 1] };
  }, [width, data, stats]);

  const last = metric.series[metric.series.length - 1]?.value ?? 0;
  const trendIcon: Feat =
    stats.trend === "up" ? "trending-up" : stats.trend === "down" ? "trending-down" : "minus";

  const influence = useMemo(() => metricInfluence(metric.key), [metric.key]);

  const openPillar = () => {
    if (!influence) return;
    tapFeedback();
    router.push(influence.route as never);
  };

  return (
    <Card style={{ padding: 16 }}>
      {/* header */}
      <View style={styles.head}>
        <View style={[styles.icon, { backgroundColor: c.surfaceSunken }]}>
          <Feather name={metric.icon as Feat} size={16} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: c.ink }]}>{metric.label}</Text>
            {metric.derived ? (
              <View style={[styles.demoTag, { borderColor: c.borderStrong }]}>
                <Text style={[styles.demoTagText, { color: c.secondary }]}>Demo</Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.desc, { color: c.tertiary }]} numberOfLines={2}>
            {metric.description}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={[styles.bigVal, { color: c.ink }]}>{formatLabValue(metric, last)}</Text>
          <Text style={[styles.bigValCaption, { color: c.tertiary }]}>heute</Text>
        </View>
      </View>

      {/* window toggle */}
      <View style={[styles.segment, { backgroundColor: c.surfaceSunken }]}>
        {WINDOWS.map((w) => {
          const active = w.key === win;
          return (
            <Pressable
              key={w.key}
              onPress={() => {
                tapFeedback();
                setWin(w.key);
              }}
              style={[styles.segBtn, active && { backgroundColor: c.ink }]}
            >
              <Text
                style={{
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 12,
                  color: active ? "#fff" : c.secondary,
                }}
              >
                {w.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* chart */}
      <View onLayout={onLayout} style={{ height: H, marginTop: 12 }}>
        {geom ? (
          <Svg width={width} height={H}>
            <Line
              x1={0}
              y1={geom.avgY}
              x2={width}
              y2={geom.avgY}
              stroke={c.border}
              strokeWidth={1}
              strokeDasharray="4 5"
            />
            <Path d={geom.area} fill={withAlpha(c.ink, 0.05)} />
            <Path
              d={geom.line}
              stroke={c.ink}
              strokeWidth={2.25}
              fill="none"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <Circle cx={geom.last.x} cy={geom.last.y} r={4} fill={c.ink} />
            <Circle cx={geom.last.x} cy={geom.last.y} r={7.5} fill={withAlpha(c.ink, 0.12)} />
          </Svg>
        ) : null}
      </View>

      {/* stats */}
      <View style={[styles.statsRow, { borderTopColor: c.border }]}>
        <Stat label="Tief" value={formatLabValue(metric, stats.min)} />
        <Stat label="Ø" value={formatLabValue(metric, Math.round(stats.avg * 10) / 10)} />
        <Stat label="Hoch" value={formatLabValue(metric, stats.max)} />
        <View style={styles.statCell}>
          <View style={styles.trendVal}>
            <Feather name={trendIcon} size={14} color={c.ink} />
            <Text style={[styles.statValue, { color: c.ink }]}>{formatLabDelta(metric, stats)}</Text>
          </View>
          <Text style={[styles.statLabel, { color: improved ? c.ink : c.tertiary }]}>
            {stats.trend === "flat" ? "stabil" : improved ? "besser" : "schlechter"}
          </Text>
        </View>
      </View>

      {/* what moves this value → routes to the driving pillar */}
      {influence ? (
        <Pressable
          onPress={openPillar}
          style={[styles.influence, { backgroundColor: c.surfaceSunken }]}
          accessibilityRole="button"
          accessibilityLabel={`${influence.pillarLabel} öffnen — was bewegt ${metric.label}`}
        >
          <View style={{ flex: 1 }}>
            <View style={styles.influenceHead}>
              <Feather name="zap" size={12} color={c.secondary} />
              <Text style={[styles.influenceTitle, { color: c.secondary }]}>
                Was bewegt diesen Wert?
              </Text>
            </View>
            <Text style={[styles.influenceLine, { color: c.ink }]}>{influence.line}</Text>
            <View style={styles.influenceCta}>
              <Text style={[styles.influenceCtaText, { color: c.ink }]}>
                {influence.pillarLabel} öffnen
              </Text>
              <Feather name="arrow-right" size={13} color={c.ink} />
            </View>
          </View>
        </Pressable>
      ) : null}
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return (
    <View style={styles.statCell}>
      <Text style={[styles.statValue, { color: c.ink }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: c.tertiary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontFamily: "Inter_700Bold", fontSize: 16, letterSpacing: -0.2, flexShrink: 1 },
  demoTag: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  demoTagText: { fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 0.2 },
  desc: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 3, lineHeight: 16 },
  bigVal: { fontFamily: "Inter_700Bold", fontSize: 18, fontVariant: ["tabular-nums"] },
  bigValCaption: { fontFamily: "Inter_500Medium", fontSize: 11, marginTop: 1 },
  segment: {
    flexDirection: "row",
    borderRadius: 999,
    padding: 3,
    gap: 2,
    marginTop: 14,
    alignSelf: "flex-start",
  },
  segBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 },
  statsRow: {
    flexDirection: "row",
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  statCell: { flex: 1, alignItems: "center" },
  statValue: { fontFamily: "Inter_700Bold", fontSize: 15, color: "#000", fontVariant: ["tabular-nums"] },
  statLabel: { fontFamily: "Inter_500Medium", fontSize: 11, marginTop: 2 },
  trendVal: { flexDirection: "row", alignItems: "center", gap: 4 },
  influence: { marginTop: 14, borderRadius: 14, padding: 12 },
  influenceHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  influenceTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 0.2,
    textTransform: "uppercase",
  },
  influenceLine: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 18, marginTop: 5 },
  influenceCta: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 9 },
  influenceCtaText: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
});
