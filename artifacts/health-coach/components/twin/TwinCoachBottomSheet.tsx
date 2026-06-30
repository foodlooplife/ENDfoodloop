// FoodLoop — Twin Coach Bottom Sheet (Loopy).
//
// A premium half-screen chat that slides up over the Digital Twin screen.
// The coach identity in the Twin area is "Loopy" — defined in constants/coach.ts.
//
// Clean monochrome Apple style (the scoped blue is reserved for the twin BODY
// only). Loopy can also SPEAK its answers aloud (TTS via expo-speech):
//  • A speaker toggle in the header auto-reads completed responses (default off)
//  • Each Loopy response has a play/stop button to hear it on demand
//  • Only the FINAL response text is spoken — never placeholders or deltas
//
//  • Header & loading text use COACH_NAME ("Loopy")
//  • Each Loopy response gets a confidence line (from lib/coachConfidence.ts)
//  • After each Loopy response a LoopyFeedbackBar appears
//  • "Explain more" feedback triggers a follow-up question automatically
//  • Feedback is persisted via lib/twinMemory.ts

import { Feather } from "@expo/vector-icons";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { router } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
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
  useAnimatedKeyboard,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { useAuth } from "@clerk/expo";

import { tapFeedback } from "@/components/ui";
import { COACH_NAME } from "@/constants/coach";
import { demoPartners } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import { useSpeech } from "@/hooks/useSpeech";
import { useSpeechSettings } from "@/hooks/useSpeechSettings";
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

