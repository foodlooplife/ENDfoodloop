import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";
import { PillarKey, ScoreResult } from "@/lib/types";

interface Props {
  score: ScoreResult;
  limitingPillar?: PillarKey | null;
  ctaLabel?: string;
  onScoreTap?: () => void;
  onCtaTap?: () => void;
}

export function ScoreHeroCard({
  score,
  limitingPillar,
  ctaLabel = "Tagesplan starten",
  onScoreTap,
  onCtaTap,
}: Props) {
  const c = useColors();

  return (
    <Pressable
      onPress={onScoreTap}
      onPressIn={tapFeedback}
      style={s.card}
      accessibilityRole="button"
      accessibilityLabel="Score-Details öffnen"
    >
      <View style={s.badgeRow}>
        <View style={s.badge}>
          <Text style={s.badgeText}>{score.category.toUpperCase()}</Text>
        </View>
      </View>
      <Text style={s.scoreNumber}>{Math.round(score.total)}</Text>
      <Text style={s.scoreLabel}>Biological Score</Text>
      {limitingPillar ? (
        <View style={s.hint}>
          <Feather
            name={PILLAR_META[limitingPillar].icon as React.ComponentProps<typeof Feather>["name"]}
            size={13}
            color="rgba(255,255,255,0.6)"
          />
          <Text style={s.hintText}>
            {PILLAR_META[limitingPillar].label} braucht heute Aufmerksamkeit
          </Text>
        </View>
      ) : null}
      <Pressable
        onPress={onCtaTap}
        onPressIn={tapFeedback}
        style={s.cta}
        accessibilityRole="button"
      >
        <Text style={s.ctaText}>{ctaLabel}</Text>
        <Feather name="arrow-right" size={15} color="#1D1D1F" />
      </Pressable>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 26,
    padding: 22,
    backgroundColor: "#1D1D1F",
    alignItems: "flex-start",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
    marginBottom: 14,
  },
  badgeRow: { marginBottom: 16 },
  badge: {
    backgroundColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    fontFamily: "Inter_700Bold",
    fontSize: 11,
    color: "rgba(255,255,255,0.85)",
    letterSpacing: 1,
  },
  scoreNumber: {
    fontFamily: "Inter_700Bold",
    fontSize: 72,
    color: "#fff",
    letterSpacing: -2,
    lineHeight: 72,
  },
  scoreLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: "rgba(255,255,255,0.55)",
    marginTop: 4,
    marginBottom: 14,
  },
  hint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 20,
  },
  hintText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.65)",
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fff",
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
    alignSelf: "stretch",
    justifyContent: "center",
  },
  ctaText: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: "#1D1D1F",
    letterSpacing: -0.2,
  },
});
