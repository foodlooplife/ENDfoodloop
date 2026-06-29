import { Feather } from "@expo/vector-icons";
import { Stack, router } from "expo-router";
import React, { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Card, PrimaryButton, tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { toWeatherContext } from "@/lib/weatherUtils";
import {
  BuiltWorkout,
  EquipmentScope,
  WORKOUT_TEMPLATES,
  WorkoutGoal,
  buildWorkout,
  templateToWorkout,
} from "@/lib/moveEngine";
import { setPendingWorkout } from "@/lib/moveStore";
import { Difficulty } from "@/lib/types";

const GOALS: { key: WorkoutGoal; label: string }[] = [
  { key: "kraft", label: "Kraft" },
  { key: "hypertrophie", label: "Muskelaufbau" },
  { key: "ausdauer", label: "Kraftausdauer" },
  { key: "ganzkörper", label: "Ganzkörper" },
  { key: "mobility", label: "Mobility" },
  { key: "rehab", label: "Reha/Prehab" },
];
const DURATIONS = [20, 30, 45, 60];
const EQUIP: { key: EquipmentScope; label: string }[] = [
  { key: "gym", label: "Studio" },
  { key: "home", label: "Zuhause" },
  { key: "bodyweight", label: "Körpergewicht" },
];
const LEVELS: Difficulty[] = ["Einsteiger", "Fortgeschritten", "Athlet"];
const MUSCLES = ["Brust", "Rücken", "Beine", "Gesäß", "Schultern", "Rumpf", "Hamstrings"];

export default function WorkoutBuilderScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { today, score, weather: weatherState } = useFoodLoop();
  const recoverScore = score.pillars.recover.score;

  // Thread weather into the Move engine — only when data is confirmed ready.
  const weatherCtx = weatherState.status === "ready" ? toWeatherContext(weatherState.data) : undefined;

  const [goal, setGoal] = useState<WorkoutGoal>("hypertrophie");
  const [duration, setDuration] = useState(45);
  const [equipment, setEquipment] = useState<EquipmentScope>("gym");
  const [level, setLevel] = useState<Difficulty>("Fortgeschritten");
  const [muscleFocus, setMuscleFocus] = useState<string[]>([]);

  const preview: BuiltWorkout = useMemo(
    () => buildWorkout({ goal, durationMin: duration, equipment, level, muscleFocus }, today, recoverScore, weatherCtx),
    [goal, duration, equipment, level, muscleFocus, today, recoverScore, weatherCtx],
  );

  const toggleMuscle = (m: string) =>
    setMuscleFocus((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));

  const start = (w: BuiltWorkout) => {
    tapFeedback();
    setPendingWorkout(w);
    router.push("/move/workout");
  };

  const Chip = ({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) => (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      style={[
        styles.chip,
        { backgroundColor: active ? c.ink : c.surface, borderColor: active ? c.ink : c.border },
      ]}
    >
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: active ? "#fff" : c.secondary }}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen options={{ title: "Workout bauen" }} />
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: (Platform.OS === "web" ? 40 : insets.bottom) + 140 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.title, { color: c.ink }]}>Workout-Builder</Text>
        <Text style={[styles.sub, { color: c.secondary }]}>
          Stelle deine Einheit zusammen — die Auswahl wird vom Biological Score gesteuert.
        </Text>

        <Text style={[styles.label, { color: c.ink }]}>Ziel</Text>
        <View style={styles.row}>
          {GOALS.map((g) => <Chip key={g.key} active={goal === g.key} label={g.label} onPress={() => setGoal(g.key)} />)}
        </View>

        <Text style={[styles.label, { color: c.ink }]}>Dauer</Text>
        <View style={styles.row}>
          {DURATIONS.map((d) => <Chip key={d} active={duration === d} label={`${d} Min`} onPress={() => setDuration(d)} />)}
        </View>

        <Text style={[styles.label, { color: c.ink }]}>Equipment</Text>
        <View style={styles.row}>
          {EQUIP.map((e) => <Chip key={e.key} active={equipment === e.key} label={e.label} onPress={() => setEquipment(e.key)} />)}
        </View>

        <Text style={[styles.label, { color: c.ink }]}>Level</Text>
        <View style={styles.row}>
          {LEVELS.map((l) => <Chip key={l} active={level === l} label={l} onPress={() => setLevel(l)} />)}
        </View>

        <Text style={[styles.label, { color: c.ink }]}>Fokus (optional)</Text>
        <View style={styles.row}>
          {MUSCLES.map((m) => <Chip key={m} active={muscleFocus.includes(m)} label={m} onPress={() => toggleMuscle(m)} />)}
        </View>

        {/* Live preview */}
        <Card style={{ marginTop: 22 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink }}>{preview.title}</Text>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary }}>
              ~{preview.estimatedDurationMin} Min · Last {preview.estimatedLoad}
            </Text>
          </View>
          {preview.recoveryGated ? (
            <View style={[styles.gate, { borderColor: c.borderStrong }]}>
              <Feather name="shield" size={14} color={c.ink} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.ink, flex: 1, lineHeight: 17 }}>
                {preview.rationale}
              </Text>
            </View>
          ) : (
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 6, lineHeight: 18 }}>
              {preview.rationale}
            </Text>
          )}

          <View style={{ marginTop: 14, gap: 8 }}>
            {preview.blocks.map((b, i) => (
              <View key={i} style={[styles.blockRow, { borderColor: c.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>{b.name}</Text>
                  <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>
                    {b.muscleGroups.slice(0, 3).join(" · ")}
                    {b.supersetWith ? `  ·  Supersatz mit ${b.supersetWith}` : ""}
                  </Text>
                </View>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: c.secondary }}>
                  {b.sets.length}×{b.sets[0].reps ?? `${b.sets[0].durationSec}s`}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        <View style={{ height: 16 }} />
        <PrimaryButton label="Workout starten" icon="play" onPress={() => start(preview)} />

        {/* Templates */}
        <Text style={[styles.label, { color: c.ink, marginTop: 28 }]}>Oder Vorlage wählen</Text>
        <View style={{ gap: 10, marginTop: 4 }}>
          {WORKOUT_TEMPLATES.map((t) => (
            <Pressable
              key={t.id}
              onPress={() => start(templateToWorkout(t, level, today, recoverScore))}
              style={[styles.tpl, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>{t.title}</Text>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 2 }}>{t.subtitle}</Text>
              </View>
              <Feather name="play-circle" size={20} color={c.ink} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: "Inter_700Bold", fontSize: 28, letterSpacing: -0.5 },
  sub: { fontFamily: "Inter_400Regular", fontSize: 14, marginTop: 6, lineHeight: 20 },
  label: { fontFamily: "Inter_600SemiBold", fontSize: 13, marginTop: 22, marginBottom: 10 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 14 },
  gate: { flexDirection: "row", gap: 8, alignItems: "flex-start", borderWidth: 1, borderRadius: 12, padding: 10, marginTop: 10 },
  blockRow: { flexDirection: "row", alignItems: "center", gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  tpl: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderWidth: StyleSheet.hairlineWidth },
});
