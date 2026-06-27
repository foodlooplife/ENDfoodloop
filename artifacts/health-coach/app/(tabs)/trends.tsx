import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MiniChart } from "@/components/MiniChart";
import { useHealth } from "@/context/HealthContext";
import { useColors } from "@/hooks/useColors";

type Period = "7d" | "30d";

const METRICS = [
  { key: "recovery" as const, label: "Recovery", unit: "%", color: "#4AE0C4" },
  { key: "strain" as const, label: "Strain", unit: "", color: "#FF6B35" },
  { key: "hrv" as const, label: "HRV", unit: "ms", color: "#00D4AA" },
  { key: "restingHR" as const, label: "Resting HR", unit: "bpm", color: "#FF4757" },
];

export default function TrendsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { weekly } = useHealth();
  const [period, setPeriod] = useState<Period>("7d");

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: topPad + 16, paddingBottom: bottomPad + 100 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.header, { color: colors.foreground }]}>Trends</Text>

      {/* Period selector */}
      <View style={[styles.periodRow, { backgroundColor: colors.muted }]}>
        {(["7d", "30d"] as Period[]).map((p) => (
          <TouchableOpacity
            key={p}
            style={[
              styles.periodBtn,
              period === p && { backgroundColor: colors.card },
            ]}
            onPress={() => setPeriod(p)}
          >
            <Text
              style={[
                styles.periodLabel,
                { color: period === p ? colors.foreground : colors.mutedForeground },
              ]}
            >
              {p === "7d" ? "7 Days" : "30 Days"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Weekly bar chart for Recovery */}
      <View
        style={[styles.chartCard, { backgroundColor: colors.card, borderColor: colors.border }]}
      >
        <View style={styles.chartHeader}>
          <View>
            <Text style={[styles.chartTitle, { color: colors.foreground }]}>
              Recovery Score
            </Text>
            <Text style={[styles.chartSubtitle, { color: colors.mutedForeground }]}>
              7-day average: {Math.round(weekly.reduce((s, d) => s + d.recovery, 0) / weekly.length)}%
            </Text>
          </View>
          <Text style={[styles.chartUnit, { color: colors.recovery }]}>%</Text>
        </View>

        {/* Bar chart */}
        <View style={styles.barChart}>
          {weekly.map((d) => {
            const height = Math.max(6, (d.recovery / 100) * 100);
            return (
              <View key={d.day} style={styles.barItem}>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.bar,
                      {
                        height,
                        backgroundColor:
                          d.recovery >= 67
                            ? colors.recovery
                            : d.recovery >= 34
                            ? colors.steps
                            : colors.heartRate,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.barLabel, { color: colors.mutedForeground }]}>{d.day}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Metric cards with sparklines */}
      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>All Metrics</Text>

      {METRICS.map((m) => {
        const data = weekly.map((d) => d[m.key]);
        const avg = Math.round(data.reduce((s, v) => s + v, 0) / data.length);
        const last = data[data.length - 1];
        const prev = data[data.length - 2];
        const diff = last - prev;
        const trend = diff > 0 ? "up" : diff < 0 ? "down" : "neutral";
        const trendColor =
          m.key === "restingHR"
            ? trend === "down"
              ? colors.recovery
              : colors.heartRate
            : trend === "up"
            ? colors.recovery
            : colors.heartRate;

        return (
          <View
            key={m.key}
            style={[styles.metricRow, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={styles.metricInfo}>
              <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>{m.label}</Text>
              <View style={styles.metricValueRow}>
                <Text style={[styles.metricValue, { color: colors.foreground }]}>
                  {last}
                  {m.unit && (
                    <Text style={[styles.metricUnit, { color: colors.mutedForeground }]}>
                      {" "}
                      {m.unit}
                    </Text>
                  )}
                </Text>
                <View style={[styles.trendBadge, { backgroundColor: trendColor + "20" }]}>
                  <Feather
                    name={trend === "up" ? "trending-up" : trend === "down" ? "trending-down" : "minus"}
                    size={12}
                    color={trendColor}
                  />
                  <Text style={[styles.trendText, { color: trendColor }]}>
                    {Math.abs(Math.round(diff))}
                  </Text>
                </View>
              </View>
              <Text style={[styles.metricAvg, { color: colors.mutedForeground }]}>
                7-day avg: {avg}{m.unit}
              </Text>
            </View>
            <MiniChart data={data} width={80} height={44} color={m.color} />
          </View>
        );
      })}

      {/* Strain over week */}
      <View
        style={[styles.chartCard, { backgroundColor: colors.card, borderColor: colors.border }]}
      >
        <View style={styles.chartHeader}>
          <View>
            <Text style={[styles.chartTitle, { color: colors.foreground }]}>Strain vs Recovery</Text>
            <Text style={[styles.chartSubtitle, { color: colors.mutedForeground }]}>
              Balance for optimal adaptation
            </Text>
          </View>
        </View>
        {weekly.map((d) => (
          <View key={d.day} style={styles.compareRow}>
            <Text style={[styles.compareDay, { color: colors.mutedForeground }]}>{d.day}</Text>
            <View style={styles.compareBars}>
              <View style={[styles.compareBarTrack, { backgroundColor: colors.muted }]}>
                <View
                  style={[
                    styles.compareBar,
                    {
                      width: `${d.recovery}%` as any,
                      backgroundColor: colors.recovery + "CC",
                    },
                  ]}
                />
              </View>
              <View style={[styles.compareBarTrack, { backgroundColor: colors.muted }]}>
                <View
                  style={[
                    styles.compareBar,
                    {
                      width: `${(d.strain / 21) * 100}%` as any,
                      backgroundColor: colors.strain + "CC",
                    },
                  ]}
                />
              </View>
            </View>
          </View>
        ))}
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.recovery }]} />
            <Text style={[styles.legendLabel, { color: colors.mutedForeground }]}>Recovery</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.strain }]} />
            <Text style={[styles.legendLabel, { color: colors.mutedForeground }]}>Strain</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 0 },
  header: { fontSize: 32, fontFamily: "Inter_700Bold", letterSpacing: -1, marginBottom: 20 },
  periodRow: {
    flexDirection: "row",
    borderRadius: 12,
    padding: 4,
    marginBottom: 24,
  },
  periodBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 10,
  },
  periodLabel: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  chartCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    marginBottom: 12,
  },
  chartHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 20,
  },
  chartTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  chartSubtitle: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  chartUnit: { fontSize: 18, fontFamily: "Inter_700Bold" },
  barChart: { flexDirection: "row", alignItems: "flex-end", gap: 8, height: 110 },
  barItem: { flex: 1, alignItems: "center", gap: 6 },
  barTrack: {
    width: "100%",
    height: 100,
    justifyContent: "flex-end",
    borderRadius: 4,
  },
  bar: { width: "100%", borderRadius: 4 },
  barLabel: { fontSize: 11, fontFamily: "Inter_500Medium" },
  sectionTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
    marginTop: 8,
    marginBottom: 12,
  },
  metricRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 10,
  },
  metricInfo: { flex: 1 },
  metricLabel: { fontSize: 12, fontFamily: "Inter_500Medium", marginBottom: 4 },
  metricValueRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  metricValue: { fontSize: 24, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  metricUnit: { fontSize: 14, fontFamily: "Inter_400Regular" },
  metricAvg: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 4 },
  trendBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 20,
  },
  trendText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  compareRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8 },
  compareDay: { fontSize: 12, fontFamily: "Inter_500Medium", width: 30 },
  compareBars: { flex: 1, gap: 4 },
  compareBarTrack: { height: 6, borderRadius: 3, overflow: "hidden" },
  compareBar: { height: 6, borderRadius: 3 },
  legend: { flexDirection: "row", gap: 16, marginTop: 12 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendLabel: { fontSize: 12, fontFamily: "Inter_400Regular" },
});
