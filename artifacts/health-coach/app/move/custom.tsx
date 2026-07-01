// Custom workout builder — lets users pick exercises from the library,
// set target sets/reps/load, name the session, and start it.
// The resulting BuiltWorkout is passed to the existing workout player via
// moveStore so scoring is automatic (same path as builder-generated workouts).

import { Feather } from "@expo/vector-icons";
import { Stack, router } from "expo-router";
import React, { useState, useMemo, useCallback } from "react";
import {
  Alert,
  FlatList,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Card, PrimaryButton, tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { BuiltWorkout } from "@/lib/moveEngine";
import { setPendingWorkout } from "@/lib/moveStore";
import { exerciseProvider } from "@/lib/providers";
import { ExerciseCategory, WorkoutTemplate, WorkoutTemplateExercise } from "@/lib/types";

// ---------- local types ----------

interface ExerciseEntry {
  exerciseId: string;
  name: string;
  category: ExerciseCategory;
  targetSets: number;
  targetReps: number;
  targetWeightKg: number;
}

// ---------- helpers ----------

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

const LOAD_PER_SET_DEFAULT = 8;

function buildCustomWorkout(
  title: string,
  entries: ExerciseEntry[],
): BuiltWorkout {
  const blocks = entries.map((e) => ({
    exerciseId: e.exerciseId,
    name: e.name,
    muscleGroups: exerciseProvider.get(e.exerciseId)?.muscleGroups ?? [],
    sets: Array.from({ length: e.targetSets }, () => ({
      reps: e.targetReps,
      weightHint: e.targetWeightKg > 0 ? `${e.targetWeightKg} kg` : undefined,
      rpe: 7,
      restSec: 75,
    })),
  }));

  const estimatedLoad = entries.reduce(
    (sum, e) => sum + e.targetSets * (LOAD_PER_SET_DEFAULT + Math.round(e.targetWeightKg * 0.05)),
    0,
  );
  const estimatedDurationMin = Math.max(15, entries.reduce((s, e) => s + e.targetSets * 2, 10));

  return {
    title,
    goal: "ganzkörper",
    blocks,
    estimatedLoad,
    estimatedDurationMin,
    recoveryGated: false,
    rationale: "Eigenes Workout — selbst zusammengestellt.",
  };
}

// ---------- sub-components ----------

function NumberStepper({
  value,
  onMinus,
  onPlus,
  label,
  unit,
  c,
}: {
  value: number;
  onMinus: () => void;
  onPlus: () => void;
  label: string;
  unit: string;
  c: ReturnType<typeof useColors>;
}) {
  return (
    <View style={{ alignItems: "center", flex: 1 }}>
      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 10, color: c.tertiary, textTransform: "uppercase", letterSpacing: 0.5 }}>
        {label}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
        <Pressable onPress={onMinus} hitSlop={8}><Feather name="minus-circle" size={18} color={c.tertiary} /></Pressable>
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink, minWidth: 36, textAlign: "center", fontVariant: ["tabular-nums"] }}>
          {value}{unit ? <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>{unit}</Text> : null}
        </Text>
        <Pressable onPress={onPlus} hitSlop={8}><Feather name="plus-circle" size={18} color={c.ink} /></Pressable>
      </View>
    </View>
  );
}

