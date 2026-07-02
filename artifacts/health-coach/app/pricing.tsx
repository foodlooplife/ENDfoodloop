import { Feather } from "@expo/vector-icons";
import { router, Stack } from "expo-router";
import React, { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { useEntitlement } from "@/hooks/useEntitlement";
import {
  FEATURE_MATRIX,
  featuresForTier,
  PRICE_CENTS,
  upgradeFeatures,
  type EntitlementTier,
  type FeatureDefinition,
} from "@/lib/featureAccess";

// Derive display prices from the single source of truth (lib/featureAccess.ts)
// so this screen can never drift from the actual checkout prices again.
function euro(cents: number): string {
  return `€${(cents / 100).toFixed(2).replace(".", ",")}`;
}

const TIERS: {
  key: EntitlementTier;
  name: string;
  price: string;
  priceNote: string;
  tagline: string;
  badge?: string;
  icon: React.ComponentProps<typeof Feather>["name"];
}[] = [
  {
    key: "free",
    name: "Free",
    price: "€0",
    priceNote: "für immer",
    tagline: "Dein Einstieg in den Biological Score",
    icon: "circle",
  },
  {
    key: "athlete",
    name: "Athlete",
    price: euro(PRICE_CENTS.athlete),
    priceNote: "pro Monat",
    tagline: "Für ambitionierte Performance",
    badge: "Empfohlen",
    icon: "zap",
  },
  {
    key: "longevity",
    name: "Longevity",
    price: euro(PRICE_CENTS.longevity),
    priceNote: "pro Monat",
    tagline: "Maximale Tiefe für ein langes Leben",
    badge: "Most Advanced",
    icon: "award",
  },
];

function buildTierFeatures(tier: EntitlementTier): string[] {
  if (tier === "free") {
    return featuresForTier("free")
      .slice(0, 6)
      .map((f) => f.label);
  }
  if (tier === "athlete") {
    return [
      "Alles aus Free",
      ...upgradeFeatures("free", "athlete")
        .slice(0, 7)
        .map((f) => f.label),
    ];
  }
  return [
    "Alles aus Athlete",
    ...upgradeFeatures("athlete", "longevity")
      .slice(0, 7)
      .map((f) => f.label),
  ];
}

const ADD_ONS = [
  {
    icon: "briefcase" as const,
    name: "Corporate Dashboard",
    desc: "Aggregiertes, anonymisiertes Arbeitgeber-Dashboard (n≥10). Für Unternehmen.",
    price: "Auf Anfrage",
  },
];

const FAQS = [
  {
    q: "Kann ich jederzeit kündigen?",
    a: "Ja — Athlete und Longevity sind monatlich kündbar. Du behältst den Zugang bis zum Ende der bezahlten Periode.",
  },
  {
    q: "Gibt es einen Probetest?",
    a: "Ja. Neue Nutzer können Athlete 7 Tage lang kostenlos testen. Danach 9,99 € / Monat.",
  },
  {
    q: "Was ist der Demo-Account?",
    a: "demo@foodloop.life schaltet alle Features ohne echte Zahlung frei — für interne Tests und Investoren-Demos.",
  },
];

function TierCard({
  tier,
  isCurrentTier,
  onSelect,
}: {
  tier: (typeof TIERS)[number];
  isCurrentTier: boolean;
  onSelect: () => void;
}) {
  const c = useColors();
  const isAthlete = tier.key === "athlete";
  const isLongevity = tier.key === "longevity";
  const highlighted = isAthlete;
  const features = buildTierFeatures(tier.key);

  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onSelect();
      }}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: highlighted ? c.ink : c.surface,
          borderColor: highlighted ? c.ink : c.border,
          borderRadius: c.radiusLg,
          opacity: pressed ? 0.93 : 1,
        },
      ]}
    >
      {/* Badge */}
      {tier.badge ? (
        <View
          style={[
            styles.badge,
            {
              backgroundColor: highlighted
                ? withAlpha("#fff", 0.18)
                : c.ink,
            },
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              { color: highlighted ? "#fff" : "#fff" },
            ]}
          >
            {tier.badge}
          </Text>
        </View>
      ) : null}

      {/* Header */}
      <View style={styles.tierHeader}>
        <View
          style={[
            styles.iconBox,
            {
              backgroundColor: highlighted
                ? withAlpha("#fff", 0.15)
                : withAlpha(c.ink, 0.07),
            },
          ]}
        >
          <Feather
            name={tier.icon}
            size={20}
            color={highlighted ? "#fff" : c.ink}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text
            style={[
              styles.tierName,
              { color: highlighted ? "#fff" : c.ink },
            ]}
          >
            {tier.name}
          </Text>
          <Text
            style={[
              styles.tierTagline,
              { color: highlighted ? withAlpha("#fff", 0.65) : c.secondary },
            ]}
          >
            {tier.tagline}
          </Text>
        </View>
      </View>

      {/* Price */}
      <View style={styles.priceRow}>
        <Text
          style={[
            styles.price,
            { color: highlighted ? "#fff" : c.ink },
          ]}
        >
          {tier.price}
        </Text>
        <Text
          style={[
            styles.priceNote,
            { color: highlighted ? withAlpha("#fff", 0.55) : c.tertiary },
          ]}
        >
          {" "}{tier.priceNote}
        </Text>
      </View>

      {/* Features */}
      <View style={styles.featureList}>
        {features.map((f) => (
          <View key={f} style={styles.featureRow}>
            <View
              style={[
                styles.checkBox,
                {
                  backgroundColor: highlighted
                    ? withAlpha("#fff", 0.2)
                    : withAlpha(c.ink, 0.08),
                },
              ]}
            >
              <Feather
                name="check"
                size={10}
                color={highlighted ? "#fff" : c.ink}
              />
            </View>
            <Text
              style={[
                styles.featureText,
                {
                  color: highlighted
                    ? withAlpha("#fff", 0.88)
                    : c.secondary,
                },
              ]}
            >
              {f}
            </Text>
          </View>
        ))}
      </View>

      {/* CTA */}
      {isCurrentTier ? (
        <View
          style={[
            styles.ctaButton,
            {
              backgroundColor: highlighted
                ? withAlpha("#fff", 0.15)
                : withAlpha(c.ink, 0.06),
            },
          ]}
        >
          <Feather
            name="check-circle"
            size={16}
            color={highlighted ? "#fff" : c.ink}
          />
          <Text
            style={[
              styles.ctaText,
              { color: highlighted ? "#fff" : c.ink },
            ]}
          >
            Dein aktueller Plan
          </Text>
        </View>
      ) : tier.key === "free" ? (
        <View
          style={[
            styles.ctaButton,
            {
              backgroundColor: highlighted
                ? withAlpha("#fff", 0.15)
                : withAlpha(c.ink, 0.06),
            },
          ]}
        >
          <Text
            style={[
              styles.ctaText,
              { color: highlighted ? "#fff" : c.ink },
            ]}
          >
            Kostenlos starten
          </Text>
        </View>
      ) : (
        <View
          style={[
            styles.ctaButton,
            {
              backgroundColor: highlighted
                ? "#fff"
                : c.ink,
            },
          ]}
        >
          <Feather
            name="zap"
            size={16}
            color={highlighted ? c.ink : "#fff"}
          />
          <Text
            style={[
              styles.ctaText,
              { color: highlighted ? c.ink : "#fff" },
            ]}
          >
            Upgrade zu {tier.name}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

function FAQItem({ q, a }: { q: string; a: string }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        setOpen((v) => !v);
      }}
      style={[styles.faqItem, { borderColor: c.border }]}
    >
      <View style={styles.faqHeader}>
        <Text style={[styles.faqQ, { color: c.ink }]}>{q}</Text>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={16} color={c.secondary} />
      </View>
      {open && (
        <Text style={[styles.faqA, { color: c.secondary }]}>{a}</Text>
      )}
    </Pressable>
  );
}

