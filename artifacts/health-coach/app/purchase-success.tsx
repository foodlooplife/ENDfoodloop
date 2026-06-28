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
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { formatEuro } from "@/components/shop/parts";
import { tapFeedback, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { getProduct } from "@/lib/shopServices";

const SLOTS = ["Morgens", "Mittags", "Vor Training", "Abends", "Vor dem Schlaf"];

export default function PurchaseSuccessScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { ids } = useLocalSearchParams<{ ids: string }>();
  const { purchases, markRoutineAdded } = useFoodLoop();

  const idList = useMemo(() => (ids ? ids.split(",") : []), [ids]);
  const myPurchases = useMemo(
    () => purchases.filter((p) => idList.includes(p.id)),
    [purchases, idList],
  );

  const [routine, setRoutine] = useState<Record<string, boolean>>({});
  const [slots, setSlots] = useState<Record<string, string>>({});

  const totalPaid = myPurchases.reduce((s, p) => s + p.paidCents, 0);
  const totalCredit = myPurchases.reduce((s, p) => s + p.walletCreditCents, 0);

  const topPad = Platform.OS === "web" ? 20 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 24,
          paddingBottom: bottomPad + 40,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={ZoomIn.duration(320)} style={styles.checkWrap}>
          <View style={[styles.checkCircle, { backgroundColor: c.ink }]}>
            <Feather name="check" size={34} color="#fff" />
          </View>
        </Animated.View>

        <Animated.Text
          entering={FadeInDown.delay(120).duration(300)}
          style={[styles.title, { color: c.ink }]}
        >
          Bestellung bestätigt
        </Animated.Text>
        <Animated.Text
          entering={FadeInDown.delay(180).duration(300)}
          style={[styles.subtitle, { color: c.secondary }]}
        >
          {formatEuro(totalPaid)} bezahlt
          {totalCredit > 0
            ? ` · ${formatEuro(totalCredit)} Wallet-Guthaben angerechnet`
            : ""}
        </Animated.Text>

        <View
          style={[
            styles.hintBox,
            { backgroundColor: withAlpha(c.ink, 0.04) },
          ]}
        >
          <Feather name="info" size={14} color={c.ink} />
          <Text style={[styles.hintTxt, { color: c.ink }]}>
            Kauf allein verbessert den Score nicht — Nutzung und Ergebnis zählen.
            Füge es als Routine hinzu, damit der Loop wirkt.
          </Text>
        </View>

        <View style={{ height: 18 }} />
        {myPurchases.map((p) => {
          const product = getProduct(p.productId);
          if (!product) return null;
          const added = routine[p.id];
          return (
            <View
              key={p.id}
              style={[
                styles.card,
                { backgroundColor: c.surface, borderColor: c.border },
              ]}
            >
              <Text style={[styles.cardName, { color: c.ink }]}>
                {product.name}
              </Text>
              <Text style={[styles.cardBrand, { color: c.tertiary }]}>
                {product.brand}
              </Text>

              <Pressable
                onPress={() => {
                  tapFeedback();
                  const next = !added;
                  setRoutine((r) => ({ ...r, [p.id]: next }));
                  if (next) markRoutineAdded(p.id);
                }}
                style={[
                  styles.routineBtn,
                  {
                    backgroundColor: added ? c.ink : c.surface,
                    borderColor: added ? c.ink : c.borderStrong,
                  },
                ]}
              >
                <Feather
                  name={added ? "check-circle" : "plus-circle"}
                  size={16}
                  color={added ? "#fff" : c.ink}
                />
                <Text
                  style={[
                    styles.routineTxt,
                    { color: added ? "#fff" : c.ink },
                  ]}
                >
                  {added ? "Als Routine hinzugefügt" : "Als Routine hinzufügen"}
                </Text>
              </Pressable>

              {added ? (
                <View style={{ marginTop: 12 }}>
                  <Text style={[styles.slotLabel, { color: c.secondary }]}>
                    Nutzungszeitpunkt
                  </Text>
                  <View style={styles.slotRow}>
                    {SLOTS.map((s) => {
                      const active = slots[p.id] === s;
                      return (
                        <Pressable
                          key={s}
                          onPress={() => {
                            tapFeedback();
                            setSlots((sl) => ({ ...sl, [p.id]: s }));
                          }}
                          style={[
                            styles.slot,
                            {
                              backgroundColor: active ? c.ink : c.surfaceSunken,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.slotTxt,
                              { color: active ? "#fff" : c.secondary },
                            ]}
                          >
                            {s}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </View>
          );
        })}

        <Text style={[styles.feedbackHint, { color: c.tertiary }]}>
          Nach ein paar Tagen Nutzung fragen wir kurz nach: genutzt, vertragen,
          hilfreich? Erst dann fließt ein Effekt in den Score.
        </Text>

        <Pressable
          onPress={() => {
            tapFeedback();
            if (myPurchases[0]) {
              router.replace({
                pathname: "/product-feedback",
                params: { purchaseId: myPurchases[0].id },
              });
            }
          }}
          style={[styles.feedbackBtn, { borderColor: c.borderStrong }]}
        >
          <Feather name="message-square" size={16} color={c.ink} />
          <Text style={[styles.feedbackBtnTxt, { color: c.ink }]}>
            Feedback jetzt geben (Demo)
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            tapFeedback();
            router.dismissAll();
          }}
          style={[styles.doneBtn, { backgroundColor: c.ink }]}
        >
          <Text style={styles.doneTxt}>Fertig</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  checkWrap: { alignItems: "center", marginBottom: 18 },
  checkCircle: {
    width: 72,
    height: 72,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 26,
    letterSpacing: -0.5,
    textAlign: "center",
  },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 20,
  },
  hintBox: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    padding: 14,
    borderRadius: 16,
    marginTop: 20,
  },
  hintTxt: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, lineHeight: 19 },
  card: {
    padding: 16,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
  },
  cardName: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  cardBrand: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 2 },
  routineBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 14,
  },
  routineTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  slotLabel: { fontFamily: "Inter_500Medium", fontSize: 12 },
  slotRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  slot: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  slotTxt: { fontFamily: "Inter_500Medium", fontSize: 12.5 },
  feedbackHint: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 8,
    marginBottom: 18,
  },
  feedbackBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  feedbackBtnTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  doneBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 18,
    marginTop: 12,
  },
  doneTxt: { fontFamily: "Inter_600SemiBold", fontSize: 16, color: "#fff" },
});
