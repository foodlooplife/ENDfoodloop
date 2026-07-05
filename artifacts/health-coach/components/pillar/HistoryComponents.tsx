import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { buildFuelExplanation, fuelIntakeBadge } from "@/lib/fuelExplanations";
import {
  buildSupplementAliasIndex,
  computeActiveLoops,
  pillarLabel,
  resolveCurrentSupplementName,
} from "@/lib/loopEngine";
import { PROTOCOL_LIBRARY } from "@/lib/data/protocols";
import type { FoodLog, PillarKey } from "@/lib/types";
import { tapFeedback } from "@/components/ui";
import { styles } from "./pillarStyles";
import { addDaysIso } from "./pillarUtils";

// ============================================================
export function LoopSuggestionCards({ pillarKey }: { pillarKey: PillarKey }) {
  const c = useColors();
  const {
    loopSuggestions,
    activateLoopSuggestion,
    dismissLoopSuggestion,
    addFuelIntake,
    fuelIntakes,
    userSupplements,
    today,
  } = useFoodLoop();

  const pending = loopSuggestions.filter(
    (s) => s.pillar === pillarKey && s.activatedAt === undefined,
  );
  // Alias-aware: renamed stack supplements keep counting toward the streak
  // even though past intakes retain the old label (history stays honest).
  const activeLoops = computeActiveLoops(
    loopSuggestions.filter((s) => s.pillar === pillarKey),
    fuelIntakes,
    today.date,
    buildSupplementAliasIndex(userSupplements),
  );

  if (pending.length === 0 && activeLoops.length === 0) return null;

  return (
    <View style={{ gap: 8 }}>
      {activeLoops.map((loop) => (
        <View
          key={loop.suggestion.id}
          style={[styles.loopActiveCard, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}
        >
          <Feather name="zap" size={14} color={c.ink} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.loopActiveTitle, { color: c.ink }]}>
              Loop aktiv: {loop.suggestion.label}
            </Text>
            <Text style={[styles.loopActiveSub, { color: c.secondary }]}>
              {loop.streak} Tag{loop.streak === 1 ? "" : "e"} in Folge — weiter so!
            </Text>
          </View>
        </View>
      ))}
      {pending.map((s) => (
        <View
          key={s.id}
          style={[styles.loopCard, { backgroundColor: c.surface, borderColor: c.border }]}
        >
          <View style={styles.loopCardHeader}>
            <View style={styles.loopCardLeft}>
              <Feather name="activity" size={14} color={c.secondary} />
              <View>
                <Text style={[styles.loopCardTitle, { color: c.ink }]}>{s.label}</Text>
                <Text style={[styles.loopCardSub, { color: c.tertiary }]}>
                  {pillarLabel(s.pillar)} · {s.source === "shop" ? "Aus deiner Bestellung" : "Aus deiner Buchung"}
                </Text>
              </View>
            </View>
            <Pressable onPress={() => dismissLoopSuggestion(s.id)} hitSlop={10}>
              <Feather name="x" size={16} color={c.tertiary} />
            </Pressable>
          </View>
          <Pressable
            onPress={() => {
              tapFeedback();
              activateLoopSuggestion(s.id);
              if (s.trackingType === "supplement") {
                addFuelIntake({ kind: "supplement", label: s.label, amount: 1 });
              }
            }}
            style={[styles.loopCardCta, { backgroundColor: c.ink }]}
          >
            <Text style={styles.loopCardCtaTxt}>
              {s.trackingType === "supplement" ? "Heute geloggt — Loop starten" : "Session erfassen"}
            </Text>
            <Feather name="check" size={14} color="#fff" />
          </Pressable>
        </View>
      ))}
    </View>
  );
}


