import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";
import { PillarKey } from "@/lib/types";
import { ProgressBar, PulseDot, shadow, withAlpha } from "./ui";
import { FeatureBadge } from "./FeatureBadge";
import { type FeatureKey } from "@/lib/featureAccess";

export function PillarCard({
  pillarKey,
  score,
  onPress,
  compact = false,
  status,
  featureKey,
}: {
  pillarKey: PillarKey;
  score: number;
  onPress?: () => void;
  compact?: boolean;
  status?: string;
  /** When set, renders a tier badge showing access status for this pillar's premium features. */
  featureKey?: FeatureKey;
}) {
  const c = useColors();
  const meta = PILLAR_META[pillarKey];
  const color = c[pillarKey];

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        shadow.md,
        {
          backgroundColor: c.surface,
          borderColor: c.border,
          borderRadius: c.radius,
          flex: compact ? 1 : undefined,
        },
        pressed && { opacity: 0.96, transform: [{ scale: 0.985 }] },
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
          <PulseDot color={color} size={6} />
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }} numberOfLines={1}>
            {status}
          </Text>
        </View>
      ) : null}
      {featureKey ? (
        <View style={{ marginTop: 8 }}>
          <FeatureBadge featureKey={featureKey} />
        </View>
      ) : null}
      <View style={{ marginTop: 8 }}>
        <ProgressBar value={score} color={color} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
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
});
