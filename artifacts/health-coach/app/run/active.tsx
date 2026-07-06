/**
 * FoodLoop — Live-Tracking Screen (app/run/active.tsx)
 *
 * Three phases:
 *  1. StartScreen  — run-type selector, optional distance/time target, GPS consent, "Los"-button
 *  2. LiveScreen   — dark bg, large pace MM:SS/km, distance, time, simulated HR + HRZ,
 *                    pause/resume, swipe-to-stop gesture (PanResponder threshold),
 *                    per-km split overlay, intensity warning after 120 s sustained zone excess
 *  3. PostRun      — summary hero, HRZ StackedBar, splits table, analyzeRun insights,
 *                    1–5 Gefühl chips, Notiz-input, Connect-Share (CreatePostSheet),
 *                    save → addRunActivity + logRunSession
 *
 * GPS via expo-location: watchPositionAsync when granted, permission fallback to
 * time-based distance estimation (simulatePace). Screen kept awake via
 * AppState/Subscription (no expo-keep-awake needed; Expo screen-always-on flag in app.json).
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
  Dimensions,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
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
import * as Location from "expo-location";
import { useKeepAwake } from "expo-keep-awake";
import { RunMapView } from "@/components/RunMapView";
import { RouteMapPreview } from "@/components/RouteMapPreview";
import { useListConnectFriends, type ConnectUserSummary } from "@workspace/api-client-react";

import { useColors } from "@/hooks/useColors";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useConnectStoreContext } from "@/context/ConnectStoreContext";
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
import { buildPillarSharePayload, buildRunShareCardPayload } from "@/lib/shareStats";
import { CreatePostSheet } from "@/components/connect/CreatePostSheet";
import { showToast } from "@/components/StatusToast";
import { RUNNING_ROUTES, type RunRoute } from "@/lib/data/runningRoutes";
import {
  routeRunnerCount,
  friendRouteHistory,
  nextWaypointCue,
  routePointAtKm,
} from "@/lib/runningRoutes";
import type {
  ConnectPost,
  RunActivity,
  RunHRZoneDistribution,
  RunKind,
  RunSplit,
  UserConnectPost,
} from "@/lib/types";

// ── helpers ──────────────────────────────────────────────────────────────────

function uid(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}
function isoDay(): string {
  return new Date().toISOString().slice(0, 10);
}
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

type Phase = "select" | "start" | "live" | "post";
const RUN_KINDS: RunKind[] = ["easy", "zone2", "tempo", "intervall", "long", "recovery"];
const SCREEN_W = Dimensions.get("window").width;
const TRACK_PREVIEW_W = SCREEN_W - 40; // ss.startContent horizontal padding (20 + 20)
const TRACK_LIVE_MAP_W = SCREEN_W - 40; // ss.mapToggleArea horizontal margin (20 + 20)

// ── Root component ────────────────────────────────────────────────────────────

export default function ActiveRunScreen() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { today, history, score, addRunActivity, logRunSession, profile } = useFoodLoop();
  const store = useConnectStoreContext();
  const friendsQuery = useListConnectFriends();
  const friends: ConnectUserSummary[] = friendsQuery.data?.friends ?? [];

  const [phase, setPhase] = useState<Phase>("select");
  const [selectedRoute, setSelectedRoute] = useState<RunRoute | null>(null);
  const [selectedKind, setSelectedKind] = useState<RunKind>(
    (RUN_KINDS.includes(type as RunKind) ? type : "easy") as RunKind,
  );
  const [goalDistanceKm, setGoalDistanceKm] = useState<number | null>(null);
  const [goalDurationMin, setGoalDurationMin] = useState<number | null>(null);
  const [gpsGranted, setGpsGranted] = useState<boolean | null>(null);
  const [showShare, setShowShare] = useState(false);
  const [savedActivity, setSavedActivity] = useState<RunActivity | null>(null);

  const paces = useMemo(() => runPaces(today, history), [today, history]);
  const restingHR = today.restingHR ?? 55;

  const [activity, setActivity] = useState<RunActivity | null>(null);

  const handleRunComplete = useCallback((a: RunActivity) => {
    setActivity(selectedRoute ? { ...a, routeId: selectedRoute.id } : a);
    setPhase("post");
  }, [selectedRoute]);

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
      setSavedActivity(a);
    },
    [addRunActivity, logRunSession],
  );

  // Note: CreatePostSheet already closes itself (onClose → setShowShare(false)
  // + router.back()) right after invoking this callback, so this handler only
  // owns the store write — it must not duplicate navigation/closing.
  const handleSharePost = useCallback(
    async (post: ConnectPost) => {
      if (post.type === "partner_post" || post.type === "event") {
        store.addUserPost(post);
      } else {
        const p = post as UserConnectPost;
        await store.createPost(
          {
            type: p.type,
            caption: p.caption,
            stats: p.stats,
            privacy: p.privacy,
            pillar: p.pillar,
            authorName: p.authorName,
            authorUsername: p.authorUsername,
          },
          p,
        );
      }
      showToast({ message: "Im Connect geteilt ✓", icon: "check-circle" });
    },
    [store],
  );

  const displayName = profile?.displayName ?? "Anna";
  const sharePayload = useMemo(() => {
    if (!savedActivity) return null;
    const base = buildPillarSharePayload("move", score, today);
    const runStats = [
      { label: "Distanz", value: `${savedActivity.distanceKm.toFixed(2)} km`, icon: "map-pin" },
      { label: "Zeit", value: fmtClock(savedActivity.durationSec), icon: "clock" },
      { label: "Ø Pace", value: `${fmtPace(savedActivity.avgPaceSecPerKm)} /km`, icon: "wind" },
      { label: "Belastung", value: String(savedActivity.load), icon: "activity" },
    ];
    return {
      ...base,
      type: "run" as const,
      stats: runStats,
      caption: `${RUN_KIND_META[savedActivity.kind].label} · ${savedActivity.distanceKm.toFixed(2)} km · ${fmtPace(savedActivity.avgPaceSecPerKm)} /km`,
      // Story card: distance as hero, time/pace/load as supporting stats.
      card: buildRunShareCardPayload(
        savedActivity.distanceKm,
        score.pillars.move.score,
        runStats.slice(1),
      ),
    };
  }, [savedActivity, score, today]);

  if (phase === "select") {
    return (
      <TrackSelectScreen
        onSelectRoute={(route) => {
          setSelectedRoute(route);
          setPhase("start");
        }}
        onFreeRun={() => {
          setSelectedRoute(null);
          setPhase("start");
        }}
        onClose={() => router.back()}
        c={c}
        insets={insets}
      />
    );
  }

  if (phase === "start") {
    return (
      <StartScreen
        selectedKind={selectedKind}
        onSelectKind={setSelectedKind}
        goalDistanceKm={goalDistanceKm}
        goalDurationMin={goalDurationMin}
        onGoalDistance={setGoalDistanceKm}
        onGoalDuration={setGoalDurationMin}
        gpsGranted={gpsGranted}
        onSetGpsGranted={setGpsGranted}
        selectedRoute={selectedRoute}
        onChangeRoute={() => setPhase("select")}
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
        goalDistanceKm={selectedRoute?.distanceKm ?? goalDistanceKm}
        goalDurationMin={goalDurationMin}
        gpsGranted={gpsGranted ?? false}
        route={selectedRoute}
        friends={friends}
        onComplete={handleRunComplete}
        onAbort={() => router.back()}
        c={c}
        insets={insets}
      />
    );
  }

  return (
    <>
      <PostRunScreen
        activity={activity!}
        history={history}
        score={score}
        route={selectedRoute}
        onSave={handleSave}
        onShare={() => setShowShare(true)}
        savedActivity={savedActivity}
        onDiscard={() => router.back()}
        onDone={() => {
          if (!savedActivity) handleSave(activity!);
          router.back();
        }}
        c={c}
        insets={insets}
      />
      {sharePayload && (
        <CreatePostSheet
          visible={showShare}
          onClose={() => {
            setShowShare(false);
            router.back();
          }}
          onCreatePost={handleSharePost}
          displayName={displayName}
          prefilledType="run"
          prefilledStats={sharePayload.stats}
          prefilledCaption={sharePayload.caption}
          prefilledCard={sharePayload.card}
          contextSuggestion={sharePayload.contextSuggestion}
          showToast={(msg) => showToast({ message: msg })}
        />
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 0. TRACK SELECT SCREEN — "Choose one of the tracks"
// ─────────────────────────────────────────────────────────────────────────────

interface TrackSelectScreenProps {
  onSelectRoute: (route: RunRoute) => void;
  onFreeRun: () => void;
  onClose: () => void;
  c: ReturnType<typeof useColors>;
  insets: ReturnType<typeof useSafeAreaInsets>;
}

const DIFFICULTY_LABEL: Record<RunRoute["difficulty"], string> = {
  Einsteiger: "Einsteiger",
  Fortgeschritten: "Fortgeschritten",
  Athlet: "Athlet",
};

function TrackSelectScreen({ onSelectRoute, onFreeRun, onClose, c, insets }: TrackSelectScreenProps) {
  return (
    <View style={[ss.screen, { backgroundColor: c.background, paddingTop: insets.top + 8 }]}>
      <View style={ss.startHeader}>
        <Pressable onPress={onClose} hitSlop={12} style={ss.iconBtn}>
          <Feather name="x" size={22} color={c.ink} />
        </Pressable>
        <Text style={[ss.startTitle, { color: c.ink }]}>Strecke wählen</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={[ss.startContent, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[ss.label, { color: c.secondary }]}>Kuratierte Strecken</Text>

        {RUNNING_ROUTES.map((route) => {
          const runners = routeRunnerCount(route);
          return (
            <Pressable
              key={route.id}
              onPress={() => onSelectRoute(route)}
              style={[ss.trackCard, { borderColor: c.border, backgroundColor: c.surface }]}
            >
              <RouteMapPreview route={route} width={TRACK_PREVIEW_W} height={120} c={c} />
              <View style={ss.trackCardBody}>
                <View style={{ flex: 1 }}>
                  <Text style={[ss.trackName, { color: c.ink }]}>{route.name}</Text>
                  <Text style={[ss.trackMeta, { color: c.secondary }]}>
                    {route.location} · {route.distanceKm.toFixed(1)} km · {DIFFICULTY_LABEL[route.difficulty]}
                  </Text>
                  <View style={ss.trackRunnersRow}>
                    <Feather name="users" size={12} color={c.tertiary} />
                    <Text style={[ss.trackRunnersText, { color: c.tertiary }]}>
                      {runners} Läufer haben diese Strecke absolviert
                    </Text>
                  </View>
                </View>
                <Feather name="chevron-right" size={18} color={c.tertiary} />
              </View>
            </Pressable>
          );
        })}

        <Pressable
          onPress={onFreeRun}
          style={[ss.freeRunCard, { borderColor: c.border, backgroundColor: c.surfaceSunken }]}
        >
          <View style={[ss.freeRunIcon, { borderColor: c.border }]}>
            <Feather name="compass" size={18} color={c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[ss.trackName, { color: c.ink }]}>Frei laufen</Text>
            <Text style={[ss.trackMeta, { color: c.secondary }]}>
              Ohne feste Strecke — Distanz und Ziel frei wählen
            </Text>
          </View>
          <Feather name="chevron-right" size={18} color={c.tertiary} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. START SCREEN
// ─────────────────────────────────────────────────────────────────────────────

interface StartScreenProps {
  selectedKind: RunKind;
  onSelectKind: (k: RunKind) => void;
  goalDistanceKm: number | null;
  goalDurationMin: number | null;
  onGoalDistance: (v: number | null) => void;
  onGoalDuration: (v: number | null) => void;
  gpsGranted: boolean | null;
  onSetGpsGranted: (v: boolean | null) => void;
  selectedRoute: RunRoute | null;
  onChangeRoute: () => void;
  onStart: () => void;
  onClose: () => void;
  c: ReturnType<typeof useColors>;
  insets: ReturnType<typeof useSafeAreaInsets>;
}

function StartScreen({
  selectedKind, onSelectKind,
  goalDistanceKm, goalDurationMin,
  onGoalDistance, onGoalDuration,
  gpsGranted, onSetGpsGranted,
  selectedRoute, onChangeRoute,
  onStart, onClose, c, insets,
}: StartScreenProps) {
  const meta = RUN_KIND_META[selectedKind];

  const requestGps = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      onSetGpsGranted(status === "granted");
    } catch {
      onSetGpsGranted(false);
    }
  }, [onSetGpsGranted]);

  return (
    <View style={[ss.screen, { backgroundColor: c.background, paddingTop: insets.top + 8 }]}>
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
        {/* Selected route summary / change */}
        <Pressable
          onPress={onChangeRoute}
          style={[ss.routeSummaryCard, { borderColor: c.border, backgroundColor: c.surface }]}
        >
          <Feather name={selectedRoute ? "map" : "compass"} size={16} color={c.ink} />
          <View style={{ flex: 1 }}>
            <Text style={[ss.trackName, { color: c.ink }]}>
              {selectedRoute ? selectedRoute.name : "Frei laufen"}
            </Text>
            <Text style={[ss.trackMeta, { color: c.secondary }]}>
              {selectedRoute
                ? `${selectedRoute.location} · ${selectedRoute.distanceKm.toFixed(1)} km`
                : "Ohne feste Strecke"}
            </Text>
          </View>
          <Text style={[ss.routeChangeText, { color: c.secondary }]}>Ändern</Text>
        </Pressable>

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

        {/* Optional goals */}
        <Text style={[ss.label, { color: c.secondary, marginTop: 16 }]}>Ziel (optional)</Text>
        <View style={ss.goalRow}>
          <View style={[ss.goalField, { borderColor: c.border, backgroundColor: c.surface }]}>
            <Feather name="map-pin" size={13} color={c.secondary} />
            <TextInput
              placeholder="Distanz (km)"
              placeholderTextColor={c.tertiary}
              keyboardType="decimal-pad"
              value={goalDistanceKm !== null ? String(goalDistanceKm) : ""}
              onChangeText={(t) => {
                const n = parseFloat(t.replace(",", "."));
                onGoalDistance(isNaN(n) ? null : n);
              }}
              style={[ss.goalInput, { color: c.ink }]}
            />
          </View>
          <View style={[ss.goalField, { borderColor: c.border, backgroundColor: c.surface }]}>
            <Feather name="clock" size={13} color={c.secondary} />
            <TextInput
              placeholder="Zeit (min)"
              placeholderTextColor={c.tertiary}
              keyboardType="number-pad"
              value={goalDurationMin !== null ? String(goalDurationMin) : ""}
              onChangeText={(t) => {
                const n = parseInt(t, 10);
                onGoalDuration(isNaN(n) ? null : n);
              }}
              style={[ss.goalInput, { color: c.ink }]}
            />
          </View>
        </View>

        {/* GPS consent row */}
        <Pressable
          onPress={gpsGranted === null ? requestGps : undefined}
          style={[ss.gpsRow, { borderColor: gpsGranted ? c.ink : c.border }]}
        >
          <Feather
            name={gpsGranted ? "check-circle" : "map-pin"}
            size={14}
            color={gpsGranted ? c.ink : c.secondary}
          />
          <View style={{ flex: 1 }}>
            <Text style={[ss.gpsTitle, { color: gpsGranted ? c.ink : c.secondary }]}>
              {gpsGranted === null
                ? "GPS aktivieren (optional)"
                : gpsGranted
                  ? "GPS aktiv — echte Distanz wird aufgezeichnet"
                  : "GPS nicht verfügbar — Zeit-Simulation aktiv"}
            </Text>
            {gpsGranted === null && (
              <Text style={[ss.gpsSub, { color: c.tertiary }]}>
                Tippen, um Standortberechtigung anzufordern. Ohne GPS wird die Distanz simuliert.
              </Text>
            )}
          </View>
        </Pressable>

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
  goalDistanceKm: number | null;
  goalDurationMin: number | null;
  gpsGranted: boolean;
  route: RunRoute | null;
  friends: ConnectUserSummary[];
  onComplete: (a: RunActivity) => void;
  onAbort: () => void;
  c: ReturnType<typeof useColors>;
  insets: ReturnType<typeof useSafeAreaInsets>;
}