// Maps a FoodLog source to its Verlauf badge (label + icon). Photo-logged
// items get a camera icon so users can spot AI-analyzed meals at a glance.
function foodLogSourceBadge(
  source: FoodLog["source"],
): { label: string; icon: keyof typeof Feather.glyphMap } | undefined {
  switch (source) {
    case "photo":
      return { label: "Foto-KI", icon: "camera" };
    case "barcode":
      return { label: "Barcode", icon: "maximize" };
    case "search":
      return { label: "Datenbank", icon: "search" };
    case "favorite":
      return { label: "Favorit", icon: "star" };
    case "library":
      return { label: "Bibliothek", icon: "book-open" };
    default:
      return undefined;
  }
}

// ============================================================
// History: logged sessions / meals / protocols per pillar
// ============================================================
// HH:mm clock label from a timestamp.
function clockHM(at: number): string {
  const d = new Date(at);
  return `${d.getHours().toString().padStart(2, "0")}:${d
    .getMinutes()
    .toString()
    .padStart(2, "0")}`;
}

const de1 = (v: number) => v.toFixed(1).replace(".", ",");

type HistoryEntry = {
  id: string;
  at: number;
  date: string;
  title: string;
  meta: string;
  badge?: { label: string; icon: keyof typeof Feather.glyphMap };
  /** HH:mm — present on Fuel entries; gives the chronicle its timeline. */
  time?: string;
  /** Deterministic German explanation — present makes the row expandable. */
  explanation?: string;
  /** Captured Foto-KI thumbnails (data URIs). */
  photoUris?: string[];
  /** Macro totals for the day-header summary (Fuel only). */
  protein?: number;
  calories?: number;
  /** Original FoodLog — present enables the edit sheet on this entry. */
  foodLog?: FoodLog;
  /** True hides the delete button (e.g. today's check-in — not removable). */
  hideRemove?: boolean;
  /** Post-session feeling ("ruhiger" | "gleich" | "unruhiger") — shown as its own dezent line. */
  feeling?: "ruhiger" | "gleich" | "unruhiger";
  onRemove: () => void;
};

function feelingLabel(f: "ruhiger" | "gleich" | "unruhiger"): string {
  return f.charAt(0).toUpperCase() + f.slice(1);
}

// ── Day label helper (Heute / Gestern / "12. Juli") ──────────────────────────
function histDayLabel(date: string, todayDate: string): string {
  const yesterday = addDaysIso(todayDate, -1);
  if (date === todayDate) return "Heute";
  if (date === yesterday) return "Gestern";
  const d = new Date(`${date}T00:00:00Z`);
  return d.toLocaleDateString("de-DE", { day: "numeric", month: "long", timeZone: "UTC" });
}

