import { Feather } from "@expo/vector-icons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ProgressBar, tapFeedback, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { pillarProtocol } from "@/lib/protocols";
import { PILLAR_META } from "@/lib/scoreEngine";
import { DayMetrics, MetricBreakdown, PillarKey, ScoreResult } from "@/lib/types";

const VALID: PillarKey[] = ["recover", "move", "fuel", "mind"];

export default function PillarDetailScreen() {
  const c = useColors();
  const { key } = useLocalSearchParams<{ key: string }>();
  const { score, history, today } = useFoodLoop();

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

        {/* Pillar-specific insight */}
        <PillarInsight pk={pk} today={today} history={history} color={color} />

        {/* Today's protocol */}
        <ProtocolCard pk={pk} score={score} today={today} color={color} />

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

function PillarInsight({
  pk,
  today,
  history,
  color,
}: {
  pk: PillarKey;
  today: DayMetrics;
  history: DayMetrics[];
  color: string;
}) {
  const c = useColors();

  if (pk === "recover") {
    const total = today.sleepDuration;
    const stages = [
      { label: "Tief", pct: 0.18, color: c.recover },
      { label: "REM", pct: 0.23, color: c.blue },
      { label: "Leicht", pct: 0.52, color: withAlpha(c.recover, 0.4) },
      { label: "Wach", pct: 0.07, color: c.surfaceSunken },
    ];
    return (
      <InsightCard title="Schlafphasen (Demo)" subtitle={fmtH(total)}>
        <View style={styles.stageBar}>
          {stages.map((s) => (
            <View key={s.label} style={{ flex: s.pct, backgroundColor: s.color, height: "100%" }} />
          ))}
        </View>
        <View style={styles.legend}>
          {stages.map((s) => (
            <View key={s.label} style={styles.legendItem}>
              <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: s.color }} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
                {s.label} {Math.round(today.sleepDuration * s.pct)}m
              </Text>
            </View>
          ))}
        </View>
      </InsightCard>
    );
  }

  if (pk === "move") {
    const last7 = history.slice(-7).map((d) => d.trainingLoad);
    const maxLoad = Math.max(...last7, 1);
    return (
      <InsightCard title="Belastungskurve" subtitle="Trainingslast der letzten 7 Tage">
        <View style={styles.loadBars}>
          {last7.map((v, i) => (
            <View key={i} style={styles.loadCol}>
              <View
                style={{
                  width: "100%",
                  height: `${Math.max(8, (v / maxLoad) * 100)}%`,
                  backgroundColor: i === last7.length - 1 ? color : withAlpha(color, 0.35),
                  borderRadius: 4,
                }}
              />
            </View>
          ))}
        </View>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 10, lineHeight: 17 }}>
          Höchster Wert links abgeschwächt, heute farbig hervorgehoben — hilft, Über- und Unterlast zu erkennen.
        </Text>
      </InsightCard>
    );
  }

  if (pk === "fuel") {
    const macros = [
      { label: "Protein", value: today.protein, target: today.proteinTarget, unit: "g" },
      { label: "Ballaststoffe", value: today.fiber, target: 30, unit: "g" },
      { label: "Hydration", value: today.hydration, target: 2.5, unit: "L" },
    ];
    return (
      <InsightCard title="Makro-Verteilung" subtitle="Heute vs. Ziel">
        <View style={{ gap: 14 }}>
          {macros.map((m) => {
            const pct = Math.min(100, (m.value / m.target) * 100);
            return (
              <View key={m.label}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 7 }}>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
                    {m.label}
                  </Text>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                    {fmtNum(m.value)} / {fmtNum(m.target)} {m.unit}
                  </Text>
                </View>
                <ProgressBar value={pct} color={color} />
              </View>
            );
          })}
        </View>
      </InsightCard>
    );
  }

  // mind
  const gauges = [
    { label: "Fokus", value: today.focus, invert: false },
    { label: "Stimmung", value: today.mood, invert: false },
    { label: "Stress", value: today.stress, invert: true },
  ];
  return (
    <InsightCard title="Mentales Fenster" subtitle="Heutige Check-ins (1–5)">
      <View style={styles.gaugeRow}>
        {gauges.map((g) => {
          const norm = g.invert ? (5 - g.value) / 4 : (g.value - 1) / 4;
          return (
            <View key={g.label} style={styles.gauge}>
              <View style={[styles.gaugeTrack, { backgroundColor: c.surfaceSunken }]}>
                <View
                  style={{
                    width: "100%",
                    height: `${Math.max(6, norm * 100)}%`,
                    backgroundColor: color,
                    borderRadius: 999,
                  }}
                />
              </View>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink, marginTop: 8 }}>
                {g.value.toFixed(1)}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
                {g.label}
              </Text>
            </View>
          );
        })}
      </View>
    </InsightCard>
  );
}

function ProtocolCard({
  pk,
  score,
  today,
  color,
}: {
  pk: PillarKey;
  score: ScoreResult;
  today: DayMetrics;
  color: string;
}) {
  const c = useColors();
  const p = pillarProtocol(pk, score, today);

  return (
    <View style={[styles.protocol, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <Feather name="check-circle" size={16} color={c.ink} />
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink, letterSpacing: -0.2 }}>
          Protokoll heute
        </Text>
      </View>
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink, marginTop: 8 }}>
        {p.headline}
      </Text>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, lineHeight: 19, marginTop: 4 }}>
        {p.rationale}
      </Text>

      <View style={{ marginTop: 16, gap: 12 }}>
        {p.steps.map((step, i) => (
          <View key={i} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
            <View style={[styles.stepNum, { borderColor: c.borderStrong }]}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 12, color: c.ink }}>{i + 1}</Text>
            </View>
            <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 14, color: c.ink, lineHeight: 20 }}>
              {step}
            </Text>
          </View>
        ))}
      </View>

      {p.avoid ? (
        <View style={[styles.avoid, { backgroundColor: withAlpha(c.ink, 0.05) }]}>
          <Feather name="slash" size={14} color={c.ink} style={{ marginTop: 1 }} />
          <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary, lineHeight: 18 }}>
            {p.avoid}
          </Text>
        </View>
      ) : null}

      <Pressable
        onPress={() => {
          tapFeedback();
          router.push(p.cta.href as any);
        }}
        style={({ pressed }) => [
          styles.protocolCta,
          { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>
          {p.cta.label}
        </Text>
        <Feather name="arrow-right" size={16} color="#fff" />
      </Pressable>
    </View>
  );
}

function InsightCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const c = useColors();
  return (
    <View style={[styles.insight, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>{title}</Text>
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary }}>{subtitle}</Text>
      </View>
      {children}
    </View>
  );
}

function fmtH(min: number) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${h}h ${m.toString().padStart(2, "0")}m`;
}
function fmtNum(v: number) {
  return Number.isInteger(v) ? `${v}` : v.toFixed(1).replace(".", ",");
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
  protocol: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
  },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  avoid: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    borderRadius: 14,
    marginTop: 16,
  },
  protocolCta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    marginTop: 16,
  },
  insight: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
  },
  stageBar: {
    flexDirection: "row",
    height: 18,
    borderRadius: 999,
    overflow: "hidden",
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
    marginTop: 14,
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  loadBars: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    height: 90,
  },
  loadCol: { flex: 1, height: "100%", justifyContent: "flex-end" },
  gaugeRow: { flexDirection: "row", justifyContent: "space-around" },
  gauge: { alignItems: "center" },
  gaugeTrack: {
    width: 40,
    height: 90,
    borderRadius: 999,
    justifyContent: "flex-end",
    overflow: "hidden",
  },
});
