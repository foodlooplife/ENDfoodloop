// FoodLoop — "Frag Loopy" card.
//
// Sits directly below the Digital Twin body as the visual bridge between
// the body model and Loopy. Dark glass aesthetic (scoped to twin screen).
//
// Changes vs. original:
//  • Header label updated to use COACH_NAME ("Loopy")
//  • New Loopy-specific chips: "Was hast du gelernt?", "Wie genau bist du?",
//    "Was fehlt noch?", "Warum ist die Empfehlung heute besser?"
//  • Tagline adapts to the limiting pillar / status as before

import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";

import { tapFeedback } from "@/components/ui";
import { COACH_NAME } from "@/constants/coach";
import type { PillarKey } from "@/lib/types";

// ── Scoped dark-glass tokens (NOT in colors.ts) ───────────────────────────
const G = {
  card: "#0D1117",
  border: "rgba(91,168,255,0.22)",
  glow: "#5BA8FF",
  inputBg: "rgba(255,255,255,0.07)",
  inputBorder: "rgba(91,168,255,0.26)",
  text: "#FFFFFF",
  muted: "rgba(255,255,255,0.50)",
  chip: "rgba(255,255,255,0.08)",
  chipBorder: "rgba(255,255,255,0.14)",
  chipText: "rgba(255,255,255,0.80)",
} as const;

// ── Quick questions ────────────────────────────────────────────────────────
// Loopy-specific learning questions always included
const LOOPY_Q = [
  "Was hast du über mich gelernt?",
  "Wie genau ist mein Twin?",
  "Was fehlt noch?",
  "Warum ist die Empfehlung heute besser?",
];

const BASE_Q = [
  "Warum ist mein Score so?",
  "Was sollte ich heute tun?",
];

const PILLAR_Q: Record<PillarKey, string[]> = {
  recover: [
    "Sollte ich heute trainieren?",
    "Erkläre meine Erholung",
  ],
  move: [
    "Wie ist meine Belastung?",
    "Kann ich heute intensiv trainieren?",
  ],
  fuel: [
    "Was sollte ich heute essen?",
    "Erkläre meinen Fuel-Score",
  ],
  mind: [
    "Wie ist mein Stresslevel?",
    "Wie verbessere ich meinen Schlaf?",
  ],
};

function buildTagline(statusKey: string, lp: PillarKey): string {
  if (statusKey === "Overloaded")
    return `Dein Körper zeigt Zeichen von Überlastung — frag ${COACH_NAME} warum.`;
  if (lp === "recover")
    return `Erholung braucht heute Aufmerksamkeit. ${COACH_NAME} erklärt es.`;
  if (lp === "move")
    return `Move ist dein schwächstes Glied heute. Frag ${COACH_NAME} was das bedeutet.`;
  if (lp === "fuel")
    return `Deine Ernährung hat Potenzial. ${COACH_NAME} hilft weiter.`;
  if (lp === "mind")
    return `Mind beeinflusst gerade deinen Score. ${COACH_NAME} zeigt dir was du tun kannst.`;
  return `${COACH_NAME} erklärt Score, Erholung und deinen besten nächsten Schritt.`;
}

// ── Component ─────────────────────────────────────────────────────────────
export interface AskYourTwinCardProps {
  limitingPillar: PillarKey;
  statusKey: string;
  onAsk: (question: string) => void;
}

export function AskYourTwinCard({
  limitingPillar,
  statusKey,
  onAsk,
}: AskYourTwinCardProps) {
  const [input, setInput] = useState("");
  const reduced = useReducedMotion();

  // Blend: 2 Loopy-specific questions + base + pillar-specific, deduplicated, max 7
  const questions = [
    ...LOOPY_Q.slice(0, 2),
    ...BASE_Q,
    ...PILLAR_Q[limitingPillar],
    ...LOOPY_Q.slice(2),
  ]
    .filter((v, i, a) => a.indexOf(v) === i)
    .slice(0, 7);

  const tagline = buildTagline(statusKey, limitingPillar);

  function submit() {
    const q = input.trim();
    if (!q) return;
    tapFeedback();
    setInput("");
    onAsk(q);
  }

  return (
    <Animated.View entering={reduced ? undefined : FadeIn.duration(500)} style={styles.card}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <View style={styles.dot} />
        <Text style={styles.eyebrow}>FRAG {COACH_NAME.toUpperCase()}</Text>
      </View>

      {/* ── Tagline ── */}
      <Text style={styles.tagline}>{tagline}</Text>

      {/* ── Input row ── */}
      <View style={styles.inputRow}>
        <TextInput
          value={input}
          onChangeText={setInput}
          onSubmitEditing={submit}
          returnKeyType="send"
          placeholder={`Was braucht dein Körper heute…`}
          placeholderTextColor={G.muted}
          style={styles.input}
          selectionColor={G.glow}
          accessibilityLabel={`Frage an ${COACH_NAME}`}
        />
        <Pressable
          onPress={submit}
          onPressIn={tapFeedback}
          accessibilityRole="button"
          accessibilityLabel="Frage senden"
          style={({ pressed }) => [
            styles.sendBtn,
            { opacity: input.trim() ? (pressed ? 0.7 : 1) : 0.3 },
          ]}
        >
          <Feather name="arrow-up" size={16} color={G.card} />
        </Pressable>
      </View>

      {/* ── Quick question chips ── */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {questions.map((q) => (
          <Pressable
            key={q}
            onPress={() => {
              tapFeedback();
              onAsk(q);
            }}
            style={({ pressed }) => [styles.chip, { opacity: pressed ? 0.7 : 1 }]}
            accessibilityRole="button"
          >
            <Text style={styles.chipText}>{q}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: G.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: G.border,
    padding: 18,
    gap: 14,
    shadowColor: G.glow,
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: G.glow },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 1.5,
    color: G.glow,
  },
  tagline: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: G.muted,
    lineHeight: 21,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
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
    backgroundColor: G.glow,
    alignItems: "center",
    justifyContent: "center",
  },
  chips: { gap: 8, paddingBottom: 2 },
  chip: {
    backgroundColor: G.chip,
    borderWidth: 1,
    borderColor: G.chipBorder,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  chipText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: G.chipText,
  },
});
