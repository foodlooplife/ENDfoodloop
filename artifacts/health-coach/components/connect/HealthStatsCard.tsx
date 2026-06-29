import { Feather } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import type { ConnectStatItem } from "@/lib/types";

interface HealthStatsCardProps {
  stats: ConnectStatItem[];
}

export function HealthStatsCard({ stats }: HealthStatsCardProps) {
  const c = useColors();

  if (stats.length === 0) return null;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.surfaceSunken, borderRadius: c.radiusSm },
      ]}
    >
      {stats.map((s, i) => (
        <View
          key={`${s.label}-${i}`}
          style={[
            styles.row,
            i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
          ]}
        >
          <View style={styles.iconWrap}>
            <Feather name={s.icon as never} size={13} color={c.secondary} />
          </View>
          <Text style={[styles.label, { color: c.secondary }]} numberOfLines={1}>
            {s.label}
          </Text>
          <Text style={[styles.value, { color: c.ink }]} numberOfLines={1}>
            {s.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 12,
    paddingHorizontal: 14,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
  },
  iconWrap: {
    width: 20,
    alignItems: "center",
  },
  label: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 13,
  },
  value: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
  },
});
