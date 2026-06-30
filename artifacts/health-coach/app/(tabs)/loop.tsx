import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LogoMark } from "@/components/Logo";
import { PillarLoopCard } from "@/components/PillarLoopCard";
import { EntryView, tapFeedback } from "@/components/ui";
import { CoachMark } from "@/components/CoachMark";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  burnoutRisk,
  injuryRisk,
  micronutrients,
  recoveryReadiness,
} from "@/lib/pillarEngines";
import { PILLAR_META } from "@/lib/scoreEngine";
import { DayMetrics, PillarKey } from "@/lib/types";

function simpleInsight(k: PillarKey, today: DayMetrics, history: DayMetrics[], recoverScore: number): string {
  switch (k) {
    case "recover": {
      const r = recoveryReadiness(today, history, recoverScore);
      if (r.band === "niedrig") return "Dein Körper braucht heute Ruhe und Erholung.";
      if (r.band === "mittel") return "Erholung okay — leichte Aktivität ist gut.";
      return "Gut erholt — du bist bereit für den Tag.";
    }
    case "move": {
      const ir = injuryRisk(today, history);
      if (ir.level !== "niedrig") return "Belastung heute reduzieren, um Verletzungen zu vermeiden.";
      return "Gute Voraussetzungen für ein sauberes Training heute.";
    }
    case "fuel": {
      const mn = micronutrients(today);
      if (mn.lowCount > 0) return `${mn.lowCount} Nährstoff${mn.lowCount === 1 ? "" : "e"} heute noch nachliefern.`;
      return "Deine Nährstoffversorgung sieht heute gut aus.";
    }
    case "mind":
    default: {
      const br = burnoutRisk(today, history);
      if (br.level !== "niedrig") return "Mentale Erschöpfung steigt — heute Pausen einplanen.";
      return "Mentaler Zustand stabil — bleib im Rhythmus.";
    }
  }
}

function actionLabel(k: PillarKey, score: number): string {
  switch (k) {
    case "recover": return score < 55 ? "Erholung starten" : "Details ansehen";
    case "move":    return "Training planen";
    case "fuel":    return "Mahlzeit loggen";
    case "mind":    return "Atemübung starten";
  }
}

function actionRoute(k: PillarKey): string {
  return `/pillar/${k}`;
}

export default function LoopScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { score, today, history } = useFoodLoop();

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const pillarKeys: PillarKey[] = useMemo(() => {
    const keys: PillarKey[] = ["recover", "move", "fuel", "mind"];
    return [...keys].sort((a, b) => score.pillars[a].score - score.pillars[b].score);
  }, [score.pillars]);

  const weakestKey = pillarKeys[0];
  const recoverScore = score.pillars.recover.score;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 12,
          paddingBottom: insets.bottom + 110,
          paddingHorizontal: 20,

        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 }}>
          <LogoMark size={26} color={c.ink} />
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 30, color: c.ink, letterSpacing: -0.6 }}>
            Loop
          </Text>
        </View>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 15, color: c.tertiary, marginBottom: 16 }}>
          Deine vier Gesundheitsbereiche
        </Text>

        <CoachMark guidanceId="tour:loop" />

        <View style={{ gap: 14 }}>
          {pillarKeys.map((k, idx) => {
            const pillar = score.pillars[k];
            const isFocus = k === weakestKey;
            const insight = simpleInsight(k, today, history, recoverScore);
            const label = actionLabel(k, Math.round(pillar.score));

            return (
              <EntryView key={k} delay={idx * 70}>
                <PillarLoopCard
                  pillarKey={k}
                  score={pillar.score}
                  insight={insight}
                  actionLabel={label}
                  isFocus={isFocus}
                  onCardPress={() => router.push(`/pillar/${k}` as any)}
                  onActionPress={() => router.push(actionRoute(k) as any)}
                />
              </EntryView>
            );
          })}
        </View>

        <Pressable
          onPress={() => router.push("/(tabs)/coach" as any)}
          onPressIn={tapFeedback}
          style={({ pressed }) => [
            styles.coachCard,
            { backgroundColor: c.surface, borderColor: c.border },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Feather name="message-circle" size={18} color={c.ink} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.coachTitle, { color: c.ink }]}>Coach fragen</Text>
            <Text style={[styles.coachSub, { color: c.secondary }]}>
              Warum ist {PILLAR_META[weakestKey].label} gerade mein Fokus?
            </Text>
          </View>
          <Feather name="chevron-right" size={16} color={c.tertiary} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    shadowColor: "#000",
    shadowOpacity: 0.07,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  focusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 12,
  },
  focusBadgeText: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 0.8,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  pillarName: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    letterSpacing: -0.3,
  },
  pillarTagline: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    marginTop: 2,
  },
  score: {
    fontFamily: "Inter_700Bold",
    fontSize: 30,
    letterSpacing: -0.8,
  },
  insight: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 12,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 14,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  actionBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    letterSpacing: -0.1,
  },
  coachCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginTop: 20,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  coachTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    letterSpacing: -0.2,
  },
  coachSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    marginTop: 2,
  },
});
