/**
 * ScoreConnectionBadge — der "rote Faden" auf allen Nebenbereichen der App.
 *
 * Zeigt kompakt, welche Säule (Recover/Move/Fuel/Mind) oder welcher
 * Lebens-Score-Teilaspekt (Consistency/Social/Lifestyle) durch diesen
 * Screen berührt wird — und verlinkt bei Bedarf direkt dorthin.
 *
 * Rein informativ/navigatorisch: berechnet oder verändert nie den Score.
 *
 * Verwendung:
 *   <ScoreConnectionBadge pillar="recover" text="Wirkt auf deine Recover-Säule" />
 *   <ScoreConnectionBadge subScore="social" text="Zählt in deinen Social-Anteil" />
 *   <ScoreConnectionBadge text="Anonymisierte Team-Einblicke — wirkt nicht auf deinen Score" neutral />
 */

import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";
import { PillarKey, SubScoreKey } from "@/lib/types";

const SUB_SCORE_META: Record<SubScoreKey, { label: string; icon: React.ComponentProps<typeof Feather>["name"] }> = {
  consistency: { label: "Consistency", icon: "repeat" },
  social: { label: "Social", icon: "users" },
  lifestyle: { label: "Lifestyle", icon: "sun" },
};

interface Props {
  pillar?: PillarKey;
  subScore?: SubScoreKey;
  text: string;
  /** Neutral = kein Score-Bezug (z. B. Corporate-Analytics), nur Hinweis. */
  neutral?: boolean;
  onPress?: () => void;
}

export function ScoreConnectionBadge({ pillar, subScore, text, neutral = false, onPress }: Props) {
  const c = useColors();

  const iconName: React.ComponentProps<typeof Feather>["name"] = pillar
    ? (PILLAR_META[pillar].icon as React.ComponentProps<typeof Feather>["name"])
    : subScore
      ? SUB_SCORE_META[subScore].icon
      : "info";

  const handlePress = () => {
    tapFeedback();
    if (onPress) {
      onPress();
      return;
    }
    if (pillar) router.push(`/pillar/${pillar}` as any);
    else if (subScore) router.push("/score-detail" as any);
  };

  const interactive = !neutral;

  return (
    <Pressable
      onPress={interactive ? handlePress : undefined}
      onPressIn={interactive ? tapFeedback : undefined}
      disabled={!interactive}
      style={({ pressed }) => [
        styles.badge,
        { backgroundColor: c.surfaceSunken, borderColor: c.border },
        interactive && pressed && { opacity: 0.7 },
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: withAlpha(c.ink, 0.08) }]}>
        <Feather name={iconName} size={13} color={c.ink} />
      </View>
      <Text style={[styles.text, { color: c.secondary }]} numberOfLines={2}>
        {text}
      </Text>
      {interactive ? <Feather name="chevron-right" size={14} color={c.tertiary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  iconWrap: {
    width: 26,
    height: 26,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 12.5,
    lineHeight: 17,
  },
});
