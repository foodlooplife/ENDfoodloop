import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback, withAlpha } from "@/components/ui";
import { PostProtocolUpgradeSheet } from "@/components/PostProtocolUpgradeSheet";
import { useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { usePaywallTriggers } from "@/hooks/usePaywallTriggers";
import { protocolEffectEstimate } from "@/lib/pillarEngines";
import { protocolProvider } from "@/lib/providers";

type Phase = { label: string; ms: number; scaleTo: number };
type Status = "intro" | "running" | "paused" | "done";
type Feeling = "ruhiger" | "gleich" | "unruhiger";

const BOX: Phase[] = [
  { label: "Einatmen", ms: 4000, scaleTo: 1.25 },
  { label: "Halten", ms: 4000, scaleTo: 1.25 },
  { label: "Ausatmen", ms: 4000, scaleTo: 0.78 },
  { label: "Halten", ms: 4000, scaleTo: 0.78 },
];
const CALM: Phase[] = [
  { label: "Präsent bleiben", ms: 5000, scaleTo: 1.15 },
  { label: "Loslassen", ms: 5000, scaleTo: 0.9 },
];

const FEELINGS: { key: Feeling; label: string; icon: keyof typeof Feather.glyphMap }[] = [
  { key: "ruhiger", label: "Ruhiger", icon: "trending-down" },
  { key: "gleich", label: "Gleich", icon: "minus" },
  { key: "unruhiger", label: "Unruhiger", icon: "trending-up" },
];

export default function ProtocolPlayerScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { completeProtocol } = useFoodLoop();
  const { shouldShowPaywallTrigger, markPaywallShown, markPaywallDismissed } = usePaywallTriggers();
  const [showUpgradeSheet, setShowUpgradeSheet] = useState(false);
  const protocol = id ? protocolProvider.get(id) : undefined;

  const isBreath = protocol
    ? protocol.effect.breathworkDone === true ||
      protocol.id.includes("nsdr") ||
      protocol.id.includes("wind-down")
    : false;
  const pattern = isBreath ? BOX : CALM;

  const totalSec = protocol ? Math.max(60, protocol.durationMin * 60) : 60;
  const [remaining, setRemaining] = useState(totalSec);
  const [status, setStatus] = useState<Status>("intro");
  const [phaseLabel, setPhaseLabel] = useState(pattern[0].label);

  const scale = useSharedValue(1);
  const orbStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  // Breathing / presence loop — drives both the orb scale and the phase label.
  useEffect(() => {
    if (status !== "running") return;
    let active = true;
    let idx = 0;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (!active) return;
      const ph = pattern[idx % pattern.length];
      setPhaseLabel(ph.label);
      scale.value = withTiming(ph.scaleTo, {
        duration: ph.ms,
        easing: Easing.inOut(Easing.ease),
      });
      idx++;
      t = setTimeout(tick, ph.ms);
    };
    tick();
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [status, pattern, scale]);

  // Countdown — auto-completes when it reaches zero.
  useEffect(() => {
    if (status !== "running") return;
    const iv = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          clearInterval(iv);
          setStatus("done");
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [status]);

  // Freeze the orb when paused; relax it back when idle / finished.
  useEffect(() => {
    if (status === "paused") cancelAnimation(scale);
    if (status === "intro" || status === "done") {
      cancelAnimation(scale);
      scale.value = withTiming(1, { duration: 400 });
    }
  }, [status, scale]);

  const topPad = Platform.OS === "web" ? 16 : insets.top + 8;
  const bottomPad = Platform.OS === "web" ? 28 : insets.bottom + 20;

  const close = () => {
    tapFeedback();
    router.back();
  };

  if (!protocol) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, paddingTop: topPad, paddingHorizontal: 20 }}>
        <Pressable
          onPress={close}
          style={[styles.closeBtn, { backgroundColor: c.surface, borderColor: c.border }]}
          accessibilityRole="button"
          accessibilityLabel="Protokoll schließen"
        >
          <Feather name="x" size={20} color={c.ink} />
        </Pressable>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 18, color: c.ink, marginTop: 60 }}>
          Protokoll nicht gefunden.
        </Text>
      </View>
    );
  }

  const est = protocolEffectEstimate(protocol);
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const mmss = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  const elapsed = totalSec - remaining;
  const done = elapsed >= Math.min(totalSec, 60); // allow honest early finish after ≥1 min

  const finish = (f: Feeling) => {
    tapFeedback();
    completeProtocol({
      protocolId: protocol.id,
      pillar: protocol.pillar,
      title: protocol.title,
      effect: protocol.effect,
      feeling: f,
    });
    if (shouldShowPaywallTrigger("protocol_complete")) {
      markPaywallShown("protocol_complete");
      setShowUpgradeSheet(true);
    } else {
      router.back();
    }
  };

  return (
    <>
      <PostProtocolUpgradeSheet
        visible={showUpgradeSheet}
        pillarLabel={protocol ? protocol.pillar.charAt(0).toUpperCase() + protocol.pillar.slice(1) : undefined}
        onClose={() => router.back()}
        onDismiss={() => markPaywallDismissed("protocol_complete")}
      />
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ paddingTop: topPad, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Pressable
          onPress={close}
          style={[styles.closeBtn, { backgroundColor: c.surface, borderColor: c.border }]}
          accessibilityRole="button"
          accessibilityLabel="Protokoll schließen"
        >
          <Feather name="x" size={20} color={c.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: c.tertiary, letterSpacing: 0.5, textTransform: "uppercase" }}>
            Recovery-Protokoll
          </Text>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20, color: c.ink, letterSpacing: -0.4 }} numberOfLines={1}>
            {protocol.title}
          </Text>
        </View>
      </View>

      {status === "intro" ? (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: bottomPad + 100 }}
          showsVerticalScrollIndicator={false}
        >
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 15, color: c.secondary, lineHeight: 22 }}>
            {protocol.summary}
          </Text>

          <View style={[styles.metaRow, { borderColor: c.border }]}>
            <View style={styles.metaItem}>
              <Feather name="clock" size={15} color={c.secondary} />
              <Text style={[styles.metaText, { color: c.ink }]}>{protocol.durationMin} Min</Text>
            </View>
            <View style={styles.metaItem}>
              <Feather name="wind" size={15} color={c.secondary} />
              <Text style={[styles.metaText, { color: c.ink }]}>{isBreath ? "Geführte Atmung" : "Geführte Ruhe"}</Text>
            </View>
          </View>

          <Text style={[styles.sectionLabel, { color: c.tertiary }]}>Ablauf</Text>
          <View style={{ gap: 10 }}>
            {protocol.steps.map((s, i) => (
              <View key={i} style={styles.stepRow}>
                <View style={[styles.stepNum, { borderColor: c.borderStrong }]}>
                  <Text style={{ fontFamily: "Inter_700Bold", fontSize: 12, color: c.ink }}>{i + 1}</Text>
                </View>
                <Text style={[styles.stepText, { color: c.secondary }]}>{s}</Text>
              </View>
            ))}
          </View>

          {protocol.safetyNotes.length > 0 ? (
            <View style={[styles.note, { backgroundColor: c.surfaceSunken }]}>
              <Feather name="alert-circle" size={15} color={c.secondary} style={{ marginTop: 1 }} />
              <Text style={[styles.noteText, { color: c.secondary }]}>{protocol.safetyNotes.join(" ")}</Text>
            </View>
          ) : null}

          <View style={[styles.effectCard, { borderColor: c.border, backgroundColor: c.surface }]}>
            <Feather name="repeat" size={16} color={c.ink} />
            <Text style={[styles.effectText, { color: c.secondary }]}>
              {est.note} Recovery wirkt über Nacht — der Effekt erscheint morgen früh in HRV, Ruhepuls und Recover-Score.
            </Text>
          </View>

          <Pressable
            onPress={() => {
              tapFeedback();
              setStatus("running");
            }}
            style={({ pressed }) => [styles.primary, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
          >
            <Feather name="play" size={18} color="#fff" />
            <Text style={styles.primaryText}>Starten</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              tapFeedback();
              router.push(`/(tabs)/coach?protocolId=${protocol.id}` as never);
            }}
            style={({ pressed }) => [
              styles.coachAskBtn,
              { borderColor: c.border, opacity: pressed ? 0.75 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Coach nach diesem Protokoll fragen"
          >
            <Feather name="message-circle" size={15} color={c.secondary} />
            <Text style={[styles.coachAskTxt, { color: c.secondary }]}>Coach fragen — Warum dieses Protokoll?</Text>
          </Pressable>
        </ScrollView>
      ) : status === "done" ? (
        <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 24, paddingBottom: bottomPad, justifyContent: "center" }}>
          <View style={[styles.doneBadge, { borderColor: c.ink }]}>
            <Feather name="check" size={28} color={c.ink} />
          </View>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 26, color: c.ink, letterSpacing: -0.6, marginTop: 18 }}>
            Geschafft.
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 15, color: c.secondary, marginTop: 6, lineHeight: 22 }}>
            Wie fühlst du dich nach dem Protokoll?
          </Text>

          <View style={{ gap: 10, marginTop: 22 }}>
            {FEELINGS.map((f) => (
              <Pressable
                key={f.key}
                onPress={() => finish(f.key)}
                style={({ pressed }) => [
                  styles.feelingRow,
                  { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <View style={[styles.feelingIcon, { backgroundColor: c.surfaceSunken }]}>
                  <Feather name={f.icon} size={16} color={c.ink} />
                </View>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: c.ink, flex: 1 }}>{f.label}</Text>
                <Feather name="arrow-right" size={18} color={c.tertiary} />
              </Pressable>
            ))}
          </View>

          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 12, color: c.tertiary, textAlign: "center", marginTop: 20, lineHeight: 18 }}>
            Dein Feedback und die abgeschlossene Session fließen in deine Recover-Verlaufsdaten ein.
          </Text>
        </View>
      ) : (
        <View style={{ flex: 1, paddingHorizontal: 20, paddingBottom: bottomPad, alignItems: "center", justifyContent: "center" }}>
          <View style={styles.orbWrap}>
            <Animated.View
              style={[
                styles.orb,
                orbStyle,
                { backgroundColor: withAlpha(c.ink, 0.06), borderColor: withAlpha(c.ink, 0.18) },
              ]}
            />
            <View style={styles.orbInner}>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 18, color: c.ink }}>{phaseLabel}</Text>
              <Text style={{ fontFamily: "Inter_700Bold", fontSize: 40, color: c.ink, fontVariant: ["tabular-nums"], marginTop: 6, letterSpacing: -1 }}>
                {mmss}
              </Text>
            </View>
          </View>

          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary, marginTop: 28, textAlign: "center", lineHeight: 20, paddingHorizontal: 20 }}>
            {isBreath
              ? "Folge dem Kreis: einatmen, wenn er wächst, ausatmen, wenn er schrumpft."
              : "Bleib ruhig liegen und folge dem Rhythmus des Kreises."}
          </Text>

          <View style={{ flexDirection: "row", gap: 12, marginTop: 36, width: "100%" }}>
            <Pressable
              onPress={() => {
                tapFeedback();
                setStatus(status === "running" ? "paused" : "running");
              }}
              style={({ pressed }) => [styles.secondary, { borderColor: c.borderStrong, opacity: pressed ? 0.7 : 1 }]}
            >
              <Feather name={status === "running" ? "pause" : "play"} size={18} color={c.ink} />
              <Text style={[styles.secondaryText, { color: c.ink }]}>
                {status === "running" ? "Pause" : "Fortsetzen"}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                tapFeedback();
                setStatus("done");
              }}
              style={({ pressed }) => [styles.primaryFlex, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}
            >
              <Feather name="check" size={18} color="#fff" />
              <Text style={styles.primaryText}>{done ? "Beenden" : "Früher beenden"}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
    </>
  );
}

