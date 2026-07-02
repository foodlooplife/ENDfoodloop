import { Feather } from "@expo/vector-icons";
import React from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge, Card, ProgressBar, SectionHeader, withAlpha } from "@/components/ui";
import { ScoreConnectionBadge } from "@/components/ScoreConnectionBadge";
import { CoreNavBar } from "@/components/CoreNavBar";
import { useColors } from "@/hooks/useColors";
import { demoCorporate } from "@/lib/demoData";
import { CorporateCohort } from "@/lib/types";

export default function CorporateScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const org = demoCorporate;

  const pillarColor = { recover: c.recover, move: c.move, fuel: c.fuel, mind: c.mind } as const;

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  function Trend({ value }: { value: number }) {
    if (value === 0) return <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary }}>±0</Text>;
    const up = value > 0;
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
        <Feather name={up ? "trending-up" : "trending-down"} size={13} color={up ? c.green : c.red} />
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: up ? c.green : c.red }}>
          {up ? "+" : ""}{value} pp
        </Text>
      </View>
    );
  }

  function CohortCard({ co }: { co: CorporateCohort }) {
    const hidden = co.avgScore === null || co.members < org.minN;
    return (
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink }}>{co.label}</Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
              {co.members} Mitarbeitende
            </Text>
          </View>
          {hidden ? (
            <Badge label="Zu klein" color={c.tertiary} />
          ) : (
            <View style={{ alignItems: "flex-end", gap: 2 }}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 24, color: c.ink, fontVariant: ["tabular-nums"] }}>
                {co.avgScore}
              </Text>
              <Trend value={co.trend} />
            </View>
          )}
        </View>

        {hidden ? (
          <View style={[styles.hiddenBox, { backgroundColor: c.surfaceSunken }]}>
            <Feather name="lock" size={14} color={c.secondary} />
            <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary, lineHeight: 17 }}>
              Anonymisierung: Gruppen mit weniger als {org.minN} Personen zeigen keine Werte.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            {(["recover", "move", "fuel", "mind"] as const).map((p) => (
              <View key={p} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Text style={{ width: 64, fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary, textTransform: "capitalize" }}>
                  {p}
                </Text>
                <View style={{ flex: 1 }}>
                  <ProgressBar value={co[p] ?? 0} color={pillarColor[p]} />
                </View>
                <Text style={{ width: 28, textAlign: "right", fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink, fontVariant: ["tabular-nums"] }}>
                  {co[p]}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Card>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 60, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
          Corporate
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, lineHeight: 20 }}>
          {org.name} · aggregierte, anonymisierte Team-Gesundheit. Keine individuellen Daten — niemals.
        </Text>

        <View style={{ marginTop: 14 }}>
          <ScoreConnectionBadge
            neutral
            text="Anonymisierte Team-Einblicke — wirkt nicht auf deinen eigenen Score"
          />
        </View>

        {/* Org summary */}
        <Card style={{ marginTop: 18, gap: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 16 }}>
            <View>
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
                Ø Biological Score
              </Text>
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 44, color: c.ink, letterSpacing: -1, fontVariant: ["tabular-nums"] }}>
                  {org.avgScore}
                </Text>
                <View style={{ marginBottom: 10 }}>
                  <Trend value={org.scoreTrend} />
                </View>
              </View>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, fontVariant: ["tabular-nums"] }}>
                {org.activeSeats}/{org.totalSeats}
              </Text>
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary, marginTop: 2 }}>
                Aktive Seats
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, fontVariant: ["tabular-nums"] }}>
                {org.participation}%
              </Text>
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary, marginTop: 2 }}>
                Teilnahme
              </Text>
            </View>
          </View>
        </Card>

        {/* Privacy banner */}
        <Card style={{ marginTop: 12, flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: withAlpha(c.indigo, 0.06), borderColor: withAlpha(c.indigo, 0.18) }}>
          <Feather name="shield" size={18} color={c.indigo} />
          <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink, lineHeight: 18 }}>
            n≥{org.minN}-Regel aktiv. Werte erscheinen nur für Gruppen mit mindestens {org.minN} Personen.
          </Text>
        </Card>

        <View style={{ height: 26 }} />
        <SectionHeader title="Teams" />
        <View style={{ gap: 12 }}>
          {org.cohorts.map((co) => (
            <CohortCard key={co.id} co={co} />
          ))}
        </View>

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 16, lineHeight: 16 }}>
          Demo-Dashboard. Aggregation und Anonymisierung erfolgen serverseitig, bevor Arbeitgeber Daten sehen.
        </Text>

        <View style={{ marginTop: 22 }}>
          <CoreNavBar />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hiddenBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
  },
});
