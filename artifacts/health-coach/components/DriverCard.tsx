import { Feather } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { ScoreDriver } from "@/lib/types";
import { shadow, withAlpha } from "./ui";
import { FeatureBadge } from "./FeatureBadge";
import { type FeatureKey } from "@/lib/featureAccess";

export function DriverCard({
  driver,
  featureKey,
}: {
  driver: ScoreDriver;
  /** When set, renders a tier badge showing access requirements for deeper analysis. */
  featureKey?: FeatureKey;
}) {
  const c = useColors();
  const positive = driver.direction === "positive";
  const color = positive ? c.green : c[driver.pillar];
  const sign = driver.impact >= 0 ? "+" : "";

  return (
    <View
      style={[
        styles.card,
        shadow.sm,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
      ]}
    >
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: withAlpha(color, 0.12) }]}>
          <Feather
            name={positive ? "trending-up" : "alert-circle"}
            size={16}
            color={color}
          />
        </View>
        <Text style={{ flex: 1, fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
          {driver.title}
        </Text>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color }}>
          {sign}
          {driver.impact.toFixed(1)}
        </Text>
      </View>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 8, lineHeight: 19 }}>
        {driver.explanation}
      </Text>
      {featureKey ? (
        <View style={{ marginTop: 8 }}>
          <FeatureBadge featureKey={featureKey} />
        </View>
      ) : null}
      {driver.recommendedAction ? (
        <View style={[styles.action, { backgroundColor: c.backgroundAlt }]}>
          <Feather name="arrow-right-circle" size={14} color={c.indigo} />
          <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, color: c.ink }}>
            {driver.recommendedAction}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    padding: 10,
    borderRadius: 12,
  },
});
