/**
 * PostProtocolUpgradeSheet — Trigger 3 bottom sheet.
 *
 * Shown after the user completes their first Breathwork or Move guided session.
 * Motivates upgrading by connecting the completed session to the long-term
 * score trend they're now missing on the Free tier.
 *
 * The sheet handles its own navigation back via `onClose`.
 */

import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";
import { tapFeedback, withAlpha } from "@/components/ui";
import { track } from "@/lib/analytics";

interface Props {
  visible: boolean;
  pillarLabel?: string;
  /** Called when the sheet should be closed (both Später and CTA paths). */
  onClose: () => void;
  /** Called when the 7-day cooldown should be written (dismiss + CTA). */
  onDismiss: () => void;
}

export function PostProtocolUpgradeSheet({
  visible,
  pillarLabel,
  onClose,
  onDismiss,
}: Props) {
  const c = useColors();

  const handleLater = () => {
    tapFeedback();
    onDismiss();
    onClose();
  };

  const handleCTA = () => {
    tapFeedback();
    track("paywall_trigger_cta", { trigger: "protocol_complete" });
    onDismiss();
    onClose();
    router.push("/membership" as any);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleLater}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={handleLater}>
        <Pressable
          style={[styles.sheet, { backgroundColor: c.background }]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Drag handle */}
          <View style={[styles.handle, { backgroundColor: c.g5 }]} />

          {/* Score icon */}
          <View style={[styles.iconWrap, { backgroundColor: c.ink }]}>
            <Feather name="trending-up" size={24} color="#fff" />
          </View>

          <Text style={[styles.title, { color: c.ink }]}>
            Du hast deinen Score bewegt.
          </Text>

          <Text style={[styles.body, { color: c.secondary }]}>
            {pillarLabel
              ? `Deine ${pillarLabel}-Session ist im Score gelandet. `
              : "Deine Session ist im Score gelandet. "}
            Sieh, wie er sich über Zeit entwickelt — mit dem vollen 30- und
            90-Tage-Verlauf im Athlete-Plan.
          </Text>

          {/* Decorative "peeking" chart suggestion */}
          <View
            style={[
              styles.chartHint,
              { backgroundColor: c.surface, borderColor: c.border },
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <Feather name="bar-chart-2" size={14} color={c.tertiary} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary }}>
                Score-Verlauf · 30 Tage
              </Text>
              <View style={[styles.lockedPill, { borderColor: c.border }]}>
                <Feather name="lock" size={10} color={c.tertiary} />
                <Text style={{ fontFamily: "Inter_500Medium", fontSize: 10, color: c.tertiary }}>
                  Athlete
                </Text>
              </View>
            </View>
            {/* Faded decorative bars to suggest chart content */}
            <View style={styles.fakeBars}>
              {[0.45, 0.62, 0.55, 0.7, 0.6, 0.75, 0.65, 0.8, 0.72, 0.85].map(
                (h, i) => (
                  <View
                    key={i}
                    style={[
                      styles.fakeBar,
                      {
                        height: h * 44,
                        backgroundColor: c.g4,
                        opacity: 0.18 + i * 0.04,
                      },
                    ]}
                  />
                ),
              )}
            </View>
          </View>

          {/* CTA */}
          <Pressable
            onPress={handleCTA}
            style={({ pressed }) => [
              styles.cta,
              { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Feather name="zap" size={16} color="#fff" />
            <Text style={styles.ctaText}>Jetzt 7 Tage gratis testen</Text>
          </Pressable>

          <Pressable onPress={handleLater} style={styles.later}>
            <Text style={[styles.laterText, { color: c.tertiary }]}>
              Später
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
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
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 21,
    letterSpacing: -0.4,
    textAlign: "center",
    marginBottom: 10,
  },
  body: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginBottom: 20,
  },
  chartHint: {
    width: "100%",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    marginBottom: 20,
  },
  lockedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  fakeBars: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 5,
    height: 48,
  },
  fakeBar: {
    flex: 1,
    borderRadius: 3,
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
  },
  later: {
    paddingVertical: 8,
  },
  laterText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
  },
});
