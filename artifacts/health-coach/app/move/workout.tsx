import { Feather } from "@expo/vector-icons";
import { Stack, router } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Modal,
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
import { BuiltWorkout, fmtClock } from "@/lib/moveEngine";
import { clearPendingWorkout, getPendingWorkout } from "@/lib/moveStore";
import {
  PersistedBlockState,
  clearActiveWorkout,
  loadActiveWorkout,
  loadPendingWorkout,
  saveActiveWorkout,
} from "@/lib/activeSessionStore";
import { exerciseProvider } from "@/lib/providers";
import { ExerciseSet, WorkoutTemplateExercise } from "@/lib/types";

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

type SetState = {
  id: string;
  reps: number;
  weightKg: number;
  durationSec?: number;
  rpe: number;
  hint?: string;
  done: boolean;
};
type BlockState = {
  exerciseId: string;
  name: string;
  muscleGroups: string[];
  supersetWith?: string;
  isDuration: boolean;
  sets: SetState[];
};

function toBlockState(w: BuiltWorkout): BlockState[] {
  return w.blocks.map((b) => {
    const isDuration = b.sets.length > 0 && b.sets[0].reps == null && b.sets[0].durationSec != null;
    return {
      exerciseId: b.exerciseId,
      name: b.name,
      muscleGroups: b.muscleGroups,
      supersetWith: b.supersetWith,
      isDuration,
      sets: b.sets.map((s) => ({
        id: uid(),
        reps: s.reps ?? 0,
        weightKg: 0,
        durationSec: s.durationSec,
        rpe: s.rpe,
        hint: s.weightHint,
        done: false,
      })),
    };
  });
}

function fromPersistedBlocks(pb: PersistedBlockState[]): BlockState[] {
  return pb as BlockState[];
}