const styles = StyleSheet.create({
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  metaRow: {
    flexDirection: "row",
    gap: 24,
    marginTop: 18,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 8 },
  metaText: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  sectionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginTop: 22,
    marginBottom: 12,
  },
  stepRow: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  stepText: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 21, flex: 1 },
  note: {
    flexDirection: "row",
    gap: 10,
    padding: 14,
    borderRadius: 14,
    marginTop: 18,
  },
  noteText: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19, flex: 1 },
  effectCard: {
    flexDirection: "row",
    gap: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
    alignItems: "flex-start",
  },
  effectText: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 20, flex: 1 },
  primary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    height: 56,
    borderRadius: 16,
    marginTop: 26,
  },
  primaryFlex: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    height: 56,
    borderRadius: 16,
  },
  primaryText: { fontFamily: "Inter_600SemiBold", fontSize: 16, color: "#fff" },
  secondary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 56,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  secondaryText: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  coachAskBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: "flex-start",
  },
  coachAskTxt: {
    fontFamily: "Inter_500Medium",
    fontSize: 13.5,
  },
  orbWrap: { width: 260, height: 260, alignItems: "center", justifyContent: "center" },
  orb: {
    position: "absolute",
    width: 260,
    height: 260,
    borderRadius: 130,
    borderWidth: 1.5,
  },
  orbInner: { alignItems: "center", justifyContent: "center" },
  doneBadge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  feelingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  feelingIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
