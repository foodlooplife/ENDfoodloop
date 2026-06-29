import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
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
import { useColors } from "@/hooks/useColors";

type Params = {
  subtotalCents: string;
  discountCents: string;
  creditCents: string;
  totalCents: string;
  useCredit: string;
  codeApplied: string;
  addressLine: string;
};

type PaymentMethod = "card" | "paypal" | "klarna" | "wallet";

const METHODS: { id: PaymentMethod; label: string; icon: React.ComponentProps<typeof Feather>["name"]; sub: string }[] = [
  { id: "card", label: "Kreditkarte", icon: "credit-card", sub: "Visa, Mastercard, Amex" },
  { id: "paypal", label: "PayPal", icon: "dollar-sign", sub: "Weiterleitung zu PayPal" },
  { id: "klarna", label: "Klarna", icon: "calendar", sub: "Jetzt kaufen, später zahlen" },
  { id: "wallet", label: "Wallet-Guthaben", icon: "gift", sub: "Sofort eingelöst" },
];

export default function CheckoutPaymentScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<Params>();
  const [selected, setSelected] = useState<PaymentMethod>("card");

  const totalCents = parseInt(params.totalCents ?? "0", 10);

  const onConfirm = () => {
    tapFeedback();
    router.push({
      pathname: "/checkout/confirmation",
      params: { ...params, paymentMethod: selected },
    });
  };

  const topPad = Platform.OS === "web" ? 20 : insets.top;
  const bottomPad = Platform.OS === "web" ? 32 : insets.bottom + 16;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 90,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Back */}
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.back}>
          <Feather name="chevron-left" size={22} color={c.ink} />
          <Text style={[styles.backTxt, { color: c.ink }]}>Adresse</Text>
        </Pressable>

        {/* Progress */}
        <StepBar step={2} c={c} />

        <Text style={[styles.heading, { color: c.ink }]}>Zahlung</Text>
        <Text style={[styles.sub, { color: c.secondary }]}>
          Demo-Checkout — keine Zahlungsdaten werden gespeichert oder übertragen.
        </Text>

        {/* Payment method picker */}
        <View
          style={[
            styles.methodList,
            { backgroundColor: c.surface, borderColor: c.border },
          ]}
        >
          {METHODS.map((m, i) => {
            const active = selected === m.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => {
                  tapFeedback();
                  setSelected(m.id);
                }}
                style={[
                  styles.methodRow,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
                  active && { backgroundColor: withAlpha(c.ink, 0.04) },
                ]}
              >
                <View
                  style={[
                    styles.methodIcon,
                    {
                      backgroundColor: active ? c.ink : c.surfaceSunken,
                    },
                  ]}
                >
                  <Feather name={m.icon} size={15} color={active ? "#fff" : c.secondary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.methodLabel, { color: c.ink }]}>{m.label}</Text>
                  <Text style={[styles.methodSub, { color: c.tertiary }]}>{m.sub}</Text>
                </View>
                <View
                  style={[
                    styles.radioOuter,
                    { borderColor: active ? c.ink : c.border },
                  ]}
                >
                  {active ? (
                    <View style={[styles.radioInner, { backgroundColor: c.ink }]} />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Address summary */}
        <View
          style={[
            styles.addrBox,
            { backgroundColor: c.surface, borderColor: c.border },
          ]}
        >
          <View style={styles.addrHeader}>
            <Feather name="map-pin" size={14} color={c.secondary} />
            <Text style={[styles.addrTitle, { color: c.secondary }]}>Lieferadresse</Text>
            <Pressable
              onPress={() => router.back()}
              hitSlop={8}
            >
              <Text style={[styles.changeBtn, { color: c.ink }]}>Ändern</Text>
            </Pressable>
          </View>
          <Text style={[styles.addrText, { color: c.ink }]}>{params.addressLine}</Text>
        </View>

        {/* Order totals */}
        <View
          style={[
            styles.summary,
            { backgroundColor: c.surface, borderColor: c.border },
          ]}
        >
          <SumRow label="Zwischensumme" value={formatEuro(parseInt(params.subtotalCents ?? "0", 10))} c={c} />
          {parseInt(params.discountCents ?? "0", 10) > 0 ? (
            <SumRow label={`Code ${params.codeApplied}`} value={`− ${formatEuro(parseInt(params.discountCents, 10))}`} c={c} />
          ) : null}
          {parseInt(params.creditCents ?? "0", 10) > 0 ? (
            <SumRow label="Wallet-Guthaben" value={`− ${formatEuro(parseInt(params.creditCents, 10))}`} c={c} />
          ) : null}
          <View style={[styles.totalLine, { borderColor: c.border }]}>
            <Text style={[styles.totalLabel, { color: c.ink }]}>Gesamt</Text>
            <Text style={[styles.totalValue, { color: c.ink }]}>
              {formatEuro(totalCents)}
            </Text>
          </View>
        </View>

        {/* Legal */}
        <View
          style={[
            styles.legalNote,
            { backgroundColor: withAlpha(c.ink, 0.04) },
          ]}
        >
          <Feather name="file-text" size={12} color={c.secondary} />
          <Text style={[styles.legalTxt, { color: c.secondary }]}>
            Mit Klick auf „Jetzt kaufen" stimmst du den AGB und dem Widerrufsrecht zu.
            14 Tage Rückgaberecht. Kein Abonnement ohne explizite Zustimmung.
          </Text>
        </View>
      </ScrollView>

      {/* CTA */}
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
          onPress={onConfirm}
          style={({ pressed }) => [
            styles.cta,
            { backgroundColor: c.ink },
            pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
          ]}
        >
          <Feather name="lock" size={16} color="#fff" />
          <Text style={styles.ctaTxt}>
            Jetzt kaufen · {formatEuro(totalCents)}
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
                {done ? (
                  <Feather name="check" size={11} color="#fff" />
                ) : (
                  <Text style={[styles.stepNum, { color: active ? "#fff" : c.tertiary }]}>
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

function SumRow({
  label,
  value,
  c,
}: {
  label: string;
  value: string;
  c: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.sumRow}>
      <Text style={[styles.sumLabel, { color: c.secondary }]}>{label}</Text>
      <Text style={[styles.sumValue, { color: c.secondary }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginLeft: -6,
    marginBottom: 20,
  },
  backTxt: { fontFamily: "Inter_500Medium", fontSize: 16 },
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
  heading: { fontFamily: "Inter_700Bold", fontSize: 28, letterSpacing: -0.5, marginBottom: 6 },
  sub: { fontFamily: "Inter_400Regular", fontSize: 13.5, marginBottom: 24, lineHeight: 19 },
  methodList: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    marginBottom: 14,
  },
  methodRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 16,
  },
  methodIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  methodLabel: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  methodSub: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 1 },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: { width: 10, height: 10, borderRadius: 999 },
  addrBox: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    marginBottom: 14,
  },
  addrHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 6,
  },
  addrTitle: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 13 },
  changeBtn: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  addrText: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 20 },
  summary: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 8,
    marginBottom: 14,
  },
  sumRow: { flexDirection: "row", justifyContent: "space-between" },
  sumLabel: { fontFamily: "Inter_500Medium", fontSize: 13.5 },
  sumValue: { fontFamily: "Inter_500Medium", fontSize: 13.5, fontVariant: ["tabular-nums"] },
  totalLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 10,
    marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  totalLabel: { fontFamily: "Inter_700Bold", fontSize: 15 },
  totalValue: { fontFamily: "Inter_700Bold", fontSize: 17, fontVariant: ["tabular-nums"] },
  legalNote: {
    flexDirection: "row",
    gap: 9,
    alignItems: "flex-start",
    padding: 12,
    borderRadius: 14,
  },
  legalTxt: { fontFamily: "Inter_400Regular", fontSize: 12, flex: 1, lineHeight: 17 },
  footer: {
    paddingTop: 14,
    paddingHorizontal: 20,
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
});
