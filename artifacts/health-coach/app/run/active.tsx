/**
 * FoodLoop — Live-Tracking Screen (app/run/active.tsx)
 *
 * Three phases:
 *  1. StartScreen  — run-type selector, optional distance/time target, GPS consent, "Los"-button
 *  2. LiveScreen   — dark bg, large pace MM:SS/km, distance, time, simulated HR + HRZ, pause/resume,
 *                    swipe-to-stop, per-km split overlay, intensity warning
 *  3. PostRun      — summary hero, HRZ StackedBar, splits table, analyzeRun insights,
 *                    1–5 Gefühl chips, Notiz-input, save → addRunActivity + logRunSession
 *
 * Strictly monochrome. Dark (#000) surface during live tracking, light on start/post.
 */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";

import { useColors } from "@/hooks/useColors";
import { useFoodLoop } from "@/context/FoodLoopContext";
import {
  fmtClock,
  fmtPace,
  paceToHr,
  runLoad,
  runPaces,
  simulatePace,
  RUN_KIND_META,
} from "@/lib/moveEngine";
import { analyzeRun } from "@/lib/runningEngine";
import type {
  RunActivity,
  RunHRZoneDistribution,
  RunKind,
  RunSplit,
} from "@/lib/types";

// ── helpers ──────────────────────────────────────────────────────────────────

