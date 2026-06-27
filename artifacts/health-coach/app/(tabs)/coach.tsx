import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { withAlpha } from "@/components/ui";
import { demoPartners, useFoodLoop } from "@/context/FoodLoopContext";
import { useColors } from "@/hooks/useColors";
import {
  dailySummary,
  generateCoachReply,
  suggestedQuestions,
} from "@/lib/coach";
import { CoachMessage } from "@/lib/types";

export default function CoachScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { score, coachMessages, addCoachMessage } = useFoodLoop();
  const { intent } = useLocalSearchParams<{ intent?: string }>();
  const [input, setInput] = useState("");
  const scrollRef = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);

  // "Coach fragen" deep-links here with intent=ask and opens the keyboard.
  useEffect(() => {
    if (intent === "ask") {
      const t = setTimeout(() => inputRef.current?.focus(), 350);
      return () => clearTimeout(t);
    }
  }, [intent]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const send = (text: string) => {
    const t = text.trim();
    if (!t) return;
    const userMsg: CoachMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      text: t,
      timestamp: Date.now(),
    };
    addCoachMessage(userMsg);
    setInput("");
    const reply = generateCoachReply(t, score, demoPartners);
    setTimeout(() => {
      addCoachMessage({
        id: `a_${Date.now()}`,
        role: "assistant",
        text: reply,
        timestamp: Date.now(),
      });
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 300);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  };

  const empty = coachMessages.length === 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{
          paddingTop: topPad + 12,
          paddingBottom: 120,
          paddingHorizontal: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={[styles.avatar, { backgroundColor: c.ink }]}>
            <Feather name="zap" size={18} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Inter_700Bold", fontSize: 22, color: c.ink, letterSpacing: -0.4 }}>
              AI Coach
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: c.tertiary }}>
              Erklärt deinen Score · stellt keine Diagnosen
            </Text>
          </View>
        </View>

        {empty ? (
          <>
            <View
              style={[
                styles.summaryCard,
                { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radiusLg },
              ]}
            >
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: c.indigo, marginBottom: 8 }}>
                HEUTIGE EINSCHÄTZUNG
              </Text>
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 16, color: c.ink, lineHeight: 24 }}>
                {dailySummary(score)}
              </Text>
            </View>
            <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: c.secondary, marginTop: 24, marginBottom: 12 }}>
              Vorschläge
            </Text>
            <View style={{ gap: 10 }}>
              {suggestedQuestions().map((q) => (
                <Pressable
                  key={q}
                  onPress={() => send(q)}
                  style={({ pressed }) => [
                    styles.suggestion,
                    { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius },
                    pressed && { opacity: 0.9 },
                  ]}
                >
                  <Feather name="message-circle" size={16} color={c.indigo} />
                  <Text style={{ flex: 1, fontFamily: "Inter_500Medium", fontSize: 15, color: c.ink }}>
                    {q}
                  </Text>
                  <Feather name="arrow-up-right" size={16} color={c.tertiary} />
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <View style={{ gap: 14 }}>
            {coachMessages.map((m) => (
              <Bubble key={m.id} message={m} />
            ))}
          </View>
        )}
      </ScrollView>

      {/* Composer */}
      <View
        style={[
          styles.composer,
          {
            paddingBottom: bottomPad + 12,
            backgroundColor: c.surfaceTranslucent,
            borderTopColor: c.border,
          },
        ]}
      >
        <View style={[styles.inputWrap, { backgroundColor: c.surface, borderColor: c.border }]}>
          <TextInput
            ref={inputRef}
            value={input}
            onChangeText={setInput}
            placeholder="Frag deinen Coach…"
            placeholderTextColor={c.tertiary}
            style={{ flex: 1, fontFamily: "Inter_400Regular", fontSize: 15, color: c.ink, paddingVertical: 4 }}
            onSubmitEditing={() => send(input)}
            returnKeyType="send"
          />
          <Pressable
            onPress={() => send(input)}
            style={[styles.sendBtn, { backgroundColor: input.trim() ? c.ink : c.surfaceSunken }]}
          >
            <Feather name="arrow-up" size={18} color={input.trim() ? "#fff" : c.tertiary} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function Bubble({ message }: { message: CoachMessage }) {
  const c = useColors();
  const isUser = message.role === "user";
  return (
    <View
      style={[
        styles.bubble,
        isUser
          ? { backgroundColor: c.ink, alignSelf: "flex-end", borderBottomRightRadius: 6 }
          : { backgroundColor: c.surface, alignSelf: "flex-start", borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderBottomLeftRadius: 6 },
      ]}
    >
      <Text
        style={{
          fontFamily: "Inter_400Regular",
          fontSize: 15,
          lineHeight: 22,
          color: isUser ? "#fff" : c.ink,
        }}
      >
        {message.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 20 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryCard: {
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  suggestion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bubble: {
    maxWidth: "86%",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  composer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
});
