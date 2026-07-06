import { Feather } from "@expo/vector-icons";
import React, { useEffect, useMemo, useRef, useState } from "react";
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
import { router } from "expo-router";
import Svg, { Polyline } from "react-native-svg";

import { ActionFeedbackCard } from "@/components/ActionFeedbackCard";
import { DriverCard } from "@/components/DriverCard";
import { HealthGraphConstellation } from "@/components/HealthGraphConstellation";
import { InfoIcon } from "@/components/GlossarySheet";
import { ModelUpdateNote } from "@/components/ModelUpdateNote";
import { ScoreRing } from "@/components/ScoreRing";
import { ScoreTrend } from "@/components/ScoreTrend";
import { ProgressBar, Skeleton, withAlpha } from "@/components/ui";
import { UpgradeGate } from "@/components/UpgradeGate";
import { BandedArc } from "@/components/viz";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useServerScore } from "@/hooks/useServerScore";
import { useColors } from "@/hooks/useColors";
import { usePaywallTriggers } from "@/hooks/usePaywallTriggers";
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
        Anteil am Score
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
              {selected.kind === "sub" ? " · Verhalten" : " · Biologie"}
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
  const { score, lifeScore, lifeScoreSeries, subScoreSeries, history, selectedTier } = useFoodLoop();
  const server = useServerScore();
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

  // ---- Trigger 1: Score-Trend Upgrade Nudge ----
  const { shouldShowPaywallTrigger, markPaywallShown, markPaywallDismissed } = usePaywallTriggers();
  const [showTrendNudge, setShowTrendNudge] = useState(false);
  const trendNudgeChecked = useRef(false);
  useEffect(() => {
    if (trendNudgeChecked.current) return;
    trendNudgeChecked.current = true;
    if (
      selectedTier === "free" &&
      history.length >= 7 &&
      shouldShowPaywallTrigger("score_trend")
    ) {
      setShowTrendNudge(true);
      markPaywallShown("score_trend");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dismissTrendNudge = () => {
    setShowTrendNudge(false);
    markPaywallDismissed("score_trend");
  };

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
            FOODLOOP SCORE
          </Text>
          <InfoIcon glossaryId="score" size={11} />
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
              : "Quelle: Lokal berechnet (offline)"}
          </Text>
        </View>
      </View>

      {/* Model/policy update note — subtle "what changed" info (read-only). */}
      <View style={{ marginTop: 16 }}>
        <ModelUpdateNote />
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
        <UpgradeGate
          featureKey="score_trend_30d"
          teaser={
            <View
              style={[
                styles.card,
                { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg, padding: 16, gap: 10 },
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
          }
        >
          {trendReady ? (
            <ScoreTrend life={lifeScoreSeries} subScores={subScoreSeries} />
          ) : (
            <View
              style={[
                styles.card,
                { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg, padding: 16, gap: 10 },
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
        </UpgradeGate>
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
            text="Rohdaten → Normalisierung gegen deine 28-Tage-Baseline (z-Score) → 7 Komponenten mit festem Gewicht: Recover 28 %, Move 20 %, Fuel 20 %, Mind 12 %, Consistency 8 %, Lifestyle 7 %, Social 5 %. Alle Gewichte summieren sich zu 100 % — ein einzelner FoodLoop Score."
          />
          <WhyLine
            icon="cpu"
            title="Algorithmus"
            text={`FoodLoop Score Engine ${ALGO_VERSION} · deterministisch · der AI Coach erklärt das Ergebnis, verändert es aber nie.`}
            last
          />
        </View>
      ) : null}

      <Text style={styles.section(c)}>So setzt sich dein Score zusammen</Text>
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

      <Text style={styles.section(c)}>Treiber heute</Text>
      <View style={{ gap: 12 }}>
        {score.drivers.map((d) => (
          <DriverCard key={`${d.pillar}_${d.metricKey}`} driver={d} />
        ))}
      </View>

      {server.recommendations.length > 0 ? (
        <>
          <Text style={styles.section(c)}>Empfohlene Maßnahmen</Text>
          <Text
            style={{
              fontFamily: "Inter_400Regular",
              fontSize: 12.5,
              color: c.tertiary,
              lineHeight: 18,
              marginTop: -6,
              marginBottom: 12,
            }}
          >
            Gib Rückmeldung, damit der Coach lernt, was bei dir wirkt.
          </Text>
          <View style={{ gap: 12 }}>
            {server.recommendations.map((r) => (
              <ActionFeedbackCard
                key={r.id}
                id={r.id}
                title={r.title}
                reason={r.reason}
                enabled={server.source === "server"}
              />
            ))}
          </View>
        </>
      ) : null}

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
          Der FoodLoop Score wird deterministisch berechnet. Der AI Coach erklärt
          dieses Ergebnis, verändert es aber nie.
        </Text>
      </View>
    </ScrollView>
  );
}

// ---------- Trigger 1: Score Trend Upgrade Nudge ----------

function ScoreTrendNudge({ onDismiss }: { onDismiss: () => void }) {
  const c = useColors();

  // Decorative "peeking" polyline representing a blurred 30d trend
  const peekPoints = [0.55, 0.6, 0.52, 0.65, 0.58, 0.7, 0.62, 0.75, 0.68, 0.8]
    .map((h, i, arr) => {
      const x = (i / (arr.length - 1)) * 280;
      const y = 40 - h * 36;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <View
      style={[
        nudgeStyles.card,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
      ]}
    >
      <View style={nudgeStyles.header}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: c.tertiary, letterSpacing: 1, marginBottom: 4 }}>
            DEIN VERLAUF
          </Text>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink, letterSpacing: -0.2 }}>
            Sieh deinen vollen Verlauf
          </Text>
        </View>
        <Pressable onPress={onDismiss} hitSlop={10} accessibilityRole="button" accessibilityLabel="Schließen">
          <Feather name="x" size={16} color={c.tertiary} />
        </Pressable>
      </View>

      {/* Decorative peeking chart — faded 30-day curve preview */}
      <View style={nudgeStyles.chartWrap}>
        <Svg width="100%" height={44} viewBox="0 0 280 44" preserveAspectRatio="none" style={{ opacity: 0.22 }}>
          <Polyline
            points={peekPoints}
            fill="none"
            stroke={c.ink}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray="5 4"
          />
        </Svg>
        <View style={[nudgeStyles.chartOverlay, { backgroundColor: c.surface }]} />
        <View style={[nudgeStyles.lockedBadge, { backgroundColor: withAlpha(c.ink, 0.06), borderColor: c.border }]}>
          <Feather name="lock" size={11} color={c.tertiary} />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.tertiary }}>{"30 & 90 Tage · Athlete"}</Text>
        </View>
      </View>

      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19, marginBottom: 14 }}>
        Du nutzt FoodLoop seit {">"}7 Tagen. Erkenne Muster im 30- und 90-Tage-Verlauf — exklusiv im Athlete-Plan.
      </Text>

      <Pressable
        onPress={() => {
          tapFeedback();
          onDismiss();
          router.push("/membership" as any);
        }}
        style={({ pressed }) => [nudgeStyles.cta, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
      >
        <Feather name="zap" size={14} color="#fff" />
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: "#fff" }}>7 Tage gratis testen</Text>
      </Pressable>
    </View>
  );
}

const nudgeStyles = StyleSheet.create({
  card: {
    marginTop: 12,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  chartWrap: {
    height: 44,
    marginBottom: 12,
    position: "relative",
    overflow: "hidden",
  },
  chartOverlay: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: "35%",
    opacity: 0.9,
  },
  lockedBadge: {
    position: "absolute",
    right: 0,
    top: "50%",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    transform: [{ translateY: -11 }],
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
  },
});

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
