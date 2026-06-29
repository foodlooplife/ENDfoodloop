import { Feather } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { router } from "expo-router";
import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { useEntitlement } from "@/hooks/useEntitlement";
import { track } from "@/lib/analytics";
import {
  canAccessFeature,
  FEATURE_MATRIX,
  TEST_PHASE_FREE_PLANS,
  type EntitlementTier,
  type FeatureKey,
} from "@/lib/featureAccess";

interface LockedFeatureCardProps {
  /** Feature key used to check access and drive the upsell modal. */
  featureKey: FeatureKey;
  /** The content to render — shown blurred when locked, clear when unlocked. */
  children: React.ReactNode;
  /** Optional minimum height so the blur overlay has enough space. */
  minHeight?: number;
}

/**
 * Shows premium content in a blurred, locked state when the user doesn't
 * have access. Tapping the blur overlay opens the feature-specific upsell modal.
 *
 * Pattern: content is always VISIBLE (not hidden) — locked users see a blurred
 * preview with a lock icon, not an empty space. This drives curiosity rather
 * than confusion.
 */
export function LockedFeatureCard({
  featureKey,
  children,
  minHeight = 120,
}: LockedFeatureCardProps) {
  const c = useColors();
  const { status, isPremium } = useEntitlement();
  const { isTestPlan } = useFoodLoop();

  const tier = (status === "loading" ? "free" : status) as EntitlementTier;
  const hasAccess = canAccessFeature(tier, featureKey) || isPremium;

  if (hasAccess) {
    return <>{children}</>;
  }

  return (
    <>
      <View style={[styles.container, { minHeight }]}>
        {/* Blurred content layer — always rendered at 60% opacity */}
        <View style={[styles.contentLayer, { opacity: 0.6 }]}>{children}</View>

        {/* Overlay: blur on iOS, semi-transparent on Android/web */}
        <Pressable
          onPress={() => {
            tapFeedback();
            track("premium_feature_clicked", { feature: featureKey });
            router.push("/membership");
          }}
          style={StyleSheet.absoluteFill}
        >
          {Platform.OS === "ios" ? (
            <BlurView
              intensity={18}
              tint="light"
              style={[StyleSheet.absoluteFill, styles.blurOverlay]}
            >
              <View style={[styles.lockCircle, { backgroundColor: c.ink }]}>
                <Feather name={isTestPlan && TEST_PHASE_FREE_PLANS ? "gift" : "lock"} size={18} color="#fff" />
              </View>
              {isTestPlan && TEST_PHASE_FREE_PLANS ? (
                <Text style={[styles.hintText, { color: c.ink }]}>
                  {FEATURE_MATRIX[featureKey]?.requiredTier === "longevity"
                    ? "Im Longevity-Abo · kostenlos wechseln"
                    : "Im Athlete-Abo · kostenlos wechseln"}
                </Text>
              ) : null}
            </BlurView>
          ) : (
            <View
              style={[
                StyleSheet.absoluteFill,
                styles.blurOverlay,
                { backgroundColor: withAlpha(c.background, 0.7) },
              ]}
            >
              <View style={[styles.lockCircle, { backgroundColor: c.ink }]}>
                <Feather name={isTestPlan && TEST_PHASE_FREE_PLANS ? "gift" : "lock"} size={18} color="#fff" />
              </View>
              {isTestPlan && TEST_PHASE_FREE_PLANS ? (
                <Text style={[styles.hintText, { color: c.ink }]}>
                  {FEATURE_MATRIX[featureKey]?.requiredTier === "longevity"
                    ? "Im Longevity-Abo · kostenlos wechseln"
                    : "Im Athlete-Abo · kostenlos wechseln"}
                </Text>
              ) : null}
            </View>
          )}
        </Pressable>
      </View>

    </>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "relative",
    overflow: "hidden",
    borderRadius: 16,
  },
  contentLayer: {
    width: "100%",
  },
  blurOverlay: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
  },
  lockCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  hintText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    marginTop: 8,
    letterSpacing: 0.1,
    textAlign: "center",
    paddingHorizontal: 16,
  },
});
