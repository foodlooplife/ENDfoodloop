import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Card, PrimaryButton, withAlpha } from "@/components/ui";
import { ScoreConnectionBadge } from "@/components/ScoreConnectionBadge";
import { CoreNavBar } from "@/components/CoreNavBar";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { latestEntry, loadClearance, rehabDailyRecommendation } from "@/lib/rehabEngine";

export default function RehabEntryScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { rehabCase, rehabEntries, today, score, addRehabEntry } = useFoodLoop();

  const prior = useMemo(() => latestEntry(rehabEntries, today.date), [rehabEntries, today.date]);
  const [pain, setPain] = useState(prior?.pain ?? 2);
  const [swelling, setSwelling] = useState(prior?.swelling ?? 0);
  const [mobility, setMobility] = useState(prior?.mobility ?? 70);
  const [symmetry, setSymmetry] = useState(prior?.symmetry ?? 70);

  // Live deterministic preview of today's recommendation given these inputs.
  const preview = useMemo(() => {
    const rec = rehabDailyRecommendation({
      caseType: rehabCase?.type ?? "rts",
      entry: {
        id: "preview",
        date: today.date,
        pain,
        swelling,
        mobility,
        symmetry,
        at: 0,
      },
      recoverScore: score.pillars.recover.score,
    });
    return { rec, clearance: loadClearance(rec) };
  }, [rehabCase, today.date, pain, swelling, mobility, symmetry, score.pillars.recover.score]);

  const onSubmit = () => {
    addRehabEntry({ pain, swelling, mobility, symmetry });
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
          Reha-Tageslog
        </Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 6, lineHeight: 20 }}>
          15 Sekunden: deine Werte heute. FoodLoop leitet daraus deterministisch die Tagesempfehlung ab — keine Diagnose.
        </Text>

        {/* Live preview */}
        <Card style={{ marginTop: 18, backgroundColor: c.ink }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: withAlpha("#FFFFFF", 0.7), letterSpacing: 0.5, textTransform: "uppercase" }}>
            Vorschau Empfehlung
          </Text>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: "#fff", marginTop: 8, letterSpacing: -0.3 }}>
            {preview.rec.headline}
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: withAlpha("#FFFFFF", 0.8), marginTop: 6, lineHeight: 19 }}>
            {preview.clearance.label} · Last bis {preview.rec.loadCap} %
          </Text>
        </Card>

        {/* Pain 0-10 */}
        <Scale
          label="Schmerz"
          help="0 = kein Schmerz · 10 = stärkster Schmerz"
          values={Array.from({ length: 11 }, (_, i) => i)}
          value={pain}
          onChange={setPain}
          c={c}
          invert
        />

        {/* Swelling 0-4 */}
        <Scale
          label="Schwellung"
          help="0 = keine · 4 = stark"
          values={[0, 1, 2, 3, 4]}
          value={swelling}
          onChange={setSwelling}
          c={c}
          invert
        />

        {/* Mobility % */}
        <Slider10
          label="Beweglichkeit"
          help="% im Vergleich zur gesunden Seite"
          value={mobility}
          onChange={setMobility}
          c={c}
        />

        {/* Symmetry % */}
        <Slider10
          label="Kraftsymmetrie"
          help="% im Vergleich zur gesunden Seite"
          value={symmetry}
          onChange={setSymmetry}
          c={c}
        />

        <View style={{ height: 28 }} />
        <PrimaryButton label="Tageslog speichern" icon="check-circle" onPress={onSubmit} color={c.ink} />

        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, textAlign: "center", marginTop: 14, lineHeight: 16 }}>
          Bei starken Schmerzen, Fieber oder plötzlicher Schwellung bitte ärztlich abklären.
        </Text>

        <View style={{ marginTop: 22 }}>
          <CoreNavBar homeLabel="Zurück zur Reha" />
        </View>
      </ScrollView>
    </View>
  );
}

function Scale({
  label,
  help,
  values,
  value,
  onChange,
  c,
  invert = false,
}: {
  label: string;
  help: string;
  values: number[];
  value: number;
  onChange: (n: number) => void;
  c: ReturnType<typeof useColors>;
  invert?: boolean;
}) {
  return (
    <View style={{ marginTop: 22 }}>
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>{label}</Text>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>{help}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        {values.map((n) => {
          const active = value === n;
          return (
            <Pressable
              key={n}
              onPress={() => onChange(n)}
              style={[
                styles.numChip,
                { backgroundColor: active ? c.ink : c.surface, borderColor: active ? c.ink : c.border },
              ]}
            >
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: active ? "#fff" : c.secondary, fontVariant: ["tabular-nums"] }}>
                {n}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Slider10({
  label,
  help,
  value,
  onChange,
  c,
}: {
  label: string;
  help: string;
  value: number;
  onChange: (n: number) => void;
  c: ReturnType<typeof useColors>;
}) {
  const steps = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  return (
    <View style={{ marginTop: 22 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink }}>{label}</Text>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink, fontVariant: ["tabular-nums"] }}>{value}%</Text>
      </View>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>{help}</Text>
      <View style={{ flexDirection: "row", gap: 5, marginTop: 12 }}>
        {steps.map((n) => {
          const active = value >= n && n > 0;
          return (
            <Pressable
              key={n}
              onPress={() => onChange(n)}
              style={[
                styles.barStep,
                { backgroundColor: active ? c.ink : c.surfaceSunken },
              ]}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  numChip: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  barStep: {
    flex: 1,
    height: 40,
    borderRadius: 6,
  },
});
