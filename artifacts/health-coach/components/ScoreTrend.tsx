import React, { useMemo, useState } from "react";
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import { tapFeedback, withAlpha } from "./ui";

type Point = { date: string; total: number };

const WINDOWS = [
  { key: 7, label: "7 T" },
  { key: 30, label: "30 T" },
  { key: 90, label: "90 T" },
] as const;

type Metric = "life" | "bio";

const METRICS = [
  { key: "life" as const, label: "Life Score" },
  { key: "bio" as const, label: "Biologie" },
];

const H = 150;
const PAD_TOP = 14;
const PAD_BOTTOM = 14;

/**
 * Monochrome score trend with a 7/30/90-day segmented control and a Life/Bio
 * metric toggle. `life` is the composite Life Score series (the headline value);
 * `bio` is the underlying Biological Score series. Both are complete (up to
 * 90-day) deterministic series; the chart slices the trailing window. Defaults
 * to the Life Score so the trend matches the big number shown above it. When
 * only one series is supplied it falls back to that series. Strictly grayscale.
 */
export function ScoreTrend({ life, bio }: { life?: Point[]; bio?: Point[] }) {
  const c = useColors();
  const [win, setWin] = useState<number>(30);
  const [metric, setMetric] = useState<Metric>(life ? "life" : "bio");
  const [width, setWidth] = useState(0);

  const hasLife = !!life && life.length > 0;
  const hasBio = !!bio && bio.length > 0;
  const showToggle = hasLife && hasBio;

  const full = useMemo(() => {
    const active = metric === "life" ? life : bio;
    return active ?? life ?? bio ?? [];
  }, [metric, life, bio]);

  const data = useMemo(() => full.slice(-win), [full, win]);

  const stats = useMemo(() => {
    const vals = data.map((d) => d.total);
    if (!vals.length) return { min: 0, max: 0, avg: 0 };
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const avg = Math.round(vals.reduce((s, x) => s + x, 0) / vals.length);
    return { min, max, avg };
  }, [data]);

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const geom = useMemo(() => {
    if (width <= 0 || data.length === 0) return null;
    const lo = Math.max(0, stats.min - 8);
    const hi = Math.min(100, stats.max + 8);
    const span = Math.max(1, hi - lo);
    const innerH = H - PAD_TOP - PAD_BOTTOM;
    const x = (i: number) =>
      data.length === 1 ? width / 2 : (i / (data.length - 1)) * width;
    const y = (v: number) => PAD_TOP + (1 - (v - lo) / span) * innerH;

    const pts = data.map((d, i) => ({ x: x(i), y: y(d.total), v: d.total }));
    const line = pts
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");
    const area = `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${H - PAD_BOTTOM} L ${pts[0].x.toFixed(1)} ${H - PAD_BOTTOM} Z`;
    const avgY = y(stats.avg);
    const last = pts[pts.length - 1];
    return { line, area, avgY, last };
  }, [width, data, stats]);

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <View style={styles.headerRow}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
          Score-Verlauf
        </Text>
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
      </View>

      {showToggle ? (
        <View style={[styles.metricSegment, { backgroundColor: c.surfaceSunken }]}>
          {METRICS.map((m) => {
            const active = m.key === metric;
            return (
              <Pressable
                key={m.key}
                onPress={() => {
                  tapFeedback();
                  setMetric(m.key);
                }}
                style={[styles.metricBtn, active && { backgroundColor: c.ink }]}
              >
                <Text
                  style={{
                    fontFamily: "Inter_600SemiBold",
                    fontSize: 12,
                    color: active ? "#fff" : c.secondary,
                  }}
                >
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View onLayout={onLayout} style={{ height: H, marginTop: 8 }}>
        {geom ? (
          <Svg width={width} height={H}>
            {/* average reference line */}
            <Line
              x1={0}
              y1={geom.avgY}
              x2={width}
              y2={geom.avgY}
              stroke={c.border}
              strokeWidth={1}
              strokeDasharray="4 5"
            />
            <Path d={geom.area} fill={withAlpha(c.ink, 0.06)} />
            <Path d={geom.line} stroke={c.ink} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            <Circle cx={geom.last.x} cy={geom.last.y} r={4.5} fill={c.ink} />
            <Circle cx={geom.last.x} cy={geom.last.y} r={8} fill={withAlpha(c.ink, 0.12)} />
          </Svg>
        ) : null}
      </View>

      <View style={styles.statsRow}>
        <Stat label="Tief" value={stats.min} />
        <Stat label="Ø" value={stats.avg} />
        <Stat label="Hoch" value={stats.max} />
      </View>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  const c = useColors();
  return (
    <View style={{ alignItems: "center", flex: 1 }}>
      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink }}>{value}</Text>
      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  segment: {
    flexDirection: "row",
    borderRadius: 999,
    padding: 3,
    gap: 2,
  },
  segBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  metricSegment: {
    flexDirection: "row",
    borderRadius: 999,
    padding: 3,
    gap: 2,
    marginTop: 12,
    alignSelf: "flex-start",
  },
  metricBtn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 999,
  },
  statsRow: {
    flexDirection: "row",
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(0,0,0,0.06)",
  },
});
