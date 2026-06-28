import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback, withAlpha } from "@/components/ui";
import { formatEuro } from "@/components/shop/parts";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { getProduct } from "@/lib/shopServices";

export function CartSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const {
    cart,
    setCartQty,
    removeFromCart,
    walletAvailableCents,
    checkout,
  } = useFoodLoop();
  const [useCredit, setUseCredit] = useState(true);

  const lines = useMemo(
    () =>
      cart
        .map((l) => ({ line: l, product: getProduct(l.productId) }))
        .filter((x) => x.product),
    [cart],
  );

  const subtotal = useMemo(
    () =>
      lines.reduce(
        (s, x) => s + (x.product ? x.product.priceCents * x.line.qty : 0),
        0,
      ),
    [lines],
  );
  const creditApplied = useCredit
    ? Math.min(walletAvailableCents, subtotal)
    : 0;
  const total = subtotal - creditApplied;

  const onConfirm = () => {
    tapFeedback();
    const purchases = checkout(useCredit);
    onClose();
    if (purchases.length) {
      router.push({
        pathname: "/purchase-success",
        params: { ids: purchases.map((p) => p.id).join(",") },
      });
    }
  };

  const bottomPad = Platform.OS === "web" ? 24 : insets.bottom + 12;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <Animated.View
        entering={FadeIn.duration(180)}
        exiting={FadeOut.duration(180)}
        style={styles.backdrop}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Warenkorb schließen" accessibilityRole="button" />
        <Animated.View
          entering={SlideInDown.springify().damping(20).stiffness(180)}
          exiting={SlideOutDown.duration(220)}
          style={[
            styles.sheet,
            { backgroundColor: c.background, paddingBottom: bottomPad },
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: c.borderStrong }]} />
          <View style={styles.head}>
            <Text style={[styles.title, { color: c.ink }]}>Warenkorb</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Warenkorb schließen">
              <Feather name="x" size={22} color={c.secondary} />
            </Pressable>
          </View>

          {lines.length === 0 ? (
            <View style={styles.empty}>
              <Feather name="shopping-bag" size={28} color={c.tertiary} />
              <Text style={[styles.emptyTxt, { color: c.tertiary }]}>
                Dein Warenkorb ist leer.
              </Text>
            </View>
          ) : (
            <ScrollView
              style={{ maxHeight: 320 }}
              showsVerticalScrollIndicator={false}
            >
              {lines.map(({ line, product }) =>
                product ? (
                  <View
                    key={line.productId}
                    style={[styles.line, { borderColor: c.border }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.lineName, { color: c.ink }]}>
                        {product.name}
                      </Text>
                      <Text style={[styles.lineBrand, { color: c.tertiary }]}>
                        {product.brand} · {formatEuro(product.priceCents)}
                      </Text>
                    </View>
                    <View style={styles.qty}>
                      <Pressable
                        onPress={() => {
                          tapFeedback();
                          setCartQty(line.productId, line.qty - 1);
                        }}
                        hitSlop={8}
                        style={[styles.qtyBtn, { borderColor: c.border }]}
                        accessibilityRole="button"
                        accessibilityLabel={line.qty <= 1 ? "Artikel entfernen" : "Menge verringern"}
                      >
                        <Feather
                          name={line.qty <= 1 ? "trash-2" : "minus"}
                          size={13}
                          color={c.secondary}
                        />
                      </Pressable>
                      <Text style={[styles.qtyTxt, { color: c.ink }]}>
                        {line.qty}
                      </Text>
                      <Pressable
                        onPress={() => {
                          tapFeedback();
                          setCartQty(line.productId, line.qty + 1);
                        }}
                        hitSlop={8}
                        style={[styles.qtyBtn, { borderColor: c.border }]}
                        accessibilityRole="button"
                        accessibilityLabel="Menge erhöhen"
                      >
                        <Feather name="plus" size={13} color={c.secondary} />
                      </Pressable>
                    </View>
                  </View>
                ) : null,
              )}
            </ScrollView>
          )}

          {lines.length > 0 ? (
            <>
              {walletAvailableCents > 0 ? (
                <View
                  style={[
                    styles.creditRow,
                    { backgroundColor: c.surface, borderColor: c.border },
                  ]}
                >
                  <View
                    style={[
                      styles.creditIcon,
                      { backgroundColor: c.surfaceSunken },
                    ]}
                  >
                    <Feather name="credit-card" size={15} color={c.ink} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.creditTitle, { color: c.ink }]}>
                      Wallet-Guthaben anrechnen
                    </Text>
                    <Text style={[styles.creditSub, { color: c.tertiary }]}>
                      {formatEuro(walletAvailableCents)} verfügbar
                    </Text>
                  </View>
                  <Switch
                    value={useCredit}
                    onValueChange={(v) => {
                      tapFeedback();
                      setUseCredit(v);
                    }}
                    trackColor={{ false: c.surfaceSunken, true: c.ink }}
                    thumbColor="#fff"
                  />
                </View>
              ) : null}

              <View style={styles.totals}>
                <Row label="Zwischensumme" value={formatEuro(subtotal)} c={c} />
                {creditApplied > 0 ? (
                  <Row
                    label="Wallet-Guthaben"
                    value={`− ${formatEuro(creditApplied)}`}
                    c={c}
                  />
                ) : null}
                <View
                  style={[styles.totalRow, { borderColor: c.border }]}
                >
                  <Text style={[styles.totalLabel, { color: c.ink }]}>
                    Zu zahlen
                  </Text>
                  <Text style={[styles.totalValue, { color: c.ink }]}>
                    {formatEuro(total)}
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.privacy,
                  { backgroundColor: withAlpha(c.ink, 0.04) },
                ]}
              >
                <Feather name="lock" size={12} color={c.secondary} />
                <Text style={[styles.privacyTxt, { color: c.secondary }]}>
                  Keine Gesundheitsdaten an Partner ohne separates Opt-in.
                </Text>
              </View>

              <Pressable
                onPress={onConfirm}
                style={({ pressed }) => [
                  styles.checkout,
                  { backgroundColor: c.ink },
                  pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
                ]}
              >
                <Feather name="check" size={17} color="#fff" />
                <Text style={styles.checkoutTxt}>
                  Demo-Checkout · {formatEuro(total)}
                </Text>
              </Pressable>
            </>
          ) : null}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

