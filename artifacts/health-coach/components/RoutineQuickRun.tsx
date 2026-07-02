// FoodLoop — Pillar-Routine Quick-Run.
//
// A modal checklist for one pillar's saved routine: each step can be checked
// off, adjusted (weight in kg, water in liters, minutes for breathwork /
// mobility / walk) or skipped ("übersprungen"). "Fertig" applies everything
// via completeRoutine — logger effects run through the existing context
// loggers and are idempotent per day+step, so reopening the popup can never
// double-log.
//
// Used from the Home "Nächste Aktionen" card and the pillar KI-Coach slots.
// Strictly monochrome; no new animations beyond the OS modal transition
// (suppressed under reduced motion).

import { Feather } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import { tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import type { PillarKey, RoutineStep, RoutineStepStatus } from "@/lib/types";

function fmtLiters(v: number): string {
  return `${v.toFixed(2).replace(/\.?0+$/, "").replace(".", ",")} L`;
}

/** Step kinds whose amount is a minute count with a stepper UI. */
const MINUTE_KINDS: ReadonlySet<RoutineStep["kind"]> = new Set([
  "breathwork",
  "mobility",
  "walk",
]);

export function RoutineQuickRun({
  pillar,
  visible,
  onClose,
}: {
  pillar: PillarKey;
  visible: boolean;
  onClose: () => void;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const insets = useSafeAreaInsets();
  const {
    today,
    pillarRoutines,
    pillarRoutineProgress,
    completeRoutine,
    weightLogs,
  } = useFoodLoop();

  const routine = pillarRoutines[pillar];
  const steps: RoutineStep[] = routine?.steps ?? [];

  // Today's already-persisted progress (statuses + logged guard).
  const progressForPillar = pillarRoutineProgress[pillar];
  const progress =
    progressForPillar && progressForPillar.date === today.date
      ? progressForPillar
      : null;
  const loggedIds = useMemo(
    () => new Set(progress?.loggedStepIds ?? []),
    [progress],
  );

  // Local draft state, re-seeded each time the modal opens.
  const [statuses, setStatuses] = useState<Record<string, RoutineStepStatus | undefined>>({});
  const [values, setValues] = useState<Record<string, number>>({});
  const [weightText, setWeightText] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!visible || !routine) return;
    const st: Record<string, RoutineStepStatus | undefined> = {};
    const vals: Record<string, number> = {};
    const wt: Record<string, string> = {};
    const lastWeight = weightLogs.length > 0 ? weightLogs[weightLogs.length - 1].kg : undefined;
    for (const step of routine.steps) {
      st[step.id] = progress?.steps[step.id];
      if (step.kind === "hydration") {
        vals[step.id] = progress?.values[step.id] ?? step.amount ?? 0.5;
      }
      if (MINUTE_KINDS.has(step.kind)) {
        vals[step.id] = progress?.values[step.id] ?? step.amount ?? 5;
      }
      if (step.kind === "weigh") {
        const v = progress?.values[step.id] ?? lastWeight;
        if (v !== undefined) vals[step.id] = v;
        wt[step.id] = v !== undefined ? String(v).replace(".", ",") : "";
      }
    }
    setStatuses(st);
    setValues(vals);
    setWeightText(wt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const toggleDone = useCallback(
    (step: RoutineStep) => {
      tapFeedback();
      // A weigh step needs a valid weight BEFORE it can be checked — otherwise
      // its logger effect couldn't fire and the checkmark would be a lie.
      if (step.kind === "weigh" && statuses[step.id] !== "done") {
        const v = values[step.id];
        if (v === undefined || !(v > 0)) {
          showToast({
            message: "Gewicht fehlt",
            detail: "Bitte zuerst ein gültiges Gewicht in kg eintragen.",
            icon: "alert-circle",
          });
          return;
        }
      }
      setStatuses((prev) => ({
        ...prev,
        [step.id]: prev[step.id] === "done" ? undefined : "done",
      }));
    },
    [statuses, values],
  );

  const toggleSkip = useCallback((id: string) => {
    tapFeedback();
    setStatuses((prev) => ({ ...prev, [id]: prev[id] === "skipped" ? undefined : "skipped" }));
  }, []);

  const bumpWater = useCallback((id: string, delta: number) => {
    tapFeedback();
    setValues((prev) => {
      const next = Math.max(0.25, Math.min(2, Math.round(((prev[id] ?? 0.5) + delta) * 4) / 4));
      return { ...prev, [id]: next };
    });
  }, []);

  const bumpMinutes = useCallback((id: string, delta: number) => {
    tapFeedback();
    setValues((prev) => {
      const next = Math.max(1, Math.min(60, Math.round((prev[id] ?? 5) + delta)));
      return { ...prev, [id]: next };
    });
  }, []);

  const setWeight = useCallback((id: string, text: string) => {
    setWeightText((prev) => ({ ...prev, [id]: text }));
    const num = Number(text.replace(",", "."));
    if (Number.isFinite(num) && num > 0) {
      setValues((prev) => ({ ...prev, [id]: num }));
    }
  }, []);

  const decidedCount = steps.filter((s) => statuses[s.id] !== undefined).length;

  const handleFinish = useCallback(() => {
    if (!routine) return;
    tapFeedback();
    const results = steps
      .filter((s) => statuses[s.id] !== undefined)
      .map((s) => ({
        stepId: s.id,
        status: statuses[s.id] as RoutineStepStatus,
        value: values[s.id],
      }));
    // Steps whose logger effect will fire now (done, not yet logged today).
    const newlyLogged = results.filter(
      (r) => r.status === "done" && !loggedIds.has(r.stepId),
    ).length;
    completeRoutine(pillar, results);
    onClose();
    const doneCount = results.filter((r) => r.status === "done").length;
    showToast({
      message: "Routine aktualisiert",
      detail:
        newlyLogged > 0
          ? `${doneCount} von ${steps.length} Schritten erledigt — ${newlyLogged} ${newlyLogged === 1 ? "Eintrag" : "Einträge"} geloggt.`
          : `${doneCount} von ${steps.length} Schritten erledigt.`,
    });
  }, [routine, pillar, steps, statuses, values, loggedIds, completeRoutine, onClose]);

  if (!routine) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduce ? "none" : "slide"}
      onRequestClose={onClose}
    >
      <View style={styles.scrim}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Schließen" />
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View
            style={[
              styles.sheet,
              { backgroundColor: c.background, paddingBottom: insets.bottom + 16 },
            ]}
          >
            <View style={[styles.grabber, { backgroundColor: c.border }]} />
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.eyebrow, { color: c.tertiary }]}>ROUTINE</Text>
                <Text style={[styles.title, { color: c.ink }]} numberOfLines={1}>
                  {routine.name}
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Routine-Checkliste schließen"
              >
                <Feather name="x" size={18} color={c.secondary} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {steps.map((step, idx) => {
                const status = statuses[step.id];
                const done = status === "done";
                const skipped = status === "skipped";
                const alreadyLogged = loggedIds.has(step.id);
                return (
                  <View
                    key={step.id}
                    style={[
                      styles.stepCard,
                      {
                        borderColor: done ? c.ink : c.border,
                        backgroundColor: done ? c.surfaceSunken : c.surface,
                        marginTop: idx === 0 ? 4 : 10,
                        opacity: skipped ? 0.55 : 1,
                      },
                    ]}
                  >
                    <Pressable
                      onPress={() => toggleDone(step)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: done }}
                      accessibilityLabel={step.label}
                      style={styles.stepMain}
                    >
                      <View
                        style={[
                          styles.checkbox,
                          {
                            borderColor: done ? c.ink : c.borderStrong,
                            backgroundColor: done ? c.ink : "transparent",
                          },
                        ]}
                      >
                        {done ? <Feather name="check" size={13} color={c.primaryForeground} /> : null}
                        {skipped ? <Feather name="minus" size={13} color={c.secondary} /> : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.stepLabel,
                            { color: c.ink },
                            skipped && { textDecorationLine: "line-through" },
                          ]}
                        >
                          {step.label}
                        </Text>
                        {step.window ? (
                          <Text style={[styles.stepWindow, { color: c.tertiary }]}>{step.window}</Text>
                        ) : null}
                        {alreadyLogged ? (
                          <Text style={[styles.loggedHint, { color: c.tertiary }]}>
                            Heute bereits geloggt — wird nicht doppelt gezählt
                          </Text>
                        ) : null}
                      </View>
                      <Pressable
                        onPress={() => toggleSkip(step.id)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={
                          skipped ? `${step.label} wieder aufnehmen` : `${step.label} überspringen`
                        }
                        style={({ pressed }) => [
                          styles.skipBtn,
                          {
                            borderColor: skipped ? c.ink : c.border,
                            backgroundColor: skipped ? c.surfaceSunken : "transparent",
                            opacity: pressed ? 0.6 : 1,
                          },
                        ]}
                      >
                        <Text style={[styles.skipText, { color: skipped ? c.ink : c.secondary }]}>
                          {skipped ? "Übersprungen" : "Überspringen"}
                        </Text>
                      </Pressable>
                    </Pressable>

                    {/* Weight input */}
                    {step.kind === "weigh" && !skipped ? (
                      <View style={[styles.adjustRow, { borderTopColor: c.border }]}>
                        <Text style={[styles.adjustLabel, { color: c.secondary }]}>Gewicht</Text>
                        <View style={[styles.weightInputWrap, { borderColor: c.border, backgroundColor: c.surfaceSunken }]}>
                          <TextInput
                            value={weightText[step.id] ?? ""}
                            onChangeText={(t) => setWeight(step.id, t)}
                            keyboardType="decimal-pad"
                            placeholder="72,5"
                            placeholderTextColor={c.tertiary}
                            style={[styles.weightInput, { color: c.ink }]}
                            accessibilityLabel="Gewicht in Kilogramm anpassen"
                          />
                          <Text style={[styles.unit, { color: c.tertiary }]}>kg</Text>
                        </View>
                      </View>
                    ) : null}

                    {/* Water stepper */}
                    {step.kind === "hydration" && !skipped ? (
                      <View style={[styles.adjustRow, { borderTopColor: c.border }]}>
                        <Text style={[styles.adjustLabel, { color: c.secondary }]}>Menge</Text>
                        <View style={styles.stepper}>
                          <Pressable
                            onPress={() => bumpWater(step.id, -0.25)}
                            accessibilityRole="button"
                            accessibilityLabel="Wassermenge verringern"
                            style={({ pressed }) => [
                              styles.stepperBtn,
                              { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 },
                            ]}
                          >
                            <Feather name="minus" size={13} color={c.ink} />
                          </Pressable>
                          <Text style={[styles.stepperValue, { color: c.ink }]}>
                            {fmtLiters(values[step.id] ?? 0.5)}
                          </Text>
                          <Pressable
                            onPress={() => bumpWater(step.id, 0.25)}
                            accessibilityRole="button"
                            accessibilityLabel="Wassermenge erhöhen"
                            style={({ pressed }) => [
                              styles.stepperBtn,
                              { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 },
                            ]}
                          >
                            <Feather name="plus" size={13} color={c.ink} />
                          </Pressable>
                        </View>
                      </View>
                    ) : null}

                    {/* Minutes stepper (breathwork / mobility / walk) */}
                    {MINUTE_KINDS.has(step.kind) && !skipped ? (
                      <View style={[styles.adjustRow, { borderTopColor: c.border }]}>
                        <Text style={[styles.adjustLabel, { color: c.secondary }]}>Dauer</Text>
                        <View style={styles.stepper}>
                          <Pressable
                            onPress={() => bumpMinutes(step.id, -1)}
                            accessibilityRole="button"
                            accessibilityLabel="Dauer verringern"
                            style={({ pressed }) => [
                              styles.stepperBtn,
                              { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 },
                            ]}
                          >
                            <Feather name="minus" size={13} color={c.ink} />
                          </Pressable>
                          <Text style={[styles.stepperValue, { color: c.ink }]}>
                            {Math.round(values[step.id] ?? 5)} min
                          </Text>
                          <Pressable
                            onPress={() => bumpMinutes(step.id, 1)}
                            accessibilityRole="button"
                            accessibilityLabel="Dauer erhöhen"
                            style={({ pressed }) => [
                              styles.stepperBtn,
                              { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 },
                            ]}
                          >
                            <Feather name="plus" size={13} color={c.ink} />
                          </Pressable>
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>

            <Pressable
              onPress={handleFinish}
              disabled={decidedCount === 0}
              accessibilityRole="button"
              accessibilityLabel="Routine abschließen"
              style={({ pressed }) => [
                styles.finishBtn,
                {
                  backgroundColor: decidedCount > 0 ? c.ink : c.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Feather name="check" size={15} color={c.primaryForeground} />
              <Text style={[styles.finishText, { color: c.primaryForeground }]}>Fertig</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  grabber: { alignSelf: "center", width: 36, height: 4, borderRadius: 2, marginBottom: 10 },
  header: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  eyebrow: { fontFamily: "Inter_700Bold", fontSize: 10.5, letterSpacing: 1.2 },
  title: { fontFamily: "Inter_700Bold", fontSize: 17, marginTop: 2 },
  stepCard: { borderWidth: 1, borderRadius: 16, padding: 12 },
  stepMain: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  stepLabel: { fontFamily: "Inter_600SemiBold", fontSize: 13.5, lineHeight: 19 },
  stepWindow: { fontFamily: "Inter_500Medium", fontSize: 11.5, marginTop: 2 },
  loggedHint: { fontFamily: "Inter_500Medium", fontSize: 10.5, marginTop: 3 },
  skipBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  skipText: { fontFamily: "Inter_600SemiBold", fontSize: 10.5 },
  adjustRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    marginTop: 12,
    paddingTop: 10,
  },
  adjustLabel: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  weightInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
  },
  weightInput: { fontFamily: "Inter_600SemiBold", fontSize: 13.5, minWidth: 48, padding: 0, textAlign: "right" },
  unit: { fontFamily: "Inter_500Medium", fontSize: 12 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepperBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperValue: { fontFamily: "Inter_600SemiBold", fontSize: 13.5, minWidth: 52, textAlign: "center" },
  finishBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 14,
  },
  finishText: { fontFamily: "Inter_600SemiBold", fontSize: 14.5 },
});
