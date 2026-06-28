// FoodLoop Move subsystem UI — strictly monochrome, deterministic.
//
// Plan tab: read-only previews of today's generated gym workout + run plan.
// Track tab: an interactive workout player (tap sets done → logWorkoutSession)
// and a running flow (pick kind/distance → logRunSession). Both feed today's
// raw Move inputs through the deterministic feedback loop and show up in History.

import { Feather } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Callout, StatGrid, StatusPill } from "@/components/pillars/parts";
import { tapFeedback, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  buildRunPlan,
  buildWorkout,
  defaultRunDistance,
  GeneratedWorkout,
  recommendRunKind,
  RUN_KINDS,
} from "@/lib/workoutBuilder";
import { DayMetrics, ExerciseSet, RunKind } from "@/lib/types";

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

const RUN_LABELS: Record<RunKind, string> = {
  easy: "Locker",
  tempo: "Tempo",
  intervall: "Intervall",
  long: "Lang",
};

// ============================================================
// Shared
// ============================================================
function MoveCardHeader({
  icon,
  eyebrow,
  title,
  right,
}: {
  icon: any;
  eyebrow: string;
  title: string;
  right?: React.ReactNode;
}) {
  const c = useColors();
  return (
    <View style={styles.cardHead}>
      <View style={[styles.cardIcon, { backgroundColor: c.surfaceSunken }]}>
        <Feather name={icon} size={16} color={c.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.eyebrow, { color: c.tertiary }]}>{eyebrow}</Text>
        <Text style={[styles.cardTitle, { color: c.ink }]}>{title}</Text>
      </View>
      {right}
    </View>
  );
}

// ============================================================
// PLAN — read-only previews
// ============================================================
export function WorkoutPlanCard({
  today,
  history,
  recoverScore,
}: {
  today: DayMetrics;
  history: DayMetrics[];
  recoverScore: number;
}) {
  const c = useColors();
  const workout = useMemo(
    () => buildWorkout(today, history, recoverScore),
    // Freeze to the day so the plan stays stable as inputs update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [today.date],
  );

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <MoveCardHeader
        icon="activity"
        eyebrow="HEUTIGES WORKOUT"
        title={workout.title}
        right={<StatusPill label={workout.cap} tone={workout.capLevel === 1 ? "warn" : "good"} />}
      />
      <Text style={[styles.body, { color: c.secondary }]}>{workout.intent}</Text>

      <View style={{ gap: 8, marginTop: 14 }}>
        {workout.exercises.map((pe, i) => (
          <View key={pe.exercise.id} style={[styles.exRow, { borderColor: c.border }]}>
            <View style={[styles.exIndex, { borderColor: c.borderStrong }]}>
              <Text style={[styles.exIndexText, { color: c.ink }]}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.exName, { color: c.ink }]}>{pe.exercise.name}</Text>
              <Text style={[styles.exMeta, { color: c.tertiary }]}>
                {pe.exercise.muscleGroups.slice(0, 3).join(" · ")}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={[styles.exScheme, { color: c.ink }]}>
                {pe.sets} × {pe.reps}
              </Text>
              <Text style={[styles.exMeta, { color: c.tertiary }]}>RPE {pe.targetRpe}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={{ marginTop: 14 }}>
        <StatGrid
          items={[
            { label: "Übungen", value: `${workout.exercises.length}` },
            { label: "Sätze", value: `${workout.totalSets}` },
            { label: "Last", value: `${workout.estLoad}` },
            { label: "Dauer", value: `~${workout.estDurationMin} Min` },
          ]}
        />
      </View>
      <Callout icon="play" text="Im Track-Tab Satz für Satz abhaken und abschließen — fließt direkt in deinen Score." />
    </View>
  );
}

export function RunPlanCard({
  today,
  history,
  recoverScore,
}: {
  today: DayMetrics;
  history: DayMetrics[];
  recoverScore: number;
}) {
  const c = useColors();
  const plan = useMemo(() => {
    const kind = recommendRunKind(today, history, recoverScore);
    return buildRunPlan(kind, defaultRunDistance(kind), recoverScore);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today.date]);

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <MoveCardHeader
        icon="navigation"
        eyebrow="EMPFOHLENER LAUF"
        title={plan.label}
        right={<StatusPill label={plan.zone} tone="neutral" />}
      />
      <Text style={[styles.body, { color: c.secondary }]}>{plan.intent}</Text>
      <View style={{ marginTop: 14 }}>
        <StatGrid
          items={[
            { label: "Distanz", value: `${plan.distanceKm} km` },
            { label: "Pace", value: plan.paceLabel },
            { label: "Dauer", value: `~${plan.durationMin} Min` },
            { label: "Last", value: `${plan.estLoad}` },
          ]}
        />
      </View>
      <Callout icon="play" text="Im Track-Tab Distanz anpassen und den Lauf abschließen." />
    </View>
  );
}