export default function WorkoutPlayerScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { logWorkoutSession, saveWorkoutTemplate } = useFoodLoop();

  // workout may come from in-memory store (same-session nav) or AsyncStorage (after reload)
  const inMemoryWorkout = useMemo(() => getPendingWorkout(), []);

  const [workout, setWorkout] = useState<BuiltWorkout | null>(inMemoryWorkout);
  const [blocks, setBlocks] = useState<BlockState[]>(() =>
    inMemoryWorkout ? toBlockState(inMemoryWorkout) : [],
  );
  const [current, setCurrent] = useState(0);
  const [phase, setPhase] = useState<"play" | "finish">("play");
  const [sessionRpe, setSessionRpe] = useState(7);
  const [aborted, setAborted] = useState<string | null>(null);
  const [confirmPain, setConfirmPain] = useState(false);

  // save-as-template modal
  const [showSaveTpl, setShowSaveTpl] = useState(false);
  const [tplName, setTplName] = useState(workout?.title ?? "");

  // session clock
  const [elapsed, setElapsed] = useState(0);
  const clock = useRef<ReturnType<typeof setInterval> | null>(null);
  // rest timer
  const [rest, setRest] = useState(0);
  const restTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  // title ref for custom workouts that have no BuiltWorkout
  const workoutTitleRef = useRef(workout?.title ?? "Eigenes Workout");

  // Resume prompt: null = not yet checked, false = no saved session, object = pending decision
  const [resumePrompt, setResumePrompt] = useState<{ savedAt: number } | null | false>(
    inMemoryWorkout ? false : null, // if we already have an in-memory workout, skip check
  );
  const mountChecked = useRef(false);

  // Persist throttle
  const lastPersistRef = useRef(0);

  // ── On mount: check for saved session (and fallback pending workout) ───────
  useEffect(() => {
    if (mountChecked.current) return;
    mountChecked.current = true;

    // If we already have an in-memory workout (same-session nav), skip resume check
    if (inMemoryWorkout) return;

    loadActiveWorkout().then(async (saved) => {
      if (saved) {
        const ageH = (Date.now() - saved.savedAt) / 3_600_000;
        if (ageH <= 24) {
          setResumePrompt({ savedAt: saved.savedAt });
          return;
        }
        await clearActiveWorkout();
      }

      // No saved session — check if there's a persisted pending workout from a reload
      const pending = await loadPendingWorkout();
      if (pending) {
        setWorkout(pending);
        setBlocks(toBlockState(pending));
      }
      setResumePrompt(false);
    });
  }, [inMemoryWorkout]);

  const handleResume = () => {
    loadActiveWorkout().then((saved) => {
      if (!saved) { setResumePrompt(false); return; }
      setWorkout(saved.workout);
      setBlocks(fromPersistedBlocks(saved.blocks));
      setCurrent(saved.current);
      setElapsed(saved.elapsed);
      setResumePrompt(false);
    });
  };

  const handleDiscard = () => {
    clearActiveWorkout();
    // After discarding, try to fall back to the pending workout
    loadPendingWorkout().then((pending) => {
      if (pending) {
        setWorkout(pending);
        setBlocks(toBlockState(pending));
      }
      setResumePrompt(false);
    });
  };

  // ── Persist on meaningful state changes (throttled to every 5 s) ─────────
  useEffect(() => {
    if (!workout || phase !== "play" || resumePrompt !== false) return;
    const now = Date.now();
    if (now - lastPersistRef.current < 5_000) return;
    lastPersistRef.current = now;
    saveActiveWorkout({ workout, blocks, current, elapsed, savedAt: now });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, current, elapsed]);

  // Also persist immediately on phase changes
  useEffect(() => {
    if (!workout || resumePrompt !== false) return;
    if (phase === "play") {
      const now = Date.now();
      lastPersistRef.current = now;
      saveActiveWorkout({ workout, blocks, current, elapsed, savedAt: now });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // ── Session clock ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (phase !== "play") return;
    clock.current = setInterval(() => {
      setElapsed((e) => e + 1);
    }, 1000);
    return () => {
      if (clock.current) clearInterval(clock.current);
    };
  }, [phase]);

  // ── Rest timer ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (rest > 0) {
      restTimer.current = setInterval(() => {
        setRest((r) => {
          if (r <= 1) {
            if (restTimer.current) clearInterval(restTimer.current);
            return 0;
          }
          return r - 1;
        });
      }, 1000);
    }
    return () => {
      if (restTimer.current) clearInterval(restTimer.current);
    };
  }, [rest > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Loading / resume prompt ───────────────────────────────────────────────
  if (resumePrompt === null) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, alignItems: "center", justifyContent: "center" }}>
        <Stack.Screen options={{ title: "Workout" }} />
        <Text style={{ fontFamily: "Inter_500Medium", color: c.tertiary }}>Laden…</Text>
      </View>
    );
  }

  if (resumePrompt !== false) {
    const mins = Math.round((Date.now() - resumePrompt.savedAt) / 60_000);
    const ago = mins < 2 ? "gerade eben" : `vor ${mins} Minuten`;
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: 24, justifyContent: "center" }}>
        <Stack.Screen options={{ title: "Workout fortsetzen?" }} />
        <View style={[styles.resumeCard, { backgroundColor: c.ink, borderRadius: c.radiusLg }]}>
          <Feather name="refresh-cw" size={28} color="#fff" />
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: "#fff", marginTop: 14 }}>
            Workout fortsetzen?
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: "rgba(255,255,255,0.8)", marginTop: 8, lineHeight: 21 }}>
            Du hast {ago} ein Workout unterbrochen. Möchtest du dort weitermachen?
          </Text>
        </View>
        <View style={{ height: 18 }} />
        <Pressable onPress={handleResume} style={[styles.bigBtn, { backgroundColor: c.ink }]}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>Weitermachen</Text>
        </Pressable>
        <Pressable onPress={handleDiscard} style={{ alignItems: "center", paddingVertical: 16 }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.tertiary }}>Verwerfen & neu starten</Text>
        </Pressable>
      </View>
    );
  }

  // ── No workout available ──────────────────────────────────────────────────
  if (!workout) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, alignItems: "center", justifyContent: "center", padding: 24 }}>
        <Stack.Screen options={{ title: "Workout" }} />
        <Feather name="inbox" size={28} color={c.tertiary} />
        <Text style={{ fontFamily: "Inter_600SemiBold", color: c.secondary, marginTop: 12, textAlign: "center" }}>
          Kein Workout geladen. Baue zuerst eines im Builder.
        </Text>
        <View style={{ height: 16 }} />
        <PrimaryButton label="Zum Builder" icon="plus" onPress={() => router.replace("/move/builder")} />
      </View>
    );
  }

  const block = blocks[current];
  const restSecForBlock = workout?.blocks[current]?.sets[0]?.restSec ?? 60;

  const patchSet = (setId: string, patch: Partial<SetState>) => {
    setBlocks((prev) => {
      const next = prev.map((b, bi) =>
        bi === current ? { ...b, sets: b.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) } : b,
      );
      return next;
    });
  };

  const markSetDone = (setId: string) => {
    tapFeedback();
    const s = block.sets.find((x) => x.id === setId);
    const willBeDone = !s?.done;
    setBlocks((prev) => {
      const next = prev.map((b, bi) =>
        bi === current ? { ...b, sets: b.sets.map((s2) => (s2.id === setId ? { ...s2, done: willBeDone } : s2)) } : b,
      );
      // Persist immediately after each set toggle (not throttled)
      const now = Date.now();
      lastPersistRef.current = now;
      saveActiveWorkout({ workout, blocks: next, current, elapsed, savedAt: now });
      return next;
    });
    if (willBeDone) setRest(restSecForBlock);
  };

  // Adjust weight of not-yet-done sets in the current block.
  const adjustLoad = (factor: number, label: string) => {
    tapFeedback();
    setBlocks((prev) =>
      prev.map((b, bi) =>
        bi === current
          ? {
              ...b,
              sets: b.sets.map((s) =>
                s.done ? s : { ...s, weightKg: Math.max(0, Math.round(s.weightKg * factor)), hint: label },
              ),
            }
          : b,
      ),
    );
  };

  const replaceExercise = () => {
    tapFeedback();
    const muscle = block.muscleGroups[0];
    const alts = exerciseProvider
      .list({ search: muscle })
      .filter((e) => e.id !== block.exerciseId && e.muscleGroups.includes(muscle));
    const pick = alts[0] ?? exerciseProvider.list().find((e) => e.id !== block.exerciseId);
    if (!pick) return;
    setBlocks((prev) =>
      prev.map((b, bi) =>
        bi === current
          ? {
              ...b,
              exerciseId: pick.id,
              name: pick.name,
              muscleGroups: pick.muscleGroups,
              sets: b.sets.map((s) => ({ ...s, done: false })),
            }
          : b,
      ),
    );
  };

  const completeExercise = () => {
    tapFeedback();
    setBlocks((prev) =>
      prev.map((b, bi) => (bi === current ? { ...b, sets: b.sets.map((s) => ({ ...s, done: true })) } : b)),
    );
    setRest(0);
    if (current < blocks.length - 1) setCurrent((i) => i + 1);
    else setPhase("finish");
  };

  const collectSets = (): ExerciseSet[] =>
    blocks.flatMap((b) =>
      b.sets
        .filter((s) => s.done)
        .map((s) => ({
          id: s.id,
          exerciseId: b.exerciseId,
          reps: b.isDuration ? undefined : s.reps,
          weightKg: b.isDuration ? undefined : s.weightKg || undefined,
          durationSec: b.isDuration ? s.durationSec : undefined,
          rpe: s.rpe,
          done: true,
        })),
    );

  const save = (abortReason?: string) => {
    clearActiveWorkout(); // drop snapshot — session is complete
    clearPendingWorkout(); // also clear the handoff (in-memory + AsyncStorage)
    const sets = collectSets();
    const ex = (id: string) => exerciseProvider.get(id);
    const load = Math.round(sets.reduce((sum, s) => sum + (ex(s.exerciseId)?.loadPerSet ?? 8), 0));
    const sessionId = uid();
    logWorkoutSession({
      title: workout?.title ?? workoutTitleRef.current,
      category: ex(blocks[0].exerciseId)?.category ?? "strength",
      sets,
      durationMin: Math.max(1, Math.round(elapsed / 60)),
      load,
      completed: !abortReason,
      rpe: sessionRpe,
      abortedReason: abortReason,
    });
    router.back();
  };

  // ---------- save-as-template from finish screen ----------

  const handleSaveTemplate = () => {
    const sessionTitle = tplName.trim() || workout?.title || "Eigenes Workout";
    const tplExercises: WorkoutTemplateExercise[] = blocks.map((b) => ({
      exerciseId: b.exerciseId,
      name: b.name,
      targetSets: b.sets.length,
      targetReps: b.isDuration ? 0 : (b.sets[0]?.reps ?? 0),
      targetWeightKg: b.isDuration
        ? 0
        : Math.round(
            b.sets.filter((s) => s.done).reduce((sum, s) => sum + s.weightKg, 0) /
              Math.max(1, b.sets.filter((s) => s.done).length),
          ),
    }));
    const dominantCategory = exerciseProvider.get(blocks[0].exerciseId)?.category ?? "strength";
    saveWorkoutTemplate({
      name: sessionTitle,
      category: dominantCategory,
      exercises: tplExercises,
      estimatedDurationMin: Math.max(1, Math.round(elapsed / 60)),
    });
    setShowSaveTpl(false);
    Alert.alert("Vorlage gespeichert", `„${sessionTitle}" kann jetzt im Builder wiederverwendet werden.`);
  };

  const bottomPad = (Platform.OS === "web" ? 40 : insets.bottom) + 24;
  const doneCount = blocks.reduce((n, b) => n + (b.sets.every((s) => s.done) ? 1 : 0), 0);

  // ── Pain abort confirm ────────────────────────────────────────────────────
  if (confirmPain) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: 24, justifyContent: "center" }}>
        <Stack.Screen options={{ title: "Schmerz", headerBackVisible: false }} />
        <View style={[styles.painCard, { backgroundColor: c.ink, borderRadius: c.radiusLg }]}>
          <Feather name="alert-octagon" size={30} color="#fff" />
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: "#fff", marginTop: 14 }}>Training sicher beenden</Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: "rgba(255,255,255,0.8)", marginTop: 8, lineHeight: 21 }}>
            Schmerz ist ein Stopp-Signal, kein Zielwert. Wir beenden die Einheit jetzt und markieren sie als abgebrochen —
            bei anhaltenden oder stechenden Schmerzen ärztlich abklären lassen.
          </Text>
        </View>
        <View style={{ height: 18 }} />
        <Pressable onPress={() => save("Wegen Schmerz abgebrochen")} style={[styles.bigBtn, { backgroundColor: c.ink }]}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>Sicher beenden & speichern</Text>
        </Pressable>
        <Pressable onPress={() => setConfirmPain(false)} style={{ alignItems: "center", paddingVertical: 16 }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.tertiary }}>Zurück zum Training</Text>
        </Pressable>
      </View>
    );
  }

  // ── Finish ────────────────────────────────────────────────────────────────
  if (phase === "finish") {
    const sets = collectSets();
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <Stack.Screen options={{ title: "Workout beenden", headerBackVisible: false }} />

        {/* Save-as-template modal */}
        <Modal visible={showSaveTpl} transparent animationType="fade" onRequestClose={() => setShowSaveTpl(false)}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalBox, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 18, color: c.ink }}>Als Vorlage speichern</Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.secondary, marginTop: 6 }}>
                Wähle einen Namen für die Vorlage.
              </Text>
              <TextInput
                value={tplName}
                onChangeText={setTplName}
                placeholder="Vorlagenname"
                placeholderTextColor={c.tertiary}
                style={[styles.tplInput, { borderColor: c.border, color: c.ink, backgroundColor: c.background }]}
                autoFocus
                returnKeyType="done"
              />
              <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
                <Pressable
                  onPress={() => setShowSaveTpl(false)}
                  style={[styles.modalBtn, { borderColor: c.borderStrong }]}
                >
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.secondary }}>Abbrechen</Text>
                </Pressable>
                <Pressable
                  onPress={handleSaveTemplate}
                  style={[styles.modalBtn, { backgroundColor: c.ink, borderColor: c.ink }]}
                >
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>Speichern</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>

        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 40 }} showsVerticalScrollIndicator={false}>
          <Text style={[styles.title, { color: c.ink }]}>Stark gemacht</Text>
          <Card style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap" }}>
            <FinStat label="Dauer" value={fmtClock(elapsed)} c={c} />
            <FinStat label="Übungen" value={`${blocks.length}`} c={c} />
            <FinStat label="Sätze erledigt" value={`${sets.length}`} c={c} />
            <FinStat label="Volumen" value={`${Math.round(sets.reduce((s, x) => s + (x.weightKg ?? 0) * (x.reps ?? 0), 0))} kg`} c={c} />
          </Card>
          <Text style={[styles.label, { color: c.ink }]}>Anstrengung der Einheit (RPE)</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((v) => {
              const active = sessionRpe === v;
              return (
                <Pressable
                  key={v}
                  onPress={() => { tapFeedback(); setSessionRpe(v); }}
                  style={[styles.scaleChip, { backgroundColor: active ? c.ink : c.surface, borderColor: active ? c.ink : c.border }]}
                >
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: active ? "#fff" : c.secondary }}>{v}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ height: 22 }} />
          <PrimaryButton label="Workout speichern" icon="check-circle" onPress={() => save()} />
          <Pressable
            onPress={() => { tapFeedback(); setTplName(workout?.title ?? "Eigenes Workout"); setShowSaveTpl(true); }}
            style={{ alignItems: "center", paddingVertical: 16 }}
          >
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.tertiary }}>Als Vorlage speichern</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  // ── Player ────────────────────────────────────────────────────────────────
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen options={{ title: workout?.title ?? workoutTitleRef.current, headerBackVisible: false }} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: bottomPad }} showsVerticalScrollIndicator={false}>
        {/* progress + clock */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>
            Übung {current + 1}/{blocks.length} · {doneCount} fertig
          </Text>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink, fontVariant: ["tabular-nums"] }}>{fmtClock(elapsed)}</Text>
        </View>
        <View style={[styles.progressTrack, { backgroundColor: c.surfaceSunken }]}>
          <View style={[styles.progressFill, { backgroundColor: c.ink, width: `${((current) / blocks.length) * 100}%` }]} />
        </View>

        {/* rest timer */}
        {rest > 0 ? (
          <Pressable onPress={() => { tapFeedback(); setRest(0); }} style={[styles.restBar, { backgroundColor: c.ink, borderRadius: c.radius }]}>
            <Feather name="clock" size={16} color="#fff" />
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff", flex: 1 }}>Pause läuft</Text>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: "#fff", fontVariant: ["tabular-nums"] }}>{fmtClock(rest)}</Text>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: "rgba(255,255,255,0.7)" }}>Tippen zum Überspringen</Text>
          </Pressable>
        ) : null}

        {/* current exercise */}
        <Pressable onPress={() => router.push(`/exercise/${block.exerciseId}`)}>
          <Text style={[styles.exName, { color: c.ink }]}>{block.name}</Text>
        </Pressable>
        <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary, marginTop: 2 }}>
          {block.muscleGroups.slice(0, 3).join(" · ")}
          {block.supersetWith ? `   ·   Supersatz mit ${block.supersetWith}` : ""}
        </Text>

        {/* sets */}
        <View style={{ marginTop: 16, gap: 8 }}>
          {block.sets.map((s, i) => (
            <View key={s.id} style={[styles.setRow, { borderColor: s.done ? c.ink : c.border, backgroundColor: s.done ? c.surfaceSunken : c.surface, borderRadius: c.radius }]}>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: c.secondary, width: 28 }}>{i + 1}</Text>
              {block.isDuration ? (
                <View style={{ flex: 1 }}>
                  <Text style={[styles.setMeta, { color: c.tertiary }]}>Dauer</Text>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink }}>{s.durationSec}s</Text>
                </View>
              ) : (
                <>
                  <Stepper label="Gewicht" value={`${s.weightKg}`} unit="kg" onMinus={() => patchSet(s.id, { weightKg: Math.max(0, s.weightKg - 2.5) })} onPlus={() => patchSet(s.id, { weightKg: s.weightKg + 2.5 })} c={c} disabled={s.done} />
                  <Stepper label="Wdh." value={`${s.reps}`} unit="" onMinus={() => patchSet(s.id, { reps: Math.max(0, s.reps - 1) })} onPlus={() => patchSet(s.id, { reps: s.reps + 1 })} c={c} disabled={s.done} />
                </>
              )}
              <Pressable onPress={() => markSetDone(s.id)} style={[styles.check, { borderColor: s.done ? c.ink : c.borderStrong, backgroundColor: s.done ? c.ink : "transparent" }]}>
                <Feather name="check" size={16} color={s.done ? "#fff" : c.tertiary} />
              </Pressable>
            </View>
          ))}
        </View>
        {block.sets[0]?.hint ? (
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary, marginTop: 8 }}>
            Richtwert Last: {block.sets[0].hint} · RPE-Ziel {block.sets[0].rpe}
          </Text>
        ) : null}

        {/* feedback actions */}
        <Text style={[styles.label, { color: c.ink }]}>Feedback zur Übung</Text>
        <View style={styles.actionGrid}>
          <Action icon="arrow-down" label="Zu schwer" onPress={() => adjustLoad(0.9, "reduziert")} c={c} />
          <Action icon="arrow-up" label="Zu leicht" onPress={() => adjustLoad(1.05, "erhöht")} c={c} />
          <Action icon="repeat" label="Ersetzen" onPress={replaceExercise} c={c} />
          <Action icon="alert-octagon" label="Schmerz" onPress={() => { tapFeedback(); setConfirmPain(true); }} c={c} danger />
        </View>

        <View style={{ height: 18 }} />
        <PrimaryButton
          label={current < blocks.length - 1 ? "Übung abgeschlossen" : "Workout abschließen"}
          icon="check-circle"
          onPress={completeExercise}
        />
        <Pressable onPress={() => { tapFeedback(); setPhase("finish"); }} style={{ alignItems: "center", paddingVertical: 16 }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>Training jetzt beenden</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function Stepper({ label, value, unit, onMinus, onPlus, c, disabled }: { label: string; value: string; unit: string; onMinus: () => void; onPlus: () => void; c: ReturnType<typeof useColors>; disabled?: boolean }) {
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Text style={[styles.setMeta, { color: c.tertiary }]}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
        {!disabled ? (
          <Pressable onPress={onMinus} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${label} verringern`}><Feather name="minus-circle" size={20} color={c.tertiary} /></Pressable>
        ) : null}
        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 16, color: c.ink, minWidth: 32, textAlign: "center", fontVariant: ["tabular-nums"] }}>
          {value}{unit ? <Text style={{ fontSize: 11, color: c.tertiary }}> {unit}</Text> : null}
        </Text>
        {!disabled ? (
          <Pressable onPress={onPlus} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${label} erhöhen`}><Feather name="plus-circle" size={20} color={c.ink} /></Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Action({ icon, label, onPress, c, danger }: { icon: React.ComponentProps<typeof Feather>["name"]; label: string; onPress: () => void; c: ReturnType<typeof useColors>; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[styles.action, { borderColor: danger ? c.ink : c.border, backgroundColor: danger ? c.ink : c.surface }]}>
      <Feather name={icon} size={16} color={danger ? "#fff" : c.ink} />
      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: danger ? "#fff" : c.ink }}>{label}</Text>
    </Pressable>
  );
}

