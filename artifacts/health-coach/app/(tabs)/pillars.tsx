import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LogoMark } from "@/components/Logo";
import { EntryView, ProgressBar, withAlpha } from "@/components/ui";
import { CoachMark } from "@/components/CoachMark";
import { InfoIcon } from "@/components/GlossarySheet";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";
import {
  burnoutRisk,
  injuryRisk,
  micronutrients,
  sleepRootCause,
} from "@/lib/pillarEngines";
import { DayMetrics, PillarKey } from "@/lib/types";

type KeySignal = { icon: React.ComponentProps<typeof Feather>["name"]; text: string };

// Concise preview of each pillar's most important deterministic signal, derived
// from the same engines the detail screens use (no static placeholders).
function keySignal(k: PillarKey, today: DayMetrics, history: DayMetrics[]): KeySignal {
  switch (k) {
    case "recover": {
      const rc = sleepRootCause(today, history);
      return rc.hasIssue && rc.topCause
        ? { icon: "git-branch", text: `Hauptursache: ${rc.topCause.label} · ${Math.round(rc.confidence)} %` }
        : { icon: "check-circle", text: "Erholung ohne klaren Störfaktor" };
    }
    case "move": {
      const ir = injuryRisk(today, history);
      return { icon: "shield", text: `Verletzungsrisiko ${Math.round(ir.pct)} % · ${ir.level}` };
    }
    case "fuel": {
      const mn = micronutrients(today);
      return mn.lowCount > 0
        ? { icon: "alert-triangle", text: `${mn.lowCount} Mikronährstoff${mn.lowCount === 1 ? "" : "e"} niedrig` }
        : { icon: "check-circle", text: "Mikronährstoffe gedeckt" };
    }
    case "mind":
    default: {
      const br = burnoutRisk(today, history);
      return { icon: "battery", text: `Burnout-Risiko ${Math.round(br.pct)} % · ${br.level}` };
    }
  }
}

export default function PillarsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { score, today, history } = useFoodLoop();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;
  const pillarKeys: PillarKey[] = ["recover", "move", "fuel", "mind"];

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 12,
          paddingBottom: bottomPad + 110,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 }}>
          <LogoMark size={26} color={c.ink} />
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 30, color: c.ink, letterSpacing: -0.6 }}>
            Pillars
          </Text>
        </View>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 15, color: c.tertiary, marginBottom: 16 }}>
          Vier Dimensionen deiner Gesundheit
        </Text>

        <CoachMark guidanceId="tour:pillars" />

        <View style={{ gap: 16 }}>
          {pillarKeys.map((k, idx) => {
            const pillar = score.pillars[k];
            const meta = PILLAR_META[k];
            const color = c[k];
            const top = [...pillar.metrics].sort((a, b) => b.score - a.score)[0];
            const low = [...pillar.metrics].sort((a, b) => a.score - b.score)[0];
            const signal = keySignal(k, today, history);
            return (
              <EntryView key={k} delay={idx * 80}>
              <Pressable
                onPress={() => router.push(`/pillar/${k}`)}
                style={({ pressed }) => [
                  styles.card,
                  { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
                  pressed && { opacity: 0.94 },
                ]}
              >
                <View style={styles.cardHead}>
                  <View style={[styles.icon, { backgroundColor: withAlpha(color, 0.12) }]}>
                    <Feather name={meta.icon as any} size={20} color={color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink }}>
                      {meta.label}
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>
                      {meta.tagline}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
                    {Math.round(pillar.score)}
                  </Text>
                </View>

                <View style={{ marginTop: 16 }}>
                  <ProgressBar value={pillar.score} color={color} />
                </View>

                <View style={styles.metaRow}>
                  <View style={styles.metaItem}>
                    <Feather name="trending-up" size={13} color={c.ink} />
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }} numberOfLines={1}>
                      {top.label}
                    </Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Feather name="trending-down" size={13} color={c.tertiary} />
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }} numberOfLines={1}>
                      {low.label}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={18} color={c.tertiary} />
                </View>

                <View style={[styles.signalRow, { backgroundColor: c.surfaceSunken }]}>
                  <Feather name={signal.icon} size={14} color={c.ink} />
                  <Text
                    style={{ flex: 1, fontFamily: "Inter_600SemiBold", fontSize: 12.5, color: c.ink }}
                    numberOfLines={1}
                  >
                    {signal.text}
                  </Text>
                </View>
              </Pressable>
              </EntryView>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOpacity: 0.09,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 16 },
    elevation: 5,
  },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 14 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginTop: 14,
  },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 6, flex: 1 },
  signalRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
});
