import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState, useEffect } from "react";
import { donateSiriActivity } from "@/lib/siriIntents";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Card, PrimaryButton, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { computeScore } from "@/lib/scoreEngine";

type ScaleField = {
  key: "recovery" | "soreness" | "stress" | "mood" | "focus";
  label: string;
  low: string;
  high: string;
  invert: boolean; // higher value = worse
  color: string;
};

export default function CheckinScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { checkin, today, history, score, submitCheckin } = useFoodLoop();

  // Donate to Siri so it can proactively suggest this shortcut.
  useEffect(() => { void donateSiriActivity("StartCheckin"); }, []);

  const fields: ScaleField[] = useMemo(
    () => [
      { key: "recovery", label: "Wie erholt fühlst du dich?", low: "Erschöpft", high: "Top fit", invert: false, color: c.recover },
      { key: "stress", label: "Stresslevel", low: "Ruhig", high: "Sehr hoch", invert: true, color: c.mind },
      { key: "mood", label: "Stimmung", low: "Gedrückt", high: "Sehr gut", invert: false, color: c.fuel },
      { key: "focus", label: "Fokus", low: "Zerstreut", high: "Glasklar", invert: false, color: c.blue },
      { key: "soreness", label: "Muskelkater", low: "Keiner", high: "Stark", invert: true, color: c.orange },
    ],
    [c],
  );

  // Seeded wearable metrics are continuous; snap them to the discrete 1–5 scale
  // so a chip is always pre-selected and only integer values are submitted.
  const toScale = (n: number) => Math.min(5, Math.max(1, Math.round(n)));
  const [values, setValues] = useState({
    recovery: toScale(checkin?.recovery ?? today.subjectiveRecovery),
    soreness: toScale(checkin?.soreness ?? today.soreness),
    stress: toScale(checkin?.stress ?? today.stress),
    mood: toScale(checkin?.mood ?? today.mood),
    focus: toScale(checkin?.focus ?? today.focus),
  });
  const [breathwork, setBreathwork] = useState(checkin?.breathwork ?? today.breathworkDone);

  // Live preview: what the deterministic score becomes with these inputs.
  const preview = useMemo(() => {
    const day = {
      ...today,
      subjectiveRecovery: values.recovery,
      soreness: values.soreness,
      stress: values.stress,
      mood: values.mood,
      focus: values.focus,
      breathworkDone: today.breathworkDone || breathwork,
    };
    return computeScore(day, history.slice(0, -1));
  }, [today, history, values, breathwork]);

  const delta = preview.total - score.total;

  const onSubmit = () => {
    submitCheckin({ ...values, breathwork });
    router.back();
  };

  const topPad = Platform.OS === "web" ? 12 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: bottomPad + 120, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>
          15-Sekunden-Check-in
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, lineHeight: 20 }}>
          Dein subjektives Empfinden fließt direkt in den Biological Score ein — er wird neu berechnet, nicht geschätzt.
        </Text>

        {/* Live preview */}
        <Card style={{ marginTop: 18, flexDirection: "row", alignItems: "center", gap: 16 }}>
          <View style={[styles.previewRing, { borderColor: withAlpha(c.indigo, 0.18) }]}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 30, color: c.ink, fontVariant: ["tabular-nums"] }}>
              {preview.total}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
              Vorschau Score
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
              <Feather
                name={delta > 0 ? "arrow-up-right" : delta < 0 ? "arrow-down-right" : "minus"}
                size={15}
                color={delta > 0 ? c.green : delta < 0 ? c.red : c.tertiary}
              />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>
                {delta === 0 ? "unverändert" : `${delta > 0 ? "+" : ""}${delta} ggü. aktuell (${score.total})`}
              </Text>
            </View>
          </View>
        </Card>

        {fields.map((f) => (
          <View key={f.key} style={{ marginTop: 22 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>{f.label}</Text>
            <View style={styles.scaleRow}>
              {[1, 2, 3, 4, 5].map((n) => {
                const active = values[f.key] === n;
                return (
                  <Pressable
                    key={n}
                    onPress={() => setValues((v) => ({ ...v, [f.key]: n }))}
                    style={[
                      styles.scaleChip,
                      {
                        backgroundColor: active ? f.color : c.surface,
                        borderColor: active ? f.color : c.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontFamily: "Inter_700Bold",
                        fontSize: 17,
                        color: active ? "#fff" : c.secondary,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {n}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.scaleLabels}>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>{f.low}</Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary }}>{f.high}</Text>
            </View>
          </View>
        ))}

        {/* Breathwork toggle */}
        <Pressable onPress={() => setBreathwork((b) => !b)} style={{ marginTop: 24 }}>
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={[styles.statIcon, { backgroundColor: withAlpha(c.mind, 0.12) }]}>
              <Feather name="wind" size={18} color={c.mind} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: c.ink }}>
                Atemübung gemacht?
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 2 }}>
                Box-Breathing oder NSDR heute Morgen
              </Text>
            </View>
            <View
              style={[
                styles.check,
                { backgroundColor: breathwork ? c.green : "transparent", borderColor: breathwork ? c.green : c.borderStrong },
              ]}
            >
              {breathwork ? <Feather name="check" size={16} color="#fff" /> : null}
            </View>
          </Card>
        </Pressable>

        <View style={{ height: 28 }} />
        <PrimaryButton label="Check-in speichern" icon="check-circle" onPress={onSubmit} color={c.ink} />

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 14, lineHeight: 16 }}>
          Wearable-Daten (HRV, Schlaf, Aktivität) kommen automatisch. Der Check-in ergänzt nur dein subjektives Empfinden.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  previewRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  scaleRow: { flexDirection: "row", gap: 10, marginTop: 12 },
  scaleChip: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  scaleLabels: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  statIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  check: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
