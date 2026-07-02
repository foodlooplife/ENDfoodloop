import { Feather } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { Stack, router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Card, PrimaryButton, tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { exerciseProvider } from "@/lib/providers";
import { QUICK_LOG_DEBOUNCE_MS } from "@/lib/standardMealUtils";

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export default function ExerciseDetailScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { logWorkoutSession } = useFoodLoop();
  const ex = id ? exerciseProvider.get(id) : undefined;

  // Briefly disable after a tap so a fast double-tap can't log the same
  // workout twice.  The context guard (isDuplicateWorkoutQuickLog) is the
  // source of truth; this is the complementary visual / UX layer.
  const [justLogged, setJustLogged] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  if (!ex) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, alignItems: "center", justifyContent: "center" }}>
        <Stack.Screen options={{ title: "Übung" }} />
        <Text style={{ fontFamily: "Inter_600SemiBold", color: c.secondary }}>Übung nicht gefunden.</Text>
      </View>
    );
  }

  const chips = [
    ex.category,
    ex.difficulty,
    ...(ex.equipment.length ? ex.equipment : ["Körpergewicht"]),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen options={{ title: ex.name }} />
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: (Platform.OS === "web" ? 40 : insets.bottom) + 120 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Opens a YouTube technique search for this exercise. */}
        <Pressable
          onPress={() => {
            tapFeedback();
            WebBrowser.openBrowserAsync(
              `https://www.youtube.com/results?search_query=${encodeURIComponent(ex.name + " Übung Technik")}`,
            );
          }}
          style={({ pressed }) => [
            styles.media,
            { backgroundColor: c.surfaceSunken, borderColor: c.borderStrong, borderRadius: c.radiusLg, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}>
            <Feather name="play" size={22} color="#fff" />
          </View>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink, marginTop: 12 }}>
            Technik-Video ansehen
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, marginTop: 3 }}>
            Öffnet YouTube · {ex.name}
          </Text>
        </Pressable>

        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 26, color: c.ink, letterSpacing: -0.5, marginTop: 18 }}>
          {ex.name}
        </Text>

        <View style={styles.chipRow}>
          {chips.map((t, i) => (
            <View key={i} style={[styles.chip, { borderColor: c.border, backgroundColor: c.surface }]}>
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>{t}</Text>
            </View>
          ))}
        </View>

        <Card style={{ marginTop: 18 }}>
          <Text style={styles.h}>Zielmuskulatur</Text>
          <Text style={[styles.body, { color: c.secondary }]}>{ex.muscleGroups.join(" · ")}</Text>
          <View style={{ height: 14 }} />
          <Text style={styles.h}>Belastung pro Satz</Text>
          <Text style={[styles.body, { color: c.secondary }]}>≈ {ex.loadPerSet} Last-Einheiten</Text>
        </Card>

        <Text style={[styles.sectionTitle, { color: c.ink }]}>Ausführung</Text>
        <View style={{ gap: 10 }}>
          {ex.instructions.map((step, i) => (
            <View key={i} style={[styles.stepRow, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
              <View style={[styles.stepNum, { borderColor: c.borderStrong }]}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 12, color: c.ink }}>{i + 1}</Text>
              </View>
              <Text style={[styles.body, { color: c.ink, flex: 1 }]}>{step}</Text>
            </View>
          ))}
        </View>

        {ex.contraindications.length ? (
          <View style={[styles.warn, { backgroundColor: c.ink, borderRadius: c.radius }]}>
            <Feather name="alert-triangle" size={16} color="#fff" />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: "#fff" }}>Vorsicht / nicht geeignet bei</Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: "#fff", marginTop: 4, lineHeight: 18 }}>
                {ex.contraindications.join(" · ")}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={{ height: 24 }} />
        <PrimaryButton
          label={justLogged ? "Geloggt ✓" : "Schnell loggen (3 Sätze)"}
          icon={justLogged ? "check" : "check-circle"}
          disabled={justLogged}
          onPress={() => {
            if (justLogged) return;
            tapFeedback();
            setJustLogged(true);
            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => setJustLogged(false), QUICK_LOG_DEBOUNCE_MS);
            logWorkoutSession({
              title: ex.name,
              category: ex.category,
              sets: [
                { id: uid(), exerciseId: ex.id, reps: 10, rpe: 7, done: true },
                { id: uid(), exerciseId: ex.id, reps: 10, rpe: 7, done: true },
                { id: uid(), exerciseId: ex.id, reps: 10, rpe: 8, done: true },
              ],
              durationMin: 15,
              load: Math.round(ex.loadPerSet * 3),
              completed: true,
            });
            router.back();
          }}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  media: { height: 170, alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  chip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  h: { fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#1D1D1F" },
  body: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 21 },
  sectionTitle: { fontFamily: "Inter_700Bold", fontSize: 18, marginTop: 24, marginBottom: 12, letterSpacing: -0.3 },
  stepRow: { flexDirection: "row", gap: 12, alignItems: "flex-start", padding: 14, borderWidth: StyleSheet.hairlineWidth },
  stepNum: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  warn: { flexDirection: "row", gap: 12, alignItems: "flex-start", padding: 16, marginTop: 20 },
});
