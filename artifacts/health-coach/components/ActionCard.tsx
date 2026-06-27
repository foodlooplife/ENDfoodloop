import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { tapFeedback, withAlpha } from "./ui";

/**
 * Horizontal "score-to-action" card used in the Today screen's Recommended
 * Actions rail. Turns the Biological Score into a concrete next step
 * (book / shop / check-in). Strictly monochrome.
 */
export function ActionCard({
  icon,
  title,
  subtitle,
  cta,
  onPress,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  subtitle: string;
  cta: string;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      onPressIn={tapFeedback}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
        pressed && { opacity: 0.95, transform: [{ scale: 0.98 }] },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: withAlpha(c.ink, 0.06) }]}>
        <Feather name={icon} size={18} color={c.ink} />
      </View>
      <Text
        style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink, marginTop: 14 }}
        numberOfLines={2}
      >
        {title}
      </Text>
      <Text
        style={{
          fontFamily: "Inter_400Regular",
          fontSize: 12,
          color: c.secondary,
          marginTop: 4,
          lineHeight: 17,
        }}
        numberOfLines={2}
      >
        {subtitle}
      </Text>
      <View style={[styles.cta, { backgroundColor: c.ink }]}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>{cta}</Text>
        <Feather name="arrow-up-right" size={14} color="#fff" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 200,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    marginTop: 16,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
  },
});
