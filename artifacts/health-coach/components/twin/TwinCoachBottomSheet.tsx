// FoodLoop — Twin Coach Bottom Sheet (Loopy).
//
// A premium half-screen chat that slides up over the Digital Twin screen.
// The coach identity in the Twin area is "Loopy" — defined in constants/coach.ts.
//
// Changes vs. original:
//  • Header & loading text use COACH_NAME ("Loopy")
//  • Each Loopy response gets a confidence line (from lib/coachConfidence.ts)
//  • After each Loopy response a LoopyFeedbackBar appears
//  • "Explain more" feedback triggers a follow-up question automatically
//  • Feedback is persisted via lib/twinMemory.ts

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

import { useAuth } from "@clerk/expo";

import { tapFeedback } from "@/components/ui";
import { COACH_NAME } from "@/constants/coach";
import { demoPartners } from "@/context/FoodLoopContext";
import { generateCoachResponse } from "@/lib/coach";
import { getResponseConfidence, formatConfidenceLine } from "@/lib/coachConfidence";
import { streamLoopyResponse, type ConversationTurn } from "@/lib/coachStream";
import {
  buildFeedbackSummary,
  loadFeedback,
  saveFeedbackEntry,
  type LoopyFeedback,
  type LoopyFeedbackKind,
} from "@/lib/twinMemory";
import { computeTwinPatterns } from "@/lib/twinPatterns";
import type { CoachChip, ConsentBlock, DayMetrics, ScoreResult } from "@/lib/types";
import { LoopyFeedbackBar } from "./LoopyFeedbackBar";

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
  confidenceLow: "rgba(255,255,255,0.35)",
  confidenceMid: "rgba(91,168,255,0.70)",
  confidenceHigh: G_blue_placeholder(),
} as const;

function G_blue_placeholder() { return "#5BA8FF"; }

// ── Message types ─────────────────────────────────────────────────────────
interface Msg {
  id: string;
  role: "user" | "coach";
  text: string;
  chips?: CoachChip[];
  loading?: boolean;
  confidence?: ReturnType<typeof getResponseConfidence>;
  showFeedback?: boolean;
  /** True when the LLM stream was interrupted mid-response (network drop / timeout). */
  aborted?: boolean;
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
  history?: DayMetrics[];
  accuracyScore?: number;
}

