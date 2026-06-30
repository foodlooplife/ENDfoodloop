// FoodLoop — Twin Coach Bottom Sheet.
//
// A premium half-screen chat experience that slides up over the Digital Twin
// screen. The body remains visible in the top portion through the dark overlay
// so the connection between "body above" and "coach below" stays clear.
//
// Uses the deterministic AI Coach (generateCoachResponse) which is backed by
// the same score + pillar data as the standalone Coach tab. A brief "reading"
// animation plays before the answer appears (premium feel, no fake streaming).
//
// Safety layer runs on every question (same as the full Coach tab).
// Chips with kind="route" navigate away and close the sheet;
// chips with kind="ask" fire a follow-up question.
//
// SCOPED DARK-GLASS STYLE: same approved twin screen override as AskYourTwinCard.
// All style tokens are local — they never reach colors.ts.

import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapFeedback } from "@/components/ui";
import { demoPartners } from "@/context/FoodLoopContext";
import { generateCoachResponse } from "@/lib/coach";
import type { CoachChip, ConsentBlock, ScoreResult } from "@/lib/types";

// ── Scoped dark-glass tokens ──────────────────────────────────────────────
const G = {
  sheet: "#0D1117",
  overlay: "rgba(0,0,0,0.56)",
  border: "rgba(91,168,255,0.18)",
  handle: "rgba(255,255,255,0.18)",
  blue: "#5BA8FF",
  text: "#FFFFFF",
  muted: "rgba(255,255,255,0.50)",
  userBg: "rgba(255,255,255,0.11)",
  coachBg: "rgba(91,168,255,0.10)",
  coachBorder: "rgba(91,168,255,0.18)",
  inputBg: "rgba(255,255,255,0.07)",
  inputBorder: "rgba(91,168,255,0.24)",
  chip: "rgba(255,255,255,0.09)",
  chipBorder: "rgba(255,255,255,0.15)",
} as const;

// ── Message types ─────────────────────────────────────────────────────────
interface Msg {
  id: string;
  role: "user" | "coach";
  text: string;
  chips?: CoachChip[];
  loading?: boolean;
}

let seq = 0;
function uid() {
  return `tcm-${++seq}`;
}

// ── Props ─────────────────────────────────────────────────────────────────
export interface TwinCoachBottomSheetProps {
  initialQuestion: string;
  onClose: () => void;
  score: ScoreResult;
  consents: ConsentBlock[];
}

