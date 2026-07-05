import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { Stack, router, useLocalSearchParams } from "expo-router";
import * as Speech from "expo-speech";
import React, { useEffect, useState } from "react";
import { donateSiriActivity } from "@/lib/siriIntents";
import { Alert, Platform, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { tapFeedback } from "@/components/ui";
import { PostProtocolUpgradeSheet } from "@/components/PostProtocolUpgradeSheet";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { usePaywallTriggers } from "@/hooks/usePaywallTriggers";
import { MIND_ACCENT } from "@/constants/mindAccent";
import { BREATHWORK_PATTERNS, breathDurationPresets } from "@/lib/pillarEngines";
import {
  CLOSE_DIALOG_BUTTONS,
  applyCloseAction,
  breathworkCompletionPayload,
  claimSave,
  feelingFromFeedback,
  closeDialogCopy,
  doneSummary,
  shouldConfirmClose,
  type BreathStage,
} from "@/lib/breathworkSession";

type Stage = BreathStage;
type Prog = { phaseIdx: number; secLeft: number; cycle: number };

const FEEDBACK = [
  { v: 2, label: "Ruhiger" },
  { v: 1, label: "Etwas ruhiger" },
  { v: 0, label: "Gleich" },
  { v: -1, label: "Unruhiger" },
];

export default function BreathworkScreen() {
  const c = useColors();
  const reduce = useReducedMotion();
  const {
    completeProtocol,
    breathworkHapticsEnabled,
    setBreathworkHapticsEnabled,
    breathworkAudioEnabled,
    setBreathworkAudioEnabled,
  } = useFoodLoop();
  const params = useLocalSearchParams<{ pattern?: string }>();
  const { shouldShowPaywallTrigger, markPaywallShown, markPaywallDismissed } = usePaywallTriggers();
  const [showUpgradeSheet, setShowUpgradeSheet] = useState(false);

  const [patternId, setPatternId] = useState<"box" | "478">(
    params.pattern === "478" ? "478" : "box",
  );
  const pattern = BREATHWORK_PATTERNS[patternId];
  const presets = breathDurationPresets(pattern);

  const [stage, setStage] = useState<Stage>("setup");
  const [presetIdx, setPresetIdx] = useState(1);
  const targetCycles = presets[Math.min(presetIdx, presets.length - 1)].cycles;

  // Donate to Siri so it can proactively suggest this shortcut.
  useEffect(() => { void donateSiriActivity("StartBreathwork"); }, []);

  const [running, setRunning] = useState(false);
  const [prog, setProg] = useState<Prog>({
    phaseIdx: 0,
    secLeft: pattern.phases[0].seconds,
    cycle: 0,
  });
  const [feedback, setFeedback] = useState<number | null>(null);

  const scale = useSharedValue(0.55);
  const glow = useSharedValue(0.35);

  const phase = pattern.phases[prog.phaseIdx];

  // Per-second progression loop (functional updates avoid stale closures).
  useEffect(() => {
    if (stage !== "running" || !running) return;
    const id = setInterval(() => {
      setProg((p) => {
        if (p.secLeft > 1) return { ...p, secLeft: p.secLeft - 1 };
        const nextIdx = (p.phaseIdx + 1) % pattern.phases.length;
        const wrapped = nextIdx === 0;
        const nextCycle = wrapped ? p.cycle + 1 : p.cycle;
        if (wrapped && nextCycle >= targetCycles) {
          return { ...p, cycle: nextCycle, secLeft: 0 };
        }
        return {
          phaseIdx: nextIdx,
          secLeft: pattern.phases[nextIdx].seconds,
          cycle: nextCycle,
        };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [stage, running, pattern, targetCycles]);

  // Detect completion.
  useEffect(() => {
    if (stage === "running" && prog.cycle >= targetCycles) {
      setRunning(false);
      setStage("done");
      tapFeedback();
    }
  }, [stage, prog.cycle, targetCycles]);

  // Drive the breathing circle whenever the phase changes.
  useEffect(() => {
    if (stage !== "running" || !running) return;
    const ph = pattern.phases[prog.phaseIdx];
    const glowTarget = ph.key === "in" || ph.key === "hold" ? 0.85 : 0.3;
    // Reduced motion: snap to each phase's target without the scaling breath.
    if (reduce) {
      scale.value = ph.scaleTo;
      glow.value = glowTarget;
      return;
    }
    scale.value = withTiming(ph.scaleTo, {
      duration: ph.seconds * 1000,
      easing: Easing.inOut(Easing.ease),
    });
    glow.value = withTiming(glowTarget, {
      duration: ph.seconds * 1000,
    });
  }, [prog.phaseIdx, running, stage, reduce]);

  const circleStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));

  // Phase-synchronous haptics + spoken cues so the user can close their eyes
  // instead of watching the screen. Independent of `reduce` (these are sense
  // cues, not motion) — only gated by the two settings toggles + running state.
  useEffect(() => {
    if (stage !== "running" || !running) return;
    const ph = pattern.phases[prog.phaseIdx];

    if (breathworkHapticsEnabled && Platform.OS !== "web") {
      const style =
        ph.key === "in" || ph.key === "out"
          ? Haptics.ImpactFeedbackStyle.Light
          : null;
      if (style) {
        Haptics.impactAsync(style).catch(() => {});
      } else {
        Haptics.selectionAsync().catch(() => {});
      }
    }

    if (breathworkAudioEnabled && Platform.OS !== "web") {
      Speech.stop();
      Speech.speak(ph.label, { language: "de-DE", volume: 0.35, rate: 0.95 });
    }
  }, [prog.phaseIdx, running, stage, breathworkHapticsEnabled, breathworkAudioEnabled, pattern]);

  // Stop any in-flight speech the moment the session pauses, ends, or the
  // screen is left — never let a cue keep talking after the user leaves.
  useEffect(() => {
    if (stage === "running" && running) return;
    if (Platform.OS !== "web") Speech.stop();
  }, [stage, running]);

  useEffect(() => {
    return () => {
      if (Platform.OS !== "web") Speech.stop();
    };
  }, []);

  const start = () => {
    tapFeedback();
    setProg({ phaseIdx: 0, secLeft: pattern.phases[0].seconds, cycle: 0 });
    scale.value = 0.55;
    setRunning(true);
    setStage("running");
  };

  const finishEarly = () => {
    tapFeedback();
    setRunning(false);
    setStage("done");
  };

  const savedRef = React.useRef(false);
  const save = () => {
    tapFeedback();
    // Guard: a double-tap on "Speichern" must never track the session twice.
    if (!claimSave(savedRef)) return;
    completeProtocol(
      breathworkCompletionPayload(patternId, pattern, feelingFromFeedback(feedback)),
    );
    if (shouldShowPaywallTrigger("protocol_complete")) {
      markPaywallShown("protocol_complete");
      setShowUpgradeSheet(true);
    } else {
      router.back();
    }
  };

  const onClosePress = () => {
    tapFeedback();
    // Only a running session needs a confirmation; setup/done close directly.
    if (!shouldConfirmClose(stage)) {
      router.back();
      return;
    }
    // Pause the session while the user decides.
    setRunning(false);
    const copy = closeDialogCopy(prog.cycle);
    Alert.alert(
      copy.title,
      copy.message,
      CLOSE_DIALOG_BUTTONS.map((b) => ({
        text: b.text,
        style: b.style,
        onPress: () =>
          applyCloseAction(b.action, {
            resume: () => setRunning(true),
            back: () => router.back(),
            finishEarly,
          }),
      })),
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: "Atem-Player",
          headerRight: () => (
            <Pressable
              onPress={onClosePress}
              hitSlop={10}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, padding: 8 })}
              accessibilityLabel="Atem-Player schließen"
            >
              <Feather name="x" size={22} color={c.ink} />
            </Pressable>
          ),
        }}
      />
      <PostProtocolUpgradeSheet
        visible={showUpgradeSheet}
        pillarLabel="Atemübungs"
        onClose={() => router.back()}
        onDismiss={() => markPaywallDismissed("protocol_complete")}
      />
      <View style={[styles.root, { backgroundColor: MIND_ACCENT.surface }]}>
        {stage === "setup" && (
          <View style={{ flex: 1 }}>
            <View style={styles.segRow}>
              {(["box", "478"] as const).map((id) => {
                const active = id === patternId;
                return (
                  <Pressable
                    key={id}
                    onPress={() => {
                      tapFeedback();
                      setPatternId(id);
                      setPresetIdx(1);
                    }}
                    style={{ flex: 1 }}
                  >
                    {active ? (
                      <LinearGradient
                        colors={MIND_ACCENT.buttonGradient}
                        style={[styles.seg, { borderColor: "transparent" }]}
                      >
                        <Text style={[styles.segText, { color: "#fff" }]}>
                          {BREATHWORK_PATTERNS[id].name}
                        </Text>
                      </LinearGradient>
                    ) : (
                      <View
                        style={[
                          styles.seg,
                          { backgroundColor: MIND_ACCENT.surface, borderColor: MIND_ACCENT.border },
                        ]}
                      >
                        <Text style={[styles.segText, { color: MIND_ACCENT.secondary }]}>
                          {BREATHWORK_PATTERNS[id].name}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>

            <LinearGradient
              colors={MIND_ACCENT.heroGradient}
              style={[styles.infoCard, { borderRadius: c.radiusLg }]}
            >
              <Text style={[styles.bigTitle, { color: MIND_ACCENT.ink }]}>{pattern.name}</Text>
              <Text style={[styles.subtitle, { color: MIND_ACCENT.secondary }]}>{pattern.subtitle}</Text>
              <Text style={[styles.body, { color: MIND_ACCENT.secondary }]}>{pattern.description}</Text>
            </LinearGradient>

            <Text style={[styles.label, { color: MIND_ACCENT.tertiary }]}>Dauer</Text>
            <View style={styles.segRow}>
              {presets.map((p, i) => {
                const active = i === presetIdx;
                return (
                  <Pressable
                    key={p.label}
                    onPress={() => {
                      tapFeedback();
                      setPresetIdx(i);
                    }}
                    style={{ flex: 1 }}
                  >
                    {active ? (
                      <LinearGradient
                        colors={MIND_ACCENT.buttonGradient}
                        style={[styles.seg, { borderColor: "transparent" }]}
                      >
                        <Text style={[styles.segText, { color: "#fff" }]}>{p.label}</Text>
                        <Text style={[styles.segSub, { color: "rgba(255,255,255,0.75)" }]}>
                          {p.cycles} Runden
                        </Text>
                      </LinearGradient>
                    ) : (
                      <View
                        style={[
                          styles.seg,
                          { backgroundColor: MIND_ACCENT.surface, borderColor: MIND_ACCENT.border },
                        ]}
                      >
                        <Text style={[styles.segText, { color: MIND_ACCENT.secondary }]}>
                          {p.label}
                        </Text>
                        <Text style={[styles.segSub, { color: MIND_ACCENT.tertiary }]}>
                          {p.cycles} Runden
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { color: MIND_ACCENT.tertiary, marginTop: 4 }]}>
              Führung
            </Text>
            <View
              style={[
                styles.toggleCard,
                { backgroundColor: MIND_ACCENT.surface, borderColor: MIND_ACCENT.border },
              ]}
            >
              <View style={styles.toggleRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={[styles.toggleTitle, { color: MIND_ACCENT.ink }]}>Haptik</Text>
                  <Text style={[styles.toggleSub, { color: MIND_ACCENT.secondary }]}>
                    Leichter Impuls bei jedem Phasenwechsel
                  </Text>
                </View>
                <Switch
                  testID="toggle-breathwork-haptics"
                  value={breathworkHapticsEnabled}
                  onValueChange={(v) => {
                    tapFeedback();
                    setBreathworkHapticsEnabled(v);
                  }}
                  trackColor={{ true: MIND_ACCENT.ink, false: MIND_ACCENT.border }}
                  thumbColor="#fff"
                />
              </View>
              <View style={[styles.toggleDivider, { backgroundColor: MIND_ACCENT.border }]} />
              <View style={styles.toggleRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={[styles.toggleTitle, { color: MIND_ACCENT.ink }]}>Ton</Text>
                  <Text style={[styles.toggleSub, { color: MIND_ACCENT.secondary }]}>
                    Leise Ansage „Einatmen / Halten / Ausatmen"
                  </Text>
                </View>
                <Switch
                  testID="toggle-breathwork-audio"
                  value={breathworkAudioEnabled}
                  onValueChange={(v) => {
                    tapFeedback();
                    setBreathworkAudioEnabled(v);
                  }}
                  trackColor={{ true: MIND_ACCENT.ink, false: MIND_ACCENT.border }}
                  thumbColor="#fff"
                />
              </View>
            </View>

            <View style={{ flex: 1 }} />
            <Pressable onPress={start}>
              <LinearGradient colors={MIND_ACCENT.buttonGradient} style={styles.primaryBtn}>
                <Feather name="play" size={18} color="#fff" />
                <Text style={[styles.primaryBtnText, { color: "#fff" }]}>Starten</Text>
              </LinearGradient>
            </Pressable>
          </View>
        )}

        {stage === "running" && (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <Text style={[styles.cycleLabel, { color: MIND_ACCENT.tertiary }]}>
              Runde {Math.min(prog.cycle + 1, targetCycles)} / {targetCycles}
            </Text>
            <View style={styles.orbWrap}>
              <Animated.View
                style={[styles.glow, glowStyle, { backgroundColor: MIND_ACCENT.glow }]}
              />
              <Animated.View style={[styles.orb, circleStyle]}>
                <LinearGradient colors={MIND_ACCENT.coverGradient} style={styles.orbFill}>
                  <Text style={styles.phaseLabel}>{phase.label}</Text>
                  <Text style={styles.phaseCount}>{prog.secLeft}</Text>
                </LinearGradient>
              </Animated.View>
            </View>

            <View style={styles.runControls}>
              <Pressable
                onPress={() => {
                  tapFeedback();
                  setRunning((r) => !r);
                }}
                style={[
                  styles.ctrlBtn,
                  { borderColor: MIND_ACCENT.border, backgroundColor: MIND_ACCENT.surface },
                ]}
              >
                <Feather name={running ? "pause" : "play"} size={18} color={MIND_ACCENT.ink} />
                <Text style={[styles.ctrlText, { color: MIND_ACCENT.ink }]}>
                  {running ? "Pause" : "Fortsetzen"}
                </Text>
              </Pressable>
              <Pressable
                onPress={finishEarly}
                style={[
                  styles.ctrlBtn,
                  { borderColor: MIND_ACCENT.border, backgroundColor: MIND_ACCENT.surface },
                ]}
              >
                <Feather name="check" size={18} color={MIND_ACCENT.ink} />
                <Text style={[styles.ctrlText, { color: MIND_ACCENT.ink }]}>Beenden</Text>
              </Pressable>
            </View>
          </View>
        )}

        {stage === "done" && (
          <View style={{ flex: 1 }}>
            <LinearGradient
              colors={MIND_ACCENT.heroGradient}
              style={[styles.infoCard, { borderRadius: c.radiusLg }]}
            >
              <Feather name="check-circle" size={28} color={MIND_ACCENT.ink} />
              <Text style={[styles.bigTitle, { color: MIND_ACCENT.ink, marginTop: 10 }]}>
                Geschafft
              </Text>
              <Text style={[styles.body, { color: MIND_ACCENT.secondary }]}>
                {doneSummary(prog.cycle, pattern)}
              </Text>
            </LinearGradient>

            <Text style={[styles.label, { color: MIND_ACCENT.tertiary }]}>Wie fühlst du dich?</Text>
            <View style={{ gap: 8 }}>
              {FEEDBACK.map((f) => {
                const active = feedback === f.v;
                return (
                  <Pressable
                    key={f.v}
                    onPress={() => {
                      tapFeedback();
                      setFeedback(f.v);
                    }}
                  >
                    {active ? (
                      <LinearGradient
                        colors={MIND_ACCENT.buttonGradient}
                        style={[styles.fbRow, { borderColor: "transparent" }]}
                      >
                        <Text style={[styles.fbText, { color: "#fff" }]}>{f.label}</Text>
                        <Feather name="check" size={16} color="#fff" />
                      </LinearGradient>
                    ) : (
                      <View
                        style={[
                          styles.fbRow,
                          { backgroundColor: MIND_ACCENT.surface, borderColor: MIND_ACCENT.border },
                        ]}
                      >
                        <Text style={[styles.fbText, { color: MIND_ACCENT.ink }]}>{f.label}</Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>

            {feedback === -1 ? (
              <Text style={[styles.fbHint, { color: MIND_ACCENT.secondary }]}>
                Danke für dein ehrliches Feedback. Vielleicht passt morgen ein anderes
                Protokoll besser zu dir — dein Coach berücksichtigt das.
              </Text>
            ) : null}

            <View style={{ flex: 1 }} />
            <Pressable onPress={save}>
              <LinearGradient colors={MIND_ACCENT.buttonGradient} style={styles.primaryBtn}>
                <Feather name="save" size={18} color="#fff" />
                <Text style={[styles.primaryBtnText, { color: "#fff" }]}>
                  Speichern & Schließen
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 20 },
  segRow: { flexDirection: "row", gap: 10, marginBottom: 16 },
  seg: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  segText: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  segSub: { fontFamily: "Inter_500Medium", fontSize: 11, marginTop: 2 },
  infoCard: { padding: 18, borderWidth: 1, alignItems: "flex-start", marginBottom: 20 },
  bigTitle: { fontFamily: "Inter_700Bold", fontSize: 24, letterSpacing: -0.5 },
  subtitle: { fontFamily: "Inter_600SemiBold", fontSize: 14, marginTop: 2, letterSpacing: 2 },
  body: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 21, marginTop: 10 },
  label: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 10,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 16,
  },
  primaryBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  toggleCard: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
  },
  toggleDivider: { height: StyleSheet.hairlineWidth },
  toggleTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  toggleSub: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 3, lineHeight: 16 },
  cycleLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    letterSpacing: 1,
    marginBottom: 28,
  },
  orbWrap: { width: 280, height: 280, alignItems: "center", justifyContent: "center" },
  glow: { position: "absolute", width: 280, height: 280, borderRadius: 140 },
  orb: {
    width: 220,
    height: 220,
    borderRadius: 110,
    overflow: "hidden",
  },
  orbFill: { flex: 1, alignItems: "center", justifyContent: "center" },
  phaseLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    letterSpacing: -0.5,
    color: "#fff",
  },
  phaseCount: {
    fontFamily: "Inter_500Medium",
    fontSize: 16,
    marginTop: 4,
    color: "rgba(255,255,255,0.85)",
  },
  runControls: { flexDirection: "row", gap: 12, marginTop: 48 },
  ctrlBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 22,
  },
  ctrlText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  fbRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
  },
  fbText: { fontFamily: "Inter_500Medium", fontSize: 15 },
  fbHint: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 12,
  },
});