// ── Main component ────────────────────────────────────────────────────────
export function TwinCoachBottomSheet({
  initialQuestion,
  onClose,
  score,
  consents,
  history = [],
  accuracyScore = 0,
}: TwinCoachBottomSheetProps) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { getToken } = useAuth();
  const scrollRef = useRef<ScrollView>(null);

  const SHEET_H = Math.round(height * 0.68);

  const [messages, setMessages] = useState<Msg[]>([]);
  const messagesRef = useRef<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  // Precompute patterns for confidence scoring
  const patterns = React.useMemo(() => computeTwinPatterns(history), [history]);

  // Keep ref in sync so send() can read the current messages without stale closure
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Load feedback to enrich context for subsequent responses
  const [feedbackSummary, setFeedbackSummary] = useState<string | null>(null);
  useEffect(() => {
    loadFeedback(consents)
      .then((list) => setFeedbackSummary(buildFeedbackSummary(list)))
      .catch(() => {});
  }, [consents]);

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

      // Enrich question with feedback context so coach response reflects history
      const contextualQ = feedbackSummary ? `[Loopy-Kontext: ${feedbackSummary}] ${q}` : q;

      const confidence = getResponseConfidence(patterns, history.length, accuracyScore);

      // Build multi-turn history from completed messages (cap at last 6 turns = 3 pairs)
      const MAX_HISTORY_TURNS = 6;
      const conversationHistory: ConversationTurn[] = messagesRef.current
        .filter((m) => !m.loading && m.text.trim().length > 0)
        .map((m): ConversationTurn => ({
          role: m.role === "user" ? "user" : "assistant",
          content: m.text,
        }))
        .slice(-MAX_HISTORY_TURNS);

      // ── Primary path: LLM stream ──────────────────────────────────────
      const token = await getToken().catch(() => null);
      let firstDelta = true;
      const result = await streamLoopyResponse({
        question: contextualQ,
        score,
        consents,
        accuracyScore,
        historyDays: history.length,
        patterns,
        token,
        conversationHistory,
        handlers: {
          onDelta: (delta) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === coachId
                  ? { ...m, text: m.text + delta, loading: firstDelta ? false : m.loading }
                  : m,
              ),
            );
            // After first delta, mark loading done so the typing dots disappear
            if (firstDelta) {
              firstDelta = false;
              setMessages((prev) =>
                prev.map((m) => (m.id === coachId ? { ...m, loading: false } : m)),
              );
            }
            setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 0);
          },
          onSafetyOverride: (text) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === coachId ? { ...m, text, loading: false } : m)),
            );
          },
        },
      });

      if (result.ok) {
        // LLM stream completed — attach confidence + feedback bar; no deterministic chips
        setMessages((prev) =>
          prev.map((m) =>
            m.id === coachId
              ? { ...m, loading: false, confidence, showFeedback: true }
              : m,
          ),
        );
      } else if (result.text.length > 0) {
        // ── Mid-stream drop: partial text already visible ─────────────────
        // Keep the streamed partial text; just hide the cursor and mark as aborted.
        // Only show the "interrupted" label for network/timeout drops, not safety overrides.
        const wasNetworkDrop = result.reason === "network";
        setMessages((prev) =>
          prev.map((m) =>
            m.id === coachId
              ? {
                  ...m,
                  loading: false,
                  confidence,
                  showFeedback: true,
                  aborted: wasNetworkDrop,
                }
              : m,
          ),
        );
      } else {
        // ── Fallback: deterministic response (no streamed text at all) ────
        const res = generateCoachResponse(
          contextualQ,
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
              ? {
                  ...m,
                  text: res.text,
                  chips: res.chips,
                  loading: false,
                  confidence,
                  showFeedback: true,
                }
              : m,
          ),
        );
      }

      setBusy(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    },
    [busy, score, consents, patterns, history.length, feedbackSummary, accuracyScore, getToken],
  );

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

  function handleFeedback(kind: LoopyFeedbackKind, messageId: string) {
    const today = new Date().toISOString().split("T")[0];
    const question = messages.find((m, i) => {
      const nextCoach = messages[i + 1];
      return m.role === "user" && nextCoach?.id === messageId;
    })?.text ?? "";
    const entry: LoopyFeedback = {
      id: `fb-${messageId}-${kind}`,
      messageId,
      kind,
      question,
      at: Date.now(),
      date: today,
    };
    saveFeedbackEntry(entry, consents).catch(() => {});
  }

  function handleExplainMore(previousQuestion: string) {
    send(`Erkläre das genauer: ${previousQuestion}`);
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: G.overlay }]}
        onPress={dismiss}
        accessibilityRole="button"
        accessibilityLabel="Chat schließen"
      />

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

        {/* Sheet header — Loopy branding */}
        <View style={styles.sheetHead}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={styles.blueDot} />
            <Text style={styles.sheetTitle}>{COACH_NAME}</Text>
            <Text style={styles.sheetSubtitle}>· Dein Digitaler Zwilling</Text>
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
            {messages.map((m, idx) => {
              const prevUserMsg = messages
                .slice(0, idx)
                .reverse()
                .find((x) => x.role === "user");
              return (
                <MsgBubble
                  key={m.id}
                  msg={m}
                  onChip={handleChip}
                  onFeedback={handleFeedback}
                  onExplainMore={() =>
                    handleExplainMore(prevUserMsg?.text ?? "die letzte Antwort")
                  }
                />
              );
            })}
          </ScrollView>

          <View style={styles.inputRow}>
            <TextInput
              value={input}
              onChangeText={setInput}
              onSubmitEditing={handleSend}
              returnKeyType="send"
              placeholder={`Frage an ${COACH_NAME}…`}
              placeholderTextColor={G.muted}
              style={styles.input}
              selectionColor={G.blue}
              editable={!busy}
              accessibilityLabel={`Frage an ${COACH_NAME}`}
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
  onFeedback,
  onExplainMore,
}: {
  msg: Msg;
  onChip: (c: CoachChip) => void;
  onFeedback: (kind: LoopyFeedbackKind, messageId: string) => void;
  onExplainMore: () => void;
}) {
  if (msg.loading) {
    return (
      <View style={styles.coachRow}>
        <View style={[styles.bubble, styles.coachBubble]}>
          <TypingDots />
          <Text style={styles.loadTxt}>{COACH_NAME} liest deine Daten…</Text>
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

  const conf = msg.confidence;
  const confColor =
    conf?.level === "High" ? G.blue : conf?.level === "Medium" ? G.confidenceMid : G.confidenceLow;

  // Brief gap: loading cleared but first token not yet painted
  const isPreStream = msg.text.length === 0 && !msg.showFeedback;

  return (
    <View style={styles.coachRow}>
      <View style={[styles.bubble, styles.coachBubble]}>
        {/* Response name label */}
        <Text style={styles.coachName}>{COACH_NAME}</Text>

        {isPreStream ? (
          <View style={styles.preStreamRow}>
            <Text style={styles.preStreamTxt}>tippt</Text>
            <StreamingCursor />
          </View>
        ) : (
          <Text style={styles.coachTxt}>
            {msg.text}
            {!msg.showFeedback && msg.text.length > 0 && <StreamingCursor />}
          </Text>
        )}

        {/* Subtle "interrupted" notice — shown only for network drops mid-stream */}
        {msg.aborted && (
          <View style={styles.abortedRow}>
            <Feather name="wifi-off" size={10} color={G.muted} />
            <Text style={styles.abortedTxt}>Antwort unterbrochen</Text>
          </View>
        )}

        {/* Confidence line */}
        {conf && (
          <View style={styles.confidenceRow}>
            <Feather name="activity" size={10} color={confColor} />
            <Text style={[styles.confidenceTxt, { color: confColor }]}>
              {formatConfidenceLine(conf)}
            </Text>
          </View>
        )}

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

        {/* Feedback bar — appears after each Loopy response */}
        {msg.showFeedback && (
          <LoopyFeedbackBar
            messageId={msg.id}
            onFeedback={onFeedback}
            onExplainMore={onExplainMore}
          />
        )}
      </View>
    </View>
  );
}

// ── Streaming cursor ──────────────────────────────────────────────────────
function StreamingCursor() {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);

  React.useEffect(() => {
    if (reduced) return;
    opacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 0 }),
        withTiming(1, { duration: 500 }),
        withTiming(0, { duration: 120, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 380 }),
        withTiming(1, { duration: 120, easing: Easing.in(Easing.quad) }),
      ),
      -1,
      false,
    );
  }, [reduced]);

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  if (reduced) {
    return <Text style={styles.cursorStatic}>_</Text>;
  }

  return (
    <Animated.Text style={[styles.cursorBlink, animStyle]}>|</Animated.Text>
  );
}

