// CreateStandardMealModal — bottom sheet for building a new Standardmahlzeit
// (reusable meal template). Ingredients can be added via Barcode / Suche /
// Manuell / Foto (Barcode & Foto are demo placeholders — no real scanning or
// AI here). A Genau/Pi-mal-Daumen toggle records how precise the entry is and
// a live preview always shows the summed nutrition. Strictly monochrome,
// reduced-motion aware, German UI.

import { Feather } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  Dimensions,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurView } from "expo-blur";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import type { StandardMeal, StandardMealIngredient } from "@/lib/types";

const AnimatedBlurView = Animated.createAnimatedComponent(BlurView);

const WINDOW_HEIGHT = Dimensions.get("window").height;
const SHEET_MAX_HEIGHT = WINDOW_HEIGHT * 0.88;

// Local id helper — template ingredients only need uniqueness within the app.
let seq = 0;
function ingredientId() {
  seq += 1;
  return `smi-${Date.now().toString(36)}-${seq}`;
}

type EntryMethod = "barcode" | "search" | "manual" | "photo";

const METHODS: { key: EntryMethod; icon: React.ComponentProps<typeof Feather>["name"]; label: string }[] = [
  { key: "barcode", icon: "maximize", label: "Barcode" },
  { key: "search", icon: "search", label: "Suche" },
  { key: "manual", icon: "edit-3", label: "Manuell" },
  { key: "photo", icon: "camera", label: "Foto" },
];

// Small deterministic demo library for the Suche method (mock — no live API).
const SEARCH_LIBRARY: Omit<StandardMealIngredient, "id">[] = [
  { name: "Skyr natur (150 g)", kcal: 95, protein: 16, carbs: 6, fat: 0, fiber: 0 },
  { name: "Haferflocken (50 g)", kcal: 185, protein: 7, carbs: 30, fat: 4, fiber: 5 },
  { name: "Hähnchenbrust (150 g)", kcal: 165, protein: 35, carbs: 0, fat: 4, fiber: 0 },
  { name: "Vollkornbrot (1 Scheibe)", kcal: 100, protein: 4, carbs: 18, fat: 1, fiber: 3 },
  { name: "Ei, gekocht (1 Stück)", kcal: 78, protein: 6, carbs: 1, fat: 5, fiber: 0 },
  { name: "Banane (120 g)", kcal: 105, protein: 1, carbs: 27, fat: 0, fiber: 3 },
  { name: "Magerquark (200 g)", kcal: 140, protein: 24, carbs: 8, fat: 1, fiber: 0 },
  { name: "Lachsfilet (125 g)", kcal: 260, protein: 25, carbs: 0, fat: 17, fiber: 0 },
  { name: "Basmatireis, gekocht (180 g)", kcal: 230, protein: 5, carbs: 50, fat: 1, fiber: 1 },
  { name: "Brokkoli (150 g)", kcal: 50, protein: 4, carbs: 7, fat: 1, fiber: 4 },
  { name: "Mandeln (25 g)", kcal: 150, protein: 5, carbs: 3, fat: 13, fiber: 3 },
  { name: "Olivenöl (10 g)", kcal: 90, protein: 0, carbs: 0, fat: 10, fiber: 0 },
];

// Demo results the placeholder Barcode / Foto flows "recognize".
const BARCODE_DEMO: Omit<StandardMealIngredient, "id"> = {
  name: "Protein-Riegel (Demo-Scan)",
  kcal: 210,
  protein: 20,
  carbs: 18,
  fat: 7,
  fiber: 2,
};
const PHOTO_DEMO: Omit<StandardMealIngredient, "id"> = {
  name: "Bowl mit Gemüse (Demo-Foto)",
  kcal: 420,
  protein: 22,
  carbs: 45,
  fat: 15,
  fiber: 8,
};

interface Props {
  visible: boolean;
  onClose: () => void;
  onSave: (meal: Omit<StandardMeal, "id" | "createdAt">) => void;
  /** When provided the sheet opens in edit mode with these values pre-filled. */
  initialMeal?: StandardMeal;
}

