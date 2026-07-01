import { Feather } from "@expo/vector-icons";
import * as Location from "expo-location";
import { Stack, router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Card, PrimaryButton, tapFeedback } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  RUN_KIND_META,
  fmtClock,
  fmtPace,
  paceToHr,
  runLoad,
  runPaces,
  simulatePace,
} from "@/lib/moveEngine";
import { RunKind } from "@/lib/types";
import {
  Coord,
  clearActiveRun,
  loadActiveRun,
  saveActiveRun,
} from "@/lib/activeSessionStore";

const KIND_ORDER: RunKind[] = ["recovery", "easy", "zone2", "long", "tempo", "intervall"];
const MAP_H = 140;
const MAP_W = 340;
const MAP_PAD = 18;

// Re-export Coord so haversineKm etc. can use it — same shape as store
function haversineKm(a: Coord, b: Coord): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const ha =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(ha), Math.sqrt(1 - ha));
}

function computeSvgPoints(pts: Coord[]): {
  polyline: string;
  firstX: number; firstY: number;
  lastX: number; lastY: number;
} | null {
  if (pts.length < 2) return null;
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const rLat = maxLat - minLat || 1e-4;
  const rLng = maxLng - minLng || 1e-4;
  const scale = Math.min((MAP_W - MAP_PAD * 2) / rLng, (MAP_H - MAP_PAD * 2) / rLat);
  const usedW = rLng * scale;
  const usedH = rLat * scale;
  const ox = MAP_PAD + (MAP_W - MAP_PAD * 2 - usedW) / 2;
  const oy = MAP_PAD + (MAP_H - MAP_PAD * 2 - usedH) / 2;
  const project = (p: Coord) => ({
    x: ox + (p.lng - minLng) * scale,
    y: oy + usedH - (p.lat - minLat) * scale,
  });
  const projected = pts.map(project);
  return {
    polyline: projected.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "),
    firstX: projected[0].x, firstY: projected[0].y,
    lastX: projected[projected.length - 1].x,
    lastY: projected[projected.length - 1].y,
  };
}

