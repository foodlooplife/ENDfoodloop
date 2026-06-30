// FoodLoop — Pillar influence cards (Zwilling tab).
//
// The four pillar readouts that sit DIRECTLY UNDER the Digital Twin body. Each
// card explains what is currently influencing that pillar and deep-links into
// its detail screen. Laid out as a full-width 2×2 grid so the body above stays
// the centred hero.
//
// SCOPED COLOR OVERRIDE: the chrome is strictly monochrome (useColors). The only
// accent — a single orange/warm dot + hairline on the limiting / overload pillar
// — is defined locally here and must NEVER reach constants/colors.ts.

import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import type { PillarKey } from "@/lib/types";

// Scoped accent tokens (limiting / overload only) — keep OUT of colors.ts.
const TWIN = {
  orange: "#FF7A30",
  warn: "#FF5A4D",
} as const;

const ZONE_ICON: Record<PillarKey, keyof typeof Feather.glyphMap> = {
  mind: "zap",
  recover: "moon",
  fuel: "coffee",
  move: "activity",
};

const ORDERED: PillarKey[] = ["recover", "move", "fuel", "mind"];

export interface TwinZoneDetail {
  pillar: PillarKey;
  label: string;
  score: number;
  state: string;
  influence: string;
  action: string;
  route: string;
}

export interface PillarInfluenceCardsProps {
  zones: Record<PillarKey, TwinZoneDetail>;
  pillarScores: Record<PillarKey, number>;
  limitingPillar: PillarKey;
  warning: boolean;
}

export function PillarInfluenceCards({
  zones,
  pillarScores,
  limitingPillar,
  warning,
}: PillarInfluenceCardsProps) {
  const c = useColors();
  const reduce = useReducedMotion();

  return (
    <View style={styles.wrap}>
      <Text style={[styles.eyebrow, { color: c.tertiary }]}>WAS WIRKT GERADE</Text>
      <View style={styles.grid}>
        {ORDERED.map((pk, i) => (
          <InfluenceCard
            key={pk}
            zone={zones[pk]}
            score={pillarScores[pk] ?? 0}
            isLimiting={limitingPillar === pk}
            isWarn={warning && limitingPillar === pk}
            reduce={reduce}
            index={i}
          />
        ))}
      </View>
    </View>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Influence card — one pillar's current influence. Monochrome by default; the
// limiting / overload pillar carries a single scoped accent dot + hairline.
// ──────────────────────────────────────────────────────────────────────────
function InfluenceCard({
  zone,
  score,
  isLimiting,
  isWarn,
  reduce,
  index,
}: {
  zone: TwinZoneDetail;
  score: number;
  isLimiting: boolean;
  isWarn: boolean;
  reduce: boolean;
  index: number;
}) {
  const c = useColors();
  const accent = isWarn ? TWIN.warn : isLimiting ? TWIN.orange : null;

  return (
    <Animated.View
      style={styles.cell}
      entering={reduce ? undefined : FadeIn.duration(360).delay(index * 60)}
    >
      <Pressable
        onPress={() => {
          tapFeedback();
          router.push(zone.route as never);
        }}
        onPressIn={tapFeedback}
        accessibilityRole="button"
        accessibilityLabel={`${zone.label} — ${Math.round(score)} von 100, öffnen`}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: c.surface,
            borderColor: accent ? `${accent}66` : c.border,
            opacity: pressed ? 0.82 : 1,
          },
        ]}
      >
        <View style={styles.cardHead}>
          <View style={[styles.cardIcon, { backgroundColor: c.surfaceSunken }]}>
            <Feather
              name={ZONE_ICON[zone.pillar]}
              size={12}
              color={accent ?? c.secondary}
            />
          </View>
          <Text style={[styles.cardLabel, { color: c.ink }]} numberOfLines={1}>
            {zone.label}
          </Text>
          <Text style={[styles.cardScore, { color: accent ?? c.tertiary }]}>
            {Math.round(score)}
          </Text>
        </View>

        <View style={styles.cardStateRow}>
          {accent ? <View style={[styles.cardDot, { backgroundColor: accent }]} /> : null}
          <Text
            style={[styles.cardState, { color: accent ?? c.secondary }]}
            numberOfLines={1}
          >
            {zone.state}
          </Text>
        </View>

        {/* Subtle score progress — monochrome, scoped accent only when limiting */}
        <View style={[styles.track, { backgroundColor: c.surfaceSunken }]}>
          <View
            style={{
              height: 4,
              borderRadius: 2,
              width: `${Math.max(2, Math.min(100, score))}%`,
              backgroundColor: accent ?? c.ink,
            }}
          />
        </View>

        <Text style={[styles.cardInfluence, { color: c.tertiary }]} numberOfLines={2}>
          {zone.influence}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    gap: 10,
  },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 9.5,
    letterSpacing: 1.3,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  cell: {
    flexGrow: 1,
    flexBasis: "47%",
  },
  card: {
    flex: 1,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 6,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  cardIcon: {
    width: 22,
    height: 22,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  cardLabel: {
    flex: 1,
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
  },
  cardScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 14,
  },
  cardStateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  cardDot: { width: 6, height: 6, borderRadius: 3 },
  cardState: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    flex: 1,
  },
  track: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
  },
  cardInfluence: {
    fontFamily: "Inter_400Regular",
    fontSize: 11.5,
    lineHeight: 16,
  },
});