function uid(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function isoDay(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Accumulate HR zone seconds from per-tick data */
function buildZoneDist(
  zoneTicks: Record<number, number>,
  totalSec: number,
): RunHRZoneDistribution[] {
  if (totalSec <= 0) return [];
  return ([1, 2, 3, 4, 5] as const).map((z) => {
    const dur = zoneTicks[z] ?? 0;
    return { zone: z, durationSec: dur, pct: Math.round((dur / totalSec) * 100) };
  });
}

// ── types ─────────────────────────────────────────────────────────────────────

type Phase = "start" | "live" | "post";

const RUN_KINDS: RunKind[] = ["easy", "zone2", "tempo", "intervall", "long", "recovery"];

// ── Root component ────────────────────────────────────────────────────────────

export default function ActiveRunScreen() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { today, history, score, addRunActivity, logRunSession } = useFoodLoop();

  const [phase, setPhase] = useState<Phase>("start");
  const [selectedKind, setSelectedKind] = useState<RunKind>(
    (RUN_KINDS.includes(type as RunKind) ? type : "easy") as RunKind,
  );

  // Derived pace model — memoized from today + history
  const paces = useMemo(() => runPaces(today, history), [today, history]);
  const restingHR = today.restingHR ?? 55;

  // ── shared state threaded down ────────────────────────────────────────────
  const [activity, setActivity] = useState<RunActivity | null>(null);

  const handleRunComplete = useCallback(
    (a: RunActivity) => {
      setActivity(a);
      setPhase("post");
    },
    [],
  );

  const handleSave = useCallback(
    (a: RunActivity) => {
      addRunActivity(a);
      logRunSession({
        kind: a.kind,
        distanceKm: a.distanceKm,
        durationMin: Math.round(a.durationSec / 60),
        avgPaceSecPerKm: a.avgPaceSecPerKm,
        load: a.load,
        completed: true,
        feeling: a.feeling,
        splits: a.splits?.map((s) => s.paceSecPerKm),
      });
      router.back();
    },
    [addRunActivity, logRunSession],
  );

  if (phase === "start") {
    return (
      <StartScreen
        selectedKind={selectedKind}
        onSelectKind={setSelectedKind}
        onStart={() => setPhase("live")}
        onClose={() => router.back()}
        c={c}
        insets={insets}
      />
    );
  }

  if (phase === "live") {
    return (
      <LiveScreen
        kind={selectedKind}
        paces={paces}
        restingHR={restingHR}
        onComplete={handleRunComplete}
        onAbort={() => router.back()}
        c={c}
        insets={insets}
      />
    );
  }

  return (
    <PostRunScreen
      activity={activity!}
      history={history}
      score={score}
      onSave={handleSave}
      onDiscard={() => router.back()}
      c={c}
      insets={insets}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. START SCREEN
// ─────────────────────────────────────────────────────────────────────────────

interface StartScreenProps {
  selectedKind: RunKind;
  onSelectKind: (k: RunKind) => void;
  onStart: () => void;
  onClose: () => void;
  c: ReturnType<typeof useColors>;
  insets: ReturnType<typeof useSafeAreaInsets>;
}

function StartScreen({ selectedKind, onSelectKind, onStart, onClose, c, insets }: StartScreenProps) {
  const meta = RUN_KIND_META[selectedKind];

  return (
    <View style={[ss.screen, { backgroundColor: c.background, paddingTop: insets.top + 8 }]}>
      {/* Header */}
      <View style={ss.startHeader}>
        <Pressable onPress={onClose} hitSlop={12} style={ss.iconBtn}>
          <Feather name="x" size={22} color={c.ink} />
        </Pressable>
        <Text style={[ss.startTitle, { color: c.ink }]}>Lauf starten</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={[ss.startContent, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Run-type selector */}
        <Text style={[ss.label, { color: c.secondary }]}>Lauftyp</Text>
        <View style={ss.kindGrid}>
          {RUN_KINDS.map((k) => {
            const m = RUN_KIND_META[k];
            const sel = k === selectedKind;
            return (
              <Pressable
                key={k}
                onPress={() => onSelectKind(k)}
                style={[
                  ss.kindCard,
                  { borderColor: sel ? c.ink : c.border, backgroundColor: sel ? c.ink : c.surface },
                ]}
              >
                <Text style={[ss.kindShort, { color: sel ? c.surface : c.ink }]}>{m.short}</Text>
                <Text style={[ss.kindZone, { color: sel ? "rgba(255,255,255,0.65)" : c.secondary }]}>
                  {m.zone}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Purpose hint */}
        <View style={[ss.purposeCard, { backgroundColor: c.surfaceSunken }]}>
          <Feather name="info" size={14} color={c.secondary} style={{ marginTop: 1 }} />
          <Text style={[ss.purposeText, { color: c.secondary }]}>{meta.purpose}</Text>
        </View>

        {/* GPS note */}
        <View style={[ss.gpsRow, { borderColor: c.border }]}>
          <Feather name="map-pin" size={14} color={c.secondary} />
          <Text style={[ss.gpsText, { color: c.secondary }]}>
            Demo-Modus: Pace & HR werden simuliert — kein GPS erforderlich.
          </Text>
        </View>

        {/* Start CTA */}
        <Pressable
          onPress={onStart}
          style={[ss.startBtn, { backgroundColor: c.ink, marginTop: 24 }]}
        >
          <Feather name="play" size={18} color={c.surface} />
          <Text style={[ss.startBtnText, { color: c.surface }]}>Los</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. LIVE SCREEN
// ─────────────────────────────────────────────────────────────────────────────

interface LiveScreenProps {
  kind: RunKind;
  paces: Record<RunKind, number>;
  restingHR: number;
  onComplete: (a: RunActivity) => void;
  onAbort: () => void;
  c: ReturnType<typeof useColors>;
  insets: ReturnType<typeof useSafeAreaInsets>;
}

const TICK_INTERVAL = 1000; // ms

function LiveScreen({ kind, paces, restingHR, onComplete, onAbort, c, insets }: LiveScreenProps) {
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [splits, setSplits] = useState<RunSplit[]>([]);
  const [splitFlash, setSplitFlash] = useState(false);
  const [showStop, setShowStop] = useState(false);

  // Accumulated zone seconds
  const zoneTicks = useRef<Record<number, number>>({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
  const lastKmRef = useRef(0);

  // Current live values derived from elapsed
  const currentPace = simulatePace(kind, elapsed, paces);
  const hrInfo = paceToHr(currentPace, paces, restingHR);

  // Distance from pace integration (trapezoidal approximation via avg pace)
  const avgPaceSoFar = useMemo(() => {
    if (elapsed <= 0) return paces[kind];
    // Approximate by averaging start and current pace
    const startPace = simulatePace(kind, 0, paces);
    return (startPace + currentPace) / 2;
  }, [elapsed, kind, paces, currentPace]);

  const distanceKm = elapsed > 0 ? elapsed / avgPaceSoFar : 0;

  // Intensity warning: if zone > target zone +1
  const meta = RUN_KIND_META[kind];
  const targetZone = meta.zone.includes("5") ? 5 : meta.zone.includes("4") ? 4 : meta.zone.includes("3") ? 3 : 2;
  const intensityWarning = hrInfo.zone > targetZone + 1;

  // Tick
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      setElapsed((e) => {
        const next = e + 1;
        // Accumulate zone tick
        const pac = simulatePace(kind, next, paces);
        const hr = paceToHr(pac, paces, restingHR);
        zoneTicks.current[hr.zone] = (zoneTicks.current[hr.zone] ?? 0) + 1;
        return next;
      });
    }, TICK_INTERVAL);
    return () => clearInterval(id);
  }, [paused, kind, paces, restingHR]);

  // Km-split detection
  useEffect(() => {
    const km = Math.floor(distanceKm);
    if (km > lastKmRef.current && elapsed > 0) {
      lastKmRef.current = km;
      const splitPace = simulatePace(kind, elapsed - 1, paces);
      const splitHR = paceToHr(splitPace, paces, restingHR);
      setSplits((prev) => [
        ...prev,
        { km, paceSecPerKm: Math.round(splitPace), elapsedSec: elapsed, heartRateBpm: splitHR.bpm },
      ]);
      setSplitFlash(true);
      setTimeout(() => setSplitFlash(false), 2500);
    }
  }, [distanceKm, elapsed, kind, paces, restingHR]);

  const finishRun = useCallback(() => {
    const totalSec = elapsed;
    const avgPace = totalSec > 0 ? totalSec / Math.max(0.01, distanceKm) : paces[kind];
    const dist = Math.max(0.01, distanceKm);
    const hrZoneDistribution = buildZoneDist(zoneTicks.current, totalSec);
    const avgHR = hrZoneDistribution.reduce(
      (sum, z) => sum + z.zone * (z.durationSec / Math.max(1, totalSec)),
      0,
    );
    const estAvgHR = Math.round(restingHR + (190 - restingHR) * (avgHR / 5) * 0.7);

    const activity: RunActivity = {
      id: uid(),
      date: isoDay(),
      kind,
      distanceKm: Math.round(dist * 100) / 100,
      durationSec: totalSec,
      avgPaceSecPerKm: Math.round(avgPace),
      avgHeartRateBpm: estAvgHR,
      hrZoneDistribution,
      load: runLoad(kind, dist),
      splits,
      calories: Math.round(dist * 65),
      at: Date.now(),
    };
    onComplete(activity);
  }, [elapsed, distanceKm, kind, paces, restingHR, splits, onComplete]);

  return (
    <View style={[ss.screen, { backgroundColor: "#000000", paddingTop: insets.top + 16 }]}>
      {/* Top bar */}
      <View style={ss.liveTopBar}>
        <Pressable onPress={onAbort} hitSlop={12} style={ss.iconBtnDark}>
          <Feather name="x" size={20} color="rgba(255,255,255,0.6)" />
        </Pressable>
        <View style={ss.liveBadge}>
          <View style={ss.liveDot} />
          <Text style={ss.liveBadgeText}>{RUN_KIND_META[kind].short.toUpperCase()}</Text>
        </View>
        <Pressable onPress={() => setPaused((p) => !p)} hitSlop={12} style={ss.iconBtnDark}>
          <Feather name={paused ? "play" : "pause"} size={20} color="rgba(255,255,255,0.8)" />
        </Pressable>
      </View>

      {/* Main metrics */}
      <View style={ss.liveHero}>
        {/* Pace — primary metric */}
        <Text style={ss.livePaceLabel}>PACE</Text>
        <Text style={ss.livePace}>{fmtPace(Math.round(currentPace))}</Text>
        <Text style={ss.livePaceUnit}>/km</Text>

        {/* Secondary row */}
        <View style={ss.liveSecRow}>
          <View style={ss.liveSecItem}>
            <Text style={ss.liveSecVal}>{fmtClock(elapsed)}</Text>
            <Text style={ss.liveSecLabel}>ZEIT</Text>
          </View>
          <View style={ss.liveSecDivider} />
          <View style={ss.liveSecItem}>
            <Text style={ss.liveSecVal}>{distanceKm.toFixed(2)}</Text>
            <Text style={ss.liveSecLabel}>KM</Text>
          </View>
          <View style={ss.liveSecDivider} />
          <View style={ss.liveSecItem}>
            <Text style={ss.liveSecVal}>{hrInfo.bpm}</Text>
            <Text style={ss.liveSecLabel}>BPM</Text>
          </View>
        </View>

        {/* HR Zone pill */}
        <View style={ss.liveZonePill}>
          <Text style={ss.liveZoneText}>{hrInfo.label}</Text>
        </View>
      </View>

      {/* Intensity warning */}
      {intensityWarning && (
        <View style={ss.intensityWarn}>
          <Feather name="alert-triangle" size={14} color="#FFD60A" />
          <Text style={ss.intensityWarnText}>Intensität zu hoch für {RUN_KIND_META[kind].short}</Text>
        </View>
      )}

      {/* Paused overlay */}
      {paused && (
        <View style={ss.pausedOverlay}>
          <Text style={ss.pausedText}>PAUSIERT</Text>
        </View>
      )}

      {/* Km-split flash */}
      {splitFlash && splits.length > 0 && (
        <View style={ss.splitFlash}>
          <Text style={ss.splitFlashKm}>KM {splits[splits.length - 1].km}</Text>
          <Text style={ss.splitFlashPace}>{fmtPace(splits[splits.length - 1].paceSecPerKm)} /km</Text>
        </View>
      )}

      {/* Stop button */}
      <View style={[ss.liveBottom, { paddingBottom: insets.bottom + 16 }]}>
        <Pressable
          onPress={() => setShowStop(true)}
          style={ss.stopBtn}
        >
          <Feather name="square" size={20} color="#000" />
          <Text style={ss.stopBtnText}>Beenden</Text>
        </Pressable>
      </View>

      {/* Confirm stop modal */}
      <Modal visible={showStop} transparent animationType="fade">
        <View style={ss.modalOverlay}>
          <View style={ss.confirmModal}>
            <Text style={ss.confirmTitle}>Lauf beenden?</Text>
            <Text style={ss.confirmSub}>
              {distanceKm.toFixed(2)} km · {fmtClock(elapsed)}
            </Text>
            <View style={ss.confirmRow}>
              <Pressable
                onPress={() => setShowStop(false)}
                style={[ss.confirmBtn, ss.confirmBtnGhost]}
              >
                <Text style={ss.confirmBtnGhostText}>Weiterlaufen</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setShowStop(false);
                  finishRun();
                }}
                style={[ss.confirmBtn, ss.confirmBtnPrimary]}
              >
                <Text style={ss.confirmBtnPrimaryText}>Beenden</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. POST-RUN SCREEN
// ─────────────────────────────────────────────────────────────────────────────

interface PostRunScreenProps {
  activity: RunActivity;
  history: ReturnType<typeof useFoodLoop>["history"];
  score: ReturnType<typeof useFoodLoop>["score"];
  onSave: (a: RunActivity) => void;
  onDiscard: () => void;
  c: ReturnType<typeof useColors>;
  insets: ReturnType<typeof useSafeAreaInsets>;
}

const FEELING_LABELS = ["😞", "😐", "🙂", "😊", "🤩"];
const FEELING_CAPTIONS = ["Schlecht", "Mäßig", "Ok", "Gut", "Großartig"];

function PostRunScreen({ activity, history, score, onSave, onDiscard, c, insets }: PostRunScreenProps) {
  const [feeling, setFeeling] = useState<number | null>(null);
  const [note, setNote] = useState("");

  const analysis = useMemo(
    () =>
      analyzeRun(activity, history, {
        total: score.total,
        pillars: { recover: score.pillars.recover, move: score.pillars.move },
      }),
    [activity, history, score],
  );

  const finalActivity: RunActivity = { ...activity, feeling: feeling ?? undefined, note: note || undefined };

  const totalZoneSec = (activity.hrZoneDistribution ?? []).reduce((s, z) => s + z.durationSec, 0);

  return (
    <KeyboardAvoidingView
      style={[ss.screen, { backgroundColor: c.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={[ss.postContent, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={[ss.postHeader, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={onDiscard} hitSlop={12}>
            <Text style={[ss.discardText, { color: c.secondary }]}>Verwerfen</Text>
          </Pressable>
          <Text style={[ss.postTitle, { color: c.ink }]}>Lauf abgeschlossen</Text>
          <Pressable
            onPress={() => onSave(finalActivity)}
            style={[ss.saveBtn, { backgroundColor: c.ink }]}
          >
            <Text style={[ss.saveBtnText, { color: c.surface }]}>Speichern</Text>
          </Pressable>
        </View>

        {/* Hero stats */}
        <View style={[ss.postHero, { backgroundColor: c.ink }]}>
          <Text style={ss.postHeroKind}>{RUN_KIND_META[activity.kind].label.toUpperCase()}</Text>
          <View style={ss.postHeroRow}>
            <View style={ss.postHeroItem}>
              <Text style={ss.postHeroVal}>{activity.distanceKm.toFixed(2)}</Text>
              <Text style={ss.postHeroUnit}>km</Text>
            </View>
            <View style={ss.postHeroDivider} />
            <View style={ss.postHeroItem}>
              <Text style={ss.postHeroVal}>{fmtClock(activity.durationSec)}</Text>
              <Text style={ss.postHeroUnit}>Zeit</Text>
            </View>
            <View style={ss.postHeroDivider} />
            <View style={ss.postHeroItem}>
              <Text style={ss.postHeroVal}>{fmtPace(activity.avgPaceSecPerKm)}</Text>
              <Text style={ss.postHeroUnit}>/km Ø</Text>
            </View>
          </View>
          <View style={ss.postHeroRow}>
            <View style={ss.postHeroItem}>
              <Text style={ss.postHeroVal}>{activity.avgHeartRateBpm ?? "–"}</Text>
              <Text style={ss.postHeroUnit}>Ø BPM</Text>
            </View>
            <View style={ss.postHeroDivider} />
            <View style={ss.postHeroItem}>
              <Text style={ss.postHeroVal}>{activity.load}</Text>
              <Text style={ss.postHeroUnit}>TL</Text>
            </View>
            <View style={ss.postHeroDivider} />
            <View style={ss.postHeroItem}>
              <Text style={ss.postHeroVal}>{activity.calories ?? "–"}</Text>
              <Text style={ss.postHeroUnit}>kcal</Text>
            </View>
          </View>
        </View>

        {/* HR Zone Distribution */}
        {(activity.hrZoneDistribution ?? []).length > 0 && (
          <View style={[ss.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[ss.cardTitle, { color: c.ink }]}>Herzfrequenz-Zonen</Text>
            <HRZoneBar zones={activity.hrZoneDistribution!} totalSec={totalZoneSec} c={c} />
          </View>
        )}

        {/* Analysis insights */}
        <View style={[ss.card, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[ss.cardTitle, { color: c.ink }]}>Lauf-Analyse</Text>
          <Text style={[ss.analysisSummary, { color: c.secondary }]}>{analysis.summary}</Text>
          {analysis.insights.map((ins) => (
            <InsightRow key={ins.key} insight={ins} c={c} />
          ))}
        </View>

        {/* Tomorrow recommendation */}
        <View style={[ss.card, { backgroundColor: c.surface, borderColor: c.border }]}>
          <View style={ss.cardTitleRow}>
            <Feather name="sunrise" size={14} color={c.secondary} />
            <Text style={[ss.cardTitle, { color: c.ink }]}>Morgen</Text>
          </View>
          <Text style={[ss.tomorrowText, { color: c.secondary }]}>{analysis.tomorrowRec}</Text>
        </View>

        {/* Splits table */}
        {(activity.splits ?? []).length > 0 && (
          <View style={[ss.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[ss.cardTitle, { color: c.ink }]}>Splits</Text>
            <View style={[ss.splitsHeader, { borderBottomColor: c.border }]}>
              <Text style={[ss.splitHeaderCell, { color: c.secondary, flex: 1 }]}>KM</Text>
              <Text style={[ss.splitHeaderCell, { color: c.secondary, flex: 2, textAlign: "center" }]}>Pace</Text>
              <Text style={[ss.splitHeaderCell, { color: c.secondary, flex: 2, textAlign: "right" }]}>Zeit</Text>
            </View>
            {activity.splits!.map((sp) => (
              <View key={sp.km} style={[ss.splitRow, { borderBottomColor: c.border }]}>
                <Text style={[ss.splitCell, { color: c.ink, flex: 1 }]}>{sp.km}</Text>
                <Text style={[ss.splitCell, { color: c.ink, flex: 2, textAlign: "center" }]}>
                  {fmtPace(sp.paceSecPerKm)} /km
                </Text>
                <Text style={[ss.splitCell, { color: c.secondary, flex: 2, textAlign: "right" }]}>
                  {fmtClock(sp.elapsedSec)}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Feeling */}
        <View style={[ss.card, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[ss.cardTitle, { color: c.ink }]}>Wie hast du dich gefühlt?</Text>
          <View style={ss.feelingRow}>
            {FEELING_LABELS.map((emoji, i) => {
              const val = i + 1;
              const sel = feeling === val;
              return (
                <Pressable
                  key={val}
                  onPress={() => setFeeling(val)}
                  style={[
                    ss.feelingBtn,
                    {
                      borderColor: sel ? c.ink : c.border,
                      backgroundColor: sel ? c.ink : "transparent",
                    },
                  ]}
                >
                  <Text style={ss.feelingEmoji}>{emoji}</Text>
                  <Text style={[ss.feelingCaption, { color: sel ? c.surface : c.secondary }]}>
                    {FEELING_CAPTIONS[i]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Note */}
        <View style={[ss.card, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[ss.cardTitle, { color: c.ink }]}>Notiz</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Wie war der Lauf? Was ist aufgefallen?"
            placeholderTextColor={c.tertiary}
            multiline
            numberOfLines={3}
            style={[
              ss.noteInput,
              { color: c.ink, borderColor: c.border, backgroundColor: c.surfaceSunken },
            ]}
          />
        </View>

        {/* Save CTA */}
        <Pressable
          onPress={() => onSave(finalActivity)}
          style={[ss.bigSaveBtn, { backgroundColor: c.ink }]}
        >
          <Feather name="save" size={18} color={c.surface} />
          <Text style={[ss.bigSaveBtnText, { color: c.surface }]}>Lauf speichern</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────

interface HRZoneBarProps {
  zones: RunHRZoneDistribution[];
  totalSec: number;
  c: ReturnType<typeof useColors>;
}

const ZONE_LABELS = ["Z1", "Z2", "Z3", "Z4", "Z5"];
const ZONE_GRAYS = ["#C7C7CC", "#AEAEB2", "#8E8E93", "#48484A", "#1D1D1F"];

function HRZoneBar({ zones, totalSec, c }: HRZoneBarProps) {
  return (
    <View>
      {/* Stacked bar */}
      <View style={ss.hrzBarTrack}>
        {([1, 2, 3, 4, 5] as const).map((z) => {
          const found = zones.find((x) => x.zone === z);
          const pct = found?.pct ?? 0;
          if (pct === 0) return null;
          return (
            <View
              key={z}
              style={{ flex: pct, backgroundColor: ZONE_GRAYS[z - 1], borderRadius: 2 }}
            />
          );
        })}
      </View>
      {/* Legend */}
      <View style={ss.hrzLegend}>
        {([1, 2, 3, 4, 5] as const).map((z) => {
          const found = zones.find((x) => x.zone === z);
          const pct = found?.pct ?? 0;
          return (
            <View key={z} style={ss.hrzLegendItem}>
              <View style={[ss.hrzDot, { backgroundColor: ZONE_GRAYS[z - 1] }]} />
              <Text style={[ss.hrzLegendLabel, { color: c.secondary }]}>{ZONE_LABELS[z - 1]}</Text>
              <Text style={[ss.hrzLegendPct, { color: c.ink }]}>{pct} %</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

interface InsightRowProps {
  insight: { key: string; label: string; value: string; sentiment: string; detail: string };
  c: ReturnType<typeof useColors>;
}

function InsightRow({ insight, c }: InsightRowProps) {
  const iconName =
    insight.sentiment === "positive"
      ? "check-circle"
      : insight.sentiment === "warning"
        ? "alert-circle"
        : "minus-circle";
  const iconColor =
    insight.sentiment === "positive" ? c.ink : insight.sentiment === "warning" ? c.g4 : c.tertiary;

  return (
    <View style={[ss.insightRow, { borderTopColor: c.border }]}>
      <Feather name={iconName as any} size={15} color={iconColor} style={{ marginTop: 1 }} />
      <View style={ss.insightText}>
        <View style={ss.insightTopRow}>
          <Text style={[ss.insightLabel, { color: c.ink }]}>{insight.label}</Text>
          <Text style={[ss.insightValue, { color: c.ink }]}>{insight.value}</Text>
        </View>
        <Text style={[ss.insightDetail, { color: c.secondary }]}>{insight.detail}</Text>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────────────────────────

const ss = StyleSheet.create({
  screen: { flex: 1 },

  // ── start ──
  startHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  startTitle: { fontSize: 17, fontWeight: "600", letterSpacing: -0.3 },
  startContent: { paddingHorizontal: 20, paddingTop: 8 },
  label: { fontSize: 12, fontWeight: "600", letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 10 },
  kindGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  kindCard: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    minWidth: "30%",
  },
  kindShort: { fontSize: 14, fontWeight: "600" },
  kindZone: { fontSize: 11, marginTop: 2 },
  purposeCard: { flexDirection: "row", gap: 8, borderRadius: 10, padding: 12, marginBottom: 12 },
  purposeText: { fontSize: 13, flex: 1, lineHeight: 18 },
  gpsRow: { flexDirection: "row", gap: 8, alignItems: "flex-start", borderWidth: 1, borderRadius: 10, padding: 12 },
  gpsText: { fontSize: 12, flex: 1, lineHeight: 17 },
  startBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderRadius: 14,
    paddingVertical: 16,
  },
  startBtnText: { fontSize: 17, fontWeight: "700", letterSpacing: -0.3 },

  // ── live ──
  liveTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    marginBottom: 8,
  },
  iconBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  iconBtnDark: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  liveBadge: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#FF3B30" },
  liveBadgeText: { fontSize: 12, fontWeight: "700", letterSpacing: 1.2, color: "rgba(255,255,255,0.7)" },

  liveHero: { flex: 1, alignItems: "center", justifyContent: "center", gap: 4 },
  livePaceLabel: { fontSize: 11, fontWeight: "600", letterSpacing: 2, color: "rgba(255,255,255,0.4)", marginBottom: -4 },
  livePace: { fontSize: 88, fontWeight: "200", letterSpacing: -4, color: "#FFFFFF", lineHeight: 96 },
  livePaceUnit: { fontSize: 18, fontWeight: "300", color: "rgba(255,255,255,0.5)", marginTop: -8 },

  liveSecRow: { flexDirection: "row", alignItems: "center", gap: 0, marginTop: 24 },
  liveSecItem: { flex: 1, alignItems: "center" },
  liveSecVal: { fontSize: 28, fontWeight: "300", color: "#FFFFFF", letterSpacing: -0.5 },
  liveSecLabel: { fontSize: 10, fontWeight: "600", letterSpacing: 1.4, color: "rgba(255,255,255,0.4)", marginTop: 2 },
  liveSecDivider: { width: 1, height: 36, backgroundColor: "rgba(255,255,255,0.12)" },

  liveZonePill: {
    marginTop: 20,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  liveZoneText: { fontSize: 12, fontWeight: "600", color: "rgba(255,255,255,0.8)", letterSpacing: 0.6 },

  intensityWarn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,214,10,0.12)",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginHorizontal: 20,
    marginBottom: 8,
  },
  intensityWarnText: { fontSize: 12, color: "#FFD60A", fontWeight: "600" },

  pausedOverlay: {
    position: "absolute",
    top: 0, left: 0, right: 0, bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  pausedText: { fontSize: 32, fontWeight: "700", color: "#FFFFFF", letterSpacing: 4 },

  splitFlash: {
    position: "absolute",
    top: "35%",
    alignSelf: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 14,
    paddingHorizontal: 22,
    paddingVertical: 12,
    alignItems: "center",
  },
  splitFlashKm: { fontSize: 11, fontWeight: "700", letterSpacing: 2, color: "rgba(255,255,255,0.5)" },
  splitFlashPace: { fontSize: 26, fontWeight: "300", color: "#FFFFFF", letterSpacing: -0.5, marginTop: 2 },

  liveBottom: {
    paddingHorizontal: 32,
    paddingTop: 8,
  },
  stopBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 50,
    paddingVertical: 14,
  },
  stopBtnText: { fontSize: 16, fontWeight: "700", color: "#000000" },

  // ── confirm modal ──
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  confirmModal: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: "#1C1C1E",
    borderRadius: 18,
    padding: 24,
  },
  confirmTitle: { fontSize: 18, fontWeight: "700", color: "#FFFFFF", textAlign: "center", marginBottom: 4 },
  confirmSub: { fontSize: 13, color: "rgba(255,255,255,0.5)", textAlign: "center", marginBottom: 20 },
  confirmRow: { flexDirection: "row", gap: 10 },
  confirmBtn: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: "center" },
  confirmBtnGhost: { borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  confirmBtnGhostText: { fontSize: 14, fontWeight: "600", color: "rgba(255,255,255,0.7)" },
  confirmBtnPrimary: { backgroundColor: "#FFFFFF" },
  confirmBtnPrimaryText: { fontSize: 14, fontWeight: "700", color: "#000000" },

  // ── post ──
  postContent: { paddingHorizontal: 16 },
  postHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    paddingBottom: 16,
  },
  postTitle: { fontSize: 16, fontWeight: "600", letterSpacing: -0.2 },
  discardText: { fontSize: 14 },
  saveBtn: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 7 },
  saveBtnText: { fontSize: 14, fontWeight: "700" },

  postHero: { borderRadius: 18, padding: 20, marginBottom: 12, gap: 16 },
  postHeroKind: { fontSize: 11, fontWeight: "600", letterSpacing: 1.4, color: "rgba(255,255,255,0.5)" },
  postHeroRow: { flexDirection: "row", alignItems: "center" },
  postHeroItem: { flex: 1, alignItems: "center" },
  postHeroVal: { fontSize: 26, fontWeight: "300", color: "#FFFFFF", letterSpacing: -0.5 },
  postHeroUnit: { fontSize: 11, color: "rgba(255,255,255,0.45)", marginTop: 2, fontWeight: "500" },
  postHeroDivider: { width: 1, height: 32, backgroundColor: "rgba(255,255,255,0.12)" },

  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
    gap: 12,
  },
  cardTitle: { fontSize: 14, fontWeight: "600", letterSpacing: -0.2 },
  cardTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },

  analysisSummary: { fontSize: 13, lineHeight: 19 },

  insightRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderTopWidth: 1, paddingTop: 10 },
  insightText: { flex: 1, gap: 2 },
  insightTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  insightLabel: { fontSize: 13, fontWeight: "500" },
  insightValue: { fontSize: 13, fontWeight: "600" },
  insightDetail: { fontSize: 12, lineHeight: 17 },

  tomorrowText: { fontSize: 13, lineHeight: 19 },

  splitsHeader: { flexDirection: "row", paddingBottom: 6, borderBottomWidth: 1 },
  splitHeaderCell: { fontSize: 11, fontWeight: "600", letterSpacing: 0.4 },
  splitRow: { flexDirection: "row", paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth },
  splitCell: { fontSize: 13 },

  // HR zone bar
  hrzBarTrack: { flexDirection: "row", height: 10, borderRadius: 5, overflow: "hidden", gap: 1, marginBottom: 10 },
  hrzLegend: { flexDirection: "row", justifyContent: "space-between" },
  hrzLegendItem: { alignItems: "center", gap: 3 },
  hrzDot: { width: 8, height: 8, borderRadius: 4 },
  hrzLegendLabel: { fontSize: 10, fontWeight: "600" },
  hrzLegendPct: { fontSize: 10, fontWeight: "600" },

  // feeling
  feelingRow: { flexDirection: "row", justifyContent: "space-between", gap: 4 },
  feelingBtn: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 8, alignItems: "center", gap: 3 },
  feelingEmoji: { fontSize: 20 },
  feelingCaption: { fontSize: 9, fontWeight: "500" },

  // note
  noteInput: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    minHeight: 72,
    textAlignVertical: "top",
    lineHeight: 20,
  },

  // big save CTA
  bigSaveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderRadius: 14,
    paddingVertical: 15,
    marginTop: 4,
  },
  bigSaveBtnText: { fontSize: 16, fontWeight: "700" },
});
