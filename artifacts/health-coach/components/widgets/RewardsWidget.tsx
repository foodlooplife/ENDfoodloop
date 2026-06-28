import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Card, tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { REWARD_CATALOG } from "@/lib/rewardsEngine";

export function RewardsWidget({
  points,
  onNavigate,
}: {
  points: number;
  onNavigate: (r: string) => void;
}) {
  const c = useColors();

  const nextReachable = REWARD_CATALOG.find((item) => item.pointsCost <= points + 50);

  return (
    <Card>
      <View style={s.row}>
        <View style={[s.icon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
          <Feather name="star" size={20} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.label, { color: c.tertiary }]}>REWARDS-GUTHABEN</Text>
          <Text style={[s.pts, { color: c.ink }]}>{points} Punkte</Text>
        </View>
        <Pressable
          onPress={() => onNavigate("/rewards")}
          onPressIn={tapFeedback}
          style={({ pressed }) => [s.btn, { borderColor: c.border }, pressed && { opacity: 0.7 }]}
        >
          <Text style={[s.btnText, { color: c.ink }]}>Einlösen</Text>
          <Feather name="arrow-right" size={13} color={c.ink} />
        </Pressable>
      </View>
      {nextReachable ? (
        <View style={[s.next, { backgroundColor: c.surfaceSunken, borderRadius: c.radiusSm }]}>
          <Feather name="gift" size={13} color={c.secondary} />
          <Text style={[s.nextText, { color: c.secondary }]} numberOfLines={1}>
            Nächste Prämie: {nextReachable.title} ({nextReachable.pointsCost} P.)
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  label: { fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 1.2, marginBottom: 2 },
  pts: { fontFamily: "Inter_700Bold", fontSize: 22, letterSpacing: -0.5 },
  btn: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  btnText: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  next: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, paddingHorizontal: 12, paddingVertical: 10 },
  nextText: { fontFamily: "Inter_500Medium", fontSize: 12.5, flex: 1 },
});
