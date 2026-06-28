import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Card, tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import type { CoachQuickQuestion } from "@/lib/todayCenter";
import type { PillarKey } from "@/lib/types";

export function CoachWidget({
  limitingPillar,
  quickQuestions,
  onNavigate,
}: {
  limitingPillar: PillarKey | null;
  quickQuestions: CoachQuickQuestion[];
  onNavigate: (r: string) => void;
}) {
  const c = useColors();
  const hour = new Date().getHours();

  let headline: string;
  let sub: string;
  if (hour >= 20) {
    headline = "Gute Nacht-Routine starten";
    sub = "Es ist Abend — dein Coach hilft dir, heute ruhig abzuschließen.";
  } else if (limitingPillar === "recover") {
    headline = "Deine Erholung steht im Fokus";
    sub = "Recovery ist heute limitierend. Dein Coach erklärt warum — und was dich morgen in Bestform bringt.";
  } else if (limitingPillar === "fuel") {
    headline = "Ernährung heute optimieren";
    sub = "Fuel zieht deinen Score etwas. Frag deinen Coach, welche Mahlzeit heute den größten Unterschied macht.";
  } else {
    headline = "Dein KI-Coach ist bereit";
    sub = "Frag deinen persönlichen AI Health Coach — er kennt alle deine Daten und erklärt heute jeden Score.";
  }

  return (
    <Card style={{ borderColor: c.borderStrong }}>
      <View style={s.top}>
        <View style={[s.iconBox, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
          <Feather name="message-circle" size={20} color={c.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.headline, { color: c.ink }]}>{headline}</Text>
          <Text style={[s.sub, { color: c.secondary }]}>{sub}</Text>
        </View>
      </View>
      {quickQuestions.length > 0 ? (
        <View style={s.chips}>
          {quickQuestions.map((qq) => (
            <Pressable
              key={qq.question}
              onPress={() => { tapFeedback(); onNavigate(`/(tabs)/coach?intent=ask&q=${encodeURIComponent(qq.question)}`); }}
              style={({ pressed }) => [s.chip, { borderColor: c.border, backgroundColor: c.surface }, pressed && { backgroundColor: c.backgroundAlt }]}
            >
              <Text style={[s.chipText, { color: c.ink }]} numberOfLines={1}>{qq.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={s.buttons}>
        <Pressable
          onPress={() => { tapFeedback(); onNavigate("/(tabs)/coach?intent=voice"); }}
          onPressIn={tapFeedback}
          style={({ pressed }) => [s.secondary, { borderColor: c.borderStrong }, pressed && { opacity: 0.7 }]}
        >
          <Feather name="mic" size={15} color={c.ink} />
          <Text style={[s.secText, { color: c.ink }]}>Sprechen</Text>
        </Pressable>
        <Pressable
          onPress={() => onNavigate("/(tabs)/coach?intent=ask")}
          onPressIn={tapFeedback}
          style={({ pressed }) => [s.primary, { backgroundColor: c.ink }, pressed && { opacity: 0.88, transform: [{ scale: 0.98 }] }]}
        >
          <Feather name="message-square" size={15} color={c.primaryForeground} />
          <Text style={[s.priText, { color: c.primaryForeground }]}>Chatten</Text>
        </Pressable>
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "flex-start", gap: 14, marginBottom: 16 },
  iconBox: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  headline: { fontFamily: "Inter_600SemiBold", fontSize: 16, letterSpacing: -0.2, marginBottom: 4 },
  sub: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 18 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  chipText: { fontFamily: "Inter_500Medium", fontSize: 12.5, letterSpacing: -0.1 },
  buttons: { flexDirection: "row", gap: 10 },
  secondary: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  secText: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  primary: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 12, borderRadius: 14 },
  priText: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
});
