// StandardMealsSection — reusable meal templates ("Standardmahlzeiten") inside
// the Fuel Track tab. One tap on "Schnell loggen" re-applies a template's
// summed macros as a FoodLog for today (same deterministic loop as every
// logged meal) and shows an undo-able toast. Templates can be created via the
// CreateStandardMealModal bottom sheet and deleted here — no editing (create +
// delete only by design). Strictly monochrome, reduced-motion aware.

import { Feather } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { CreateStandardMealModal } from "@/components/CreateStandardMealModal";
import { FeatureSection } from "@/components/pillars/parts";
import { showToast } from "@/components/StatusToast";
import { tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { QUICK_LOG_DEBOUNCE_MS } from "@/lib/standardMealUtils";
import type { StandardMeal } from "@/lib/types";

function QuickLogButton({ meal, onLogged }: { meal: StandardMeal; onLogged: () => void }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  // Briefly disable after a tap so an accidental double-tap can't log the
  // meal twice (the context guard is the source of truth; this is the visual).
  const [justLogged, setJustLogged] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const handlePress = () => {
    if (justLogged) return;
    setJustLogged(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setJustLogged(false), QUICK_LOG_DEBOUNCE_MS);
    onLogged();
  };

  const pressIn = () => {
    if (justLogged) return;
    tapFeedback();
    if (!reduce) scale.value = withSpring(0.94, { damping: 15, stiffness: 300 });
  };
  const pressOut = () => {
    if (!reduce) scale.value = withSpring(1, { damping: 12, stiffness: 260 });
  };

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={animStyle}>
      <Pressable
        onPress={handlePress}
        onPressIn={pressIn}
        onPressOut={pressOut}
        disabled={justLogged}
        style={[
          styles.quickLogBtn,
          { backgroundColor: c.ink },
          justLogged && { opacity: 0.55 },
        ]}
        accessibilityRole="button"
        accessibilityState={{ disabled: justLogged }}
        accessibilityLabel={`${meal.name} schnell loggen`}
      >
        <Feather name={justLogged ? "check" : "zap"} size={13} color={c.primaryForeground} />
        <Text style={[styles.quickLogLabel, { color: c.primaryForeground }]}>
          {justLogged ? "Geloggt" : "Schnell loggen"}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export function StandardMealsSection() {
  const c = useColors();
  const {
    standardMeals,
    addStandardMeal,
    updateStandardMeal,
    removeStandardMeal,
    restoreStandardMeal,
    logStandardMeal,
    removeFoodLog,
  } = useFoodLoop();
  const [createOpen, setCreateOpen] = useState(false);
  const [editMeal, setEditMeal] = useState<import("@/lib/types").StandardMeal | undefined>(undefined);

  // Delete with Undo: a stray tap on the "x" must never silently destroy a
  // carefully composed template. The toast's "Rückgängig" re-inserts the EXACT
  // same template (same id/createdAt), so nothing downstream changes.
  const deleteMeal = (meal: StandardMeal) => {
    removeStandardMeal(meal.id);
    showToast({
      message: `${meal.name} gelöscht`,
      detail: "Vorlage entfernt — Logs bleiben erhalten",
      icon: "trash-2",
      action: { label: "Rückgängig", onPress: () => restoreStandardMeal(meal) },
    });
  };

  const quickLog = (meal: StandardMeal) => {
    const logId = logStandardMeal(meal.id);
    if (!logId) return;
    showToast({
      message: `${meal.name} wurde getrackt`,
      detail: `${meal.estimatedKcal} kcal · ${meal.estimatedProtein} g Protein`,
      icon: "check",
      action: { label: "Rückgängig", onPress: () => removeFoodLog(logId) },
    });
  };

  return (
    <>
      <FeatureSection
        icon="bookmark"
        title="Standardmahlzeiten"
        tag={`${standardMeals.length}`}
        summary="Deine wiederkehrenden Mahlzeiten — mit einem Tap geloggt."
        defaultOpen
      >
        <Text style={[styles.bodyText, { color: c.secondary }]}>
          Speichere Mahlzeiten, die du regelmäßig isst, als Vorlage. „Schnell loggen" trägt die
          Makros sofort für heute ein — sie fließen live in den Biological Score.
        </Text>

        {standardMeals.length === 0 ? (
          <View style={[styles.emptyBox, { borderColor: c.border }]}>
            <Feather name="bookmark" size={18} color={c.tertiary} />
            <Text style={[styles.emptyText, { color: c.tertiary }]}>
              Noch keine Standardmahlzeiten — lege deine erste Vorlage an.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            {standardMeals.map((meal) => (
              <View key={meal.id} style={[styles.mealCard, { backgroundColor: c.surfaceSunken }]}>
                <View style={styles.mealHead}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.mealTitleRow}>
                      <Text style={[styles.mealName, { color: c.ink }]} numberOfLines={1}>
                        {meal.name}
                      </Text>
                      <View style={[styles.precisionTag, { borderColor: c.borderStrong }]}>
                        <Text style={[styles.precisionLabel, { color: c.tertiary }]}>
                          {meal.precision === "exact" ? "GENAU" : "CA."}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.mealMacros, { color: c.tertiary }]}>
                      {meal.estimatedKcal} kcal · {meal.estimatedProtein} g P ·{" "}
                      {meal.estimatedCarbs} g KH · {meal.estimatedFat} g F
                    </Text>
                    <Text style={[styles.mealIngredients, { color: c.tertiary }]} numberOfLines={1}>
                      {meal.ingredients.map((i) => i.name).join(" · ")}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
                    <Pressable
                      onPress={() => {
                        tapFeedback();
                        setEditMeal(meal);
                      }}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`${meal.name} bearbeiten`}
                    >
                      <Feather name="edit-2" size={15} color={c.tertiary} />
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        tapFeedback();
                        deleteMeal(meal);
                      }}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`${meal.name} löschen`}
                    >
                      <Feather name="x" size={16} color={c.tertiary} />
                    </Pressable>
                  </View>
                </View>
                <View style={{ flexDirection: "row", marginTop: 10 }}>
                  <QuickLogButton meal={meal} onLogged={() => quickLog(meal)} />
                </View>
              </View>
            ))}
          </View>
        )}

        <Pressable
          onPress={() => {
            tapFeedback();
            setCreateOpen(true);
          }}
          style={({ pressed }) => [
            styles.createBtn,
            { borderColor: c.borderStrong },
            pressed && { opacity: 0.7 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Neue Standardmahlzeit anlegen"
        >
          <Feather name="plus" size={14} color={c.ink} />
          <Text style={[styles.createLabel, { color: c.ink }]}>Neue Standardmahlzeit</Text>
        </Pressable>
      </FeatureSection>

      <CreateStandardMealModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onSave={(meal) => {
          addStandardMeal(meal);
          showToast({ message: `${meal.name} gespeichert`, icon: "bookmark" });
        }}
      />

      <CreateStandardMealModal
        visible={!!editMeal}
        initialMeal={editMeal}
        onClose={() => setEditMeal(undefined)}
        onSave={(patch) => {
          if (!editMeal) return;
          updateStandardMeal(editMeal.id, patch);
          showToast({ message: `${patch.name} aktualisiert`, icon: "check" });
          setEditMeal(undefined);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  bodyText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13.5,
    lineHeight: 20,
    marginBottom: 12,
  },
  emptyBox: {
    alignItems: "center",
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: "dashed",
    borderRadius: 14,
    paddingVertical: 22,
    paddingHorizontal: 16,
  },
  emptyText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12.5,
    textAlign: "center",
    lineHeight: 18,
  },
  mealCard: {
    borderRadius: 14,
    padding: 12,
  },
  mealHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  mealTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  mealName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14.5,
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  precisionTag: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  precisionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 9,
    letterSpacing: 0.8,
  },
  mealMacros: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    marginTop: 3,
  },
  mealIngredients: {
    fontFamily: "Inter_400Regular",
    fontSize: 11.5,
    marginTop: 2,
  },
  quickLogBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  quickLogLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12.5,
    letterSpacing: -0.1,
  },
  createBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    marginTop: 12,
  },
  createLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    letterSpacing: -0.1,
  },
});