export function CreateStandardMealModal({ visible, onClose, onSave, initialMeal }: Props) {
  const c = useColors();
  const reduce = useReducedMotion();
  const insets = useSafeAreaInsets();

  const isEdit = !!initialMeal;

  const [name, setName] = useState("");
  const [ingredients, setIngredients] = useState<StandardMealIngredient[]>([]);
  const [precision, setPrecision] = useState<StandardMeal["precision"]>("exact");
  const [method, setMethod] = useState<EntryMethod>("search");

  // Suche state
  const [query, setQuery] = useState("");
  // Manuell state
  const [mName, setMName] = useState("");
  const [mKcal, setMKcal] = useState("");
  const [mProtein, setMProtein] = useState("");
  const [mCarbs, setMCarbs] = useState("");
  const [mFat, setMFat] = useState("");
  const [mFiber, setMFiber] = useState("");

  const translateY = useSharedValue(700);
  const backdropOpacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      backdropOpacity.value = withTiming(1, { duration: reduce ? 140 : 240 });
      translateY.value = reduce ? 0 : withSpring(0, { damping: 22, stiffness: 260, mass: 1 });
    } else {
      backdropOpacity.value = withTiming(0, { duration: reduce ? 120 : 200 });
      translateY.value = reduce ? 700 : withSpring(700, { damping: 28, stiffness: 320 });
    }
  }, [visible, translateY, backdropOpacity, reduce]);

  // Seed form values each time the sheet opens — pre-fill when editing.
  useEffect(() => {
    if (visible) {
      setName(initialMeal?.name ?? "");
      setIngredients(initialMeal?.ingredients ?? []);
      setPrecision(initialMeal?.precision ?? "exact");
      setMethod("search");
      setQuery("");
      setMName("");
      setMKcal("");
      setMProtein("");
      setMCarbs("");
      setMFat("");
      setMFiber("");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const close = () => {
    tapFeedback();
    backdropOpacity.value = withTiming(0, { duration: reduce ? 120 : 180 });
    if (reduce) {
      translateY.value = 600;
      setTimeout(onClose, 130);
      return;
    }
    translateY.value = withTiming(600, { duration: 220, easing: Easing.in(Easing.cubic) });
    setTimeout(onClose, 220);
  };

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const totals = useMemo(
    () =>
      ingredients.reduce(
        (acc, i) => ({
          kcal: acc.kcal + i.kcal,
          protein: acc.protein + i.protein,
          carbs: acc.carbs + i.carbs,
          fat: acc.fat + i.fat,
          fiber: acc.fiber + (i.fiber ?? 0),
        }),
        { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
      ),
    [ingredients],
  );

  const addIngredient = (base: Omit<StandardMealIngredient, "id">) => {
    tapFeedback();
    setIngredients((prev) => [...prev, { ...base, id: ingredientId() }]);
  };

  const removeIngredient = (id: string) => {
    tapFeedback();
    setIngredients((prev) => prev.filter((i) => i.id !== id));
  };

  const addManual = () => {
    const nm = mName.trim();
    if (!nm) return;
    addIngredient({
      name: nm,
      kcal: Math.max(0, Math.round(parseFloat(mKcal) || 0)),
      protein: Math.max(0, Math.round(parseFloat(mProtein) || 0)),
      carbs: Math.max(0, Math.round(parseFloat(mCarbs) || 0)),
      fat: Math.max(0, Math.round(parseFloat(mFat) || 0)),
      fiber: Math.max(0, Math.round(parseFloat(mFiber) || 0)),
    });
    setMName("");
    setMKcal("");
    setMProtein("");
    setMCarbs("");
    setMFat("");
    setMFiber("");
  };

  const canSave = name.trim().length > 0 && ingredients.length > 0;

  const handleSave = () => {
    if (!canSave) return;
    tapFeedback();
    onSave({
      name: name.trim(),
      ingredients,
      estimatedKcal: totals.kcal,
      estimatedProtein: totals.protein,
      estimatedCarbs: totals.carbs,
      estimatedFat: totals.fat,
      estimatedFiber: totals.fiber,
      precision,
    });
    close();
  };

  const filtered = query.trim()
    ? SEARCH_LIBRARY.filter((i) => i.name.toLowerCase().includes(query.trim().toLowerCase()))
    : SEARCH_LIBRARY.slice(0, 6);

  const inputStyle = [
    styles.input,
    { backgroundColor: c.surfaceSunken, color: c.ink, borderColor: c.border },
  ];

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <View style={StyleSheet.absoluteFill}>
        <AnimatedBlurView
          intensity={Platform.OS === "web" ? 0 : 28}
          tint="dark"
          style={[StyleSheet.absoluteFill, backdropStyle]}
        >
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.30)" }]}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel="Standardmahlzeit-Editor schließen"
            />
          </View>
        </AnimatedBlurView>

        <Animated.View
          style={[styles.sheet, { backgroundColor: c.surface, maxHeight: SHEET_MAX_HEIGHT }, sheetStyle]}
        >
          <View style={styles.handleArea}>
            <View style={[styles.handle, { backgroundColor: c.g6 }]} />
          </View>

          <View style={styles.titleRow}>
            <Text style={[styles.titleText, { color: c.ink }]}>
              {isEdit ? "Vorlage bearbeiten" : "Neue Standardmahlzeit"}
            </Text>
            <Pressable onPress={close} hitSlop={8} accessibilityRole="button" accessibilityLabel="Schließen">
              <Feather name="x" size={22} color={c.tertiary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 20) }}
          >
            {/* Name */}
            <Text style={[styles.fieldLabel, { color: c.secondary }]}>Name</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="z. B. Mein Frühstück"
              placeholderTextColor={c.tertiary}
              style={inputStyle}
            />

            {/* Entry method */}
            <Text style={[styles.fieldLabel, { color: c.secondary, marginTop: 16 }]}>Zutaten hinzufügen</Text>
            <View style={[styles.methodRow, { backgroundColor: c.surfaceSunken }]}>
              {METHODS.map((m) => {
                const on = m.key === method;
                return (
                  <Pressable
                    key={m.key}
                    onPress={() => {
                      tapFeedback();
                      setMethod(m.key);
                    }}
                    style={[styles.methodTab, on && { backgroundColor: c.surface, borderColor: c.border }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Zutat via ${m.label} hinzufügen`}
                  >
                    <Feather name={m.icon} size={14} color={on ? c.ink : c.tertiary} />
                    <Text
                      style={[
                        styles.methodLabel,
                        { color: on ? c.ink : c.tertiary },
                        on && { fontFamily: "Inter_600SemiBold" },
                      ]}
                    >
                      {m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Method body */}
            {method === "barcode" ? (
              <Pressable
                onPress={() => addIngredient(BARCODE_DEMO)}
                style={({ pressed }) => [
                  styles.placeholderCard,
                  { borderColor: c.border, backgroundColor: c.surfaceSunken },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Feather name="maximize" size={20} color={c.ink} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.placeholderTitle, { color: c.ink }]}>Barcode scannen (Demo)</Text>
                  <Text style={[styles.placeholderSub, { color: c.tertiary }]}>
                    Tippen fügt ein Beispiel-Produkt hinzu — echter Scan folgt.
                  </Text>
                </View>
                <Feather name="plus-circle" size={18} color={c.ink} />
              </Pressable>
            ) : null}

            {method === "photo" ? (
              <Pressable
                onPress={() => addIngredient(PHOTO_DEMO)}
                style={({ pressed }) => [
                  styles.placeholderCard,
                  { borderColor: c.border, backgroundColor: c.surfaceSunken },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Feather name="camera" size={20} color={c.ink} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.placeholderTitle, { color: c.ink }]}>Foto analysieren (Demo)</Text>
                  <Text style={[styles.placeholderSub, { color: c.tertiary }]}>
                    Tippen fügt eine Beispiel-Schätzung hinzu — echte KI-Analyse folgt.
                  </Text>
                </View>
                <Feather name="plus-circle" size={18} color={c.ink} />
              </Pressable>
            ) : null}

            {method === "search" ? (
              <View style={{ marginTop: 10 }}>
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Lebensmittel suchen…"
                  placeholderTextColor={c.tertiary}
                  style={inputStyle}
                />
                <View style={{ marginTop: 8, gap: 6 }}>
                  {filtered.map((item) => (
                    <Pressable
                      key={item.name}
                      onPress={() => addIngredient(item)}
                      style={({ pressed }) => [
                        styles.searchRow,
                        { borderColor: c.border },
                        pressed && { backgroundColor: c.backgroundAlt },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.searchName, { color: c.ink }]}>{item.name}</Text>
                        <Text style={[styles.searchMacros, { color: c.tertiary }]}>
                          {item.kcal} kcal · {item.protein} g P · {item.carbs} g KH · {item.fat} g F
                        </Text>
                      </View>
                      <Feather name="plus" size={16} color={c.ink} />
                    </Pressable>
                  ))}
                  {filtered.length === 0 ? (
                    <Text style={[styles.searchMacros, { color: c.tertiary, paddingVertical: 8 }]}>
                      Keine Treffer — probiere „Manuell" für eigene Zutaten.
                    </Text>
                  ) : null}
                </View>
              </View>
            ) : null}

            {method === "manual" ? (
              <View style={{ marginTop: 10, gap: 8 }}>
                <TextInput
                  value={mName}
                  onChangeText={setMName}
                  placeholder="Zutat, z. B. Skyr (300 g)"
                  placeholderTextColor={c.tertiary}
                  style={inputStyle}
                />
                <View style={styles.macroInputsRow}>
                  <TextInput value={mKcal} onChangeText={setMKcal} keyboardType="numeric" placeholder="kcal" placeholderTextColor={c.tertiary} style={[...inputStyle, styles.macroInput]} />
                  <TextInput value={mProtein} onChangeText={setMProtein} keyboardType="numeric" placeholder="P g" placeholderTextColor={c.tertiary} style={[...inputStyle, styles.macroInput]} />
                  <TextInput value={mCarbs} onChangeText={setMCarbs} keyboardType="numeric" placeholder="KH g" placeholderTextColor={c.tertiary} style={[...inputStyle, styles.macroInput]} />
                  <TextInput value={mFat} onChangeText={setMFat} keyboardType="numeric" placeholder="F g" placeholderTextColor={c.tertiary} style={[...inputStyle, styles.macroInput]} />
                  <TextInput value={mFiber} onChangeText={setMFiber} keyboardType="numeric" placeholder="Bal. g" placeholderTextColor={c.tertiary} style={[...inputStyle, styles.macroInput]} />
                </View>
                <Pressable
                  onPress={() => {
                    tapFeedback();
                    addManual();
                  }}
                  disabled={!mName.trim()}
                  style={({ pressed }) => [
                    styles.addManualBtn,
                    { borderColor: c.borderStrong, opacity: !mName.trim() ? 0.4 : pressed ? 0.7 : 1 },
                  ]}
                >
                  <Feather name="plus" size={14} color={c.ink} />
                  <Text style={[styles.addManualLabel, { color: c.ink }]}>Zutat hinzufügen</Text>
                </Pressable>
              </View>
            ) : null}

            {/* Ingredient list */}
            {ingredients.length ? (
              <View style={{ marginTop: 16, gap: 6 }}>
                <Text style={[styles.fieldLabel, { color: c.secondary }]}>
                  Zutaten ({ingredients.length})
                </Text>
                {ingredients.map((i) => (
                  <View key={i.id} style={[styles.ingredientRow, { backgroundColor: c.surfaceSunken }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.searchName, { color: c.ink }]}>{i.name}</Text>
                      <Text style={[styles.searchMacros, { color: c.tertiary }]}>
                        {i.kcal} kcal · {i.protein} g P · {i.carbs} g KH · {i.fat} g F
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => removeIngredient(i.id)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`${i.name} entfernen`}
                    >
                      <Feather name="x" size={16} color={c.tertiary} />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Precision toggle */}
            <Text style={[styles.fieldLabel, { color: c.secondary, marginTop: 16 }]}>Genauigkeit</Text>
            <View style={[styles.methodRow, { backgroundColor: c.surfaceSunken }]}>
              {(
                [
                  { key: "exact", label: "Genau" },
                  { key: "rough", label: "Pi mal Daumen" },
                ] as const
              ).map((p) => {
                const on = precision === p.key;
                return (
                  <Pressable
                    key={p.key}
                    onPress={() => {
                      tapFeedback();
                      setPrecision(p.key);
                    }}
                    style={[styles.methodTab, on && { backgroundColor: c.surface, borderColor: c.border }]}
                  >
                    <Text
                      style={[
                        styles.methodLabel,
                        { color: on ? c.ink : c.tertiary },
                        on && { fontFamily: "Inter_600SemiBold" },
                      ]}
                    >
                      {p.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Live preview */}
            <View style={[styles.previewCard, { backgroundColor: withAlpha(c.ink, 0.05), borderColor: c.border }]}>
              <Text style={[styles.previewLabel, { color: c.tertiary }]}>NÄHRWERT-VORSCHAU</Text>
              <View style={styles.previewRow}>
                <View style={styles.previewItem}>
                  <Text style={[styles.previewValue, { color: c.ink }]}>{totals.kcal}</Text>
                  <Text style={[styles.previewUnit, { color: c.tertiary }]}>kcal</Text>
                </View>
                <View style={styles.previewItem}>
                  <Text style={[styles.previewValue, { color: c.ink }]}>{totals.protein} g</Text>
                  <Text style={[styles.previewUnit, { color: c.tertiary }]}>Protein</Text>
                </View>
                <View style={styles.previewItem}>
                  <Text style={[styles.previewValue, { color: c.ink }]}>{totals.carbs} g</Text>
                  <Text style={[styles.previewUnit, { color: c.tertiary }]}>Kohlenh.</Text>
                </View>
                <View style={styles.previewItem}>
                  <Text style={[styles.previewValue, { color: c.ink }]}>{totals.fat} g</Text>
                  <Text style={[styles.previewUnit, { color: c.tertiary }]}>Fett</Text>
                </View>
                <View style={styles.previewItem}>
                  <Text style={[styles.previewValue, { color: c.ink }]}>{totals.fiber} g</Text>
                  <Text style={[styles.previewUnit, { color: c.tertiary }]}>Ballast.</Text>
                </View>
              </View>
              {precision === "rough" ? (
                <Text style={[styles.previewNote, { color: c.tertiary }]}>
                  Pi-mal-Daumen-Schätzung — Werte sind Näherungen.
                </Text>
              ) : null}
            </View>

            {/* Save */}
            <Pressable
              onPress={handleSave}
              disabled={!canSave}
              style={({ pressed }) => [
                styles.saveBtn,
                { backgroundColor: c.ink, opacity: !canSave ? 0.35 : pressed ? 0.85 : 1 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Standardmahlzeit speichern"
            >
              <Text style={[styles.saveLabel, { color: c.primaryForeground }]}>Speichern</Text>
            </Pressable>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: -10 },
    elevation: 20,
    overflow: "hidden",
  },
  handleArea: {
    alignItems: "center",
    paddingTop: 12,
    paddingBottom: 4,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  titleText: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    letterSpacing: -0.3,
  },
  fieldLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: "Inter_500Medium",
    fontSize: 14,
  },
  methodRow: {
    flexDirection: "row",
    borderRadius: 14,
    padding: 4,
    gap: 2,
  },
  methodTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "transparent",
  },
  methodLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    letterSpacing: -0.1,
  },
  placeholderCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 14,
    marginTop: 10,
  },
  placeholderTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    letterSpacing: -0.1,
  },
  placeholderSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  searchName: {
    fontFamily: "Inter_500Medium",
    fontSize: 13.5,
    letterSpacing: -0.1,
  },
  searchMacros: {
    fontFamily: "Inter_400Regular",
    fontSize: 11.5,
    marginTop: 2,
  },
  macroInputsRow: {
    flexDirection: "row",
    gap: 6,
  },
  macroInput: {
    flex: 1,
    paddingHorizontal: 8,
    fontSize: 12.5,
    textAlign: "center",
  },
  addManualBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
  },
  addManualLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    letterSpacing: -0.1,
  },
  ingredientRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  previewCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 16,
    marginTop: 16,
  },
  previewLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10.5,
    letterSpacing: 1.1,
  },
  previewRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 10,
  },
  previewItem: {
    alignItems: "center",
    flex: 1,
  },
  previewValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    letterSpacing: -0.3,
  },
  previewUnit: {
    fontFamily: "Inter_400Regular",
    fontSize: 10.5,
    marginTop: 2,
  },
  previewNote: {
    fontFamily: "Inter_400Regular",
    fontSize: 11.5,
    marginTop: 10,
    lineHeight: 16,
  },
  saveBtn: {
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 18,
  },
  saveLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    letterSpacing: -0.2,
  },
});
