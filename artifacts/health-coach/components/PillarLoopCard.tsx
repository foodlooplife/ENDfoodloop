import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ProgressBar, tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";
import { PillarKey } from "@/lib/types";

interface Props {
  pillarKey: PillarKey;
  score: number;
  insight: string;
  actionLabel: string;
  isFocus?: boolean;
  onCardPress?: () => void;
  onActionPress?: () => void;
}

export function PillarLoopCard({
  pillarKey,
  score,
  insight,
  actionLabel,
  isFocus = false,
  onCardPress,
  onActionPress,
}: Props) {
  const c = useColors();
  const meta = PILLAR_META[pillarKey];
  const ps = Math.round(score);

  return (
    <Pressable
      onPress={onCardPress}
      onPressIn={tapFeedback}
      style={({ pressed }) => [
        s.card,
        isFocus
          ? { backgroundColor: c.ink, borderColor: c.ink }
          : { backgroundColor: c.surface, borderColor: c.border },
        pressed && { opacity: 0.9 },
      ]}
    >
      {isFocus ? (
        <View style={[s.focusBadge, { backgroundColor: "rgba(255,255,255,0.18)" }]}>
          <Feather name="target" size={11} color="#fff" />
          <Text style={[s.focusBadgeText, { color: "#fff" }]}>FOKUS HEUTE</Text>
        </View>
      ) : null}

      <View style={s.head}>
        <View style={[
          s.iconWrap,
          { backgroundColor: isFocus ? "rgba(255,255,255,0.14)" : c.surfaceSunken },
        ]}>
          <Feather
            name={meta.icon as React.ComponentProps<typeof Feather>["name"]}
            size={20}
            color={isFocus ? "#fff" : c.ink}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.name, { color: isFocus ? "#fff" : c.ink }]}>{meta.label}</Text>
          <Text style={[s.tagline, { color: isFocus ? "rgba(255,255,255,0.65)" : c.tertiary }]}>
            {meta.tagline}
          </Text>
        </View>
        <Text style={[s.scoreNum, { color: isFocus ? "#fff" : c.ink }]}>{ps}</Text>
      </View>

      <View style={{ marginTop: 14 }}>
        <ProgressBar
          value={ps}
          color={isFocus ? "#fff" : c.ink}
          track={isFocus ? "rgba(255,255,255,0.22)" : c.surfaceSunken}
          height={5}
        />
      </View>

      <Text style={[s.insight, { color: isFocus ? "rgba(255,255,255,0.82)" : c.secondary }]}>
        {insight}
      </Text>

      <Pressable
        onPress={onActionPress}
        onPressIn={tapFeedback}
        style={[
          s.actionBtn,
          isFocus
            ? { backgroundColor: "#fff" }
            : { backgroundColor: c.surfaceSunken, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth },
        ]}
      >
        <Text style={[s.actionBtnText, { color: c.ink }]}>{actionLabel}</Text>
        <Feather name="arrow-right" size={14} color={isFocus ? c.ink : c.secondary} />
      </Pressable>
    </Pressable>
  );
}

const s = StyleSheet.create({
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
  head: {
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
  name: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    letterSpacing: -0.3,
  },
  tagline: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    marginTop: 2,
  },
  scoreNum: {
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
});
