import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";
import { PillarKey } from "@/lib/types";
import { ProgressBar, withAlpha } from "./ui";

export function PillarCard({
  pillarKey,
  score,
  onPress,
  compact = false,
  status,
}: {
  pillarKey: PillarKey;
  score: number;
  onPress?: () => void;
  compact?: boolean;
  status?: string;
}) {
  const c = useColors();
  const meta = PILLAR_META[pillarKey];
  const color = c[pillarKey];

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: c.surface,
          borderColor: c.border,
          borderRadius: c.radius,
          flex: compact ? 1 : undefined,
        },
        pressed && { opacity: 0.92 },
      ]}
    >
      <View style={styles.header}>
        <View style={[styles.iconWrap, { backgroundColor: withAlpha(color, 0.12) }]}>
          <Feather name={meta.icon as any} size={18} color={color} />
        </View>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink }}>
          {Math.round(score)}
        </Text>
      </View>
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink, marginTop: 10 }}>
        {meta.label}
      </Text>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
        {meta.tagline}
      </Text>
      {status ? (
        <View style={styles.statusRow}>
          <View style={[styles.statusDot, { backgroundColor: color }]} />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }} numberOfLines={1}>
            {status}
          </Text>
        </View>
      ) : null}
      <View style={{ marginTop: 12 }}>
        <ProgressBar value={score} color={color} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