// ── Main component ────────────────────────────────────────────────────────
export function TwinCoachBottomSheet({
  initialQuestion,
  onClose,
  score,
  consents,
}: TwinCoachBottomSheetProps) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);

  // Sheet takes ~68 % of screen height so the twin body is visible above.
  const SHEET_H = Math.round(height * 0.68);

  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  // ── Slide-in / slide-out ──────────────────────────────────────────────
  const ty = useSharedValue(SHEET_H);

  useEffect(() => {
    ty.value = withTiming(0, { duration: 380, easing: Easing.out(Easing.cubic) });
  }, []);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: ty.value }],
  }));

  function dismiss() {
    ty.value = withTiming(
      SHEET_H,
      { duration: 280, easing: Easing.in(Easing.cubic) },
      (finished) => {
        if (finished) runOnJS(onClose)();
      },
    );
  }

  // ── Send a message ────────────────────────────────────────────────────
  const send = useCallback(
    async (question: string) => {
      const q = question.trim();
      if (!q || busy) return;
      setBusy(true);
      tapFeedback();

      const coachId = uid();
      setMessages((prev) => [
        ...prev,
        { id: uid(), role: "user", text: q },
        { id: coachId, role: "coach", text: "", loading: true },
      ]);

      // Brief "reading" animation — gives the twin a moment to "think".
      await new Promise<void>((r) => setTimeout(r, 920));

      const res = generateCoachResponse(
        q,
        score,
        demoPartners,
        [],
        "balanced",
        null,
        null,
        null,
        consents,
      );

      setMessages((prev) =>
        prev.map((m) =>
          m.id === coachId
            ? { ...m, text: res.text, chips: res.chips, loading: false }
            : m,
        ),
      );
      setBusy(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    },
    [busy, score, consents],
  );

  // Auto-send the question that opened the sheet.
  useEffect(() => {
    if (initialQuestion) send(initialQuestion);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function handleSend() {
    const q = input.trim();
    if (!q) return;
    setInput("");
    send(q);
  }

  function handleChip(chip: CoachChip) {
    tapFeedback();
    if (chip.kind === "route") {
      dismiss();
      setTimeout(() => router.push(chip.value as never), 320);
    } else if (chip.kind === "ask" && chip.value) {
      send(chip.value);
    }
  }

  return (
    // Absolute full-screen container — sits on top of the Twin screen.
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Dark overlay — tapping it closes the sheet */}
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: G.overlay }]}
        onPress={dismiss}
        accessibilityRole="button"
        accessibilityLabel="Chat schließen"
      />

      {/* Sheet */}
      <Animated.View
        style={[
          styles.sheet,
          sheetStyle,
          { height: SHEET_H, paddingBottom: Math.max(insets.bottom, 8) },
        ]}
      >
        {/* Drag handle */}
        <View style={styles.handleRow}>
          <View style={styles.handle} />
        </View>

        {/* Sheet header */}
        <View style={styles.sheetHead}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={styles.blueDot} />
            <Text style={styles.sheetTitle}>Dein Zwilling antwortet</Text>
          </View>
          <Pressable
            onPress={dismiss}
            hitSlop={14}
            accessibilityRole="button"
            accessibilityLabel="Schließen"
          >
            <Feather name="x" size={18} color={G.muted} />
          </Pressable>
        </View>

        {/* Messages + input */}
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            ref={scrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={styles.msgs}
            showsVerticalScrollIndicator={false}
          >
            {messages.map((m) => (
              <MsgBubble key={m.id} msg={m} onChip={handleChip} />
            ))}
          </ScrollView>

          {/* Input row */}
          <View style={styles.inputRow}>
            <TextInput
              value={input}
              onChangeText={setInput}
              onSubmitEditing={handleSend}
              returnKeyType="send"
              placeholder="Folgefrage stellen…"
              placeholderTextColor={G.muted}
              style={styles.input}
              selectionColor={G.blue}
              editable={!busy}
              accessibilityLabel="Frage an den Zwilling"
            />
            <Pressable
              onPress={handleSend}
              style={({ pressed }) => [
                styles.sendBtn,
                { opacity: input.trim() && !busy ? (pressed ? 0.7 : 1) : 0.28 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Senden"
            >
              <Feather name="arrow-up" size={15} color={G.sheet} />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Animated.View>
    </View>
  );
}

// ── Message bubble ────────────────────────────────────────────────────────
function MsgBubble({
  msg,
  onChip,
}: {
  msg: Msg;
  onChip: (c: CoachChip) => void;
}) {
  if (msg.loading) {
    return (
      <View style={styles.coachRow}>
        <View style={[styles.bubble, styles.coachBubble]}>
          <TypingDots />
          <Text style={styles.loadTxt}>Twin-Daten werden gelesen…</Text>
        </View>
      </View>
    );
  }

  if (msg.role === "user") {
    return (
      <View style={styles.userRow}>
        <View style={[styles.bubble, styles.userBubble]}>
          <Text style={styles.userTxt}>{msg.text}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.coachRow}>
      <View style={[styles.bubble, styles.coachBubble]}>
        <Text style={styles.coachTxt}>{msg.text}</Text>
        {msg.chips && msg.chips.length > 0 && (
          <View style={styles.chipRow}>
            {msg.chips.slice(0, 4).map((chip) => (
              <Pressable
                key={chip.id}
                onPress={() => onChip(chip)}
                style={({ pressed }) => [styles.chip, { opacity: pressed ? 0.7 : 1 }]}
                accessibilityRole="button"
              >
                <Feather name={chip.icon as any} size={11} color={G.blue} />
                <Text style={styles.chipTxt}>{chip.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

// ── Typing indicator (animated pulse, respects useReducedMotion) ──────────
function TypingDots() {
  const reduced = useReducedMotion();
  const d0 = useSharedValue(0.35);
  const d1 = useSharedValue(0.35);
  const d2 = useSharedValue(0.35);

  React.useEffect(() => {
    if (reduced) return;
    const pulse = (sv: typeof d0, delay: number) => {
      sv.value = withDelay(
        delay,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 380, easing: Easing.out(Easing.quad) }),
            withTiming(0.35, { duration: 380, easing: Easing.in(Easing.quad) }),
          ),
          -1,
          false,
        ),
      );
    };
    pulse(d0, 0);
    pulse(d1, 180);
    pulse(d2, 360);
  }, [reduced]);

  const s0 = useAnimatedStyle(() => ({ opacity: d0.value }));
  const s1 = useAnimatedStyle(() => ({ opacity: d1.value }));
  const s2 = useAnimatedStyle(() => ({ opacity: d2.value }));

  const dotBase = {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: G.blue,
  } as const;

  return (
    <View style={{ flexDirection: "row", gap: 5, marginBottom: 7 }}>
      <Animated.View style={[dotBase, reduced ? { opacity: 0.6 } : s0]} />
      <Animated.View style={[dotBase, reduced ? { opacity: 0.6 } : s1]} />
      <Animated.View style={[dotBase, reduced ? { opacity: 0.6 } : s2]} />
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: G.sheet,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: G.border,
    shadowColor: G.blue,
    shadowOpacity: 0.14,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: -8 },
  },
  handleRow: {
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 6,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: G.handle,
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: G.border,
  },
  blueDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: G.blue,
  },
  sheetTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: G.text,
  },
  msgs: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    gap: 12,
  },
  userRow: { alignItems: "flex-end" },
  coachRow: { alignItems: "flex-start" },
  bubble: {
    maxWidth: "86%",
    borderRadius: 18,
    padding: 14,
  },
  userBubble: {
    backgroundColor: G.userBg,
    borderTopRightRadius: 5,
  },
  coachBubble: {
    backgroundColor: G.coachBg,
    borderTopLeftRadius: 5,
    borderWidth: 1,
    borderColor: G.coachBorder,
  },
  userTxt: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: G.text,
    lineHeight: 21,
  },
  coachTxt: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: "rgba(255,255,255,0.88)",
    lineHeight: 21,
  },
  loadTxt: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: G.muted,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    marginTop: 12,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: G.chip,
    borderWidth: 1,
    borderColor: G.chipBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipTxt: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    color: G.text,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: G.inputBg,
    borderWidth: 1,
    borderColor: G.inputBorder,
    borderRadius: 14,
    paddingLeft: 14,
    paddingRight: 6,
    gap: 8,
  },
  input: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: G.text,
    paddingVertical: 12,
  },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: G.blue,
    alignItems: "center",
    justifyContent: "center",
  },
});
