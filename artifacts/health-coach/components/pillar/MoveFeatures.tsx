import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import {
  BulletList,
  Callout,
  FeatureSection,
  RangeMeter,
  SegmentedTabs,
  Sparkline,
  StackedBar,
  StatGrid,
  StatusPill,
} from "@/components/pillars/parts";
import { MetricCorridor, ZoneScale } from "@/components/viz";
import { LockedFeatureCard } from "@/components/LockedFeatureCard";
import { tapFeedback, withAlpha } from "@/components/ui";
import { InfoIcon } from "@/components/GlossarySheet";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  fitnessEstimate,
  hrZones,
  injuryRisk,
  loadStatus,
  mobilityRoutine,
  trainingCalibration,
} from "@/lib/pillarEngines";
import { buildRunDashboard, computeRunningInjuryRisk, adaptDailyWorkout, buildRunPlan } from "@/lib/runningEngine";
import {
  buildPeriodizedPlan,
  currentPeriodizedWeek,
  currentPlanWeekNumber,
  daysToEvent,
  macroCycleProgress,
  phaseLabel,
  planStatusLine,
  sportLabel,
  sportPerformanceModel,
  volumeIndex,
  weeksRemaining,
  adaptPeriodizedSessions,
  plannedTrainingForDate,
  SPORT_GOALS,
} from "@/lib/periodizationEngine";
import type { PlannedTrainingDay } from "@/lib/periodizationEngine";
import {
  RUN_KIND_META,
  RUN_PLANS,
  RunPlanId,
  estimate1RM,
  fmtClock,
  fmtDuration,
  fmtPace,
  getRunPlan,
  nextRunSession,
  personalRecords,
  runStats,
  volumeByMuscle,
  runningContextForMove,
} from "@/lib/moveEngine";
import { exerciseProvider } from "@/lib/providers";
import { toWeatherContext } from "@/lib/weatherUtils";
import type {
  DayMetrics,
  MoveGoal,
  PeriodizedPlan,
  SportType,
  CyclePhase,
  RunActivity,
  RunSession,
  RunningGoalType,
  RunningWorkout,
  ScoreResult,
  WeatherContext,
  WorkoutSession,
} from "@/lib/types";
import { styles } from "./pillarStyles";
import { addDaysIso } from "./pillarUtils";

type PillarView = "plan" | "track" | "insights";

// ============================================================
// MOVE features
// ============================================================
// ---- goal-type metadata used in MoveFeatures --------------------------------
const GOAL_META: Record<RunningGoalType, { label: string; subtitle: string; icon: string }> = {
  "5k":           { label: "5 km",                  subtitle: "8 Wochen · bis zu 28 km/Woche",  icon: "zap" },
  "10k":          { label: "10 km",                 subtitle: "10 Wochen · bis zu 42 km/Woche", icon: "trending-up" },
  halbmarathon:   { label: "Halbmarathon",          subtitle: "16 Wochen · bis zu 58 km/Woche", icon: "flag" },
  marathon:       { label: "Marathon",              subtitle: "16 Wochen · bis zu 65 km/Woche", icon: "award" },
  ausdauer:       { label: "Allgemeine Ausdauer",   subtitle: "8 Wochen · Basis aufbauen",       icon: "activity" },
  fettverbrennung:{ label: "Fettverbrennung",       subtitle: "8 Wochen · Zone-2-Fokus",         icon: "sun" },
};

const DAY_LABELS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

function currentPlanWeek(startDate: string, todayIso: string): number {
  const ms = Date.parse(`${startDate}T00:00:00Z`);
  const now = Date.parse(`${todayIso}T00:00:00Z`);
  if (Number.isNaN(ms) || Number.isNaN(now)) return 1;
  return Math.max(1, Math.floor((now - ms) / (7 * 86_400_000)) + 1);
}