export default function CustomWorkoutScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { saveWorkoutTemplate } = useFoodLoop();

  const [title, setTitle] = useState("Eigenes Workout");
  const [entries, setEntries] = useState<ExerciseEntry[]>([]);
  const [search, setSearch] = useState("");
  const [showPicker, setShowPicker] = useState(false);

  const exerciseResults = useMemo(() => {
    if (!showPicker) return [];
    return exerciseProvider.list({ search: search || undefined }).slice(0, 40);
  }, [search, showPicker]);

  const addExercise = useCallback((exerciseId: string) => {
    tapFeedback();
    const ex = exerciseProvider.get(exerciseId);
    if (!ex) return;
    setEntries((prev) => [
      ...prev,
      {
        exerciseId,
        name: ex.name,
        category: ex.category,
        targetSets: 3,
        targetReps: 10,
        targetWeightKg: 0,
      },
    ]);
    setShowPicker(false);
    setSearch("");
    Keyboard.dismiss();
  }, []);

  const patchEntry = useCallback(
    (idx: number, patch: Partial<ExerciseEntry>) =>
      setEntries((prev) => prev.map((e, i) => (i === idx ? { ...e, ...patch } : e))),
    [],
  );

  const removeEntry = useCallback(
    (idx: number) => setEntries((prev) => prev.filter((_, i) => i !== idx)),
    [],
  );

  const moveEntry = useCallback(
    (idx: number, dir: -1 | 1) =>
      setEntries((prev) => {
        const next = [...prev];
        const swap = idx + dir;
        if (swap < 0 || swap >= next.length) return prev;
        [next[idx], next[swap]] = [next[swap], next[idx]];
        return next;
      }),
    [],
  );

  const start = () => {
    if (entries.length === 0) {
      Alert.alert("Keine Übungen", "Füge mindestens eine Übung hinzu.");
      return;
    }
    tapFeedback();
    const workout = buildCustomWorkout(title.trim() || "Eigenes Workout", entries);
    setPendingWorkout(workout);
    router.push("/move/workout");
  };

  const saveAsTemplate = () => {
    if (entries.length === 0) {
      Alert.alert("Keine Übungen", "Füge mindestens eine Übung hinzu.");
      return;
    }
    const tplExercises: WorkoutTemplateExercise[] = entries.map((e) => ({
      exerciseId: e.exerciseId,
      name: e.name,
      targetSets: e.targetSets,
      targetReps: e.targetReps,
      targetWeightKg: e.targetWeightKg,
    }));
    const dominantCategory = entries[0]?.category ?? "strength";
    saveWorkoutTemplate({
      name: title.trim() || "Eigenes Workout",
      category: dominantCategory,
      exercises: tplExercises,
      estimatedDurationMin: Math.max(15, entries.reduce((s, e) => s + e.targetSets * 2, 10)),
    });
    Alert.alert("Vorlage gespeichert", `„${title.trim() || "Eigenes Workout"}" wurde als Vorlage gespeichert.`);
  };

  const bottomPad = (Platform.OS === "web" ? 40 : insets.bottom) + 24;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen options={{ title: "Eigenes Workout" }} />

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 40 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[s.heading, { color: c.ink }]}>Eigenes Workout</Text>
        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, marginTop: 4, lineHeight: 20 }}>
          Wähle Übungen, stelle Sätze/Wiederholungen ein und starte direkt.
        </Text>

        {/* Title */}
        <Text style={[s.label, { color: c.ink }]}>Name</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Workout-Name"
          placeholderTextColor={c.tertiary}
          style={[s.input, { backgroundColor: c.surface, borderColor: c.border, color: c.ink }]}
          returnKeyType="done"
          onSubmitEditing={Keyboard.dismiss}
        />

        {/* Exercise list */}
        {entries.length > 0 ? (
          <>
            <Text style={[s.label, { color: c.ink }]}>Übungen ({entries.length})</Text>
            <View style={{ gap: 10 }}>
              {entries.map((e, idx) => (
                <Card key={`${e.exerciseId}_${idx}`} style={{ padding: 14 }}>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>{e.name}</Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, marginTop: 1 }}>{e.category}</Text>
                    </View>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      <Pressable onPress={() => { tapFeedback(); moveEntry(idx, -1); }} hitSlop={8}>
                        <Feather name="arrow-up" size={16} color={idx === 0 ? c.borderStrong : c.ink} />
                      </Pressable>
                      <Pressable onPress={() => { tapFeedback(); moveEntry(idx, 1); }} hitSlop={8}>
                        <Feather name="arrow-down" size={16} color={idx === entries.length - 1 ? c.borderStrong : c.ink} />
                      </Pressable>
                      <Pressable onPress={() => { tapFeedback(); removeEntry(idx); }} hitSlop={8}>
                        <Feather name="x" size={16} color={c.tertiary} />
                      </Pressable>
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
                    <NumberStepper
                      label="Sätze"
                      value={e.targetSets}
                      unit=""
                      onMinus={() => patchEntry(idx, { targetSets: Math.max(1, e.targetSets - 1) })}
                      onPlus={() => patchEntry(idx, { targetSets: e.targetSets + 1 })}
                      c={c}
                    />
                    <NumberStepper
                      label="Wdh."
                      value={e.targetReps}
                      unit=""
                      onMinus={() => patchEntry(idx, { targetReps: Math.max(1, e.targetReps - 1) })}
                      onPlus={() => patchEntry(idx, { targetReps: e.targetReps + 1 })}
                      c={c}
                    />
                    <NumberStepper
                      label="Gewicht"
                      value={e.targetWeightKg}
                      unit=" kg"
                      onMinus={() => patchEntry(idx, { targetWeightKg: Math.max(0, e.targetWeightKg - 2.5) })}
                      onPlus={() => patchEntry(idx, { targetWeightKg: e.targetWeightKg + 2.5 })}
                      c={c}
                    />
                  </View>
                </Card>
              ))}
            </View>
          </>
        ) : (
          <View style={[s.empty, { borderColor: c.border, borderRadius: c.radiusLg }]}>
            <Feather name="plus-circle" size={28} color={c.tertiary} />
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.tertiary, marginTop: 10, textAlign: "center" }}>
              Noch keine Übungen.{"\n"}Tippe auf „Übung hinzufügen".
            </Text>
          </View>
        )}

        {/* Exercise picker toggle */}
        <Pressable
          onPress={() => { tapFeedback(); setShowPicker((v) => !v); }}
          style={[s.addBtn, { borderColor: c.borderStrong, borderRadius: c.radius }]}
        >
          <Feather name={showPicker ? "chevron-up" : "plus"} size={16} color={c.ink} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
            {showPicker ? "Schließen" : "Übung hinzufügen"}
          </Text>
        </Pressable>

        {/* Inline exercise picker */}
        {showPicker ? (
          <View style={{ marginTop: 8 }}>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Übung suchen…"
              placeholderTextColor={c.tertiary}
              style={[s.input, { backgroundColor: c.surface, borderColor: c.border, color: c.ink }]}
              autoFocus
            />
            <View style={[s.pickerList, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
              {exerciseResults.length === 0 ? (
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary, textAlign: "center", padding: 16 }}>
                  Keine Übungen gefunden
                </Text>
              ) : (
                exerciseResults.map((ex) => (
                  <Pressable
                    key={ex.id}
                    onPress={() => addExercise(ex.id)}
                    style={({ pressed }) => [
                      s.pickerRow,
                      { borderColor: c.border },
                      pressed && { backgroundColor: c.surfaceSunken },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>{ex.name}</Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
                        {ex.muscleGroups.slice(0, 3).join(" · ")}
                      </Text>
                    </View>
                    <Feather name="plus" size={16} color={c.tertiary} />
                  </Pressable>
                ))
              )}
            </View>
          </View>
        ) : null}

        {/* Summary */}
        {entries.length > 0 ? (
          <Card style={{ marginTop: 18, flexDirection: "row", gap: 20 }}>
            <View>
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.tertiary, textTransform: "uppercase", letterSpacing: 0.5 }}>Übungen</Text>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, marginTop: 2 }}>{entries.length}</Text>
            </View>
            <View>
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.tertiary, textTransform: "uppercase", letterSpacing: 0.5 }}>Sätze</Text>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, marginTop: 2 }}>
                {entries.reduce((s, e) => s + e.targetSets, 0)}
              </Text>
            </View>
            <View>
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.tertiary, textTransform: "uppercase", letterSpacing: 0.5 }}>Ca. Dauer</Text>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, marginTop: 2 }}>
                {Math.max(15, entries.reduce((s, e) => s + e.targetSets * 2, 10))} Min
              </Text>
            </View>
          </Card>
        ) : null}

        <View style={{ height: 18 }} />
        <PrimaryButton label="Workout starten" icon="play" onPress={start} />

        <Pressable
          onPress={() => { tapFeedback(); saveAsTemplate(); }}
          style={{ alignItems: "center", paddingVertical: 16 }}
        >
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.tertiary }}>
            Als Vorlage speichern
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  heading: { fontFamily: "Inter_700Bold", fontSize: 28, letterSpacing: -0.5 },
  label: { fontFamily: "Inter_600SemiBold", fontSize: 13, marginTop: 20, marginBottom: 8 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
  },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderStyle: "dashed",
    paddingVertical: 14,
    marginTop: 14,
  },
  empty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 36,
    marginTop: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: "dashed",
  },
  pickerList: {
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
    maxHeight: 300,
    overflow: "hidden",
  },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
