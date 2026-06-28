import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { useEntitlement } from "@/hooks/useEntitlement";

interface UpgradeGateProps {
  /** Feature description shown in the upgrade card (e.g. "vollständige Protokoll-Schritte"). */
  feature: string;
  /** Brief teaser shown above the gate card so free users still get value. */
  teaser?: React.ReactNode;
  /** Full premium content — only rendered when the user is entitled. */
  children: React.ReactNode;
}

/**
 * Wraps premium content with an entitlement check.
 *
 * - Demo / not signed-in → renders `children` (full content; no gate in demo mode).
 * - Loading → renders `teaser` only while the entitlement check is in flight.
 * - Free tier (server returned 402) → renders `teaser` + an upgrade CTA card.
 * - Athlete / Longevity → renders `children` (full premium content).
 */
export function UpgradeGate({ feature, teaser, children }: UpgradeGateProps) {
  const c = useColors();
  const { status, isPremium } = useEntitlement();

  if (status === "loading") {
    return <>{teaser ?? null}</>;
  }

  if (isPremium) {
    return <>{children}</>;
  }

  return (
    <>
      {teaser ?? null}
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.borderStrong, borderRadius: c.radiusLg }]}>
        <View style={[styles.lockBadge, { backgroundColor: c.ink }]}>
          <Feather name="lock" size={14} color="#fff" />
        </View>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink, marginTop: 12, letterSpacing: -0.2 }}>
          Athlete oder Longevity erforderlich
        </Text>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 13,
            color: c.secondary,
            lineHeight: 19,
            marginTop: 6,
          }}
        >
          {`Schalte ${feature} frei – mit einem Upgrade auf Athlete oder Longevity.`}
        </Text>
        <Pressable
          onPress={() => {
            tapFeedback();
            router.push("/membership" as any);
          }}
          style={({ pressed }) => [
            styles.cta,
            { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Feather name="zap" size={15} color="#fff" />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>
            Jetzt upgraden
          </Text>
          <Feather name="arrow-right" size={15} color={withAlpha("#fff", 0.6)} />
        </Pressable>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 11,
            color: c.tertiary,
            textAlign: "center",
            marginTop: 10,
          }}
        >
          Jederzeit kündbar · Sicher über Stripe
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    marginTop: 4,
  },
  lockBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    marginTop: 16,
  },
});
