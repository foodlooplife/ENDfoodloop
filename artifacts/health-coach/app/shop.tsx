import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CartSheet } from "@/components/shop/CartSheet";
import { LoopViz } from "@/components/shop/LoopViz";
import {
  ProductRow,
  RecommendationCard,
  formatEuro,
} from "@/components/shop/parts";
import { SectionHeader, withAlpha } from "@/components/ui";
import {
  demoProducts,
  shopBundles,
  useFoodLoop,
} from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { shopPersonalizationConsentGranted } from "@/lib/consentGates";
import { getActiveRefillReminders, RefillReminder } from "@/lib/refillEngine";
import {
  PillarKey,
  PRODUCT_CATEGORIES,
  ProductCategory,
  ProductTierAccess,
} from "@/lib/types";

const CATEGORY_LABEL: Record<ProductCategory, string> = {
  fuel: "Fuel",
  move: "Move",
  recover: "Recover",
  mind: "Mind",
  programs: "Programme",
  hardware: "Hardware",
};

const CATEGORY_ICON: Record<
  ProductCategory,
  React.ComponentProps<typeof Feather>["name"]
> = {
  fuel: "coffee",
  move: "activity",
  recover: "moon",
  mind: "wind",
  programs: "layers",
  hardware: "cpu",
};

const TIER_LABEL: Record<ProductTierAccess, string> = {
  free: "Kostenlos",
  athlete: "Athlete",
  longevity: "Longevity",
};

