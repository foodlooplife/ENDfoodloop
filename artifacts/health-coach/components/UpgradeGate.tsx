import { Feather } from "@expo/vector-icons";
import { useAuth } from "@clerk/expo";
import { BlurView } from "expo-blur";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { getGetCoachSummaryQueryKey } from "@workspace/api-client-react";

import { FeatureCompareModal } from "@/components/onboarding/FeatureCompareModal";
import { Skeleton, tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { useEntitlement } from "@/hooks/useEntitlement";
import {
  canAccessFeature,
  FEATURE_MATRIX,
  TIER_PRICE_DISPLAY,
  type EntitlementTier,
  type FeatureKey,
} from "@/lib/featureAccess";
import { track } from "@/lib/analytics";

interface UpgradeGateProps {
  featureKey: FeatureKey;
  /** Optional teaser ReactNode shown behind a blur overlay in the locked state. */
  teaser?: React.ReactNode;
  /** Full premium content — rendered only when the user is entitled. */
  children: React.ReactNode;
}

const TIER_ICON: Record<"athlete" | "longevity", React.ComponentProps<typeof Feather>["name"]> = {
  athlete: "zap",
  longevity: "award",
};

/**
 * Per-feature benefit bullets (3–4 lines). Falls back to tier-level defaults.
 * Icons are Feather icon names.
 */
const FEATURE_BENEFITS: Partial<Record<FeatureKey, Array<{ icon: React.ComponentProps<typeof Feather>["name"]; text: string }>>> = {
  ai_coach_chat: [
    { icon: "message-circle", text: "Persönliche Fragen an deinen AI-Coach in Echtzeit" },
    { icon: "zap", text: "Tagesplan & Check-in auf Basis deines Scores" },
    { icon: "book-open", text: "Wöchentlicher Fortschrittsreview" },
    { icon: "shield", text: "Safety-Layer schützt alle Antworten" },
  ],
  ai_coach_daily_plan: [
    { icon: "sun", text: "Tagesplan aus deinen Score-Daten" },
    { icon: "message-circle", text: "Erklärungen vom AI-Coach" },
    { icon: "trending-up", text: "Wöchentlicher Review & Zielanpassung" },
    { icon: "zap", text: "Proaktive Empfehlungen bei Score-Einbruch" },
  ],
  recover_hrv_fingerprint: [
    { icon: "activity", text: "14-Tage HRV-Trend & Baseline-Vergleich" },
    { icon: "moon", text: "Schlaf-Ursachenanalyse" },
    { icon: "clock", text: "Wind-Down & optimiertes Abendritual" },
    { icon: "bar-chart-2", text: "Erholungsband & Score-Einfluss" },
  ],
  move_training_calibration: [
    { icon: "trending-up", text: "ACWR-Score & Trainingsbelastung" },
    { icon: "alert-triangle", text: "Determiniertes Verletzungsrisiko" },
    { icon: "wind", text: "VO₂max-Schätzung aus Pulsdaten" },
    { icon: "calendar", text: "Strukturierte Trainingswochen" },
  ],
  fuel_meal_planner: [
    { icon: "calendar", text: "Tag-, Wochen- und Einkaufsplanung" },
    { icon: "camera", text: "Barcode-Scanner via Open Food Facts" },
    { icon: "clock", text: "Chrono-Ernährung & Mahlzeiten-Timing" },
    { icon: "target", text: "Makros automatisch aufs Ziel angepasst" },
  ],
  fuel_barcode_scan: [
    { icon: "camera", text: "Lebensmittel per Kamera-Scan erfassen" },
    { icon: "database", text: "Millionen Produkte via Open Food Facts" },
    { icon: "check-circle", text: "Makros automatisch errechnet" },
    { icon: "clock", text: "Chrono-Ernährung & Mahlzeiten-Timing" },
  ],
  mind_cognitive_forecast: [
    { icon: "zap", text: "Tägliche Fokus- & Entscheidungsprognose" },
    { icon: "alert-triangle", text: "Burnout-Risikoindikator" },
    { icon: "activity", text: "Stimmungs-Biomarker-Korrelation" },
    { icon: "trending-up", text: "Resilienz-Aufbauprogramm" },
  ],
  digital_twin: [
    { icon: "layers", text: "3D-Hologramm deines Körpers" },
    { icon: "activity", text: "Echtzeit Score-Visualisierung" },
    { icon: "rotate-cw", text: "Rotierbares Anatomie-Modell" },
    { icon: "zap", text: "Pillar-Einflüsse direkt am Körper" },
  ],
  score_trend_30d: [
    { icon: "trending-up", text: "30- & 90-Tage Score-Verlauf" },
    { icon: "bar-chart-2", text: "Min/Ø/Max-Auswertung" },
    { icon: "calendar", text: "Langzeit-Trendanalyse" },
    { icon: "activity", text: "Vergleich mit früheren Perioden" },
  ],
  community_challenges: [
    { icon: "users", text: "Wöchentliche Gruppen-Challenges" },
    { icon: "award", text: "Leaderboard mit RPI-Score" },
    { icon: "check-circle", text: "Tägliche Check-in-Tracking" },
    { icon: "trending-up", text: "Fortschritt gegen deine Baseline" },
  ],
};

const ATHLETE_DEFAULTS: Array<{ icon: React.ComponentProps<typeof Feather>["name"]; text: string }> = [
  { icon: "message-circle", text: "Vollständiger AI-Coach mit Tagesplan" },
  { icon: "activity", text: "Detaillierte Pillar-Protokolle & Schritte" },
  { icon: "trending-up", text: "Trainings-Kalibrierung & Belastungssteuerung" },
  { icon: "bar-chart-2", text: "30- & 90-Tage Score-Verlauf" },
];

const LONGEVITY_DEFAULTS: Array<{ icon: React.ComponentProps<typeof Feather>["name"]; text: string }> = [
  { icon: "award", text: "Longevity-Protokolle & Biohacking" },
  { icon: "database", text: "Vollständige Ernährungsplattform & Stoffwechsel-Fingerprint" },
  { icon: "users", text: "Coach-Rollen: Performance / Longevity / Rehab" },
  { icon: "activity", text: "Smart-Alarm & klinische Daten-Timeline" },
];

function getBenefits(featureKey: FeatureKey, tier: "athlete" | "longevity") {
  return FEATURE_BENEFITS[featureKey] ?? (tier === "longevity" ? LONGEVITY_DEFAULTS : ATHLETE_DEFAULTS);
}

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
  const { getToken, isSignedIn } = useAuth();
  const queryClient = useQueryClient();
  const feature = FEATURE_MATRIX[featureKey];
  const requiredTier = feature?.requiredTier ?? "athlete";
  const price = TIER_PRICE_DISPLAY[requiredTier];
  const benefits = getBenefits(featureKey, requiredTier);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trialUsed, setTrialUsed] = useState(false);
  const [compareVisible, setCompareVisible] = useState(false);

  async function handleStartTrial() {
    if (!isSignedIn) {
      setError("Bitte melde dich an, um den Trial zu starten.");
      return;
    }
    tapFeedback();
    setLoading(true);
    setError(null);
    try {
      const base = process.env.EXPO_PUBLIC_DOMAIN
        ? `https://${process.env.EXPO_PUBLIC_DOMAIN}`
        : "";
      const token = await getToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const resp = await fetch(`${base}/api/billing/start-trial`, {
        method: "POST",
        headers,
      });
      if (resp.status === 409) {
        setTrialUsed(true);
        setError("Du hast deinen 7-Tage-Trial bereits genutzt.");
        return;
      }
      if (!resp.ok) {
        setError("Trial konnte nicht gestartet werden. Bitte versuche es erneut.");
        return;
      }
      await queryClient.invalidateQueries({ queryKey: getGetCoachSummaryQueryKey() });
      track("trial_started", { feature: featureKey });
      onClose();
    } catch {
      setError("Verbindungsfehler. Bitte prüfe deine Internetverbindung.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={onClose}
        statusBarTranslucent
      >
        <BlurView intensity={25} tint="dark" style={styles.blurBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <View style={[styles.sheet, { backgroundColor: c.background }]}>
            <View style={[styles.handle, { backgroundColor: c.g5 }]} />

            <View style={[styles.featureIconWrap, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Feather name={TIER_ICON[requiredTier]} size={22} color={c.ink} />
            </View>

            <Text style={[styles.modalTitle, { color: c.ink }]}>
              {feature?.label ?? featureKey}
            </Text>

            <Text style={[styles.modalDesc, { color: c.secondary }]}>
              {feature?.description ?? "Dieses Feature ist für deinen aktuellen Plan nicht verfügbar."}
            </Text>

            <View style={styles.benefitList}>
              {benefits.map((b) => (
                <View key={b.text} style={styles.benefitRow}>
                  <View style={[styles.benefitIconWrap, { backgroundColor: c.surfaceSunken }]}>
                    <Feather name={b.icon} size={14} color={c.ink} />
                  </View>
                  <Text style={[styles.benefitText, { color: c.secondary }]}>
                    {b.text}
                  </Text>
                </View>
              ))}
            </View>

            <Pressable
              onPress={handleStartTrial}
              disabled={loading}
              style={({ pressed }) => [
                styles.cta,
                { backgroundColor: c.ink, opacity: pressed || loading ? 0.8 : 1 },
              ]}
            >
              {loading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Feather name="star" size={16} color="#fff" />
                  <Text style={styles.ctaText}>7 Tage kostenlos testen</Text>
                  <Feather name="arrow-right" size={16} color="rgba(255,255,255,0.55)" />
                </>
              )}
            </Pressable>

            {error ? (
              <Text style={[styles.errorText, { color: c.secondary }]}>
                {error}
              </Text>
            ) : null}

            <Text style={[styles.priceNote, { color: c.tertiary }]}>
              {trialUsed
                ? `Direkt: ${price} · Jederzeit kündbar`
                : `Danach ${price} · Jederzeit kündbar`}
            </Text>

            <Pressable
              onPress={() => {
                tapFeedback();
                setCompareVisible(true);
              }}
              style={styles.compareLinkWrap}
            >
              <Text style={[styles.compareLink, { color: c.ink }]}>
                Alle Pläne vergleichen
              </Text>
              <Feather name="chevron-right" size={13} color={c.ink} />
            </Pressable>

            <Pressable onPress={onClose} style={styles.later}>
              <Text style={[styles.laterText, { color: c.tertiary }]}>
                Vielleicht später
              </Text>
            </Pressable>
          </View>
        </BlurView>
      </Modal>

      <FeatureCompareModal
        visible={compareVisible}
        onClose={() => setCompareVisible(false)}
      />
    </>
  );
}

/**
 * Wraps premium content with an entitlement check.
 *
 * - Demo / not signed-in → renders `children` (full content).
 * - Loading → skeleton while the entitlement check is in flight.
 * - Free tier → renders `teaser` blurred + tap-to-upsell modal.
 * - Athlete / Longevity → renders `children` (full premium content).
 *
 * Locked state shows the `teaser` behind a blur overlay rather than a hard
 * "locked" card, making the gate feel like an invitation rather than a wall.
 */
export function UpgradeGate({ featureKey, teaser, children }: UpgradeGateProps) {
  const c = useColors();
  const { status, isPremium } = useEntitlement();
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
      <Pressable
        onPress={() => {
          tapFeedback();
          track("premium_feature_clicked", { feature: featureKey });
          setShowModal(true);
        }}
        style={[
          styles.gateWrap,
          {
            borderColor: c.border,
            borderRadius: c.radiusLg,
            backgroundColor: c.surface,
          },
        ]}
      >
        {teaser ? (
          <View style={styles.teaserContainer}>
            {teaser}
            <BlurView
              intensity={18}
              tint="light"
              style={[StyleSheet.absoluteFill, { borderRadius: c.radiusLg }]}
            />
            <View style={[StyleSheet.absoluteFill, styles.teaserOverlay, { borderRadius: c.radiusLg }]}>
              <View style={[styles.teaserChip, { backgroundColor: c.ink }]}>
                <Feather name={TIER_ICON[feature?.requiredTier ?? "athlete"]} size={12} color="#fff" />
                <Text style={styles.teaserChipText}>Premium</Text>
              </View>
              <Text style={[styles.teaserLabel, { color: c.ink }]}>
                {feature?.label ?? "Premium-Feature"}
              </Text>
              <Text style={[styles.teaserHint, { color: c.secondary }]}>
                Tippe für mehr Details
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.noTeaserContent}>
            <View style={[styles.featureIconWrap, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
              <Feather name={TIER_ICON[feature?.requiredTier ?? "athlete"]} size={18} color={c.ink} />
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
            <Text
              style={{
                fontFamily: "Inter_400Regular",
                fontSize: 11,
                color: c.tertiary,
                textAlign: "center",
                marginTop: 12,
              }}
            >
              Tippe für mehr Details
            </Text>
          </View>
        )}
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
  gateWrap: {
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
    overflow: "hidden",
  },
  teaserContainer: {
    minHeight: 120,
  },
  teaserOverlay: {
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 6,
  },
  teaserChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    marginBottom: 4,
  },
  teaserChipText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "#fff",
    letterSpacing: 0.2,
  },
  teaserLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    letterSpacing: -0.2,
    textAlign: "center",
  },
  teaserHint: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    textAlign: "center",
  },
  noTeaserContent: {
    padding: 20,
    alignItems: "center",
  },
  featureIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  blurBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    paddingBottom: 44,
    alignItems: "center",
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 24,
  },
  modalTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    letterSpacing: -0.5,
    textAlign: "center",
    marginTop: 14,
    marginBottom: 8,
  },
  modalDesc: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginBottom: 20,
  },
  benefitList: {
    width: "100%",
    gap: 12,
    marginBottom: 24,
  },
  benefitRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  benefitIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
    flexShrink: 0,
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
    paddingVertical: 15,
    paddingHorizontal: 28,
    borderRadius: 16,
    width: "100%",
    justifyContent: "center",
    minHeight: 52,
  },
  ctaText: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    color: "#fff",
    flex: 1,
    textAlign: "center",
  },
  errorText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    textAlign: "center",
    marginTop: 10,
    lineHeight: 18,
  },
  priceNote: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    textAlign: "center",
    marginTop: 8,
    marginBottom: 16,
  },
  compareLinkWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingVertical: 6,
    marginBottom: 4,
  },
  compareLink: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    textDecorationLine: "underline",
    textDecorationStyle: "solid",
  },
  later: {
    paddingVertical: 10,
  },
  laterText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
  },
});
