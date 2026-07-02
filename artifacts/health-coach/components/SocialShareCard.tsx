import { Feather } from "@expo/vector-icons";
import React, { forwardRef } from "react";
import { StyleSheet, Text, View } from "react-native";

import { LogoMark } from "@/components/Logo";
import type { ShareCardPayload } from "@/lib/shareStats";

// 9:16 story format for Instagram/WhatsApp/TikTok stories.
export const SOCIAL_CARD_W = 360;
export const SOCIAL_CARD_H = 640;

// Local monochrome card tokens — deliberately NOT in constants/colors.ts.
// The card is always black with white ink, independent of the app theme.
const CARD = {
  bg: "#000000",
  ink: "#FFFFFF",
  ink70: "rgba(255,255,255,0.7)",
  ink50: "rgba(255,255,255,0.5)",
  ink35: "rgba(255,255,255,0.35)",
  line: "rgba(255,255,255,0.16)",
};

/**
 * Premium 9:16 social-media story card (strictly monochrome) captured with
 * react-native-view-shot and handed to the native share sheet.
 * `collapsable={false}` is required so captureRef gets a real native view.
 */
export const SocialShareCard = forwardRef<View, { card: ShareCardPayload }>(
  ({ card }, ref) => {
    return (
      <View ref={ref} style={styles.card} collapsable={false}>
        {/* Header: logo + wordmark */}
        <View style={styles.header}>
          <LogoMark size={30} color={CARD.ink} />
          <Text style={styles.wordmark}>FoodLoop</Text>
        </View>

        {/* Hero: pillar eyebrow, huge number, tagline */}
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>{card.pillarLabel}</Text>
          <View style={styles.heroRow}>
            <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>
              {card.heroValue}
            </Text>
            {card.heroUnit ? <Text style={styles.heroUnit}>{card.heroUnit}</Text> : null}
          </View>
          <Text style={styles.tagline}>{card.tagline}</Text>
        </View>

        {/* Stats */}
        {card.stats.length > 0 ? (
          <View style={styles.statsRow}>
            {card.stats.map((s, i) => (
              <View key={i} style={styles.statItem}>
                <Feather
                  name={s.icon as React.ComponentProps<typeof Feather>["name"]}
                  size={13}
                  color={CARD.ink50}
                />
                <Text style={styles.statValue} numberOfLines={1}>
                  {s.value}
                </Text>
                <Text style={styles.statLabel} numberOfLines={1}>
                  {s.label}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* Footer watermark */}
        <View style={styles.footerRow}>
          <View style={styles.footerLine} />
          <Text style={styles.footer}>foodloop.life</Text>
        </View>
      </View>
    );
  },
);

SocialShareCard.displayName = "SocialShareCard";

/**
 * Scaled-down in-sheet preview of the story card. Purely visual — capture the
 * full-size off-screen card (not this preview) with react-native-view-shot.
 */
export function SocialShareCardPreview({
  card,
  width = 200,
}: {
  card: ShareCardPayload;
  width?: number;
}) {
  const scale = width / SOCIAL_CARD_W;
  return (
    <View
      style={{
        width,
        height: SOCIAL_CARD_H * scale,
        borderRadius: 18,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: SOCIAL_CARD_W,
          height: SOCIAL_CARD_H,
          transform: [{ scale }],
          transformOrigin: "top left",
        }}
      >
        <SocialShareCard card={card} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: SOCIAL_CARD_W,
    height: SOCIAL_CARD_H,
    backgroundColor: CARD.bg,
    paddingHorizontal: 36,
    paddingTop: 44,
    paddingBottom: 36,
    justifyContent: "space-between",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  wordmark: {
    fontFamily: "Inter_700Bold",
    fontSize: 17,
    color: CARD.ink,
    letterSpacing: 0.2,
  },
  hero: {
    flex: 1,
    justifyContent: "center",
  },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: CARD.ink50,
    letterSpacing: 3,
    marginBottom: 10,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "flex-end",
  },
  heroValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 132,
    color: CARD.ink,
    letterSpacing: -6,
    lineHeight: 138,
    fontVariant: ["tabular-nums"],
  },
  heroUnit: {
    fontFamily: "Inter_400Regular",
    fontSize: 24,
    color: CARD.ink35,
    marginBottom: 20,
    marginLeft: 6,
  },
  tagline: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 24,
    color: CARD.ink70,
    letterSpacing: -0.4,
    lineHeight: 32,
    marginTop: 18,
    maxWidth: 260,
  },
  statsRow: {
    flexDirection: "row",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: CARD.line,
    paddingTop: 20,
    marginBottom: 24,
  },
  statItem: {
    flex: 1,
    gap: 5,
  },
  statValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 17,
    color: CARD.ink,
    letterSpacing: -0.3,
    fontVariant: ["tabular-nums"],
  },
  statLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: CARD.ink50,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  footerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: CARD.line,
  },
  footer: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: CARD.ink35,
    letterSpacing: 1,
  },
});