export default function RunPlayerScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { today, history, score, logRunSession } = useFoodLoop();
  const params = useLocalSearchParams<{ kind?: string }>();
  const recoverScore = score.pillars.recover.score;

  const initialKind: RunKind =
    params.kind && KIND_ORDER.includes(params.kind as RunKind) ? (params.kind as RunKind) : "easy";
  const [kind, setKind] = useState<RunKind>(initialKind);
  const paces = useMemo(() => runPaces(today, history), [today, history]);

  const [phase, setPhase] = useState<"ready" | "running" | "paused" | "finish">("ready");
  const [elapsed, setElapsed] = useState(0);
  const [distance, setDistance] = useState(0);
  const [pace, setPace] = useState(paces[initialKind]);
  const [splits, setSplits] = useState<number[]>([]);
  const lastSplitMark = useRef(0);

  const [rpe, setRpe] = useState(6);
  const [feeling, setFeeling] = useState(3);

  const [waypoints, setWaypoints] = useState<Coord[]>([]);
  const [gpsGranted, setGpsGranted] = useState<boolean | null>(null);
  const locSubRef = useRef<Location.LocationSubscription | null>(null);
  const gpsDistRef = useRef(0);
  const elapsedRef = useRef(0);

  // Resume prompt: null = not yet checked, false = no saved session, object = pending decision
  const [resumePrompt, setResumePrompt] = useState<{ savedAt: number } | null | false>(null);
  const mountChecked = useRef(false);

  // Throttle: only persist every 10 s during a run
  const lastPersistRef = useRef(0);

  // ── Check for a saved session on mount ──────────────────────────────────────
  useEffect(() => {
    if (mountChecked.current) return;
    mountChecked.current = true;
    loadActiveRun().then((saved) => {
      if (!saved) { setResumePrompt(false); return; }
      // Ignore stale sessions older than 24 h
      const ageH = (Date.now() - saved.savedAt) / 3_600_000;
      if (ageH > 24) { clearActiveRun(); setResumePrompt(false); return; }
      setResumePrompt({ savedAt: saved.savedAt });
    });
  }, []);

  const handleResume = () => {
    loadActiveRun().then((saved) => {
      if (!saved) { setResumePrompt(false); return; }
      setKind(saved.kind);
      setElapsed(saved.elapsed);
      elapsedRef.current = saved.elapsed;
      setDistance(saved.distance);
      gpsDistRef.current = saved.distance;
      setSplits(saved.splits);
      // lastSplitMark must be the absolute elapsed time at the last completed km —
      // i.e. the cumulative sum of all split durations recorded so far.
      lastSplitMark.current = saved.splits.reduce((a, b) => a + b, 0);
      setWaypoints(saved.waypoints);
      setPace(paces[saved.kind]);
      setPhase(saved.phase);
      setResumePrompt(false);
    });
  };

  const handleDiscard = () => {
    clearActiveRun();
    setResumePrompt(false);
  };

  // ── Persist active run every 10 s (and on pause) ─────────────────────────
  useEffect(() => {
    if (phase !== "running" && phase !== "paused") return;
    const now = Date.now();
    if (phase === "paused" || now - lastPersistRef.current >= 10_000) {
      lastPersistRef.current = now;
      saveActiveRun({
        kind,
        phase,
        elapsed,
        distance,
        splits,
        waypoints,
        savedAt: now,
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, elapsed]);

  // ── GPS permission ───────────────────────────────────────────────────────
  useEffect(() => {
    if (Platform.OS === "web") { setGpsGranted(false); return; }
    Location.requestForegroundPermissionsAsync()
      .then(({ status }) => setGpsGranted(status === "granted"))
      .catch(() => setGpsGranted(false));
  }, []);

  useEffect(() => { elapsedRef.current = elapsed; }, [elapsed]);

  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (phase === "running") {
      timer.current = setInterval(() => {
        setElapsed((prev) => {
          const next = prev + 1;
          const p = simulatePace(kind, next, paces);
          setPace(p);
          if (!gpsGranted) {
            setDistance((d) => {
              const nd = d + 1 / p;
              const prevKm = Math.floor(d);
              const newKm = Math.floor(nd);
              if (newKm > prevKm) {
                const splitTime = next - lastSplitMark.current;
                lastSplitMark.current = next;
                setSplits((s) => [...s, splitTime]);
              }
              return nd;
            });
          }
          return next;
        });
      }, 1000);
    }
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [phase, kind, paces, gpsGranted]);

  useEffect(() => {
    if (phase !== "running" || !gpsGranted || Platform.OS === "web") {
      locSubRef.current?.remove();
      locSubRef.current = null;
      return;
    }
    let cancelled = false;
    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 5, timeInterval: 3000 },
      (loc) => {
        const coord: Coord = { lat: loc.coords.latitude, lng: loc.coords.longitude };
        setWaypoints((prev) => {
          if (prev.length > 0) {
            const delta = haversineKm(prev[prev.length - 1], coord);
            gpsDistRef.current += delta;
            const prevKm = Math.floor(gpsDistRef.current - delta);
            const newKm = Math.floor(gpsDistRef.current);
            if (newKm > prevKm) {
              const splitTime = elapsedRef.current - lastSplitMark.current;
              lastSplitMark.current = elapsedRef.current;
              setSplits((s) => [...s, splitTime]);
            }
            setDistance(parseFloat(gpsDistRef.current.toFixed(3)));
          }
          return [...prev, coord];
        });
      },
    )
      .then((sub) => { if (cancelled) sub.remove(); else locSubRef.current = sub; })
      .catch(() => {});
    return () => {
      cancelled = true;
      locSubRef.current?.remove();
      locSubRef.current = null;
    };
  }, [phase, gpsGranted]);

  useEffect(() => {
    if (phase === "paused") {
      locSubRef.current?.remove();
      locSubRef.current = null;
    }
  }, [phase]);

  const hr = paceToHr(pace, paces, today.restingHR);
  const meta = RUN_KIND_META[kind];
  const gated = recoverScore < 60 && (kind === "tempo" || kind === "intervall");

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    locSubRef.current?.remove();
    locSubRef.current = null;
    setPhase("finish");
  };

  const save = (aborted?: boolean) => {
    clearActiveRun(); // session is done — drop the snapshot
    const distanceKm = Math.max(0, Number(distance.toFixed(2)));
    const durationMin = Math.max(1, Math.round(elapsed / 60));
    const avgPace = distanceKm > 0 ? Math.round(elapsed / distanceKm) : pace;
    logRunSession({
      kind,
      distanceKm,
      durationMin,
      avgPaceSecPerKm: avgPace,
      load: runLoad(kind, distanceKm),
      completed: !aborted,
      rpe,
      feeling,
      splits,
      abortedReason: aborted ? "Lauf vorzeitig beendet" : undefined,
    });
    router.back();
  };

  const bottomPad = (Platform.OS === "web" ? 40 : insets.bottom) + 24;

  // ── Resume prompt (loading) ──────────────────────────────────────────────
  if (resumePrompt === null) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, alignItems: "center", justifyContent: "center" }}>
        <Stack.Screen options={{ title: "Lauf" }} />
      </View>
    );
  }

  // ── Resume prompt (decision) ─────────────────────────────────────────────
  if (resumePrompt !== false) {
    const mins = Math.round((Date.now() - resumePrompt.savedAt) / 60_000);
    const ago = mins < 2 ? "gerade eben" : `vor ${mins} Minuten`;
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: 24, justifyContent: "center" }}>
        <Stack.Screen options={{ title: "Lauf fortsetzen?" }} />
        <View style={[styles.resumeCard, { backgroundColor: c.ink, borderRadius: c.radiusLg }]}>
          <Feather name="refresh-cw" size={28} color="#fff" />
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: "#fff", marginTop: 14 }}>
            Lauf fortsetzen?
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: "rgba(255,255,255,0.8)", marginTop: 8, lineHeight: 21 }}>
            Du hast {ago} einen Lauf unterbrochen. Möchtest du dort weitermachen?
          </Text>
        </View>
        <View style={{ height: 18 }} />
        <Pressable onPress={handleResume} style={[styles.bigBtn, { backgroundColor: c.ink }]}>
          <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" }}>Weiterlaufen</Text>
        </Pressable>
        <Pressable onPress={handleDiscard} style={{ alignItems: "center", paddingVertical: 16 }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 14, color: c.tertiary }}>Verwerfen & neu starten</Text>
        </Pressable>
      </View>
    );
  }

  // ── Ready ────────────────────────────────────────────────────────────────
  if (phase === "ready") {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <Stack.Screen options={{ title: "Lauf" }} />
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 80 }} showsVerticalScrollIndicator={false}>
          <Text style={[styles.title, { color: c.ink }]}>Lauf vorbereiten</Text>
          <Text style={[styles.sub, { color: c.secondary }]}>
            Wähle deinen Lauftyp — Zielpace kommt aus deiner geschätzten VO₂max.
          </Text>

          {Platform.OS !== "web" && (
            <View style={[styles.gpsHint, { borderColor: c.border, backgroundColor: c.surface }]}>
              <Feather
                name={gpsGranted === null ? "loader" : gpsGranted ? "map-pin" : "map"}
                size={13}
                color={gpsGranted ? c.ink : c.tertiary}
              />
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: gpsGranted ? c.ink : c.tertiary }}>
                {gpsGranted === null
                  ? "GPS-Berechtigung wird angefragt…"
                  : gpsGranted
                  ? "GPS aktiv — Route wird aufgezeichnet"
                  : "GPS nicht verfügbar — simulierter Modus"}
              </Text>
            </View>
          )}

          <View style={{ gap: 10, marginTop: 18 }}>
            {KIND_ORDER.map((k) => {
              const active = kind === k;
              const m = RUN_KIND_META[k];
              return (
                <Pressable
                  key={k}
                  onPress={() => { tapFeedback(); setKind(k); setPace(paces[k]); }}
                  style={[styles.kindRow, { backgroundColor: active ? c.ink : c.surface, borderColor: active ? c.ink : c.border, borderRadius: c.radius }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 15, color: active ? "#fff" : c.ink }}>{m.label}</Text>
                    <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: active ? "rgba(255,255,255,0.7)" : c.tertiary, marginTop: 2 }}>
                      {m.zone} · {m.purpose}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 14, color: active ? "#fff" : c.secondary }}>
                    {fmtPace(paces[k])}/km
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {gated ? (
            <View style={[styles.gate, { borderColor: c.borderStrong }]}>
              <Feather name="shield" size={15} color={c.ink} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.ink, flex: 1, lineHeight: 17 }}>
                Recovery {Math.round(recoverScore)}/100 — eine harte Einheit ist heute riskant. Erwäge Zone 2 oder Regeneration.
              </Text>
            </View>
          ) : null}

          <View style={{ height: 20 }} />
          <PrimaryButton
            label="Lauf starten"
            icon="play"
            onPress={() => {
              tapFeedback();
              gpsDistRef.current = 0;
              lastSplitMark.current = 0;
              setWaypoints([]);
              setSplits([]);
              setDistance(0);
              setElapsed(0);
              setPhase("running");
            }}
          />
        </ScrollView>
      </View>
    );
  }

  // ── Finish ───────────────────────────────────────────────────────────────
  if (phase === "finish") {
    const svgData = computeSvgPoints(waypoints);
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <Stack.Screen options={{ title: "Lauf beenden", headerBackVisible: false }} />
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 60 }} showsVerticalScrollIndicator={false}>
          <Text style={[styles.title, { color: c.ink }]}>Geschafft</Text>

          {svgData ? (
            <View style={[styles.map, { backgroundColor: c.surfaceSunken, borderColor: c.border, borderRadius: c.radiusLg, overflow: "hidden", marginBottom: 4 }]}>
              <Svg width={MAP_W} height={MAP_H}>
                <Polyline points={svgData.polyline} fill="none" stroke={c.ink} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
                <Circle cx={svgData.firstX} cy={svgData.firstY} r={4} fill={c.ink} opacity={0.35} />
                <Circle cx={svgData.lastX} cy={svgData.lastY} r={6} fill={c.ink} />
              </Svg>
            </View>
          ) : null}

          <Card style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap" }}>
            <Stat label="Distanz" value={`${distance.toFixed(2)} km`} c={c} />
            <Stat label="Zeit" value={fmtClock(elapsed)} c={c} />
            <Stat label="Ø Pace" value={`${fmtPace(distance > 0 ? elapsed / distance : pace)}/km`} c={c} />
            <Stat label={gpsGranted ? "GPS" : "Typ"} value={gpsGranted ? "Aktiv" : meta.short} c={c} />
          </Card>

          <Text style={[styles.label, { color: c.ink }]}>Anstrengung (RPE)</Text>
          <Scale n={10} value={rpe} onChange={setRpe} c={c} />
          <Text style={[styles.label, { color: c.ink }]}>Wie hat es sich angefühlt?</Text>
          <Scale n={5} value={feeling} onChange={setFeeling} c={c} />

          <View style={{ height: 22 }} />
          <PrimaryButton label="Lauf speichern" icon="check-circle" onPress={() => save(false)} />
          <Pressable onPress={() => save(true)} style={{ alignItems: "center", paddingVertical: 16 }}>
            <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary }}>Als abgebrochen speichern</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  // ── Active run (running / paused) ────────────────────────────────────────
  const svgLive = computeSvgPoints(waypoints);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen options={{ title: meta.label, headerBackVisible: false }} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: bottomPad }} showsVerticalScrollIndicator={false}>

        <View style={[styles.map, { backgroundColor: c.surfaceSunken, borderColor: c.border, borderRadius: c.radiusLg, overflow: "hidden" }]}>
          {svgLive ? (
            <Svg width={MAP_W} height={MAP_H}>
              <Polyline
                points={svgLive.polyline}
                fill="none"
                stroke={c.ink}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <Circle cx={svgLive.firstX} cy={svgLive.firstY} r={4} fill={c.ink} opacity={0.35} />
              <Circle cx={svgLive.lastX} cy={svgLive.lastY} r={6} fill={c.ink} />
            </Svg>
          ) : (
            <View style={{ alignItems: "center", justifyContent: "center", flex: 1 }}>
              <Feather name="map-pin" size={24} color={c.tertiary} />
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.tertiary, marginTop: 6 }}>
                {gpsGranted ? "GPS-Signal wird gesucht…" : "Simulierter Modus · kein GPS"}
              </Text>
            </View>
          )}
        </View>

        <Text style={[styles.bigClock, { color: c.ink }]}>{fmtClock(elapsed)}</Text>
        <Text style={{ textAlign: "center", fontFamily: "Inter_500Medium", fontSize: 13, color: c.tertiary, marginTop: -2 }}>
          {meta.label} · Ziel {fmtPace(paces[kind])}/km{gpsGranted ? " · GPS ●" : ""}
        </Text>

        <Card style={{ marginTop: 20, flexDirection: "row", flexWrap: "wrap" }}>
          <Stat label="Distanz" value={`${distance.toFixed(2)} km`} c={c} />
          <Stat label="Pace" value={`${fmtPace(pace)}/km`} c={c} />
          <Stat label="HF" value={`${hr.bpm} bpm`} c={c} />
          <Stat label="Zone" value={hr.label} c={c} />
        </Card>

        {splits.length ? (
          <Card style={{ marginTop: 14 }}>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.ink, marginBottom: 10 }}>Splits</Text>
            <View style={{ gap: 6 }}>
              {splits.map((s, i) => (
                <View key={i} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 13, color: c.secondary }}>km {i + 1}</Text>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 13, color: c.ink, fontVariant: ["tabular-nums"] }}>
                    {fmtPace(s)}/km
                  </Text>
                </View>
              ))}
            </View>
          </Card>
        ) : null}

        <View style={{ flexDirection: "row", gap: 12, marginTop: 22 }}>
          <Pressable
            onPress={() => { tapFeedback(); setPhase((p) => (p === "running" ? "paused" : "running")); }}
            style={[styles.ctrl, { borderColor: c.borderStrong, backgroundColor: c.surface }]}
          >
            <Feather name={phase === "running" ? "pause" : "play"} size={20} color={c.ink} />
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.ink }}>
              {phase === "running" ? "Pause" : "Weiter"}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => { tapFeedback(); stop(); }}
            style={[styles.ctrl, { backgroundColor: c.ink, borderColor: c.ink }]}
          >
            <Feather name="square" size={18} color="#fff" />
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>Stopp</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

