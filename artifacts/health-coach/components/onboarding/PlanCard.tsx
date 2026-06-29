import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import type { EntitlementTier } from "@/lib/featureAccess";
import { FUTURE_PRICE_CENTS } from "@/lib/featureAccess";

export interface PlanCardProps {
  tier: EntitlementTier;
  selected: boolean;
  recommended: boolean;
  onPress: () => void;
}

const PLAN_META: Record<
  "free" | "athlete" | "longevity",
  {
    name: string;
    tagline: string;
    badge: string;
    included: string[];
    preview: string[];
  }
> = {
  free: {
    name: "Free",
    tagline: "Dein Einstieg in die Welt des Biological Score",
    badge: "Einfach starten",
    included: [
      "Täglicher Biological Score",
      "Vier Säulen-Übersicht",
      "Täglicher Check-in",
      "Basis-Datenquellen",
    ],
    preview: [
      "AI-Coach & Tagesplan",
      "Detaillierte Protokolle",
      "Trainings-Kalibrierung",
    ],
  },
  athlete: {
    name: "Athlete",
    tagline: "Für ambitionierte Performance und echte Fortschritte",
    badge: "Empfohlen",
    included: [
      "Alles aus Free",
      "Voller AI-Coach mit Tagesplan",
      "Trainings-Kalibrierung & ACWR",
      "Detaillierte Pillar-Protokolle",
      "Mahlzeiten-Planer",
      "Barcode-Scanner",
    ],
    preview: [
      "Longevity-Protokolle",
      "Stoffwechsel-Fingerprint",
      "Coach-Rollen",
    ],
  },
  longevity: {
    name: "Longevity",
    tagline: "Maximale Tiefe für ein langes, vitales Leben",
    badge: "Vollständig",
    included: [
      "Alles aus Athlete",
      "Longevity-Protokolle & Biohacking",
      "Vollständige Ernährungsplattform",
      "Stoffwechsel-Fingerprint",
      "Coach-Rollen & priorisierte Empfehlungen",
      "Foto-Ernährungsanalyse",
    ],
    preview: [],
  },
};

function priceLabel(tier: "free" | "athlete" | "longevity"): string {
  if (tier === "free") return "€0 / Monat · immer kostenlos";
  const cents = FUTURE_PRICE_CENTS[tier];
  const later = (cents / 100).toLocaleString("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `€0 / Monat · Testphase  –  Später: €${later}`;
}

export function PlanCard({ tier, selected, recommended, onPress }: PlanCardProps) {
  const c = useColors();
  if (tier === "demo") return null;
  const meta = PLAN_META[tier];
  const isAthlete = tier === "athlete";

  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      style={[
        styles.card,
        {
          backgroundColor: selected ? c.ink : c.surface,
          borderColor: selected ? c.ink : isAthlete && !selected ? c.g4 : c.border,
          borderWidth: selected ? 1.5 : isAthlete && !selected ? 1 : StyleSheet.hairlineWidth,
          borderRadius: c.radiusLg,
        },
        selected && styles.selectedShadow,
        isAthlete && !selected && styles.athleteShadow,
      ]}
    >
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text
              style={[
                styles.name,
                { color: selected ? "#fff" : c.ink },
              ]}
            >
              {meta.name}
            </Text>
            {(recommended || isAthlete) ? (
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor: selected
                      ? withAlpha("#FFFFFF", 0.18)
                      : c.ink,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    { color: selected ? "#fff" : "#fff" },
                  ]}
                >
                  {recommended ? "Empfohlen für dein Ziel" : meta.badge}
                </Text>
              </View>
            ) : null}
          </View>
          <Text
            style={[
              styles.tagline,
              { color: selected ? withAlpha("#FFFFFF", 0.75) : c.secondary },
            ]}
          >
            {meta.tagline}
          </Text>
        </View>
        <View
          style={[
            styles.checkCircle,
            {
              borderColor: selected ? "#fff" : c.g4,
              backgroundColor: selected ? "#fff" : "transparent",
            },
          ]}
        >
          {selected ? (
            <Feather name="check" size={13} color={c.ink} />
          ) : null}
        </View>
      </View>

      <Text
        style={[
          styles.price,
          { color: selected ? "#fff" : c.ink },
        ]}
      >
        {priceLabel(tier)}
      </Text>

      <View
        style={[
          styles.divider,
          { backgroundColor: selected ? withAlpha("#FFFFFF", 0.15) : c.border },
        ]}
      />

      <View style={{ gap: 8 }}>
        {meta.included.map((f) => (
          <View key={f} style={styles.featureRow}>
            <View
              style={[
                styles.check,
                {
                  backgroundColor: selected
                    ? withAlpha("#FFFFFF", 0.18)
                    : c.ink,
                },
              ]}
            >
              <Feather
                name="check"
                size={10}
                color="#fff"
              />
            </View>
            <Text
              style={[
                styles.featureText,
                { color: selected ? withAlpha("#FFFFFF", 0.9) : c.secondary },
              ]}
            >
              {f}
            </Text>
          </View>
        ))}

        {meta.preview.length > 0 ? (
          <>
            <View style={{ height: 4 }} />
            {meta.preview.map((f) => (
              <View key={f} style={styles.featureRow}>
                <View
                  style={[
                    styles.check,
                    {
                      backgroundColor: selected
                        ? withAlpha("#FFFFFF", 0.08)
                        : c.g5,
                    },
                  ]}
                >
                  <Feather
                    name="lock"
                    size={9}
                    color={selected ? withAlpha("#FFFFFF", 0.5) : c.g4}
                  />
                </View>
                <Text
                  style={[
                    styles.featureText,
                    {
                      color: selected
                        ? withAlpha("#FFFFFF", 0.4)
                        : c.g4,
                    },
                  ]}
                >
                  {f}
                </Text>
              </View>
            ))}
          </>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    gap: 12,
  },
  selectedShadow: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 6,
  },
  athleteShadow: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  name: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    letterSpacing: -0.4,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
  },
  badgeText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 0.2,
  },
  tagline: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    marginTop: 3,
    lineHeight: 17,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  price: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    letterSpacing: -0.1,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
  },
  check: {
    width: 18,
    height: 18,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  featureText: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    lineHeight: 19,
  },
});
