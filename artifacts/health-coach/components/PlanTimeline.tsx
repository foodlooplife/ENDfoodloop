import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";
import { PlanAction } from "@/lib/types";
import { shadow, withAlpha } from "./ui";

export function PlanTimeline({
  plan,
  onToggle,
}: {
  plan: PlanAction[];
  onToggle: (id: string) => void;
}) {
  const c = useColors();
  return (
    <View>
      {plan.map((a, i) => {
        const color = c[a.pillar];
        const last = i === plan.length - 1;
        return (
          <View key={a.id} style={styles.row}>
            <View style={styles.railCol}>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: a.done ? color : c.surface,
                    borderColor: color,
                  },
                ]}
              >
                {a.done ? <Feather name="check" size={12} color="#fff" /> : null}
              </View>
              {!last ? <View style={[styles.rail, { backgroundColor: c.border }]} /> : null}
            </View>

            <Pressable
              onPress={() => onToggle(a.id)}
              style={({ pressed }) => [
                styles.card,
                shadow.sm,
                {
                  backgroundColor: c.surface,
                  borderColor: c.border,
                  borderRadius: c.radius,
                  opacity: pressed ? 0.92 : a.done ? 0.7 : 1,
                  transform: pressed ? [{ scale: 0.99 }] : undefined,
                },
              ]}
            >
              <View style={styles.cardHead}>
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: color }}>
                  {a.slot.toUpperCase()}
                </Text>
                <View style={[styles.tag, { backgroundColor: withAlpha(color, 0.12) }]}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color }}>
                    {PILLAR_META[a.pillar].label}
                  </Text>
                </View>
              </View>
              <Text
                style={{
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 16,
                  color: c.ink,
                  marginTop: 4,
                  textDecorationLine: a.done ? "line-through" : "none",
                }}
              >
                {a.title}
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 3, lineHeight: 18 }}>
                {a.detail}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 14 },
  railCol: { alignItems: "center", width: 24 },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  rail: { width: 2, flex: 1, marginVertical: 4 },
  card: {
    flex: 1,
    padding: 14,
    marginBottom: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
});
