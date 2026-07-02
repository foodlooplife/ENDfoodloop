import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Sparkline, StatGrid } from "@/components/pillars/parts";
import { Badge, Card, PrimaryButton, ProgressBar } from "@/components/ui";
import { ScoreConnectionBadge } from "@/components/ScoreConnectionBadge";
import { CoreNavBar } from "@/components/CoreNavBar";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  mobilitySeries,
  painSeries,
  rehabReport,
  symmetrySeries,
} from "@/lib/rehabEngine";

export default function RehabReportScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { rehabCase, rehabEntries, today, score } = useFoodLoop();

  const report = useMemo(() => {
    if (!rehabCase) return null;
    return rehabReport(rehabCase, rehabEntries, score.pillars.recover.score, today.date);
  }, [rehabCase, rehabEntries, score.pillars.recover.score, today.date]);

  const pains = useMemo(() => painSeries(rehabEntries), [rehabEntries]);
  const mobs = useMemo(() => mobilitySeries(rehabEntries), [rehabEntries]);
  const syms = useMemo(() => symmetrySeries(rehabEntries), [rehabEntries]);

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  if (!rehabCase || !report) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, alignItems: "center", justifyContent: "center", padding: 24 }}>
        <Feather name="file-text" size={28} color={c.tertiary} />
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink, marginTop: 12, textAlign: "center" }}>
          Kein aktiver Reha-Fall
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, textAlign: "center", lineHeight: 20 }}>
          Aktiviere zuerst den Reha-Modus, um einen Fortschrittsbericht zu erzeugen.
        </Text>
        <View style={{ height: 20 }} />
        <PrimaryButton label="Zurück" icon="arrow-left" onPress={() => router.back()} color={c.ink} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 120, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Feather name="file-text" size={16} color={c.secondary} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.secondary, letterSpacing: 1, textTransform: "uppercase" }}>
            Fortschrittsbericht
          </Text>
        </View>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5, marginTop: 6 }}>
          {report.caseLabel}
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 4 }}>
          {report.bodyArea} · Woche {report.weeks} · {report.entriesCount} Logs
        </Text>

        {/* Phase summary */}
        <Card style={{ marginTop: 18 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink }}>{report.phaseLabel}</Text>
            <Badge label={report.clearance} color={c.ink} />
          </View>
          <View style={{ marginTop: 12 }}>
            <ProgressBar value={report.progressPct} color={c.ink} />
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, marginTop: 6 }}>
              {report.progressPct}% des Zeitfensters
            </Text>
          </View>
        </Card>

        {/* Latest values */}
        <SectionTitle text="Aktuelle Werte" />
        <Card>
          <StatGrid
            items={[
              { label: "Schmerz", value: report.latestPain !== null ? `${report.latestPain}/10` : "–" },
              { label: "Beweglichkeit", value: report.latestMobility !== null ? `${report.latestMobility}%` : "–" },
              { label: "Symmetrie", value: report.latestSymmetry !== null ? `${report.latestSymmetry}%` : "–" },
            ]}
          />
        </Card>

        {/* Trends */}
        <SectionTitle text="Trends" />
        <Card style={{ gap: 16 }}>
          <TrendRow label="Schmerz" trend={report.painTrend} data={pains} c={c} />
          <TrendRow label="Beweglichkeit" trend={report.mobilityTrend} data={mobs} c={c} />
          <TrendRow label="Kraftsymmetrie" trend={report.symmetryTrend} data={syms} c={c} />
        </Card>

        {/* Narrative summary */}
        <SectionTitle text="Zusammenfassung" />
        <Card>
          <View style={{ gap: 12 }}>
            {report.lines.map((line, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                <View style={[styles.bullet, { backgroundColor: c.ink }]} />
                <Text style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 14, color: c.ink, lineHeight: 20 }}>
                  {line}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 20, lineHeight: 16 }}>
          Dieser Bericht ist eine strukturierte Zusammenfassung deiner Selbsteinschätzung und ersetzt keine ärztliche Beurteilung. Bei Unsicherheit bitte ärztlich abklären.
        </Text>

        <View style={{ marginTop: 22 }}>
          <CoreNavBar homeLabel="Zurück zur Reha" />
        </View>
      </ScrollView>
    </View>
  );
}

function SectionTitle({ text }: { text: string }) {
  const c = useColors();
  return (
    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink, letterSpacing: -0.3, marginTop: 24, marginBottom: 12 }}>
      {text}
    </Text>
  );
}

function TrendRow({
  label,
  trend,
  data,
  c,
}: {
  label: string;
  trend: string;
  data: number[];
  c: ReturnType<typeof useColors>;
}) {
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>{label}</Text>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>{trend}</Text>
      </View>
      <Sparkline data={data} height={44} />
    </View>
  );
}

const styles = StyleSheet.create({
  bullet: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
});
