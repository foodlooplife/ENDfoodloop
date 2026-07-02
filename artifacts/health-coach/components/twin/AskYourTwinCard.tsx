// FoodLoop — "Frag Loopy" card.
//
// Sits directly below the Digital Twin body as the visual bridge between
// the body model and Loopy. Clean monochrome Apple style (matches the rest of
// FoodLoop — the scoped blue is reserved for the twin BODY only).
//
//  • Header label uses COACH_NAME ("Loopy")
//  • Loopy-specific chips: "Was hast du gelernt?", "Wie genau bist du?", …
//  • Tagline adapts to the limiting pillar / status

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
import { useColors } from "@/hooks/useColors";
import type { PillarKey } from "@/lib/types";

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
  "Was sollte ich heute vermeiden?",
  "Wie verbessere ich morgen meinen Score?",
];

const PILLAR_Q: Record<PillarKey, string[]> = {
  recover: [
    "Wie kann ich meinen Score jetzt verbessern?",
    "Sollte ich heute trainieren?",
    "Erkläre meine Erholung",
  ],
  move: [
    "Wie kann ich meinen Score jetzt verbessern?",
    "Wie ist meine Belastung?",
    "Kann ich heute intensiv trainieren?",
  ],
  fuel: [
    "Wie kann ich meinen Score jetzt verbessern?",
    "Was sollte ich heute essen?",
    "Erkläre meinen Fuel-Score",
  ],
  mind: [
    "Wie kann ich meinen Score jetzt verbessern?",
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
  const c = useColors();
  const [input, setInput] = useState("");
  const reduced = useReducedMotion();

  // Blend: 2 Loopy-specific questions + base + pillar-specific, deduplicated, max 7.
  // Every pillar now leads with the "jetzt"-question, which supersedes the
  // generic "morgen"-base question so all pillar chips fit within the cap.
  const baseQ = BASE_Q.filter((q) => q !== "Wie verbessere ich morgen meinen Score?");
  const questions = [
    ...LOOPY_Q.slice(0, 2),
    ...baseQ,
    ...PILLAR_Q[limitingPillar],
    ...LOOPY_Q.slice(2),
  ]
    .filter((v, i, a) => a.indexOf(v) === i)
    .slice(0, 7);

  const tagline = buildTagline(statusKey, limitingPillar);
  const canSend = input.trim().length > 0;

  function submit() {
    const q = input.trim();
    if (!q) return;
    tapFeedback();
    setInput("");
    onAsk(q);
  }

  return (
    <Animated.View
      entering={reduced ? undefined : FadeIn.duration(500)}
      style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}
    >
      {/* ── Header ── */}
      <View style={styles.header}>
        <View style={[styles.dot, { backgroundColor: c.ink }]} />
        <Text style={[styles.eyebrow, { color: c.tertiary }]}>
          FRAG {COACH_NAME.toUpperCase()}
        </Text>
      </View>

      {/* ── Tagline ── */}
      <Text style={[styles.tagline, { color: c.secondary }]}>{tagline}</Text>

      {/* ── Input row ── */}
      <View
        style={[
          styles.inputRow,
          { backgroundColor: c.surfaceSunken, borderColor: c.border },
        ]}
      >
        <TextInput
          value={input}
          onChangeText={setInput}
          onSubmitEditing={submit}
          returnKeyType="send"
          placeholder={`Was braucht mein Körper heute?`}
          placeholderTextColor={c.tertiary}
          style={[styles.input, { color: c.ink }]}
          selectionColor={c.ink}
          accessibilityLabel={`Frage an ${COACH_NAME}`}
        />
        <Pressable
          onPress={submit}
          onPressIn={tapFeedback}
          accessibilityRole="button"
          accessibilityLabel="Frage senden"
          style={({ pressed }) => [
            styles.sendBtn,
            { backgroundColor: c.ink, opacity: canSend ? (pressed ? 0.7 : 1) : 0.25 },
          ]}
        >
          <Feather name="arrow-up" size={16} color={c.surface} />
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
            style={({ pressed }) => [
              styles.chip,
              { backgroundColor: c.surfaceSunken, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
            ]}
            accessibilityRole="button"
          >
            <Text style={[styles.chipText, { color: c.secondary }]}>{q}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 14,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 1.5,
  },
  tagline: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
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
  chips: { gap: 8, paddingBottom: 2 },
  chip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  chipText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
  },
});