// Feature Assignment Notes — strict tab responsibility for the Move pillar:
//
// Plan (future-oriented content only):
//   - Lauf-Dashboard — today's/upcoming adapted workout + goal setup CTA.
//   - Wochenplan — this week's planned running sessions.
//   - Trainingsarten — pick & start a session type.
//   - Periodisierung — upcoming training phases.
//   - Krafttraining — workout builder / templates to start.
//   - Trainings-Kalibrierung — today's recommended load cap.
//   - Herzfrequenz-Zonen — target zones for upcoming sessions.
//   - Mobility-Routine — recommended routine to do next.
//
// Einblicke (explanatory & analytical content only, derived from existing data):
//   - Leistungsmodell — MOVED from Plan: explains modelled fitness (VDOT/FTP/
//     1RM zones) from logged history; analysis, not planning.
//   - Pillar-Verbindungen — MOVED from Plan: explains cross-pillar effects.
//   - Lauf-Statistik — MOVED from Messen: PBs, streaks, pace trends, HF zones —
//     analysis of already-logged runs.
//   - Lauf-Verletzungsrisiko — MOVED from Messen: risk analysis.
//   - Kraft-Fortschritt — MOVED from Messen: PR/1RM & volume analysis.
//   - Belastungssteuerung (ACWR) — MOVED from Messen: load-ratio analysis.
//   - Allgemeines Verletzungsrisiko — MOVED from Messen: risk analysis.
//   - VO₂max & Fitnessalter — MOVED from Messen: derived fitness analysis.
//
// Messen / Track (recording actions only):
//   - Runs & strength sets are recorded in the Workout-Player screens; the
//     parent tab keeps the measured Metriken list.
//
// Bibliothek & Verlauf: unchanged.
export function MoveFeatures({
  view,
  today,
  history,
  recoverScore,
}: {
  view: PillarView;
  today: DayMetrics;
  history: DayMetrics[];
  recoverScore: number;
}) {
  const c = useColors();
  const {
    runSessions,
    workoutSessions,
    runActivities,
    runningPlan,
    runningGoal,
    moveGoal,
    periodizedPlan,
    setRunningPlan,
    setRunningGoal,
    setMoveGoal,
    setPeriodizedPlan,
    logRunSession,
    addRunActivity,
    score,
    weather: weatherState,
  } = useFoodLoop();

  // Thread weather into running/move engines — same guard as Today screen.
  const weatherCtx: WeatherContext | undefined =
    weatherState.status === "ready" ? toWeatherContext(weatherState.data) : undefined;

  const load = loadStatus(today, history);
  const cal = trainingCalibration(today, history, recoverScore);
  const risk = injuryRisk(today, history);
  const zones = hrZones(today, recoverScore);
  const fit = fitnessEstimate(today, history);
  const mob = mobilityRoutine(today);
  const plan = view === "plan";
  const insights = view === "insights";

  // --- Running goal sheet state ---
  const [showGoalSheet, setShowGoalSheet] = useState(false);
  const [selectedGoalType, setSelectedGoalType] = useState<RunningGoalType>(
    runningGoal?.type ?? "10k",
  );
  const [selectedLevel, setSelectedLevel] = useState<"Einsteiger" | "Fortgeschritten" | "Athlet">("Fortgeschritten");
  const [daysPerWeek, setDaysPerWeek] = useState(3);

  // --- Move Periodization goal sheet state ---
  const [showPeriodSheet, setPeriodSheet] = useState(false);
  const [periodSport, setPeriodSport] = useState<SportType>(moveGoal?.sport ?? "laufen");
  const [periodGoalId, setPeriodGoalId] = useState<string>(
    moveGoal ? (SPORT_GOALS[moveGoal.sport][0]?.id ?? "") : "10k",
  );
  const [periodLevel, setPeriodLevel] = useState<MoveGoal["level"]>(moveGoal?.level ?? "Fortgeschritten");
  const [periodDays, setPeriodDays] = useState<number>(moveGoal?.daysPerWeek ?? 3);
  const [periodTargetDate, setPeriodTargetDate] = useState<string>(moveGoal?.targetDate ?? "");

  const SPORT_LIST: SportType[] = ["laufen", "radfahren", "kraft", "schwimmen", "hiit"];
  const SPORT_ICONS: Record<SportType, keyof typeof Feather.glyphMap> = {
    laufen:    "navigation",
    radfahren: "wind",
    kraft:     "layers",
    schwimmen: "droplet",
    hiit:      "zap",
  };

  // When sport changes, reset goal selection to first available
  const handlePeriodSportChange = (s: SportType) => {
    setPeriodSport(s);
    setPeriodGoalId(SPORT_GOALS[s][0]?.id ?? "");
  };

  const handleSavePeriodGoal = () => {
    tapFeedback();
    const goalDef = SPORT_GOALS[periodSport].find((g) => g.id === periodGoalId)
      ?? SPORT_GOALS[periodSport][0];
    const newGoal: MoveGoal = {
      id: `mg-${Date.now()}`,
      sport: periodSport,
      goalLabel: goalDef?.label ?? periodGoalId,
      targetDate: periodTargetDate || undefined,
      daysPerWeek: periodDays,
      level: periodLevel,
      createdAt: Date.now(),
    };
    const newPlan = buildPeriodizedPlan(
      periodSport,
      newGoal.goalLabel,
      today.date,
      history,
      { level: periodLevel, daysPerWeek: periodDays },
      periodTargetDate || undefined,
    );
    newGoal.planId = newPlan.id;
    setMoveGoal(newGoal);
    setPeriodizedPlan(newPlan);
    setPeriodSheet(false);
  };

  // Derived periodization data
  const activePeriodWeek = periodizedPlan
    ? currentPeriodizedWeek(periodizedPlan, today.date)
    : null;
  const periodProgress = periodizedPlan
    ? macroCycleProgress(periodizedPlan, today.date)
    : 0;
  const periodWeeksLeft = periodizedPlan
    ? weeksRemaining(periodizedPlan, today.date)
    : 0;
  const periodDaysToEvent = (periodizedPlan && moveGoal?.targetDate)
    ? daysToEvent(periodizedPlan, today.date)
    : 0;

  // --- Legacy quick-plan selector (kept for the "free run" chips) ---
  const [planId, setPlanId] = useState<RunPlanId>("10k");
  const runsDone = runSessions.filter((r) => r.completed).length;
  const activePlan = getRunPlan(planId);
  const nextRun = nextRunSession(activePlan, runsDone, today, history, recoverScore);

  // --- Running Dashboard (uses richer RunActivity data) ---
  const adaptResult = runningPlan
    ? adaptDailyWorkout(runningPlan, today, history, score, weatherCtx)
    : null;
  const adaptedWorkout: RunningWorkout | null = adaptResult?.workout ?? null;
  const dashboard = buildRunDashboard(history, runActivities, adaptedWorkout);

  // --- Running-specific injury risk ---
  const runInjuryRisk = computeRunningInjuryRisk(history, runActivities);

  const prs = personalRecords(workoutSessions);
  const volume = volumeByMuscle(workoutSessions, today.date);
  const maxVol = Math.max(1, ...volume.map((v) => v.sets));

  // --- Weekly plan: workouts for the current week ---
  const planWeek = runningPlan ? currentPlanWeek(runningPlan.startDate, today.date) : 1;
  const weekWorkouts = runningPlan
    ? runningPlan.workouts.filter((w) => w.week === planWeek)
    : [];

  // Helper: mark a workout as done.
  // 1. Updates runningPlan workout status → "completed" (persisted via setRunningPlan)
  // 2. Writes runSession for rewards engine (workout rule, 25 pts)
  // 3. Writes runActivity for dashboard/track read-path
  const handleCompleteWorkout = (w: RunningWorkout) => {
    if (w.status === "completed") return; // guard: prevent double-completion
    tapFeedback();
    const durationMin = w.durationMin ?? Math.round(w.distanceKm * 6);
    const avgPace = w.targetPaceSecPerKm ?? 360;
    const load = Math.round(durationMin * 1.0);
    const activityId = `ra-complete-${w.id}-${Date.now()}`;

    // 1. Persist plan workout status
    if (runningPlan) {
      const updatedPlan = {
        ...runningPlan,
        workouts: runningPlan.workouts.map((pw) =>
          pw.id === w.id ? { ...pw, status: "completed" as const, completedActivityId: activityId } : pw,
        ),
      };
      setRunningPlan(updatedPlan);
    }

    // 2. Feed rewards engine via logRunSession (completed: true → "workout" rule)
    logRunSession({
      kind: w.kind,
      distanceKm: w.distanceKm,
      durationMin,
      avgPaceSecPerKm: avgPace,
      load,
      completed: true,
    });

    // 3. Feed dashboard/track read-path via addRunActivity
    const activity: RunActivity = {
      id: activityId,
      date: today.date,
      kind: w.kind,
      distanceKm: w.distanceKm,
      durationSec: durationMin * 60,
      avgPaceSecPerKm: avgPace,
      load,
      planId: runningPlan?.id,
      workoutId: w.id,
      at: Date.now(),
    };
    addRunActivity(activity);
  };

  // Helper: save running goal + generate plan.
  // Uses selectedLevel + daysPerWeek to post-process the plan:
  //  - Level "Einsteiger" → keeps only the first daysPerWeek workouts/week (lower volume)
  //  - Level "Athlet"     → keeps all workouts up to daysPerWeek (higher volume)
  //  - Level "Fortgeschritten" → default plan output, capped to daysPerWeek
  const handleSaveGoal = () => {
    tapFeedback();
    const levelPaceAdj =
      selectedLevel === "Einsteiger" ? 30 : selectedLevel === "Athlet" ? -15 : 0; // sec/km offset vs baseline
    const currentPace = Math.max(240,
      (dashboard.avgPaceSecPerKm > 0 ? dashboard.avgPaceSecPerKm : 360) + levelPaceAdj,
    );
    const rawPlan = buildRunPlan(selectedGoalType, {
      startDate: today.date,
      currentPaceSecPerKm: currentPace,
      vo2max: fit.vo2max,
    });
    // Post-process: cap workouts per week to daysPerWeek.
    // Sort by volume priority (long run first, then tempo, then rest) within each week.
    const PRIORITY: Record<string, number> = {
      long: 1, tempo: 2, intervall: 2, zone2: 3, easy: 4, recovery: 5,
    };
    const workoutsByWeek: Record<number, typeof rawPlan.workouts> = {};
    rawPlan.workouts.forEach((w) => {
      if (!workoutsByWeek[w.week]) workoutsByWeek[w.week] = [];
      workoutsByWeek[w.week].push(w);
    });
    const filteredWorkouts = Object.values(workoutsByWeek).flatMap((ws) => {
      const sorted = [...ws].sort((a, b) => (PRIORITY[a.kind] ?? 9) - (PRIORITY[b.kind] ?? 9));
      return sorted.slice(0, daysPerWeek);
    });
    const newPlan = { ...rawPlan, workouts: filteredWorkouts };
    setRunningPlan(newPlan);
    setRunningGoal({
      id: `rg-${Date.now()}`,
      type: selectedGoalType,
      label: `${GOAL_META[selectedGoalType].label} (${selectedLevel})`,
      currentPaceSecPerKm: currentPace,
      planId: newPlan.id,
      createdAt: Date.now(),
    });
    setShowGoalSheet(false);
  };

  return (
    <>
      {/* ================================================================
          PLAN TAB
          ================================================================ */}

      {/* ---- Running Dashboard Hero ---- */}
      {plan && (
      <FeatureSection icon="navigation" title="Lauf-Dashboard" tag="LAUFEN" summary={`${dashboard.weekKm} km diese Woche · Ø ${dashboard.avgPaceSecPerKm > 0 ? fmtPace(dashboard.avgPaceSecPerKm) : "–"}/km`} defaultOpen>
        {/* KM-Trio */}
        <StatGrid
          items={[
            { label: "Diese Woche", value: `${dashboard.weekKm} km` },
            { label: "Dieser Monat", value: `${dashboard.monthKm} km` },
            { label: "Gesamt", value: `${dashboard.totalKm} km` },
            { label: "Streak", value: dashboard.currentStreakDays > 0 ? `${dashboard.currentStreakDays}T` : "–" },
            { label: "Ø Tempo", value: dashboard.avgPaceSecPerKm > 0 ? `${fmtPace(dashboard.avgPaceSecPerKm)}/km` : "–" },
            { label: "Ø Woche", value: `${dashboard.avgWeeklyKm} km` },
          ]}
        />

        {/* Adapted Next Workout card (from real plan) or fallback next run */}
        {adaptedWorkout ? (
          <>
            <Text style={[styles.subLabel, { color: c.ink }]}>Heutige Einheit</Text>
            <View style={[styles.nextRunCard, { borderColor: c.borderStrong, borderRadius: c.radius }]}>
              <View style={styles.rowBetween}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink }}>
                  {RUN_KIND_META[adaptedWorkout.kind].label}
                </Text>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>
                  {adaptedWorkout.distanceKm} km · ~{fmtDuration(adaptedWorkout.durationMin ?? Math.round(adaptedWorkout.distanceKm * 6))}
                </Text>
              </View>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 4, lineHeight: 18 }}>
                {adaptedWorkout.description}
              </Text>
              {/* Ziel-HRZ + Pace-Bereich */}
              <View style={[styles.rowBetween, { marginTop: 8 }]}>
                <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                  <Feather name="heart" size={13} color={c.secondary} />
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
                    {RUN_KIND_META[adaptedWorkout.kind].zone}
                  </Text>
                </View>
                {adaptedWorkout.targetPaceSecPerKm ? (
                  <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                    <Feather name="zap" size={13} color={c.secondary} />
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>
                      Ziel: {fmtPace(adaptedWorkout.targetPaceSecPerKm)}/km
                    </Text>
                  </View>
                ) : null}
              </View>
              {/* Warmup / Hauptteil / Cooldown */}
              <View style={{ gap: 4, marginTop: 8 }}>
                {(["Aufwärmen", "Hauptteil", "Abkühlen"] as const).map((phase, i) => {
                  const mins = i === 0
                    ? (adaptedWorkout.warmupMin ?? 8)
                    : i === 2
                    ? (adaptedWorkout.cooldownMin ?? 5)
                    : (adaptedWorkout.durationMin ?? Math.round(adaptedWorkout.distanceKm * 6))
                      - (adaptedWorkout.warmupMin ?? 8)
                      - (adaptedWorkout.cooldownMin ?? 5);
                  const desc = i === 0
                    ? "Lockeres Joggen, Gelenke aktivieren"
                    : i === 2
                    ? "Auslaufen, Dehnen"
                    : `${RUN_KIND_META[adaptedWorkout.kind].purpose}`;
                  return (
                    <View key={phase} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                      <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: i === 1 ? c.ink : c.surfaceSunken, alignItems: "center", justifyContent: "center" }}>
                        <Text style={{ fontFamily: "Inter_700Bold", fontSize: 10, color: i === 1 ? "#fff" : c.secondary }}>{i + 1}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{phase} · {Math.max(1, mins)} Min</Text>
                        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, lineHeight: 16 }}>{desc}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
              {adaptResult?.adapted ? (
                <View style={[styles.gateInline, { borderColor: c.borderStrong }]}>
                  <Feather name="shield" size={13} color={c.ink} />
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.ink, flex: 1, lineHeight: 16 }}>
                    Einheit angepasst — {adaptResult.reason}
                  </Text>
                </View>
              ) : null}
              <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                <Pressable
                  onPress={() => handleCompleteWorkout(adaptedWorkout)}
                  style={[styles.inlineCta, { backgroundColor: c.ink, flex: 1, marginTop: 0 }]}
                >
                  <Feather name="check" size={15} color="#fff" />
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>Absolviert</Text>
                </Pressable>
                <Pressable
                  onPress={() => { tapFeedback(); router.push(`/move/run?kind=${adaptedWorkout.kind}`); }}
                  style={[styles.inlineCta, { backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderStrong, flex: 1, marginTop: 0 }]}
                >
                  <Feather name="play" size={15} color={c.ink} />
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Starten</Text>
                </Pressable>
              </View>
            </View>
          </>
        ) : (
          <>
            <Text style={[styles.subLabel, { color: c.ink }]}>Nächste Einheit (Schnellplan)</Text>
            <View style={[styles.nextRunCard, { borderColor: c.borderStrong, borderRadius: c.radius }]}>
              <View style={styles.rowBetween}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: c.ink }}>{RUN_KIND_META[nextRun.type].label}</Text>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>{nextRun.km} km · ~{fmtDuration(nextRun.estMinutes)}</Text>
              </View>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.secondary, marginTop: 4, lineHeight: 18 }}>{nextRun.note}</Text>
              {nextRun.gated && nextRun.gateNote ? (
                <View style={[styles.gateInline, { borderColor: c.borderStrong }]}>
                  <Feather name="shield" size={13} color={c.ink} />
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.ink, flex: 1, lineHeight: 16 }}>{nextRun.gateNote}</Text>
                </View>
              ) : null}
              <Pressable onPress={() => { tapFeedback(); router.push(`/move/run?kind=${nextRun.type}`); }} style={[styles.inlineCta, { backgroundColor: c.ink }]}>
                <Feather name="play" size={15} color="#fff" />
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>Diese Einheit starten</Text>
              </Pressable>
            </View>
          </>
        )}

        {/* Persönliche Bestzeiten */}
        {dashboard.pbs.length > 0 && (
          <>
            <Text style={[styles.subLabel, { color: c.ink }]}>Persönliche Bestzeiten</Text>
            <View style={{ gap: 8 }}>
              {dashboard.pbs.map((pb) => (
                <View key={pb.label} style={[styles.zoneRow, { borderColor: c.border }]}>
                  <Text style={[styles.zoneLabel, { color: c.ink }]}>{pb.label}</Text>
                  <Text style={[styles.zoneBpm, { color: c.ink }]}>
                    {fmtPace(pb.paceSecPerKm)}/km · {pb.date}
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* Goal CTA */}
        <Pressable
          onPress={() => { tapFeedback(); setShowGoalSheet(true); }}
          style={[styles.inlineCta, { backgroundColor: runningGoal ? c.surface : c.ink, borderWidth: runningGoal ? 1 : 0, borderColor: c.borderStrong }]}
        >
          <Feather name="target" size={15} color={runningGoal ? c.ink : "#fff"} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: runningGoal ? c.ink : "#fff" }}>
            {runningGoal ? `Ziel: ${runningGoal.label} — ändern` : "Laufziel setzen"}
          </Text>
        </Pressable>
      </FeatureSection>
      )}

      {/* ---- Trainingsplan Wochenansicht ---- */}
      {plan && runningPlan && (
      <FeatureSection icon="calendar" title="Wochenplan" tag={`WOCHE ${planWeek}/${runningPlan.totalWeeks}`} summary={`${runningPlan.title} · ${weekWorkouts.length} Einheiten diese Woche`} defaultOpen>
        <Callout icon="info" text={runningPlan.rationale} />

        {/* 7-day compact grid: Mo – So */}
        {(() => {
          const todayDate = today.date; // YYYY-MM-DD
          const todayDow = new Date(todayDate).getDay(); // 0=Sun
          // Compute Monday of current week
          const mondayOffset = (todayDow === 0 ? -6 : 1 - todayDow);
          const mondayMs = new Date(todayDate).getTime() + mondayOffset * 86400_000;
          const DAYS_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
          // Map weekWorkouts by their .day (1=Mo..7=So)
          const byDay: Record<number, RunningWorkout[]> = {};
          weekWorkouts.forEach((w) => { const d = ((w.day - 1) % 7) + 1; if (!byDay[d]) byDay[d] = []; byDay[d].push(w); });
          return (
            <View style={{ flexDirection: "row", gap: 4, marginBottom: 4 }}>
              {DAYS_SHORT.map((dayShort, idx) => {
                const dayNum = idx + 1; // 1=Mo..7=So
                const cellDateMs = mondayMs + idx * 86400_000;
                const cellDate = new Date(cellDateMs).toISOString().slice(0, 10);
                const isToday = cellDate === todayDate;
                const isPast = cellDate < todayDate;
                const workoutsForDay = byDay[dayNum] ?? [];
                const hasWorkout = workoutsForDay.length > 0;
                const allDone = hasWorkout && workoutsForDay.every((w) => w.status === "completed");
                const isRest = !hasWorkout;

                const cellBg = allDone
                  ? c.ink
                  : isToday && hasWorkout
                  ? c.ink
                  : isToday
                  ? c.surfaceSunken
                  : c.surface;
                const cellBorder = isToday ? c.ink : allDone ? c.ink : c.border;
                const labelColor = (allDone || (isToday && hasWorkout)) ? "#fff" : isToday ? c.ink : c.secondary;

                return (
                  <View
                    key={dayShort}
                    style={{
                      flex: 1,
                      alignItems: "center",
                      paddingVertical: 10,
                      paddingHorizontal: 2,
                      borderRadius: c.radius,
                      borderWidth: isToday ? 1.5 : 1,
                      borderColor: cellBorder,
                      backgroundColor: cellBg,
                      gap: 4,
                      opacity: isPast && isRest ? 0.5 : 1,
                    }}
                  >
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 10, color: labelColor }}>{dayShort}</Text>
                    {allDone ? (
                      <Feather name="check" size={12} color="#fff" />
                    ) : hasWorkout ? (
                      <>
                        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: (isToday ? "#fff" : c.ink) }} />
                        <Text style={{ fontFamily: "Inter_400Regular", fontSize: 9, color: isToday ? "rgba(255,255,255,0.8)" : c.tertiary, textAlign: "center" }}>
                          {workoutsForDay[0].distanceKm}km
                        </Text>
                      </>
                    ) : (
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: "transparent", borderWidth: 1, borderColor: c.border }} />
                    )}
                  </View>
                );
              })}
            </View>
          );
        })()}

        {/* Detail list for workouts this week */}
        {weekWorkouts.length > 0 ? (
          <View style={{ gap: 8, marginTop: 8 }}>
            {weekWorkouts.map((w) => {
              const dayLabel = DAY_LABELS[(w.day - 1) % 7];
              const isDone = w.status === "completed";
              const isAdapted = w.id === adaptedWorkout?.id && adaptResult?.adapted;
              const todayDate = today.date;
              const todayDow = new Date(todayDate).getDay();
              const mondayOffset = (todayDow === 0 ? -6 : 1 - todayDow);
              const mondayMs = new Date(todayDate).getTime() + mondayOffset * 86400_000;
              const workoutDateMs = mondayMs + (((w.day - 1) % 7)) * 86400_000;
              const workoutDate = new Date(workoutDateMs).toISOString().slice(0, 10);
              const isToday = workoutDate === todayDate;
              const rowBg = isDone ? c.surfaceSunken : isToday ? c.ink : c.surface;
              const rowBorderColor = isDone ? c.borderStrong : isToday ? c.ink : c.border;
              const titleColor = isDone ? c.tertiary : isToday ? "#fff" : c.ink;
              const subColor = isDone ? c.tertiary : isToday ? "rgba(255,255,255,0.7)" : c.secondary;
              return (
                <View
                  key={w.id}
                  style={[
                    styles.weekWorkoutRow,
                    { borderColor: rowBorderColor, backgroundColor: rowBg },
                  ]}
                >
                  <View style={[styles.weekDayBadge, { backgroundColor: isDone ? c.ink : isToday ? "rgba(255,255,255,0.15)" : c.surfaceSunken }]}>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 11, color: isDone ? "#fff" : isToday ? "#fff" : c.secondary }}>{dayLabel}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.rowBetween}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: titleColor }}>
                        {w.title}
                      </Text>
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: subColor }}>
                        {w.distanceKm} km
                      </Text>
                    </View>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: subColor, lineHeight: 16 }} numberOfLines={1}>
                      {RUN_KIND_META[w.kind].zone}
                      {isAdapted ? " · Angepasst" : ""}
                      {isDone ? " · ✓ Absolviert" : isToday ? " · Heute" : ""}
                    </Text>
                  </View>
                  {!isDone && (
                    <Pressable
                      onPress={() => handleCompleteWorkout(w)}
                      style={{ paddingHorizontal: 8, paddingVertical: 4 }}
                    >
                      <Feather name="check-circle" size={18} color={isToday ? "#fff" : c.ink} />
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
        ) : (
          <Callout icon="coffee" text="Diese Woche keine geplanten Läufe — Erholungswoche oder Taper." />
        )}

        {/* Plan progress bar */}
        <View style={{ marginTop: 14 }}>
          <View style={styles.rowBetween}>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>Planfortschritt</Text>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>
              {planWeek > runningPlan.totalWeeks ? runningPlan.totalWeeks : planWeek - 1}/{runningPlan.totalWeeks} Wochen
            </Text>
          </View>
          <View style={[styles.volTrack, { backgroundColor: c.surfaceSunken, marginTop: 6 }]}>
            <View style={[styles.volFill, { backgroundColor: c.ink, width: `${Math.min(100, ((planWeek - 1) / runningPlan.totalWeeks) * 100)}%` }]} />
          </View>
        </View>
      </FeatureSection>
      )}

      {/* ---- Trainingsarten-Bibliothek ---- */}
      {plan && (
      <FeatureSection icon="play-circle" title="Trainingsarten" tag="BIBLIOTHEK" summary="Alle 7 Einheitstypen — wähle oder starte frei." defaultOpen>
        <View style={{ gap: 8 }}>
          {(["recovery", "easy", "zone2", "long", "tempo", "intervall"] as const).map((k) => (
            <Pressable
              key={k}
              onPress={() => { tapFeedback(); router.push(`/move/run?kind=${k}`); }}
              style={[styles.kindCard, { borderColor: c.border, backgroundColor: c.surface }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                  {RUN_KIND_META[k].label}
                </Text>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, marginTop: 2 }}>
                  {RUN_KIND_META[k].zone} · {RUN_KIND_META[k].purpose}
                </Text>
              </View>
              <Feather name="chevron-right" size={16} color={c.tertiary} />
            </Pressable>
          ))}
          {/* Progression — UI-only advanced type (combo easy→tempo) */}
          <Pressable
            onPress={() => { tapFeedback(); router.push(`/move/run?kind=easy`); }}
            style={[styles.kindCard, { borderColor: c.border, backgroundColor: c.surface }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                Progressionslauf
              </Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, marginTop: 2 }}>
                Zone 2 → Zone 3 · Tempo in letzten 15–20 Min steigern
              </Text>
            </View>
            <Feather name="chevron-right" size={16} color={c.tertiary} />
          </Pressable>
        </View>
      </FeatureSection>
      )}

      {/* ================================================================
          PERIODISIERUNG (new multi-sport periodization section)
          ================================================================ */}

      {plan && (
      <FeatureSection
        icon="repeat"
        title="Periodisierung"
        tag="MAKROZYKLUS"
        summary={
          moveGoal
            ? `${sportLabel(moveGoal.sport)} · ${moveGoal.goalLabel} · ${periodWeeksLeft} Wo. verbleibend`
            : "Makro- / Meso- / Mikrozyklen planen"
        }
        defaultOpen
      >
        {!moveGoal ? (
          <>
            <Text style={[styles.bodyText, { color: c.secondary, marginBottom: 12 }]}>
              Plane einen strukturierten Trainingszyklus mit automatischen Deload-Wochen, Taper und sportartspezifischen Leistungsmodellen.
            </Text>
            <Pressable
              onPress={() => { tapFeedback(); setPeriodSheet(true); }}
              style={[styles.inlineCta, { backgroundColor: c.ink }]}
            >
              <Feather name="plus" size={15} color="#fff" />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>Periodisierungsziel setzen</Text>
            </Pressable>
          </>
        ) : (
          <>
            {/* Macro cycle progress header */}
            <View style={{ gap: 8 }}>
              <View style={styles.rowBetween}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink }}>
                  {sportLabel(moveGoal.sport)} — {moveGoal.goalLabel}
                </Text>
                <Pressable onPress={() => { tapFeedback(); setPeriodSheet(true); }}>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>Ändern</Text>
                </Pressable>
              </View>

              {/* Progress bar */}
              <View style={{ gap: 4 }}>
                <View style={styles.rowBetween}>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.secondary }}>
                    Makrozyklus-Fortschritt
                  </Text>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: c.ink }}>
                    {periodProgress} %
                  </Text>
                </View>
                <View style={{ height: 6, backgroundColor: c.surfaceSunken, borderRadius: 3 }}>
                  <View style={{ width: `${periodProgress}%`, height: 6, backgroundColor: c.ink, borderRadius: 3 }} />
                </View>
              </View>

              {/* Stats row */}
              <StatGrid items={[
                { label: "Wochen ges.", value: `${periodizedPlan?.totalWeeks ?? "–"} Wo.` },
                { label: "Verbleibend", value: `${periodWeeksLeft} Wo.` },
                { label: "Tage/Woche",  value: `${moveGoal.daysPerWeek}×` },
                ...(moveGoal.targetDate && periodDaysToEvent > 0
                  ? [{ label: "Event in", value: `${periodDaysToEvent} T.` }]
                  : []),
              ]} />
            </View>

            {/* Current meso/micro card */}
            {activePeriodWeek ? (
              <View style={[styles.nextRunCard, { borderColor: c.borderStrong, borderRadius: c.radius, marginTop: 4 }]}>
                <View style={styles.rowBetween}>
                  <View style={{ gap: 2 }}>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: c.ink }}>
                      Woche {activePeriodWeek.week}/{periodizedPlan?.totalWeeks} · {phaseLabel(activePeriodWeek.phase)}
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>
                      Meso {activePeriodWeek.meso} · Volumen {activePeriodWeek.targetVolumePct} %
                      {activePeriodWeek.deload ? "  · 🔄 Deload-Woche" : ""}
                      {activePeriodWeek.taper ? "  · Taper" : ""}
                    </Text>
                  </View>
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surfaceSunken, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: c.ink }}>{activePeriodWeek.targetVolumePct}%</Text>
                  </View>
                </View>

                {/* Volume bar visual */}
                <View style={{ height: 4, backgroundColor: c.surfaceSunken, borderRadius: 2, marginTop: 10 }}>
                  <View style={{ width: `${activePeriodWeek.targetVolumePct}%`, height: 4, backgroundColor: activePeriodWeek.deload ? c.tertiary : c.ink, borderRadius: 2 }} />
                </View>

                {/* This week's sessions */}
                {activePeriodWeek.sessions.length > 0 && (() => {
                  const capStr: "reduce" | "maintain" | "build" =
                    cal.capLevel === 1 ? "reduce" : cal.capLevel === 3 ? "build" : "maintain";
                  const calibratedSessions = adaptPeriodizedSessions(
                    activePeriodWeek.sessions,
                    capStr,
                    recoverScore,
                  );
                  const hasDowngrade = calibratedSessions.some((s) => s.note.startsWith("⚠"));
                  return (
                  <View style={{ gap: 6, marginTop: 10 }}>
                    <View style={styles.rowBetween}>
                      <Text style={[styles.subLabel, { color: c.ink }]}>Einheiten diese Woche</Text>
                      {hasDowngrade && (
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                          <Feather name="alert-triangle" size={11} color={c.secondary} />
                          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 10, color: c.secondary }}>Erholung reduziert Intensität</Text>
                        </View>
                      )}
                    </View>
                    {calibratedSessions.map((s, i) => {
                      const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
                      const dayLabel = DAYS[(s.day - 1) % 7] ?? `T${s.day}`;
                      return (
                        <View key={i} style={[styles.zoneRow, { borderColor: c.border, paddingVertical: 8 }]}>
                          <View style={[styles.weekDayBadge, { backgroundColor: c.surfaceSunken }]}>
                            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 10, color: c.secondary }}>{dayLabel}</Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{s.title}</Text>
                            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary, lineHeight: 15 }}>
                              {s.intensityLabel} · {s.durationMin} Min
                            </Text>
                          </View>
                          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 10, color: c.tertiary }}>{s.targetVolumePct}%</Text>
                        </View>
                      );
                    })}
                  </View>
                  );
                })()}
              </View>
            ) : (
              <Callout icon="check-circle" text="Makrozyklus abgeschlossen. Neues Ziel setzen um einen frischen Zyklus zu starten." />
            )}

            {/* Meso overview — all weeks in current meso */}
            {periodizedPlan && activePeriodWeek && (() => {
              const mesoWeeks = periodizedPlan.weeks.filter((w) => w.meso === activePeriodWeek.meso);
              const PHASE_COLORS: Record<CyclePhase, string> = {
                aufbau: c.g4, entwicklung: c.g3, peak: c.ink, deload: c.g6, taper: c.g5,
              };
              return (
                <View style={{ gap: 4 }}>
                  <Text style={[styles.subLabel, { color: c.ink }]}>Meso {activePeriodWeek.meso} Übersicht</Text>
                  <View style={{ flexDirection: "row", gap: 4 }}>
                    {mesoWeeks.map((mw) => {
                      const isActive = mw.week === activePeriodWeek.week;
                      const barH = Math.max(4, Math.round(mw.targetVolumePct / 100 * 32));
                      return (
                        <View key={mw.week} style={{ flex: 1, alignItems: "center", gap: 4 }}>
                          <View style={{ height: 32, justifyContent: "flex-end" }}>
                            <View style={{
                              width: "100%",
                              height: barH,
                              backgroundColor: isActive ? c.ink : PHASE_COLORS[mw.phase],
                              borderRadius: 2,
                            }} />
                          </View>
                          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 9, color: isActive ? c.ink : c.tertiary }}>W{mw.week}</Text>
                          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 8, color: c.tertiary, textAlign: "center" }}>{phaseLabel(mw.phase)}</Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              );
            })()}
          </>
        )}
      </FeatureSection>
      )}

      {/* ================================================================
          SPORT-SPECIFIC PERFORMANCE MODEL
          ================================================================ */}

      {/* MOVED from Plan: modelled fitness analysis → Einblicke */}
      {insights && moveGoal && periodizedPlan && (() => {
        const perf = periodizedPlan.performanceModel;
        return (
          <FeatureSection
            icon={SPORT_ICONS[moveGoal.sport]}
            title="Leistungsmodell"
            tag={sportLabel(moveGoal.sport).toUpperCase()}
            summary={perf.note.slice(0, 80) + (perf.note.length > 80 ? "…" : "")}
          >
            <Callout icon="info" text={perf.note} />

            {perf.sport === "laufen" && (
              <View style={{ gap: 6 }}>
                <StatGrid items={[
                  { label: "VDOT", value: String(perf.vdot) },
                  { label: "Schwellentempo", value: `${Math.floor(perf.thresholdPaceSecPerKm / 60)}:${String(perf.thresholdPaceSecPerKm % 60).padStart(2, "0")} /km` },
                ]} />
                <Text style={[styles.subLabel, { color: c.ink }]}>Pace-Zonen (Jack Daniels)</Text>
                {perf.paceZones.map((z) => (
                  <View key={z.zone} style={[styles.zoneRow, { borderColor: c.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{z.label}</Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>{z.purpose}</Text>
                    </View>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{z.paceRangeLabel}</Text>
                  </View>
                ))}
              </View>
            )}

            {perf.sport === "radfahren" && (
              <View style={{ gap: 6 }}>
                <StatGrid items={[
                  { label: "FTP", value: `${perf.ftp} W` },
                  { label: "W/kg", value: `${perf.ftpWkg}` },
                  { label: "Gewicht", value: `${perf.weightKg} kg` },
                ]} />
                <Text style={[styles.subLabel, { color: c.ink }]}>Power-Zonen (Coggan)</Text>
                {perf.powerZones.slice(0, 5).map((z) => (
                  <View key={z.zone} style={[styles.zoneRow, { borderColor: c.border }]}>
                    <View style={{ height: 3, width: 3, borderRadius: 2, backgroundColor: c.ink, marginTop: 6, marginRight: 6 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{z.label}</Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>{z.purpose}</Text>
                    </View>
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.ink }}>{z.minWatt}–{z.maxWatt} W</Text>
                  </View>
                ))}
              </View>
            )}

            {perf.sport === "kraft" && (
              <View style={{ gap: 6 }}>
                <Text style={[styles.subLabel, { color: c.ink }]}>Last-Intensitätszonen (% 1RM)</Text>
                {perf.strengthZones.map((z, i) => (
                  <View key={i} style={[styles.zoneRow, { borderColor: c.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{z.label}</Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>{z.purpose}</Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 12, color: c.ink }}>{z.pct1RM}% 1RM</Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 10, color: c.tertiary }}>{z.reps} Wdh · {z.sets} Sätze</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {perf.sport === "schwimmen" && (
              <View style={{ gap: 6 }}>
                <StatGrid items={[
                  { label: "CSS", value: `${Math.floor(perf.cssSecPer100m / 60)}:${String(perf.cssSecPer100m % 60).padStart(2, "0")} /100m` },
                  { label: "SWOLF-Ziel", value: `≤${perf.swolfTarget}` },
                ]} />
                <Text style={[styles.subLabel, { color: c.ink }]}>Schwimm-Pace-Zonen (CSS-Modell)</Text>
                {perf.paceZones.map((z) => (
                  <View key={z.zone} style={[styles.zoneRow, { borderColor: c.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{z.label}</Text>
                      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>{z.purpose}</Text>
                    </View>
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.ink }}>{z.paceLabel}</Text>
                  </View>
                ))}
              </View>
            )}

            {perf.sport === "hiit" && (
              <View style={{ gap: 6 }}>
                <StatGrid items={[
                  { label: "Arbeit", value: `${perf.workSec} s` },
                  { label: "Pause", value: `${perf.restSec} s` },
                  { label: "Runden", value: String(perf.roundsPerSession) },
                  { label: "HF-Zone", value: String(perf.targetHRZone) },
                ]} />
                <Callout icon="zap" text={`Arbeit:Pause = ${perf.workSec}s:${perf.restSec}s · ${perf.roundsPerSession} Runden · HF-Zone ${perf.targetHRZone}. Angepasst an dein Level und heutige Erholung.`} />
              </View>
            )}
          </FeatureSection>
        );
      })()}

      {/* ---- Periodisierungs-Ziel setzen / ändern (Modal Sheet) ---- */}
      {showPeriodSheet && (
        <Modal visible transparent animationType="slide" onRequestClose={() => setPeriodSheet(false)}>
          <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.35)" }}>
            <View style={{ backgroundColor: "#fff", borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 40, gap: 20 }}>
              <View style={styles.rowBetween}>
                <Text style={{ fontFamily: "Inter_700Bold", fontSize: 17, color: c.ink }}>Periodisierungsziel</Text>
                <Pressable onPress={() => { tapFeedback(); setPeriodSheet(false); }}>
                  <Feather name="x" size={22} color={c.ink} />
                </Pressable>
              </View>

              {/* Sport picker */}
              <View style={{ gap: 8 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Sportart</Text>
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                  {SPORT_LIST.map((s) => (
                    <Pressable
                      key={s}
                      onPress={() => { tapFeedback(); handlePeriodSportChange(s); }}
                      style={{
                        flexDirection: "row", alignItems: "center", gap: 5,
                        paddingVertical: 7, paddingHorizontal: 12,
                        borderRadius: 20, borderWidth: 1,
                        backgroundColor: periodSport === s ? c.ink : c.surface,
                        borderColor: periodSport === s ? c.ink : c.border,
                      }}
                    >
                      <Feather name={SPORT_ICONS[s]} size={12} color={periodSport === s ? "#fff" : c.secondary} />
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: periodSport === s ? "#fff" : c.ink }}>
                        {sportLabel(s)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* Goal picker */}
              <View style={{ gap: 8 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Ziel</Text>
                <View style={{ gap: 6 }}>
                  {SPORT_GOALS[periodSport].map((g) => (
                    <Pressable
                      key={g.id}
                      onPress={() => { tapFeedback(); setPeriodGoalId(g.id); }}
                      style={{
                        paddingVertical: 10, paddingHorizontal: 14,
                        borderRadius: 10, borderWidth: 1,
                        backgroundColor: periodGoalId === g.id ? c.ink : c.surface,
                        borderColor: periodGoalId === g.id ? c.ink : c.border,
                      }}
                    >
                      <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: periodGoalId === g.id ? "#fff" : c.ink }}>
                        {g.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* Level + days/week */}
              <View style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ flex: 1, gap: 8 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Level</Text>
                  {(["Einsteiger", "Fortgeschritten", "Athlet"] as const).map((lv) => (
                    <Pressable
                      key={lv}
                      onPress={() => { tapFeedback(); setPeriodLevel(lv); }}
                      style={{
                        paddingVertical: 8, paddingHorizontal: 12,
                        borderRadius: 8, borderWidth: 1,
                        backgroundColor: periodLevel === lv ? c.ink : c.surface,
                        borderColor: periodLevel === lv ? c.ink : c.border,
                      }}
                    >
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: periodLevel === lv ? "#fff" : c.ink }}>
                        {lv}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <View style={{ flex: 1, gap: 8 }}>
                  <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Trainingstage/Woche</Text>
                  {[2, 3, 4, 5].map((d) => (
                    <Pressable
                      key={d}
                      onPress={() => { tapFeedback(); setPeriodDays(d); }}
                      style={{
                        paddingVertical: 8, paddingHorizontal: 12,
                        borderRadius: 8, borderWidth: 1,
                        backgroundColor: periodDays === d ? c.ink : c.surface,
                        borderColor: periodDays === d ? c.ink : c.border,
                      }}
                    >
                      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: periodDays === d ? "#fff" : c.ink }}>
                        {d}× pro Woche
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* Optional event date */}
              <View style={{ gap: 8 }}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                  Event-Datum (optional) — für Taper-Planung
                </Text>
                <TextInput
                  value={periodTargetDate}
                  onChangeText={setPeriodTargetDate}
                  placeholder="JJJJ-MM-TT (z. B. 2026-10-15)"
                  placeholderTextColor={c.tertiary}
                  style={{
                    borderWidth: 1, borderColor: c.border, borderRadius: 8,
                    paddingVertical: 10, paddingHorizontal: 14,
                    fontFamily: "Inter_400Regular", fontSize: 13, color: c.ink,
                  }}
                />
              </View>

              {/* Save button */}
              <Pressable
                onPress={handleSavePeriodGoal}
                style={[styles.inlineCta, { backgroundColor: c.ink, marginTop: 4 }]}
              >
                <Feather name="check" size={15} color="#fff" />
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>Plan generieren</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}

      {/* ---- Krafttraining ---- */}
      {plan && (
      <FeatureSection icon="layers" title="Krafttraining" tag="BUILDER" summary="Workout zusammenstellen oder Vorlage starten — Score-gesteuert." defaultOpen>
        <Text style={[styles.bodyText, { color: c.secondary }]}>
          Der Builder wählt Übungen, Sätze und RPE passend zu Ziel, Equipment und deiner heutigen Erholung.
        </Text>
        <Pressable onPress={() => { tapFeedback(); router.push("/move/builder"); }} style={[styles.inlineCta, { backgroundColor: c.ink, marginTop: 12 }]}>
          <Feather name="plus" size={15} color="#fff" />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#fff" }}>Workout bauen</Text>
        </Pressable>
        <Pressable onPress={() => { tapFeedback(); router.push("/move/builder"); }} style={[styles.inlineCta, { backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderStrong, marginTop: 8 }]}>
          <Feather name="grid" size={15} color={c.ink} />
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Vorlagen ansehen</Text>
        </Pressable>
      </FeatureSection>
      )}

      {/* ---- Cross-Pillar-Links (Laufen) ---- */}
      {/* MOVED from Plan: cross-pillar effect analysis → Einblicke */}
      {insights && (
      <FeatureSection icon="link" title="Pillar-Verbindungen" tag="LAUFEN" summary="Wie Laufen auf Recover, Fuel und Mind wirkt">
        <Text style={[styles.bodyText, { color: c.secondary, marginBottom: 10 }]}>
          Laufen ist der stärkste Hebel für deinen gesamten Biological Score — hier siehst du die direkten Wirkpfade.
        </Text>
        <Pressable onPress={() => { tapFeedback(); router.push("/pillar/recover"); }} style={[styles.crossPillarRow, { borderColor: c.border }]}>
          <View style={[styles.crossPillarIcon, { backgroundColor: c.surfaceSunken }]}>
            <Feather name="moon" size={16} color={c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Recover</Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>
              Moderates Laufen verbessert HRV & Schlafqualität — vermeide Intensivläufe &lt; 3h vor dem Schlafen.
            </Text>
          </View>
          <Feather name="chevron-right" size={15} color={c.tertiary} />
        </Pressable>
        <Pressable onPress={() => { tapFeedback(); router.push("/pillar/fuel"); }} style={[styles.crossPillarRow, { borderColor: c.border }]}>
          <View style={[styles.crossPillarIcon, { backgroundColor: c.surfaceSunken }]}>
            <Feather name="zap" size={16} color={c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Fuel</Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>
              Kohlenhydrate 2–3 h vor dem Lauf, Protein innerhalb von 30 min danach — Chrono-Ernährung optimiert den Effekt.
            </Text>
          </View>
          <Feather name="chevron-right" size={15} color={c.tertiary} />
        </Pressable>
        <Pressable onPress={() => { tapFeedback(); router.push("/pillar/mind"); }} style={[styles.crossPillarRow, { borderColor: c.border }]}>
          <View style={[styles.crossPillarIcon, { backgroundColor: c.surfaceSunken }]}>
            <Feather name="wind" size={16} color={c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>Mind</Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.secondary }}>
              Zone-2-Läufe reduzieren Cortisol und steigern BDNF — ein 30-Min-Lauf wirkt wie Meditation.
            </Text>
          </View>
          <Feather name="chevron-right" size={15} color={c.tertiary} />
        </Pressable>
      </FeatureSection>
      )}

      {/* ---- Trainings-Kalibrierung ---- */}
      {plan && (
      <FeatureSection icon="sliders" title="Trainings-Kalibrierung" summary={`Heute: ${cal.cap}`} defaultOpen>
        <Callout emphasis icon="target" text={cal.reason} />
        <View style={styles.capRow}>
          {[1, 2, 3].map((lvl) => (
            <View
              key={lvl}
              style={[
                styles.capPip,
                { backgroundColor: lvl <= cal.capLevel ? c.ink : c.surfaceSunken },
              ]}
            />
          ))}
        </View>
        <Text style={[styles.bodyText, { color: c.secondary }]}>{cal.recommendation}</Text>
      </FeatureSection>
      )}

      {/* ---- Herzfrequenz-Zonen ---- */}
      {plan && (
      <FeatureSection icon="heart" title="Herzfrequenz-Zonen" summary={zones.note}>
        <ZoneScale
          min={zones.restingHr}
          max={zones.maxHr}
          rows={zones.zones.map((z) => ({
            label: z.label,
            lo: z.lowBpm,
            hi: z.highBpm,
            valueText: `${z.lowBpm}–${z.highBpm} bpm`,
          }))}
        />
        <Text style={[styles.captionText, { color: c.tertiary, marginTop: 12 }]}>Max. HF {zones.maxHr} · Ruhe {zones.restingHr} bpm</Text>
      </FeatureSection>
      )}

      {/* ---- Mobility-Routine ---- */}
      {plan && (
      <FeatureSection icon="refresh-cw" title="Mobility-Routine" summary={`${mob.focus} · ${mob.totalMin} Min`}>
        <View style={{ gap: 8 }}>
          {mob.moves.map((m, i) => (
            <View key={i} style={[styles.zoneRow, { borderColor: c.border }]}>
              <Text style={[styles.zoneLabel, { color: c.ink }]}>{m.name}</Text>
              <Text style={[styles.zoneBpm, { color: c.secondary }]}>{m.durationSec}s · {m.area}</Text>
            </View>
          ))}
        </View>
      </FeatureSection>
      )}

      {/* ================================================================
          TRACK TAB
          ================================================================ */}

      {/* ---- Lauf-Statistik (erweitert mit RunActivity-Daten) ---- */}
      {/* MOVED from Messen: analysis of logged runs → Einblicke */}
      {insights && (
      <FeatureSection icon="activity" title="Lauf-Statistik" tag="LÄUFE" summary={`${dashboard.weekKm} km diese Woche · ${dashboard.totalKm} km gesamt`} defaultOpen>
        <StatGrid
          items={[
            { label: "Diese Woche", value: `${dashboard.weekKm} km` },
            { label: "Dieser Monat", value: `${dashboard.monthKm} km` },
            { label: "Gesamt", value: `${dashboard.totalKm} km` },
            { label: "Ø Tempo (4W)", value: dashboard.avgPaceSecPerKm > 0 ? `${fmtPace(dashboard.avgPaceSecPerKm)}/km` : "–" },
            { label: "Aktuell. Streak", value: dashboard.currentStreakDays > 0 ? `${dashboard.currentStreakDays} Tage` : "–" },
            { label: "Längster Streak", value: dashboard.longestStreakDays > 0 ? `${dashboard.longestStreakDays} Tage` : "–" },
          ]}
        />

        {/* PBs from RunActivities */}
        {dashboard.pbs.length > 0 && (
          <>
            <Text style={[styles.subLabel, { color: c.ink }]}>Persönliche Bestzeiten</Text>
            <View style={{ gap: 8 }}>
              {dashboard.pbs.map((pb) => (
                <View key={pb.label} style={[styles.zoneRow, { borderColor: c.border }]}>
                  <Text style={[styles.zoneLabel, { color: c.ink }]}>{pb.label}</Text>
                  <Text style={[styles.zoneBpm, { color: c.ink }]}>
                    {fmtPace(pb.paceSecPerKm)}/km · {pb.date}
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* 30-day pace trend sparkline */}
        {(() => {
          const thirtyDaysAgo = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
          const paceData = runActivities
            .filter((a) => a.date >= thirtyDaysAgo && a.avgPaceSecPerKm > 0)
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((a) => a.avgPaceSecPerKm);
          if (paceData.length < 2) return null;
          // Invert so "better pace" (lower sec) = visually higher on chart
          const invertedForChart = paceData.map((p) => 1 / p);
          return (
            <>
              <Text style={[styles.subLabel, { color: c.ink }]}>Tempo-Trend (30 Tage)</Text>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary, marginBottom: 4 }}>
                Chartlinie steigt = schneller. Ø {fmtPace(Math.round(paceData.reduce((s, v) => s + v, 0) / paceData.length))}/km
              </Text>
              <Sparkline data={invertedForChart} height={64} />
              <View style={[styles.rowBetween, { marginTop: 4 }]}>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 10, color: c.tertiary }}>
                  Langsam: {fmtPace(Math.max(...paceData))}/km
                </Text>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 10, color: c.tertiary }}>
                  Schnell: {fmtPace(Math.min(...paceData))}/km
                </Text>
              </View>
            </>
          );
        })()}

        {/* HRZ-Verteilung (aggregiert aus runActivities) */}
        {(() => {
          const zones = [
            { label: "Z1 Regen.", shade: "#e8e8e8" },
            { label: "Z2 Aerob", shade: "#c8c8c8" },
            { label: "Z3 Aerob+", shade: "#a0a0a0" },
            { label: "Z4 Schwelle", shade: "#686868" },
            { label: "Z5 Max", shade: "#1a1a1a" },
          ];
          let z = [0, 0, 0, 0, 0];
          let hasData = false;
          runActivities.forEach((a) => {
            if (a.hrZoneDistribution && a.hrZoneDistribution.length === 5) {
              a.hrZoneDistribution.forEach((d, i) => { z[i] += d.pct; });
              hasData = true;
            }
          });
          if (!hasData) {
            // Estimate from kind distribution
            runActivities.forEach((a) => {
              const map: Record<string, number[]> = {
                recovery: [50, 40, 8, 2, 0],
                easy: [20, 60, 15, 4, 1],
                zone2: [5, 75, 15, 4, 1],
                long: [10, 65, 20, 4, 1],
                tempo: [5, 15, 30, 45, 5],
                intervall: [3, 10, 15, 30, 42],
              };
              const dist = map[a.kind] ?? [20, 40, 20, 15, 5];
              dist.forEach((v, i) => { z[i] += v; });
              hasData = true;
            });
          }
          if (!hasData) return null;
          const total = z.reduce((s, v) => s + v, 0) || 1;
          const segments = zones.map((zone, i) => ({
            label: zone.label,
            value: z[i],
            shade: zone.shade,
            sub: `${Math.round((z[i] / total) * 100)} %`,
          }));
          return (
            <>
              <Text style={[styles.subLabel, { color: c.ink }]}>HF-Zonenverteilung</Text>
              <StackedBar segments={segments} />
            </>
          );
        })()}

        {/* Recent activities */}
        {dashboard.recentActivities.length > 0 && (
          <>
            <Text style={[styles.subLabel, { color: c.ink }]}>Letzte Läufe</Text>
            <View style={{ gap: 8 }}>
              {dashboard.recentActivities.slice(0, 5).map((a) => (
                <View key={a.id} style={[styles.weekWorkoutRow, { borderColor: c.border, backgroundColor: c.surface }]}>
                  <View style={[styles.weekDayBadge, { backgroundColor: c.surfaceSunken }]}>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 10, color: c.secondary }}>
                      {a.date.slice(5).replace("-", ".")}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink }}>
                      {RUN_KIND_META[a.kind]?.label ?? a.kind} · {a.distanceKm} km
                    </Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 11, color: c.tertiary }}>
                      {fmtClock(a.durationSec)} · {fmtPace(a.avgPaceSecPerKm)}/km
                      {a.avgHeartRateBpm ? ` · Ø ${a.avgHeartRateBpm} bpm` : ""}
                    </Text>
                  </View>
                  {a.feeling ? (
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.secondary }}>
                      {"★".repeat(a.feeling)}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          </>
        )}
      </FeatureSection>
      )}

      {/* ---- Lauf-Verletzungsrisiko (Running-specific) ---- */}
      {insights && (
      <FeatureSection icon="alert-triangle" title="Lauf-Verletzungsrisiko" tag="LAUFEN" summary={runInjuryRisk.note} featureKey="move_injury_risk">
        <LockedFeatureCard featureKey="move_injury_risk" minHeight={120}>
          <View style={styles.rowBetween}>
            <Text style={[styles.bigPct, { color: c.ink }]}>{runInjuryRisk.pct}%</Text>
            <StatusPill label={runInjuryRisk.level} tone={runInjuryRisk.level === "niedrig" ? "good" : "warn"} />
          </View>
          <RangeMeter value={runInjuryRisk.pct} invert />
          {runInjuryRisk.drivers.length > 0 ? <BulletList items={runInjuryRisk.drivers} /> : null}
        </LockedFeatureCard>
      </FeatureSection>
      )}

      {/* ---- Kraft-Fortschritt ---- */}
      {insights && (
      <FeatureSection icon="bar-chart" title="Kraft-Fortschritt" tag="PR · 1RM" summary={prs.length ? `${prs.length} Übungen mit Bestwerten` : "Noch keine Kraftwerte geloggt"}>
        {prs.length ? (
          <>
            <Text style={[styles.subLabel, { color: c.ink, marginTop: 0 }]}>Rekorde & geschätztes 1RM</Text>
            <View style={{ gap: 8 }}>
              {prs.slice(0, 6).map((pr) => (
                <View key={pr.exerciseId} style={[styles.zoneRow, { borderColor: c.border }]}>
                  <Text style={[styles.zoneLabel, { color: c.ink }]} numberOfLines={1}>{pr.name}</Text>
                  <Text style={[styles.zoneBpm, { color: c.secondary }]}>{pr.bestWeightKg}kg×{pr.bestReps} · 1RM {pr.best1RM}kg</Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <Callout icon="info" text="Logge Sätze mit Gewicht & Wiederholungen im Workout-Player — Bestwerte und 1RM erscheinen automatisch." />
        )}
        {volume.length ? (
          <>
            <Text style={[styles.subLabel, { color: c.ink }]}>Volumen pro Muskelgruppe (7 Tage)</Text>
            <View style={{ gap: 8 }}>
              {volume.slice(0, 8).map((v) => (
                <View key={v.muscle}>
                  <View style={styles.rowBetween}>
                    <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.secondary }}>{v.muscle}</Text>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: c.ink }}>{v.sets} Sätze</Text>
                  </View>
                  <View style={[styles.volTrack, { backgroundColor: c.surfaceSunken }]}>
                    <View style={[styles.volFill, { backgroundColor: c.ink, width: `${(v.sets / maxVol) * 100}%` }]} />
                  </View>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </FeatureSection>
      )}

      {/* ---- Belastungssteuerung ACWR ---- */}
      {insights && (
      <FeatureSection icon="trending-up" title="Belastungssteuerung" tag="ACWR" summary={load.note} defaultOpen>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 6 }}>
          <Text style={[styles.captionText, { color: c.tertiary }]}>ACWR (Akut-/Chronik-Belastungsverhältnis)</Text>
          <InfoIcon glossaryId="acwr" size={11} />
        </View>
        <MetricCorridor data={load.series} caption="Last · 14 Tage (Korridor = Normalbereich)" />
        <StatGrid
          items={[
            { label: "Akut (7T)", value: `${load.acute}` },
            { label: "Chronisch (28T)", value: `${load.chronic}` },
            { label: "ACWR", value: load.acwr.toFixed(2) },
          ]}
        />
        <View style={{ flexDirection: "row" }}>
          <StatusPill label={`Zone: ${load.zone}`} tone={load.zone === "optimal" ? "good" : "warn"} />
        </View>
      </FeatureSection>
      )}

      {/* ---- Allgemeines Verletzungsrisiko ---- */}
      {insights && (
      <FeatureSection icon="shield" title="Allgemeines Verletzungsrisiko" summary={risk.note} featureKey="move_injury_risk">
        <LockedFeatureCard featureKey="move_injury_risk" minHeight={120}>
          <View style={styles.rowBetween}>
            <Text style={[styles.bigPct, { color: c.ink }]}>{risk.pct}%</Text>
            <StatusPill label={risk.level} tone={risk.level === "niedrig" ? "good" : "warn"} />
          </View>
          <RangeMeter value={risk.pct} invert />
          {risk.drivers.length ? <BulletList items={risk.drivers} /> : null}
        </LockedFeatureCard>
      </FeatureSection>
      )}

      {/* ---- VO₂max & Fitnessalter ---- */}
      {insights && (
      <FeatureSection icon="award" title="VO₂max & Fitnessalter" summary={fit.note}>
        <StatGrid
          items={[
            { label: "VO₂max (geschätzt)", value: `${fit.vo2max}` },
            { label: "Fitnessalter", value: `${fit.fitnessAge}` },
            { label: "Bewertung", value: fit.rating },
          ]}
        />
        <Callout icon="user" text={`Kalendarisch ${fit.chronoAge} · biologisch-fit ${fit.fitnessAge} (${fit.delta >= 0 ? "−" : "+"}${Math.abs(fit.delta)} Jahre).`} />
      </FeatureSection>
      )}

      {/* ================================================================
          ZIEL-SETZEN SHEET (Modal)
          ================================================================ */}
      <Modal visible={showGoalSheet} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowGoalSheet(false)}>
        <View style={[styles.sheetContainer, { backgroundColor: c.background }]}>
          <View style={[styles.sheetHandle, { backgroundColor: c.border }]} />
          <View style={[styles.sheetHeader, { borderBottomColor: c.border }]}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink }}>Laufziel setzen</Text>
            <Pressable onPress={() => setShowGoalSheet(false)} hitSlop={12}>
              <Feather name="x" size={22} color={c.ink} />
            </Pressable>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 12 }}>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: c.secondary, lineHeight: 20, marginBottom: 4 }}>
              Wähle dein Laufziel — FoodLoop generiert einen persönlichen Trainingsplan, angepasst an deine aktuelle Erholung und deinen Score.
            </Text>
            {(Object.keys(GOAL_META) as RunningGoalType[]).map((gt) => {
              const meta = GOAL_META[gt];
              const active = selectedGoalType === gt;
              return (
                <Pressable
                  key={gt}
                  onPress={() => { tapFeedback(); setSelectedGoalType(gt); }}
                  style={[
                    styles.goalCard,
                    {
                      borderColor: active ? c.ink : c.border,
                      backgroundColor: active ? c.ink : c.surface,
                    },
                  ]}
                >
                  <Feather name={meta.icon as any} size={20} color={active ? "#fff" : c.ink} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: active ? "#fff" : c.ink }}>{meta.label}</Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: active ? "rgba(255,255,255,0.7)" : c.secondary }}>{meta.subtitle}</Text>
                  </View>
                  {active && <Feather name="check" size={18} color="#fff" />}
                </Pressable>
              );
            })}

            {/* Level-Einschätzung */}
            <Text style={[styles.subLabel, { color: c.ink, marginTop: 8, marginBottom: 0 }]}>Dein Niveau</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {(["Einsteiger", "Fortgeschritten", "Athlet"] as const).map((lvl) => {
                const active = selectedLevel === lvl;
                return (
                  <Pressable
                    key={lvl}
                    onPress={() => { tapFeedback(); setSelectedLevel(lvl); }}
                    style={{
                      flex: 1,
                      paddingVertical: 10,
                      paddingHorizontal: 6,
                      borderRadius: c.radius,
                      borderWidth: 1,
                      borderColor: active ? c.ink : c.border,
                      backgroundColor: active ? c.ink : c.surface,
                      alignItems: "center",
                    }}
                  >
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 11, color: active ? "#fff" : c.ink, textAlign: "center" }}>{lvl}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Tage pro Woche */}
            <Text style={[styles.subLabel, { color: c.ink, marginTop: 8, marginBottom: 0 }]}>Trainingstage / Woche</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {[2, 3, 4, 5].map((d) => {
                const active = daysPerWeek === d;
                return (
                  <Pressable
                    key={d}
                    onPress={() => { tapFeedback(); setDaysPerWeek(d); }}
                    style={{
                      flex: 1,
                      paddingVertical: 10,
                      borderRadius: c.radius,
                      borderWidth: 1,
                      borderColor: active ? c.ink : c.border,
                      backgroundColor: active ? c.ink : c.surface,
                      alignItems: "center",
                    }}
                  >
                    <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: active ? "#fff" : c.ink }}>{d}</Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 10, color: active ? "rgba(255,255,255,0.7)" : c.tertiary }}>Tage</Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
          <View style={[styles.sheetFooter, { borderTopColor: c.border, backgroundColor: c.background }]}>
            <Callout icon="cpu" text={`${GOAL_META[selectedGoalType].label} · ${selectedLevel} · ${daysPerWeek} Tage/Woche — Plan wird Score-gesteuert generiert.`} />
            <Pressable onPress={handleSaveGoal} style={[styles.inlineCta, { backgroundColor: c.ink, marginTop: 12 }]}>
              <Feather name="check" size={15} color="#fff" />
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>Ziel speichern & Plan generieren</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}
