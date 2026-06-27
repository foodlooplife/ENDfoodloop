import { Feather } from "@expo/vector-icons";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { DriverCard } from "@/components/DriverCard";
import { ProgressBar, withAlpha } from "@/components/ui";
import { ScoreRing } from "@/components/ScoreRing";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  PILLAR_META,
  categoryInterpretation,
  categoryLabelDE,
} from "@/lib/scoreEngine";
import { PillarKey } from "@/lib/types";

const PILLAR_WEIGHTS: Record<PillarKey, number> = {
  recover: 35,
  move: 25,
  fuel: 25,
  mind: 15,
};

export default function ScoreDetailScreen() {
  const c = useColors();
  const { score } = useFoodLoop();
  const pillarKeys: PillarKey[] = ["recover", "move", "fuel", "mind"];

  return (
    <ScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.hero, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
        <ScoreRing value={score.total} category={score.category} size={200} />
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.secondary, textAlign: "center", marginTop: 16, lineHeight: 20 }}>
          {categoryInterpretation(score.category)}
        </Text>
        <View style={[styles.confBox, { backgroundColor: c.backgroundAlt }]}>
          <Feather name="shield" size={14} color={c.indigo} />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
            Konfidenz {Math.round(score.confidence * 100)}% · Kategorie {categoryLabelDE(score.category)}
          </Text>
        </View>
      </View>

      <Text style={styles.section(c)}>So setzt sich dein Score zusammen</Text>
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
        {pillarKeys.map((k, i) => {
          const color = c[k];
          return (
            <View
              key={k}
              style={[
                styles.weightRow,
                i < pillarKeys.length - 1 && { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: color }]} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                    {PILLAR_META[k].label}
                    <Text style={{ color: c.tertiary }}>  ·  {PILLAR_WEIGHTS[k]}%</Text>
                  </Text>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink }}>
                    {Math.round(score.pillars[k].score)}
                  </Text>
                </View>
                <ProgressBar value={score.pillars[k].score} color={color} />
              </View>
            </View>
          );
        })}
      </View>

      <Text style={styles.section(c)}>Treiber heute</Text>
      <View style={{ gap: 12 }}>
        {score.drivers.map((d) => (
          <DriverCard key={`${d.pillar}_${d.metricKey}`} driver={d} />
        ))}
      </View>

      <View style={[styles.method, { backgroundColor: withAlpha(c.indigo, 0.06), borderColor: withAlpha(c.indigo, 0.15) }]}>
        <Feather name="info" size={15} color={c.indigo} />
        <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, lineHeight: 18 }}>
          Der Biological Score wird deterministisch berechnet: Rohdaten → Normalisierung
          gegen deine 28-Tage-Baseline (z-Score) → gewichtete Pillar-Scores → Gesamtscore.
          Der AI Coach erklärt dieses Ergebnis, verändert es aber nie.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = {
  hero: {
    alignItems: "center" as const,
    padding: 24,
    borderWidth: StyleSheet.hairlineWidth,
  },
  confBox: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    marginTop: 16,
  },
  section: (c: ReturnType<typeof useColors>) => ({
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: c.ink,
    letterSpacing: -0.3,
    marginTop: 28,
    marginBottom: 12,
  }),
  card: {
    paddingHorizontal: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  weightRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 12,
    paddingVertical: 14,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  method: {
    flexDirection: "row" as const,
    gap: 10,
    padding: 16,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 24,
  },
};