// ── Typing indicator ──────────────────────────────────────────────────────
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

  const dotBase = { width: 6, height: 6, borderRadius: 3, backgroundColor: G.blue } as const;

  return (
    <View style={{ flexDirection: "row", gap: 5, marginBottom: 7 }}>
      <Animated.View style={[dotBase, reduced ? { opacity: 0.6 } : s0]} />
      <Animated.View style={[dotBase, reduced ? { opacity: 0.6 } : s1]} />
      <Animated.View style={[dotBase, reduced ? { opacity: 0.6 } : s2]} />
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────
const G_blue = "#5BA8FF";
const G_confidenceMid = "rgba(91,168,255,0.70)";
const G_confidenceLow = "rgba(255,255,255,0.35)";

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
  handleRow: { alignItems: "center", paddingTop: 10, paddingBottom: 6 },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: G.handle },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: G.border,
  },
  blueDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: G.blue },
  sheetTitle: { fontFamily: "Inter_700Bold", fontSize: 15, color: G.text },
  sheetSubtitle: { fontFamily: "Inter_400Regular", fontSize: 12, color: G.muted },
  msgs: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 12 },
  userRow: { alignItems: "flex-end" },
  coachRow: { alignItems: "flex-start" },
  bubble: { maxWidth: "88%", borderRadius: 18, padding: 14 },
  userBubble: { backgroundColor: G.userBg, borderTopRightRadius: 5 },
  coachBubble: {
    backgroundColor: G.coachBg,
    borderTopLeftRadius: 5,
    borderWidth: 1,
    borderColor: G.coachBorder,
  },
  coachName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: G.blue,
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  userTxt: { fontFamily: "Inter_400Regular", fontSize: 14, color: G.text, lineHeight: 21 },
  coachTxt: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: "rgba(255,255,255,0.88)",
    lineHeight: 21,
  },
  loadTxt: { fontFamily: "Inter_400Regular", fontSize: 12, color: G.muted },
  preStreamRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  preStreamTxt: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: G.muted,
    fontStyle: "italic",
  },
  abortedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 8,
  },
  abortedTxt: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: G.muted,
    fontStyle: "italic",
  },
  confidenceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.10)",
  },
  confidenceTxt: {
    fontFamily: "Inter_400Regular",
    fontSize: 10.5,
    lineHeight: 15,
    flex: 1,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 12 },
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
  chipTxt: { fontFamily: "Inter_500Medium", fontSize: 11, color: G.text },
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
  cursorBlink: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
    color: G.blue,
  },
  cursorStatic: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
    color: "rgba(91,168,255,0.55)",
  },
});