function FinStat({ label, value, c }: { label: string; value: string; c: ReturnType<typeof useColors> }) {
  return (
    <View style={{ width: "50%", paddingVertical: 8 }}>
      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.tertiary, textTransform: "uppercase", letterSpacing: 0.5 }}>{label}</Text>
      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, letterSpacing: -0.5, marginTop: 3 }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: "Inter_700Bold", fontSize: 28, letterSpacing: -0.5 },
  label: { fontFamily: "Inter_600SemiBold", fontSize: 14, marginTop: 24 },
  progressTrack: { height: 4, borderRadius: 2, marginTop: 10, overflow: "hidden" },
  progressFill: { height: 4, borderRadius: 2 },
  restBar: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, marginTop: 16 },
  exName: { fontFamily: "Inter_700Bold", fontSize: 24, letterSpacing: -0.5, marginTop: 20, textDecorationLine: "underline" },
  setRow: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderWidth: StyleSheet.hairlineWidth },
  setMeta: { fontFamily: "Inter_500Medium", fontSize: 10, textTransform: "uppercase", letterSpacing: 0.5 },
  check: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  actionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  action: { width: "48%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, borderRadius: 14, borderWidth: 1 },
  scaleChip: { width: 44, height: 44, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, alignItems: "center", justifyContent: "center" },
  painCard: { padding: 22 },
  resumeCard: { padding: 22 },
  bigBtn: { alignItems: "center", paddingVertical: 18, borderRadius: 16 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center", padding: 24 },
  modalBox: { width: "100%", padding: 22, borderWidth: StyleSheet.hairlineWidth },
  tplInput: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontFamily: "Inter_400Regular", fontSize: 14, marginTop: 12 },
  modalBtn: { flex: 1, alignItems: "center", paddingVertical: 13, borderRadius: 12, borderWidth: 1 },
});
