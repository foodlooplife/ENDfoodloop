import { Feather } from "@expo/vector-icons";
import React from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { InsightCard } from "@/components/InsightCard";
import { useHealth } from "@/context/HealthContext";
import { useColors } from "@/hooks/useColors";

export default function InsightsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { insights, today } = useHealth();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  const positive = insights.filter((i) => i.urgency === "positive");
  const warnings = insights.filter((i) => i.urgency === "warning");
  const info = insights.filter((i) => i.urgency === "info");

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: topPad + 16, paddingBottom: bottomPad + 100 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.header, { color: colors.foreground }]}>Coach</Text>

      {/* Coach summary card */}
      <View
        style={[
          styles.summaryCard,
          { backgroundColor: colors.primary + "18", borderColor: colors.primary + "40" },
        ]}
      >
        <View style={styles.summaryTop}>
          <View style={[styles.coachBadge, { backgroundColor: colors.primary + "25" }]}>
            <Feather name="user" size={20} color={colors.primary} />
          </View>
          <View style={styles.summaryText}>
            <Text style={[styles.summaryTitle, { color: colors.foreground }]}>
              Your Health Coach
            </Text>
            <Text style={[styles.summarySubtitle, { color: colors.mutedForeground }]}>
              {insights.length} new insights today
            </Text>
          </View>
        </View>
        <Text style={[styles.summaryBody, { color: colors.foreground }]}>
          {today.recovery >= 67
            ? "You're in excellent shape today. Your body is well-recovered and ready to take on a challenging workout. HRV trends suggest your nervous system is thriving."
            : today.recovery >= 34
            ? "You're in good condition today. A moderate workout is within your optimal zone. Focus on quality sleep tonight to further improve your recovery."
            : "Your body is signaling it needs rest. Low recovery means pushing hard today could set back your progress. Prioritize sleep, hydration, and light movement."}
        </Text>
      </View>

      {/* Priority actions */}
      <View style={[styles.actionsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.actionsTitle, { color: colors.foreground }]}>Today's Priorities</Text>
        {[
          {
            icon: "moon" as const,
            text: "Target 7.5–8.5 hrs of sleep tonight",
            color: colors.sleep,
          },
          {
            icon: "droplet" as const,
            text: "Drink at least 2.5L of water",
            color: colors.primary,
          },
          {
            icon: today.recovery >= 67 ? ("zap" as const) : ("wind" as const),
            text:
              today.recovery >= 67
                ? "Push hard — high strain is within your zone"
                : "Keep strain below 12 today",
            color: today.recovery >= 67 ? colors.strain : colors.recovery,
          },
        ].map((action, i) => (
          <View key={i} style={styles.actionRow}>
            <View style={[styles.actionDot, { backgroundColor: action.color + "25" }]}>
              <Feather name={action.icon} size={14} color={action.color} />
            </View>
            <Text style={[styles.actionText, { color: colors.foreground }]}>{action.text}</Text>
          </View>
        ))}
      </View>

      {/* Positive insights */}
      {positive.length > 0 && (
        <>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionDot, { backgroundColor: colors.recovery }]} />
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Positive</Text>
          </View>
          {positive.map((i) => (
            <InsightCard key={i.id} insight={i} />
          ))}
        </>
      )}

      {/* Warnings */}
      {warnings.length > 0 && (
        <>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionDot, { backgroundColor: colors.strain }]} />
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Watch Out</Text>
          </View>
          {warnings.map((i) => (
            <InsightCard key={i.id} insight={i} />
          ))}
        </>
      )}

      {/* Info */}
      {info.length > 0 && (
        <>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionDot, { backgroundColor: colors.mutedForeground }]} />
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Information</Text>
          </View>
          {info.map((i) => (
            <InsightCard key={i.id} insight={i} />
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20 },
  header: {
    fontSize: 32,
    fontFamily: "Inter_700Bold",
    letterSpacing: -1,
    marginBottom: 20,
  },
  summaryCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    marginBottom: 16,
    gap: 14,
  },
  summaryTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  coachBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryText: { flex: 1 },
  summaryTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  summarySubtitle: { fontSize: 13, fontFamily: "Inter_400Regular" },
  summaryBody: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 22 },
  actionsCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 24,
    gap: 12,
  },
  actionsTitle: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 4,
  },
  actionRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  actionDot: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: { fontSize: 14, fontFamily: "Inter_400Regular", flex: 1 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
    marginTop: 4,
  },
  sectionDot: { width: 8, height: 8, borderRadius: 4 },
  sectionTitle: { fontSize: 17, fontFamily: "Inter_700Bold" },
});
