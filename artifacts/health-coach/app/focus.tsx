import { Feather } from "@expo/vector-icons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { tapFeedback, withAlpha } from "@/components/ui";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";

type Stage = "setup" | "running" | "done";
type Mode = "focus" | "walk";

const PRESETS: Record<Mode, number[]> = {
  focus: [25, 50, 90],
  walk: [15, 20, 30],
};

const COPY: Record<Mode, { title: string; subtitle: string; body: string; icon: any }> = {
  focus: {
    title: "Deep-Work-Block",
    subtitle: "Fokus-Timer",
    body: "Ein ablenkungsfreier Block: Mitteilungen aus, eine Aufgabe, volle Konzentration.",
    icon: "target",
  },
  walk: {
    title: "Walk & Talk",
    subtitle: "Bewegungs-Block",
    body: "Bewegtes Denken oder Gespräch im Gehen — klärt den Kopf und hebt die Stimmung.",
    icon: "navigation",
  },
};

function fmt(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

export default function FocusScreen() {
  const c = useColors();
  const { completeProtocol } = useFoodLoop();
  const params = useLocalSearchParams<{ mode?: string }>();
  const mode: Mode = params.mode === "walk" ? "walk" : "focus";
  const copy = COPY[mode];
  const presets = PRESETS[mode];

  const [stage, setStage] = useState<Stage>("setup");
  const [presetIdx, setPresetIdx] = useState(mode === "focus" ? 1 : 1);
  const totalSec = presets[Math.min(presetIdx, presets.length - 1)] * 60;

  const [running, setRunning] = useState(false);
  const [left, setLeft] = useState(totalSec);

  useEffect(() => {
    if (stage !== "running" || !running) return;
    const id = setInterval(() => {
      setLeft((s) => {
        if (s <= 1) return 0;
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [stage, running]);

  useEffect(() => {
    if (stage === "running" && left === 0) {
      setRunning(false);
      setStage("done");
      tapFeedback();
    }
  }, [stage, left]);

  const start = () => {
    tapFeedback();
    setLeft(totalSec);
    setRunning(true);
    setStage("running");
  };

  const finishEarly = () => {
    tapFeedback();
    setRunning(false);
    setStage("done");
  };

  const minutesDone = Math.max(1, Math.round((totalSec - left) / 60));
  const elapsed = totalSec - left;
  const pct = totalSec > 0 ? Math.min(100, (elapsed / totalSec) * 100) : 0;

  const save = () => {
    tapFeedback();
    if (mode === "walk") {
      completeProtocol({
        protocolId: "focus-walk",
        pillar: "mind",
        title: `Walk & Talk · ${minutesDone} Min`,
        effect: { steps: Math.round(minutesDone * 110), activeMinutes: minutesDone },
      });
    } else {
      completeProtocol({
        protocolId: "focus-deepwork",
        pillar: "mind",
        title: `Deep-Work · ${minutesDone} Min`,
        effect: {},
      });
    }
    router.back();
  };

  return (
    <>
      <Stack.Screen options={{ title: copy.subtitle }} />
      <View style={[styles.root, { backgroundColor: c.background }]}>
        {stage === "setup" && (
          <View style={{ flex: 1 }}>
            <View
              style={[
                styles.infoCard,
                { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
              ]}
            >
              <Feather name={copy.icon} size={26} color={c.ink} />
              <Text style={[styles.bigTitle, { color: c.ink, marginTop: 10 }]}>{copy.title}</Text>
              <Text style={[styles.body, { color: c.secondary }]}>{copy.body}</Text>
            </View>

            <Text style={[styles.label, { color: c.tertiary }]}>Dauer</Text>
            <View style={styles.segRow}>
              {presets.map((m, i) => {
                const active = i === presetIdx;
                return (
                  <Pressable
                    key={m}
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
                      {m} Min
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
            <Text style={[styles.runTitle, { color: c.tertiary }]}>{copy.title}</Text>
            <Text style={[styles.clock, { color: c.ink }]}>{fmt(left)}</Text>
            <View style={[styles.track, { backgroundColor: withAlpha(c.ink, 0.1) }]}>
              <View style={[styles.fill, { width: `${pct}%`, backgroundColor: c.ink }]} />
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
              <Text style={[styles.bigTitle, { color: c.ink, marginTop: 10 }]}>Block abgeschlossen</Text>
              <Text style={[styles.body, { color: c.secondary }]}>
                {minutesDone} Min {copy.title}.{" "}
                {mode === "walk"
                  ? "Bewegung und Klarheit fließen in deinen Health Graph ein."
                  : "Stark fokussiert — das fließt in deinen Verlauf ein."}
              </Text>
            </View>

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
  infoCard: { padding: 18, borderWidth: 1, alignItems: "flex-start", marginBottom: 20 },
  bigTitle: { fontFamily: "Inter_700Bold", fontSize: 24, letterSpacing: -0.5 },
  body: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 21, marginTop: 10 },
  label: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 10,
  },
  segRow: { flexDirection: "row", gap: 10 },
  seg: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  segText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 16,
  },
  primaryBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  runTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    letterSpacing: 1,
    marginBottom: 16,
  },
  clock: {
    fontFamily: "Inter_700Bold",
    fontSize: 72,
    letterSpacing: -2,
    fontVariant: ["tabular-nums"],
  },
  track: {
    width: "100%",
    height: 6,
    borderRadius: 3,
    marginTop: 28,
    overflow: "hidden",
  },
  fill: { height: 6, borderRadius: 3 },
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
});
