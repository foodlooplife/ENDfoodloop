import { Feather } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import { LayoutAnimation, Platform, Pressable, ScrollView, StyleSheet, Text, UIManager, View } from "react-native";

import { DriverCard } from "@/components/DriverCard";
import { HealthGraphConstellation } from "@/components/HealthGraphConstellation";
import { ScoreRing } from "@/components/ScoreRing";
import { ScoreTrend } from "@/components/ScoreTrend";
import { ProgressBar, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  buildScoreSeries,
  categoryInterpretation,
  categoryLabelDE,
} from "@/lib/scoreEngine";
import { LIFE_COMPONENT_LABELS } from "@/lib/lifeScore";
import { LifeComponentKey, SubScore } from "@/lib/types";

const ALGO_VERSION = "v1.0";

// Monochrome ramp for the 7 weighted components (darker = heavier pillar).
const COMPONENT_COLOR: Record<LifeComponentKey, string> = {
  recover: "#1D1D1F",
  move: "#48484A",
  fuel: "#6E6E73",
  mind: "#8E8E93",
  consistency: "#3A3A3C",
  lifestyle: "#636366",
  social: "#AEAEB2",
};

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export default function ScoreDetailScreen() {
  const c = useColors();
  const { score, lifeScore, lifeScoreSeries, history } = useFoodLoop();
  const [whyOpen, setWhyOpen] = useState(false);
  const subScores: SubScore[] = [
    lifeScore.consistency,
    lifeScore.lifestyle,
    lifeScore.social,
  ];

  const series = useMemo(() => buildScoreSeries(history, 90), [history]);
  const topPos = score.drivers.find((d) => d.direction === "positive");
  const topNeg = score.drivers.find((d) => d.direction === "negative");

  const toggleWhy = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setWhyOpen((v) => !v);
  };

  return (
    <ScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.hero, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.6, color: c.tertiary, marginBottom: 8 }}>
          FOODLOOP LIFE SCORE
        </Text>
        <ScoreRing value={lifeScore.total} category={lifeScore.category} size={200} />
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.secondary, textAlign: "center", marginTop: 16, lineHeight: 20 }}>
          {categoryInterpretation(lifeScore.category)}
        </Text>
        <View style={[styles.confBox, { backgroundColor: c.backgroundAlt }]}>
          <Feather name="layers" size={14} color={c.ink} />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
            Biologie {Math.round(lifeScore.bioTotal)} (80 %) + 3 Sub-Scores (20 %)
          </Text>
        </View>
        <View style={[styles.confBox, { backgroundColor: c.backgroundAlt, marginTop: 8 }]}>
          <Feather name="shield" size={14} color={c.ink} />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
            Konfidenz {Math.round(score.confidence * 100)}% · Kategorie {categoryLabelDE(lifeScore.category)}
          </Text>
        </View>
      </View>

      <View style={{ marginTop: 16 }}>
        <ScoreTrend life={lifeScoreSeries} bio={series} />
      </View>

      {/* Why this score — expandable */}
      <Pressable
        onPress={toggleWhy}
        style={[styles.whyHeader, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}
      >
        <View style={[styles.whyIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
          <Feather name="help-circle" size={18} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
            Warum dieser Score?
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 1 }}>
            Kein Black-Box-Wert — hier ist die Herleitung.
          </Text>
        </View>
        <Feather name={whyOpen ? "chevron-up" : "chevron-down"} size={20} color={c.tertiary} />
      </Pressable>

      {whyOpen ? (
        <View style={[styles.whyBody, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <WhyLine
            icon="trending-down"
            title="Stärkster Gegenwind"
            text={topNeg ? `${topNeg.title} — ${topNeg.explanation}` : "Heute kein klarer negativer Treiber."}
          />
          <WhyLine
            icon="trending-up"
            title="Stärkster Rückenwind"
            text={topPos ? `${topPos.title} — ${topPos.explanation}` : "Heute kein klarer positiver Treiber."}
          />
          <WhyLine
            icon="git-commit"
            title="Rechenweg"
            text="Rohdaten → Normalisierung gegen deine 28-Tage-Baseline (z-Score) → gewichtete Pillar-Scores (Recover 35 %, Move/Fuel je 25 %, Mind 15 %) = Biological Score. Dieser trägt 80 % des Life Scores; Consistency, Lifestyle & Social ergänzen die übrigen 20 %."
          />
          <WhyLine
            icon="cpu"
            title="Algorithmus"
            text={`FoodLoop Score Engine ${ALGO_VERSION} · deterministisch · der AI Coach erklärt das Ergebnis, verändert es aber nie.`}
            last
          />
        </View>
      ) : null}

      <Text style={styles.section(c)}>So setzt sich dein Life Score zusammen</Text>
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
        {lifeScore.components.map((comp, i) => {
          const color = COMPONENT_COLOR[comp.key];
          return (
            <View
              key={comp.key}
              style={[
                styles.weightRow,
                i < lifeScore.components.length - 1 && { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: color }]} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                    {comp.label}
                    <Text style={{ color: c.tertiary }}>
                      {"  ·  "}
                      {Math.round(comp.weight * 100)}%
                      {comp.kind === "sub" ? " · Sub" : ""}
                    </Text>
                  </Text>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink }}>
                    {comp.score}
                  </Text>
                </View>
                <ProgressBar value={comp.score} color={color} />
              </View>
            </View>
          );
        })}
      </View>

      <Text style={styles.section(c)}>Ergänzende Sub-Scores</Text>
      <View style={{ gap: 12 }}>
        {subScores.map((sub) => (
          <View
            key={sub.key}
            style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 14 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={[styles.dot, { backgroundColor: COMPONENT_COLOR[sub.key], marginTop: 0 }]} />
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                  {LIFE_COMPONENT_LABELS[sub.key]}
                </Text>
              </View>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink }}>{sub.score}</Text>
            </View>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12.5, color: c.secondary, paddingHorizontal: 16, marginTop: 6, lineHeight: 18 }}>
              {sub.summary}
            </Text>
            <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, gap: 12 }}>
              {sub.factors.map((f) => (
                <View key={f.key}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink }}>
                      {f.label}
                      <Text style={{ color: c.tertiary }}>{"  ·  "}{Math.round(f.weight * 100)}%</Text>
                    </Text>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>
                      {Math.round(f.value)}
                    </Text>
                  </View>
                  <ProgressBar value={f.value} color={COMPONENT_COLOR[sub.key]} />
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11.5, color: c.tertiary, marginTop: 4, lineHeight: 16 }}>
                    {f.detail}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ))}
      </View>

      <Text style={styles.section(c)}>Treiber heute</Text>
      <View style={{ gap: 12 }}>
        {score.drivers.map((d) => (
          <DriverCard key={`${d.pillar}_${d.metricKey}`} driver={d} />
        ))}
      </View>

      <Text style={styles.section(c)}>Datenqualität & Konfidenz</Text>
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg, paddingVertical: 4 }]}>
        <QualityRow label="Konfidenz" value={`${Math.round(score.confidence * 100)} %`} />
        <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
          <ProgressBar value={score.confidence * 100} color={c.ink} />
        </View>
        <QualityRow label="Datenquellen" value="Wearable + manuell" divider />
        <QualityRow label="Baseline-Fenster" value="28 Tage" divider />
        <QualityRow label="Aktualität" value="Heute" divider />
        <QualityRow label="Algorithmus" value={ALGO_VERSION} divider last />
      </View>

      <HealthGraphConstellation scoreText={`${score.total}/100`} />

      <View style={[styles.method, { backgroundColor: withAlpha(c.ink, 0.04), borderColor: withAlpha(c.ink, 0.1) }]}>
        <Feather name="info" size={15} color={c.ink} />
        <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, lineHeight: 18 }}>
          Der Biological Score wird deterministisch berechnet. Der AI Coach erklärt
          dieses Ergebnis, verändert es aber nie.
        </Text>
      </View>
    </ScrollView>
  );
}

function WhyLine({
  icon,
  title,
  text,
  last,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  text: string;
  last?: boolean;
}) {
  const c = useColors();
  return (
    <View style={[styles.whyLine, !last && { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <Feather name={icon} size={15} color={c.ink} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink, marginBottom: 3 }}>
          {title}
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19 }}>
          {text}
        </Text>
      </View>
    </View>
  );
}

function QualityRow({
  label,
  value,
  divider,
  last,
}: {
  label: string;
  value: string;
  divider?: boolean;
  last?: boolean;
}) {
  const c = useColors();
  return (
    <View
      style={[
        styles.qRow,
        divider && { borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth },
        last && { paddingBottom: 14 },
      ]}
    >
      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.secondary }}>{label}</Text>
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>{value}</Text>
    </View>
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
  whyHeader: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 12,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
  },
  whyIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  whyBody: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    marginTop: 8,
  },
  whyLine: {
    flexDirection: "row" as const,
    gap: 10,
    paddingVertical: 14,
  },
  qRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  method: {
    flexDirection: "row" as const,
    gap: 10,
    padding: 16,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 24,
  },
};