export default function PricingScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { status } = useEntitlement();
  const currentTier = (status === "loading" ? "free" : status) as EntitlementTier;

  return (
    <>
      <Stack.Screen options={{ title: "Pläne & Preise" }} />
      <ScrollView
        style={{ backgroundColor: c.background }}
        contentContainerStyle={{
          padding: 20,
          paddingBottom: insets.bottom + 60,
          gap: 0,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={[styles.eyebrow, { color: c.tertiary }]}>
            DEIN PLAN
          </Text>
          <Text style={[styles.headline, { color: c.ink }]}>
            Der richtige Plan{"\n"}für dein Ziel.
          </Text>
          <Text style={[styles.subline, { color: c.secondary }]}>
            Alle Pläne beinhalten den Biological Score und die Basis-Insights.
            Jederzeit kündbar.
          </Text>
        </View>

        {/* Tier cards */}
        <View style={{ gap: 12, marginBottom: 32 }}>
          {TIERS.map((tier) => (
            <TierCard
              key={tier.key}
              tier={tier}
              isCurrentTier={currentTier === tier.key}
              onSelect={() => router.push("/membership" as any)}
            />
          ))}
        </View>

        {/* Add-ons */}
        <Text style={[styles.sectionTitle, { color: c.tertiary }]}>
          ADD-ONS
        </Text>
        <View style={{ gap: 10, marginBottom: 32 }}>
          {ADD_ONS.map((addon) => (
            <View
              key={addon.name}
              style={[
                styles.addonCard,
                { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
              ]}
            >
              <View
                style={[styles.addonIcon, { backgroundColor: withAlpha(c.ink, 0.07) }]}
              >
                <Feather name={addon.icon} size={18} color={c.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.addonNameRow}>
                  <Text style={[styles.addonName, { color: c.ink }]}>
                    {addon.name}
                  </Text>
                  <View style={[styles.addonPricePill, { borderColor: c.border }]}>
                    <Text style={[styles.addonPrice, { color: c.secondary }]}>
                      {addon.price}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.addonDesc, { color: c.secondary }]}>
                  {addon.desc}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* FAQ */}
        <Text style={[styles.sectionTitle, { color: c.tertiary }]}>
          HÄUFIGE FRAGEN
        </Text>
        <View style={{ gap: 0, marginBottom: 32 }}>
          {FAQS.map((faq) => (
            <FAQItem key={faq.q} q={faq.q} a={faq.a} />
          ))}
        </View>

        {/* Footer note */}
        <Text style={[styles.footer, { color: c.tertiary }]}>
          Alle Preise inkl. gesetzlicher MwSt. Sichere Zahlung über Stripe oder
          Apple/Google Pay. Deine Daten bleiben deine Daten — niemals verkauft.
        </Text>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    marginBottom: 28,
  },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  headline: {
    fontFamily: "Inter_700Bold",
    fontSize: 30,
    letterSpacing: -0.8,
    lineHeight: 36,
    marginBottom: 10,
  },
  subline: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
  },
  card: {
    padding: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    marginBottom: 14,
  },
  badgeText: {
    fontFamily: "Inter_700Bold",
    fontSize: 11,
    letterSpacing: 0.4,
  },
  tierHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  tierName: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    letterSpacing: -0.3,
  },
  tierTagline: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    marginTop: 1,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    marginBottom: 18,
  },
  price: {
    fontFamily: "Inter_700Bold",
    fontSize: 28,
    letterSpacing: -0.8,
  },
  priceNote: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
  },
  featureList: {
    gap: 10,
    marginBottom: 20,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  checkBox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  featureText: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
  },
  ctaButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
  },
  ctaText: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
  },
  sectionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
    marginBottom: 12,
  },
  addonCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  addonIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  addonNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  addonName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
  },
  addonPricePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  addonPrice: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
  addonDesc: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 19,
  },
  faqItem: {
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  faqHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  faqQ: {
    flex: 1,
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    lineHeight: 20,
    paddingRight: 12,
  },
  faqA: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
  },
  footer: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
});
