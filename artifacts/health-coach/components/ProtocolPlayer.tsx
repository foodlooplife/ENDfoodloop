// FoodLoop guided protocol player.
//
// Runs a Protocol as a guided session: a deterministic countdown timer plus a
// breathing pacer for breathwork/meditation protocols (those whose effect sets
// `breathworkDone`). When the session finishes — either the timer reaches zero
// or the user taps "Abschließen" — it calls `onComplete(protocol)`, which the
// caller routes into `completeProtocol`. From there the single deterministic
// feedback loop folds the protocol's effect into today's score inputs and the
// completion shows up in the pillar History. Strictly monochrome, no hues.

import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { tapFeedback } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import { MIND_ACCENT } from "@/constants/mindAccent";
import { protocolEffectText } from "@/lib/breathworkSession";
import { Protocol } from "@/lib/types";

const INHALE = 1.0;
const EXHALE = 0.6;

type Phase = { label: string; secs: number; scale: number };

/** Deterministic breathing cadence for breathwork/meditation protocols. */
function breathPattern(p: Protocol): Phase[] | null {
  const isBreath = !!p.effect.breathworkDone || p.goalTags.includes("atmung");
  if (!isBreath) return null;
  switch (p.id) {
    case "pr-box-breathing":
      return [
        { label: "Einatmen", secs: 4, scale: INHALE },
        { label: "Halten", secs: 4, scale: INHALE },
        { label: "Ausatmen", secs: 4, scale: EXHALE },
        { label: "Halten", secs: 4, scale: EXHALE },
      ];
    case "pr-coherence":
      return [
        { label: "Einatmen", secs: 5, scale: INHALE },
        { label: "Ausatmen", secs: 5, scale: EXHALE },
      ];
    case "pr-wind-down":
      return [
        { label: "Einatmen", secs: 4, scale: INHALE },
        { label: "Halten", secs: 7, scale: INHALE },
        { label: "Ausatmen", secs: 8, scale: EXHALE },
      ];
    default:
      return [
        { label: "Einatmen", secs: 4, scale: INHALE },
        { label: "Ausatmen", secs: 6, scale: EXHALE },
      ];
  }
}

type Cycle = { idx: number; label: string; left: number; scale: number; secs: number };

/** Pure: which breathing phase are we in at `elapsed` seconds. Deterministic. */
function cycleAt(phases: Phase[], elapsed: number): Cycle {
  const cycleLen = phases.reduce((s, p) => s + p.secs, 0);
  let pos = ((elapsed % cycleLen) + cycleLen) % cycleLen;
  for (let i = 0; i < phases.length; i++) {
    if (pos < phases[i].secs) {
      return {
        idx: i,
        label: phases[i].label,
        left: Math.ceil(phases[i].secs - pos),
        scale: phases[i].scale,
        secs: phases[i].secs,
      };
    }
    pos -= phases[i].secs;
  }
  const f = phases[0];
  return { idx: 0, label: f.label, left: f.secs, scale: f.scale, secs: f.secs };
}

