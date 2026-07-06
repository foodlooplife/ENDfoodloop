import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback, withAlpha } from "@/components/ui";
import { formatEuro } from "@/components/shop/parts";
import { useFoodLoop, shopBundles } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { demoProducts } from "@/lib/demoData";
import type { Product } from "@/lib/types";

const PILLAR_LABEL: Record<string, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

const TIER_LABEL: Record<string, string> = {
  free: "Kostenlos zugänglich",
  athlete: "Athlete",
  longevity: "Longevity",
};

export default function BundleDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { cart, addToCart } = useFoodLoop();

  const bundle = useMemo(
    () => shopBundles.find((b) => b.id === id),
    [id],
  );

  const bundleProducts = useMemo(
    () =>
      bundle
        ? bundle.productIds
            .map((pid: string) => demoProducts.find((p: Product) => p.id === pid))
            .filter(Boolean)
        : [],
    [bundle],
  );

  const allInCart = useMemo(
    () =>
      bundleProducts.every((p) =>
        p ? cart.some((l) => l.productId === p.id) : false,
      ),
    [bundleProducts, cart],
  );

  const savings = bundle
    ? bundle.originalPriceCents - bundle.bundlePriceCents
    : 0;
  const savingsPct = bundle
    ? Math.round((savings / bundle.originalPriceCents) * 100)
    : 0;

  const topPad = Platform.OS === "web" ? 20 : insets.top;
  const bottomPad = Platform.OS === "web" ? 40 : insets.bottom + 24;

  if (!bundle) {
    return (
      <View style={[{ flex: 1, backgroundColor: c.background }]}>
        <View style={[styles.topBar, { paddingTop: topPad + 8 }]}>
          <Pressable onPress={() => router.back()} hitSlop={10} style={styles.back}>
            <Feather name="chevron-left" size={22} color={c.ink} />
            <Text style={[styles.backTxt, { color: c.ink }]}>Zurück</Text>
          </Pressable>
        </View>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Text style={[{ color: c.secondary, fontFamily: "Inter_500Medium", fontSize: 15 }]}>
            Bundle nicht gefunden.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Back */}
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} hitSlop={10} style={styles.back}>
            <Feather name="chevron-left" size={22} color={c.ink} />
            <Text style={[styles.backTxt, { color: c.ink }]}>Shop</Text>
          </Pressable>
          {bundle.tierAccess !== "free" ? (
            <View style={[styles.tierChip, { borderColor: c.borderStrong }]}>
              <Feather name="lock" size={11} color={c.secondary} />
              <Text style={[styles.tierChipTxt, { color: c.secondary }]}>
                {TIER_LABEL[bundle.tierAccess ?? "free"]}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Hero */}
        <View
          style={[
            styles.hero,
            { backgroundColor: c.surfaceSunken, borderColor: c.border },
          ]}
        >
          {bundle.highlight ? (
            <View style={[styles.highlightBadge, { backgroundColor: c.ink }]}>
              <Text style={styles.highlightBadgeTxt}>{bundle.highlight}</Text>
            </View>
          ) : null}

          {/* Pillar pills */}
          <View style={styles.pillarRow}>
            {bundle.pillars.map((pk) => (
              <View
                key={pk}
                style={[styles.pillarPill, { borderColor: c.border, backgroundColor: c.surface }]}
              >
                <Text style={[styles.pillarPillTxt, { color: c.secondary }]}>
                  {PILLAR_LABEL[pk]}
                </Text>
              </View>
            ))}
          </View>

          <Text style={[styles.bundleName, { color: c.ink }]}>{bundle.name}</Text>
          <Text style={[styles.audience, { color: c.secondary }]}>
            {bundle.targetAudience}
          </Text>
          <Text style={[styles.description, { color: c.secondary }]}>
            {bundle.description}
          </Text>

          {/* Price block */}
          <View style={styles.priceRow}>
            <View>
              <Text style={[styles.originalPrice, { color: c.tertiary }]}>
                {formatEuro(bundle.originalPriceCents)}
              </Text>
              <Text style={[styles.bundlePrice, { color: c.ink }]}>
                {formatEuro(bundle.bundlePriceCents)}
              </Text>
            </View>
            <View style={[styles.savingsBox, { backgroundColor: c.ink }]}>
              <Text style={styles.savingsTxt}>Du sparst</Text>
              <Text style={styles.savingsAmount}>{formatEuro(savings)}</Text>
              <Text style={styles.savingsPct}>−{savingsPct} %</Text>
            </View>
          </View>
        </View>

        {/* Products */}
        <Text style={[styles.sectionLabel, { color: c.ink }]}>
          Enthaltene Produkte ({bundleProducts.length})
        </Text>
        <View
          style={[
            styles.productList,
            { backgroundColor: c.surface, borderColor: c.border },
          ]}
        >
          {bundleProducts.map((p, i) => {
            if (!p) return null;
            const inCart = cart.some((l) => l.productId === p.id);
            return (
              <View
                key={p.id}
                style={[
                  styles.productLine,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.prodName, { color: c.ink }]}>{p.name}</Text>
                  <Text style={[styles.prodBrand, { color: c.tertiary }]}>
                    {p.brand} · Evidence Tier {p.evidenceTier}
                  </Text>
                  <Text
                    numberOfLines={2}
                    style={[styles.prodReason, { color: c.secondary }]}
                  >
                    {p.reason}
                  </Text>
                </View>
                <View style={styles.prodRight}>
                  <Text style={[styles.prodPrice, { color: c.ink }]}>
                    {formatEuro(p.priceCents)}
                  </Text>
                  <Pressable
                    onPress={() => {
                      tapFeedback();
                      router.push(`/product/${p.id}`);
                    }}
                    hitSlop={8}
                    style={[styles.detailBtn, { borderColor: c.border }]}
                  >
                    <Feather name="info" size={13} color={c.secondary} />
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>

        {/* Legal notice */}
        <View
          style={[
            styles.legalNote,
            { backgroundColor: withAlpha(c.ink, 0.04), borderColor: c.border },
          ]}
        >
          <Feather name="shield" size={13} color={c.secondary} />
          <Text style={[styles.legalTxt, { color: c.secondary }]}>
            Kein medizinischer Rat. Supplements ersetzen keine ärztliche Behandlung.
            Evidence-Tiers basieren auf Studienlage, nicht Wirkversprechen.
          </Text>
        </View>
      </ScrollView>

      {/* Bottom CTA */}
      <View
        style={[
          styles.footer,
          {
            backgroundColor: c.background,
            borderColor: c.border,
            paddingBottom: bottomPad,
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.footerPrice, { color: c.ink }]}>
            {formatEuro(bundle.bundlePriceCents)}
          </Text>
          <Text style={[styles.footerSaving, { color: c.secondary }]}>
            statt {formatEuro(bundle.originalPriceCents)}
          </Text>
        </View>
        <Pressable
          onPress={() => {
            tapFeedback();
            if (!allInCart) {
              bundleProducts.forEach((p) => {
                if (p && !cart.some((l) => l.productId === p.id)) {
                  addToCart(p.id);
                }
              });
            }
            router.push("/(tabs)/shop");
          }}
          style={({ pressed }) => [
            styles.cta,
            { backgroundColor: allInCart ? c.surfaceSunken : c.ink },
            pressed && { opacity: 0.88, transform: [{ scale: 0.98 }] },
          ]}
        >
          <Feather
            name={allInCart ? "shopping-bag" : "plus-circle"}
            size={17}
            color={allInCart ? c.secondary : "#fff"}
          />
          <Text
            style={[
              styles.ctaTxt,
              { color: allInCart ? c.secondary : "#fff" },
            ]}
          >
            {allInCart ? "Im Warenkorb" : "Bundle in Warenkorb"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  back: { flexDirection: "row", alignItems: "center", gap: 2, marginLeft: -6 },
  backTxt: { fontFamily: "Inter_500Medium", fontSize: 16 },
  tierChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tierChipTxt: { fontFamily: "Inter_500Medium", fontSize: 12 },
  hero: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    marginBottom: 24,
  },
  highlightBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 12,
  },
  highlightBadgeTxt: {
    fontFamily: "Inter_700Bold",
    fontSize: 11,
    color: "#fff",
    letterSpacing: 0.3,
  },
  pillarRow: { flexDirection: "row", gap: 6, marginBottom: 12, flexWrap: "wrap" },
  pillarPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillarPillTxt: { fontFamily: "Inter_500Medium", fontSize: 12 },
  bundleName: { fontFamily: "Inter_700Bold", fontSize: 24, letterSpacing: -0.4 },
  audience: { fontFamily: "Inter_500Medium", fontSize: 13, marginTop: 3 },
  description: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 10,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 18,
  },
  originalPrice: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    textDecorationLine: "line-through",
  },
  bundlePrice: {
    fontFamily: "Inter_700Bold",
    fontSize: 28,
    letterSpacing: -0.4,
    fontVariant: ["tabular-nums"],
  },
  savingsBox: {
    alignItems: "center",
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  savingsTxt: { fontFamily: "Inter_500Medium", fontSize: 10, color: "#fff", opacity: 0.7 },
  savingsAmount: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    color: "#fff",
    fontVariant: ["tabular-nums"],
  },
  savingsPct: {
    fontFamily: "Inter_700Bold",
    fontSize: 12,
    color: "#fff",
    opacity: 0.8,
  },
  sectionLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 17,
    letterSpacing: -0.2,
    marginBottom: 10,
  },
  productList: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
  },
  productLine: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 14,
  },
  prodName: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  prodBrand: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 2 },
  prodReason: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  prodRight: { alignItems: "flex-end", gap: 6 },
  prodPrice: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
  detailBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  legalNote: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
  },
  legalTxt: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 18,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingTop: 14,
    paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerPrice: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    fontVariant: ["tabular-nums"],
  },
  footerSaving: { fontFamily: "Inter_400Regular", fontSize: 12 },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 15,
    paddingHorizontal: 22,
    borderRadius: 18,
  },
  ctaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
});
