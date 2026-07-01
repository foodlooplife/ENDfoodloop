import { Feather } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { donateSiriActivity } from "@/lib/siriIntents";
import {
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
} from "react-native";

import { DriverCard } from "@/components/DriverCard";
import { HealthGraphConstellation } from "@/components/HealthGraphConstellation";
import { InfoIcon } from "@/components/GlossarySheet";
import { ScoreRing } from "@/components/ScoreRing";
import { ScoreTrend } from "@/components/ScoreTrend";
import { ProgressBar, Skeleton, withAlpha } from "@/components/ui";
import { BandedArc } from "@/components/viz";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useServerScore } from "@/hooks/useServerScore";
import { useColors } from "@/hooks/useColors";
import { track } from "@/lib/analytics";
import {
  buildScoreSeries,
  categoryInterpretation,
  categoryLabelDE,
} from "@/lib/scoreEngine";
import { buildWeeklyInsight, LIFE_COMPONENT_LABELS, LIFE_COMPONENT_WEIGHTS } from "@/lib/lifeScore";
import { LifeComponentKey, LifeScoreComponent, SubScore } from "@/lib/types";
import { tapFeedback } from "@/components/ui";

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

// ---------- Stacked breakdown bar ----------

function LifeScoreBreakdownBar({
  components,
  total,
  selectedKey,
  onSelect,
}: {
  components: LifeScoreComponent[];
  total: number;
  selectedKey: LifeComponentKey | null;
  onSelect: (key: LifeComponentKey) => void;
}) {
  const c = useColors();
  const safeTotal = Math.max(total, 1);

  const selected = selectedKey
    ? components.find((comp) => comp.key === selectedKey) ?? null
    : null;

  return (
    <View
      style={[
        styles.breakdownCard,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
      ]}
    >
      <Text
        style={{
          fontFamily: "Inter_600SemiBold",
          fontSize: 13,
          color: c.secondary,
          marginBottom: 10,
          letterSpacing: 0.2,
        }}
      >
        Anteil am Life Score
      </Text>

      {/* Stacked bar */}
      <View
        style={{
          flexDirection: "row",
          height: 28,
          borderRadius: 8,
          overflow: "hidden",
          gap: 1.5,
        }}
      >
        {components.map((comp) => {
          const pct = (comp.contribution / safeTotal) * 100;
          const isSelected = selectedKey === comp.key;
          return (
            <Pressable
              key={comp.key}
              onPress={() => {
                tapFeedback();
                onSelect(comp.key);
              }}
              style={[
                {
                  flex: pct,
                  backgroundColor: COMPONENT_COLOR[comp.key],
                  opacity: selectedKey && !isSelected ? 0.35 : 1,
                  borderRadius: 3,
                },
                isSelected && {
                  borderWidth: 2,
                  borderColor: c.ink,
                },
              ]}
            />
          );
        })}
      </View>

      {/* Legend dots */}
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 8,
          marginTop: 10,
        }}
      >
        {components.map((comp) => {
          const isSelected = selectedKey === comp.key;
          const pct = Math.round((comp.contribution / safeTotal) * 100);
          return (
            <Pressable
              key={comp.key}
              onPress={() => {
                tapFeedback();
                onSelect(comp.key);
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: 5 }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: COMPONENT_COLOR[comp.key],
                  opacity: selectedKey && !isSelected ? 0.35 : 1,
                }}
              />
              <Text
                style={{
                  fontFamily: isSelected ? "Inter_600SemiBold" : "Inter_400Regular",
                  fontSize: 12,
                  color: isSelected ? c.ink : c.secondary,
                }}
              >
                {comp.label} {pct}%
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Selected component callout */}
      {selected ? (
        <View
          style={[
            styles.callout,
            {
              backgroundColor: withAlpha(COMPONENT_COLOR[selected.key], 0.07),
              borderColor: withAlpha(COMPONENT_COLOR[selected.key], 0.2),
            },
          ]}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <View
              style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: COMPONENT_COLOR[selected.key],
              }}
            />
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink }}>
              {selected.label}
              {selected.kind === "sub" ? " · Sub-Score" : " · Biologie"}
            </Text>
          </View>
          <View style={{ flexDirection: "row", gap: 20 }}>
            <CalloutStat label="Score" value={`${selected.score}`} />
            <CalloutStat label="Gewicht" value={`${Math.round(selected.weight * 100)} %`} />
            <CalloutStat
              label="Beitrag"
              value={`+${selected.contribution.toFixed(1)} Pkt.`}
            />
          </View>
        </View>
      ) : (
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 12,
            color: c.tertiary,
            marginTop: 12,
            lineHeight: 17,
          }}
        >
          Tippe auf ein Segment oder eine Komponente, um den Beitrag zu sehen.
        </Text>
      )}
    </View>
  );
}

