// FoodLoop — Loopy Feedback Bar.
//
// Horizontal chip strip shown below each Loopy response in the Twin Coach
// bottom sheet. Chips: Helpful · Not helpful · I did it · Too hard · Too easy
// · Explain more.
//
// "Explain more" auto-triggers a follow-up question via onExplainMore.
// All other feedback is saved to AsyncStorage via twinMemory helpers.
// Uses the same dark-glass scoped tokens as TwinCoachBottomSheet.
//
// On the very first tap (selected === null) a brief "Danke" toast is shown
// via the global showToast emitter.

import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { tapFeedback } from "@/components/ui";
import { showToast } from "@/components/StatusToast";
import type { LoopyFeedbackKind } from "@/lib/twinMemory";

// Re-use the TwinCoachBottomSheet glass tokens (scoped to the twin screen).
const G = {
  blue: "#5BA8FF",
  text: "#FFFFFF",
  muted: "rgba(255,255,255,0.50)",
  chip: "rgba(255,255,255,0.09)",
  chipBorder: "rgba(255,255,255,0.15)",
  chipActive: "rgba(91,168,255,0.25)",
  chipActiveBorder: "rgba(91,168,255,0.60)",
} as const;

interface FeedbackChip {
  kind: LoopyFeedbackKind;
  label: string;
  icon: string;
}

const CHIPS: FeedbackChip[] = [
  { kind: "helpful", label: "Hilfreich", icon: "thumbs-up" },
  { kind: "not_helpful", label: "Nicht hilfreich", icon: "thumbs-down" },
  { kind: "i_did_it", label: "Gemacht", icon: "check" },
  { kind: "too_hard", label: "Zu schwer", icon: "arrow-up" },
  { kind: "too_easy", label: "Zu einfach", icon: "arrow-down" },
  { kind: "explain_more", label: "Mehr erklären", icon: "message-circle" },
];

export interface LoopyFeedbackBarProps {
  messageId: string;
  onFeedback: (kind: LoopyFeedbackKind, messageId: string) => void;
  onExplainMore: () => void;
}

export function LoopyFeedbackBar({
  messageId,
  onFeedback,
  onExplainMore,
}: LoopyFeedbackBarProps) {
  const [selected, setSelected] = useState<LoopyFeedbackKind | null>(null);

  function handlePress(kind: LoopyFeedbackKind) {
    tapFeedback();
    const isFirstFeedback = selected === null;
    setSelected(kind);
    onFeedback(kind, messageId);

    // Show a brief "Danke" toast on the very first tap for this message.
    if (isFirstFeedback) {
      showToast({
        message: "Danke für dein Feedback",
        detail: "Loopy lernt aus deinen Rückmeldungen.",
        icon: "check-circle",
      });
    }

    if (kind === "explain_more") {
      onExplainMore();
    }
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Loopy bewerten</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {CHIPS.map((chip) => {
          const isActive = selected === chip.kind;
          return (
            <Pressable
              key={chip.kind}
              onPress={() => handlePress(chip.kind)}
              style={({ pressed }) => [
                styles.chip,
                isActive && styles.chipActive,
                { opacity: pressed ? 0.7 : 1 },
              ]}
              accessibilityRole="button"
              accessibilityLabel={chip.label}
            >
              <Feather
                name={chip.icon as any}
                size={10}
                color={isActive ? G.blue : G.muted}
              />
              <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
                {chip.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 10,
    gap: 6,
  },
  label: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    letterSpacing: 0.8,
    color: "rgba(255,255,255,0.30)",
    paddingLeft: 2,
  },
  row: {
    gap: 6,
    paddingBottom: 2,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: G.chip,
    borderWidth: 1,
    borderColor: G.chipBorder,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  chipActive: {
    backgroundColor: G.chipActive,
    borderColor: G.chipActiveBorder,
  },
  chipText: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: G.muted,
  },
  chipTextActive: {
    color: G.blue,
    fontFamily: "Inter_500Medium",
  },
});
