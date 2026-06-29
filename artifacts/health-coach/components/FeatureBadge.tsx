import { Feather } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { useEntitlement } from "@/hooks/useEntitlement";
import {
  canAccessFeature,
  FEATURE_MATRIX,
  type EntitlementTier,
  type FeatureKey,
} from "@/lib/featureAccess";

export type BadgeVariant =
  | "included"
  | "requires_athlete"
  | "requires_longevity"
  | "demo_enabled"
  | "coming_soon"
  | "add_on";

interface FeatureBadgeProps {
  /**
   * If provided, the badge variant is derived automatically from the feature
   * matrix and the user's current tier. Overrides `variant`.
   */
  featureKey?: FeatureKey;
  /**
   * Explicit variant override — use when featureKey is not relevant
   * (e.g., a static "Coming Soon" label).
   */
  variant?: BadgeVariant;
}

function resolveVariant(
  featureKey: FeatureKey | undefined,
  explicitVariant: BadgeVariant | undefined,
  currentTier: EntitlementTier,
  isDemo: boolean,
): BadgeVariant | null {
  if (explicitVariant) return explicitVariant;
  if (!featureKey) return null;

  const feature = FEATURE_MATRIX[featureKey];
  if (!feature) return null;

  if (feature.comingSoon) return "coming_soon";
  if (feature.addOn) return "add_on";
  if (isDemo) return "demo_enabled";

  if (canAccessFeature(currentTier, featureKey)) return "included";

  if (feature.requiredTier === "athlete") return "requires_athlete";
  if (feature.requiredTier === "longevity") return "requires_longevity";

  return "included";
}

const BADGE_CONFIG: Record<
  BadgeVariant,
  { label: string; icon: React.ComponentProps<typeof Feather>["name"] }
> = {
  included: { label: "Enthalten", icon: "check" },
  requires_athlete: { label: "Athlete", icon: "zap" },
  requires_longevity: { label: "Longevity", icon: "award" },
  demo_enabled: { label: "Demo", icon: "play" },
  coming_soon: { label: "Bald", icon: "clock" },
  add_on: { label: "Add-on", icon: "plus-circle" },
};

/**
 * Compact monochrome badge indicating feature availability relative to the
 * user's current subscription tier.
 *
 * - `included` → dark background (feature is available)
 * - `requires_*` → outlined (upgrade required)
 * - `demo_enabled` → outlined italic (demo mode)
 * - `coming_soon` → light outlined (not yet available)
 * - `add_on` → outlined (optional add-on)
 */
export function FeatureBadge({ featureKey, variant }: FeatureBadgeProps) {
  const c = useColors();
  const { status, isDemo } = useEntitlement();
  const currentTier = (status === "loading" ? "free" : status) as EntitlementTier;

  const resolved = resolveVariant(featureKey, variant, currentTier, isDemo);
  if (!resolved) return null;

  const config = BADGE_CONFIG[resolved];
  const isIncluded = resolved === "included";
  const isDemoVariant = resolved === "demo_enabled";

  return (
    <View
      style={[
        styles.badge,
        isIncluded
          ? { backgroundColor: c.ink }
          : { backgroundColor: "transparent", borderColor: c.g5, borderWidth: StyleSheet.hairlineWidth },
      ]}
    >
      <Feather
        name={config.icon}
        size={10}
        color={isIncluded ? "#fff" : c.secondary}
      />
      <Text
        style={[
          styles.label,
          {
            color: isIncluded ? "#fff" : c.secondary,
            fontStyle: isDemoVariant ? "italic" : "normal",
          },
        ]}
      >
        {config.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  label: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 0.3,
  },
});