// ============================================================
// TRACK — interactive workout player
// ============================================================
export function WorkoutPlayer({
  today,
  history,
  recoverScore,
}: {
  today: DayMetrics;
  history: DayMetrics[];
  recoverScore: number;
}) {
  const c = useColors();
  const { logWorkoutSession } = useFoodLoop();
  const workout: GeneratedWorkout = useMemo(
    () => buildWorkout(today, history, recoverScore),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [today.date],
  );

  // done[exerciseIndex] = number of completed sets for that exercise.
  const [done, setDone] = useState<number[]>(() => workout.exercises.map(() => 0));
  const [loggedAt, setLoggedAt] = useState<number | null>(null);

  const doneSets = done.reduce((s, n) => s + n, 0);
  const doneLoad = workout.exercises.reduce(
    (s, pe, i) => s + done[i] * pe.loadPerSet,
    0,
  );
  const ratio = workout.totalSets ? doneSets / workout.totalSets : 0;

  const toggleSet = (exIdx: number, setIdx: number) => {
    tapFeedback();
    setLoggedAt(null);
    setDone((prev) => {
      const next = [...prev];
      // Tap a pip: if it's already filled, set count to that index (un-fill it
      // and everything after); otherwise fill up to and including it.
      next[exIdx] = setIdx + 1 <= prev[exIdx] ? setIdx : setIdx + 1;
      return next;
    });
  };

  const complete = () => {
    if (doneSets === 0) return;
    tapFeedback();
    const sets: ExerciseSet[] = [];
    workout.exercises.forEach((pe, i) => {
      for (let s = 0; s < done[i]; s++) {
        sets.push({
          id: uid(),
          exerciseId: pe.exercise.id,
          reps: pe.reps,
          rpe: pe.targetRpe,
          done: true,
        });
      }
    });
    const durationMin = Math.max(5, Math.round(workout.estDurationMin * ratio));
    logWorkoutSession({
      title: workout.title,
      category: workout.category,
      sets,
      durationMin,
      load: doneLoad,
      completed: true,
    });
    setLoggedAt(Date.now());
    setDone(workout.exercises.map(() => 0));
  };

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <MoveCardHeader
        icon="activity"
        eyebrow="WORKOUT TRACKEN"
        title={workout.title}
        right={<StatusPill label={workout.cap} tone={workout.capLevel === 1 ? "warn" : "good"} />}
      />

      <View style={{ gap: 12, marginTop: 12 }}>
        {workout.exercises.map((pe, i) => (
          <View key={pe.exercise.id} style={[styles.playerRow, { borderColor: c.border }]}>
            <View style={styles.playerTop}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.exName, { color: c.ink }]}>{pe.exercise.name}</Text>
                <Text style={[styles.exMeta, { color: c.tertiary }]}>
                  {pe.sets} × {pe.reps} · RPE {pe.targetRpe} · Last {pe.loadPerSet}/Satz
                </Text>
              </View>
              <Text style={[styles.exCount, { color: c.ink }]}>
                {done[i]}/{pe.sets}
              </Text>
            </View>
            <View style={styles.pips}>
              {Array.from({ length: pe.sets }).map((_, s) => {
                const filled = s < done[i];
                return (
                  <Pressable
                    key={s}
                    onPress={() => toggleSet(i, s)}
                    hitSlop={6}
                    style={({ pressed }) => [
                      styles.pip,
                      {
                        backgroundColor: filled ? c.ink : "transparent",
                        borderColor: filled ? c.ink : c.borderStrong,
                        opacity: pressed ? 0.6 : 1,
                      },
                    ]}
                  >
                    {filled ? <Feather name="check" size={13} color="#fff" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </View>

      <View style={{ marginTop: 14 }}>
        <StatGrid
          items={[
            { label: "Sätze", value: `${doneSets}/${workout.totalSets}` },
            { label: "Last", value: `${doneLoad}` },
            { label: "Fortschritt", value: `${Math.round(ratio * 100)}%` },
          ]}
        />
      </View>

      <Pressable
        onPress={complete}
        disabled={doneSets === 0}
        style={({ pressed }) => [
          styles.cta,
          {
            backgroundColor: doneSets === 0 ? c.surfaceSunken : c.ink,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <Feather name="check-circle" size={16} color={doneSets === 0 ? c.tertiary : "#fff"} />
        <Text style={[styles.ctaText, { color: doneSets === 0 ? c.tertiary : "#fff" }]}>
          Workout abschließen
        </Text>
      </Pressable>

      {loggedAt ? (
        <Callout icon="zap" text="Workout geloggt — Last & aktive Minuten sind im heutigen Score verrechnet und im Verlauf gespeichert." />
      ) : null}
    </View>
  );
}

// ============================================================
// TRACK — running flow
// ============================================================
export function RunTracker({
  today,
  history,
  recoverScore,
}: {
  today: DayMetrics;
  history: DayMetrics[];
  recoverScore: number;
}) {
  const c = useColors();
  const { logRunSession } = useFoodLoop();
  const recommended = useMemo(
    () => recommendRunKind(today, history, recoverScore),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [today.date],
  );

  const [kind, setKind] = useState<RunKind>(recommended);
  const [distance, setDistance] = useState<number>(() => defaultRunDistance(recommended));
  const [loggedAt, setLoggedAt] = useState<number | null>(null);

  const plan = buildRunPlan(kind, distance, recoverScore);

  const selectKind = (k: RunKind) => {
    tapFeedback();
    setLoggedAt(null);
    setKind(k);
    setDistance(defaultRunDistance(k));
  };

  const step = (delta: number) => {
    tapFeedback();
    setLoggedAt(null);
    setDistance((d) => Math.max(1, Math.min(30, Math.round((d + delta) * 10) / 10)));
  };

  const complete = () => {
    tapFeedback();
    logRunSession({
      kind: plan.kind,
      distanceKm: plan.distanceKm,
      durationMin: plan.durationMin,
      avgPaceSecPerKm: plan.paceSecPerKm,
      load: plan.estLoad,
      completed: true,
    });
    setLoggedAt(Date.now());
  };

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg }]}>
      <MoveCardHeader icon="navigation" eyebrow="LAUF TRACKEN" title={plan.label} right={<StatusPill label={plan.zone} tone="neutral" />} />

      <View style={styles.kindRow}>
        {RUN_KINDS.map((k) => {
          const active = k === kind;
          return (
            <Pressable
              key={k}
              onPress={() => selectKind(k)}
              style={({ pressed }) => [
                styles.kindChip,
                {
                  backgroundColor: active ? c.ink : "transparent",
                  borderColor: active ? c.ink : c.borderStrong,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text style={[styles.kindText, { color: active ? "#fff" : c.secondary }]}>
                {RUN_LABELS[k]}
              </Text>
              {k === recommended ? (
                <View style={[styles.recoDot, { backgroundColor: active ? "#fff" : c.ink }]} />
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.stepper, { borderColor: c.border }]}>
        <Text style={[styles.stepperLabel, { color: c.secondary }]}>Distanz</Text>
        <View style={styles.stepperCtl}>
          <Pressable
            onPress={() => step(-0.5)}
            hitSlop={8}
            style={({ pressed }) => [styles.stepBtn, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 }]}
          >
            <Feather name="minus" size={16} color={c.ink} />
          </Pressable>
          <Text style={[styles.stepValue, { color: c.ink }]}>{plan.distanceKm} km</Text>
          <Pressable
            onPress={() => step(0.5)}
            hitSlop={8}
            style={({ pressed }) => [styles.stepBtn, { borderColor: c.borderStrong, opacity: pressed ? 0.6 : 1 }]}
          >
            <Feather name="plus" size={16} color={c.ink} />
          </Pressable>
        </View>
      </View>

      <View style={{ marginTop: 14 }}>
        <StatGrid
          items={[
            { label: "Pace", value: plan.paceLabel },
            { label: "Dauer", value: `~${plan.durationMin} Min` },
            { label: "Schritte", value: `~${Math.round(plan.distanceKm * 1300).toLocaleString("de-DE")}` },
            { label: "Last", value: `${plan.estLoad}` },
          ]}
        />
      </View>

      <Pressable
        onPress={complete}
        style={({ pressed }) => [styles.cta, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
      >
        <Feather name="check-circle" size={16} color="#fff" />
        <Text style={[styles.ctaText, { color: "#fff" }]}>Lauf abschließen</Text>
      </Pressable>

      {loggedAt ? (
        <Callout icon="zap" text={`${plan.distanceKm} km geloggt — Last, aktive Minuten und Schritte sind im heutigen Score verrechnet und im Verlauf gespeichert.`} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  cardIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 0.7,
  },
  cardTitle: { fontFamily: "Inter_700Bold", fontSize: 16, letterSpacing: -0.3, marginTop: 2 },
  body: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19, marginTop: 12 },

  exRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
  },
  exIndex: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  exIndexText: { fontFamily: "Inter_700Bold", fontSize: 11 },
  exName: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  exMeta: { fontFamily: "Inter_400Regular", fontSize: 11, marginTop: 3 },
  exScheme: { fontFamily: "Inter_700Bold", fontSize: 15 },

  playerRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  playerTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  exCount: { fontFamily: "Inter_700Bold", fontSize: 14 },
  pips: { flexDirection: "row", gap: 8 },
  pip: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },

  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    marginTop: 16,
  },
  ctaText: { fontFamily: "Inter_600SemiBold", fontSize: 14 },

  kindRow: { flexDirection: "row", gap: 8, marginTop: 14 },
  kindChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 9,
  },
  kindText: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  recoDot: { width: 5, height: 5, borderRadius: 999 },

  stepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginTop: 12,
  },
  stepperLabel: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  stepperCtl: { flexDirection: "row", alignItems: "center", gap: 16 },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  stepValue: { fontFamily: "Inter_700Bold", fontSize: 16, minWidth: 64, textAlign: "center" },
});
