import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { formatEuro } from "@/components/shop/parts";
import { tapFeedback, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { getProduct } from "@/lib/shopServices";
import { UsageScoreChange } from "@/lib/types";

function Toggle({
  value,
  onChange,
  label,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  const c = useColors();
  return (
    <View style={styles.toggleRow}>
      <Text style={[styles.toggleLabel, { color: c.ink }]}>{label}</Text>
      <View style={styles.segment}>
        {[
          { v: true, t: "Ja" },
          { v: false, t: "Nein" },
        ].map((o) => {
          const active = value === o.v;
          return (
            <Pressable
              key={o.t}
              onPress={() => {
                tapFeedback();
                onChange(o.v);
              }}
              style={[
                styles.segBtn,
                { backgroundColor: active ? c.ink : c.surfaceSunken },
              ]}
            >
              <Text
                style={[
                  styles.segTxt,
                  { color: active ? "#fff" : c.secondary },
                ]}
              >
                {o.t}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function ProductFeedbackScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { purchaseId } = useLocalSearchParams<{ purchaseId: string }>();
  const { purchases, logProductUsage } = useFoodLoop();

  const purchase = useMemo(
    () => purchases.find((p) => p.id === purchaseId),
    [purchases, purchaseId],
  );
  const product = purchase ? getProduct(purchase.productId) : undefined;

  const [used, setUsed] = useState(true);
  const [tolerated, setTolerated] = useState(true);
  const [helpful, setHelpful] = useState(3);
  const [scoreChange, setScoreChange] = useState<UsageScoreChange>("gleich");
  const [recommendAgain, setRecommendAgain] = useState(true);
  const [note, setNote] = useState("");

  const topPad = Platform.OS === "web" ? 20 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  if (!purchase || !product) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: c.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ color: c.secondary }}>Kein Kauf gefunden.</Text>
      </View>
    );
  }

  const submit = () => {
    tapFeedback();
    logProductUsage({
      purchase,
      used,
      tolerated,
      helpful,
      scoreChange,
      recommendAgain,
      note: note.trim() || undefined,
    });
    router.dismissAll();
  };

  const SCORE_OPTS: { v: UsageScoreChange; t: string }[] = [
    { v: "besser", t: "Besser" },
    { v: "gleich", t: "Gleich" },
    { v: "schlechter", t: "Schlechter" },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topPad + 8,
          paddingBottom: bottomPad + 40,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          style={styles.back}
        >
          <Feather name="x" size={22} color={c.ink} />
        </Pressable>

        <Text style={[styles.title, { color: c.ink }]}>Wie lief es?</Text>
        <Text style={[styles.subtitle, { color: c.secondary }]}>
          {product.name} · {product.brand}
        </Text>

        <View
          style={[styles.hint, { backgroundColor: withAlpha(c.ink, 0.04) }]}
        >
          <Feather name="repeat" size={13} color={c.ink} />
          <Text style={[styles.hintTxt, { color: c.ink }]}>
            Dein Feedback bestimmt den Score-Impact — nur tatsächliche, gut
            vertragene Nutzung zählt positiv.
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: c.surface, borderColor: c.border },
          ]}
        >
          <Toggle value={used} onChange={setUsed} label="Genutzt?" />
          <View style={[styles.divider, { backgroundColor: c.border }]} />
          <Toggle value={tolerated} onChange={setTolerated} label="Vertragen?" />
          <View style={[styles.divider, { backgroundColor: c.border }]} />
          <Toggle
            value={recommendAgain}
            onChange={setRecommendAgain}
            label="Wieder empfehlen?"
          />
        </View>

        <Text style={[styles.fieldLabel, { color: c.ink }]}>
          Wie hilfreich? ({helpful}/5)
        </Text>
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable
              key={n}
              onPress={() => {
                tapFeedback();
                setHelpful(n);
              }}
              hitSlop={6}
            >
              <Feather
                name="star"
                size={30}
                color={n <= helpful ? c.ink : c.surfaceSunken}
              />
            </Pressable>
          ))}
        </View>

        <Text style={[styles.fieldLabel, { color: c.ink }]}>
          Score-Veränderung wahrgenommen?
        </Text>
        <View style={styles.scoreRow}>
          {SCORE_OPTS.map((o) => {
            const active = scoreChange === o.v;
            return (
              <Pressable
                key={o.v}
                onPress={() => {
                  tapFeedback();
                  setScoreChange(o.v);
                }}
                style={[
                  styles.scoreBtn,
                  {
                    backgroundColor: active ? c.ink : c.surface,
                    borderColor: active ? c.ink : c.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.scoreTxt,
                    { color: active ? "#fff" : c.secondary },
                  ]}
                >
                  {o.t}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.fieldLabel, { color: c.ink }]}>
          Notiz (optional)
        </Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="z. B. besser eingeschlafen…"
          placeholderTextColor={c.tertiary}
          multiline
          style={[
            styles.input,
            { backgroundColor: c.surface, borderColor: c.border, color: c.ink },
          ]}
        />

        <Pressable
          onPress={submit}
          style={({ pressed }) => [
            styles.submit,
            { backgroundColor: c.ink },
            pressed && { opacity: 0.9 },
          ]}
        >
          <Feather name="check" size={17} color="#fff" />
          <Text style={styles.submitTxt}>Feedback speichern</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: "flex-end", marginBottom: 4, marginRight: -4 },
  title: { fontFamily: "Inter_700Bold", fontSize: 26, letterSpacing: -0.5 },
  subtitle: { fontFamily: "Inter_400Regular", fontSize: 14, marginTop: 4 },
  hint: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    padding: 13,
    borderRadius: 14,
    marginTop: 16,
  },
  hintTxt: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 12.5, lineHeight: 18 },
  card: {
    padding: 6,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 18,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
  },
  toggleLabel: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  segment: { flexDirection: "row", gap: 6 },
  segBtn: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 999,
  },
  segTxt: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  divider: { height: StyleSheet.hairlineWidth },
  fieldLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    marginTop: 22,
    marginBottom: 12,
  },
  stars: { flexDirection: "row", gap: 12, justifyContent: "center" },
  scoreRow: { flexDirection: "row", gap: 8 },
  scoreBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  scoreTxt: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  input: {
    minHeight: 80,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    textAlignVertical: "top",
  },
  submit: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 18,
    marginTop: 24,
  },
  submitTxt: { fontFamily: "Inter_600SemiBold", fontSize: 16, color: "#fff" },
});
