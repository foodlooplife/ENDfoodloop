import { Feather } from "@expo/vector-icons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useState } from "react";
import { donateSiriActivity } from "@/lib/siriIntents";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { tapFeedback, withAlpha } from "@/components/ui";
import { PostProtocolUpgradeSheet } from "@/components/PostProtocolUpgradeSheet";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { usePaywallTriggers } from "@/hooks/usePaywallTriggers";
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
  const { completeProtocol } = useFoodLoop();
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
      <View style={[styles.root, { backgroundColor: c.background }]}>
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
                    style={[
                      styles.seg,
                      {
                        backgroundColor: active ? c.ink : c.surface,
                        borderColor: active ? c.ink : c.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segText,
                        { color: active ? c.primaryForeground : c.secondary },
                      ]}
                    >
                      {BREATHWORK_PATTERNS[id].name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View
              style={[
                styles.infoCard,
                { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
              ]}
            >
              <Text style={[styles.bigTitle, { color: c.ink }]}>{pattern.name}</Text>
              <Text style={[styles.subtitle, { color: c.tertiary }]}>{pattern.subtitle}</Text>
              <Text style={[styles.body, { color: c.secondary }]}>{pattern.description}</Text>
            </View>

            <Text style={[styles.label, { color: c.tertiary }]}>Dauer</Text>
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
                    style={[
                      styles.seg,
                      {
                        backgroundColor: active ? c.ink : c.surface,
                        borderColor: active ? c.ink : c.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segText,
                        { color: active ? c.primaryForeground : c.secondary },
                      ]}
                    >
                      {p.label}
                    </Text>
                    <Text
                      style={[
                        styles.segSub,
                        { color: active ? withAlpha("#ffffff", 0.6) : c.tertiary },
                      ]}
                    >
                      {p.cycles} Runden
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={{ flex: 1 }} />
            <Pressable onPress={start} style={[styles.primaryBtn, { backgroundColor: c.ink }]}>
              <Feather name="play" size={18} color={c.primaryForeground} />
              <Text style={[styles.primaryBtnText, { color: c.primaryForeground }]}>Starten</Text>
            </Pressable>
          </View>
        )}

        {stage === "running" && (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <Text style={[styles.cycleLabel, { color: c.tertiary }]}>
              Runde {Math.min(prog.cycle + 1, targetCycles)} / {targetCycles}
            </Text>
            <View style={styles.orbWrap}>
              <Animated.View
                style={[
                  styles.glow,
                  glowStyle,
                  { backgroundColor: withAlpha(c.ink, 0.08) },
                ]}
              />
              <Animated.View
                style={[
                  styles.orb,
                  circleStyle,
                  { borderColor: c.ink, backgroundColor: c.surface },
                ]}
              >
                <Text style={[styles.phaseLabel, { color: c.ink }]}>{phase.label}</Text>
                <Text style={[styles.phaseCount, { color: c.tertiary }]}>{prog.secLeft}</Text>
              </Animated.View>
            </View>

            <View style={styles.runControls}>
              <Pressable
                onPress={() => {
                  tapFeedback();
                  setRunning((r) => !r);
                }}
                style={[styles.ctrlBtn, { borderColor: c.border, backgroundColor: c.surface }]}
              >
                <Feather name={running ? "pause" : "play"} size={18} color={c.ink} />
                <Text style={[styles.ctrlText, { color: c.ink }]}>
                  {running ? "Pause" : "Fortsetzen"}
                </Text>
              </Pressable>
              <Pressable
                onPress={finishEarly}
                style={[styles.ctrlBtn, { borderColor: c.border, backgroundColor: c.surface }]}
              >
                <Feather name="check" size={18} color={c.ink} />
                <Text style={[styles.ctrlText, { color: c.ink }]}>Beenden</Text>
              </Pressable>
            </View>
          </View>
        )}

        {stage === "done" && (
          <View style={{ flex: 1 }}>
            <View
              style={[
                styles.infoCard,
                { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
              ]}
            >
              <Feather name="check-circle" size={28} color={c.ink} />
              <Text style={[styles.bigTitle, { color: c.ink, marginTop: 10 }]}>Geschafft</Text>
              <Text style={[styles.body, { color: c.secondary }]}>
                {doneSummary(prog.cycle, pattern)}
              </Text>
            </View>

            <Text style={[styles.label, { color: c.tertiary }]}>Wie fühlst du dich?</Text>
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
                    style={[
                      styles.fbRow,
                      {
                        backgroundColor: active ? c.ink : c.surface,
                        borderColor: active ? c.ink : c.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.fbText,
                        { color: active ? c.primaryForeground : c.ink },
                      ]}
                    >
                      {f.label}
                    </Text>
                    {active ? (
                      <Feather name="check" size={16} color={c.primaryForeground} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            {feedback === -1 ? (
              <Text style={[styles.fbHint, { color: c.secondary }]}>
                Danke für dein ehrliches Feedback. Vielleicht passt morgen ein anderes
                Protokoll besser zu dir — dein Coach berücksichtigt das.
              </Text>
            ) : null}

            <View style={{ flex: 1 }} />
            <Pressable onPress={save} style={[styles.primaryBtn, { backgroundColor: c.ink }]}>
              <Feather name="save" size={18} color={c.primaryForeground} />
              <Text style={[styles.primaryBtnText, { color: c.primaryForeground }]}>
                Speichern & Schließen
              </Text>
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
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  phaseLabel: { fontFamily: "Inter_700Bold", fontSize: 22, letterSpacing: -0.5 },
  phaseCount: { fontFamily: "Inter_500Medium", fontSize: 16, marginTop: 4 },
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
