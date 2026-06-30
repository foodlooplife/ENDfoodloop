/**
 * CoachMark — dezente Ersttour-Überschrift pro Tab.
 *
 * Erscheint beim ersten Besuch eines Tabs als schmale Callout-Karte
 * (kein Overlay, kein erzwungener Wizard). Lässt sich wegtippen und
 * markiert sich danach als gesehen — für immer (seenGuidance-Merge).
 *
 * Verwendung:
 *   <CoachMark guidanceId="tour:home" />
 */

import { Feather } from "@expo/vector-icons";
import React, { useCallback } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useReducedMotion,
} from "react-native-reanimated";

import { tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { getGlossaryEntry } from "@/lib/glossary";

export function CoachMark({ guidanceId }: { guidanceId: string }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const { seenGuidance, markGuidanceSeen } = useFoodLoop();

  const entry = getGlossaryEntry(guidanceId);
  const seen = seenGuidance.includes(guidanceId);

  const handleDismiss = useCallback(() => {
    tapFeedback();
    markGuidanceSeen(guidanceId);
  }, [guidanceId, markGuidanceSeen]);

  if (seen || !entry) return null;

  const entering = reduce ? FadeIn.duration(100) : FadeIn.duration(380).easing(Easing.out(Easing.cubic));
  const exiting = reduce ? FadeOut.duration(80) : FadeOut.duration(220).easing(Easing.in(Easing.cubic));

  return (
    <Animated.View entering={entering} exiting={exiting} style={styles.wrap}>
      <View style={[styles.card, { backgroundColor: c.ink }]}>
        <View style={styles.textBlock}>
          <Text style={styles.title} numberOfLines={1}>
            {entry.title}
          </Text>
          <Text style={styles.body} numberOfLines={3}>
            {entry.body}
          </Text>
        </View>
        <Pressable
          onPress={handleDismiss}
          onPressIn={tapFeedback}
          accessibilityRole="button"
          accessibilityLabel="Tour-Hinweis schließen"
          hitSlop={10}
          style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.6 }]}
        >
          <Feather name="x" size={16} color="rgba(255,255,255,0.8)" />
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: 0,
    marginBottom: 14,
  },
  card: {
    borderRadius: 16,
    padding: 14,
    paddingRight: 10,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    shadowColor: "#000",
    shadowOpacity: 0.10,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  textBlock: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 13.5,
    color: "#fff",
    letterSpacing: -0.1,
  },
  body: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    color: "rgba(255,255,255,0.75)",
    lineHeight: 17,
  },
  closeBtn: {
    padding: 4,
    marginTop: 1,
  },
});