function fmtClock(totalSec: number) {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function ProtocolPlayer({
  protocol,
  onClose,
  onComplete,
}: {
  protocol: Protocol | null;
  onClose: () => void;
  onComplete: (p: Protocol) => void;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const phases = useMemo(() => (protocol ? breathPattern(protocol) : null), [protocol]);
  const total = protocol ? protocol.durationMin * 60 : 0;

  const [remaining, setRemaining] = useState(0);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [doneElapsedSec, setDoneElapsedSec] = useState(0);
  const scale = useSharedValue(EXHALE);
  const lastIdx = useRef(-1);
  const completedRef = useRef(false);

  // (Re)initialise whenever a new protocol is opened.
  useEffect(() => {
    if (!protocol) return;
    completedRef.current = false;
    lastIdx.current = -1;
    setRemaining(protocol.durationMin * 60);
    setRunning(true);
    setDone(false);
    setDoneElapsedSec(0);
    scale.value = phases ? EXHALE : 0.82;
  }, [protocol, phases, scale]);

  // 1-second tick.
  useEffect(() => {
    if (!protocol || !running) return;
    const id = setInterval(() => {
      setRemaining((r) => Math.max(0, r - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [protocol, running]);

  const elapsed = total - remaining;
  const cyc = phases ? cycleAt(phases, elapsed) : null;

  // Drive the breathing orb: animate toward the current phase's target over the
  // phase duration. For non-breath protocols, a calm continuous pulse.
  useEffect(() => {
    if (!protocol) return;
    // Reduced motion: hold a calm static orb (no breathing pulse / scaling).
    if (reduce) {
      cancelAnimation(scale);
      scale.value = phases ? (cyc?.scale ?? EXHALE) : 0.88;
      return;
    }
    if (!phases) {
      scale.value = withRepeat(
        withTiming(0.92, { duration: 2600, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      );
      return;
    }
    if (cyc && cyc.idx !== lastIdx.current) {
      lastIdx.current = cyc.idx;
      cancelAnimation(scale);
      scale.value = withTiming(cyc.scale, {
        duration: Math.max(1, cyc.secs) * 1000,
        easing: Easing.inOut(Easing.quad),
      });
    }
  }, [protocol, phases, cyc, scale, reduce]);

  const complete = React.useCallback(() => {
    if (!protocol || completedRef.current) return;
    completedRef.current = true;
    cancelAnimation(scale);
    setRunning(false);
    setDoneElapsedSec(total - remaining);
    setDone(true);
    tapFeedback();
    onComplete(protocol);
  }, [protocol, scale, onComplete, total, remaining]);

  // Auto-complete when the timer runs out.
  useEffect(() => {
    if (protocol && running && remaining === 0) complete();
  }, [protocol, running, remaining, complete]);

  const orbStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  if (!protocol) return null;

  const breathing = !!phases;
  // Sanctioned color exception: Mind sessions render on the pastel palette
  // ("Currently Playing" cover + progress bar) instead of the monochrome orb
  // every other pillar uses.
  const m = protocol.pillar === "mind";
  const ink = m ? MIND_ACCENT.ink : c.ink;
  const secondary = m ? MIND_ACCENT.secondary : c.secondary;
  const tertiary = m ? MIND_ACCENT.tertiary : c.tertiary;
  const surface = m ? MIND_ACCENT.surface : c.surface;
  const border = m ? MIND_ACCENT.border : c.border;
  const borderStrong = m ? MIND_ACCENT.borderStrong : c.borderStrong;
  const pct = total > 0 ? Math.max(0, Math.min(1, elapsed / total)) : 0;

  if (done) {
    const doneMin = Math.max(1, Math.round(doneElapsedSec / 60));
    const effectText = protocolEffectText(protocol);
    return (
      <Modal
        visible={!!protocol}
        animationType="slide"
        onRequestClose={onClose}
        presentationStyle="fullScreen"
      >
        <View style={[styles.root, { backgroundColor: m ? MIND_ACCENT.surface : c.background }]}>
          <View style={styles.doneWrap}>
            <View
              style={[
                styles.doneIconCircle,
                { borderColor: borderStrong, backgroundColor: surface },
              ]}
            >
              <Feather name="check-circle" size={32} color={ink} />
            </View>
            <Text style={[styles.eyebrow, { color: tertiary, marginTop: 18 }]}>GESCHAFFT</Text>
            <Text style={[styles.title, { color: ink }]}>{protocol.title}</Text>
            <Text style={[styles.summary, { color: secondary }]}>
              {doneMin} {doneMin === 1 ? "Minute" : "Minuten"} absolviert
            </Text>
            <View
              style={[
                styles.doneEffectCard,
                { backgroundColor: surface, borderColor: border, borderRadius: c.radiusLg },
              ]}
            >
              <Text style={[styles.doneEffectText, { color: ink }]}>{effectText}</Text>
            </View>
            <Pressable
              onPress={() => {
                tapFeedback();
                onClose();
              }}
              style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
            >
              <View
                style={[
                  styles.ctrlBtn,
                  styles.ctrlPrimary,
                  { backgroundColor: c.ink, borderColor: c.ink },
                ]}
              >
                <Text style={[styles.ctrlText, { color: "#fff" }]}>Fertig</Text>
              </View>
            </Pressable>
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <Modal
      visible={!!protocol}
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen"
    >
      <View style={[styles.root, { backgroundColor: m ? MIND_ACCENT.surface : c.background }]}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => {
              tapFeedback();
              onClose();
            }}
            hitSlop={10}
            style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Protokoll schließen"
          >
            <Feather name="x" size={22} color={ink} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={{ padding: 24, paddingBottom: 40, alignItems: "center" }}
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.eyebrow, { color: tertiary }]}>
            {m ? "CURRENTLY PLAYING" : breathing ? "ATEM-SITZUNG" : "GEFÜHRTE SITZUNG"}
          </Text>
          <Text style={[styles.title, { color: ink }]}>{protocol.title}</Text>
          <Text style={[styles.summary, { color: secondary }]}>{protocol.summary}</Text>

          {m ? (
            <View style={styles.mindCoverWrap}>
              <LinearGradient colors={MIND_ACCENT.coverGradient} style={styles.mindCover}>
                <View pointerEvents="none" style={{ alignItems: "center" }}>
                  {breathing && cyc ? (
                    <>
                      <Text style={styles.mindPhase}>{cyc.label}</Text>
                      <Text style={styles.mindPhaseCount}>{cyc.left}</Text>
                    </>
                  ) : (
                    <Feather name={running ? "activity" : "moon"} size={40} color="#fff" />
                  )}
                </View>
              </LinearGradient>

              <View style={styles.mindProgressRow}>
                <Text style={[styles.mindClock, { color: tertiary }]}>{fmtClock(elapsed)}</Text>
                <View style={[styles.mindTrack, { backgroundColor: MIND_ACCENT.progressTrack }]}>
                  <LinearGradient
                    colors={MIND_ACCENT.buttonGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.mindFill, { width: `${pct * 100}%` }]}
                  />
                </View>
                <Text style={[styles.mindClock, { color: tertiary }]}>{fmtClock(total)}</Text>
              </View>

              <Pressable
                onPress={() => {
                  tapFeedback();
                  setRunning((r) => !r);
                }}
                style={({ pressed }) => [styles.mindPlayWrap, { opacity: pressed ? 0.85 : 1 }]}
              >
                <LinearGradient colors={MIND_ACCENT.buttonGradient} style={styles.mindPlayBtn}>
                  <Feather name={running ? "pause" : "play"} size={22} color="#fff" />
                </LinearGradient>
              </Pressable>
            </View>
          ) : (
            <View style={styles.orbWrap}>
              <Animated.View
                style={[
                  styles.orb,
                  orbStyle,
                  { backgroundColor: c.ink, borderColor: c.borderStrong },
                ]}
              />
              <View style={styles.orbCenter} pointerEvents="none">
                <Text style={[styles.clock, { color: c.ink }]}>{fmtClock(remaining)}</Text>
                {breathing && cyc ? (
                  <>
                    <Text style={[styles.phase, { color: c.secondary }]}>{cyc.label}</Text>
                    <Text style={[styles.phaseCount, { color: c.tertiary }]}>{cyc.left}</Text>
                  </>
                ) : (
                  <Text style={[styles.phase, { color: c.secondary }]}>
                    {running ? "Läuft" : "Pausiert"}
                  </Text>
                )}
              </View>
            </View>
          )}

          <View style={styles.controls}>
            {!m && (
              <Pressable
                onPress={() => {
                  tapFeedback();
                  setRunning((r) => !r);
                }}
                style={({ pressed }) => [
                  styles.ctrlBtn,
                  { borderColor: c.borderStrong, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Feather name={running ? "pause" : "play"} size={16} color={c.ink} />
                <Text style={[styles.ctrlText, { color: c.ink }]}>
                  {running ? "Pause" : "Weiter"}
                </Text>
              </Pressable>
            )}
            {m ? (
              <Pressable
                onPress={complete}
                style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
              >
                <LinearGradient colors={MIND_ACCENT.buttonGradient} style={[styles.ctrlBtn, styles.ctrlPrimary]}>
                  <Feather name="check" size={16} color="#fff" />
                  <Text style={[styles.ctrlText, { color: "#fff" }]}>Abschließen</Text>
                </LinearGradient>
              </Pressable>
            ) : (
              <Pressable
                onPress={complete}
                style={({ pressed }) => [
                  styles.ctrlBtn,
                  styles.ctrlPrimary,
                  { backgroundColor: c.ink, borderColor: c.ink, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Feather name="check" size={16} color="#fff" />
                <Text style={[styles.ctrlText, { color: "#fff" }]}>Abschließen</Text>
              </Pressable>
            )}
          </View>

          <View style={[styles.card, { backgroundColor: surface, borderColor: border, borderRadius: c.radiusLg }]}>
            <Text style={[styles.cardLabel, { color: tertiary }]}>ABLAUF</Text>
            {protocol.steps.map((s, i) => (
              <View key={i} style={styles.stepRow}>
                <View style={[styles.stepNum, { borderColor: borderStrong }]}>
                  <Text style={[styles.stepNumText, { color: ink }]}>{i + 1}</Text>
                </View>
                <Text style={[styles.stepText, { color: secondary }]}>{s}</Text>
              </View>
            ))}
          </View>

          {protocol.safetyNotes.length ? (
            <View style={[styles.card, { backgroundColor: surface, borderColor: border, borderRadius: c.radiusLg }]}>
              <Text style={[styles.cardLabel, { color: tertiary }]}>HINWEISE</Text>
              {protocol.safetyNotes.map((s, i) => (
                <View key={i} style={styles.stepRow}>
                  <Feather name="alert-circle" size={14} color={tertiary} style={{ marginTop: 2 }} />
                  <Text style={[styles.stepText, { color: secondary }]}>{s}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <Text style={[styles.footer, { color: tertiary }]}>
            Der Effekt dieses Protokolls fließt nach dem Abschließen in den heutigen Score.
          </Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  doneWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  doneIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  doneEffectCard: {
    width: "100%",
    maxWidth: 340,
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 24,
  },
  doneEffectText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  mindCoverWrap: {
    width: "100%",
    alignItems: "center",
    marginTop: 28,
  },
  mindCover: {
    width: 220,
    height: 220,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  mindPhase: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    color: "#fff",
  },
  mindPhaseCount: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: "rgba(255,255,255,0.85)",
    marginTop: 4,
  },
  mindProgressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    width: "100%",
    maxWidth: 320,
    marginTop: 20,
  },
  mindClock: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  mindTrack: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    overflow: "hidden",
  },
  mindFill: {
    height: 5,
    borderRadius: 3,
  },
  mindPlayWrap: {
    borderRadius: 999,
    marginTop: 22,
  },
  mindPlayBtn: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtn: { padding: 6 },
  eyebrow: {
    fontFamily: "Inter_700Bold",
    fontSize: 11,
    letterSpacing: 1.5,
    marginTop: 8,
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 26,
    letterSpacing: -0.6,
    marginTop: 8,
    textAlign: "center",
  },
  summary: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
    textAlign: "center",
    maxWidth: 320,
  },
  orbWrap: {
    width: 260,
    height: 260,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 28,
    marginBottom: 8,
  },
  orb: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: StyleSheet.hairlineWidth,
    opacity: 0.07,
  },
  orbCenter: { alignItems: "center", justifyContent: "center" },
  clock: {
    fontFamily: "Inter_700Bold",
    fontSize: 46,
    letterSpacing: -1.5,
  },
  phase: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    marginTop: 4,
  },
  phaseCount: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    marginTop: 2,
  },
  controls: {
    flexDirection: "row",
    gap: 12,
    marginTop: 20,
  },
  ctrlBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  ctrlPrimary: {},
  ctrlText: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  card: {
    width: "100%",
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 18,
  },
  cardLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 11,
    letterSpacing: 1.2,
    marginBottom: 12,
  },
  stepRow: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
    marginBottom: 12,
  },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumText: { fontFamily: "Inter_700Bold", fontSize: 12 },
  stepText: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
  },
  footer: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 20,
    maxWidth: 300,
  },
});
