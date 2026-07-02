import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@clerk/expo";
import { tapFeedback, withAlpha } from "@/components/ui";
import { ScoreConnectionBadge } from "@/components/ScoreConnectionBadge";
import { CoreNavBar } from "@/components/CoreNavBar";
import { formatEuro } from "@/components/shop/parts";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { getProduct } from "@/lib/shopServices";
import { getActiveRefillReminders } from "@/lib/refillEngine";
import { demoProducts } from "@/context/FoodLoopContext";
import { enqueueOrder, flushPendingOrders } from "@/lib/orderSyncQueue";
import { buildLoopSuggestionsFromOrder, pillarLabel } from "@/lib/loopEngine";
import type { PillarKey } from "@/lib/types";

const API_BASE = (process.env["EXPO_PUBLIC_API_BASE_URL"] ?? "").replace(/\/$/, "");

async function postRealOrder(args: {
  cart: { productId: string; qty: number }[];
  getProduct: (id: string) => { name: string; priceCents: number } | undefined;
  params: {
    totalCents: string;
    creditCents: string;
    discountCents: string;
    codeApplied: string;
    addressLine: string;
    paymentMethod: string;
    useCredit: string;
  };
  token: string | null;
}): Promise<{ orderId: string; confirmationCode: string } | null> {
  const { cart, getProduct: gp, params, token } = args;
  const items = cart
    .map((l) => {
      const p = gp(l.productId);
      if (!p) return null;
      return {
        productId: l.productId,
        productName: p.name,
        qty: l.qty,
        unitPriceCents: p.priceCents,
      };
    })
    .filter(Boolean) as { productId: string; productName: string; qty: number; unitPriceCents: number }[];

  if (!items.length) return null;

  try {
    const res = await fetch(`${API_BASE}/api/shop/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        items,
        paymentMethod: params.paymentMethod ?? "card",
        walletCreditCents: parseInt(params.creditCents ?? "0", 10),
        discountCents: parseInt(params.discountCents ?? "0", 10),
        codeApplied: params.codeApplied || undefined,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { orderId?: string; confirmationCode?: string };
    if (data.orderId && data.confirmationCode) {
      return { orderId: data.orderId, confirmationCode: data.confirmationCode };
    }
    return null;
  } catch {
    return null;
  }
}

type Params = {
  subtotalCents: string;
  discountCents: string;
  creditCents: string;
  pointsCents: string;
  totalCents: string;
  useCredit: string;
  codeApplied: string;
  addressLine: string;
  paymentMethod: string;
};

const METHOD_LABEL: Record<string, string> = {
  card: "Kreditkarte",
  paypal: "PayPal",
  klarna: "Klarna",
  wallet: "Wallet-Guthaben",
};

function randomOrderNumber() {
  return "FL-" + Math.random().toString(36).toUpperCase().slice(2, 8);
}

export default function CheckoutConfirmationScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<Params>();
  const { cart, checkout, purchases, today, addLoopSuggestion, loopSuggestions } = useFoodLoop();
  const { getToken } = useAuth();
  const reduced = useReducedMotion();
  const checkedOut = useRef(false);
  const [orderNumber, setOrderNumber] = useState(randomOrderNumber);

  const scale = useSharedValue(reduced ? 1 : 0.6);
  const opacity = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (!checkedOut.current && cart.length > 0) {
      checkedOut.current = true;
      checkout(params.useCredit === "1", parseInt(params.pointsCents ?? "0", 10));
      // Fire-and-forget: persist the real order to the backend.
      // On success, show the server-generated order ID; on failure
      // silently fall back to the local random number (already displayed).
      void (async () => {
        const token = await getToken().catch(() => null);
        const result = await postRealOrder({
          cart,
          getProduct,
          params,
          token,
        });
        if (result) {
          setOrderNumber("FL-" + result.orderId.slice(0, 8).toUpperCase());
        } else {
          // Network or server failure — enqueue for retry on next foreground/start.
          const items = cart
            .map((l) => {
              const p = getProduct(l.productId);
              if (!p) return null;
              return {
                productId: l.productId,
                productName: p.name,
                qty: l.qty,
                unitPriceCents: p.priceCents,
              };
            })
            .filter(Boolean) as {
              productId: string;
              productName: string;
              qty: number;
              unitPriceCents: number;
            }[];
          if (items.length) {
            void enqueueOrder({
              items,
              paymentMethod: params.paymentMethod ?? "card",
              walletCreditCents: parseInt(params.creditCents ?? "0", 10),
              discountCents: parseInt(params.discountCents ?? "0", 10),
              codeApplied: params.codeApplied || undefined,
            });
          }
        }
        // Also drain any previously queued orders now that we have a token.
        void flushPendingOrders(() => getToken().catch(() => null));
      })();
    }
    scale.value = withDelay(100, withSpring(1, { damping: 16, stiffness: 160 }));
    opacity.value = withDelay(80, withSpring(1));
  }, []);

  const checkStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  const totalCents = parseInt(params.totalCents ?? "0", 10);

  const orderedProducts = useMemo(
    () =>
      cart
        .map((l) => ({ product: getProduct(l.productId), qty: l.qty }))
        .filter((x) => x.product),
    [],
  );

  const refillReminders = useMemo(
    () => getActiveRefillReminders({ purchases, products: demoProducts, todayDate: today.date }),
    [purchases, today.date],
  );

  const topPad = Platform.OS === "web" ? 20 : insets.top;
  const bottomPad = Platform.OS === "web" ? 40 : insets.bottom + 24;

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
        {/* StepBar */}
        <StepBar step={3} c={c} />

        {/* Success hero */}
        <View style={styles.hero}>
          <Animated.View style={[styles.checkCircle, { backgroundColor: c.ink }, checkStyle]}>
            <Feather name="check" size={36} color="#fff" />
          </Animated.View>
          <Animated.Text
            entering={FadeInDown.delay(200).duration(400)}
            style={[styles.successTitle, { color: c.ink }]}
          >
            Bestellung aufgegeben
          </Animated.Text>
          <Animated.Text
            entering={FadeInDown.delay(300).duration(400)}
            style={[styles.successSub, { color: c.secondary }]}
          >
            Demo-Bestellung · keine echte Transaktion
          </Animated.Text>
          <Animated.View entering={FadeInDown.delay(350).duration(400)} style={{ marginTop: 10 }}>
            <ScoreConnectionBadge neutral text="Produkte kannst du danach im passenden Pillar tracken" />
          </Animated.View>
          <Animated.View
            entering={FadeInDown.delay(400).duration(400)}
            style={[
              styles.orderNum,
              { backgroundColor: c.surfaceSunken, borderColor: c.border },
            ]}
          >
            <Text style={[styles.orderNumLabel, { color: c.tertiary }]}>
              Bestellnummer
            </Text>
            <Text style={[styles.orderNumValue, { color: c.ink }]}>
              {orderNumber}
            </Text>
          </Animated.View>
        </View>

        {/* Order details */}
        <Animated.View entering={FadeInDown.delay(500).duration(380)}>
          <View
            style={[
              styles.card,
              { backgroundColor: c.surface, borderColor: c.border },
            ]}
          >
            <Text style={[styles.cardTitle, { color: c.ink }]}>Bestellübersicht</Text>

            {orderedProducts.map(({ product, qty }) =>
              product ? (
                <View key={product.id} style={styles.itemRow}>
                  <Text style={[styles.itemName, { color: c.ink }]}>
                    {qty > 1 ? `${qty}× ` : ""}
                    {product.name}
                  </Text>
                  <Text style={[styles.itemPrice, { color: c.secondary }]}>
                    {formatEuro(product.priceCents * qty)}
                  </Text>
                </View>
              ) : null,
            )}

            <View style={[styles.divider, { borderColor: c.border }]} />

            {parseInt(params.discountCents ?? "0", 10) > 0 ? (
              <View style={styles.sumRow}>
                <Text style={[styles.sumLabel, { color: c.secondary }]}>
                  Code {params.codeApplied}
                </Text>
                <Text style={[styles.sumValue, { color: c.secondary }]}>
                  − {formatEuro(parseInt(params.discountCents, 10))}
                </Text>
              </View>
            ) : null}
            {parseInt(params.creditCents ?? "0", 10) > 0 ? (
              <View style={styles.sumRow}>
                <Text style={[styles.sumLabel, { color: c.secondary }]}>Wallet-Guthaben</Text>
                <Text style={[styles.sumValue, { color: c.secondary }]}>
                  − {formatEuro(parseInt(params.creditCents, 10))}
                </Text>
              </View>
            ) : null}
            <View style={styles.sumRow}>
              <Text style={[styles.totalLabel, { color: c.ink }]}>Gesamt</Text>
              <Text style={[styles.totalValue, { color: c.ink }]}>
                {formatEuro(totalCents)}
              </Text>
            </View>

            <View style={[styles.divider, { borderColor: c.border }]} />

            <InfoRow icon="credit-card" label="Zahlungsart" value={METHOD_LABEL[params.paymentMethod] ?? params.paymentMethod} c={c} />
            <InfoRow icon="map-pin" label="Lieferung" value={params.addressLine ?? "—"} c={c} />
          </View>
        </Animated.View>

        {/* Refill reminders */}
        {refillReminders.length > 0 ? (
          <Animated.View entering={FadeInDown.delay(620).duration(380)}>
            <View
              style={[
                styles.card,
                { backgroundColor: c.surface, borderColor: c.border },
              ]}
            >
              <Text style={[styles.cardTitle, { color: c.ink }]}>
                Nachbestellerinnerung
              </Text>
              {refillReminders.slice(0, 3).map((r) => (
                <View key={r.product.id} style={styles.refillRow}>
                  <Feather name="refresh-cw" size={13} color={c.secondary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.refillName, { color: c.ink }]}>
                      {r.product.name}
                    </Text>
                    <Text style={[styles.refillSub, { color: c.tertiary }]}>
                      {r.daysOverdue > 0
                        ? `${r.daysOverdue} Tage überfällig — jetzt nachbestellen`
                        : "Fällig heute — Vorrat rechtzeitig auffüllen"}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </Animated.View>
        ) : null}

        {/* Score-Feedback-Kreislauf: loop activation CTAs */}
        {orderedProducts.length > 0 ? (() => {
          const loopable = buildLoopSuggestionsFromOrder(
            orderedProducts
              .filter((x): x is { product: NonNullable<typeof x.product>; qty: number } => x.product != null)
              .map(({ product }) => ({
                id: product.id,
                name: product.name,
                pillar: product.pillar as PillarKey,
              })),
            today.date,
          ).filter((s) => !loopSuggestions.some((ex) => ex.id === s.id));
          if (loopable.length === 0) return null;
          return (
            <Animated.View entering={FadeInDown.delay(660).duration(380)}>
              <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
                <Text style={[styles.cardTitle, { color: c.ink }]}>Im Pillar verfolgen</Text>
                <Text style={[styles.loopIntro, { color: c.secondary }]}>
                  Verknüpfe deine Bestellung direkt mit dem Tracking — der Coach erkennt aktive Loops.
                </Text>
                {loopable.map((s) => (
                  <Pressable
                    key={s.id}
                    onPress={() => {
                      tapFeedback();
                      addLoopSuggestion(s);
                      router.push(`/pillar/${s.pillar}?tab=track` as never);
                    }}
                    style={({ pressed }) => [
                      styles.loopBtn,
                      { borderColor: c.border },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <View style={styles.loopBtnLeft}>
                      <Feather name="activity" size={14} color={c.secondary} />
                      <View>
                        <Text style={[styles.loopBtnName, { color: c.ink }]}>{s.label}</Text>
                        <Text style={[styles.loopBtnPillar, { color: c.tertiary }]}>
                          {pillarLabel(s.pillar)} · {s.trackingType === "supplement" ? "täglich loggen" : "Session erfassen"}
                        </Text>
                      </View>
                    </View>
                    <Feather name="chevron-right" size={16} color={c.tertiary} />
                  </Pressable>
                ))}
              </View>
            </Animated.View>
          );
        })() : null}

        {/* Privacy note */}
        <Animated.View entering={FadeInDown.delay(700).duration(380)}>
          <View
            style={[
              styles.legalNote,
              { backgroundColor: withAlpha(c.ink, 0.04) },
            ]}
          >
            <Feather name="shield" size={13} color={c.secondary} />
            <Text style={[styles.legalTxt, { color: c.secondary }]}>
              Kein medizinischer Rat. Supplements ergänzen eine gesunde Lebensweise;
              sie ersetzen keine ärztliche Beratung.
            </Text>
          </View>
        </Animated.View>
      </ScrollView>

      {/* CTAs */}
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
        <Pressable
          onPress={() => {
            tapFeedback();
            router.push("/");
          }}
          style={({ pressed }) => [
            styles.cta,
            { backgroundColor: c.ink },
            pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
          ]}
        >
          <Text style={styles.ctaTxt}>Zum Score-Dashboard</Text>
          <Feather name="arrow-right" size={16} color="#fff" />
        </Pressable>
        <Pressable
          onPress={() => {
            tapFeedback();
            router.push("/(tabs)/shop");
          }}
          hitSlop={8}
        >
          <Text style={[styles.secondaryBtn, { color: c.secondary }]}>
            Zurück zum Shop
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function StepBar({ step, c }: { step: number; c: ReturnType<typeof useColors> }) {
  const steps = ["Adresse", "Zahlung", "Bestätigung"];
  return (
    <View style={styles.stepBar}>
      {steps.map((label, i) => {
        const active = i + 1 === step;
        const done = i + 1 < step;
        return (
          <React.Fragment key={label}>
            <View style={styles.stepItem}>
              <View
                style={[
                  styles.stepDot,
                  {
                    backgroundColor: done || active ? c.ink : c.surface,
                    borderColor: done || active ? c.ink : c.border,
                  },
                ]}
              >
                {done || active ? (
                  <Feather name="check" size={11} color="#fff" />
                ) : (
                  <Text style={[styles.stepNum, { color: c.tertiary }]}>
                    {i + 1}
                  </Text>
                )}
              </View>
              <Text style={[styles.stepLabel, { color: active ? c.ink : c.tertiary }]}>
                {label}
              </Text>
            </View>
            {i < steps.length - 1 ? (
              <View
                style={[
                  styles.stepLine,
                  { backgroundColor: i + 1 < step ? c.ink : c.border },
                ]}
              />
            ) : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}

function InfoRow({
  icon,
  label,
  value,
  c,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  value: string;
  c: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.infoRow}>
      <Feather name={icon} size={13} color={c.tertiary} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.infoLabel, { color: c.tertiary }]}>{label}</Text>
        <Text style={[styles.infoValue, { color: c.ink }]}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stepBar: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 28,
  },
  stepItem: { alignItems: "center", gap: 4 },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
  },
  stepNum: { fontFamily: "Inter_700Bold", fontSize: 12 },
  stepLabel: { fontFamily: "Inter_500Medium", fontSize: 11 },
  stepLine: { flex: 1, height: 1.5, marginBottom: 14, marginHorizontal: 4 },
  hero: {
    alignItems: "center",
    marginBottom: 28,
    gap: 10,
  },
  checkCircle: {
    width: 80,
    height: 80,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  successTitle: { fontFamily: "Inter_700Bold", fontSize: 26, letterSpacing: -0.4, textAlign: "center" },
  successSub: { fontFamily: "Inter_400Regular", fontSize: 13.5, textAlign: "center" },
  orderNum: {
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
  },
  orderNumLabel: { fontFamily: "Inter_500Medium", fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  orderNumValue: { fontFamily: "Inter_700Bold", fontSize: 18, letterSpacing: 1, fontVariant: ["tabular-nums"] },
  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 14,
    gap: 10,
  },
  cardTitle: { fontFamily: "Inter_700Bold", fontSize: 15, marginBottom: 2 },
  itemRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  itemName: { fontFamily: "Inter_500Medium", fontSize: 14, flex: 1, paddingRight: 8 },
  itemPrice: { fontFamily: "Inter_500Medium", fontSize: 14, fontVariant: ["tabular-nums"] },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, marginVertical: 2 },
  sumRow: { flexDirection: "row", justifyContent: "space-between" },
  sumLabel: { fontFamily: "Inter_500Medium", fontSize: 13.5 },
  sumValue: { fontFamily: "Inter_500Medium", fontSize: 13.5, fontVariant: ["tabular-nums"] },
  totalLabel: { fontFamily: "Inter_700Bold", fontSize: 15 },
  totalValue: { fontFamily: "Inter_700Bold", fontSize: 17, fontVariant: ["tabular-nums"] },
  infoRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  infoLabel: { fontFamily: "Inter_500Medium", fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4 },
  infoValue: { fontFamily: "Inter_500Medium", fontSize: 14, marginTop: 1 },
  refillRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  refillName: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  refillSub: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 2 },
  legalNote: {
    flexDirection: "row",
    gap: 9,
    alignItems: "flex-start",
    padding: 14,
    borderRadius: 16,
  },
  legalTxt: { fontFamily: "Inter_400Regular", fontSize: 12, flex: 1, lineHeight: 17 },
  footer: {
    paddingTop: 14,
    paddingHorizontal: 20,
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 18,
  },
  ctaTxt: { fontFamily: "Inter_600SemiBold", fontSize: 16, color: "#fff" },
  secondaryBtn: { fontFamily: "Inter_500Medium", fontSize: 14, textAlign: "center", paddingBottom: 4 },
  loopIntro: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 18, marginBottom: 4 },
  loopBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  loopBtnLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  loopBtnName: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  loopBtnPillar: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 1 },
});