export default function ShopScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const {
    cart,
    addToCart,
    dismissProduct,
    shopRecommendations,
    score,
    purchases,
    consents,
    today,
  } = useFoodLoop();
  const [cartOpen, setCartOpen] = useState(false);
  const [activeCat, setActiveCat] = useState<ProductCategory | "all">("all");
  const [activeTab, setActiveTab] = useState<"recs" | "bundles" | "catalog">("recs");

  const cartCount = useMemo(
    () => cart.reduce((s, l) => s + l.qty, 0),
    [cart],
  );
  const inCart = (id: string) => cart.some((l) => l.productId === id);

  const topRecs = shopRecommendations.slice(0, 3);
  const personalized = shopPersonalizationConsentGranted(consents);

  const weakScore = useMemo(
    () =>
      Math.min(
        ...(["recover", "move", "fuel", "mind"] as PillarKey[]).map(
          (k) => score.pillars[k].score,
        ),
      ),
    [score],
  );

  const catProducts = useMemo(() => {
    const list = demoProducts.filter((p) =>
      activeCat === "all" ? true : p.category === activeCat,
    );
    return [...list].sort((a, b) => {
      if (a.placeholder !== b.placeholder) return a.placeholder ? 1 : -1;
      return score.pillars[a.pillar].score - score.pillars[b.pillar].score;
    });
  }, [activeCat, score]);

  const refillReminders = useMemo(
    () => getActiveRefillReminders({ purchases, products: demoProducts, todayDate: today.date }),
    [purchases, today.date],
  );

  const topPad = Platform.OS === "web" ? 20 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 80,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Top bar */}
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            style={styles.back}
          >
            <Feather name="chevron-left" size={22} color={c.ink} />
            <Text style={[styles.backTxt, { color: c.ink }]}>Zurück</Text>
          </Pressable>
          <Pressable
            onPress={() => setCartOpen(true)}
            hitSlop={10}
            style={[styles.cartBtn, { borderColor: c.border }]}
            accessibilityRole="button"
            accessibilityLabel={cartCount > 0 ? `Warenkorb, ${cartCount} Artikel` : "Warenkorb öffnen"}
          >
            <Feather name="shopping-bag" size={18} color={c.ink} />
            {cartCount > 0 ? (
              <View style={[styles.badge, { backgroundColor: c.ink }]}>
                <Text style={styles.badgeTxt}>{cartCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <Text style={[styles.title, { color: c.ink }]}>Shop</Text>
        <Text style={[styles.subtitle, { color: c.secondary }]}>
          Jede Empfehlung leitet sich aus deinem Biological Score ab — mit Grund,
          kostenloser Alternative und echtem Feedback-Loop.
        </Text>

        {/* Consent notice for personalization */}
        {!personalized ? (
          <Pressable
            onPress={() => router.push("/(tabs)/profile")}
            style={[
              styles.consentBanner,
              { backgroundColor: c.surfaceSunken, borderColor: c.border },
            ]}
          >
            <Feather name="shield" size={14} color={c.secondary} />
            <Text style={[styles.consentTxt, { color: c.secondary }]}>
              Shop-Personalisierung (K) ist deaktiviert — du siehst generische Empfehlungen.
            </Text>
            <Feather name="chevron-right" size={14} color={c.tertiary} />
          </Pressable>
        ) : null}

        {/* Refill reminders */}
        {refillReminders.length > 0 ? (
          <>
            <View style={{ height: 20 }} />
            <SectionHeader title="Vorrat prüfen" />
            {refillReminders.map((r) => (
              <Pressable
                key={r.product.id}
                onPress={() => addToCart(r.product.id)}
                style={[
                  styles.refillCard,
                  { backgroundColor: c.surface, borderColor: c.border },
                ]}
              >
                <Feather name="refresh-cw" size={16} color={c.secondary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.refillName, { color: c.ink }]}>{r.product.name}</Text>
                  <Text style={[styles.refillSub, { color: c.tertiary }]}>
                    {r.daysOverdue > 0
                      ? `${r.daysOverdue} Tage überfällig`
                      : "Fällig heute — jetzt nachbestellen"}
                    {" · "}{formatEuro(r.product.priceCents)}
                  </Text>
                </View>
                <View style={[styles.refillBtn, { backgroundColor: c.ink }]}>
                  <Text style={styles.refillBtnTxt}>+ Warenkorb</Text>
                </View>
              </Pressable>
            ))}
          </>
        ) : null}

        {/* Tab switcher */}
        <View style={{ height: 22 }} />
        <View style={[styles.tabs, { backgroundColor: c.surface, borderColor: c.border }]}>
          {(["recs", "bundles", "catalog"] as const).map((tab) => {
            const active = activeTab === tab;
            const label = tab === "recs" ? "Empfohlen" : tab === "bundles" ? "Bundles" : "Katalog";
            return (
              <Pressable
                key={tab}
                onPress={() => setActiveTab(tab)}
                style={[
                  styles.tab,
                  { backgroundColor: active ? c.ink : "transparent" },
                ]}
              >
                <Text style={[styles.tabTxt, { color: active ? "#fff" : c.secondary }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Tab: Recommendations */}
        {activeTab === "recs" ? (
          <>
            {topRecs.length > 0 ? (
              <View style={{ gap: 14, marginTop: 16 }}>
                {topRecs.map((rec) => (
                  <Animated.View key={rec.id} entering={FadeIn.duration(260)}>
                    <RecommendationCard
                      rec={rec}
                      inCart={inCart(rec.product.id)}
                      onAdd={() => addToCart(rec.product.id)}
                      onDismiss={() => dismissProduct(rec.product.id)}
                      onOpen={() => router.push(`/product/${rec.product.id}`)}
                      onFreeAlt={
                        rec.product.freeAlternative.route
                          ? () =>
                              router.push(
                                rec.product.freeAlternative.route as never,
                              )
                          : undefined
                      }
                    />
                  </Animated.View>
                ))}
              </View>
            ) : (
              <View
                style={[
                  styles.noReco,
                  { backgroundColor: c.surface, borderColor: c.border },
                ]}
              >
                <Feather name="shield" size={18} color={c.secondary} />
                <Text style={[styles.noRecoTxt, { color: c.secondary }]}>
                  Aktuell keine Empfehlung — deine Datenqualität ist zu niedrig oder
                  alle Säulen sind stabil. Wir empfehlen nur, wenn es wirklich passt.
                </Text>
              </View>
            )}

            {/* Feedback-loop viz */}
            <View
              style={[
                styles.loopCard,
                { backgroundColor: c.surface, borderColor: c.border },
              ]}
            >
              <Text style={[styles.loopTitle, { color: c.ink }]}>
                So schließt sich der Loop
              </Text>
              <Text style={[styles.loopSub, { color: c.tertiary }]}>
                Ein Kauf allein bewegt den Score nicht — Nutzung und Ergebnis zählen.
              </Text>
              <View style={{ height: 14 }} />
              <LoopViz />
            </View>
          </>
        ) : null}

        {/* Tab: Bundles */}
        {activeTab === "bundles" ? (
          <View style={{ gap: 14, marginTop: 16 }}>
            {shopBundles.map((b) => {
              const savings = b.originalPriceCents - b.bundlePriceCents;
              const savingsPct = Math.round((savings / b.originalPriceCents) * 100);
              const locked = b.tierAccess !== "free";
              return (
                <Pressable
                  key={b.id}
                  onPress={() => router.push(`/bundle/${b.id}`)}
                  style={({ pressed }) => [
                    styles.bundleCard,
                    { backgroundColor: c.surface, borderColor: c.border },
                    pressed && { opacity: 0.88 },
                  ]}
                >
                  {b.highlight ? (
                    <View style={[styles.bundleHighlight, { backgroundColor: c.ink }]}>
                      <Text style={styles.bundleHighlightTxt}>{b.highlight}</Text>
                    </View>
                  ) : null}

                  {/* Tier lock */}
                  {locked ? (
                    <View
                      style={[
                        styles.tierBadge,
                        { backgroundColor: c.surfaceSunken, borderColor: c.border },
                      ]}
                    >
                      <Feather name="lock" size={11} color={c.secondary} />
                      <Text style={[styles.tierBadgeTxt, { color: c.secondary }]}>
                        {TIER_LABEL[b.tierAccess ?? "free"]}
                      </Text>
                    </View>
                  ) : null}

                  <Text style={[styles.bundleName, { color: locked ? c.secondary : c.ink }]}>
                    {b.name}
                  </Text>
                  <Text style={[styles.bundleAudience, { color: c.tertiary }]}>
                    {b.targetAudience}
                  </Text>
                  <Text
                    numberOfLines={2}
                    style={[styles.bundleDesc, { color: c.secondary }]}
                  >
                    {b.description}
                  </Text>

                  {/* Pillar pills */}
                  <View style={styles.bundlePillars}>
                    {b.pillars.map((pk) => (
                      <View
                        key={pk}
                        style={[
                          styles.pillarPill,
                          { borderColor: c.border, backgroundColor: c.surfaceSunken },
                        ]}
                      >
                        <Text style={[styles.pillarPillTxt, { color: c.secondary }]}>
                          {pk.charAt(0).toUpperCase() + pk.slice(1)}
                        </Text>
                      </View>
                    ))}
                    <Text style={[styles.bundleCount, { color: c.tertiary }]}>
                      {b.productIds.length} Produkte
                    </Text>
                  </View>

                  <View style={[styles.bundlePriceRow, { borderColor: c.border }]}>
                    <View>
                      <Text style={[styles.originalPrice, { color: c.tertiary }]}>
                        {formatEuro(b.originalPriceCents)}
                      </Text>
                      <Text style={[styles.bundlePrice, { color: locked ? c.secondary : c.ink }]}>
                        {formatEuro(b.bundlePriceCents)}
                      </Text>
                    </View>
                    <View style={styles.savingsRow}>
                      <View style={[styles.savingsBadge, { backgroundColor: withAlpha(c.ink, 0.08) }]}>
                        <Text style={[styles.savingsBadgeTxt, { color: c.ink }]}>
                          − {savingsPct} %
                        </Text>
                      </View>
                      <Text style={[styles.savingsAmt, { color: c.secondary }]}>
                        Du sparst {formatEuro(savings)}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Tab: Catalog */}
        {activeTab === "catalog" ? (
          <>
            {/* Category filter */}
            <View style={{ height: 16 }} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
            >
              {(["all", ...PRODUCT_CATEGORIES] as const).map((cat) => {
                const active = activeCat === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setActiveCat(cat)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? c.ink : c.surface,
                        borderColor: active ? c.ink : c.border,
                      },
                    ]}
                  >
                    {cat !== "all" ? (
                      <Feather
                        name={CATEGORY_ICON[cat]}
                        size={13}
                        color={active ? "#fff" : c.secondary}
                      />
                    ) : null}
                    <Text
                      style={[
                        styles.chipTxt,
                        { color: active ? "#fff" : c.secondary },
                      ]}
                    >
                      {cat === "all" ? "Alle" : CATEGORY_LABEL[cat]}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View
              style={[
                styles.listCard,
                { backgroundColor: c.surface, borderColor: c.border },
              ]}
            >
              {catProducts.map((p, i) => (
                <View
                  key={p.id}
                  style={
                    i > 0
                      ? {
                          borderTopWidth: StyleSheet.hairlineWidth,
                          borderTopColor: c.border,
                        }
                      : undefined
                  }
                >
                  {/* Tier lock badge on row */}
                  {p.tierAccess && p.tierAccess !== "free" ? (
                    <View style={[styles.rowTierBadge, { backgroundColor: c.surfaceSunken }]}>
                      <Feather name="lock" size={10} color={c.tertiary} />
                      <Text style={[styles.rowTierTxt, { color: c.tertiary }]}>
                        {TIER_LABEL[p.tierAccess ?? "free"]}
                      </Text>
                    </View>
                  ) : null}
                  <ProductRow
                    product={p}
                    weakScore={weakScore}
                    inCart={inCart(p.id)}
                    onOpen={() => router.push(`/product/${p.id}`)}
                    onAdd={() => addToCart(p.id)}
                  />
                </View>
              ))}
            </View>
          </>
        ) : null}

        <Text style={[styles.disclaimer, { color: c.tertiary }]}>
          Empfehlungen sind kein medizinischer Rat. Evidence-Tiers zeigen die
          Studienlage; Hardware/Tests folgen später.
        </Text>
      </ScrollView>

      <CartSheet visible={cartOpen} onClose={() => setCartOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginLeft: -6,
  },
  backTxt: { fontFamily: "Inter_500Medium", fontSize: 16 },
  cartBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 999,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeTxt: { fontFamily: "Inter_700Bold", fontSize: 11, color: "#fff" },
  title: { fontFamily: "Inter_700Bold", fontSize: 32, letterSpacing: -0.6 },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 14.5,
    marginTop: 6,
    lineHeight: 21,
  },
  consentBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 14,
  },
  consentTxt: { fontFamily: "Inter_500Medium", fontSize: 12.5, flex: 1, lineHeight: 17 },
  refillCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },
  refillName: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  refillSub: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 2 },
  refillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  refillBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#fff" },
  tabs: {
    flexDirection: "row",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 9,
    borderRadius: 12,
  },
  tabTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13.5 },
  noReco: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    marginTop: 16,
    padding: 16,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  noRecoTxt: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    lineHeight: 19,
  },
  loopCard: {
    marginTop: 18,
    padding: 18,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
  },
  loopTitle: { fontFamily: "Inter_700Bold", fontSize: 16 },
  loopSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    marginTop: 4,
    lineHeight: 18,
  },
  bundleCard: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 6,
  },
  bundleHighlight: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 6,
  },
  bundleHighlightTxt: {
    fontFamily: "Inter_700Bold",
    fontSize: 11,
    color: "#fff",
    letterSpacing: 0.3,
  },
  tierBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 6,
  },
  tierBadgeTxt: { fontFamily: "Inter_500Medium", fontSize: 11 },
  bundleName: { fontFamily: "Inter_700Bold", fontSize: 18, letterSpacing: -0.3 },
  bundleAudience: { fontFamily: "Inter_500Medium", fontSize: 12.5 },
  bundleDesc: { fontFamily: "Inter_400Regular", fontSize: 13.5, lineHeight: 20 },
  bundlePillars: { flexDirection: "row", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 4 },
  pillarPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillarPillTxt: { fontFamily: "Inter_500Medium", fontSize: 11 },
  bundleCount: { fontFamily: "Inter_400Regular", fontSize: 12, marginLeft: 2 },
  bundlePriceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  originalPrice: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    textDecorationLine: "line-through",
  },
  bundlePrice: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    letterSpacing: -0.3,
    fontVariant: ["tabular-nums"],
  },
  savingsRow: { alignItems: "flex-end", gap: 4 },
  savingsBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  savingsBadgeTxt: { fontFamily: "Inter_700Bold", fontSize: 12 },
  savingsAmt: { fontFamily: "Inter_400Regular", fontSize: 11 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13.5 },
  listCard: {
    marginTop: 12,
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rowTierBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    alignSelf: "flex-start",
    marginLeft: 14,
    marginTop: 10,
  },
  rowTierTxt: { fontFamily: "Inter_500Medium", fontSize: 10 },
  disclaimer: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    textAlign: "center",
    marginTop: 16,
    lineHeight: 16,
  },
});
