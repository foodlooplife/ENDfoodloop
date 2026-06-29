// Reusable, strictly-monochrome building blocks for the pillar feature screens.
// Hierarchy is carried by shade + weight only (grayscale ramp g1–g7), never hue.

import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import { FeatureBadge } from "@/components/FeatureBadge";
import { Card, tapFeedback, withAlpha } from "@/components/ui";
import { type FeatureKey } from "@/lib/featureAccess";

type Feat = React.ComponentProps<typeof Feather>["name"];

// ---------- segmented tabs ----------
// Strictly-monochrome pill segmented control for the pillar subsystem shell
// (Übersicht · Plan · Track · Library · History). Horizontally scrollable so
// it never crowds on small screens.
export function SegmentedTabs({
  tabs,
  active,
  onChange,
}: {
  tabs: { key: string; label: string }[];
  active: string;
  onChange: (key: string) => void;
}) {
  const c = useColors();
  return (
    <View style={[segStyles.wrap, { backgroundColor: c.surfaceSunken }]}>
      {tabs.map((t) => {
        const on = t.key === active;
        return (
          <Pressable
            key={t.key}
            onPress={() => {
              tapFeedback();
              onChange(t.key);
            }}
            style={[
              segStyles.tab,
              on && { backgroundColor: c.surface, borderColor: c.border },
            ]}
          >
            <Text
              style={[
                segStyles.label,
                { color: on ? c.ink : c.tertiary },
                on && { fontFamily: "Inter_600SemiBold" },
              ]}
            >
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const segStyles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    borderRadius: 14,
    padding: 4,
    gap: 2,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "transparent",
  },
  label: {
    fontFamily: "Inter_500Medium",
    fontSize: 12.5,
    letterSpacing: -0.1,
  },
});

// ---------- collapsible feature section ----------
export function FeatureSection({
  icon,
  title,
  tag,
  summary,
  defaultOpen = false,
  featureKey,
  children,
}: {
  icon: Feat;
  title: string;
  tag?: string;
  summary?: string;
  defaultOpen?: boolean;
  /** When set, renders a FeatureBadge showing access status for this feature. */
  featureKey?: FeatureKey;
  children: React.ReactNode;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(defaultOpen);
  const rot = useSharedValue(defaultOpen ? 1 : 0);
  const chevron = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rot.value * 90}deg` }],
  }));

  const toggle = () => {
    tapFeedback();
    const next = open ? 0 : 1;
    rot.value = reduce ? next : withTiming(next, { duration: 180 });
    setOpen((o) => !o);
  };

  return (
    <Card style={{ padding: 0, overflow: "hidden" }}>
      <Pressable onPress={toggle} style={styles.featHeader}>
        <View style={[styles.featIcon, { backgroundColor: c.surfaceSunken }]}>
          <Feather name={icon} size={18} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.featTitleRow}>
            <Text style={[styles.featTitle, { color: c.ink }]}>{title}</Text>
            {featureKey ? <FeatureBadge featureKey={featureKey} /> : null}
            {tag ? (
              <View style={[styles.featTag, { borderColor: c.borderStrong }]}>
                <Text style={[styles.featTagText, { color: c.secondary }]}>{tag}</Text>
              </View>
            ) : null}
          </View>
          {summary ? (
            <Text style={[styles.featSummary, { color: c.secondary }]} numberOfLines={open ? undefined : 2}>
              {summary}
            </Text>
          ) : null}
        </View>
        <Animated.View style={chevron}>
          <Feather name="chevron-right" size={20} color={c.tertiary} />
        </Animated.View>
      </Pressable>
      {open ? <View style={styles.featBody}>{children}</View> : null}
    </Card>
  );
}

// ---------- causal reasoning callout ----------
export function Callout({
  icon = "git-branch",
  text,
  emphasis = false,
}: {
  icon?: Feat;
  text: string;
  emphasis?: boolean;
}) {
  const c = useColors();
  return (
    <View
      style={[
        styles.callout,
        {
          backgroundColor: emphasis ? c.ink : c.surfaceSunken,
          borderColor: emphasis ? c.ink : c.border,
        },
      ]}
    >
      <Feather name={icon} size={15} color={emphasis ? c.primaryForeground : c.ink} />
      <Text
        style={[
          styles.calloutText,
          { color: emphasis ? c.primaryForeground : c.ink },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

// ---------- status pill ----------
export function StatusPill({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "good" | "neutral" | "warn";
}) {
  const c = useColors();
  // Monochrome encoding: good = solid black, warn = mid gray outline, neutral = light.
  const bg = tone === "good" ? c.ink : tone === "warn" ? c.surface : c.surfaceSunken;
  const fg = tone === "good" ? c.primaryForeground : tone === "warn" ? c.ink : c.secondary;
  const border = tone === "warn" ? c.borderStrong : "transparent";
  return (
    <View style={[styles.pill, { backgroundColor: bg, borderColor: border, borderWidth: tone === "warn" ? 1 : 0 }]}>
      <Text style={[styles.pillText, { color: fg }]}>{label}</Text>
    </View>
  );
}

// ---------- key/value stat grid ----------
export function StatGrid({ items }: { items: { label: string; value: string }[] }) {
  const c = useColors();
  return (
    <View style={styles.statGrid}>
      {items.map((it) => (
        <View key={it.label} style={[styles.statCell, { borderColor: c.border }]}>
          <Text style={[styles.statValue, { color: c.ink }]}>{it.value}</Text>
          <Text style={[styles.statLabel, { color: c.tertiary }]}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

// ---------- horizontal stacked bar (sleep stages / macros) ----------
export function StackedBar({
  segments,
}: {
  segments: { label: string; value: number; shade: string; sub?: string }[];
}) {
  const c = useColors();
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  return (
    <View>
      <View style={[styles.stack, { backgroundColor: c.surfaceSunken }]}>
        {segments.map((s, i) => (
          <View
            key={s.label + i}
            style={{ width: `${(s.value / total) * 100}%`, backgroundColor: s.shade }}
          />
        ))}
      </View>
      <View style={styles.legend}>
        {segments.map((s, i) => (
          <View key={s.label + i} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: s.shade }]} />
            <Text style={[styles.legendLabel, { color: c.secondary }]}>{s.label}</Text>
            <Text style={[styles.legendValue, { color: c.ink }]}>{s.sub ?? String(s.value)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---------- sparkline ----------
export function Sparkline({
  data,
  height = 56,
  showLast = true,
}: {
  data: number[];
  height?: number;
  showLast?: boolean;
}) {
  const c = useColors();
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const pad = 6;
  let body: React.ReactNode = null;
  if (w > 0 && data.length > 1) {
    const lo = Math.min(...data);
    const hi = Math.max(...data);
    const span = Math.max(1e-6, hi - lo);
    const x = (i: number) => (i / (data.length - 1)) * (w - pad * 2) + pad;
    const y = (v: number) => pad + (1 - (v - lo) / span) * (height - pad * 2);
    const line = data
      .map((v, i) => `${i === 0 ? "M" : "L"} ${x(i).toFixed(1)} ${y(v).toFixed(1)}`)
      .join(" ");
    const last = { x: x(data.length - 1), y: y(data[data.length - 1]) };
    body = (
      <Svg width={w} height={height}>
        <Path d={line} stroke={c.ink} strokeWidth={2} fill="none" />
        {showLast ? <Circle cx={last.x} cy={last.y} r={3.5} fill={c.ink} /> : null}
      </Svg>
    );
  }
  return (
    <View onLayout={onLayout} style={{ height }}>
      {body}
    </View>
  );
}

// ---------- vertical bar series ----------
export function BarSeries({
  data,
  height = 64,
  highlightLast = true,
}: {
  data: number[];
  height?: number;
  highlightLast?: boolean;
}) {
  const c = useColors();
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  let body: React.ReactNode = null;
  if (w > 0 && data.length > 0) {
    const hi = Math.max(...data, 1);
    const gap = 3;
    const bw = (w - gap * (data.length - 1)) / data.length;
    body = (
      <Svg width={w} height={height}>
        {data.map((v, i) => {
          const h = Math.max(2, (v / hi) * (height - 4));
          const isLast = i === data.length - 1;
          return (
            <Rect
              key={i}
              x={i * (bw + gap)}
              y={height - h}
              width={bw}
              height={h}
              rx={2}
              fill={highlightLast && isLast ? c.ink : c.g6}
            />
          );
        })}
      </Svg>
    );
  }
  return (
    <View onLayout={onLayout} style={{ height }}>
      {body}
    </View>
  );
}

// ---------- 0-100 meter with marker + optional zone bands ----------
export function RangeMeter({
  value,
  label,
  invert = false,
  bands,
}: {
  value: number; // 0-100
  label?: string;
  invert?: boolean; // when true, lower is better (risk meters)
  bands?: { upto: number; shade: string }[];
}) {
  const c = useColors();
  const v = Math.max(0, Math.min(100, value));
  const defaultBands = invert
    ? [
        { upto: 30, shade: c.g7 },
        { upto: 55, shade: c.g5 },
        { upto: 100, shade: c.g2 },
      ]
    : [
        { upto: 40, shade: c.g6 },
        { upto: 70, shade: c.g4 },
        { upto: 100, shade: c.g2 },
      ];
  const useBands = bands ?? defaultBands;
  return (
    <View>
      <View style={styles.meterTrack}>
        {useBands.map((b, i) => {
          const prev = i === 0 ? 0 : useBands[i - 1].upto;
          return (
            <View
              key={i}
              style={{ width: `${b.upto - prev}%`, backgroundColor: b.shade, height: "100%" }}
            />
          );
        })}
        <View style={[styles.meterMarker, { left: `${v}%`, backgroundColor: c.ink }]} />
      </View>
      {label ? (
        <Text style={[styles.meterLabel, { color: c.secondary }]}>{label}</Text>
      ) : null}
    </View>
  );
}

// ---------- RDA bar (0-130%) with target line ----------
export function RdaBar({
  pct,
  status,
}: {
  pct: number;
  status: "gut" | "grenzwertig" | "niedrig";
}) {
  const c = useColors();
  const w = Math.max(2, Math.min(100, (pct / 130) * 100));
  const shade = status === "gut" ? c.ink : status === "grenzwertig" ? c.g4 : c.g6;
  // 100% RDA marker (relative to the 130% scale).
  const targetLeft = (100 / 130) * 100;
  return (
    <View style={[styles.rdaTrack, { backgroundColor: c.surfaceSunken }]}>
      <View style={{ width: `${w}%`, backgroundColor: shade, height: "100%", borderRadius: 999 }} />
      <View style={[styles.rdaTarget, { left: `${targetLeft}%`, backgroundColor: c.tertiary }]} />
    </View>
  );
}

// ---------- hourly curve (cognitive forecast) ----------
export function CurveChart({
  points,
  peakHour,
  dipHour,
  height = 120,
}: {
  points: { hour: number; value: number }[];
  peakHour?: number;
  dipHour?: number;
  height?: number;
}) {
  const c = useColors();
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const pad = 8;
  let body: React.ReactNode = null;
  if (w > 0 && points.length > 1) {
    const lo = Math.min(...points.map((p) => p.value));
    const hi = Math.max(...points.map((p) => p.value));
    const span = Math.max(1e-6, hi - lo);
    const x = (i: number) => (i / (points.length - 1)) * (w - pad * 2) + pad;
    const y = (v: number) => pad + (1 - (v - lo) / span) * (height - pad * 2);
    const line = points
      .map((p, i) => `${i === 0 ? "M" : "L"} ${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`)
      .join(" ");
    const area = `${line} L ${x(points.length - 1).toFixed(1)} ${height - pad} L ${x(0).toFixed(1)} ${height - pad} Z`;
    const markerFor = (h?: number) => {
      if (h == null) return null;
      const idx = points.findIndex((p) => p.hour === h);
      if (idx < 0) return null;
      return { x: x(idx), y: y(points[idx].value) };
    };
    const peak = markerFor(peakHour);
    const dip = markerFor(dipHour);
    body = (
      <Svg width={w} height={height}>
        <Path d={area} fill={withAlpha(c.ink, 0.06)} />
        <Path d={line} stroke={c.ink} strokeWidth={2} fill="none" />
        {peak ? (
          <>
            <Line x1={peak.x} y1={pad} x2={peak.x} y2={height - pad} stroke={c.g6} strokeWidth={1} strokeDasharray="3 3" />
            <Circle cx={peak.x} cy={peak.y} r={4} fill={c.ink} />
          </>
        ) : null}
        {dip ? <Circle cx={dip.x} cy={dip.y} r={3.5} fill={c.surface} stroke={c.ink} strokeWidth={1.5} /> : null}
      </Svg>
    );
  }
  return (
    <View onLayout={onLayout} style={{ height }}>
      {body}
    </View>
  );
}

// ---------- bullet list ----------
export function BulletList({ items, ordered = false }: { items: string[]; ordered?: boolean }) {
  const c = useColors();
  return (
    <View style={{ gap: 8 }}>
      {items.map((t, i) => (
        <View key={i} style={styles.bulletRow}>
          {ordered ? (
            <View style={[styles.bulletNum, { backgroundColor: c.ink }]}>
              <Text style={[styles.bulletNumText, { color: c.primaryForeground }]}>{i + 1}</Text>
            </View>
          ) : (
            <View style={[styles.bulletDot, { backgroundColor: c.ink }]} />
          )}
          <Text style={[styles.bulletText, { color: c.secondary }]}>{t}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  featHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
  },
  featIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  featTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  featTitle: { fontFamily: "Inter_700Bold", fontSize: 16, letterSpacing: -0.2, flexShrink: 1 },
  featTag: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  featTagText: { fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 0.3 },
  featSummary: { fontFamily: "Inter_400Regular", fontSize: 13, marginTop: 3, lineHeight: 18 },
  featBody: { paddingHorizontal: 16, paddingBottom: 18, paddingTop: 2, gap: 14 },

  callout: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  calloutText: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, lineHeight: 19 },

  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: "flex-start",
  },
  pillText: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 0.2 },

  statGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  statCell: {
    flexGrow: 1,
    flexBasis: "30%",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  statValue: { fontFamily: "Inter_700Bold", fontSize: 20, letterSpacing: -0.4 },
  statLabel: { fontFamily: "Inter_500Medium", fontSize: 11, marginTop: 2 },

  stack: { flexDirection: "row", height: 16, borderRadius: 999, overflow: "hidden" },
  legend: { marginTop: 12, gap: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 3 },
  legendLabel: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 13 },
  legendValue: { fontFamily: "Inter_700Bold", fontSize: 13 },

  meterTrack: {
    flexDirection: "row",
    height: 10,
    borderRadius: 999,
    overflow: "hidden",
    position: "relative",
  },
  meterMarker: {
    position: "absolute",
    top: -3,
    width: 3,
    height: 16,
    borderRadius: 2,
    marginLeft: -1.5,
  },
  meterLabel: { fontFamily: "Inter_500Medium", fontSize: 12, marginTop: 8 },

  rdaTrack: {
    height: 8,
    borderRadius: 999,
    overflow: "hidden",
    position: "relative",
    justifyContent: "center",
  },
  rdaTarget: { position: "absolute", top: -2, width: 1.5, height: 12 },

  bulletRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  bulletDot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  bulletNum: { width: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  bulletNumText: { fontFamily: "Inter_700Bold", fontSize: 11 },
  bulletText: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19 },
});
