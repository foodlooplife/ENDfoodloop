import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Stack } from "expo-router";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Badge, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import {
  investorMetrics,
  investorPipeline,
  investorRevenue,
} from "@/lib/demoData";

export default function InvestorScreen() {
  const c = useColors();

  const maxRev = Math.max(...investorRevenue);
  const revGrowth = Math.round(
    ((investorRevenue[investorRevenue.length - 1] - investorRevenue[0]) /
      investorRevenue[0]) *
      100,
  );
  const pipelineTotal = investorPipeline.reduce((s, p) => s + p.count, 0);

  return (
    <>
      <Stack.Screen options={{ title: "Investor-Demo" }} />
      <ScrollView
        style={{ backgroundColor: c.background }}
        contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <LinearGradient
          colors={[c.ink, "#2A2A30"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.hero, { borderRadius: c.radiusLg }]}
        >
          <View style={styles.heroTop}>
            <Feather name="trending-up" size={18} color="#fff" />
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: withAlpha("#FFFFFF", 0.7) }}>
              FoodLoop · Kennzahlen (Demo)
            </Text>
          </View>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 38, color: "#fff", letterSpacing: -1, marginTop: 14 }}>
            €168k
          </Text>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: withAlpha("#FFFFFF", 0.7), marginTop: 2 }}>
            Monatliche Run-Rate · +{revGrowth}% in 12 Wochen
          </Text>

          {/* Revenue bars */}
          <View style={styles.revBars}>
            {investorRevenue.map((v, i) => (
              <View key={i} style={styles.revCol}>
                <View
                  style={{
                    width: "100%",
                    height: `${Math.max(8, (v / maxRev) * 100)}%`,
                    backgroundColor: i === investorRevenue.length - 1 ? "#fff" : withAlpha("#FFFFFF", 0.34),
                    borderRadius: 3,
                  }}
                />
              </View>
            ))}
          </View>
        </LinearGradient>

        {/* KPI grid */}
        <Text style={styles.section}>Wachstum & Engagement</Text>
        <View style={styles.grid}>
          {investorMetrics.map((m) => (
            <View
              key={m.label}
              style={[styles.kpi, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}
            >
              <View style={[styles.kpiIcon, { backgroundColor: withAlpha(c.indigo, 0.12) }]}>
                <Feather name={m.icon as any} size={16} color={c.indigo} />
              </View>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, letterSpacing: -0.5, marginTop: 12 }}>
                {m.value}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
                {m.label}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 8 }}>
                <Feather
                  name={m.positive ? "arrow-up-right" : "arrow-down-right"}
                  size={13}
                  color={m.positive ? c.green : c.red}
                />
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: m.positive ? c.green : c.red }}>
                  {m.delta}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* B2B pipeline */}
        <Text style={styles.section}>Corporate Pipeline</Text>
        <View style={[styles.panel, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          {investorPipeline.map((stage, i) => (
            <View key={stage.label} style={{ marginBottom: i < investorPipeline.length - 1 ? 16 : 0 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 7 }}>
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.secondary }}>
                  {stage.label}
                </Text>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink }}>
                  {stage.count}
                </Text>
              </View>
              <View style={{ height: 10, borderRadius: 999, backgroundColor: c.surfaceSunken, overflow: "hidden" }}>
                <View
                  style={{
                    width: `${(stage.count / pipelineTotal) * 100}%`,
                    height: "100%",
                    borderRadius: 999,
                    backgroundColor: stage.color,
                  }}
                />
              </View>
            </View>
          ))}
        </View>

        {/* Moat / thesis */}
        <Text style={styles.section}>Warum FoodLoop</Text>
        <View style={{ gap: 10 }}>
          <ThesisRow
            icon="cpu"
            title="Deterministische Score-Engine"
            detail="Transparent, erklärbar und auditierbar — kein Black-Box-Modell."
          />
          <ThesisRow
            icon="lock"
            title="Privacy-first als Moat"
            detail="Granulare Einwilligung schafft Vertrauen und höhere Retention."
          />
          <ThesisRow
            icon="layers"
            title="Ökosystem-Umsatz"
            detail="Shop, Connect und Corporate Seats über einem Engagement-Kern."
          />
        </View>

        <View style={{ marginTop: 18, flexDirection: "row", justifyContent: "center" }}>
          <Badge label="Demo-Daten · keine echten Finanzkennzahlen" color={c.tertiary} />
        </View>
      </ScrollView>
    </>
  );
}

function ThesisRow({
  icon,
  title,
  detail,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  detail: string;
}) {
  const c = useColors();
  return (
    <View style={[styles.thesis, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
      <View style={[styles.thesisIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
        <Feather name={icon} size={17} color={c.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
          {title}
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 2, lineHeight: 18 }}>
          {detail}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { padding: 22, overflow: "hidden" },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  revBars: { flexDirection: "row", alignItems: "flex-end", gap: 4, height: 64, marginTop: 20 },
  revCol: { flex: 1, height: "100%", justifyContent: "flex-end" },
  section: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: "#111114",
    letterSpacing: -0.3,
    marginTop: 28,
    marginBottom: 14,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  kpi: {
    width: "47.5%",
    flexGrow: 1,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kpiIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  panel: { padding: 18, borderWidth: StyleSheet.hairlineWidth },
  thesis: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    padding: 15,
    borderWidth: StyleSheet.hairlineWidth,
  },
  thesisIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
