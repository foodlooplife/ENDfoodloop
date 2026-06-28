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
import { demoProducts, useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  PillarKey,
  PRODUCT_CATEGORIES,
  ProductCategory,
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

export default function ShopScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const {
    cart,
    addToCart,
    dismissProduct,
    shopRecommendations,
    score,
  } = useFoodLoop();
  const [cartOpen, setCartOpen] = useState(false);
  const [activeCat, setActiveCat] = useState<ProductCategory | "all">("all");

  const cartCount = useMemo(
    () => cart.reduce((s, l) => s + l.qty, 0),
    [cart],
  );
  const inCart = (id: string) => cart.some((l) => l.productId === id);

  const topRecs = shopRecommendations.slice(0, 3);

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

        {topRecs.length > 0 ? (
          <>
            <View style={{ height: 22 }} />
            <SectionHeader title="Aus deinem Score empfohlen" />
            <View style={{ gap: 14 }}>
              {topRecs.map((rec) => (
                <Animated.View key={rec.id} entering={FadeIn.duration(260)}>
                  <RecommendationCard
                    rec={rec}
                    inCart={inCart(rec.product.id)}
                    onAdd={() => addToCart(rec.product.id)}
                    onDismiss={() => dismissProduct(rec.product.id)}
                    onOpen={() =>
                      router.push(`/product/${rec.product.id}`)
                    }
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
          </>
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

        {/* Category filter */}
        <View style={{ height: 24 }} />
        <SectionHeader title="Katalog" />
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
  noReco: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    marginTop: 20,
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
  disclaimer: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    textAlign: "center",
    marginTop: 16,
    lineHeight: 16,
  },
});