function Stat({ label, value, c }: { label: string; value: string; c: ReturnType<typeof useColors> }) {
  return (
    <View style={{ width: "50%", paddingVertical: 8 }}>
      <Text style={{ fontFamily: "Inter_500Medium", fontSize: 11, color: c.tertiary, textTransform: "uppercase", letterSpacing: 0.5 }}>{label}</Text>
      <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, letterSpacing: -0.5, marginTop: 3, fontVariant: ["tabular-nums"] }}>{value}</Text>
    </View>
  );
}

function Scale({ n, value, onChange, c }: { n: number; value: number; onChange: (v: number) => void; c: ReturnType<typeof useColors> }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
      {Array.from({ length: n }, (_, i) => i + 1).map((v) => {
        const active = value === v;
        return (
          <Pressable
            key={v}
            onPress={() => { tapFeedback(); onChange(v); }}
            style={[styles.scaleChip, { backgroundColor: active ? c.ink : c.surface, borderColor: active ? c.ink : c.border }]}
          >
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 15, color: active ? "#fff" : c.secondary, fontVariant: ["tabular-nums"] }}>{v}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: "Inter_700Bold", fontSize: 28, letterSpacing: -0.5 },
  sub: { fontFamily: "Inter_400Regular", fontSize: 14, marginTop: 6, lineHeight: 20 },
  label: { fontFamily: "Inter_600SemiBold", fontSize: 14, marginTop: 22 },
  gpsHint: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, marginTop: 14 },
  kindRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 16, borderWidth: StyleSheet.hairlineWidth },
  gate: { flexDirection: "row", gap: 8, alignItems: "flex-start", borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 16 },
  map: { height: MAP_H, borderWidth: StyleSheet.hairlineWidth },
  bigClock: { fontFamily: "Inter_700Bold", fontSize: 64, textAlign: "center", letterSpacing: -2, marginTop: 24, fontVariant: ["tabular-nums"] },
  ctrl: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 16, borderRadius: 16, borderWidth: 1 },
  scaleChip: { width: 44, height: 44, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, alignItems: "center", justifyContent: "center" },
  resumeCard: { padding: 22 },
  bigBtn: { alignItems: "center", paddingVertical: 18, borderRadius: 16 },
});
