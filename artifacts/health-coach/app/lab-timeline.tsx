import { Feather } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LabMetricCard } from "@/components/LabMetricCard";
import { withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { buildLabSections, buildLabSummary, buildLabTimeline } from "@/lib/labTimeline";
import { LabMetricCategory } from "@/lib/types";

const SECTION_META: Record<LabMetricCategory, { title: string; subtitle: string }> = {
  vitals: { title: "Vitalwerte", subtitle: "Direkt aus deinem Health Graph" },
  body: { title: "Körper", subtitle: "Gewicht & Körperzusammensetzung" },
  lab: { title: "Laborwerte", subtitle: "Deterministische Demo-Werte" },
};
const SECTION_ORDER: LabMetricCategory[] = ["vitals", "body", "lab"];

export default function LabTimelineScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { history } = useFoodLoop();

  const metrics = useMemo(() => buildLabTimeline(history), [history]);
  const summary = useMemo(() => buildLabSummary(metrics), [metrics]);
  const sections = useMemo(() => buildLabSections(metrics, SECTION_ORDER), [metrics]);

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 60, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
          Lab Timeline
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, lineHeight: 20 }}>
          Dein langfristiger Gesundheits-Verlauf — Vitalwerte aus dem Health Graph plus deterministisch
          abgeleitete Körper- und Laborwerte.
        </Text>

        {/* Progress summary hero */}
        <View style={[styles.hero, { backgroundColor: c.ink }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Feather name="trending-up" size={15} color={withAlpha("#FFFFFF", 0.7)} />
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: withAlpha("#FFFFFF", 0.7) }}>
              {summary.sinceLabel ? `Seit ${summary.sinceLabel}` : "Fortschritt"}
            </Text>
          </View>
          <View style={styles.heroGrid}>
            {summary.entries.map((e) => (
              <View key={e.key} style={styles.heroCell}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: "#fff", letterSpacing: -0.4, fontVariant: ["tabular-nums"] }}>
                  {e.text}
                </Text>
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: withAlpha("#FFFFFF", 0.7), marginTop: 2 }}>
                  {e.label}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Demo-data disclaimer */}
        <View style={[styles.disclaimer, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Feather name="info" size={15} color={c.secondary} />
          <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, lineHeight: 17 }}>
            Körper- und Laborwerte sind deterministische Demo-Daten, keine echten Messungen. FoodLoop stellt
            keine Diagnosen und ersetzt keine ärztliche Beratung.
          </Text>
        </View>

        {sections.map((section) => {
          const meta = SECTION_META[section.category];
          return (
            <View key={section.category} style={{ marginTop: 26 }}>
              <View style={{ marginBottom: 12 }}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, letterSpacing: -0.3 }}>
                  {meta.title}
                </Text>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary, marginTop: 2 }}>
                  {meta.subtitle}
                </Text>
              </View>
              <View style={{ gap: 12 }}>
                {section.metrics.map((m) => (
                  <LabMetricCard key={m.key} metric={m} />
                ))}
              </View>
            </View>
          );
        })}

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 22, lineHeight: 16 }}>
          Werte werden deterministisch aus dem 90-Tage-Demo-Health-Graph berechnet und sind über Neustarts stabil.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { marginTop: 18, borderRadius: 24, padding: 18 },
  heroGrid: { flexDirection: "row", flexWrap: "wrap", marginTop: 14 },
  heroCell: { width: "50%", paddingVertical: 8 },
  disclaimer: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
