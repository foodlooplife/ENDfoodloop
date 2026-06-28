import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Card, tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import type { OneAction } from "@/lib/todayCenter";

const ONE_ACTION_DONE_KEY = "foodloop:today:oneActionDone";

export function NBAWidget({
  action,
  onNavigate,
}: {
  action: OneAction;
  onNavigate: (r: string) => void;
}) {
  const c = useColors();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(ONE_ACTION_DONE_KEY)
      .then((raw) => {
        if (!alive || !raw) return;
        try {
          const stored = JSON.parse(raw) as { id: string; done: boolean };
          if (stored.id === action.id && stored.done) setChecked(true);
        } catch { /* ignore */ }
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [action.id]);

  const done = checked || action.alreadyDone;

  const toggle = () => {
    tapFeedback();
    const next = !checked;
    setChecked(next);
    AsyncStorage.setItem(ONE_ACTION_DONE_KEY, JSON.stringify({ id: action.id, done: next })).catch(() => {});
  };

  return (
    <Card style={{ borderLeftWidth: 3, borderLeftColor: c.ink, borderRadius: c.radiusLg }}>
      <Text style={[s.eyebrow, { color: c.tertiary }]}>DIE EINE AKTION, DIE ZÄHLT</Text>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, marginTop: 8 }}>
        <Pressable
          onPress={toggle}
          hitSlop={10}
          style={[s.check, { borderColor: done ? c.ink : c.borderStrong, backgroundColor: done ? c.ink : "transparent" }]}
        >
          {done ? <Feather name="check" size={15} color={c.primaryForeground} /> : null}
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[s.title, { color: c.ink }, done && { textDecorationLine: "line-through", color: c.tertiary }]}>
            {action.title}
          </Text>
          <Text style={[s.body, { color: c.secondary }]}>{action.measurable}</Text>
          <View style={[s.chip, { borderColor: c.border }]}>
            <Feather name="zap" size={11} color={c.tertiary} />
            <Text style={[s.chipText, { color: c.tertiary }]}>{action.lever}</Text>
          </View>
        </View>
      </View>
      <Pressable
        onPress={() => onNavigate(action.route)}
        onPressIn={tapFeedback}
        style={({ pressed }) => [
          s.btn,
          { backgroundColor: done ? c.surface : c.ink, borderWidth: done ? StyleSheet.hairlineWidth : 0, borderColor: c.border },
          pressed && { opacity: 0.88, transform: [{ scale: 0.98 }] },
        ]}
      >
        <Feather
          name={action.icon as React.ComponentProps<typeof Feather>["name"]}
          size={15}
          color={done ? c.ink : c.primaryForeground}
        />
        <Text style={[s.btnText, { color: done ? c.ink : c.primaryForeground }]}>
          {done ? "Erledigt — Details ansehen" : "Jetzt starten"}
        </Text>
      </Pressable>
    </Card>
  );
}

const s = StyleSheet.create({
  eyebrow: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1.3, marginBottom: 8 },
  check: { width: 28, height: 28, borderRadius: 9, borderWidth: 1.5, alignItems: "center", justifyContent: "center", marginTop: 1 },
  title: { fontFamily: "Inter_700Bold", fontSize: 18, letterSpacing: -0.3, marginBottom: 6 },
  body: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 18, marginBottom: 16 },
  chip: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  chipText: { fontFamily: "Inter_500Medium", fontSize: 11, letterSpacing: 0.2 },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 13, borderRadius: 14, marginTop: 14 },
  btnText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
});
