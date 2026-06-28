import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge, tapFeedback } from "@/components/ui";
import { demoProducts, useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";

export default function ShopScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { cart, addToCart, score } = useFoodLoop();

  const topPad = Platform.OS === "web" ? 20 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  const ranked = [...demoProducts].sort(
    (a, b) => score.pillars[a.pillar].score - score.pillars[b.pillar].score,
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 60,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.back}>
          <Feather name="chevron-left" size={22} color={c.ink} />
          <Text style={[styles.backTxt, { color: c.ink }]}>Zurück</Text>
        </Pressable>

        <Text style={[styles.title, { color: c.ink }]}>Shop</Text>
        <Text style={[styles.subtitle, { color: c.tertiary }]}>
          Produkte, priorisiert nach deinem schwächsten Pillar
        </Text>

        <View style={{ gap: 14, marginTop: 18 }}>
          {ranked.map((p) => {
            const inCart = cart.includes(p.id);
            return (
              <View
                key={p.id}
                style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}
              >
                <View style={styles.cardTop}>
                  <View style={[styles.thumb, { backgroundColor: c.surfaceSunken }]}>
                    <Feather name={PILLAR_META[p.pillar].icon as any} size={20} color={c.ink} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>
                      {p.name}
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 1 }}>
                      {p.category}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink }}>
                    €{p.price.toFixed(2).replace(".", ",")}
                  </Text>
                </View>

                <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                  <Badge label={`Evidenz: ${p.evidenceTier}`} color={c.secondary} />
                  <Badge label={PILLAR_META[p.pillar].label} color={c.ink} />
                </View>

                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 12, lineHeight: 19 }}>
                  {p.reason}
                </Text>

                <Pressable
                  onPress={() => {
                    tapFeedback();
                    addToCart(p.id);
                  }}
                  style={[styles.cta, { backgroundColor: inCart ? c.surfaceSunken : c.ink }]}
                >
                  <Feather
                    name={inCart ? "check" : "shopping-bag"}
                    size={16}
                    color={inCart ? c.secondary : "#fff"}
                  />
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: inCart ? c.secondary : "#fff" }}>
                    {inCart ? "Im Warenkorb" : "Hinzufügen"}
                  </Text>
                </Pressable>
              </View>
            );
          })}
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 4, lineHeight: 16 }}>
            Empfehlungen sind kein medizinischer Rat. Evidenz-Tiers zeigen die Studienlage.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 2, marginBottom: 16, marginLeft: -6 },
  backTxt: { fontFamily: "Inter_500Medium", fontSize: 16 },
  title: { fontFamily: "Inter_700Bold", fontSize: 30, letterSpacing: -0.6 },
  subtitle: { fontFamily: "Inter_400Regular", fontSize: 15, marginTop: 4 },
  card: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  thumb: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 16,
  },
});
