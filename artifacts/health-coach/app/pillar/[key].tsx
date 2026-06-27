import { Feather } from "@expo/vector-icons";
import { Stack, useLocalSearchParams } from "expo-router";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { ProgressBar, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";
import { MetricBreakdown, PillarKey } from "@/lib/types";

const VALID: PillarKey[] = ["recover", "move", "fuel", "mind"];

export default function PillarDetailScreen() {
  const c = useColors();
  const { key } = useLocalSearchParams<{ key: string }>();
  const { score, history } = useFoodLoop();

  const pk = (VALID.includes(key as PillarKey) ? key : "recover") as PillarKey;
  const pillar = score.pillars[pk];
  const meta = PILLAR_META[pk];
  const color = c[pk];

  // 14-day sparkline of this pillar score (recompute light proxy via metric mean)
  const recent = history.slice(-14);

  return (
    <>
      <Stack.Screen options={{ title: meta.label }} />
      <ScrollView
        style={{ backgroundColor: c.background }}
        contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.hero, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <View style={[styles.icon, { backgroundColor: withAlpha(color, 0.12) }]}>
            <Feather name={meta.icon as any} size={26} color={color} />
          </View>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 56, color: c.ink, letterSpacing: -1.5, marginTop: 8 }}>
            {Math.round(pillar.score)}
          </Text>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.tertiary }}>
            {meta.tagline}
          </Text>
          <View style={{ width: "100%", marginTop: 18 }}>
            <ProgressBar value={pillar.score} color={color} />
          </View>
        </View>

        {/* Sparkline */}
        <View style={[styles.spark, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary, marginBottom: 14 }}>
            14-Tage-Verlauf (Demo)
          </Text>
          <View style={styles.bars}>
            {recent.map((d, i) => {
              const v = sparkValue(pk, d);
              return (
                <View key={d.date + i} style={styles.barCol}>
                  <View
                    style={{
                      width: "100%",
                      height: `${Math.max(8, v)}%`,
                      backgroundColor: i === recent.length - 1 ? color : withAlpha(color, 0.35),
                      borderRadius: 4,
                    }}
                  />
                </View>
              );
            })}
          </View>
        </View>

        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3, marginTop: 28, marginBottom: 12 }}>
          Metriken
        </Text>
        <View style={{ gap: 12 }}>
          {[...pillar.metrics]
            .sort((a, b) => a.score - b.score)
            .map((m) => (
              <MetricRow key={m.key} metric={m} color={color} />
            ))}
        </View>
      </ScrollView>
    </>
  );
}

function MetricRow({ metric, color }: { metric: MetricBreakdown; color: string }) {
  const c = useColors();
  return (
    <View style={[styles.metricCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
          {metric.label}
        </Text>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink }}>
          {metric.displayValue}
        </Text>
      </View>
      <View style={{ marginTop: 10, marginBottom: 8 }}>
        <ProgressBar value={metric.score} color={color} />
      </View>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, lineHeight: 18 }}>
        {metric.explanation}
      </Text>
    </View>
  );
}

function sparkValue(pk: PillarKey, d: any): number {
  switch (pk) {
    case "recover":
      return Math.min(100, (d.hrv / 80) * 100);
    case "move":
      return Math.min(100, (d.steps / 12000) * 100);
    case "fuel":
      return Math.min(100, (d.protein / 140) * 100);
    case "mind":
      return Math.min(100, ((5 - d.stress) / 4) * 100);
  }
}

const styles = StyleSheet.create({
  hero: {
    alignItems: "center",
    padding: 24,
    borderWidth: StyleSheet.hairlineWidth,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  spark: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
  },
  bars: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 5,
    height: 90,
  },
  barCol: { flex: 1, height: "100%", justifyContent: "flex-end" },
  metricCard: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