function CalloutStat({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return (
    <View>
      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink }}>{value}</Text>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, marginTop: 1 }}>
        {label}
      </Text>
    </View>
  );
}

// ---------- Main screen ----------

export default function ScoreDetailScreen() {
  const c = useColors();
  const { score, lifeScore, lifeScoreSeries, subScoreSeries, history } = useFoodLoop();
  const server = useServerScore();
  const bioTotal = server.source === "server" ? server.total : score.total;
  const bioConfidence =
    server.source === "server" ? server.confidence : score.confidence;

  useEffect(() => {
    track("score_viewed");
    void donateSiriActivity("ScoreQuery", { score: score.total });
  }, []);
  const [whyOpen, setWhyOpen] = useState(false);
  const [trendReady, setTrendReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setTrendReady(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const [selectedKey, setSelectedKey] = useState<LifeComponentKey | null>(null);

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

  const handleSelectComponent = (key: LifeComponentKey) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSelectedKey((prev) => (prev === key ? null : key));
  };

  return (
    <ScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.hero,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
            borderRadius: c.radiusLg,
          },
        ]}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
          <Text
            style={{
              fontFamily: "Inter_600SemiBold",
              fontSize: 11,
              letterSpacing: 1.6,
              color: c.tertiary,
            }}
          >
            FOODLOOP LIFE SCORE
          </Text>
          <InfoIcon glossaryId="life_score" size={11} />
        </View>
        <ScoreRing value={lifeScore.total} category={lifeScore.category} size={200} />
        <Text
          style={{
            fontFamily: "Inter_500Medium",
            fontSize: 14,
            color: c.secondary,
            textAlign: "center",
            marginTop: 16,
            lineHeight: 20,
          }}
        >
          {categoryInterpretation(lifeScore.category)}
        </Text>
        <View style={[styles.confBox, { backgroundColor: c.backgroundAlt }]}>
          <Feather name="layers" size={14} color={c.ink} />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
            Biologie {Math.round(bioTotal)} (80 %) + 3 Sub-Scores (20 %)
          </Text>
        </View>
        <View style={[styles.confBox, { backgroundColor: c.backgroundAlt, marginTop: 8 }]}>
          <Feather name="shield" size={14} color={c.ink} />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
            Konfidenz {Math.round(bioConfidence * 100)}% · Kategorie{" "}
            {categoryLabelDE(lifeScore.category)}
          </Text>
        </View>
        <View style={[styles.confBox, { backgroundColor: c.backgroundAlt, marginTop: 8 }]}>
          <Feather
            name={server.source === "server" ? "cloud" : "smartphone"}
            size={14}
            color={c.ink}
          />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
            {server.source === "server"
              ? "Quelle: Live-Gesundheitsdaten (serverberechnet)"
              : "Quelle: Demo-Daten (offline)"}
          </Text>
        </View>
      </View>

      {/* Band position — where today sits across the five categories */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
            borderRadius: c.radiusLg,
            marginTop: 16,
            paddingVertical: 18,
            alignItems: "center",
          },
        ]}
      >
        <Text
          style={{
            fontFamily: "Inter_600SemiBold",
            fontSize: 11,
            letterSpacing: 1.6,
            color: c.tertiary,
            alignSelf: "flex-start",
            marginBottom: 4,
          }}
        >
          WO DEIN SCORE HEUTE STEHT
        </Text>
        <BandedArc value={lifeScore.total} size={208} />
      </View>

      <View style={{ marginTop: 16 }}>
        {trendReady ? (
          <ScoreTrend life={lifeScoreSeries} bio={series} subScores={subScoreSeries} />
        ) : (
          <View
            style={[
              styles.card,
              {
                backgroundColor: c.surface,
                borderColor: c.border,
                borderRadius: c.radiusLg,
                padding: 16,
                gap: 10,
              },
            ]}
          >
            <Skeleton width="40%" height={11} />
            <Skeleton width="100%" height={120} radius={10} style={{ marginTop: 4 }} />
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Skeleton width={32} height={9} />
              <Skeleton width={32} height={9} />
              <Skeleton width={32} height={9} />
            </View>
          </View>
        )}
      </View>

      {/* Weekly delta insight — what moved the sub-scores this week */}
      {subScoreSeries && subScoreSeries.length >= 2 ? (
        <View style={{ marginTop: 12 }}>
          <WeeklyDeltaSummary
            subScoreSeries={subScoreSeries}
            consistency={lifeScore.consistency}
            social={lifeScore.social}
            lifestyle={lifeScore.lifestyle}
          />
        </View>
      ) : null}

      {/* Stacked breakdown bar — tied visually to the trend above */}
      <View style={{ marginTop: 12 }}>
        <LifeScoreBreakdownBar
          components={lifeScore.components}
          total={lifeScore.total}
          selectedKey={selectedKey}
          onSelect={handleSelectComponent}
        />
      </View>

      {/* Why this score — expandable */}
      <Pressable
        onPress={toggleWhy}
        style={[
          styles.whyHeader,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
            borderRadius: c.radiusLg,
          },
        ]}
      >
        <View style={[styles.whyIcon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
          <Feather name="help-circle" size={18} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
            Warum dieser Score?
          </Text>
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 12,
              color: c.tertiary,
              marginTop: 1,
            }}
          >
            Kein Black-Box-Wert — hier ist die Herleitung.
          </Text>
        </View>
        <Feather
          name={whyOpen ? "chevron-up" : "chevron-down"}
          size={20}
          color={c.tertiary}
        />
      </Pressable>

      {whyOpen ? (
        <View
          style={[
            styles.whyBody,
            {
              backgroundColor: c.surface,
              borderColor: c.border,
              borderRadius: c.radiusLg,
            },
          ]}
        >
          <WhyLine
            icon="trending-down"
            title="Stärkster Gegenwind"
            text={
              topNeg
                ? `${topNeg.title} — ${topNeg.explanation}`
                : "Heute kein klarer negativer Treiber."
            }
          />
          <WhyLine
            icon="trending-up"
            title="Stärkster Rückenwind"
            text={
              topPos
                ? `${topPos.title} — ${topPos.explanation}`
                : "Heute kein klarer positiver Treiber."
            }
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
      <View
        style={[
          styles.card,
          { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
        ]}
      >
        {lifeScore.components.map((comp, i) => {
          const color = COMPONENT_COLOR[comp.key];
          const isSelected = selectedKey === comp.key;
          return (
            <Pressable
              key={comp.key}
              onPress={() => handleSelectComponent(comp.key)}
              style={[
                styles.weightRow,
                i < lifeScore.components.length - 1 && {
                  borderBottomColor: c.border,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                },
                isSelected && {
                  backgroundColor: withAlpha(color, 0.06),
                  marginHorizontal: -16,
                  paddingHorizontal: 16,
                  borderRadius: 0,
                },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: color, opacity: isSelected ? 1 : 0.7 }]} />
              <View style={{ flex: 1 }}>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    marginBottom: 6,
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: isSelected ? "Inter_700Bold" : "Inter_600SemiBold",
                      fontSize: 15,
                      color: c.ink,
                    }}
                  >
                    {comp.label}
                    <Text style={{ color: c.tertiary, fontFamily: "Inter_400Regular" }}>
                      {"  ·  "}
                      {Math.round(comp.weight * 100)}%
                      {comp.kind === "sub" ? " · Sub" : ""}
                    </Text>
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    {isSelected && (
                      <Text
                        style={{
                          fontFamily: "Inter_400Regular",
                          fontSize: 12,
                          color: c.tertiary,
                        }}
                      >
                        +{comp.contribution.toFixed(1)} Pkt.
                      </Text>
                    )}
                    <Text
                      style={{
                        fontFamily: "Inter_700Bold",
                        fontSize: 15,
                        color: c.ink,
                      }}
                    >
                      {comp.score}
                    </Text>
                  </View>
                </View>
                <ProgressBar value={comp.score} color={color} />
              </View>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.section(c)}>Ergänzende Sub-Scores</Text>
      <View style={{ gap: 12 }}>
        {subScores.map((sub) => (
          <View
            key={sub.key}
            style={[
              styles.card,
              {
                backgroundColor: c.surface,
                borderColor: c.border,
                borderRadius: c.radiusLg,
              },
            ]}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingHorizontal: 16,
                paddingTop: 14,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: COMPONENT_COLOR[sub.key], marginTop: 0 },
                  ]}
                />
                <Text
                  style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}
                >
                  {LIFE_COMPONENT_LABELS[sub.key]}
                </Text>
              </View>
              <Text
                style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink }}
              >
                {sub.score}
              </Text>
            </View>
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 12.5,
                color: c.secondary,
                paddingHorizontal: 16,
                marginTop: 6,
                lineHeight: 18,
              }}
            >
              {sub.summary}
            </Text>
            <View
              style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, gap: 12 }}
            >
              {sub.factors.map((f) => (
                <View key={f.key}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      marginBottom: 4,
                    }}
                  >
                    <Text
                      style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink }}
                    >
                      {f.label}
                      <Text style={{ color: c.tertiary }}>
                        {"  ·  "}
                        {Math.round(f.weight * 100)}%
                      </Text>
                    </Text>
                    <Text
                      style={{
                        fontFamily: "Inter_600SemiBold",
                        fontSize: 13,
                        color: c.secondary,
                      }}
                    >
                      {Math.round(f.value)}
                    </Text>
                  </View>
                  <ProgressBar value={f.value} color={COMPONENT_COLOR[sub.key]} />
                  <Text
                    style={{
                      fontFamily: "Inter_400Regular",
                      fontSize: 11.5,
                      color: c.tertiary,
                      marginTop: 4,
                      lineHeight: 16,
                    }}
                  >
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
      <View
        style={[
          styles.card,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
            borderRadius: c.radiusLg,
            paddingVertical: 4,
          },
        ]}
      >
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

      <View
        style={[
          styles.method,
          {
            backgroundColor: withAlpha(c.ink, 0.04),
            borderColor: withAlpha(c.ink, 0.1),
          },
        ]}
      >
        <Feather name="info" size={15} color={c.ink} />
        <Text
          style={{
            flex: 1,
            fontFamily: "Inter_400Regular",
            fontSize: 12,
            color: c.secondary,
            lineHeight: 18,
          }}
        >
          Der Biological Score wird deterministisch berechnet. Der AI Coach erklärt
          dieses Ergebnis, verändert es aber nie.
        </Text>
      </View>
    </ScrollView>
  );
}

