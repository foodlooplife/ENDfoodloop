import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Polyline } from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import { tapFeedback, withAlpha } from "./ui";
import { BaselineTrend } from "./viz";

type Point = { date: string; total: number };
type SubPoint = { date: string; consistency: number; lifestyle: number; social: number };

const WINDOWS = [
  { key: 7, label: "7 T" },
  { key: 30, label: "30 T" },
  { key: 90, label: "90 T" },
] as const;

const SUB_DEFS = [
  { key: "consistency" as const, label: "Consistency", shade: "g3" as const },
  { key: "lifestyle" as const, label: "Lifestyle", shade: "g5" as const },
  { key: "social" as const, label: "Social", shade: "g6" as const },
];

/** Compute a polyline string from a 0–100 value array for a fixed SVG viewport. */
function subSparkline(values: number[], width: number, height: number): string {
  if (values.length < 2) return "";
  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - (v / 100) * height;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

/**
 * Monochrome score trend with a 7/30/90-day segmented control.
 * Shows the unified FoodLoop Score series (all 7 components combined).
 * Strictly grayscale.
 */
export function ScoreTrend({
  life,
  subScores,
}: {
  life?: Point[];
  bio?: Point[];
  subScores?: SubPoint[];
}) {
  const c = useColors();
  const [win, setWin] = useState<number>(30);

  const full = useMemo(() => life ?? [], [life]);

  const data = useMemo(() => full.slice(-win), [full, win]);

  const stats = useMemo(() => {
    const vals = data.map((d) => d.total);
    if (!vals.length) return { min: 0, max: 0, avg: 0 };
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const avg = Math.round(vals.reduce((s, x) => s + x, 0) / vals.length);
    return { min, max, avg };
  }, [data]);

  // Sub-score sparklines — show Consistency / Lifestyle / Social component detail.
  const subData = useMemo(
    () => (subScores ? subScores.slice(-win) : null),
    [subScores, win],
  );

  const shadeFor = (key: (typeof SUB_DEFS)[number]["shade"]) => {
    const m: Record<string, string> = { g3: c.g3, g5: c.g5, g6: c.g6 };
    return m[key] ?? c.g5;
  };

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


      <View style={{ marginTop: 12 }}>
        <BaselineTrend data={data} />
      </View>

      {/* Sub-score sparklines — Consistency / Lifestyle / Social */}
      {subData && subData.length >= 2 ? (
        <View style={[styles.subSection, { borderTopColor: withAlpha(c.ink, 0.06) }]}>
          {SUB_DEFS.map((def) => {
            const vals = subData.map((d) => d[def.key]);
            const last = vals[vals.length - 1] ?? 0;
            const first = vals[0] ?? 0;
            const delta = last - first;
            return (
              <View key={def.key} style={styles.subRow}>
                <View style={styles.subLabelCol}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: c.secondary }}>
                    {def.label}
                  </Text>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: c.ink, marginTop: 1 }}>
                    {Math.round(last)}
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
                      {" "}
                      {delta >= 0 ? `+${Math.round(delta)}` : Math.round(delta)}
                    </Text>
                  </Text>
                </View>
                <View style={{ flex: 1, height: 28 }}>
                  <Svg width="100%" height={28} viewBox={`0 0 200 28`} preserveAspectRatio="none">
                    <Polyline
                      points={subSparkline(vals, 200, 28)}
                      fill="none"
                      stroke={shadeFor(def.shade)}
                      strokeWidth={1.8}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  </Svg>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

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
  subSection: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  subRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  subLabelCol: {
    width: 90,
  },
  statsRow: {
    flexDirection: "row",
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(0,0,0,0.06)",
  },
});