// ── Collapsible day section ───────────────────────────────────────────────────
function DaySection({
  date,
  todayDate,
  entries,
  pk,
}: {
  date: string;
  todayDate: string;
  entries: HistoryEntry[];
  pk: PillarKey;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(true);
  const anim = useSharedValue(1);

  const toggle = () => {
    tapFeedback();
    const next = !open;
    setOpen(next);
    if (!reduce) anim.value = withTiming(next ? 1 : 0, { duration: 220 });
    else anim.value = next ? 1 : 0;
  };

  const contentStyle = useAnimatedStyle(() => ({
    maxHeight: interpolate(anim.value, [0, 1], [0, 4000]),
    overflow: "hidden",
    opacity: anim.value,
  }));

  const dayLabel = histDayLabel(date, todayDate);
  const totalProtein = entries.reduce((s, e) => s + (e.protein ?? 0), 0);
  const totalCalories = entries.reduce((s, e) => s + (e.calories ?? 0), 0);
  const hasMacros = pk === "fuel" && totalCalories > 0;

  return (
    <View style={{ gap: 8 }}>
      <Pressable
        onPress={toggle}
        style={[styles.dayHeader, { borderColor: c.border }]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${dayLabel} ${open ? "einklappen" : "ausklappen"}`}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.dayHeaderLabel, { color: c.ink }]}>{dayLabel}</Text>
          {hasMacros ? (
            <Text style={[styles.dayHeaderMeta, { color: c.tertiary }]}>
              {totalProtein} g P · {totalCalories} kcal
            </Text>
          ) : null}
        </View>
        <Feather
          name={open ? "chevron-up" : "chevron-down"}
          size={15}
          color={c.tertiary}
        />
      </Pressable>

      <Animated.View style={contentStyle}>
        <View style={{ gap: 8 }}>
          {entries.map((e) =>
            e.explanation ? (
              <FuelHistoryRow key={e.id} entry={e} />
            ) : (
              <View
                key={e.id}
                style={[styles.libRow, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.histTitleRow}>
                    <Text style={[styles.libTitle, { color: c.ink }]}>{e.title}</Text>
                    {e.badge ? (
                      <View style={[styles.sourceBadge, { borderColor: c.borderStrong }]}>
                        <Feather name={e.badge.icon} size={10} color={c.secondary} />
                        <Text style={[styles.sourceBadgeText, { color: c.secondary }]}>{e.badge.label}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[styles.libMeta, { color: c.tertiary }]}>{e.meta}</Text>
                  <Text style={[styles.libMeta, { color: c.tertiary }]}>{e.time ? `${e.time} Uhr` : e.date}</Text>
                  {e.feeling ? (
                    <Text style={[styles.libMeta, { color: c.tertiary, marginTop: 2 }]}>
                      Feedback danach: {feelingLabel(e.feeling)}
                    </Text>
                  ) : null}
                </View>
                {e.hideRemove ? null : (
                  <Pressable
                    onPress={() => { tapFeedback(); e.onRemove(); }}
                    hitSlop={8}
                    style={({ pressed }) => [styles.histDel, { opacity: pressed ? 0.6 : 1 }]}
                    accessibilityRole="button"
                    accessibilityLabel="Eintrag entfernen"
                  >
                    <Feather name="x" size={16} color={c.tertiary} />
                  </Pressable>
                )}
              </View>
            ),
          )}
        </View>
      </Animated.View>
    </View>
  );
}

export function HistoryTab({ pk }: { pk: PillarKey }) {
  const c = useColors();
  const {
    today: todayMetrics,
    workoutSessions,
    runSessions,
    foodLogs,
    mealPlanLogs,
    fuelIntakes,
    protocolCompletions,
    removeWorkoutSession,
    removeRunSession,
    removeFoodLog,
    removeMealPlanLog,
    removeFuelIntake,
    removeProtocolCompletion,
    userSupplements,
    checkin,
    checkinHistory,
  } = useFoodLoop();

  const todayDate = todayMetrics.date;
  const entries: HistoryEntry[] = [];

  if (pk === "move") {
    for (const s of workoutSessions) {
      entries.push({
        id: s.id,
        at: s.at,
        date: s.date,
        title: s.title,
        meta: `${s.category} · ${s.durationMin} Min · Last ${s.load}`,
        onRemove: () => removeWorkoutSession(s.id),
      });
    }
    for (const r of runSessions) {
      entries.push({
        id: r.id,
        at: r.at,
        date: r.date,
        title: `Lauf · ${r.kind}`,
        meta: `${r.distanceKm.toFixed(1)} km · ${r.durationMin} Min · Last ${r.load}`,
        onRemove: () => removeRunSession(r.id),
      });
    }
  }
  if (pk === "fuel") {
    // Foto/Barcode/Suche food logs.
    for (const f of foodLogs) {
      entries.push({
        id: f.id,
        at: f.at,
        date: f.date,
        title: f.name,
        meta: `${f.mealType} · ${f.protein} g P · ${f.fiber} g Ballast · ${f.calories} kcal`,
        badge: foodLogSourceBadge(f.source),
        time: clockHM(f.at),
        explanation: buildFuelExplanation({ type: "food", log: f }),
        photoUris: f.photoUris,
        protein: f.protein,
        calories: f.calories,
        foodLog: f,
        onRemove: () => removeFoodLog(f.id),
      });
    }
    // Meals adopted from the Ernährungsplan.
    for (const m of mealPlanLogs) {
      entries.push({
        id: m.id,
        at: m.at,
        date: m.date,
        title: m.name,
        meta: `${m.mealType} · ${m.protein} g P · ${m.carbs} g KH · ${m.calories} kcal`,
        badge: { label: "Plan", icon: "calendar" },
        time: clockHM(m.at),
        explanation: buildFuelExplanation({ type: "mealPlan", log: m }),
        protein: m.protein,
        calories: m.calories,
        onRemove: () => removeMealPlanLog(m.id),
      });
    }
    // Hydration / caffeine / supplement / fermented / prebiotic intakes.
    // Per-day cumulative liters for hydration, so each row can show the running
    // fill level at the moment it was logged.
    const hydrationCumulative = new Map<string, number>();
    const hydrationByDay = new Map<string, number>();
    for (const i of [...fuelIntakes]
      .filter((x) => x.kind === "hydration")
      .sort((a, b) => a.at - b.at)) {
      const prior = hydrationByDay.get(i.date) ?? 0;
      const running = prior + i.amount;
      hydrationByDay.set(i.date, running);
      hydrationCumulative.set(i.id, running);
    }
    for (const i of fuelIntakes) {
      const badge = fuelIntakeBadge(i.kind);
      let meta: string;
      if (i.kind === "hydration") meta = `${de1(i.amount)} L Wasser`;
      else if (i.kind === "caffeine") meta = `${Math.round(i.amount)} mg Koffein`;
      else if (i.kind === "supplement") {
        // Renamed stack supplement: past intakes keep their old label
        // (history stays honest), but we surface the CURRENT name so the
        // user recognises both rows as the same Präparat.
        const currentName = resolveCurrentSupplementName(i.label, userSupplements);
        meta = currentName
          ? `${i.label} · Supplement · heute: ${currentName}`
          : `${i.label} · Supplement`;
      }
      else if (i.kind === "fermented") meta = `${i.label} · fermentiert`;
      else meta = `${i.label} · präbiotisch`;
      entries.push({
        id: i.id,
        at: i.at,
        date: i.date,
        title: i.label,
        meta,
        badge,
        time: clockHM(i.at),
        explanation: buildFuelExplanation({
          type: "intake",
          intake: i,
          context: { dayTotalLiters: hydrationCumulative.get(i.id) },
        }),
        onRemove: () => removeFuelIntake(i.id),
      });
    }
  }
  // Protokoll-Abschlüsse (Atemübungen, Meditationen, Journaling, …) — mit
  // Uhrzeit, Dauer (aus der Protokoll-Bibliothek) und optionalem Effekt.
  for (const p of protocolCompletions.filter((x) => x.pillar === pk)) {
    const libProto = PROTOCOL_LIBRARY.find((x) => x.id === p.protocolId);
    const metaParts = ["Protokoll abgeschlossen"];
    if (libProto) metaParts.push(`${libProto.durationMin} Min`);
    entries.push({
      id: p.id,
      at: p.at,
      date: p.date,
      title: p.title,
      meta: metaParts.join(" · "),
      feeling: p.feeling,
      time: clockHM(p.at),
      onRemove: () => removeProtocolCompletion(p.id),
    });
  }

  // Mind: der heutige Check-in gehört in die Chronik (Werte + Uhrzeit).
  // Abgeschlossene Check-ins früherer Tage bleiben dauerhaft sichtbar
  // (checkinHistory wird beim Tageswechsel archiviert, siehe FoodLoopContext).
  if (pk === "mind") {
    const allCheckins = [...checkinHistory, ...(checkin ? [checkin] : [])];
    for (const ci of allCheckins) {
      entries.push({
        id: `checkin-${ci.date}`,
        at: ci.at,
        date: ci.date,
        title: "Täglicher Check-in",
        meta: `Stress ${ci.stress.toFixed(1)}/5 · Stimmung ${ci.mood.toFixed(1)}/5 · Fokus ${ci.focus.toFixed(1)}/5`,
        badge: { label: "Check-in", icon: "edit-3" },
        time: clockHM(ci.at),
        hideRemove: true,
        onRemove: () => {},
      });
    }
  }

  entries.sort((a, b) => b.at - a.at);

  if (!entries.length) {
    return (
      <View style={{ marginTop: 16 }}>
        <View style={[styles.emptyCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
          <Feather name="clock" size={22} color={c.tertiary} />
          <Text style={[styles.emptyTitle, { color: c.ink }]}>Noch kein Verlauf</Text>
          <Text style={[styles.emptyBody, { color: c.secondary }]}>
            {pk === "fuel"
              ? "Logge Lebensmittel per Suche, Barcode oder Foto-KI, übernimm Mahlzeiten aus dem Plan oder tracke Hydration & Supplemente — alles erscheint hier mit Uhrzeit und Erklärung."
              : "Schließe in der Library Aktionen ab — sie erscheinen hier und fließen in den heutigen Score."}
          </Text>
        </View>
      </View>
    );
  }

  // Group entries by date, newest date first. Within each date entries are
  // already sorted by `at` descending (from the sort above).
  const grouped = entries.reduce<Record<string, HistoryEntry[]>>((acc, e) => {
    (acc[e.date] ??= []).push(e);
    return acc;
  }, {});
  const dates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  return (
    <View style={{ marginTop: 16, gap: 16 }}>
      {dates.map((d) => (
        <DaySection
          key={d}
          date={d}
          todayDate={todayDate}
          entries={grouped[d]!}
          pk={pk}
        />
      ))}
    </View>
  );
}

// ── Edit sheet for FoodLog entries (#269) ────────────────────────────────────
const MEAL_TYPE_OPTIONS: FoodLog["mealType"][] = ["Frühstück", "Mittag", "Abend", "Snack"];

function EditFoodLogSheet({
  visible,
  foodLog,
  onSave,
  onClose,
}: {
  visible: boolean;
  foodLog: FoodLog | null;
  onSave: (
    id: string,
    patch: Partial<Pick<FoodLog, "mealType" | "servings" | "grams" | "protein" | "carbs" | "fat" | "fiber" | "calories">>,
  ) => void;
  onClose: () => void;
}) {
  const c = useColors();
  const [mealType, setMealType] = useState<FoodLog["mealType"]>("Mittag");
  const [quantityText, setQuantityText] = useState("");

  React.useEffect(() => {
    if (visible && foodLog) {
      setMealType(foodLog.mealType);
      setQuantityText(
        foodLog.grams != null ? String(foodLog.grams) : String(foodLog.servings),
      );
    }
  }, [visible, foodLog]);

  const isGramBased = foodLog?.grams != null;

  // Compute preview macros from the entered quantity.
  const computedMacros = React.useMemo(() => {
    if (!foodLog) return null;
    if (isGramBased) {
      const newG = Math.max(1, Math.min(2000, parseInt(quantityText, 10) || foodLog.grams!));
      const ratio = newG / foodLog.grams!;
      return {
        grams: newG,
        servings: foodLog.servings,
        protein: Math.round(foodLog.protein * ratio),
        carbs: Math.round(foodLog.carbs * ratio),
        fat: Math.round(foodLog.fat * ratio),
        fiber: Math.round(foodLog.fiber * ratio),
        calories: Math.round(foodLog.calories * ratio),
      };
    } else {
      const newS = Math.max(0.25, Math.min(20, parseFloat(quantityText) || foodLog.servings));
      const ratio = newS / foodLog.servings;
      return {
        grams: undefined as undefined,
        servings: newS,
        protein: Math.round(foodLog.protein * ratio),
        carbs: Math.round(foodLog.carbs * ratio),
        fat: Math.round(foodLog.fat * ratio),
        fiber: Math.round(foodLog.fiber * ratio),
        calories: Math.round(foodLog.calories * ratio),
      };
    }
  }, [foodLog, isGramBased, quantityText]);

  const handleSave = () => {
    if (!foodLog || !computedMacros) return;
    const patch: Partial<Pick<FoodLog, "mealType" | "servings" | "grams" | "protein" | "carbs" | "fat" | "fiber" | "calories">> = {
      mealType,
      servings: computedMacros.servings,
      protein: computedMacros.protein,
      carbs: computedMacros.carbs,
      fat: computedMacros.fat,
      fiber: computedMacros.fiber,
      calories: computedMacros.calories,
    };
    if (isGramBased) patch.grams = computedMacros.grams;
    onSave(foodLog.id, patch);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={styles.editSheetOverlay} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.editSheetKAV}
      >
        <View style={[styles.editSheet, { backgroundColor: c.background }]}>
          <View style={[styles.sheetHandle, { backgroundColor: c.border }]} />

          <View style={[styles.editSheetHeader, { borderBottomColor: c.border }]}>
            <Text style={[styles.editSheetTitle, { color: c.ink }]} numberOfLines={1}>
              {foodLog?.name ?? "Eintrag bearbeiten"}
            </Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Schließen">
              <Feather name="x" size={20} color={c.secondary} />
            </Pressable>
          </View>

          {/* Mahlzeittyp */}
          <Text style={[styles.editSheetLabel, { color: c.secondary }]}>Mahlzeit</Text>
          <View style={styles.mealTypeRow}>
            {MEAL_TYPE_OPTIONS.map((mt) => (
              <Pressable
                key={mt}
                onPress={() => { tapFeedback(); setMealType(mt); }}
                style={[
                  styles.mealTypeChip,
                  { borderColor: mealType === mt ? c.ink : c.border, backgroundColor: mealType === mt ? c.ink : c.surface },
                ]}
              >
                <Text style={[styles.mealTypeChipText, { color: mealType === mt ? c.primaryForeground : c.secondary }]}>
                  {mt}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Menge */}
          <Text style={[styles.editSheetLabel, { color: c.secondary, marginTop: 16 }]}>
            {isGramBased ? "Menge (g)" : "Portionen"}
          </Text>
          <View style={[styles.editSheetInput, { borderColor: c.border, backgroundColor: c.surface }]}>
            <TextInput
              value={quantityText}
              onChangeText={setQuantityText}
              keyboardType="decimal-pad"
              style={[styles.editSheetInputText, { color: c.ink }]}
              placeholder={isGramBased ? "100" : "1"}
              placeholderTextColor={c.tertiary}
            />
            <Text style={[styles.editSheetUnit, { color: c.tertiary }]}>
              {isGramBased ? "g" : "×"}
            </Text>
          </View>

          {/* Makro-Vorschau */}
          {computedMacros ? (
            <View style={[styles.editMacroRow, { borderColor: c.border }]}>
              <Text style={[styles.editMacroItem, { color: c.ink }]}>{computedMacros.calories} kcal</Text>
              <Text style={[styles.editMacroSep, { color: c.border }]}>·</Text>
              <Text style={[styles.editMacroItem, { color: c.ink }]}>{computedMacros.protein} g P</Text>
              <Text style={[styles.editMacroSep, { color: c.border }]}>·</Text>
              <Text style={[styles.editMacroItem, { color: c.ink }]}>{computedMacros.carbs} g K</Text>
              <Text style={[styles.editMacroSep, { color: c.border }]}>·</Text>
              <Text style={[styles.editMacroItem, { color: c.ink }]}>{computedMacros.fat} g F</Text>
            </View>
          ) : null}

          <Pressable
            onPress={handleSave}
            style={({ pressed }) => [
              styles.editSaveBtn,
              { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1, marginTop: 20 },
            ]}
          >
            <Feather name="check" size={16} color="#fff" />
            <Text style={styles.editSaveBtnText}>Speichern</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// One expandable Fuel-Verlauf row: tap the chevron to reveal a deterministic
// German explanation, optional Foto-KI thumbnails, and the delete / edit actions.
function FuelHistoryRow({ entry }: { entry: HistoryEntry }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const { updateFoodLog } = useFoodLoop();
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const rot = useSharedValue(0);
  const chevStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rot.value}deg` }],
  }));
  const toggle = () => {
    tapFeedback();
    const next = !open;
    setOpen(next);
    // Reduced motion: no chevron spin, just show/hide the panel.
    if (!reduce) rot.value = withTiming(next ? 90 : 0, { duration: 180 });
  };

  return (
    <View style={[styles.fuelHistCard, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
      <Pressable
        onPress={toggle}
        style={styles.fuelHistHead}
        accessibilityRole="button"
        accessibilityLabel={open ? `${entry.title} – Details ausblenden` : `${entry.title} – Details anzeigen`}
        accessibilityState={{ expanded: open }}
      >
        <View style={{ flex: 1 }}>
          <View style={styles.histTitleRow}>
            <Text style={[styles.libTitle, { color: c.ink }]}>{entry.title}</Text>
            {entry.badge ? (
              <View style={[styles.sourceBadge, { borderColor: c.borderStrong }]}>
                <Feather name={entry.badge.icon} size={10} color={c.secondary} />
                <Text style={[styles.sourceBadgeText, { color: c.secondary }]}>{entry.badge.label}</Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.libMeta, { color: c.tertiary }]}>{entry.meta}</Text>
          <Text style={[styles.libMeta, { color: c.tertiary }]}>
            {entry.time ? `${entry.time} Uhr · ${entry.date}` : entry.date}
          </Text>
        </View>
        {reduce ? (
          <Feather name={open ? "chevron-down" : "chevron-right"} size={18} color={c.tertiary} />
        ) : (
          <Animated.View style={chevStyle}>
            <Feather name="chevron-right" size={18} color={c.tertiary} />
          </Animated.View>
        )}
      </Pressable>

      {open ? (
        <View style={styles.fuelHistDetail}>
          <Text style={[styles.fuelExplText, { color: c.secondary }]}>{entry.explanation}</Text>
          {entry.photoUris && entry.photoUris.length ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {entry.photoUris.map((uri, idx) => (
                <Image
                  key={idx}
                  source={{ uri }}
                  style={[styles.fuelPhotoThumb, { borderColor: c.border }]}
                  resizeMode="cover"
                />
              ))}
            </ScrollView>
          ) : null}
          <View style={styles.fuelHistActions}>
            {entry.foodLog ? (
              <Pressable
                onPress={() => { tapFeedback(); setEditOpen(true); }}
                hitSlop={8}
                style={({ pressed }) => [styles.fuelDeleteBtn, { opacity: pressed ? 0.6 : 1 }]}
                accessibilityRole="button"
                accessibilityLabel="Eintrag bearbeiten"
              >
                <Feather name="edit-2" size={14} color={c.secondary} />
                <Text style={[styles.fuelDeleteText, { color: c.secondary }]}>Bearbeiten</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => { tapFeedback(); entry.onRemove(); }}
              hitSlop={8}
              style={({ pressed }) => [styles.fuelDeleteBtn, { opacity: pressed ? 0.6 : 1 }]}
              accessibilityRole="button"
              accessibilityLabel="Eintrag entfernen"
            >
              <Feather name="trash-2" size={14} color={c.tertiary} />
              <Text style={[styles.fuelDeleteText, { color: c.tertiary }]}>Entfernen</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {entry.foodLog ? (
        <EditFoodLogSheet
          visible={editOpen}
          foodLog={entry.foodLog}
          onSave={(id, patch) => updateFoodLog(id, patch)}
          onClose={() => setEditOpen(false)}
        />
      ) : null}
    </View>
  );
}


