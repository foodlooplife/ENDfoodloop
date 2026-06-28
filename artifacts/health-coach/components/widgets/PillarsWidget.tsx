import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Sparkline, StatusPill } from "@/components/pillars/parts";
import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";
import type { PillarKey } from "@/lib/types";

function pillarStatusTone(s: number): "good" | "neutral" | "warn" {
  if (s >= 70) return "good";
  if (s >= 55) return "neutral";
  return "warn";
}

function pillarStatusLabel(k: PillarKey, s: number): string {
  const low = s < 55;
  const mid = s < 70;
  switch (k) {
    case "recover": return low ? "Braucht Aufmerksamkeit" : mid ? "Im Aufbau" : "Stabil";
    case "move":    return low ? "Intensität reduzieren"  : mid ? "Moderat halten" : "Bereit";
    case "fuel":    return low ? "Proteinziel offen"      : mid ? "Timing optimieren" : "Ausgewogen";
    case "mind":    return low ? "Stress hoch"            : mid ? "Achtsam bleiben" : "Stabil";
  }
}

const PILLAR_ACTION: Record<PillarKey, { label: string; route: string }> = {
  recover: { label: "Schlaf planen",    route: "/pillar/recover?tab=plan" },
  move:    { label: "Training tracken", route: "/pillar/move?tab=track" },
  fuel:    { label: "Mahlzeit loggen",  route: "/pillar/fuel?tab=track" },
  mind:    { label: "Atemübung",        route: "/breathwork" },
};

export function PillarsWidget({
  scores,
  sparkData,
  onNavigate,
  onAction,
}: {
  scores: Record<PillarKey, number>;
  sparkData: number[];
  onNavigate: (k: PillarKey) => void;
  onAction: (route: string) => void;
}) {
  const c = useColors();
  const keys: PillarKey[] = ["recover", "move", "fuel", "mind"];

  return (
    <View style={s.grid}>
      {keys.map((k) => {
        const sc = Math.round(scores[k]);
        const tone = pillarStatusTone(sc);
        const label = pillarStatusLabel(k, sc);
        const action = PILLAR_ACTION[k];
        return (
          <Pressable
            key={k}
            onPress={() => onNavigate(k)}
            onPressIn={tapFeedback}
            style={({ pressed }) => [
              s.card,
              { backgroundColor: c.surface, borderColor: c.border },
              pressed && { opacity: 0.88, transform: [{ scale: 0.97 }] },
            ]}
          >
            <View style={s.cardHeader}>
              <View style={[s.icon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
                <Feather name={PILLAR_META[k].icon as React.ComponentProps<typeof Feather>["name"]} size={16} color={c.ink} />
              </View>
              <Text style={[s.score, { color: c.ink }]}>{sc}</Text>
            </View>
            <Text style={[s.name, { color: c.ink }]}>{PILLAR_META[k].label}</Text>
            <View style={{ marginTop: 6 }}>
              <StatusPill label={label} tone={tone} />
            </View>
            <View style={{ marginTop: 10 }}>
              <Sparkline data={sparkData} height={36} showLast />
            </View>
            <Pressable
              onPress={() => onAction(action.route)}
              onPressIn={tapFeedback}
              style={({ pressed }) => [
                s.actionBtn,
                { borderColor: c.border },
                pressed && { backgroundColor: c.backgroundAlt },
              ]}
            >
              <Text style={[s.actionText, { color: c.ink }]} numberOfLines={1}>{action.label}</Text>
              <Feather name="arrow-right" size={13} color={c.ink} />
            </Pressable>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  card: { width: "48.5%", borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 14, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  icon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  score: { fontFamily: "Inter_700Bold", fontSize: 22, letterSpacing: -0.5 },
  name: { fontFamily: "Inter_700Bold", fontSize: 14, letterSpacing: -0.2 },
  actionBtn: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, marginTop: 10, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 11, borderWidth: StyleSheet.hairlineWidth },
  actionText: { flex: 1, fontFamily: "Inter_600SemiBold", fontSize: 12, letterSpacing: -0.1 },
});
