import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Skeleton, tapFeedback, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { useEntitlement } from "@/hooks/useEntitlement";
import {
  canAccessFeature,
  FEATURE_MATRIX,
  FUTURE_PRICE_CENTS,
  TEST_PHASE_FREE_PLANS,
  type EntitlementTier,
  type FeatureKey,
} from "@/lib/featureAccess";
import { track } from "@/lib/analytics";

interface UpgradeGateProps {
  /**
   * Feature key from the central FEATURE_MATRIX. Drives the modal copy.
   * Pass `featureKey` for the new modal-style gate.
   */
  featureKey: FeatureKey;
  /** Brief teaser shown above the gate — free users see this; premium see children. */
  teaser?: React.ReactNode;
  /** Full premium content — rendered only when the user is entitled. */
  children: React.ReactNode;
}

const TIER_PRICE: Record<"athlete" | "longevity", string> = {
  athlete: "€11,99 / Monat",
  longevity: "€99 / Monat",
};

const TIER_NAME: Record<"athlete" | "longevity", string> = {
  athlete: "Athlete",
  longevity: "Longevity",
};

function UpsellModal({
  featureKey,
  visible,
  onClose,
}: {
  featureKey: FeatureKey;
  visible: boolean;
  onClose: () => void;
}) {
  const c = useColors();
  const { isTestPlan } = useFoodLoop();
  const feature = FEATURE_MATRIX[featureKey];
  const requiredTier = feature?.requiredTier ?? "athlete";
  const tierName = TIER_NAME[requiredTier];
  const price = isTestPlan && TEST_PHASE_FREE_PLANS
    ? `€0 · Testphase (später €${(FUTURE_PRICE_CENTS[requiredTier] / 100).toFixed(2).replace(".", ",")})`
    : TIER_PRICE[requiredTier];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <View style={[styles.sheet, { backgroundColor: c.background }]}>
          {/* Drag handle */}
          <View style={[styles.handle, { backgroundColor: c.g5 }]} />

          {/* Lock badge */}
          <View style={[styles.iconWrap, { backgroundColor: c.ink }]}>
            <Feather name="lock" size={22} color="#fff" />
          </View>

          <Text style={[styles.modalTitle, { color: c.ink }]}>
            {feature?.label ?? featureKey}
          </Text>

          <Text style={[styles.modalDesc, { color: c.secondary }]}>
            {feature?.description ?? "Dieses Feature ist für deinen aktuellen Plan nicht verfügbar."}
          </Text>

          {/* Tier pill */}
          <View style={[styles.tierPill, { borderColor: c.borderStrong }]}>
            <Feather name="zap" size={13} color={c.ink} />
            <Text style={[styles.tierPillText, { color: c.ink }]}>
              Erfordert {tierName} · {price}
            </Text>
          </View>

          {/* What you get */}
          <View style={[styles.benefitBox, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[styles.benefitTitle, { color: c.tertiary }]}>
              DAMIT SCHALTEST DU FREI
            </Text>
            <View style={{ gap: 10, marginTop: 10 }}>
              {[
                feature?.label ?? "",
                requiredTier === "athlete"
                  ? "Vollständige Pillar-Protokolle & Schritte"
                  : "Longevity-Protokolle & Biohacking",
                requiredTier === "athlete"
                  ? "Persönlicher AI-Coach Tagesplan"
                  : "Vollständige Ernährungsplattform & Stoffwechsel-Fingerprint",
              ]
                .filter(Boolean)
                .slice(0, 3)
                .map((benefit) => (
                  <View key={benefit} style={styles.benefitRow}>
                    <View style={[styles.checkCircle, { backgroundColor: c.ink }]}>
                      <Feather name="check" size={11} color="#fff" />
                    </View>
                    <Text style={[styles.benefitText, { color: c.secondary }]}>
                      {benefit}
                    </Text>
                  </View>
                ))}
            </View>
          </View>

          {/* CTA */}
          <Pressable
            onPress={() => {
              tapFeedback();
              onClose();
              router.push("/membership");
            }}
            style={({ pressed }) => [
              styles.cta,
              { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Feather name="zap" size={16} color="#fff" />
            <Text style={styles.ctaText}>
              {isTestPlan && TEST_PHASE_FREE_PLANS
                ? `${tierName} kostenlos freischalten`
                : `Upgrade zu ${tierName}`}
            </Text>
            <Feather name="arrow-right" size={16} color={withAlpha("#fff", 0.6)} />
          </Pressable>

          <Pressable onPress={onClose} style={styles.later}>
            <Text style={[styles.laterText, { color: c.tertiary }]}>
              Vielleicht später
            </Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}

/**
 * Wraps premium content with an entitlement check.
 *
 * - Demo / not signed-in → renders `children` (full content).
 * - Loading → skeleton while the entitlement check is in flight.
 * - Free tier (server returned 402) → renders `teaser` + tap-to-upsell modal.
 * - Athlete / Longevity → renders `children` (full premium content).
 *
 * Locked state is **visible** (blurred teaser + tap gesture) rather than hidden.
 */
export function UpgradeGate({ featureKey, teaser, children }: UpgradeGateProps) {
  const c = useColors();
  const { status, isPremium } = useEntitlement();
  const { isTestPlan } = useFoodLoop();
  const [showModal, setShowModal] = useState(false);

  if (status === "loading") {
    return (
      <>
        {teaser ?? null}
        <Skeleton height={80} style={{ marginTop: 4, borderRadius: c.radiusLg }} />
      </>
    );
  }

  const tier = status as EntitlementTier;
  const hasAccess = canAccessFeature(tier, featureKey);

  if (hasAccess || isPremium) {
    return <>{children}</>;
  }

  const feature = FEATURE_MATRIX[featureKey];

  return (
    <>
      {teaser ?? null}
      <Pressable
        onPress={() => {
          tapFeedback();
          track("premium_feature_clicked", { feature: featureKey });
          setShowModal(true);
        }}
        style={[
          styles.card,
          {
            backgroundColor: c.surface,
            borderColor: c.borderStrong,
            borderRadius: c.radiusLg,
          },
        ]}
      >
        <View style={[styles.lockBadge, { backgroundColor: c.ink }]}>
          <Feather name="lock" size={14} color="#fff" />
        </View>
        <Text
          style={{
            fontFamily: "Inter_700Bold",
            fontSize: 15,
            color: c.ink,
            marginTop: 12,
            letterSpacing: -0.2,
            textAlign: "center",
          }}
        >
          {feature?.label ?? "Premium-Feature"}
        </Text>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 13,
            color: c.secondary,
            lineHeight: 19,
            marginTop: 6,
            textAlign: "center",
          }}
        >
          {feature?.description ??
            "Dieses Feature ist in deinem aktuellen Plan nicht enthalten."}
        </Text>
        <View style={[styles.tierPill, { borderColor: c.borderStrong, marginTop: 14 }]}>
          <Feather name={isTestPlan && TEST_PHASE_FREE_PLANS ? "gift" : "zap"} size={12} color={c.ink} />
          <Text style={[styles.tierPillText, { color: c.ink, fontSize: 12 }]}>
            {isTestPlan && TEST_PHASE_FREE_PLANS
              ? `${feature?.requiredTier ? TIER_NAME[feature.requiredTier] : "Upgrade"} · Testphase kostenlos`
              : feature?.requiredTier
              ? `${TIER_NAME[feature.requiredTier]} · ${TIER_PRICE[feature.requiredTier]}`
              : "Upgrade erforderlich"}
          </Text>
        </View>
        <Text
          style={{
            fontFamily: "Inter_400Regular",
            fontSize: 11,
            color: c.tertiary,
            textAlign: "center",
            marginTop: 12,
          }}
        >
          {isTestPlan && TEST_PHASE_FREE_PLANS
            ? "Kostenlos wechseln — tippe für Details"
            : "Tippe für mehr Details"}
        </Text>
      </Pressable>

      <UpsellModal
        featureKey={featureKey}
        visible={showModal}
        onClose={() => setShowModal(false)}
      />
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
  tierPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tierPillText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    alignItems: "center",
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 24,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  modalTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    letterSpacing: -0.5,
    textAlign: "center",
    marginBottom: 10,
  },
  modalDesc: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    marginBottom: 20,
  },
  benefitBox: {
    width: "100%",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 20,
  },
  benefitTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 0.8,
  },
  benefitRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  benefitText: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 14,
    width: "100%",
    justifyContent: "center",
    marginBottom: 12,
  },
  ctaText: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    color: "#fff",
    flex: 1,
    textAlign: "center",
  },
  later: {
    paddingVertical: 8,
  },
  laterText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
  },
});
