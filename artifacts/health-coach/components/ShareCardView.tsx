import { Feather } from "@expo/vector-icons";
import React, { forwardRef } from "react";
import { StyleSheet, Text, View } from "react-native";

import { LogoMark } from "@/components/Logo";
import { PILLAR_META } from "@/lib/scoreEngine";
import type { ShareData } from "@/lib/shareCard";

export const SHARE_CARD_W = 340;
export const SHARE_CARD_H = 420;

const PILLAR_LABEL: Record<string, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

/**
 * Fixed-size B&W card captured by react-native-view-shot for sharing.
 * Black background, white text — strictly monochrome.
 * Use forwardRef so the parent can pass captureRef() a ref.
 */
export const ShareCardView = forwardRef<View, { data: ShareData }>(
  ({ data }, ref) => {
    return (
      <View ref={ref} style={styles.card} collapsable={false}>
        {/* Header */}
        <View style={styles.header}>
          <LogoMark size={22} color="#fff" />
          <Text style={styles.appName}>FoodLoop</Text>
        </View>

        {data.kind === "score" ? (
          <>
            {/* Score hero */}
            <View style={styles.heroSection}>
              <Text style={styles.eyebrow}>FOODLOOP SCORE</Text>
              <Text style={styles.bigNumber}>{data.total}</Text>
              <Text style={styles.slash}>/100</Text>
            </View>

            {/* Top pillar */}
            <View style={styles.pillarRow}>
              <View style={styles.pillarIconWrap}>
                <Feather
                  name={PILLAR_META[data.topPillar].icon as React.ComponentProps<typeof Feather>["name"]}
                  size={16}
                  color="#fff"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.pillarLabel}>
                  {PILLAR_LABEL[data.topPillar].toUpperCase()}
                </Text>
                <Text style={styles.pillarScore}>{data.topPillarScore} / 100</Text>
              </View>
            </View>

            {/* Streak */}
            {data.streakDays >= 3 ? (
              <View style={styles.streakRow}>
                <Feather name="zap" size={13} color="rgba(255,255,255,0.6)" />
                <Text style={styles.streakText}>{data.streakDays} Tage Serie</Text>
              </View>
            ) : null}
          </>
        ) : (
          <>
            {/* Challenge hero */}
            <View style={styles.heroSection}>
              <View style={styles.pillarIconWrap}>
                <Feather
                  name={PILLAR_META[data.pillar].icon as React.ComponentProps<typeof Feather>["name"]}
                  size={18}
                  color="#fff"
                />
              </View>
              <Text style={[styles.eyebrow, { marginTop: 14 }]}>CHALLENGE</Text>
              <Text style={styles.challengeTitle} numberOfLines={2}>
                {data.title}
              </Text>
            </View>

            {/* Progress */}
            <View style={styles.progressSection}>
              <Text style={styles.progressNum}>{data.progress}%</Text>
              <View style={styles.progressTrack}>
                <View
                  style={[styles.progressFill, { width: `${Math.min(100, data.progress)}%` }]}
                />
              </View>
              <Text style={styles.progressSub}>
                {data.daysLogged} / {data.targetDays} Tage · noch {data.remainingDays} Tag{data.remainingDays === 1 ? "" : "e"}
              </Text>
            </View>
          </>
        )}

        {/* Footer */}
        <Text style={styles.footer}>foodloop.life</Text>
      </View>
    );
  },
);

ShareCardView.displayName = "ShareCardView";

const styles = StyleSheet.create({
  card: {
    width: SHARE_CARD_W,
    height: SHARE_CARD_H,
    backgroundColor: "#000",
    borderRadius: 24,
    padding: 28,
    justifyContent: "space-between",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  appName: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: "#fff",
    letterSpacing: 0.2,
  },
  heroSection: {
    flex: 1,
    justifyContent: "center",
    paddingTop: 8,
  },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "rgba(255,255,255,0.5)",
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  bigNumber: {
    fontFamily: "Inter_700Bold",
    fontSize: 80,
    color: "#fff",
    letterSpacing: -3,
    lineHeight: 88,
    fontVariant: ["tabular-nums"],
  },
  slash: {
    fontFamily: "Inter_400Regular",
    fontSize: 18,
    color: "rgba(255,255,255,0.4)",
    marginTop: 4,
  },
  challengeTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 24,
    color: "#fff",
    letterSpacing: -0.5,
    lineHeight: 30,
  },
  pillarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.15)",
  },
  pillarIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  pillarLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "rgba(255,255,255,0.5)",
    letterSpacing: 1,
  },
  pillarScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: "#fff",
    marginTop: 1,
    fontVariant: ["tabular-nums"],
  },
  streakRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 8,
  },
  streakText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "rgba(255,255,255,0.6)",
  },
  progressSection: {
    flex: 1,
    justifyContent: "center",
    paddingTop: 8,
    gap: 10,
  },
  progressNum: {
    fontFamily: "Inter_700Bold",
    fontSize: 56,
    color: "#fff",
    letterSpacing: -2,
    fontVariant: ["tabular-nums"],
  },
  progressTrack: {
    height: 6,
    backgroundColor: "rgba(255,255,255,0.15)",
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#fff",
    borderRadius: 3,
  },
  progressSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.5)",
    lineHeight: 18,
  },
  footer: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: "rgba(255,255,255,0.3)",
    letterSpacing: 0.3,
  },
});
