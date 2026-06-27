import React from "react";
import { StyleSheet, Text, View } from "react-native";

const statusConfig = {
  optimal: { label: "Optimal", color: "#4AE0C4", bg: "#4AE0C420" },
  good: { label: "Good", color: "#00D4AA", bg: "#00D4AA20" },
  fair: { label: "Fair", color: "#FFB800", bg: "#FFB80020" },
  poor: { label: "Low", color: "#FF4757", bg: "#FF475720" },
};

interface StatusPillProps {
  status: keyof typeof statusConfig;
}

export function StatusPill({ status }: StatusPillProps) {
  const cfg = statusConfig[status];
  return (
    <View style={[styles.pill, { backgroundColor: cfg.bg }]}>
      <View style={[styles.dot, { backgroundColor: cfg.color }]} />
      <Text style={[styles.label, { color: cfg.color }]}>{cfg.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.3,
  },
});
