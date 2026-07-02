import { Feather } from "@expo/vector-icons";
import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { shadow } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { buildScoreSummary, EXPLAINER_META } from "@/lib/scoreExplainerSummary";
import type { MetricBreakdown, PillarKey } from "@/lib/types";

const EASE = Easing.bezier(0.25, 0.1, 0.25, 1);

// ── Score-Erklärer: warum ein Säulen-Score seinen Wert hat ──
// Meta (deutscher Name + Gewichts-Anteil) und Zusammenfassungssatz leben in
// @/lib/scoreExplainerSummary (pure Datei ohne RN-Import, damit
// `node --import tsx --test` sie ausführen kann).

export function PillarScoreExplainer({
  pillarKey,
  metrics,
  pillarScore,
}: {
  pillarKey: PillarKey;
  metrics: MetricBreakdown[];
  pillarScore: number;
}) {
  const c = useColors();
  const reduce = useReducedMotion();

  const meta = EXPLAINER_META[pillarKey];
  const rows = metrics.filter((m) => meta[m.key]);
  const summary = buildScoreSummary(pillarKey, metrics);

  // Sanfte Einblendung — bei reduzierter Bewegung sofort statisch sichtbar.
  const appear = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) {
      appear.value = 1;
      return;
    }
    appear.value = withTiming(1, { duration: 380, easing: EASE });
  }, [reduce, appear]);
  const appearStyle = useAnimatedStyle(() => ({
    opacity: appear.value,
    transform: [{ translateY: interpolate(appear.value, [0, 1], [8, 0]) }],
  }));

  return (
    <Animated.View
      style={[
        st.card,
        shadow.sm,
        appearStyle,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
      ]}
    >
      <Text style={[st.kicker, { color: c.tertiary }]}>SCORE VERSTEHEN</Text>
      <Text style={[st.title, { color: c.ink }]}>
        Warum dein Score {pillarScore} ist
      </Text>
      <Text style={[st.summary, { color: c.secondary }]}>{summary}</Text>

      <View style={{ marginTop: 14, gap: 12 }}>
        {rows.map((m) => {
          const info = meta[m.key];
          const rounded = Math.round(m.score);
          const ok = rounded >= 70;
          const width = Math.max(0, Math.min(100, rounded));
          return (
            <View key={m.key} style={st.row}>
              <View style={st.rowTop}>
                <Feather
                  name={ok ? "check" : "arrow-up"}
                  size={13}
                  color={ok ? c.g1 : c.g4}
                />
                <Text style={[st.name, { color: c.ink }]} numberOfLines={1}>
                  {info.name}
                </Text>
                <Text style={[st.value, { color: c.ink }]}>{rounded}</Text>
                <Text style={[st.weight, { color: c.tertiary }]}>
                  ×{info.weightPct} %
                </Text>
              </View>
              <View style={[st.track, { backgroundColor: c.surfaceSunken }]}>
                <View
                  style={[st.fill, { width: `${width}%`, backgroundColor: ok ? c.g1 : c.g5 }]}
                />
              </View>
            </View>
          );
        })}
      </View>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  card: {
    marginTop: 14,
    padding: 20,
    borderWidth: 1,
  },
  kicker: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 1.4,
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    marginTop: 6,
  },
  summary: {
    fontFamily: "Inter_400Regular",
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 4,
  },
  row: {
    gap: 6,
  },
  rowTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  name: {
    flex: 1,
    fontFamily: "Inter_600SemiBold",
    fontSize: 13.5,
  },
  value: {
    fontFamily: "Inter_700Bold",
    fontSize: 13.5,
    fontVariant: ["tabular-nums"],
  },
  weight: {
    fontFamily: "Inter_500Medium",
    fontSize: 11.5,
    fontVariant: ["tabular-nums"],
    width: 44,
    textAlign: "right",
  },
  track: {
    height: 5,
    borderRadius: 2.5,
    overflow: "hidden",
  },
  fill: {
    height: 5,
    borderRadius: 2.5,
  },
});
