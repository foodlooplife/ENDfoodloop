import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CartSheet } from "@/components/shop/CartSheet";
import {
  EvidenceBadge,
  FreeAltCard,
  PillarChip,
  formatEuro,
} from "@/components/shop/parts";
import { withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { PILLAR_META } from "@/lib/scoreEngine";
import { getProduct } from "@/lib/shopServices";

function Block({
  icon,
  title,
  children,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  children: React.ReactNode;
}) {
  const c = useColors();
  return (
    <View style={[styles.block, { borderColor: c.border }]}>
      <View style={styles.blockHead}>
        <Feather name={icon} size={14} color={c.secondary} />
        <Text style={[styles.blockTitle, { color: c.ink }]}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

export default function ProductScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    cart,
    addToCart,
    dismissProduct,
    shopRecommendations,
  } = useFoodLoop();
  const [cartOpen, setCartOpen] = useState(false);

  const product = useMemo(() => getProduct(id ?? ""), [id]);
  const rec = useMemo(
    () => shopRecommendations.find((r) => r.product.id === id),
    [shopRecommendations, id],
  );
  const inCart = cart.some((l) => l.productId === id);
  const cartCount = cart.reduce((s, l) => s + l.qty, 0);

  const topPad = Platform.OS === "web" ? 20 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  if (!product) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: c.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ color: c.secondary }}>Produkt nicht gefunden.</Text>
      </View>
    );
  }

  const disabled = product.placeholder || !product.active;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 110,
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
          >
            <Feather name="shopping-bag" size={18} color={c.ink} />
            {cartCount > 0 ? (
              <View style={[styles.badge, { backgroundColor: c.ink }]}>
                <Text style={styles.badgeTxt}>{cartCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <View style={[styles.hero, { backgroundColor: c.surfaceSunken }]}>
          <Feather
            name={PILLAR_META[product.pillar].icon as any}
            size={40}
            color={disabled ? c.tertiary : c.ink}
          />
          {disabled ? (
            <View style={[styles.soonPill, { backgroundColor: c.ink }]}>
              <Text style={styles.soonTxt}>Kommt später</Text>
            </View>
          ) : null}
        </View>

        <Text style={[styles.brand, { color: c.tertiary }]}>
          {product.brand}
          {product.partner ? ` · Partner: ${product.partner}` : ""}
        </Text>
        <Text style={[styles.name, { color: c.ink }]}>{product.name}</Text>

        <View style={styles.tagRow}>
          {product.pillarTags.map((pk) => (
            <PillarChip key={pk} pillar={pk} />
          ))}
          <EvidenceBadge tier={product.evidenceTier} />
        </View>

        {!disabled ? (
          <Text style={[styles.price, { color: c.ink }]}>
            {formatEuro(product.priceCents)}
          </Text>
        ) : null}

        <Text style={[styles.blurb, { color: c.secondary }]}>
          {product.reason}
        </Text>

        {rec ? (
          <>
            <View
              style={[
                styles.trigger,
                { backgroundColor: withAlpha(c.ink, 0.04) },
              ]}
            >
              <Feather name="target" size={14} color={c.ink} />
              <Text style={[styles.triggerTxt, { color: c.ink }]}>
                Ausgelöst durch {rec.triggerLabel} ·{" "}
                {rec.optional ? "optional" : "empfohlen"} · Konfidenz{" "}
                {Math.round(rec.confidence * 100)} %
              </Text>
            </View>
            <Pressable
              onPress={() =>
                router.push(`/coach?productId=${product.id}` as never)
              }
              style={({ pressed }) => [
                styles.askCoach,
                { borderColor: c.border },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Feather name="zap" size={15} color={c.ink} />
              <Text style={[styles.askCoachTxt, { color: c.ink }]}>
                Coach fragen: warum dieses Produkt?
              </Text>
              <Feather name="arrow-up-right" size={15} color={c.tertiary} />
            </Pressable>
          </>
        ) : null}

        {/* Free alternative — always shown */}
        <View style={{ marginTop: 16 }}>
          <FreeAltCard
            title={product.freeAlternative.title}
            detail={product.freeAlternative.detail}
            onPress={
              product.freeAlternative.route
                ? () => router.push(product.freeAlternative.route as never)
                : undefined
            }
          />
        </View>

        <View style={{ height: 8 }} />
        <Block icon="info" title="Anwendung">
          <Text style={[styles.body, { color: c.secondary }]}>
            {product.usageInstructions}
          </Text>
        </Block>
        <Block icon="eye" title="Was du beobachten solltest">
          <Text style={[styles.body, { color: c.secondary }]}>
            {product.observe}
          </Text>
        </Block>
        {product.safetyNotes ? (
          <Block icon="shield" title="Sicherheit">
            <Text style={[styles.body, { color: c.secondary }]}>
              {product.safetyNotes}
            </Text>
          </Block>
        ) : null}
        <Block icon="lock" title="Datenschutz & Partner-Transparenz">
          <Text style={[styles.body, { color: c.secondary }]}>
            {product.requiresConsent
              ? "Dieses Produkt nutzt einen Partner. Es werden keine Gesundheitsdaten ohne dein separates Opt-in geteilt."
              : "Lokale Empfehlung ohne Datenweitergabe. Arbeitgeber/Corporate sehen keine individuellen Käufe."}
          </Text>
        </Block>

        <Pressable
          onPress={() => {
            const similar = shopRecommendations.filter(
              (r) => r.pillar === product.pillar,
            );
            (similar.length
              ? similar.map((r) => r.product.id)
              : [product.id]
            ).forEach((pid) => dismissProduct(pid));
            router.back();
          }}
          style={[styles.hideSimilar, { borderColor: c.border }]}
        >
          <Feather name="slash" size={14} color={c.secondary} />
          <Text style={[styles.hideSimilarTxt, { color: c.secondary }]}>
            Ähnliche Empfehlungen ausblenden
          </Text>
        </Pressable>

        <Text style={[styles.disclaimer, { color: c.tertiary }]}>
          Kein medizinischer Rat. Ein Kauf allein verbessert den Score nicht —
          Nutzung und Ergebnis zählen.
        </Text>
      </ScrollView>

      {/* Sticky action bar */}
      <View
        style={[
          styles.actionBar,
          {
            backgroundColor: c.surface,
            borderTopColor: c.border,
            paddingBottom: bottomPad + 12,
          },
        ]}
      >
        <Pressable
          onPress={() => {
            dismissProduct(product.id);
            router.back();
          }}
          style={[styles.notRelevant, { borderColor: c.border }]}
        >
          <Feather name="eye-off" size={16} color={c.secondary} />
          <Text style={[styles.notRelevantTxt, { color: c.secondary }]}>
            Nicht relevant
          </Text>
        </Pressable>
        <Pressable
          disabled={disabled}
          onPress={() => addToCart(product.id)}
          style={({ pressed }) => [
            styles.addBtn,
            {
              backgroundColor: disabled
                ? c.surfaceSunken
                : inCart
                  ? c.surfaceSunken
                  : c.ink,
            },
            pressed && !disabled && { opacity: 0.9 },
          ]}
        >
          <Feather
            name={inCart ? "check" : "shopping-bag"}
            size={17}
            color={disabled || inCart ? c.secondary : "#fff"}
          />
          <Text
            style={[
              styles.addTxt,
              { color: disabled || inCart ? c.secondary : "#fff" },
            ]}
          >
            {disabled
              ? "Bald verfügbar"
              : inCart
                ? "Im Warenkorb"
                : "In den Warenkorb"}
          </Text>
        </Pressable>
      </View>

      <CartSheet visible={cartOpen} onClose={() => setCartOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  back: { flexDirection: "row", alignItems: "center", gap: 2, marginLeft: -6 },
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
  hero: {
    height: 170,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  soonPill: {
    position: "absolute",
    bottom: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  soonTxt: { fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#fff" },
  brand: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    marginTop: 16,
    letterSpacing: 0.3,
  },
  name: {
    fontFamily: "Inter_700Bold",
    fontSize: 24,
    letterSpacing: -0.5,
    marginTop: 4,
  },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 12 },
  price: { fontFamily: "Inter_700Bold", fontSize: 22, marginTop: 14 },
  blurb: {
    fontFamily: "Inter_400Regular",
    fontSize: 14.5,
    lineHeight: 22,
    marginTop: 12,
  },
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 14,
    marginTop: 14,
  },
  triggerTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13, flex: 1 },
  askCoach: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 10,
  },
  askCoachTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13.5, flex: 1 },
  block: {
    paddingVertical: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  blockHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  blockTitle: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  body: {
    fontFamily: "Inter_400Regular",
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 8,
  },
  hideSimilar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 18,
  },
  hideSimilarTxt: { fontFamily: "Inter_500Medium", fontSize: 13 },
  disclaimer: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    textAlign: "center",
    marginTop: 14,
    lineHeight: 16,
  },
  actionBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  notRelevant: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  notRelevantTxt: { fontFamily: "Inter_500Medium", fontSize: 13 },
  addBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 18,
  },
  addTxt: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
});