const TICK_INTERVAL = 1000;
const SWIPE_THRESHOLD = 100;
const INTENSITY_WARN_SECS = 120;
// Rolling window for GPS-pace calculation (30 seconds)
const GPS_PACE_WINDOW_SEC = 30;
const GPS_OPTIONS: Location.LocationOptions = {
  accuracy: Location.Accuracy.BestForNavigation,
  distanceInterval: 3,
  timeInterval: 1500,
};

/** A GPS breadcrumb for route polyline + rolling pace. */
interface GpsCrumb {
  lat: number;
  lon: number;
  at: number; // ms timestamp
  distKm: number; // cumulative km at this point
}

function LiveScreen({
  kind, paces, restingHR, goalDistanceKm, goalDurationMin, gpsGranted,
  route, friends,
  onComplete, onAbort, c, insets,
}: LiveScreenProps) {
  // Keep screen awake while active
  useKeepAwake();

  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [splits, setSplits] = useState<RunSplit[]>([]);
  const [splitFlash, setSplitFlash] = useState(false);
  const [swipeX, setSwipeX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [showMap, setShowMap] = useState(gpsGranted);

  // GPS state
  const [gpsDistanceKm, setGpsDistanceKm] = useState(0);
  const [gpsCrumbs, setGpsCrumbs] = useState<GpsCrumb[]>([]);
  const [gpsPaceSecPerKm, setGpsPaceSecPerKm] = useState<number | null>(null);
  const gpsSubscription = useRef<Location.LocationSubscription | null>(null);

  // Accumulated zone seconds
  const zoneTicks = useRef<Record<number, number>>({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
  const lastKmRef = useRef(0);
  const overZoneSecs = useRef(0);
  const [showIntensityWarn, setShowIntensityWarn] = useState(false);

  const meta = RUN_KIND_META[kind];
  const targetZone = meta.zone.includes("5") ? 5
    : meta.zone.includes("4") ? 4
    : meta.zone.includes("3") ? 3
    : 2;

  // Live pace: GPS rolling 30s if available, else simulation
  const simPace = simulatePace(kind, elapsed, paces);
  const currentPace = gpsPaceSecPerKm ?? simPace;
  const hrInfo = paceToHr(currentPace, paces, restingHR);

  // Distance: GPS if available, else time-integration
  const simDistanceKm = elapsed > 0 ? elapsed / Math.max(1, simPace) : 0;
  const distanceKm = gpsGranted ? gpsDistanceKm : simDistanceKm;

  const goalKmProgress = goalDistanceKm && goalDistanceKm > 0
    ? Math.min(1, distanceKm / goalDistanceKm)
    : null;
  const goalTimeProgress = goalDurationMin && goalDurationMin > 0
    ? Math.min(1, elapsed / (goalDurationMin * 60))
    : null;
  const goalProgress = goalKmProgress ?? goalTimeProgress;

  // Map region — follows last GPS crumb
  const mapRegion = useMemo(() => {
    if (gpsCrumbs.length === 0) return null;
    const last = gpsCrumbs[gpsCrumbs.length - 1];
    return {
      latitude: last.lat,
      longitude: last.lon,
      latitudeDelta: 0.004,
      longitudeDelta: 0.004,
    };
  }, [gpsCrumbs]);

  const polylineCoords = useMemo(
    () => gpsCrumbs.map((c) => ({ latitude: c.lat, longitude: c.lon })),
    [gpsCrumbs],
  );

  // ── Route (curated track) derived state ──────────────────────────────────
  const routeCue = useMemo(
    () => (route ? nextWaypointCue(route, distanceKm) : null),
    [route, distanceKm],
  );
  const routeProgressPoint = useMemo(
    () => (route ? routePointAtKm(route, Math.min(distanceKm, route.distanceKm)) : null),
    [route, distanceKm],
  );
  const routeFriends = useMemo(
    () => (route ? friendRouteHistory(route, friends) : []),
    [route, friends],
  );

  // ── GPS subscription ────────────────────────────────────────────────────
  useEffect(() => {
    if (!gpsGranted) return;
    let active = true;
    Location.watchPositionAsync(GPS_OPTIONS, (loc) => {
      if (!active || paused) return;
      const { latitude, longitude } = loc.coords;
      const now = Date.now();

      setGpsCrumbs((prev) => {
        const last = prev[prev.length - 1] ?? null;
        const addedKm = last
          ? haversineKm(last.lat, last.lon, latitude, longitude)
          : 0;
        const cumKm = (last?.distKm ?? 0) + addedKm;

        // Rolling 30s pace: find crumb from ~30s ago, compute dist/time
        const windowCrumb = prev.findLast((cr) => (now - cr.at) >= GPS_PACE_WINDOW_SEC * 1000) ?? null;
        if (windowCrumb) {
          const dtSec = (now - windowCrumb.at) / 1000;
          const dKm = cumKm - windowCrumb.distKm;
          if (dKm > 0.001) {
            const rollingPace = dtSec / dKm; // sec/km
            setGpsPaceSecPerKm(Math.round(rollingPace));
          }
        }

        setGpsDistanceKm(cumKm);
        return [...prev, { lat: latitude, lon: longitude, at: now, distKm: cumKm }];
      });
    }).then((sub) => {
      gpsSubscription.current = sub;
    }).catch(() => { /* silently fall back */ });
    return () => {
      active = false;
      gpsSubscription.current?.remove();
      gpsSubscription.current = null;
    };
  }, [gpsGranted, paused]);

  // ── Timer tick ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      setElapsed((e) => {
        const next = e + 1;
        const pac = simulatePace(kind, next, paces);
        const hr = paceToHr(pac, paces, restingHR);
        zoneTicks.current[hr.zone] = (zoneTicks.current[hr.zone] ?? 0) + 1;
        if (hr.zone > targetZone) {
          overZoneSecs.current += 1;
          if (overZoneSecs.current >= INTENSITY_WARN_SECS) setShowIntensityWarn(true);
        } else {
          overZoneSecs.current = 0;
          setShowIntensityWarn(false);
        }
        return next;
      });
    }, TICK_INTERVAL);
    return () => clearInterval(id);
  }, [paused, kind, paces, restingHR, targetZone]);

  // ── Km-split detection ──────────────────────────────────────────────────
  useEffect(() => {
    const km = Math.floor(distanceKm);
    if (km > lastKmRef.current && elapsed > 0) {
      lastKmRef.current = km;
      const prevElapsed = splits.length > 0 ? splits[splits.length - 1].elapsedSec : 0;
      const splitPaceSec = gpsGranted
        ? Math.round((elapsed - prevElapsed))
        : Math.round(simulatePace(kind, elapsed - 1, paces));
      const splitHR = paceToHr(splitPaceSec, paces, restingHR);
      setSplits((prev) => [
        ...prev,
        { km, paceSecPerKm: splitPaceSec, elapsedSec: elapsed, heartRateBpm: splitHR.bpm },
      ]);
      setSplitFlash(true);
      setTimeout(() => setSplitFlash(false), 2500);
    }
  }, [distanceKm, elapsed, kind, paces, restingHR, gpsGranted, splits]);

  // ── Finish run ──────────────────────────────────────────────────────────
  const finishRun = useCallback(() => {
    const totalSec = elapsed;
    const dist = Math.max(0.01, distanceKm);
    const avgPace = totalSec > 0 ? totalSec / dist : paces[kind];
    const hrZoneDistribution = buildZoneDist(zoneTicks.current, totalSec);
    const avgZone = hrZoneDistribution.reduce(
      (s, z) => s + z.zone * (z.durationSec / Math.max(1, totalSec)), 0,
    );
    const estAvgHR = Math.round(restingHR + (190 - restingHR) * Math.min(1, (avgZone / 5) * 0.75));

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

  // ── Swipe-to-stop PanResponder ──────────────────────────────────────────
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8,
        onPanResponderGrant: () => setIsSwiping(true),
        onPanResponderMove: (_, g) => setSwipeX(Math.max(0, g.dx)),
        onPanResponderRelease: (_, g) => {
          setIsSwiping(false);
          if (g.dx >= SWIPE_THRESHOLD) {
            setSwipeX(0);
            finishRun();
          } else {
            setSwipeX(0);
          }
        },
        onPanResponderTerminate: () => {
          setIsSwiping(false);
          setSwipeX(0);
        },
      }),
    [finishRun],
  );

  const swipeProgress = Math.min(1, swipeX / SWIPE_THRESHOLD);

  return (
    <View style={[ss.screen, { backgroundColor: "#000000", paddingTop: insets.top + 16 }]}>
      {/* Top bar — X is non-destructive: it pauses and asks for confirmation */}
      <View style={ss.liveTopBar}>
        <Pressable
          onPress={() => {
            setPaused(true);
            Alert.alert(
              "Lauf beenden?",
              "Dein Fortschritt geht verloren. Zum Beenden nach rechts wischen.",
              [
                { text: "Weiterlaufen", style: "cancel", onPress: () => setPaused(false) },
                { text: "Verwerfen", style: "destructive", onPress: onAbort },
              ],
            );
          }}
          hitSlop={12}
          style={ss.iconBtnDark}
        >
          <Feather name="x" size={20} color="rgba(255,255,255,0.5)" />
        </Pressable>
        <View style={ss.liveBadge}>
          <View style={ss.liveDot} />
          <Text style={ss.liveBadgeText}>{RUN_KIND_META[kind].short.toUpperCase()}</Text>
        </View>
        <Pressable onPress={() => setPaused((p) => !p)} hitSlop={12} style={ss.iconBtnDark}>
          <Feather name={paused ? "play" : "pause"} size={20} color="rgba(255,255,255,0.8)" />
        </Pressable>
      </View>

      {/* Map section: route track (if selected) takes priority, else live GPS crumbs */}
      {route ? (
        <Pressable onPress={() => setShowMap((v) => !v)} style={ss.mapToggleArea}>
          {showMap ? (
            <RouteMapPreview
              route={route}
              progressPoint={routeProgressPoint}
              width={TRACK_LIVE_MAP_W}
              height={180}
              c={c}
              dark
            />
          ) : (
            <View style={[ss.mapCollapsed, { backgroundColor: "rgba(255,255,255,0.06)" }]}>
              <Feather name="map" size={14} color="rgba(255,255,255,0.4)" />
              <Text style={ss.mapCollapsedText}>Karte einblenden</Text>
            </View>
          )}
        </Pressable>
      ) : gpsGranted ? (
        mapRegion ? (
          <Pressable onPress={() => setShowMap((v) => !v)} style={ss.mapToggleArea}>
            {showMap ? (
              <RunMapView
                style={ss.mapView}
                region={mapRegion}
                polylineCoords={polylineCoords}
              />
            ) : (
              <View style={[ss.mapCollapsed, { backgroundColor: "rgba(255,255,255,0.06)" }]}>
                <Feather name="map" size={14} color="rgba(255,255,255,0.4)" />
                <Text style={ss.mapCollapsedText}>Karte einblenden</Text>
              </View>
            )}
          </Pressable>
        ) : (
          <View style={ss.gpsWaiting}>
            <View style={ss.gpsDotLive} />
            <Text style={ss.gpsIndicatorText}>GPS wird gesucht…</Text>
          </View>
        )
      ) : (
        <View style={[ss.mapFallback, { backgroundColor: "rgba(255,255,255,0.04)" }]}>
          <Feather name="map-pin" size={13} color="rgba(255,255,255,0.3)" />
          <Text style={ss.mapFallbackText}>GPS nicht verfügbar — Distanz wird simuliert</Text>
        </View>
      )}

      {/* Turn/direction cue derived from the selected route's own waypoints */}
      {route && routeCue && (
        <View style={ss.turnCueBanner}>
          <Feather name={routeCue.isFinal ? "flag" : "corner-up-right"} size={15} color="#fff" />
          <View style={{ flex: 1 }}>
            <Text style={ss.turnCueLabel}>{routeCue.label}</Text>
            <Text style={ss.turnCueSub}>noch {routeCue.toGoM} m</Text>
          </View>
        </View>
      )}

      {/* Friends who ran this route — historical bests only, never live/concurrent */}
      {route && routeFriends.length > 0 && (
        <View style={ss.friendRow}>
          {routeFriends.map((f) => (
            <View key={f.id} style={ss.friendChip}>
              <View style={ss.friendAvatar}>
                <Text style={ss.friendAvatarText}>{f.initial}</Text>
              </View>
              <Text style={ss.friendChipText} numberOfLines={1}>
                {f.name} · {fmtClock(f.bestTimeSec)}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Goal progress bar */}
      {goalProgress !== null && (
        <View style={ss.goalBarTrack}>
          <View style={[ss.goalBarFill, { width: `${Math.round(goalProgress * 100)}%` }]} />
        </View>
      )}

      {/* Main metrics */}
      <View style={ss.liveHero}>
        <Text style={ss.livePaceLabel}>
          {gpsGranted && gpsPaceSecPerKm ? "PACE (GPS · 30s)" : "PACE"}
        </Text>
        <Text style={ss.livePace}>{fmtPace(Math.round(currentPace))}</Text>
        <Text style={ss.livePaceUnit}>/km</Text>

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

        <View style={ss.liveZonePill}>
          <Text style={ss.liveZoneText}>{hrInfo.label}</Text>
        </View>
      </View>

      {/* Intensity warning */}
      {showIntensityWarn && (
        <View style={ss.intensityWarn}>
          <Feather name="alert-triangle" size={14} color="#FFD60A" />
          <Text style={ss.intensityWarnText}>
            Zu intensiv für {RUN_KIND_META[kind].short} — über 2 min in Zone {hrInfo.zone}
          </Text>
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
          <Text style={ss.splitFlashPace}>
            {fmtPace(splits[splits.length - 1].paceSecPerKm)} /km
          </Text>
        </View>
      )}

      {/* Swipe-to-stop area */}
      <View style={[ss.liveBottom, { paddingBottom: insets.bottom + 16 }]}>
        <Text style={ss.swipeHint}>← Nach rechts wischen zum Beenden</Text>
        <View style={ss.swipeTrack} {...panResponder.panHandlers}>
          <View
            style={[
              ss.swipeFill,
              { width: `${Math.round(swipeProgress * 100)}%`, opacity: 0.15 + swipeProgress * 0.25 },
            ]}
          />
          <View style={ss.swipeKnob}>
            <Feather name="chevrons-right" size={20} color="#000" />
          </View>
          <Text style={ss.swipeBtnText}>
            {swipeProgress > 0.5 ? "Loslassen zum Beenden" : "Beenden"}
          </Text>
        </View>
      </View>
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
  route: RunRoute | null;
  onSave: (a: RunActivity) => void;
  onShare: () => void;
  savedActivity: RunActivity | null;
  onDiscard: () => void;
  onDone: () => void;
  c: ReturnType<typeof useColors>;
  insets: ReturnType<typeof useSafeAreaInsets>;
}

const FEELING_LABELS = ["😞", "😐", "🙂", "😊", "🤩"];
const FEELING_CAPTIONS = ["Schlecht", "Mäßig", "Ok", "Gut", "Großartig"];

function PostRunScreen({
  activity, history, score, route, onSave, onShare, savedActivity,
  onDiscard, onDone, c, insets,
}: PostRunScreenProps) {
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

  const isSaved = savedActivity !== null;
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
          <Pressable onPress={isSaved ? onDone : onDiscard} hitSlop={12}>
            <Text style={[ss.discardText, { color: c.secondary }]}>
              {isSaved ? "Fertig" : "Verwerfen"}
            </Text>
          </Pressable>
          <Text style={[ss.postTitle, { color: c.ink }]}>Lauf abgeschlossen</Text>
          {!isSaved ? (
            <Pressable
              onPress={() => onSave(finalActivity)}
              style={[ss.saveBtn, { backgroundColor: c.ink }]}
            >
              <Text style={[ss.saveBtnText, { color: c.surface }]}>Speichern</Text>
            </Pressable>
          ) : (
            <View style={{ width: 70 }} />
          )}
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

        {/* Per-km waypoint visualization for the selected route */}
        {route && (activity.splits ?? []).length > 0 && (
          <View style={[ss.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[ss.cardTitle, { color: c.ink }]}>Streckenverlauf</Text>
            <RouteWaypointStrip route={route} splits={activity.splits!} c={c} />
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
                    { borderColor: sel ? c.ink : c.border, backgroundColor: sel ? c.ink : "transparent" },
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

        {/* Action buttons */}
        {!isSaved ? (
          <Pressable
            onPress={() => onSave(finalActivity)}
            style={[ss.bigSaveBtn, { backgroundColor: c.ink }]}
          >
            <Feather name="save" size={18} color={c.surface} />
            <Text style={[ss.bigSaveBtnText, { color: c.surface }]}>Lauf speichern</Text>
          </Pressable>
        ) : (
          <View style={ss.postActionsRow}>
            <Pressable onPress={onShare} style={[ss.shareBtn, { borderColor: c.borderStrong }]}>
              <Feather name="share-2" size={16} color={c.ink} />
              <Text style={[ss.shareBtnText, { color: c.ink }]}>In Connect teilen</Text>
            </Pressable>
            <Pressable onPress={onDone} style={[ss.doneBtn, { backgroundColor: c.ink }]}>
              <Text style={[ss.doneBtnText, { color: c.surface }]}>Fertig</Text>
            </Pressable>
          </View>
        )}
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

function HRZoneBar({ zones, c }: HRZoneBarProps) {
  return (
    <View>
      <View style={ss.hrzBarTrack}>
        {([1, 2, 3, 4, 5] as const).map((z) => {
          const found = zones.find((x) => x.zone === z);
          const pct = found?.pct ?? 0;
          if (pct === 0) return null;
          return (
            <View key={z} style={{ flex: pct, backgroundColor: ZONE_GRAYS[z - 1], borderRadius: 2 }} />
          );
        })}
      </View>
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

interface RouteWaypointStripProps {
  route: RunRoute;
  splits: RunSplit[];
  c: ReturnType<typeof useColors>;
}

/**
 * Horizontally scrollable per-km waypoint viz: one card per completed split,
 * pairing the route's own waypoint cue for that km with the recorded
 * pace/HR for the split. Purely a readout of `splits` — never recomputes.
 */
function RouteWaypointStrip({ route, splits, c }: RouteWaypointStripProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const cardW = 148;

  const cues = useMemo(
    () =>
      splits.map((sp) => {
        const cue = route.waypoints.find((w) => Math.ceil(w.atKm) === sp.km) ?? route.waypoints.find((w) => w.atKm >= sp.km);
        return cue?.label ?? `${sp.km}. Kilometer`;
      }),
    [route, splits],
  );

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardW + 10}
        decelerationRate="fast"
        onMomentumScrollEnd={(e) => {
          const idx = Math.round(e.nativeEvent.contentOffset.x / (cardW + 10));
          setActiveIdx(Math.max(0, Math.min(splits.length - 1, idx)));
        }}
        contentContainerStyle={ss.waypointStripContent}
      >
        {splits.map((sp, i) => (
          <View
            key={sp.km}
            style={[ss.waypointCard, { width: cardW, borderColor: c.border, backgroundColor: c.surfaceSunken }]}
          >
            <Text style={[ss.waypointKm, { color: c.ink }]}>KM {sp.km}</Text>
            <Text style={[ss.waypointCue, { color: c.secondary }]} numberOfLines={2}>
              {cues[i]}
            </Text>
            <View style={ss.waypointStatsRow}>
              <Text style={[ss.waypointStatVal, { color: c.ink }]}>{fmtPace(sp.paceSecPerKm)}</Text>
              <Text style={[ss.waypointStatUnit, { color: c.tertiary }]}>/km</Text>
            </View>
            {sp.heartRateBpm != null && (
              <View style={ss.waypointStatsRow}>
                <Feather name="heart" size={11} color={c.tertiary} />
                <Text style={[ss.waypointStatVal, { color: c.secondary }]}> {sp.heartRateBpm} bpm</Text>
              </View>
            )}
          </View>
        ))}
      </ScrollView>
      {splits.length > 1 && (
        <View style={ss.waypointDots}>
          {splits.map((sp, i) => (
            <View
              key={sp.km}
              style={[
                ss.waypointDot,
                { backgroundColor: i === activeIdx ? c.ink : c.border },
              ]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

interface InsightRowProps {
  insight: { key: string; label: string; value: string; sentiment: string; detail: string };
  c: ReturnType<typeof useColors>;
}

function InsightRow({ insight, c }: InsightRowProps) {
  const iconName =
    insight.sentiment === "positive" ? "check-circle"
      : insight.sentiment === "warning" ? "alert-circle"
        : "minus-circle";
  const iconColor =
    insight.sentiment === "positive" ? c.ink
      : insight.sentiment === "warning" ? c.g4
        : c.tertiary;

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
// Haversine distance helper (km)
// ─────────────────────────────────────────────────────────────────────────────

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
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
  kindCard: { borderWidth: 1, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, minWidth: "30%" },
  kindShort: { fontSize: 14, fontWeight: "600" },
  kindZone: { fontSize: 11, marginTop: 2 },
  purposeCard: { flexDirection: "row", gap: 8, borderRadius: 10, padding: 12, marginBottom: 4 },
  purposeText: { fontSize: 13, flex: 1, lineHeight: 18 },

  goalRow: { flexDirection: "row", gap: 10, marginBottom: 12 },
  goalField: {
    flex: 1, flexDirection: "row", alignItems: "center", gap: 8,
    borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10,
  },
  goalInput: { flex: 1, fontSize: 14, padding: 0 },

  gpsRow: {
    flexDirection: "row", gap: 10, alignItems: "flex-start",
    borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 4,
  },
  gpsTitle: { fontSize: 13, fontWeight: "500" },
  gpsSub: { fontSize: 11, marginTop: 3, lineHeight: 16 },
  startBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 10, borderRadius: 14, paddingVertical: 16,
  },
  startBtnText: { fontSize: 17, fontWeight: "700", letterSpacing: -0.3 },

  // ── live ──
  liveTopBar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 20, marginBottom: 4,
  },
  iconBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  iconBtnDark: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  liveBadge: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#FF3B30" },
  liveBadgeText: { fontSize: 12, fontWeight: "700", letterSpacing: 1.2, color: "rgba(255,255,255,0.7)" },

  gpsIndicator: {
    flexDirection: "row", alignItems: "center", gap: 4,
    alignSelf: "center", marginBottom: 4,
  },
  gpsDotLive: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#30D158" },
  gpsIndicatorText: { fontSize: 10, fontWeight: "700", color: "#30D158", letterSpacing: 1 },

  // Map area
  mapToggleArea: { marginHorizontal: 20, marginBottom: 8, borderRadius: 10, overflow: "hidden" },
  mapView: { width: "100%", height: 140 },
  mapCollapsed: {
    height: 36, flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 6, borderRadius: 10,
  },
  mapCollapsedText: { fontSize: 12, color: "rgba(255,255,255,0.4)", fontWeight: "500" },
  gpsWaiting: {
    flexDirection: "row", alignItems: "center", gap: 6,
    marginHorizontal: 20, marginBottom: 8, height: 28,
  },
  mapFallback: {
    flexDirection: "row", alignItems: "center", gap: 6,
    marginHorizontal: 20, marginBottom: 8, paddingHorizontal: 12,
    paddingVertical: 8, borderRadius: 8,
  },
  mapFallbackText: { fontSize: 11, color: "rgba(255,255,255,0.3)", flex: 1 },

  goalBarTrack: {
    height: 2, marginHorizontal: 20, borderRadius: 1,
    backgroundColor: "rgba(255,255,255,0.12)", marginBottom: 4,
  },
  goalBarFill: { height: 2, borderRadius: 1, backgroundColor: "rgba(255,255,255,0.6)" },

  liveHero: { flex: 1, alignItems: "center", justifyContent: "center", gap: 4 },
  livePaceLabel: { fontSize: 11, fontWeight: "600", letterSpacing: 2, color: "rgba(255,255,255,0.4)", marginBottom: -4 },
  livePace: { fontSize: 88, fontWeight: "200", letterSpacing: -4, color: "#FFFFFF", lineHeight: 96 },
  livePaceUnit: { fontSize: 18, fontWeight: "300", color: "rgba(255,255,255,0.5)", marginTop: -8 },

  liveSecRow: { flexDirection: "row", alignItems: "center", marginTop: 24 },
  liveSecItem: { flex: 1, alignItems: "center" },
  liveSecVal: { fontSize: 28, fontWeight: "300", color: "#FFFFFF", letterSpacing: -0.5 },
  liveSecLabel: { fontSize: 10, fontWeight: "600", letterSpacing: 1.4, color: "rgba(255,255,255,0.4)", marginTop: 2 },
  liveSecDivider: { width: 1, height: 36, backgroundColor: "rgba(255,255,255,0.12)" },

  liveZonePill: {
    marginTop: 20, paddingHorizontal: 16, paddingVertical: 6,
    borderRadius: 20, backgroundColor: "rgba(255,255,255,0.12)",
  },
  liveZoneText: { fontSize: 12, fontWeight: "600", color: "rgba(255,255,255,0.8)", letterSpacing: 0.6 },

  intensityWarn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: "rgba(255,214,10,0.12)",
    borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8,
    marginHorizontal: 20, marginBottom: 8,
  },
  intensityWarnText: { fontSize: 12, color: "#FFD60A", fontWeight: "600", flex: 1 },

  pausedOverlay: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  pausedText: { fontSize: 32, fontWeight: "700", color: "#FFFFFF", letterSpacing: 4 },

  splitFlash: {
    position: "absolute", top: "35%", alignSelf: "center",
    backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 14,
    paddingHorizontal: 22, paddingVertical: 12, alignItems: "center",
  },
  splitFlashKm: { fontSize: 11, fontWeight: "700", letterSpacing: 2, color: "rgba(255,255,255,0.5)" },
  splitFlashPace: { fontSize: 26, fontWeight: "300", color: "#FFFFFF", letterSpacing: -0.5, marginTop: 2 },

  liveBottom: { paddingHorizontal: 24, paddingTop: 8, gap: 10 },
  swipeHint: { fontSize: 11, color: "rgba(255,255,255,0.35)", textAlign: "center", letterSpacing: 0.4 },
  swipeTrack: {
    height: 52, borderRadius: 26,
    backgroundColor: "#FFFFFF",
    flexDirection: "row", alignItems: "center",
    overflow: "hidden", position: "relative",
  },
  swipeFill: {
    position: "absolute", left: 0, top: 0, bottom: 0,
    backgroundColor: "#000000", borderRadius: 26,
  },
  swipeKnob: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center", justifyContent: "center",
    marginLeft: 6, zIndex: 2,
    shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 4, shadowOffset: { width: 0, height: 2 },
  },
  swipeBtnText: {
    flex: 1, textAlign: "center",
    fontSize: 15, fontWeight: "700", color: "#000000", zIndex: 2,
    marginRight: 46,
  },

  // ── post ──
  postContent: { paddingHorizontal: 16 },
  postHeader: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 4, paddingBottom: 16,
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

  card: { borderRadius: 14, borderWidth: 1, padding: 16, marginBottom: 12, gap: 12 },
  cardTitle: { fontSize: 14, fontWeight: "600", letterSpacing: -0.2 },
  cardTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  analysisSummary: { fontSize: 13, lineHeight: 19 },

  insightRow: {
    flexDirection: "row", alignItems: "flex-start",
    gap: 10, borderTopWidth: 1, paddingTop: 10,
  },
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

  hrzBarTrack: { flexDirection: "row", height: 10, borderRadius: 5, overflow: "hidden", gap: 1, marginBottom: 10 },
  hrzLegend: { flexDirection: "row", justifyContent: "space-between" },
  hrzLegendItem: { alignItems: "center", gap: 3 },
  hrzDot: { width: 8, height: 8, borderRadius: 4 },
  hrzLegendLabel: { fontSize: 10, fontWeight: "600" },
  hrzLegendPct: { fontSize: 10, fontWeight: "600" },

  feelingRow: { flexDirection: "row", justifyContent: "space-between", gap: 4 },
  feelingBtn: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 8, alignItems: "center", gap: 3 },
  feelingEmoji: { fontSize: 20 },
  feelingCaption: { fontSize: 9, fontWeight: "500" },

  noteInput: {
    borderWidth: 1, borderRadius: 10, padding: 12,
    fontSize: 14, minHeight: 72, textAlignVertical: "top", lineHeight: 20,
  },

  postActionsRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  shareBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 8, borderWidth: 1, borderRadius: 14, paddingVertical: 14,
  },
  shareBtnText: { fontSize: 14, fontWeight: "600" },
  doneBtn: { flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: "center", justifyContent: "center" },
  doneBtnText: { fontSize: 15, fontWeight: "700" },

  bigSaveBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 10, borderRadius: 14, paddingVertical: 15, marginTop: 4,
  },
  bigSaveBtnText: { fontSize: 16, fontWeight: "700" },

  // ── track select ──
  trackCard: { borderWidth: 1, borderRadius: 16, overflow: "hidden", marginBottom: 12 },
  trackCardBody: { flexDirection: "row", alignItems: "center", gap: 8, padding: 14 },
  trackName: { fontSize: 15, fontWeight: "700", letterSpacing: -0.2 },
  trackMeta: { fontSize: 12, marginTop: 2 },
  trackRunnersRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 6 },
  trackRunnersText: { fontSize: 11, fontWeight: "500" },
  freeRunCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12,
  },
  freeRunIcon: {
    width: 40, height: 40, borderRadius: 20, borderWidth: 1,
    alignItems: "center", justifyContent: "center",
  },
  routeSummaryCard: {
    flexDirection: "row", alignItems: "center", gap: 10,
    borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 18,
  },
  routeChangeText: { fontSize: 12, fontWeight: "600" },

  // ── live: turn cue + friends ──
  turnCueBanner: {
    flexDirection: "row", alignItems: "center", gap: 10,
    marginHorizontal: 20, marginBottom: 8, padding: 12,
    borderRadius: 12, backgroundColor: "rgba(255,255,255,0.10)",
  },
  turnCueLabel: { fontSize: 13, fontWeight: "700", color: "#fff" },
  turnCueSub: { fontSize: 11, color: "rgba(255,255,255,0.55)", marginTop: 1 },
  friendRow: {
    flexDirection: "row", flexWrap: "wrap", gap: 6,
    marginHorizontal: 20, marginBottom: 8,
  },
  friendChip: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 20,
    paddingVertical: 5, paddingHorizontal: 10, maxWidth: 190,
  },
  friendAvatar: {
    width: 18, height: 18, borderRadius: 9, backgroundColor: "rgba(255,255,255,0.9)",
    alignItems: "center", justifyContent: "center",
  },
  friendAvatarText: { fontSize: 9, fontWeight: "700", color: "#000" },
  friendChipText: { fontSize: 11, fontWeight: "500", color: "rgba(255,255,255,0.85)" },

  // ── post-run waypoint strip ──
  waypointStripContent: { gap: 10, paddingRight: 4 },
  waypointCard: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  waypointKm: { fontSize: 11, fontWeight: "700", letterSpacing: 0.4 },
  waypointCue: { fontSize: 12, lineHeight: 16, minHeight: 32 },
  waypointStatsRow: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 2 },
  waypointStatVal: { fontSize: 13, fontWeight: "700" },
  waypointStatUnit: { fontSize: 10 },
  waypointDots: { flexDirection: "row", justifyContent: "center", gap: 5, marginTop: 10 },
  waypointDot: { width: 5, height: 5, borderRadius: 2.5 },
});
