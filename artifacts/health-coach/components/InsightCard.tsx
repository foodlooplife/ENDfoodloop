import { Feather, Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useColors } from "@/hooks/useColors";
import type { Insight } from "@/context/HealthContext";

const typeConfig = {
  recovery: { icon: "activity", color: "#4AE0C4" },
  sleep: { icon: "moon", color: "#8B6CF7" },
  strain: { icon: "zap", color: "#FF6B35" },
  hr: { icon: "heart", color: "#FF4757" },
  hrv: { icon: "trending-up", color: "#00D4AA" },
} as const;

const urgencyConfig = {
  positive: { bg: "#4AE0C426", border: "#4AE0C440", dot: "#4AE0C4" },
  warning: { bg: "#FF6B3520", border: "#FF6B3540", dot: "#FF6B35" },
  info: { bg: "#8892A420", border: "#8892A440", dot: "#8892A4" },
};

interface InsightCardProps {
  insight: Insight;
}

export function InsightCard({ insight }: InsightCardProps) {
  const colors = useColors();
  const cfg = typeConfig[insight.type];
  const urgency = urgencyConfig[insight.urgency];

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: urgency.border,
          borderLeftColor: urgency.dot,
        },
      ]}
    >
      <View style={styles.header}>
        <View style={[styles.iconBadge, { backgroundColor: cfg.color + "20" }]}>
          <Feather name={cfg.icon as any} size={16} color={cfg.color} />
        </View>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.foreground }]}>{insight.title}</Text>
          <Text style={[styles.timestamp, { color: colors.mutedForeground }]}>
            {insight.timestamp}
          </Text>
        </View>
      </View>
      <Text style={[styles.body, { color: colors.mutedForeground }]}>{insight.body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderLeftWidth: 3,
    marginBottom: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 10,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  titleRow: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    lineHeight: 20,
  },
  timestamp: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  body: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 21,
  },
});