function Row({
  label,
  value,
  c,
}: {
  label: string;
  value: string;
  c: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.subRow}>
      <Text style={[styles.subLabel, { color: c.secondary }]}>{label}</Text>
      <Text style={[styles.subValue, { color: c.secondary }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: 999,
    alignSelf: "center",
    marginBottom: 12,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  title: { fontFamily: "Inter_700Bold", fontSize: 22, letterSpacing: -0.4 },
  empty: { alignItems: "center", gap: 10, paddingVertical: 36 },
  emptyTxt: { fontFamily: "Inter_500Medium", fontSize: 14 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  lineName: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  lineBrand: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 2 },
  qty: { flexDirection: "row", alignItems: "center", gap: 10 },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  qtyTxt: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    minWidth: 18,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  creditRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
  },
  creditIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  creditTitle: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  creditSub: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 1 },
  totals: { marginTop: 16, gap: 8 },
  subRow: { flexDirection: "row", justifyContent: "space-between" },
  subLabel: { fontFamily: "Inter_500Medium", fontSize: 14 },
  subValue: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    fontVariant: ["tabular-nums"],
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 10,
    marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  totalLabel: { fontFamily: "Inter_700Bold", fontSize: 16 },
  totalValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    fontVariant: ["tabular-nums"],
  },
  privacy: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 11,
    borderRadius: 12,
    marginTop: 14,
  },
  privacyTxt: { fontFamily: "Inter_500Medium", fontSize: 11.5, flex: 1 },
  checkout: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 18,
    marginTop: 16,
  },
  checkoutTxt: { fontFamily: "Inter_600SemiBold", fontSize: 16, color: "#fff" },
});