// Strip light markdown so the spoken text stays natural (TTS reads symbols).
function stripForSpeech(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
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
  const c = useColors();
  const { height } = useWindowDimensions();
  // Tab bar overlays the screen content — paddingBottom and keyboard-lift both
  // need the full tab bar height, not just insets.bottom (home indicator only).
  let tabBarHeight: number;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    tabBarHeight = useBottomTabBarHeight();
  } catch {
    tabBarHeight = Platform.OS === "ios" ? 83 : 56;
  }
  const { getToken } = useAuth();
  const scrollRef = useRef<ScrollView>(null);

  // ── Voice output (TTS) ────────────────────────────────────────────────
  const { settings } = useSpeechSettings();
  const { available: speechAvailable, speakingId, speak, stop: stopSpeech } = useSpeech({
    rate: settings.rate,
    voice: settings.voice,
  });
  const [autoSpeak, setAutoSpeak] = useState(false);
  const autoSpeakRef = useRef(autoSpeak);
  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);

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

  // ── Slide-in / slide-out + keyboard lift ──────────────────────────────
  const ty = useSharedValue(SHEET_H);
  // Tracks the live keyboard height so the whole sheet rides up above it — a
  // fixed bottom-sheet can't rely on KeyboardAvoidingView (it never moves, so
  // the keyboard would cover the input row). Lifting the sheet keeps the
  // composer visible at all times.
  const keyboard = useAnimatedKeyboard();
  // kbInset = tabBarHeight: when the keyboard appears, lift the sheet by
  // (keyboardHeight - tabBarHeight) so the input bar sits exactly above the keyboard.
  // Without keyboard: paddingBottom = tabBarHeight keeps input above the tab bar.
  const kbInset = tabBarHeight;

  useEffect(() => {
    ty.value = withTiming(0, { duration: 380, easing: Easing.out(Easing.cubic) });
  }, []);

  const sheetStyle = useAnimatedStyle(() => {
    const lift = Math.max(0, keyboard.height.value - kbInset);
    return { transform: [{ translateY: ty.value - lift }] };
  });

  function dismiss() {
    stopSpeech();
    ty.value = withTiming(
      SHEET_H,
      { duration: 280, easing: Easing.in(Easing.cubic) },
      (finished) => {
        if (finished) runOnJS(onClose)();
      },
    );
  }

  function speakMessage(id: string, text: string) {
    const clean = stripForSpeech(text);
    if (!clean) return;
    speak(id, clean);
  }

  // ── Send a message ────────────────────────────────────────────────────
  const send = useCallback(
    async (question: string) => {
      const q = question.trim();
      if (!q || busy) return;
      setBusy(true);
      stopSpeech();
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

      let finalText = "";
      if (result.ok) {
        // LLM stream completed — attach confidence + feedback bar; no deterministic chips
        finalText = result.text;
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
        finalText = result.text;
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
        finalText = res.text;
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

      // Speak the completed response aloud when auto-speak is enabled.
      if (autoSpeakRef.current && speechAvailable) {
        speakMessage(coachId, finalText);
      }

      setBusy(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busy, score, consents, patterns, history.length, feedbackSummary, accuracyScore, getToken, speechAvailable],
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

  function toggleAutoSpeak() {
    tapFeedback();
    setAutoSpeak((prev) => {
      // Turning auto-speak off stops any in-progress playback.
      if (prev) stopSpeech();
      return !prev;
    });
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.40)" }]}
        onPress={dismiss}
        accessibilityRole="button"
        accessibilityLabel="Chat schließen"
      />

      <Animated.View
        style={[
          styles.sheet,
          sheetStyle,
          {
            height: SHEET_H,
            paddingBottom: tabBarHeight,
            backgroundColor: c.surface,
            borderColor: c.border,
          },
        ]}
      >
        {/* Drag handle */}
        <View style={styles.handleRow}>
          <View style={[styles.handle, { backgroundColor: c.border }]} />
        </View>

        {/* Sheet header — Loopy branding */}
        <View style={[styles.sheetHead, { borderBottomColor: c.border }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={[styles.dot, { backgroundColor: c.ink }]} />
            <Text style={[styles.sheetTitle, { color: c.ink }]}>{COACH_NAME}</Text>
            <Text style={[styles.sheetSubtitle, { color: c.tertiary }]}>
              · Dein Digitaler Zwilling
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {speechAvailable && (
              <Pressable
                onPress={toggleAutoSpeak}
                hitSlop={12}
                accessibilityRole="switch"
                accessibilityState={{ checked: autoSpeak }}
                accessibilityLabel={
                  autoSpeak ? "Sprachausgabe ausschalten" : "Sprachausgabe einschalten"
                }
                style={({ pressed }) => [
                  styles.voiceToggle,
                  {
                    backgroundColor: autoSpeak ? c.ink : c.surfaceSunken,
                    borderColor: autoSpeak ? c.ink : c.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Feather
                  name={autoSpeak ? "volume-2" : "volume-x"}
                  size={13}
                  color={autoSpeak ? c.surface : c.secondary}
                />
              </Pressable>
            )}
            <Pressable
              onPress={dismiss}
              hitSlop={14}
              accessibilityRole="button"
              accessibilityLabel="Schließen"
            >
              <Feather name="x" size={18} color={c.tertiary} />
            </Pressable>
          </View>
        </View>

        <View style={{ flex: 1 }}>
          <ScrollView
            ref={scrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={styles.msgs}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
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
                  speechAvailable={speechAvailable}
                  isSpeaking={speakingId === m.id}
                  onSpeak={() => speakMessage(m.id, m.text)}
                />
              );
            })}
          </ScrollView>

          <View
            style={[
              styles.inputRow,
              { backgroundColor: c.surfaceSunken, borderColor: c.border },
            ]}
          >
            <TextInput
              value={input}
              onChangeText={setInput}
              onSubmitEditing={handleSend}
              onFocus={() =>
                setTimeout(
                  () => scrollRef.current?.scrollToEnd({ animated: true }),
                  120,
                )
              }
              returnKeyType="send"
              blurOnSubmit={false}
              placeholder={`Frage an ${COACH_NAME}…`}
              placeholderTextColor={c.tertiary}
              style={[styles.input, { color: c.ink }]}
              selectionColor={c.ink}
              editable={!busy}
              accessibilityLabel={`Frage an ${COACH_NAME}`}
            />
            <Pressable
              onPress={handleSend}
              style={({ pressed }) => [
                styles.sendBtn,
                {
                  backgroundColor: c.ink,
                  opacity: input.trim() && !busy ? (pressed ? 0.7 : 1) : 0.25,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Senden"
            >
              <Feather name="arrow-up" size={15} color={c.surface} />
            </Pressable>
          </View>
        </View>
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
  speechAvailable,
  isSpeaking,
  onSpeak,
}: {
  msg: Msg;
  onChip: (c: CoachChip) => void;
  onFeedback: (kind: LoopyFeedbackKind, messageId: string) => void;
  onExplainMore: () => void;
  speechAvailable: boolean;
  isSpeaking: boolean;
  onSpeak: () => void;
}) {
  const c = useColors();

  if (msg.loading) {
    return (
      <View style={styles.coachRow}>
        <View
          style={[
            styles.bubble,
            styles.coachBubble,
            { backgroundColor: c.surfaceSunken, borderColor: c.border },
          ]}
        >
          <TypingDots />
          <Text style={[styles.loadTxt, { color: c.tertiary }]}>
            {COACH_NAME} liest deine Daten…
          </Text>
        </View>
      </View>
    );
  }

  if (msg.role === "user") {
    return (
      <View style={styles.userRow}>
        <View style={[styles.bubble, styles.userBubble, { backgroundColor: c.ink }]}>
          <Text style={[styles.userTxt, { color: c.surface }]}>{msg.text}</Text>
        </View>
      </View>
    );
  }

  const conf = msg.confidence;
  const confColor =
    conf?.level === "High" ? c.secondary : conf?.level === "Medium" ? c.tertiary : c.tertiary;

  // Brief gap: loading cleared but first token not yet painted
  const isPreStream = msg.text.length === 0 && !msg.showFeedback;
  const canSpeak = speechAvailable && msg.showFeedback && msg.text.trim().length > 0;

  return (
    <View style={styles.coachRow}>
      <View
        style={[
          styles.bubble,
          styles.coachBubble,
          { backgroundColor: c.surfaceSunken, borderColor: c.border },
        ]}
      >
        {/* Response name label + speak button */}
        <View style={styles.coachNameRow}>
          <Text style={[styles.coachName, { color: c.tertiary }]}>{COACH_NAME}</Text>
          {canSpeak && (
            <Pressable
              onPress={() => {
                tapFeedback();
                onSpeak();
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={isSpeaking ? "Vorlesen stoppen" : "Antwort vorlesen"}
              style={({ pressed }) => [
                styles.speakBtn,
                { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Feather
                name={isSpeaking ? "square" : "volume-2"}
                size={11}
                color={isSpeaking ? c.ink : c.secondary}
              />
            </Pressable>
          )}
        </View>

        {isPreStream ? (
          <View style={styles.preStreamRow}>
            <Text style={[styles.preStreamTxt, { color: c.tertiary }]}>tippt</Text>
            <StreamingCursor />
          </View>
        ) : (
          <Text style={[styles.coachTxt, { color: c.ink }]}>
            {msg.text}
            {!msg.showFeedback && msg.text.length > 0 && <StreamingCursor />}
          </Text>
        )}

        {/* Subtle "interrupted" notice — shown only for network drops mid-stream */}
        {msg.aborted && (
          <View style={styles.abortedRow}>
            <Feather name="wifi-off" size={10} color={c.tertiary} />
            <Text style={[styles.abortedTxt, { color: c.tertiary }]}>Antwort unterbrochen</Text>
          </View>
        )}

        {/* Confidence line */}
        {conf && (
          <View style={[styles.confidenceRow, { borderTopColor: c.border }]}>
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
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
                ]}
                accessibilityRole="button"
              >
                <Feather name={chip.icon as any} size={11} color={c.secondary} />
                <Text style={[styles.chipTxt, { color: c.ink }]}>{chip.label}</Text>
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
  const c = useColors();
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
    return <Text style={[styles.cursorStatic, { color: c.tertiary }]}>_</Text>;
  }

  return (
    <Animated.Text style={[styles.cursorBlink, { color: c.ink }, animStyle]}>|</Animated.Text>
  );
}

// ── Typing indicator ──────────────────────────────────────────────────────
function TypingDots() {
  const c = useColors();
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

  const dotBase = { width: 6, height: 6, borderRadius: 3, backgroundColor: c.tertiary } as const;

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
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: -8 },
  },
  handleRow: { alignItems: "center", paddingTop: 10, paddingBottom: 6 },
  handle: { width: 38, height: 4, borderRadius: 2 },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  sheetTitle: { fontFamily: "Inter_700Bold", fontSize: 15 },
  sheetSubtitle: { fontFamily: "Inter_400Regular", fontSize: 12 },
  voiceToggle: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  msgs: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 12 },
  userRow: { alignItems: "flex-end" },
  coachRow: { alignItems: "flex-start" },
  bubble: { maxWidth: "88%", borderRadius: 18, padding: 14 },
  userBubble: { borderTopRightRadius: 5 },
  coachBubble: {
    borderTopLeftRadius: 5,
    borderWidth: StyleSheet.hairlineWidth,
  },
  coachNameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  coachName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 0.5,
  },
  speakBtn: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  userTxt: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 21 },
  coachTxt: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
  },
  loadTxt: { fontFamily: "Inter_400Regular", fontSize: 12 },
  preStreamRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  preStreamTxt: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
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
    fontStyle: "italic",
  },
  confidenceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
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
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipTxt: { fontFamily: "Inter_500Medium", fontSize: 11 },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingLeft: 14,
    paddingRight: 6,
    gap: 8,
  },
  input: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    paddingVertical: 12,
  },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  cursorBlink: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
  },
  cursorStatic: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
  },
});
