import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { useTrialStatus } from "@/hooks/useTrialStatus";

/**
 * Renders a dismissible top banner when the user has an active Athlete trial
 * that expires within 5 days.
 *
 * Hidden when:
 *   - No active trial
 *   - Trial has more than 5 days left (not urgent yet)
 *   - User is on demo tier or already paid
 *   - Banner was dismissed this session
 */
export function TrialBanner() {
  const c = useColors();
  const { daysLeft, isActive, dismissed, dismiss } = useTrialStatus();

  if (!isActive || dismissed || daysLeft === null || daysLeft > 5) {
    return null;
  }

  const urgentText =
    daysLeft === 0
      ? "Dein Athlete-Trial endet heute"
      : daysLeft === 1
        ? "Dein Athlete-Trial endet morgen"
        : `Dein Athlete-Trial endet in ${daysLeft} Tagen`;

  return (
    <View style={[styles.banner, { backgroundColor: c.ink }]}>
      <View style={styles.inner}>
        <View style={[styles.icon, { backgroundColor: withAlpha("#fff", 0.15) }]}>
          <Feather name="clock" size={14} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.text}>{urgentText}</Text>
          <Text style={styles.sub}>Upgrade jetzt, um Zugang zu behalten.</Text>
        </View>
        <Pressable
          onPress={() => {
            tapFeedback();
            router.push("/pricing" as any);
          }}
          style={[styles.cta, { backgroundColor: withAlpha("#fff", 0.18) }]}
        >
          <Text style={styles.ctaText}>Upgrade</Text>
        </Pressable>
        <Pressable onPress={dismiss} hitSlop={12} style={{ padding: 4 }}>
          <Feather name="x" size={16} color={withAlpha("#fff", 0.6)} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  inner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  icon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  text: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: "#fff",
    letterSpacing: -0.1,
  },
  sub: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: "rgba(255,255,255,0.65)",
    marginTop: 1,
  },
  cta: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    flexShrink: 0,
  },
  ctaText: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    color: "#fff",
  },
});
