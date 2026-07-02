// FoodLoop — per-pillar KI-Coach Slot (Recover / Move / Fuel / Mind).
//
// Lives on every pillar detail screen. Offers quick-prompt chips + a free-text
// field. Answers stream from the existing Coach LLM pipeline (XHR-SSE via
// streamCoachMessage) into a bottom sheet; on missing token / consent /
// network the deterministic Coach answers.
//
// The "Routine erstellen" chip runs the routine flow: the answer is parsed
// DETERMINISTICALLY into structured steps (lib/pillarRoutine.ts), shown as a
// timeline, iteratively adjustable, and saved via FoodLoopContext (max. ONE
// routine per pillar). When the LLM is unavailable the rule-based fallback
// routine is offered instead.
//
// Strictly monochrome; every animation honors useReducedMotion.

import { Feather } from "@expo/vector-icons";
import { useAuth } from "@clerk/expo";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { showToast } from "@/components/StatusToast";
import { shadow, tapFeedback } from "@/components/ui";
import { demoPartners, useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { generateCoachResponse } from "@/lib/coach";
import {
  buildCoachContextDTO,
  streamCoachMessage,
  type ConversationTurn,
} from "@/lib/coachStream";
import { macroTargets } from "@/lib/fuelPlanner";
import {
  ROUTINE_CONFIG,
  buildAdjustPrompt,
  buildFallbackRoutine,
  buildSlotContext,
  computeRoutineStreak,
  makeRoutine,
  parseRoutineFromText,
  slotChips,
  type ParsedRoutine,
  type RoutineSlotContext,
} from "@/lib/pillarRoutine";
import type { PillarKey, RoutineStepKind } from "@/lib/types";

const STEP_ICON: Record<RoutineStepKind, keyof typeof Feather.glyphMap> = {
  weigh: "activity",
  hydration: "droplet",
  supplement: "check-circle",
  meal: "coffee",
  breathwork: "wind",
  mobility: "refresh-cw",
  walk: "map",
  winddown: "moon",
  custom: "star",
};

interface SheetState {
  mode: "chat" | "routine";
  question: string;
  text: string;
  busy: boolean;
  parsed: ParsedRoutine | null;
  /** Non-null when the deterministic fallback answered instead of the LLM. */
  note: string | null;
}

export function PillarCoachSlot({
  pillar,
  onOpenQuickRun,
}: {
  pillar: PillarKey;
  onOpenQuickRun: () => void;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { getToken } = useAuth();
  const {
    score,
    today,
    profile,
    consents,
    coachRole,
    lifeScore,
    coachMemory,
    pillarRoutines,
    pillarRoutineProgress,
    saveRoutine,
    deleteRoutine,
    restoreRoutine,
    fuelIntakes,
    weightLogs,
    foodLogs,
    protocolCompletions,
  } = useFoodLoop();

  const routine = pillarRoutines[pillar];
  const progress = pillarRoutineProgress[pillar];

  const slotCtx: RoutineSlotContext = useMemo(
    () =>
      buildSlotContext(
        pillar,
        today,
        score.pillars[pillar].score,
        pillar === "fuel" ? macroTargets(today, profile.primaryGoal) : undefined,
      ),
    [pillar, today, profile.primaryGoal, score.pillars],
  );

  const chips = slotChips(pillar);

  const [input, setInput] = useState("");
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [adjustInput, setAdjustInput] = useState("");
  const historyRef = useRef<ConversationTurn[]>([]);
  const busyRef = useRef(false);

  // Today's routine progress (done + skipped count).
  const progressToday =
    routine && progress && progress.date === today.date
      ? routine.steps.filter((s) => progress.steps[s.id] !== undefined).length
      : 0;

  // Derived day streak (consecutive days with all steps decided) — purely
  // computed from progress + existing day-stamped logs, never persisted.
  const routineStreak = useMemo(
    () =>
      routine
        ? computeRoutineStreak(routine, progress, today.date, {
            fuelIntakes,
            weightLogs,
            foodLogs,
            protocolCompletions,
          })
        : 0,
    [routine, progress, today.date, fuelIntakes, weightLogs, foodLogs, protocolCompletions],
  );
  const streakDoneToday = routine
    ? progress?.date === today.date &&
      routine.steps.every((s) => progress.steps[s.id] !== undefined)
    : false;

  const runPrompt = useCallback(
    async (label: string, prompt: string, mode: "chat" | "routine", freshHistory: boolean) => {
      if (busyRef.current) return;
      busyRef.current = true;
      if (freshHistory) historyRef.current = [];
      setSheet({ mode, question: label, text: "", busy: true, parsed: null, note: null });

      const token = await getToken().catch(() => null);
      let acc = "";
      let result: { text: string; ok: boolean } = { text: "", ok: false };
      if (token) {
        result = await streamCoachMessage({
          question: prompt,
          context: buildCoachContextDTO({
            score,
            profile,
            roleId: coachRole,
            lifeScore,
            memory: coachMemory,
          }),
          history: historyRef.current.slice(-6),
          token,
          handlers: {
            onDelta: (delta) => {
              acc += delta;
              setSheet((prev) => (prev ? { ...prev, text: acc } : prev));
            },
            onSafetyOverride: (text) => {
              acc = text;
              setSheet((prev) => (prev ? { ...prev, text } : prev));
            },
          },
        });
      }

      if (mode === "routine") {
        // Parse the answer deterministically; fall back to the rule-based
        // routine when the LLM was unavailable or the format didn't parse.
        const parsed = result.ok ? parseRoutineFromText(result.text, pillar) : null;
        if (parsed) {
          historyRef.current = [
            ...historyRef.current,
            { role: "user", content: prompt },
            { role: "assistant", content: result.text },
          ];
          setSheet((prev) =>
            prev ? { ...prev, text: result.text, busy: false, parsed, note: null } : prev,
          );
        } else {
          const fallback = buildFallbackRoutine(slotCtx);
          historyRef.current = [];
          setSheet((prev) =>
            prev
              ? {
                  ...prev,
                  text: "",
                  busy: false,
                  parsed: fallback,
                  note: "Der KI-Coach ist gerade nicht erreichbar — hier ist ein bewährter Routine-Vorschlag aus deinen aktiven Zielen.",
                }
              : prev,
          );
        }
      } else {
        if (result.ok || result.text.length > 0) {
          historyRef.current = [
            ...historyRef.current,
            { role: "user", content: prompt },
            { role: "assistant", content: result.text },
          ];
          setSheet((prev) => (prev ? { ...prev, text: result.text, busy: false } : prev));
        } else {
          const det = generateCoachResponse(
            prompt,
            score,
            demoPartners,
            [],
            "balanced",
            null,
            null,
            null,
            consents,
          );
          setSheet((prev) =>
            prev
              ? {
                  ...prev,
                  text: det.text,
                  busy: false,
                  note: "Antwort vom deterministischen Coach (KI gerade nicht erreichbar).",
                }
              : prev,
          );
        }
      }
      busyRef.current = false;
    },
    [getToken, score, profile, coachRole, lifeScore, coachMemory, consents, slotCtx, pillar],
  );

  const handleChip = useCallback(
    (chipId: string) => {
      const chip = chips.find((ch) => ch.id === chipId);
      if (!chip) return;
      tapFeedback();
      runPrompt(chip.label, chip.buildPrompt(slotCtx), chip.routine ? "routine" : "chat", true);
    },
    [chips, runPrompt, slotCtx],
  );

  const handleSend = useCallback(() => {
    const q = input.trim();
    if (!q) return;
    setInput("");
    tapFeedback();
    runPrompt(q, `${q}\n\n(Kontext: ${slotCtx.statusLine}.)`, "chat", true);
  }, [input, runPrompt, slotCtx]);

  const handleAdjust = useCallback(() => {
    const feedback = adjustInput.trim();
    if (!feedback || !sheet?.parsed) return;
    setAdjustInput("");
    tapFeedback();
    runPrompt("Routine anpassen", buildAdjustPrompt(pillar, sheet.parsed, feedback), "routine", false);
  }, [adjustInput, sheet, runPrompt, pillar]);

  const handleSaveRoutine = useCallback(() => {
    if (!sheet?.parsed) return;
    tapFeedback();
    saveRoutine(makeRoutine(pillar, sheet.parsed, routine, Date.now()));
    setSheet(null);
    showToast({
      message: "Routine gespeichert",
      detail: "Du findest sie auf dem Home-Screen unter Nächste Aktionen.",
    });
  }, [sheet, pillar, routine, saveRoutine]);

  const openAdjustExisting = useCallback(() => {
    if (!routine) return;
    tapFeedback();
    historyRef.current = [];
    setSheet({
      mode: "routine",
      question: "Routine anpassen",
      text: "",
      busy: false,
      parsed: { name: routine.name, steps: routine.steps },
      note: "Beschreibe unten, was du ändern möchtest — der Coach passt die Routine an.",
    });
  }, [routine]);

  const closeSheet = useCallback(() => {
    if (busyRef.current) return;
    setSheet(null);
  }, []);

  return (
    <View style={[styles.card, shadow.sm, { backgroundColor: c.surface, borderColor: c.border }]}>
      <View style={styles.headerRow}>
        <View style={[styles.iconBadge, { backgroundColor: c.ink }]}>
          <Feather name="zap" size={13} color={c.primaryForeground} />
        </View>
        <Text style={[styles.eyebrow, { color: c.tertiary }]}>KI-COACH</Text>
      </View>
      <Text style={[styles.title, { color: c.ink }]}>{ROUTINE_CONFIG[pillar].slotTitle}</Text>

      {/* Saved routine mini-card */}
      {routine ? (
        <View style={[styles.routineBox, { borderColor: c.border, backgroundColor: c.surfaceSunken }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.routineName, { color: c.ink }]} numberOfLines={1}>
              {routine.name}
            </Text>
            <Text style={[styles.routineMeta, { color: c.secondary }]}>
              {routine.steps.length} Schritte · heute {progressToday}/{routine.steps.length} erledigt
            </Text>
            {routineStreak >= 1 ? (
              <View
                style={[styles.streakRow, { borderColor: c.borderStrong, backgroundColor: c.surface }]}
                accessibilityLabel={`Routine-Streak: ${routineStreak} ${routineStreak === 1 ? "Tag" : "Tage"} in Folge`}
              >
                <Feather name="zap" size={10} color={c.ink} />
                <Text style={[styles.streakText, { color: c.ink }]}>
                  {routineStreak} {routineStreak === 1 ? "Tag" : "Tage"} in Folge
                  {!streakDoneToday ? " · heute noch offen" : ""}
                </Text>
              </View>
            ) : null}
          </View>
          <Pressable
            onPress={() => {
              tapFeedback();
              onOpenQuickRun();
            }}
            accessibilityRole="button"
            accessibilityLabel="Routine jetzt durchgehen"
            style={({ pressed }) => [
              styles.routineRunBtn,
              { backgroundColor: c.ink, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Feather name="play" size={12} color={c.primaryForeground} />
            <Text style={[styles.routineRunText, { color: c.primaryForeground }]}>Durchgehen</Text>
          </Pressable>
          <Pressable
            onPress={openAdjustExisting}
            accessibilityRole="button"
            accessibilityLabel="Routine anpassen"
            hitSlop={8}
            style={({ pressed }) => [styles.routineIconBtn, { borderColor: c.border, opacity: pressed ? 0.6 : 1 }]}
          >
            <Feather name="edit-2" size={13} color={c.ink} />
          </Pressable>
          <Pressable
            onPress={() => {
              tapFeedback();
              // Capture the exact routine + today's step progress BEFORE the
              // delete so "Rückgängig" restores both (checkmarks survive).
              const removed = routine;
              const removedProgress = progress ?? null;
              deleteRoutine(pillar);
              showToast({
                message: "Routine gelöscht",
                icon: "trash-2",
                action: {
                  label: "Rückgängig",
                  onPress: () => restoreRoutine(removed, removedProgress),
                },
              });
            }}
            accessibilityRole="button"
            accessibilityLabel="Routine löschen"
            hitSlop={8}
            style={({ pressed }) => [styles.routineIconBtn, { borderColor: c.border, opacity: pressed ? 0.6 : 1 }]}
          >
            <Feather name="trash-2" size={13} color={c.secondary} />
          </Pressable>
        </View>
      ) : null}

      {/* Prompt chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={{ marginHorizontal: -16 }}
      >
        {chips.filter((ch) => !(ch.routine && routine)).map((chip) => (
          <Pressable
            key={chip.id}
            onPress={() => handleChip(chip.id)}
            accessibilityRole="button"
            accessibilityLabel={chip.label}
            style={({ pressed }) => [
              styles.chip,
              chip.routine
                ? { backgroundColor: c.ink, borderColor: c.ink }
                : { backgroundColor: c.surface, borderColor: c.borderStrong },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Feather
              name={chip.icon as keyof typeof Feather.glyphMap}
              size={12}
              color={chip.routine ? c.primaryForeground : c.ink}
            />
            <Text
              style={[
                styles.chipText,
                { color: chip.routine ? c.primaryForeground : c.ink },
              ]}
            >
              {chip.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Free-text input */}
      <View style={[styles.inputRow, { borderColor: c.border, backgroundColor: c.surfaceSunken }]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Eigene Frage an den Coach …"
          placeholderTextColor={c.tertiary}
          style={[styles.input, { color: c.ink }]}
          returnKeyType="send"
          onSubmitEditing={handleSend}
          accessibilityLabel="Frage an den KI-Coach"
        />
        <Pressable
          onPress={handleSend}
          disabled={input.trim().length === 0}
          accessibilityRole="button"
          accessibilityLabel="Frage senden"
          style={({ pressed }) => [
            styles.sendBtn,
            {
              backgroundColor: input.trim().length > 0 ? c.ink : c.border,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Feather name="arrow-up" size={14} color={c.primaryForeground} />
        </Pressable>
      </View>

      {/* ── Answer bottom sheet ── */}
      <Modal
        visible={sheet !== null}
        transparent
        animationType={reduce ? "none" : "slide"}
        onRequestClose={closeSheet}
      >
        <View style={styles.scrim}>
          <Pressable style={{ flex: 1 }} onPress={closeSheet} accessibilityLabel="Schließen" />
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <View
              style={[
                styles.sheet,
                { backgroundColor: c.background, paddingBottom: insets.bottom + 16 },
              ]}
            >
              <View style={[styles.grabber, { backgroundColor: c.border }]} />
              <View style={styles.sheetHeader}>
                <View style={[styles.iconBadge, { backgroundColor: c.ink }]}>
                  <Feather
                    name={sheet?.mode === "routine" ? "layers" : "zap"}
                    size={13}
                    color={c.primaryForeground}
                  />
                </View>
                <Text style={[styles.sheetTitle, { color: c.ink }]} numberOfLines={1}>
                  {sheet?.question ?? ""}
                </Text>
                <Pressable
                  onPress={closeSheet}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Antwort schließen"
                >
                  <Feather name="x" size={18} color={c.secondary} />
                </Pressable>
              </View>

              <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
                {sheet?.note ? (
                  <View style={[styles.noteBox, { backgroundColor: c.surfaceSunken, borderColor: c.border }]}>
                    <Feather name="info" size={12} color={c.secondary} />
                    <Text style={[styles.noteText, { color: c.secondary }]}>{sheet.note}</Text>
                  </View>
                ) : null}

                {sheet?.busy && sheet.text.length === 0 ? (
                  <Text style={[styles.thinking, { color: c.tertiary }]}>Coach denkt nach …</Text>
                ) : null}

                {/* Routine mode: structured step timeline */}
                {sheet?.parsed ? (
                  <View style={{ marginTop: 4 }}>
                    <Text style={[styles.routineSheetName, { color: c.ink }]}>{sheet.parsed.name}</Text>
                    {sheet.parsed.steps.map((step, idx) => (
                      <View key={step.id} style={styles.stepRow}>
                        <View style={styles.stepRail}>
                          <View style={[styles.stepDot, { backgroundColor: c.ink }]}>
                            <Text style={[styles.stepNum, { color: c.primaryForeground }]}>{idx + 1}</Text>
                          </View>
                          {idx < sheet.parsed!.steps.length - 1 ? (
                            <View style={[styles.stepLine, { backgroundColor: c.border }]} />
                          ) : null}
                        </View>
                        <View style={{ flex: 1, paddingBottom: 14 }}>
                          <Text style={[styles.stepLabel, { color: c.ink }]}>{step.label}</Text>
                          {step.window ? (
                            <Text style={[styles.stepWindow, { color: c.tertiary }]}>{step.window}</Text>
                          ) : null}
                        </View>
                        <Feather name={STEP_ICON[step.kind]} size={14} color={c.secondary} style={{ marginTop: 2 }} />
                      </View>
                    ))}
                  </View>
                ) : sheet && sheet.text.length > 0 ? (
                  <Text style={[styles.answer, { color: c.ink }]}>{sheet.text}</Text>
                ) : null}
              </ScrollView>

              {/* Routine actions: save + adjust round */}
              {sheet?.parsed && !sheet.busy ? (
                <View style={{ marginTop: 12, gap: 10 }}>
                  <Pressable
                    onPress={handleSaveRoutine}
                    accessibilityRole="button"
                    accessibilityLabel="Routine speichern"
                    style={({ pressed }) => [
                      styles.saveBtn,
                      { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 },
                    ]}
                  >
                    <Feather name="check" size={15} color={c.primaryForeground} />
                    <Text style={[styles.saveBtnText, { color: c.primaryForeground }]}>
                      Passt für mich — speichern
                    </Text>
                  </Pressable>
                  <View style={[styles.inputRow, { borderColor: c.border, backgroundColor: c.surfaceSunken, marginTop: 0 }]}>
                    <TextInput
                      value={adjustInput}
                      onChangeText={setAdjustInput}
                      placeholder="Was soll anders sein? z. B. ohne Wiegen"
                      placeholderTextColor={c.tertiary}
                      style={[styles.input, { color: c.ink }]}
                      returnKeyType="send"
                      onSubmitEditing={handleAdjust}
                      accessibilityLabel="Anpassungswunsch für die Routine"
                    />
                    <Pressable
                      onPress={handleAdjust}
                      disabled={adjustInput.trim().length === 0}
                      accessibilityRole="button"
                      accessibilityLabel="Routine anpassen lassen"
                      style={({ pressed }) => [
                        styles.sendBtn,
                        {
                          backgroundColor: adjustInput.trim().length > 0 ? c.ink : c.border,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <Feather name="refresh-cw" size={13} color={c.primaryForeground} />
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginTop: 16,
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: { fontFamily: "Inter_700Bold", fontSize: 11, letterSpacing: 1.2 },
  title: { fontFamily: "Inter_700Bold", fontSize: 16, marginTop: 10 },
  routineBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginTop: 12,
  },
  routineName: { fontFamily: "Inter_600SemiBold", fontSize: 13.5 },
  routineMeta: { fontFamily: "Inter_500Medium", fontSize: 11.5, marginTop: 2 },
  streakRow: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 3,
    marginTop: 6,
  },
  streakText: { fontFamily: "Inter_600SemiBold", fontSize: 10.5 },
  routineRunBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
  },
  routineRunText: { fontFamily: "Inter_600SemiBold", fontSize: 11.5 },
  routineIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  chipRow: { paddingHorizontal: 16, gap: 8, marginTop: 12 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  chipText: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 6,
    marginTop: 12,
    gap: 8,
  },
  input: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 13.5, paddingVertical: 4 },
  sendBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  scrim: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  grabber: { alignSelf: "center", width: 36, height: 4, borderRadius: 2, marginBottom: 10 },
  sheetHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  sheetTitle: { flex: 1, fontFamily: "Inter_700Bold", fontSize: 15 },
  noteBox: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  noteText: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 12, lineHeight: 17 },
  thinking: { fontFamily: "Inter_500Medium", fontSize: 13, paddingVertical: 12 },
  answer: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 21, paddingBottom: 4 },
  routineSheetName: { fontFamily: "Inter_700Bold", fontSize: 15, marginBottom: 12 },
  stepRow: { flexDirection: "row", gap: 12 },
  stepRail: { alignItems: "center", width: 24 },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNum: { fontFamily: "Inter_700Bold", fontSize: 11 },
  stepLine: { flex: 1, width: 2, marginTop: 2 },
  stepLabel: { fontFamily: "Inter_600SemiBold", fontSize: 13.5, lineHeight: 19 },
  stepWindow: { fontFamily: "Inter_500Medium", fontSize: 12, marginTop: 2 },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    paddingVertical: 13,
  },
  saveBtnText: { fontFamily: "Inter_700Bold", fontSize: 14 },
});