// ---------- Weekly delta summary ----------

function WeeklyDeltaSummary({
  subScoreSeries,
  consistency,
  social,
  lifestyle,
}: {
  subScoreSeries: { date: string; consistency: number; lifestyle: number; social: number }[];
  consistency: SubScore;
  social: SubScore;
  lifestyle: SubScore;
}) {
  const c = useColors();
  const insight = useMemo(
    () => buildWeeklyInsight(subScoreSeries, consistency, social, lifestyle),
    [subScoreSeries, consistency, social, lifestyle],
  );

  if (insight.sentences.length === 0) return null;

  const deltaLabel =
    insight.topDelta > 0
      ? `+${insight.topDelta}`
      : insight.topDelta < 0
        ? `${insight.topDelta}`
        : null;

  return (
    <View
      style={[
        styles.weeklyCard,
        {
          backgroundColor: c.surface,
          borderColor: c.border,
          borderRadius: c.radiusLg,
        },
      ]}
    >
      <View style={styles.weeklyHeader}>
        <Feather name="activity" size={15} color={c.ink} />
        <Text
          style={{
            fontFamily: "Inter_600SemiBold",
            fontSize: 13,
            color: c.secondary,
            flex: 1,
          }}
        >
          Was hat diese Woche deinen Score bewegt?
        </Text>
        {deltaLabel ? (
          <Text
            style={{
              fontFamily: "Inter_700Bold",
              fontSize: 13,
              color: c.ink,
            }}
          >
            {deltaLabel}
          </Text>
        ) : null}
      </View>
      <View style={{ gap: 8 }}>
        {insight.sentences.map((sentence, i) => (
          <Text
            key={i}
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 13,
              color: c.secondary,
              lineHeight: 19,
            }}
          >
            {sentence}
          </Text>
        ))}
      </View>
    </View>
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
    <View
      style={[
        styles.whyLine,
        !last && { borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth },
      ]}
    >
      <Feather name={icon} size={15} color={c.ink} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text
          style={{
            fontFamily: "Inter_600SemiBold",
            fontSize: 13,
            color: c.ink,
            marginBottom: 3,
          }}
        >
          {title}
        </Text>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 13,
            color: c.secondary,
            lineHeight: 19,
          }}
        >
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
      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.secondary }}>
        {label}
      </Text>
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
        {value}
      </Text>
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
  breakdownCard: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  callout: {
    marginTop: 14,
    padding: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  weeklyCard: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  weeklyHeader: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 8,
    marginBottom: 2,
  },
};
