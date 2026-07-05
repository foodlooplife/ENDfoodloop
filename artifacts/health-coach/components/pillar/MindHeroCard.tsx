import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { tapFeedback } from "@/components/ui";
import { MIND_ACCENT } from "@/constants/mindAccent";
import { PILLAR_EASE } from "./PillarHeroShell";

// ============================================================
// Mind-only hero card. Sanctioned color exception (see constants/mindAccent.ts):
// same layout contract as the shared PillarHeroCard (icon/title/tagline/score/
// status/insight cards) but rendered on a soft pastel gradient wash instead of
// the strict-monochrome ink background every other pillar uses. Never imported
// outside Mind screens.
// ============================================================

type InsightCard = {
  kicker: string;
  title: string;
  sub: string;
  meter?: number;
  onPress: () => void;
  accessibilityLabel: string;
};

export function MindHeroCard({
  title,
  tagline,
  score,
  statusTitle,
  statusBody,
  insights,
}: {
  title: string;
  tagline: string;
  score: number;
  statusTitle: string;
  statusBody: string;
  insights: InsightCard[];
}) {
  const reduce = useReducedMotion();
  const progress = useSharedValue(reduce ? score : 0);
  const [displayScore, setDisplayScore] = useState(reduce ? score : 0);

  useEffect(() => {
    if (reduce) {
      progress.value = score;
      setDisplayScore(score);
      return;
    }
    progress.value = withTiming(score, { duration: 900, easing: PILLAR_EASE });
  }, [score, reduce, progress]);

  useAnimatedReaction(
    () => Math.round(progress.value),
    (v, prev) => {
      if (v !== prev) runOnJS(setDisplayScore)(v);
    },
  );

  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, progress.value))}%` as `${number}%`,
  }));

  return (
    <LinearGradient
      colors={MIND_ACCENT.heroGradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.hero}
    >
      <View style={styles.topRow}>
        <LinearGradient colors={MIND_ACCENT.buttonGradient} style={styles.iconBox}>
          <Feather name="wind" size={18} color="#fff" />
        </LinearGradient>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: MIND_ACCENT.ink }]}>{title}</Text>
          <Text style={[styles.tagline, { color: MIND_ACCENT.secondary }]}>{tagline}</Text>
        </View>
        <Text style={[styles.score, { color: MIND_ACCENT.ink }]}>{displayScore}</Text>
      </View>

      <View style={[styles.barTrack, { backgroundColor: MIND_ACCENT.progressTrack }]}>
        <Animated.View style={barStyle}>
          <LinearGradient
            colors={MIND_ACCENT.buttonGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.barFill}
          />
        </Animated.View>
      </View>

      <Text style={[styles.statusLabel, { color: MIND_ACCENT.tertiary }]}>STATUS HEUTE</Text>
      <Text style={[styles.statusTitle, { color: MIND_ACCENT.ink }]}>{statusTitle}</Text>
      <Text style={[styles.statusBody, { color: MIND_ACCENT.secondary }]}>{statusBody}</Text>

      {insights.map((ins, i) => (
        <Pressable
          key={i}
          onPress={() => {
            tapFeedback();
            ins.onPress();
          }}
          accessibilityRole="button"
          accessibilityLabel={ins.accessibilityLabel}
          style={({ pressed }) => [
            styles.insightCard,
            { backgroundColor: MIND_ACCENT.surface, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={[styles.insightLabel, { color: MIND_ACCENT.tertiary }]}>{ins.kicker}</Text>
          <View style={styles.insightTitleRow}>
            <Text style={[styles.insightTitle, { color: MIND_ACCENT.ink }]}>{ins.title}</Text>
            {ins.meter !== undefined ? (
              <Text style={[styles.insightScore, { color: MIND_ACCENT.ink }]}>{Math.round(ins.meter)}</Text>
            ) : (
              <Feather name="arrow-right" size={16} color={MIND_ACCENT.tertiary} />
            )}
          </View>
          {ins.meter !== undefined ? (
            <View style={[styles.miniTrack, { backgroundColor: MIND_ACCENT.progressTrack }]}>
              <View
                style={[
                  styles.miniFill,
                  { width: `${Math.max(0, Math.min(100, ins.meter))}%`, backgroundColor: MIND_ACCENT.ink },
                ]}
              />
            </View>
          ) : null}
          <Text style={[styles.insightSub, { color: MIND_ACCENT.secondary }]}>{ins.sub}</Text>
        </Pressable>
      ))}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  hero: {
    padding: 22,
    borderRadius: 28,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 17,
  },
  tagline: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    marginTop: 1,
  },
  score: {
    fontFamily: "Inter_700Bold",
    fontSize: 44,
    fontVariant: ["tabular-nums"],
  },
  barTrack: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
    marginTop: 16,
  },
  barFill: {
    height: 6,
    borderRadius: 3,
  },
  statusLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 1.4,
    marginTop: 20,
  },
  statusTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    marginTop: 6,
  },
  statusBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  insightCard: {
    marginTop: 12,
    borderRadius: 18,
    padding: 14,
  },
  insightLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 1.4,
  },
  insightTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
  },
  insightTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
  },
  insightScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    fontVariant: ["tabular-nums"],
  },
  insightSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  miniTrack: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
    marginTop: 8,
    marginBottom: 2,
  },
  miniFill: {
    height: 4,
    borderRadius: 2,
  },
});
